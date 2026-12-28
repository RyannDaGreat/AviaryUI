/**
 * The game engine: no DOM, no canvas. The view calls `update(dt)` every frame, reads the public state and drains `events`.
 * The whole engine draws randomness from `this.rng`, so a snapshot replays a shot exactly.
 *
 * Phases: "draft" (players pick weapons), "aim" (the current player sets angle/power/weapon and drives),
 * "busy" (a shot is in flight and the world settles), "roundEnd", "matchEnd".
 */
import {
  W, H, GRAVITY, STEP, TANK_R, TANK_HALF, CLIMB, DRIVE_SPEED, MAX_FALL_SAFE, WIND_MAX, WIND_LEVELS,
  DEFAULT_HP, DEFAULT_FUEL, AI_LEVELS, RUBBER_KEEP, RUBBER_LIFT, RUBBER_MAX_BOUNCES,
} from "./consts.js";
import {Rng, seedFrom} from "./rng.js";
import {Terrain, AIR, RUBBER, material} from "./terrain.js";
import {generateWorld, applyEdits, pickSpawns, THEMES} from "./gen.js";
import {Tank, PLAYER_COLORS} from "./tank.js";
import {launchVelocity, segmentCircle} from "./physics.js";
import {stepChunks, stepGrains, stepFlames} from "./dynamics.js";
import {WEAPONS, weaponById} from "./weapons/index.js";
import {planTurn, draftChoice} from "./ai.js";

const QUIET_TIME = 0.55;        // the world must be still this long before the turn passes on
const SETTLE_EVERY = 0.07;      // how often the floating-ground search runs while things blow up
const KILL_BONUS = 25;          // score for destroying a tank
const WINNER_BONUS = 50;        // score for the last tank standing
const SELF_HIT_FACTOR = 0.5;    // damage to yourself costs this share of its points
const WIND_DRIFT = 9;           // the wind changes by up to this much between turns
const MUZZLE_SAFE_TIME = 0.12;  // a shell cannot hit its own tank this soon after leaving the barrel
const AI_THINK_TIME = 0.9;      // seconds an AI "thinks" before it moves
const AI_ANGLE_SPEED = 80;      // degrees per second the AI turns its barrel
const AI_POWER_SPEED = 55;      // power points per second the AI winds up
const AI_FIRE_DELAY = 0.4;      // pause after the AI has aimed
const DUMMY_RESPAWN = 1.4;      // a destroyed target dummy returns after this long (sandbox)
const PROJECTILE_LOST = 400;    // beyond this far outside the world a projectile is dropped
const FROZEN_POWER_CAP = 60;    // a frozen tank can fire with at most this much power on its next turn
const PIED_POWER_CAP = 80;      // a tank with cream in its face can see less: at most this much power on its next turn
const KILL_SLOW = [0.22, 0.5];  // hit-stop on a kill: [time scale, real seconds]

/** The settings every game starts from; a config given to `new Game` is merged over these. */
export const DEFAULT_CONFIG = {
  mode: "match", seed: "penguin", theme: "hills", rounds: 3, weaponsPer: 6, draft: true, unique: true,
  hp: DEFAULT_HP, fuel: DEFAULT_FUEL, timer: 30, wind: "normal", walls: "open", hint: true, dummies: 2,
  players: [{name: "Pip", color: "ice", ai: null}, {name: "Pop", color: "ember", ai: "veteran"}],
};

/**
 * Pure function. Fills in defaults and checks a config.
 *
 * @example normalizeConfig({players: [{name: "A"}, {name: "B"}]}).rounds // 3
 */
export function normalizeConfig(cfg = {}) {
  const c = {...DEFAULT_CONFIG, ...cfg};
  c.players = (cfg.players ?? DEFAULT_CONFIG.players).map((p, i) => ({name: p.name || "Player " + (i + 1), color: p.color ?? PLAYER_COLORS[i % PLAYER_COLORS.length].id, ai: p.ai ?? null, weapons: p.weapons}));
  if (c.players.length < 1) throw new Error("A game needs at least one player");
  if (c.mode === "match" && c.players.length < 2) throw new Error("A match needs at least two players");
  if (!(c.wind in WIND_LEVELS)) throw new Error("Unknown wind setting: " + c.wind);
  return c;
}

/**
 * Pure function. A deep copy of plain data, or null/undefined as they are.
 *
 * @example copyOrNull({shotsLeft: 3}) // {shotsLeft: 3}, a different object
 * @example copyOrNull(null) // null
 */
const copyOrNull = (value) => (value == null ? value : structuredClone(value));

const PUZZLE_TARGET_HP = 30;  // one good direct hit with a plain shell destroys a puzzle target
const DUMMY_HP = 60;          // sandbox dummies last a couple of hits

export class Game {
  /**
   * Command. Creates a game. Nothing is generated until `start()`.
   *
   * @param {object} cfg - see DEFAULT_CONFIG
   * @param {{instant?: boolean, replay?: boolean}} [opts] - `instant`: AI players think, move and fire in one step (headless tests); `replay: false` skips the snapshot taken before each shot
   */
  constructor(cfg = {}, opts = {}) {
    this.cfg = normalizeConfig(cfg); this.instant = Boolean(opts.instant); this.keepReplay = opts.replay !== false;
    this.rng = new Rng(seedFrom(this.cfg.seed));
    this.time = 0; this.acc = 0; this.phase = "idle"; this.round = 0; this.cur = 0; this.turnNo = 0; this.chunkId = 0;
    this.events = []; this.timers = []; this.zones = []; this.beams = [];
    this.projectiles = []; this.flames = []; this.grains = []; this.chunks = []; this.tanks = [];
    this.terrain = null; this.wind = 0; this.theme = this.cfg.theme; this.quiet = 0; this.settleClock = 0; this.projId = 0;
    this.turnLeft = 0; this.lastShot = null; this.draft = null; this.result = null; this.input = {drive: 0, steer: {x: 0, y: 0}};
    this.turnStats = null; this.shotLog = []; this.puzzle = null; this.respawns = []; this.slow = {scale: 1, left: 0};
    this.players = this.cfg.players.map((p) => ({name: p.name, color: p.color, ai: p.ai, score: 0, arsenal: (p.weapons ?? []).slice(), roundScore: 0}));
  }

  // ---------------------------------------------------------------- setup and flow

  /** Command. Begins the game: the draft if the match has one, else round 1. */
  start() {
    const c = this.cfg;
    if (c.mode === "sandbox") { for (const p of this.players) p.arsenal = WEAPONS.map((w) => w.id); this.startRound(); return; }
    if (c.mode === "puzzle") { this.startRound(); return; }
    const need = this.players.filter((p) => !p.arsenal.length);
    if (c.draft && need.length) this.startDraft();
    else { for (const p of need) p.arsenal = this.autoPicks(p); this.startRound(); }
  }

  /**
   * Command. Random weapons for a player (used when there is no draft). Half of them (rounded up) are plain
   * aimed shots, so that a random arsenal is never all tricks that cannot hurt anyone.
   */
  autoPicks(player) {
    const rng = new Rng(seedFrom(this.cfg.seed + player.name)), picks = [];
    const pool = WEAPONS.filter((w) => !w.noDraft), aimed = pool.filter((w) => w.ai.kind === "ballistic");
    const fromPool = (list) => { const w = rng.pick(list); if (!picks.includes(w.id)) picks.push(w.id); };
    while (picks.length < Math.ceil(this.cfg.weaponsPer / 2)) fromPool(aimed);
    while (picks.length < this.cfg.weaponsPer) fromPool(pool);
    return picks;
  }

  /** Command. Opens the draft: players take turns picking, snake order (1,2,3,3,2,1,...). */
  startDraft() {
    const n = this.players.length, per = this.cfg.weaponsPer, order = [];
    for (let r = 0; r < per; r++) for (let i = 0; i < n; i++) order.push(r % 2 ? n - 1 - i : i);
    const pool = WEAPONS.filter((w) => !w.noDraft).map((w) => w.id);
    for (const p of this.players) p.arsenal = [];
    this.draft = {order, step: 0, pool, unique: this.cfg.unique && pool.length >= n * per};
    this.phase = "draft";
  }

  /** Query. Index of the player who picks now, or -1 when the draft is over. */
  get drafter() { return this.draft && this.draft.step < this.draft.order.length ? this.draft.order[this.draft.step] : -1; }

  /**
   * Command. The current drafter takes a weapon. Returns false if it is not allowed (already taken, or already in
   * this player's arsenal). When the last pick is made round 1 starts.
   */
  draftPick(id) {
    const d = this.draft, who = this.drafter;
    if (who < 0 || !d.pool.includes(id) || this.players[who].arsenal.includes(id)) return false;
    this.players[who].arsenal.push(id);
    if (d.unique) d.pool = d.pool.filter((x) => x !== id);
    d.step++;
    this.emit({t: "pick", player: who, weapon: id});
    if (d.step >= d.order.length) { this.draft = null; this.startRound(); }
    return true;
  }

  /** Command. Completes the draft with the AI's choices (a human drafter gets random ones). Used by tests and "auto" buttons. */
  autoDraft() {
    while (this.phase === "draft") {
      const who = this.drafter, p = this.players[who];
      const available = this.draft.pool.filter((id) => !p.arsenal.includes(id));
      this.draftPick(draftChoice(this, who, available, p.ai ?? "cadet"));
    }
  }

  /** Command. Builds the terrain and tanks for the next round and gives the first turn. */
  startRound() {
    this.round++;
    const c = this.cfg, n = this.players.length, roundSeed = seedFrom(c.seed + ":" + this.round);
    const rng = new Rng(roundSeed);
    this.theme = c.theme === "random" ? rng.pick(THEMES.filter((t) => t.id !== "plains")).id : c.theme;
    const pz = c.puzzle;
    this.terrain = generateWorld(pz?.theme ?? this.theme, pz?.seed ?? roundSeed);
    if (pz) applyEdits(this.terrain, pz.edits);
    this.projectiles = []; this.flames = []; this.grains = []; this.chunks = []; this.zones = []; this.beams = []; this.timers = [];
    this.respawns = []; this.result = null; this.lastShot = null;
    const spots = pz ? this.puzzleSpots(pz) : pickSpawns(this.terrain, n + (c.mode === "sandbox" ? c.dummies : 0), rng);
    const order = c.mode === "match" ? rng.shuffle([...spots.keys()]) : [...spots.keys()];
    this.tanks = this.players.map((p, i) => {
      const t = new Tank(i, {name: p.name, color: this.colorValue(p.color)}, spots[order[i]], c);
      t.weapons = p.arsenal.map((id) => ({id, left: c.mode === "sandbox" ? Infinity : weaponById(id).uses ?? 1}));
      if (pz) t.weapons = pz.weapons.map((id) => ({id, left: Infinity}));
      t.ai = p.ai ? {level: AI_LEVELS.find((l) => l.id === p.ai) ?? AI_LEVELS[2], phase: "think", timer: AI_THINK_TIME} : null;
      return t;
    });
    const extra = pz ? pz.targets.length : c.mode === "sandbox" ? c.dummies : 0;
    for (let k = 0; k < extra; k++) {
      const spot = pz ? spots[n + k] : spots[order[n + k]];
      const d = new Tank(n + k, {name: pz ? "Target" : "Dummy", color: "#cfd8e3"}, spot, {hp: pz ? pz.targets[k].hp ?? PUZZLE_TARGET_HP : DUMMY_HP, fuel: 0});
      d.dummy = true; d.weapons = []; this.tanks.push(d);
    }
    for (const t of this.tanks) this.settleTankNow(t);
    this.wind = pz ? pz.wind : this.randomWind();
    this.cur = c.mode === "match" ? (this.round - 1) % n : 0;
    this.turnNo = 0; this.players.forEach((p) => { p.roundScore = 0; });
    if (pz) this.puzzle = {shotsLeft: pz.shots, solved: false, failed: false, used: 0};
    this.beginTurn();
    this.emit({t: "round", round: this.round});
  }

  /** Query. Spots for the puzzle's player tank and its targets. */
  puzzleSpots(pz) {
    const at = (x) => ({x, y: this.terrain.surfaceY(x, 0)});
    return [at(pz.tank.x), ...pz.targets.map((t) => (t.y !== undefined ? {x: t.x, y: t.y} : at(t.x)))];
  }

  /** Query. Colour value of a palette id (or a raw "#rrggbb" string). */
  colorValue(id) { return PLAYER_COLORS.find((c) => c.id === id)?.value ?? id; }

  /** Command. A fresh wind for a round, signed, within the setting's range. */
  randomWind() { return this.rng.range(-1, 1) * WIND_MAX * WIND_LEVELS[this.cfg.wind]; }

  /** Command. Starts the current player's turn. */
  beginTurn() {
    const t = this.tanks[this.cur];
    t.fuel = t.stuck > 0 ? 0 : t.maxFuel; if (t.stuck > 0) t.stuck--;
    t.powerCap = Math.min(t.frozen > 0 ? FROZEN_POWER_CAP : 100, t.pied > 0 ? PIED_POWER_CAP : 100);
    if (t.frozen > 0) t.fuel = 0;
    t.power = Math.min(t.power, t.powerCap);
    this.phase = "aim"; this.turnLeft = this.cfg.timer; this.turnNo++; this.quiet = 0;
    if (t.slot && !(t.slot.left > 0)) t.sel = Math.max(0, t.weapons.findIndex((w) => w.left > 0));
    if (t.ai) t.ai = {level: t.ai.level, phase: "think", timer: this.instant ? 0 : AI_THINK_TIME};
    this.turnStats = {owner: this.cur, dealt: 0, minDist: Infinity, hit: false};
    this.emit({t: "turn", tank: this.cur});
  }

  /** Command. Called when the world is still after a shot: scores, checks the end of the round, passes the turn. */
  endTurn() {
    const c = this.cfg, played = this.tanks[this.cur];
    if (this.turnStats) { this.turnStats.hit = this.turnStats.dealt > 0; this.shotLog.push(this.turnStats); }
    if (played) { played.frozen = Math.max(0, played.frozen - 1); played.pied = Math.max(0, played.pied - 1); }
    if (c.mode === "sandbox") { this.beginTurn(); return; }
    if (c.mode === "puzzle") { this.endPuzzleShot(); return; }
    const alive = this.tanks.filter((t) => t.alive);
    const armed = alive.filter((t) => t.armed);
    if (alive.length <= 1 || armed.length === 0) { this.endRound(alive); return; }
    let next = this.cur;
    for (let i = 1; i <= this.tanks.length; i++) {
      const cand = (this.cur + i) % this.tanks.length;
      if (this.tanks[cand].alive && this.tanks[cand].armed) { next = cand; break; }
    }
    this.cur = next;
    if (c.wind !== "none") this.wind = Math.max(-WIND_MAX * WIND_LEVELS[c.wind], Math.min(WIND_MAX * WIND_LEVELS[c.wind], this.wind + this.rng.range(-WIND_DRIFT, WIND_DRIFT) * WIND_LEVELS[c.wind]));
    this.beginTurn();
  }

  /** Command. Puzzle bookkeeping after a shot. */
  endPuzzleShot() {
    const p = this.puzzle, targets = this.tanks.filter((t) => t.dummy);
    p.shotsLeft--; p.used++;
    if (targets.every((t) => !t.alive)) { p.solved = true; this.phase = "roundEnd"; this.result = {puzzle: true, solved: true, shots: p.used}; this.emit({t: "roundEnd", solved: true}); }
    else if (p.shotsLeft <= 0) { p.failed = true; this.phase = "roundEnd"; this.result = {puzzle: true, solved: false, shots: p.used}; this.emit({t: "roundEnd", solved: false}); }
    else this.beginTurn();
  }

  /** Command. Ends a match round: bonus for the last tank standing, then the next round or the final result. */
  endRound(alive) {
    const winner = alive.length === 1 ? alive[0].index : -1;
    if (winner >= 0) this.players[winner].score += WINNER_BONUS;
    const scores = this.players.map((p, i) => ({name: p.name, round: Math.round(p.roundScore + (i === winner ? WINNER_BONUS : 0)), total: Math.round(p.score)}));
    this.result = {round: this.round, winner, scores, last: this.round >= this.cfg.rounds};
    this.phase = this.result.last ? "matchEnd" : "roundEnd";
    this.emit({t: this.result.last ? "matchEnd" : "roundEnd", winner});
  }

  /** Command. After "roundEnd": starts the next round. */
  nextRound() { if (this.phase === "roundEnd" && !this.puzzle) this.startRound(); }

  /** Query. Final standings, best first, with ties kept in player order. */
  standings() { return this.players.map((p, i) => ({index: i, name: p.name, color: p.color, score: Math.round(p.score)})).sort((a, b) => b.score - a.score); }

  // ---------------------------------------------------------------- player actions

  /** Command. Sets the current tank's aim. Angle is limited to 0-180 and power to 0-100: the barrel's range of motion and the power scale. */
  setAim(angle, power) {
    const t = this.tanks[this.cur];
    if (angle !== undefined) t.angle = Math.max(0, Math.min(180, angle));
    if (power !== undefined) t.power = Math.max(0, Math.min(t.powerCap, power));
    if (angle !== undefined) t.face = t.angle > 90 ? -1 : 1;
  }

  /** Command. Picks a weapon slot of the current tank. */
  selectWeapon(i) { const t = this.tanks[this.cur]; if (this.phase === "aim" && t.weapons[i]) t.sel = i; }

  /**
   * Command. Fires the current tank's selected weapon. Returns false if it cannot (wrong phase or the weapon is used up).
   */
  fire() {
    const t = this.tanks[this.cur];
    if (this.phase !== "aim" || !t.alive) return false;
    const slot = t.slot;
    if (!slot || !(slot.left > 0)) return false;
    const weapon = weaponById(slot.id);
    if (this.keepReplay) this.lastShot = {snap: this.snapshot(), weapon: slot.id};
    if (Number.isFinite(slot.left)) slot.left--;
    this.phase = "busy"; this.quiet = 0;
    const m = t.muzzle(), v = launchVelocity(t.angle, t.power);
    const aim = {x: m.x, y: m.y, vx: v.vx, vy: v.vy, angle: t.angle, rad: t.angle * Math.PI / 180, power: t.power, dx: m.dx, dy: m.dy, pivotX: m.px, pivotY: m.py};
    t.recoil = 1; t.face = t.angle > 90 ? -1 : 1;
    this.emit({t: "fire", tank: t.index, weapon: weapon.id, x: m.x, y: m.y, dx: m.dx, dy: m.dy, power: t.power});
    weapon.fire(this, t, aim);
    return true;
  }

  /** Command. The current player gives up their turn. */
  skipTurn() { if (this.phase === "aim") { this.phase = "busy"; this.quiet = QUIET_TIME - 0.1; } }

  /** Command. Drives the current tank for `h` seconds; dir is -1, 0 or 1. Stops when out of fuel, on a wall of ground, or next to a tank. */
  drive(dir, h) {
    const t = this.tanks[this.cur];
    if (!dir || t.air || !(t.fuel > 0) || this.phase !== "aim") return false;
    const dx = dir * DRIVE_SPEED * h, nx = t.x + dx;
    if (nx < 12 || nx > this.terrain.w - 12) return false;
    if (this.tanks.some((o) => o !== t && o.alive && Math.abs(o.x - nx) < 20 && Math.abs(o.y - t.y) < 18)) return false;
    const ahead = this.supportAt(nx, t.y);
    if (ahead < t.y - CLIMB * Math.abs(dx) - 0.6) return false;
    t.x = nx; t.fuel = Math.max(0, t.fuel - Math.abs(dx));
    t.face = dir;
    return true;
  }

  // ---------------------------------------------------------------- stepping

  /** Command. Advances the game by `dt` seconds in fixed physics steps. */
  update(dt) {
    if (this.slow.left > 0) { this.slow.left -= dt; dt *= this.slow.scale; }
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= STEP) { this.acc -= STEP; this.step(STEP); }
  }

  /** Command. One fixed physics step. */
  step(h) {
    this.time += h;
    this.stepTimers(h);
    if (this.phase === "aim") this.stepAim(h);
    this.stepProjectiles(h);
    stepFlames(this, h); stepGrains(this, h); stepChunks(this, h);
    this.stepZones(h);
    for (const t of this.tanks) this.stepTank(t, h);
    for (const b of this.beams) b.age += h;
    if (this.beams.length) this.beams = this.beams.filter((b) => b.age < b.life);
    this.stepRespawns(h);
    this.settleClock += h;
    if (this.settleClock >= SETTLE_EVERY) { this.settleClock = 0; this.settleGround(); }
    if (this.phase === "busy") this.stepBusy(h);
  }

  /** Command. Runs due delayed actions. */
  stepTimers(h) {
    if (!this.timers.length) return;
    const due = [];
    for (const timer of this.timers) { timer.t -= h; if (timer.t <= 0) due.push(timer); }
    if (due.length) { this.timers = this.timers.filter((x) => x.t > 0); for (const timer of due) timer.fn(this); }
  }

  /** Command. Runs `fn(game)` after `delay` seconds of game time (blocks the end of the turn until it has run). */
  later(delay, fn) { this.timers.push({t: delay, fn}); }

  /** Command. Aim phase: the turn timer, an AI player's actions. */
  stepAim(h) {
    const t = this.tanks[this.cur];
    if (this.cfg.timer > 0 && this.cfg.mode === "match") {
      this.turnLeft -= h;
      if (this.turnLeft <= 0) { this.emit({t: "timeout", tank: this.cur}); this.skipTurn(); return; }
    }
    if (t.ai) this.stepAI(t, h);
    else if (this.input.drive) this.drive(this.input.drive, h);
  }

  /** Command. One step of an AI tank's turn: think, drive, turn the barrel, fire. */
  stepAI(t, h) {
    const ai = t.ai;
    if (ai.phase === "think") {
      ai.timer -= h;
      if (ai.timer > 0) return;
      ai.plan = planTurn(this, t);
      if (!ai.plan) { this.skipTurn(); return; }
      t.sel = ai.plan.sel;
      ai.phase = ai.plan.moveTo !== undefined ? "move" : "aim"; ai.timer = AI_FIRE_DELAY;
      if (this.instant) { if (ai.plan.moveTo !== undefined) this.teleportInstant(t, ai.plan.moveTo); t.angle = ai.plan.angle; t.power = ai.plan.power; this.fire(); }
    } else if (ai.phase === "move") {
      const dir = Math.sign(ai.plan.moveTo - t.x);
      if (Math.abs(ai.plan.moveTo - t.x) < 2 || !this.drive(dir, h)) ai.phase = "aim";
    } else if (ai.phase === "aim") {
      const da = ai.plan.angle - t.angle, dp = ai.plan.power - t.power;
      t.angle += Math.max(-AI_ANGLE_SPEED * h, Math.min(AI_ANGLE_SPEED * h, da));
      t.power += Math.max(-AI_POWER_SPEED * h, Math.min(AI_POWER_SPEED * h, dp));
      t.face = t.angle > 90 ? -1 : 1;
      if (Math.abs(da) < 0.01 && Math.abs(dp) < 0.01) { ai.timer -= h; if (ai.timer <= 0) { t.angle = ai.plan.angle; t.power = ai.plan.power; this.fire(); } }
    }
  }

  /** Command. Moves a tank to x at once (AI in instant mode), if the ground there is free of tanks. */
  teleportInstant(t, x) {
    const nx = Math.max(12, Math.min(this.terrain.w - 12, x));
    if (this.tanks.some((o) => o !== t && o.alive && Math.abs(o.x - nx) < 20)) return;
    if (Math.abs(nx - t.x) > t.fuel) return;
    t.fuel -= Math.abs(nx - t.x); t.x = nx; this.settleTankNow(t);
  }

  /** Command. Busy phase: waits for the world to be still, then ends the turn. */
  stepBusy(h) {
    const still = !this.projectiles.length && !this.flames.length && !this.grains.length && !this.chunks.length && !this.timers.length
      && !this.zones.some((z) => z.blocks) && this.tanks.every((t) => !t.air) && this.terrain.changeBox.x1 < 0 && !this.respawns.length;
    this.quiet = still ? this.quiet + h : 0;
    if (this.quiet >= QUIET_TIME) this.endTurn();
  }

  /** Command. Finds ground cut loose by recent blasts and sets it falling. */
  settleGround() {
    if (this.terrain.changeBox.x1 < 0) return;
    const found = this.terrain.detachFloaters(() => ++this.chunkId);
    if (found.length) { this.chunks.push(...found); this.emit({t: "crumble", n: found.length}); }
  }

  /** Command. Moves every projectile one step, handling gravity, wind, hits and the per-weapon hooks. */
  stepProjectiles(h) {
    if (!this.projectiles.length) return;
    for (const p of this.projectiles.slice()) {
      if (p.dead) continue;
      p.age += h;
      if (p.life !== undefined) { p.life -= h; if (p.life <= 0) { p.dead = true; p.expire?.(this, p); continue; } }
      p.tick?.(this, p, h);
      if (p.dead) continue;
      const prevVy = p.vy;
      if (!p.fixed) {
        p.vy += GRAVITY * p.gravMul * h; p.vx += this.wind * p.windMul * h;
        if (p.drag) { const k = Math.max(0, 1 - p.drag * h); p.vx *= k; p.vy *= k; }
      }
      const ox = p.x, oy = p.y, nx = ox + p.vx * h, ny = oy + p.vy * h;
      if (!p.apexed && prevVy < 0 && p.vy >= 0) { p.apexed = true; p.apex?.(this, p); if (p.dead) continue; }
      const hit = this.sweep(p, ox, oy, nx, ny);
      if (hit && hit.kind === "terrain" && hit.mat === RUBBER && !p.noRubber && (p.rubbered = (p.rubbered ?? 0) + 1) <= RUBBER_MAX_BOUNCES) {
        const d = p.vx * hit.nx + p.vy * hit.ny;
        p.vx = (p.vx - 2 * d * hit.nx) * RUBBER_KEEP; p.vy = (p.vy - 2 * d * hit.ny) * RUBBER_KEEP;
        p.x = hit.x + hit.nx * RUBBER_LIFT; p.y = hit.y + hit.ny * RUBBER_LIFT;
        this.emit({t: "rubber", x: p.x, y: p.y});
        continue;
      }
      if (hit) {
        p.x = hit.x; p.y = hit.y;
        if (hit.kind === "tank" && hit.tank.reflect > 0) { hit.tank.reflect = 0; p.vx = -p.vx; p.vy = -p.vy; p.owner = hit.tank.index; p.age = 0; this.emit({t: "reflect", x: p.x, y: p.y}); continue; }
        const keep = p.hit ? p.hit(this, p, hit) : this.explodeProjectile(p);
        if (!keep) p.dead = true;
      } else {
        p.x = nx; p.y = ny;
        const w = this.terrain.w;
        if (this.cfg.walls === "bounce" && (p.x < 0 || p.x > w)) { p.vx = -p.vx * 0.8; p.x = p.x < 0 ? 0 : w; }
        if (p.x < -PROJECTILE_LOST || p.x > w + PROJECTILE_LOST || p.y > this.terrain.h + PROJECTILE_LOST) { p.dead = true; p.lost?.(this, p); }
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  /**
   * Query. Earliest thing a projectile touches on its way from (ox, oy) to (nx, ny).
   *
   * @returns {{kind:"terrain"|"tank", x:number, y:number, nx:number, ny:number, tank?:Tank}|null}
   */
  sweep(p, ox, oy, nx, ny) {
    let best = null, bestT = 2;
    if (!p.ghost || p.age > p.ghost) {
      const hit = this.terrain.rayHit(ox, oy, nx, ny);
      if (hit) {
        const back = Math.max(0, hit.t - 1 / Math.max(1, Math.hypot(nx - ox, ny - oy)));
        const ix = ox + (nx - ox) * back, iy = oy + (ny - oy) * back, n = this.terrain.normalAt(hit.x, hit.y);
        best = {kind: "terrain", x: ix, y: iy, nx: n.x, ny: n.y, mat: material(this.terrain.get(Math.floor(hit.x), Math.floor(hit.y)))}; bestT = back;
      }
    }
    if (!p.noTanks) for (const tank of this.tanks) {
      if (!tank.alive || (tank.index === p.owner && p.age < MUZZLE_SAFE_TIME + (p.safe ?? 0))) continue;
      const f = segmentCircle(ox, oy, nx, ny, tank.x, tank.cy, TANK_R + (p.r ?? 0) * 0.5);
      if (f !== null && f < bestT) { bestT = f; best = {kind: "tank", x: ox + (nx - ox) * f, y: oy + (ny - oy) * f, nx: 0, ny: -1, tank}; }
    }
    return best;
  }

  /** Command. Default impact: explode with the projectile's `blast` options. Returns false (the projectile is gone). */
  explodeProjectile(p) {
    this.explode(p.x, p.y, {...p.blast, owner: p.owner, weapon: p.weapon});
    return false;
  }

  /** Command. Creates a projectile (see weapons/kit.js for the usual fields). */
  spawn(spec) {
    const p = {id: ++this.projId, x: 0, y: 0, vx: 0, vy: 0, owner: -1, windMul: 1, gravMul: 1, drag: 0, age: 0, r: 3, look: "shell", color: "#ffd24a", trail: "smoke", blast: {r: 30, dmg: 30}, ...spec};
    this.projectiles.push(p);
    return p;
  }

  /**
   * Command. A blast: removes ground, hurts and pushes tanks, tells the view.
   *
   * @param {number} x
   * @param {number} y
   * @param {{r?:number, dmg?:number, owner?:number, weapon?:string, crater?:boolean, craterScale?:number, knock?:number, kind?:string, color?:string, soft?:boolean, reach?:number, dirt?:number}} o
   *   `r` radius, `dmg` damage at the centre, `kind` names the look ("boom", "fire", "dirt", "plasma", "pop", "zap"),
   *   `dirt`: pixels of sand radius to add instead of removing ground.
   */
  explode(x, y, o = {}) {
    const e = {r: 30, dmg: 30, owner: -1, crater: true, knock: 1, kind: "boom", ...o};
    if (e.crater && e.r > 0) this.terrain.carveCircle(x, y, e.r * (e.craterScale ?? 1), true);
    if (e.dirt) this.terrain.addCircle(x, y, e.dirt);
    const reach = e.reach ?? e.r + TANK_R;
    for (const t of this.tanks) {
      if (!t.alive) continue;
      const dx = t.x - x, dy = t.cy - y, d = Math.hypot(dx, dy);
      if (d >= reach) continue;
      const f = Math.min(1, 1.4 * (1 - d / reach)), amount = e.dmg * f;
      if (amount > 0.5) this.damage(t, amount, {owner: e.owner, weapon: e.weapon});
      const k = Math.min(300, amount * 2.4) * e.knock;
      if (k > 12) { const nd = d || 1; this.pushTank(t, dx / nd * k, dy / nd * k - k * 0.25); }
    }
    if (this.turnStats && e.owner >= 0) for (const t of this.tanks) {
      if (t.alive && t.index !== e.owner) this.turnStats.minDist = Math.min(this.turnStats.minDist, Math.hypot(t.x - x, t.cy - y));
    }
    if (e.slow && !this.instant) this.slowMo(e.slow[0], e.slow[1]);
    this.emit({t: "boom", x, y, r: e.r, kind: e.kind, color: e.color, soft: e.soft, weapon: e.weapon, dmg: e.dmg, style: e.style, punch: e.punch, shake: e.shake});
  }

  /** Command. Restores hit points (up to the maximum) and tells the view. */
  heal(t, amount) {
    const gained = Math.min(amount, t.maxHp - t.hp);
    t.hp += gained; this.emit({t: "heal", tank: t.index, x: t.x, y: t.y - 30, amount: Math.round(gained)});
  }

  /**
   * Command. Hit-stop: runs the game at `scale` of real time for `seconds` of real time. The longer of two overlapping calls wins.
   * Only the view's clock changes: every physics step is the same, so shots stay reproducible.
   */
  slowMo(scale, seconds) { if (seconds > this.slow.left) this.slow = {scale, left: seconds}; }

  /** Command. Freezes a tank: it cannot drive and its power is capped on its next turn. Tells the view. */
  freeze(t) { if (!t.alive) return; t.frozen = t.index === this.cur ? 2 : 1; this.emit({t: "status", name: "frozen", tank: t.index, x: t.x, y: t.cy}); }

  /** Command. Glues a tank to the ground: it cannot drive on its next turn. Tells the view. */
  glue(t) { if (!t.alive) return; t.stuck = Math.max(t.stuck, 1); this.emit({t: "status", name: "glued", tank: t.index, x: t.x, y: t.cy}); }

  /** Command. Covers a tank in cream (a visual gag) and cuts its power on its next turn. Tells the view. */
  pie(t) { if (!t.alive) return; t.pied = t.index === this.cur ? 2 : 1; this.emit({t: "status", name: "pied", tank: t.index, x: t.x, y: t.cy}); }

  /** Query. Living tanks (dummies too) within `r` of a point, nearest first. */
  tanksNear(x, y, r) { return this.tanks.filter((t) => t.alive && Math.hypot(t.x - x, t.cy - y) <= r).sort((a, b) => Math.hypot(a.x - x, a.cy - y) - Math.hypot(b.x - x, b.cy - y)); }

  /** Command. Moves a tank to (x, y), lets it settle on the ground there and tells the view (it draws the warp at both ends). */
  teleport(t, x, y) {
    const from = {x: t.x, y: t.cy};
    this.placeTank(t, x, y);
    this.emit({t: "teleport", tank: t.index, x: t.x, y: t.cy, fromX: from.x, fromY: from.y});
  }

  /** Command. Gives a tank a push (px/s); it flies until it lands. */
  pushTank(t, vx, vy) {
    if (!t.alive) return;  // a tank killed by the same blast must stay at rest, or the turn never ends
    t.vx += vx; t.vy += vy;
    if (!t.air) { t.air = true; t.fallFrom = t.y; }
  }

  /**
   * Command. Hurts a tank. A shield soaks damage first. Scores points for the owner (damage to other tanks adds to the
   * score, damage to yourself takes half off) and awards a kill bonus.
   *
   * @param {Tank} t
   * @param {number} amount - hit points, may be fractional
   * @param {{owner?:number, weapon?:string, dot?:boolean, noScore?:boolean}} [src]
   */
  damage(t, amount, src = {}) {
    if (!t.alive || amount <= 0) return;
    if (t.shield > 0) {
      const soaked = Math.min(t.shield, amount); t.shield -= soaked; amount -= soaked;
      this.emit({t: "shieldHit", tank: t.index, x: t.x, y: t.cy, left: t.shield});
      if (amount <= 0) return;
    }
    amount = Math.min(amount, t.hp);
    t.hp -= amount; t.hurt = 1;
    const owner = src.owner ?? -1;
    if (!src.noScore && owner >= 0 && this.players[owner]) {
      const mine = owner === t.index;
      const pts = mine ? -amount * SELF_HIT_FACTOR : (t.dummy && this.cfg.mode !== "sandbox" ? 0 : amount);
      this.players[owner].score += pts; this.players[owner].roundScore += pts;
      if (!mine && this.turnStats && this.turnStats.owner === owner) this.turnStats.dealt += amount;
    }
    if (src.dot) {
      t.dotAcc = (t.dotAcc ?? 0) + amount;
      if (t.dotAcc >= 3) { this.emit({t: "damage", tank: t.index, x: t.x, y: t.y - 30, amount: Math.round(t.dotAcc), dot: true}); t.dotAcc = 0; }
    } else this.emit({t: "damage", tank: t.index, x: t.x, y: t.y - 30, amount: Math.round(amount)});
    if (t.hp <= 0.001) this.killTank(t, src);
  }

  /** Command. Destroys a tank; the killer gets the bonus. */
  killTank(t, src = {}) {
    t.hp = 0; t.alive = false; t.shield = 0; t.air = false; t.vx = 0; t.vy = 0;
    const owner = src.owner ?? -1;
    if (owner >= 0 && owner !== t.index && !t.dummy && this.players[owner] && !src.noScore) { this.players[owner].score += KILL_BONUS; this.players[owner].roundScore += KILL_BONUS; }
    if (!this.instant && !t.dummy) this.slowMo(KILL_SLOW[0], KILL_SLOW[1]);
    this.emit({t: "kill", tank: t.index, x: t.x, y: t.cy, color: t.color});
    if (t.dummy && this.cfg.mode === "sandbox") this.respawns.push({t: DUMMY_RESPAWN, tank: t});
    this.terrain.carveCircle(t.x, t.cy, 8, true);
  }

  /** Command. Sandbox only: brings destroyed dummies back at a new spot. */
  stepRespawns(h) {
    if (!this.respawns.length) return;
    for (const r of this.respawns) r.t -= h;
    const due = this.respawns.filter((r) => r.t <= 0);
    if (!due.length) return;
    this.respawns = this.respawns.filter((r) => r.t > 0);
    for (const r of due) {
      const x = this.rng.range(80, this.terrain.w - 80), t = r.tank;
      t.x = x; t.y = this.terrain.floorBelow(x, 0) - 1; t.hp = t.maxHp; t.alive = true; t.vx = 0; t.vy = 0; t.air = false;
      this.settleTankNow(t);
      this.emit({t: "spawn", tank: t.index, x: t.x, y: t.y});
    }
  }

  /** Command. Adds a persistent area effect: `{x, y, r, life, owner, tick(g, zone, h), blocks, look}`. */
  addZone(z) { const zone = {age: 0, blocks: false, ...z}; this.zones.push(zone); return zone; }

  /** Command. Runs zone ticks and removes expired zones. */
  stepZones(h) {
    if (!this.zones.length) return;
    for (const z of this.zones) { z.age += h; z.life -= h; z.tick?.(this, z, h); }
    this.zones = this.zones.filter((z) => z.life > 0 && !z.dead);
  }

  // ---------------------------------------------------------------- tanks on the ground

  /**
   * Query. Ground height under a tank at column x, looking from just above its feet: the highest of three sample
   * points under the tracks. If the tank is inside ground the surface above it is returned.
   */
  supportAt(x, fromY) {
    const t = this.terrain;
    let best = Infinity;
    for (const dx of [-TANK_HALF, 0, TANK_HALF]) {
      const cx = Math.floor(x + dx), start = Math.floor(fromY) - 6;
      let y = start;
      if (t.get(cx, y) !== AIR) { let up = 0; while (t.get(cx, y - 1) !== AIR && up < 70) { y--; up++; } }
      else y = t.floorBelow(cx, y);
      best = Math.min(best, y);
    }
    return best;
  }

  /** Command. Puts a tank on the ground at its x with no falling or damage (setup, teleports). */
  settleTankNow(t) {
    t.y = Math.min(this.supportAt(t.x, t.y), this.terrain.h); t.vx = 0; t.vy = 0; t.air = false; t.fallFrom = t.y; this.updateTilt(t);
  }

  /** Command. Updates the tilt from the ground under the left and right track. */
  updateTilt(t) {
    const l = this.terrain.floorBelow(t.x - TANK_HALF, t.y - 10), r = this.terrain.floorBelow(t.x + TANK_HALF, t.y - 10);
    const target = Math.atan2(Math.max(-9, Math.min(9, r - l)), TANK_HALF * 2);
    t.tilt += (target - t.tilt) * 0.35;
  }

  /** Command. Gravity, landing, climbing out of buried ground, falling out of the world, small timers. */
  stepTank(t, h) {
    if (!t.alive) return;
    t.recoil = Math.max(0, t.recoil - h * 5); t.hurt = Math.max(0, t.hurt - h * 4);
    const tr = this.terrain, sup = this.supportAt(t.x, t.y);
    if (t.air || sup - t.y > 4) {
      if (!t.air) { t.air = true; t.fallFrom = t.y; }
      t.vy += GRAVITY * h; t.y += t.vy * h; t.x += t.vx * h; t.vx *= Math.max(0, 1 - 0.8 * h);
      if (t.x < 12 || t.x > tr.w - 12) { t.x = Math.max(12, Math.min(tr.w - 12, t.x)); t.vx = 0; }
      if (tr.get(Math.floor(t.x + Math.sign(t.vx) * 10), Math.floor(t.y - 8)) !== AIR) t.vx = 0;
      const ground = this.supportAt(t.x, t.y - 8);
      if (t.vy >= 0 && t.y >= ground) {
        const fall = t.y - t.fallFrom;
        t.y = ground; t.air = false; t.vx = 0; t.vy = 0;
        if (fall > MAX_FALL_SAFE) this.damage(t, (fall - MAX_FALL_SAFE) * 0.4, {noScore: true});
        this.emit({t: "land", tank: t.index, x: t.x, y: t.y, fall});
      } else if (t.vy < 0 && tr.get(Math.floor(t.x), Math.floor(t.y - 22)) !== AIR) t.vy = 0;
      if (t.y > tr.h + 40 && !tr.floorSolid) { this.emit({t: "splash", x: t.x, y: tr.h}); this.killTank(t, {owner: -1}); }
    } else if (sup < t.y - 0.4) t.y = Math.max(sup, t.y - 5);
    else t.y = sup;
    this.updateTilt(t);
    if (t.burn > 0) t.burn -= h;
  }

  /** Command. Moves a tank to (x, y) at once and lets it settle (teleport weapons). */
  placeTank(t, x, y) {
    t.x = Math.max(12, Math.min(this.terrain.w - 12, x)); t.y = y; t.vx = 0; t.vy = 0; t.air = false;
    this.settleTankNow(t);
  }

  // ---------------------------------------------------------------- helpers for weapons and the view

  /** Query. Living tanks that are not `t`. Dummies count as targets. */
  enemiesOf(t) { return this.tanks.filter((o) => o.alive && o !== t); }

  /** Query. The closest living tank to a point, optionally excluding one tank. */
  nearestTank(x, y, except = null) {
    let best = null, bd = Infinity;
    for (const t of this.tanks) { if (!t.alive || t === except) continue; const d = Math.hypot(t.x - x, t.cy - y); if (d < bd) { bd = d; best = t; } }
    return best;
  }

  /** Command. Tells the view something happened (it drains `events` every frame). */
  emit(e) { this.events.push(e); }

  /**
   * Command. Adds a visual beam or bolt (it only draws; damage is dealt by the caller). Fields left undefined keep their
   * default: a caller that passes `life: undefined` must not make the beam vanish at once.
   */
  addBeam(b) {
    const given = Object.fromEntries(Object.entries(b).filter(([, value]) => value !== undefined));
    this.beams.push({age: 0, life: 0.25, width: 3, color: "#ff5a5a", ...given});
  }

  /** Command. Spawns grains of loose dirt that fall and pile up. */
  addGrains(x, y, n, o = {}) {
    for (let i = 0; i < n; i++) this.grains.push({x: x + this.rng.range(-(o.spread ?? 6), o.spread ?? 6), y: y + this.rng.range(-(o.spreadY ?? 4), o.spreadY ?? 4), vx: this.rng.range(-(o.vx ?? 20), o.vx ?? 20), vy: o.vy ?? 0, mat: o.mat});
  }

  /** Command. Spawns burning flames that spread over the ground. */
  addFlames(x, y, n, o = {}) {
    for (let i = 0; i < n; i++) this.flames.push({x: x + this.rng.range(-4, 4), y: y + this.rng.range(-4, 4), vx: this.rng.range(-(o.vx ?? 60), o.vx ?? 60), vy: o.vy ?? -this.rng.range(20, 120), life: (o.life ?? 5) * this.rng.range(0.7, 1.2), stuck: false, owner: o.owner ?? -1, weapon: o.weapon, dps: o.dps ?? 4, kind: o.kind, rock: o.rock});
  }

  // ---------------------------------------------------------------- save, load, replay

  /** Query. True when the world is still: a snapshot is only valid then. */
  get still() { return !this.projectiles.length && !this.flames.length && !this.grains.length && !this.chunks.length && !this.timers.length && !this.zones.length && this.tanks.every((t) => !t.air); }

  /**
   * Query. A JSON-safe copy of the whole game (terrain included). Valid in the aim phase, the draft and between rounds.
   *
   * @returns {object}
   */
  snapshot() {
    if (this.phase === "busy" && !this.still) throw new Error("snapshot: the world is not still");
    return {
      v: 1, cfg: this.cfg, round: this.round, cur: this.cur, turnNo: this.turnNo, wind: this.wind, time: this.time, rng: this.rng.s,
      phase: this.phase === "busy" ? "aim" : this.phase, theme: this.theme, chunkId: this.chunkId, projId: this.projId, turnLeft: this.turnLeft,
      players: this.players.map((p) => ({...p, arsenal: p.arsenal.slice()})),
      tanks: this.tanks.map((t) => ({index: t.index, name: t.name, color: t.color, dummy: t.dummy, x: t.x, y: t.y, hp: t.hp, maxHp: t.maxHp, alive: t.alive, shield: t.shield, reflect: t.reflect, frozen: t.frozen, pied: t.pied, stuck: t.stuck, fuel: t.fuel, maxFuel: t.maxFuel, angle: t.angle, power: t.power, sel: t.sel, face: t.face, ai: t.ai ? t.ai.level.id : null, weapons: t.weapons.map((w) => ({id: w.id, left: Number.isFinite(w.left) ? w.left : "inf"}))})),
      terrain: this.terrain ? this.terrain.encode() : null, floorSolid: this.terrain?.floorSolid ?? true, draft: copyOrNull(this.draft), puzzle: copyOrNull(this.puzzle), result: copyOrNull(this.result),
    };
  }

  /**
   * Command. Rebuilds a game from `snapshot()` output.
   *
   * @param {object} snap
   * @param {{instant?: boolean}} [opts]
   * @returns {Game}
   */
  static restore(snap, opts = {}) {
    const g = new Game(snap.cfg, opts);
    g.round = snap.round; g.cur = snap.cur; g.turnNo = snap.turnNo; g.wind = snap.wind; g.time = snap.time; g.rng.s = snap.rng;
    g.phase = snap.phase; g.theme = snap.theme; g.chunkId = snap.chunkId; g.projId = snap.projId; g.turnLeft = snap.turnLeft;
    g.players = snap.players.map((p) => ({...p, arsenal: p.arsenal.slice()}));
    g.terrain = snap.terrain ? Terrain.decode(snap.terrain, W, H, snap.floorSolid) : null;
    if (g.terrain) g.terrain.changeBox = {x0: W, y0: H, x1: -1, y1: -1};
    g.draft = copyOrNull(snap.draft); g.puzzle = copyOrNull(snap.puzzle); g.result = copyOrNull(snap.result);  // copies: a snapshot kept for undo or replay must not change when the live game does
    g.tanks = snap.tanks.map((s) => {
      const t = new Tank(s.index, {name: s.name, color: s.color}, {x: s.x, y: s.y}, {hp: s.maxHp, fuel: s.maxFuel});
      Object.assign(t, {dummy: s.dummy, hp: s.hp, alive: s.alive, shield: s.shield, reflect: s.reflect, frozen: s.frozen ?? 0, pied: s.pied ?? 0, stuck: s.stuck ?? 0, fuel: s.fuel, angle: s.angle, power: s.power, sel: s.sel, face: s.face});
      t.weapons = s.weapons.map((w) => ({id: w.id, left: w.left === "inf" ? Infinity : w.left}));
      t.ai = s.ai ? {level: AI_LEVELS.find((l) => l.id === s.ai), phase: "think", timer: g.instant ? 0 : AI_THINK_TIME} : null;
      return t;
    });
    for (const t of g.tanks) t.tilt = 0;
    if (g.tanks.length && g.phase === "aim") g.turnStats = {owner: g.cur, dealt: 0, minDist: Infinity, hit: false};
    return g;
  }
}
