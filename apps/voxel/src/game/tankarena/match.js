/**
 * A Tank Arena match: turn-based artillery between tanks (the player and bots). Each turn one tank may drive a little (fuel), turn its
 * turret, set barrel angle and power, pick a weapon and fire; the shots fly under gravity and the turn's wind, change the ground and hurt
 * tanks; when everything has settled the next living tank takes its turn. The last tank left wins.
 *
 * No three.js and no game object: the match talks to the world through `env` {getBlock, setBlock, emit} and keeps every tank as plain
 * data, so the node test plays whole bot matches on a generated world and the browser runtime (runtime.js) only mirrors it on screen.
 * Tank: {id, name, color, bot, skill, pos [x, y, z] (middle of the hull at floor level), yaw, turretYaw, pitch, power, weapon, ammo[],
 * health, alive, score, kills, ward, wardTurns, fuel}.
 */
import {rng} from "../noise.js";
import {VEHICLES} from "../vehicles/models.js";
import {WEAPONS, WEAPON_INDEX, startAmmo} from "./weapons.js";
import {launchVelocity, insideHull, hullDistance, muzzleOf, STEP} from "./ballistics.js";
import {crater, pit, mound, wall, magmatize, surfaceAt, isSolid} from "./terraform.js";
import {SHOT_STEPS} from "./shots.js";
import {planShotSteps} from "./bot.js";

/** The tank's hull box (vehicles/models.js), for hits and blasts. */
export const HULL = {halfLen: VEHICLES.tank.halfLen, halfWid: VEHICLES.tank.halfWid, height: VEHICLES.tank.height};

/**
 * Match rules. health: hit points of a tank. turnSeconds: the turn timer (a turn that runs out passes). fuel: blocks a tank may drive per
 * turn (the genre's movement fuel the owner asked for). windMax: the strongest wind (blocks/s^2 sideways on a shell; a full-strength wind
 * moves a 4-second lob about 50 blocks). settle: quiet seconds after the last shot before the next turn. botThink, botAim: seconds a bot
 * thinks, then turns its turret to the shot. killBonus: points for destroying a tank. safeFall: blocks a tank may fall unhurt; fallDamage:
 * damage per block past that. tankGravity: blocks/s^2 on a falling tank.
 */
export const RULES = {health: 100, turnSeconds: 45, fuel: 14, windMax: 6, settle: 0.9, botThink: 0.7, botAim: 2.2, killBonus: 50, safeFall: 3, fallDamage: 5, tankGravity: 24};
/** The blast of a destroyed tank (its own ammunition going off). */
const WRECK_BLAST = {r: 5, dmg: 22, crater: 3};
/** Footprint probes for the ground under a tank: spacing (blocks) along and across the hull. */
const PROBE = 1.5;
/** A tank this far (flat blocks) from another one cannot be placed by a blink (the two hulls would overlap). */
const PLACE_GAP = 7;
/** Milliseconds of a frame a bot may spend on its aim search (the search runs over several frames, so the game never stalls). */
const PLAN_BUDGET_MS = 4;

/**
 * Pure function. Footprint probe offsets [x, z] in a hull's frame.
 * @example probes().length // 28
 */
export function probes() {
  const out = [];
  for (let a = -HULL.halfLen; a <= HULL.halfLen + 1e-6; a += PROBE) for (let b = -HULL.halfWid; b <= HULL.halfWid + 1e-6; b += PROBE * 5 / 3) out.push([b, a]);
  return out;
}
const PROBES = probes();

/** Pure function. World [x, z] of a hull-frame offset. @example toWorld([0, -1], 0, [5, 0, 5]) // [5, 4] */
const toWorld = ([lx, lz], yaw, c) => [c[0] + lx * Math.cos(yaw) + lz * Math.sin(yaw), c[2] - lx * Math.sin(yaw) + lz * Math.cos(yaw)];

export class ArenaMatch {
  /**
   * @param {{getBlock: Function, setBlock: Function, emit: Function}} env
   * @param {object[]} roster - {id, name, color, bot, skill, x, y, z, yaw}
   * @param {{arsenal?: string, seed?: number, fallGap?: number, bounds?: {x: number, z: number, r: number, floorY: number}}} [o] - fallGap: the
   *   match lets a tank fall only past this gap (the browser's vehicle controller falls the short drops itself); bounds: shots leaving
   *   this disc or going under floorY are lost
   */
  constructor(env, roster, o = {}) {
    this.env = env; this.rand = rng(o.seed ?? 1); this.fallGap = o.fallGap ?? 0; this.arsenal = o.arsenal ?? "limited";
    this.bounds = o.bounds ?? {x: 0, z: 0, r: Infinity, floorY: -Infinity};
    this.tanks = roster.map(r => ({id: r.id, name: r.name, color: r.color, bot: !!r.bot, skill: r.skill ?? "gunner", pos: [r.x, r.y, r.z], yaw: r.yaw, turretYaw: r.yaw, pitch: 0.7, power: 55,
      weapon: 0, ammo: startAmmo(this.arsenal), health: RULES.health, alive: true, score: 0, kills: 0, ward: 0, wardTurns: 0, fuel: RULES.fuel, peak: r.y, vy: 0, falling: false, lastBy: null, shotsAt: {}}));
    this.shots = []; this.timers = []; this.zones = []; this.nextId = 1;
    this.turn = -1; this.phase = "ready"; this.time = 0; this.timer = 0; this.quiet = 0; this.wind = [0, 0]; this.round = 0; this.winner = null; this.turns = 0;
  }

  /** Command. Sends an event to the runtime (sounds, particles, the camera). */
  emit(type, data = {}) { this.env.emit(type, data); }

  /** Command. Starts the first turn. */
  start() { this.nextTurn(); }

  /** Query. The tank whose turn it is. */
  get current() { return this.tanks[this.turn] ?? null; }

  /** Query. The living tanks other than `t`. */
  enemiesOf(t) { return this.tanks.filter(o => o.alive && o !== t); }

  /** Query. The living enemy of `owner` nearest a point, or null. */
  nearestEnemy(owner, p) {
    let best = null, bestD = Infinity;
    for (const t of this.enemiesOf(owner)) { const d = Math.hypot(t.pos[0] - p[0], t.pos[2] - p[2]); if (d < bestD) { best = t; bestD = d; } }
    return best;
  }

  /** Query. The tank (living or wrecked) whose hull holds a point, skipping `skip`; `pad` grows the hulls. */
  tankAt(p, skip = null, pad = 0.2) { return this.tanks.find(t => t !== skip && insideHull(p, t.pos, t.yaw, HULL, pad)) ?? null; }

  /** Query. Whether a point has left the arena (the shot is lost). */
  outOfBounds(p) { return p[1] < this.bounds.floorY || Math.hypot(p[0] - this.bounds.x, p[2] - this.bounds.z) > this.bounds.r; }

  /** Query. Whether a cell would be inside a tank's hull (added ground keeps out of it). */
  inHull = (x, y, z) => this.tanks.some(t => insideHull([x + 0.5, y + 0.5, z + 0.5], t.pos, t.yaw, HULL, 0.6));

  /** Command. Runs `fn` after `delay` seconds of match time. */
  schedule(delay, fn) { this.timers.push({at: this.time + delay, fn}); }

  /** Command. Adds a shot in flight (copies `s`, gives it an id). */
  addShot(s) {
    const shot = {...s, id: this.nextId++, alive: true, age: s.age ?? 0};
    this.shots.push(shot);
    this.emit("shot", {shot});
    return shot;
  }

  /**
   * Command. One step of the match: falling tanks, the turn timer and the bots in the aim phase, shots and timers in the fire phase.
   * @param {number} dt - seconds
   */
  step(dt) {
    this.time += dt;
    this.settleTanks(dt);
    for (const tm of this.timers.filter(tm => tm.at <= this.time)) { this.timers.splice(this.timers.indexOf(tm), 1); tm.fn(); }
    if (this.phase === "aim") {
      if (this.checkOver()) return; // the last rival died while this turn waits (a fall, a burn): nobody is left to play against
      const t = this.current;
      this.timer -= dt;
      if (t.bot) this.botStep(t, dt);
      if (this.phase === "aim" && this.timer <= 0) { this.emit("timeout", {tank: t}); this.endTurn(); }
    } else if (this.phase === "fire" || this.phase === "over") {
      for (let left = dt; left > 1e-9; left -= STEP) {
        const h = Math.min(STEP, left);
        for (const s of [...this.shots]) { if (!s.alive) continue; s.age += h; SHOT_STEPS[s.kind](this, s, h); }
        this.shots = this.shots.filter(s => s.alive);
      }
      if (this.phase !== "fire") return;
      const busy = this.shots.length > 0 || this.timers.length > 0 || this.tanks.some(t => t.falling);
      this.quiet = busy ? 0 : this.quiet + dt;
      if (this.quiet >= RULES.settle) this.endTurn();
    }
  }

  /** Command. A bot's turn: it thinks, plans a shot, turns its turret and barrel to it over RULES.botAim seconds, then fires. */
  botStep(t, dt) {
    if (!t.plan) {
      t.think -= dt;
      if (t.planned === undefined) { // still searching: a slice of the search per frame
        t.planner ??= planShotSteps(this, t);
        const until = performance.now() + PLAN_BUDGET_MS;
        for (;;) {
          const r = t.planner.next();
          if (r.done) { t.planned = r.value; t.planner = null; break; }
          if (performance.now() >= until) break;
        }
      }
      if (t.planned === undefined || t.think > 0) return;
      t.plan = t.planned; t.planned = undefined;
      if (!t.plan) { this.endTurn(); return; }
      t.from = {yaw: t.turretYaw, pitch: t.pitch, power: t.power}; t.aimClock = 0; t.weapon = t.plan.weapon;
      this.emit("plan", {tank: t, plan: t.plan});
    }
    t.aimClock += dt;
    const k = Math.min(1, t.aimClock / RULES.botAim), e = k * k * (3 - 2 * k), dyaw = Math.atan2(Math.sin(t.plan.yaw - t.from.yaw), Math.cos(t.plan.yaw - t.from.yaw));
    t.turretYaw = t.from.yaw + dyaw * e; t.pitch = t.from.pitch + (t.plan.pitch - t.from.pitch) * e; t.power = t.from.power + (t.plan.power - t.from.power) * e;
    if (k >= 1) this.fire(t);
  }

  /**
   * Command. The tank whose turn it is fires its weapon (or uses it, for the ward). Returns false when it cannot (not its turn, no shots left).
   * @param {object} t
   */
  fire(t) {
    if (this.phase !== "aim" || t !== this.current || !t.alive) return false;
    const w = WEAPONS[t.weapon];
    if (!(t.ammo[t.weapon] > 0)) { this.emit("empty", {tank: t, weapon: w}); return false; }
    t.ammo[t.weapon] -= 1;
    this.phase = "fire"; this.quiet = 0;
    this.emit("fire", {tank: t, weapon: w});
    if (w.shot === "self") { t.ward = w.ward.hp; t.wardTurns = w.ward.turns; this.emit("ward", {tank: t}); return true; }
    const muzzle = muzzleOf(t), count = w.count ?? 1;
    for (let i = 0; i < count; i++) {
      const fan = count > 1 ? (i / (count - 1) - 0.5) * w.spread : 0;
      this.addShot({kind: w.shot, w, owner: t, pos: [...muzzle], vel: launchVelocity(t.turretYaw + fan, t.pitch, t.power, w.speed), gravity: w.gravity, wind: w.wind});
    }
    return true;
  }

  /**
   * Command. A shot lands at `pos` (on `tank` for a direct hit): the weapon's effect, then its blast.
   * @param {object} s - the shot @param {number[]} pos @param {object|null} tank
   */
  impact(s, pos, tank) {
    s.alive = false;
    const w = s.w, env = this.env;
    this.emit("impact", {shot: s, pos, tank});
    if (w.effect === "pit") pit(env, pos, w.pit.r, w.pit.depth);
    else if (w.effect === "mound") mound(env, pos, w.mound.r, w.mound.h, this.inHull);
    else if (w.effect === "wall") wall(env, pos, [s.vel[0], s.vel[2]], w.wall.w, w.wall.h, w.wall.thick, this.inHull);
    this.explode(pos, s.blast ?? w.blast, s.owner, tank, w);
    if (w.effect === "magma") {
      const cells = magmatize(env, pos, w.blast.crater + 1.5);
      const zone = {pos: [...pos], r: w.zone.r, burn: w.zone.burn, left: w.zone.rounds * this.tanks.filter(t => t.alive).length, owner: s.owner};
      this.zones.push(zone);
      this.emit("zone", {zone, cells});
    }
    if (w.effect === "arc") this.arc(pos, w.arc, s.owner);
  }

  /**
   * Command. A blast: the crater, then damage to every tank within its radius (full damage at the middle, none at the edge; a direct hit
   * takes `direct` when the weapon has one).
   */
  explode(pos, blast, owner, direct = null, w = null) {
    if (blast.crater > 0) crater(this.env, pos, blast.crater, this.rand);
    for (const t of this.tanks) {
      if (!t.alive || blast.r <= 0) continue;
      const d = hullDistance(pos, t.pos, t.yaw, HULL);
      const dmg = t === direct ? blast.direct ?? blast.dmg : d < blast.r ? blast.dmg * (1 - d / blast.r) : 0;
      if (dmg >= 0.5) this.hurt(t, dmg, owner, "blast");
    }
    this.emit("blast", {pos, blast, weapon: w});
  }

  /** Command. The spark chain: from `pos` to the nearest tank within reach, then on, at half the damage each jump, never the same tank twice. */
  arc(pos, a, owner) {
    const hit = new Set(), points = [[...pos]];
    let from = pos, dmg = a.dmg, reach = a.reach;
    for (let j = 0; j < a.jumps; j++) {
      let best = null, bestD = reach;
      for (const t of this.tanks) {
        if (!t.alive || hit.has(t)) continue;
        const d = hullDistance(from, t.pos, t.yaw, HULL);
        if (d < bestD) { best = t; bestD = d; }
      }
      if (!best) break;
      hit.add(best); this.hurt(best, dmg, owner, "spark");
      from = [best.pos[0], best.pos[1] + 2, best.pos[2]]; points.push(from);
      dmg /= 2; reach *= 0.75;
    }
    this.emit("arc", {points});
  }

  /** Command. The stonefall: after a moment, stones fall from the sky in a line across the mark (along the shot's flight). */
  callStones(s, pos) {
    const w = s.w, st = w.stones, dir = Math.hypot(s.vel[0], s.vel[2]) > 0.1 ? [s.vel[0], s.vel[2]].map(c => c / Math.hypot(s.vel[0], s.vel[2])) : [1, 0];
    this.emit("mark", {shot: s, pos});
    for (let i = 0; i < st.n; i++) {
      const off = (i - (st.n - 1) / 2) * st.gap, jitter = (this.rand() - 0.5) * 1.2;
      this.schedule(0.9 + i * 0.12, () => this.addShot({kind: "stone", w, owner: s.owner, pos: [pos[0] + dir[0] * off + jitter, pos[1] + st.height, pos[2] + dir[1] * off - jitter], vel: [dir[0] * 2, -st.speed, dir[1] * 2], gravity: 1, wind: 0}));
    }
  }

  /** Command. The blink: the tank jumps to where the shell landed when its hull fits there. */
  blink(t, pos) {
    const y = this.placeAt(t, pos[0], pos[1], pos[2]);
    if (y === null) { this.emit("blink_fail", {tank: t, pos}); return; }
    const from = [...t.pos];
    t.pos = [pos[0], y, pos[2]]; t.peak = y; t.vy = 0; t.falling = false;
    this.emit("blink", {tank: t, from, to: [...t.pos]});
  }

  /**
   * Query. The floor height at which a tank's hull fits at (x, z) near height y with its heading (it rests on the highest ground under
   * its footprint, with no ground inside the hull and no tank too near), or null where it does not fit.
   */
  placeAt(t, x, y, z) {
    if (this.tanks.some(o => o !== t && Math.hypot(o.pos[0] - x, o.pos[2] - z) < PLACE_GAP)) return null;
    let floor = -Infinity;
    const spots = PROBES.map(pr => toWorld(pr, t.yaw, [x, y, z]));
    for (const [wx, wz] of spots) floor = Math.max(floor, surfaceAt(this.env, wx, wz, y + HULL.height + 3, HULL.height + 16));
    if (!Number.isFinite(floor)) return null;
    for (const [wx, wz] of spots) for (let k = 0; k < HULL.height; k++) if (isSolid(this.env, Math.floor(wx), floor + k, Math.floor(wz))) return null;
    return floor;
  }

  /**
   * Command. Damage to a tank: its ward takes it first; points go to the shooter; at 0 the tank is destroyed and its wreck blows up.
   * @param {object} t @param {number} amount @param {object|null} by @param {string} cause
   */
  hurt(t, amount, by, cause) {
    if (!t.alive) return;
    if (t.ward > 0) {
      const take = Math.min(t.ward, amount);
      t.ward -= take; amount -= take;
      this.emit("ward_hit", {tank: t, take, broken: t.ward <= 0});
    }
    amount = Math.round(amount);
    if (amount <= 0) return;
    const before = t.health;
    t.health = Math.max(0, t.health - amount);
    if (by && by !== t) { by.score += before - t.health; t.lastBy = by; }
    this.emit("hurt", {tank: t, amount: before - t.health, by, cause});
    if (t.health > 0) return;
    t.alive = false;
    const killer = by ?? t.lastBy;
    if (killer && killer !== t) { killer.score += RULES.killBonus; killer.kills += 1; }
    this.emit("destroyed", {tank: t, by: killer});
    this.schedule(0.35, () => this.explode([t.pos[0], t.pos[1] + 1.5, t.pos[2]], WRECK_BLAST, killer, null, null));
  }

  /** Query. The highest ground under a tank's footprint (from a step above its floor down), or null where nothing is loaded. */
  groundUnder(t) {
    let g = -Infinity;
    for (const pr of PROBES) { const [wx, wz] = toWorld(pr, t.yaw, t.pos); g = Math.max(g, surfaceAt(this.env, wx, wz, t.pos[1] + 1.05, 96)); }
    return Number.isFinite(g) ? g : null;
  }

  /** Command. Tanks with no ground under them fall (past `fallGap`); a tank that lands after a long drop takes fall damage. */
  settleTanks(dt) {
    for (const t of this.tanks) {
      const g = this.groundUnder(t);
      if (g === null) continue;
      if (!t.falling && t.pos[1] - g > this.fallGap + 1e-3) { t.falling = true; t.vy = 0; }
      if (t.falling) {
        t.vy += RULES.tankGravity * dt; t.pos[1] = Math.max(g, t.pos[1] - t.vy * dt);
        if (t.pos[1] <= g) { t.falling = false; t.vy = 0; }
      }
      if (t.pos[1] - g < 0.05 && !t.falling) {
        const drop = t.peak - t.pos[1];
        if (drop > RULES.safeFall && t.alive) { this.emit("land", {tank: t, drop}); this.hurt(t, (drop - RULES.safeFall) * RULES.fallDamage, t.lastBy, "fall"); }
        t.peak = t.pos[1];
      } else t.peak = Math.max(t.peak, t.pos[1]);
    }
  }

  /** Command. The turn is over: the match ends when one tank (or none) is left, else the next living tank's turn starts. */
  endTurn() {
    if (this.phase === "over") return;
    if (this.checkOver()) return;
    this.nextTurn();
  }

  /** Command. Ends the match when at most one tank lives. Returns true when it ended. */
  checkOver() {
    const alive = this.tanks.filter(t => t.alive);
    if (alive.length > 1) return false;
    this.phase = "over"; this.winner = alive[0] ?? null;
    this.emit("over", {winner: this.winner, ranking: this.ranking()});
    return true;
  }

  /** Query. The tanks best first: living ones, then by score. */
  ranking() { return [...this.tanks].sort((a, b) => (b.alive - a.alive) || (b.score - a.score)); }

  /** Command. The next living tank's turn: new wind, full fuel, the timer; its ward wears down; burning ground under it burns it. */
  nextTurn() {
    const n = this.tanks.length;
    for (let k = 1; k <= n; k++) {
      const i = (this.turn + k) % n;
      if (!this.tanks[i].alive) continue;
      if (i <= this.turn || this.turn < 0) this.round += 1;
      this.turn = i;
      break;
    }
    const t = this.current;
    this.turns += 1;
    const a = this.rand() * Math.PI * 2, s = this.rand() * RULES.windMax;
    this.wind = [Math.cos(a) * s, Math.sin(a) * s];
    t.fuel = RULES.fuel; t.plan = null; t.planner = null; t.planned = undefined; t.think = RULES.botThink;
    this.timer = RULES.turnSeconds; this.phase = "aim";
    if (t.ward > 0 && --t.wardTurns <= 0) { t.ward = 0; this.emit("ward_end", {tank: t}); }
    for (const z of this.zones) {
      if (Math.hypot(t.pos[0] - z.pos[0], t.pos[2] - z.pos[2]) <= z.r + HULL.halfWid) this.hurt(t, z.burn, z.owner, "burn");
      z.left -= 1;
      if (z.left <= 0) this.emit("zone_end", {zone: z});
    }
    this.zones = this.zones.filter(z => z.left > 0);
    this.emit("turn", {tank: t});
    if (!t.alive) this.endTurn(); // burnt out at the start of its turn
  }

  /** Command. Picks a weapon for the tank whose turn it is (by index); a weapon with no shots left is refused. Returns whether it changed. */
  choose(t, i) {
    if (i < 0 || i >= WEAPONS.length || !(t.ammo[i] > 0)) return false;
    t.weapon = i;
    return true;
  }

  /** Query. The index of the next weapon with shots left after `t.weapon` in a direction (+1 or -1). */
  nextWeapon(t, dir) {
    for (let k = 1; k <= WEAPONS.length; k++) { const i = (t.weapon + dir * k + WEAPONS.length * k) % WEAPONS.length; if (t.ammo[i] > 0) return i; }
    return t.weapon;
  }
}

export {WEAPONS, WEAPON_INDEX, isSolid, muzzleOf};
