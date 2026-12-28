/**
 * The runtime side of Act III (the FrontRuntime owns one `ActThree`): what a mission of Act III sets up when it starts (supplies, the convoy, the tank, the landing boats), and the three step kinds
 * the runtime has no case for: `escort` (the trucks of the convoy reach the depot), `destroy` (the four Blast Kegs on the viaduct are blown; the span then falls once you are across) and
 * `strike` (a smoke grenade near a stronghold calls a squadron of bombers; three strongholds bombed ends the step).
 */
import {ITEM} from "../items.js";
import {ID} from "../blocks.js";
import {hurtPlane} from "../fleet/combat.js";
import {PlaneBrain} from "../fleet/ai.js";
import {centreZ} from "./route.js";
import {STEEL, SHORE_BOATS, STRONGHOLDS, VIADUCT, VIADUCT_Y, DECK, chargeSpots} from "./act3.js";
import {SEA_Y} from "./age.js";
import {Convoy} from "./convoy.js";
import {ensureTank} from "./tank.js";

/** A landing boat floats one block over the sea's surface (the game's rowboat). */
const BOAT_SURFACE = 1;
/** A rowboat faces east: yaw -PI/2 (motorpool.js). */
const EAST = -Math.PI / 2;
/** The span falls once the player is this many blocks east of its end; it goes this many columns of the deck per frame, west to east (a block edit costs a mesh update, so it is spread over about a second). */
const SAFE_EAST = 6, FALL_COLUMNS = 4;
/** A smoke grenade within this many blocks of a stronghold's middle calls a squadron to it. Seconds between looks at the smoke. */
const MARK_RADIUS = 20, MARK_LOOK = 0.25;
/** The squadron: bombers, their lateral spacing (blocks) and the stagger between them along the road, the height over the stronghold, how far before the stronghold they start and how far past it they fly. */
const SQUAD = {planes: 3, lateral: 9, stagger: 30, height: 70, approach: 420, exit: 700};
/** A bomber drops while the target is between these two distances (blocks) ahead of it. A bomb carries the plane's speed and falls about 88 blocks forward from the height of the run: the window is centred on that. */
const DROP_FROM = 120, DROP_TO = 40;
/** A bomb that blows this near (blocks, flat) a stronghold's middle is a hit; this many hits finish the stronghold. */
const HIT_COUNT = 3;
/** Flak: every FLAK_EVERY seconds each flak gun within FLAK_RANGE blocks of a squadron plane hurts it by FLAK_DAMAGE (a bomber has 140). */
const FLAK_EVERY = 1.5, FLAK_RANGE = 130, FLAK_DAMAGE = 5;
/** Seconds before a lost squadron may be called again. */
const RECALL_SECONDS = 6;

/**
 * Pure function. Whether a bomber at x should drop on a target at tx while flying east: the target lies between DROP_TO and DROP_FROM blocks ahead.
 * @example dropping(4000, 5000) // false (1000 ahead: too early)
 * @example dropping(4900, 5000) // true (100 ahead)
 * @example dropping(5010, 5000) // false (past it)
 */
export const dropping = (x, tx) => tx - x <= DROP_FROM && tx - x >= DROP_TO;

/**
 * Pure function. The three waypoints (world [x, y, z]) of a squadron plane's run over a target: before it, past it, far past it.
 * @param {number} tx @param {number} ty @param {number} tz @param {number} lane - the plane's lateral offset
 * @example runRoute(1000, 50, 0, 24).map(p => p[0]) // [580, 1260, 1700]
 */
export const runRoute = (tx, ty, tz, lane) => [[tx - SQUAD.approach, ty + SQUAD.height, tz + lane], [tx + 260, ty + SQUAD.height, tz + lane], [tx + SQUAD.exit, ty + SQUAD.height, tz + lane]];

/** The brain of a squadron bomber: flies its route like a convoy plane and holds the bomb key down while the target is in the drop window (the fleet's bombs, fleet/combat.js, are the real ones). */
class StrikeBrain extends PlaneBrain {
  /** @param {number[][]} route @param {number} targetX */
  constructor(route, targetX) { super({role: "route", anchor: route.at(-1), route}); this.targetX = targetX; }

  /** Command. One decision; presses the bomb key over the target. */
  think(dt, asm, c) { super.think(dt, asm, c); c.keys.bomb = dropping(asm.pos[0], this.targetX) && this.leg <= 1 ? 1 : 0; }
}

/**
 * Query. How many of a list of Blast Keg blocks have gone off: a keg is gone when its block is loaded and is no keg.
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world @param {number[][]} blocks - world [x, y, z] of each keg
 */
export const kegsGone = (world, blocks) => blocks.filter(([x, y, z]) => { const id = world.getBlock(x, y, z); return id >= 0 && id !== ID.blast_keg; }).length;

export class ActThree {
  /** @param {import("./runtime.js").FrontRuntime} rt */
  constructor(rt) {
    this.rt = rt;
    this.convoy = null;
    this.fall = null; // the span's fall: {queue: the columns (local x) still standing}, once it has begun
    this.strike = {done: STRONGHOLDS.sites.map(() => 0), run: null, seen: new WeakSet(), look: 0, flak: 0, wait: 0, bombs: new Map()};
  }

  /** Query. The game and the Front's origin ([x, z]). */
  get g() { return this.rt.g; }
  get origin() { return this.rt.site.origin; }

  /** Command. Gives a mission's supplies (the rows' `supply`): only what the pack lacks, so a pack with more is left alone. Mutates the pack, drops what does not fit. @param {{supply?: [string, number][]}} m */
  giveSupplies(m) {
    const g = this.g, b = g.player.body;
    for (const [key, n] of m.supply ?? []) {
      const missing = n - g.inventory.count(key);
      if (missing <= 0) continue;
      const left = g.inventory.add(ITEM[key], missing);
      if (left) g.drops.spawn({id: ITEM[key], n: left}, [b.x, b.y + 1, b.z]);
    }
  }

  /** Command. A mission of Act III starts (the runtime's `enter`): supplies, and what the mission needs in the world. Mutates the world's creatures, boats and vehicles. @param {{id: string, supply?: [string, number][]}} m */
  enter(m) {
    const g = this.g, done = this.rt.state.done.includes(m.id);
    if (this.convoy && m.id !== "convoy") { this.convoy.clear(); this.convoy = null; }
    if (done) return;
    this.giveSupplies(m);
    if (m.id === "convoy") this.startConvoy();
    if (m.id === "steelfield") ensureTank(g, this.rt.site, STEEL.tank);
    if (m.id === "longshore") this.moorBoats();
    if (m.id === "skyhammer") this.strike.wait = 0;
  }

  /** Command. The trucks of the convoy, once (a convoy already on the road stays). */
  startConvoy() {
    this.convoy ??= new Convoy(this.g, this.rt.site, (x0, x1) => this.rt.keysOf(x0, x1), this.rt.isDown);
    if (!this.convoy.trucks().length) this.convoy.spawn();
  }

  /** Command. The landing boats beside the carrier (the ones missing are made). */
  moorBoats() {
    const g = this.g, [ox, oz] = this.origin;
    for (const b of SHORE_BOATS) {
      const id = `front:boat:${b.key}`;
      if (g.boats.list.some(o => o.id === id)) continue;
      g.boats.spawn({id, key: id, x: b.x + ox, z: Math.round(centreZ(b.x) + b.dz) + oz, y: SEA_Y + BOAT_SURFACE, yaw: EAST});
    }
  }

  /** Query. The world block position [x, y, z] of each Blast Kegs of the viaduct. */
  chargeBlocks() { return chargeSpots().map(([x, y, dz]) => [x + this.origin[0], y, Math.round(centreZ(x)) + dz + this.origin[1]]); }

  /** Query. How many of the viaduct's kegs have gone off: a keg is gone when its block is loaded and is no keg. */
  chargesBlown() { return kegsGone(this.g.world, this.chargeBlocks()); }

  /** Query. How a step of Act III stands: {done, progress}, or undefined for a kind that is not Act III's. @param {object} s - the step */
  stepState(s) {
    if (s.kind === "escort") return this.escortState(s);
    if (s.kind === "destroy") { const n = this.chargesBlown(), all = chargeSpots().length; return {done: n >= all, progress: `${n} of ${all} charges blown`}; }
    if (s.kind === "strike") { const n = this.strike.done.filter(h => h >= HIT_COUNT).length, all = this.strike.done.length; return {done: n >= all, progress: `${n} of ${all} strongholds bombed`}; }
    return undefined;
  }

  /** Query. The convoy's state: done when a truck is at the depot; the trucks left and the distance of the lead. */
  escortState(s) {
    const trucks = this.convoy?.trucks() ?? [], lead = this.convoy?.leadX() ?? -Infinity;
    if (lead >= s.to) return {done: true, progress: null};
    return {done: false, progress: trucks.length ? `${trucks.length} of 3 trucks, ${Math.max(0, Math.round(s.to - lead))} blocks to go` : "The convoy is lost"};
  }

  /** Command. One frame of Act III's running parts, for the mission the player is in. @param {number} dt @param {string} missionId */
  update(dt, missionId) {
    if (missionId === "convoy" && this.convoy) { this.convoy.update(dt); this.watchConvoy(); }
    if (missionId === "viaduct" || this.fall?.queue.length) this.updateSpan();
    if (missionId === "skyhammer") this.updateStrike(dt);
  }

  /** Command. A convoy that lost every truck starts again at the road's start, once. */
  watchConvoy() {
    if (this.convoy.trucks().length || this.rt.state.done.includes("convoy")) return;
    this.rt.say("The convoy was lost. Fresh trucks wait at the gate.");
    this.convoy.spawn();
  }

  /**
   * Command. The viaduct: once every keg is blown and the player stands east of the span, the deck falls column by column, from the east end to the west (the end nearest the player is loaded).
   * A column whose chunk is not loaded waits its turn again (the world cannot be edited there). Mutates the world's blocks.
   */
  updateSpan() {
    const x = this.rt.localX;
    if (!this.fall && x > VIADUCT.x1 + SAFE_EAST && this.chargesBlown() >= chargeSpots().length) {
      this.fall = {queue: Array.from({length: VIADUCT.x1 - VIADUCT.x0 + 1}, (_, i) => VIADUCT.x1 - i)};
      this.rt.say("The span is going down.");
    }
    if (!this.fall?.queue.length) return;
    const g = this.g, [ox, oz] = this.origin, waiting = [];
    for (let n = 0; n < FALL_COLUMNS && this.fall.queue.length; n++) {
      const lx = this.fall.queue.shift(), zc = Math.round(centreZ(lx));
      if (g.world.getBlock(lx + ox, VIADUCT_Y, zc + oz) < 0) { waiting.push(lx); continue; }
      for (let z = zc - DECK.half - 1; z <= zc + DECK.half + 1; z++) for (let y = VIADUCT_Y - 1; y <= VIADUCT_Y + DECK.truss; y++) {
        if (g.world.getBlock(lx + ox, y, z + oz) > 0) g.sim.set(lx + ox, y, z + oz, 0);
      }
      if (lx % DECK.post === 0) { g.particles.burst([lx + ox, VIADUCT_Y, zc + oz], [0.4, 0.38, 0.36], 14, 4, 0.3, 1.2, -0.5); g.sound("explosion_small", lx + ox, VIADUCT_Y, zc + oz, {volume: 0.5}); }
    }
    this.fall.queue.push(...waiting);
  }

  /** Query. The world [x, y, z] of a stronghold's middle (the ground there from the generator). @param {number} i */
  strongholdAt(i) {
    const {x, dz} = STRONGHOLDS.sites[i], z = Math.round(centreZ(x)) + dz;
    return [x + this.origin[0], this.rt.gen.groundAt(x, z), z + this.origin[1]];
  }

  /** Command. The strike: looks at the smoke clouds, sends squadrons, counts the bombs that fall near a stronghold, lets the flak shoot at the planes. Mutates the fleet's planes. @param {number} dt */
  updateStrike(dt) {
    const st = this.strike, g = this.g;
    st.wait = Math.max(0, st.wait - dt);
    this.countBlasts();
    if (st.run) this.flyRun(dt);
    if ((st.look -= dt) > 0) return;
    st.look = MARK_LOOK;
    if (st.run || st.wait > 0) return;
    for (const cloud of g.arsenal.shots.clouds.list) {
      if (st.seen.has(cloud)) continue;
      st.seen.add(cloud);
      const i = STRONGHOLDS.sites.findIndex((_, k) => st.done[k] < HIT_COUNT && Math.hypot(cloud.pos[0] - this.strongholdAt(k)[0], cloud.pos[2] - this.strongholdAt(k)[2]) < MARK_RADIUS);
      if (i >= 0) { this.callSquadron(i); return; }
    }
  }

  /** Command. Sends a squadron of bombers over a stronghold. Mutates the fleet (new planes). @param {number} i */
  callSquadron(i) {
    const g = this.g, [tx, ty, tz] = this.strongholdAt(i), planes = [];
    for (let k = 0; k < SQUAD.planes; k++) {
      const lane = (k - (SQUAD.planes - 1) / 2) * SQUAD.lateral, route = runRoute(tx, ty, tz, lane), start = [route[0][0] - k * SQUAD.stagger, route[0][1], route[0][2]];
      planes.push(g.fleet.spawnFlyer({type: "bomber", team: "ally", name: "Vanguard Bomber", x: start[0], y: start[1], z: start[2], yaw: EAST, speed: 38, brain: new StrikeBrain(route, tx), mission: true}));
    }
    this.strike.run = {target: i, planes, flak: FLAK_EVERY};
    this.rt.say(`Smoke marked. Squadron inbound on stronghold ${i + 1}.`);
  }

  /** Command. A squadron's run: flak hurts it, planes that finished (or died) are removed, and the run ends when none is left. @param {number} dt */
  flyRun(dt) {
    const g = this.g, st = this.strike, run = st.run;
    run.flak -= dt;
    const shoot = run.flak <= 0;
    if (shoot) run.flak = FLAK_EVERY;
    run.planes = run.planes.filter(a => {
      const c = a.controller;
      if (a.dead || c.dying) return false;
      if (c.brain.done) { g.assemblies.remove(a); return false; }
      if (shoot) for (const m of g.mobs.near(a.pos, FLAK_RANGE)) if (m.kind === "fr_flak" && m.health > 0) {
        hurtPlane(a, FLAK_DAMAGE);
        g.particles.burst([a.pos[0] + (Math.random() - 0.5) * 8, a.pos[1] + (Math.random() - 0.5) * 4, a.pos[2] + (Math.random() - 0.5) * 8], [0.25, 0.22, 0.2], 10, 3, 0.4, 0.9, 0);
        g.sound("explosion_small", a.pos[0], a.pos[1], a.pos[2], {volume: 0.4});
      }
      return true;
    });
    if (run.planes.length) return;
    st.run = null; st.wait = RECALL_SECONDS;
    if (st.done[run.target] < HIT_COUNT) this.rt.say("The squadron is gone. Mark the stronghold again (take out its flak first).");
  }

  /** Command. Counts the bombs of the squadron: one that left the fleet's bomb list blew up where it was last seen. */
  countBlasts() {
    const st = this.strike, now = new Set(this.g.fleet.bombs.list);
    for (const [bomb, at] of st.bombs) if (!now.has(bomb)) { st.bombs.delete(bomb); this.hit(at); }
    for (const bomb of now) st.bombs.set(bomb, [...bomb.pos]);
  }

  /** Command. A bomb fell at a point (world): a hit for the stronghold it fell in. @param {number[]} at */
  hit(at) {
    const st = this.strike;
    STRONGHOLDS.sites.forEach((_, i) => {
      const [x, , z] = this.strongholdAt(i);
      if (st.done[i] >= HIT_COUNT || Math.hypot(at[0] - x, at[2] - z) > STRONGHOLDS.radius) return;
      if (++st.done[i] >= HIT_COUNT) this.rt.say(`Stronghold ${i + 1} is down. ${st.done.filter(h => h >= HIT_COUNT).length} of ${st.done.length}.`);
    });
  }

  /** Command. Drops what the mission made (the runtime is disposed): the trucks go, the planes of the run go. */
  clear() {
    this.convoy?.clear(); this.convoy = null;
    for (const a of this.strike.run?.planes ?? []) this.g.assemblies.remove(a);
    this.strike.run = null;
  }
}

