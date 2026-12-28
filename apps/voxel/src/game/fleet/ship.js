/**
 * Warships: the gunboat, the destroyer, the landing craft and the submarine. Assemblies like the planes (plane.js): you take the helm (a `pilot_seat` block), W and S set the
 * throttle, the mouse turns the ship and aims the guns, left click fires the deck gun (an arcing shell, combat.js Shells), the destroyer's anti-air guns
 * shoot planes by themselves. A ship floats at the sea level (SEA), stays level and never leaves the water; the landing craft's bow ramp may touch a beach so
 * the squad (stowed while you hold the helm) can wade ashore the moment you let go.
 *
 * Local frame: as the planes: the bow points to -z, x is across, the floor is the layer y = 0 (you stand at y = 1) and the keel is the layer y = -1.
 */
import {Assembly} from "../assembly/assembly.js";
import {VoxelGrid} from "../assembly/grid.js";
import {quatFromYaw} from "../assembly/math.js";
import {ID, SOLID, blocks} from "../blocks.js";
import {SEA} from "../constants.js";
import {angleDiff} from "../space/flight.js";
import {approachBy, PALETTE} from "./plane.js";
import {addSeats, ejectCrew, crewKind} from "../vehicles/seats.js";

/** Kind name of a ship assembly. */
export const SHIP_KIND = "warship";
/** How fast the throttle lever moves (share of full per second). */
const THROTTLE_RATE = 0.5;
/** A ship backs at this share of its full speed. */
const BACK_SHARE = 0.4;
/** A ship turns at this share of its turn rate when dead in the water, rising to the full rate at its top speed. */
const TURN_AT_REST = 0.25;
/** Probe heights over the floor checked for solid blocks, and the seconds a stuck ship backs away. */
const PROBE_Y = [0.1, 1.5];
/** A sinking ship goes down at this speed (blocks per second) and is gone after SINK_SECONDS. */
const SINK_SPEED = 2.5, SINK_SECONDS = 9;
/** A submarine (a registry row with `dive`) runs DIVE_DEPTH blocks lower when submerged (only its periscope shows) and changes depth at most DIVE_SPEED blocks per second. */
export const DIVE_DEPTH = 4, DIVE_SPEED = 2;
/** The water a submarine needs to dive: this many blocks under the sea's top cell at its middle and at DIVE_PROBE blocks round it (the hull reaches 3 under its floor: a technical limit, the hull would sit in the seabed). */
export const DIVE_WATER = DIVE_DEPTH + 4, DIVE_PROBE = 6;

/** Pure function. The half width of a hull at a local z for a half length: the bow tapers to a point over its first third. @example hullHalf(-13, 13, 3) // 0 @example hullHalf(0, 13, 3) // 3 */
export const hullHalf = (z, half, beam) => {
  const t = (z + half) / (2 * half);
  return t < 0.12 ? 0 : t < 0.25 ? Math.floor(beam / 3) : t < 0.38 ? Math.floor(beam * 2 / 3) : t < 0.9 ? beam : Math.max(1, beam - 1);
};

/**
 * Pure function. A hull's blocks as a cell map: deck (the floor layer), keel row, gunwales (a rail along each side) and a bow of the given kind.
 * @param {string} team @param {number} half - half length @param {number} beam - half width at the widest
 * @param {boolean} flat - true: a landing craft (a straight hull, an open bow ramp)
 */
function hullCells(team, half, beam, flat) {
  const {body, wing} = PALETTE[team], cells = new Map();
  const put = (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]);
  for (let z = -half; z <= half; z++) {
    const hw = flat ? beam : hullHalf(z, half, beam);
    for (let x = -hw; x <= hw; x++) {
      put(x, 0, z, ID.hull_floor);
      if (Math.abs(x) < hw || hw === 0) put(x, -1, z, ID.hull_dark);
      if (Math.abs(x) === hw && !(flat && z === -half)) put(x, 1, z, wing);
    }
  }
  if (!flat) for (let x = -beam; x <= beam; x++) put(x, 1, half, body);
  return {cells, put};
}

/** Pilot console cells of the ships (the wheelhouse). */
const GUNBOAT_PILOT = [0, 1, 1], DESTROYER_PILOT = [0, 1, 1], LANDING_PILOT = [0, 1, 6], SUB_PILOT = [0, 1, 2];
/** The conning tower of the submarine spans z 1 to this cell: the pilot seat at z 2 and the helmsman behind it (at z 3), the back wall here. */
const SUB_TOWER_BACK = 4;

/** Pure function. A gunboat's blocks: a small fast hull, a glass wheelhouse and one deck gun forward. @example gunboatBlocks().some(c => c[3] === ID.pilot_seat) // true */
export function gunboatBlocks(team = "player") {
  const {body, mark} = PALETTE[team], {cells, put} = hullCells(team, 7, 2, false);
  for (let z = 0; z <= 3; z++) for (let x = -1; x <= 1; x++) for (let y = 1; y <= 2; y++) if (Math.abs(x) === 1 || z === 0 || z === 3) put(x, y, z, y === 2 ? ID.ship_glass : body);
  for (let x = -1; x <= 1; x++) for (let z = 0; z <= 3; z++) put(x, 3, z, body);
  put(0, 1, 0, 0); put(0, 2, 0, 0); // the door
  put(...GUNBOAT_PILOT, ID.pilot_seat); // the helmsman stands behind it, at (0, 1, 2)
  put(0, 1, -3, mark); for (let z = -6; z <= -4; z++) put(0, 1, z, ID.hull_dark); // the gun and its barrel, low: the helmsman sees over them
  return [...cells.values()];
}

/**
 * Pure function. A destroyer's blocks: a long narrow hull, a bridge with a glass front, two funnels, a turret forward and another aft, and a radar mast.
 */
export function destroyerBlocks(team = "player") {
  const {body, wing, mark} = PALETTE[team], {cells, put} = hullCells(team, 14, 3, false);
  for (let z = -3; z <= 4; z++) for (let x = -2; x <= 2; x++) for (let y = 1; y <= 3; y++) if (Math.abs(x) === 2 || z === -3 || z === 4) put(x, y, z, y >= 2 && z <= -3 ? ID.ship_glass : y === 2 && Math.abs(x) === 2 ? ID.ship_glass : body);
  for (let x = -2; x <= 2; x++) for (let z = -3; z <= 4; z++) put(x, 4, z, body);
  put(0, 1, -3, 0); put(0, 2, -3, 0); // the door, bow side
  put(...DESTROYER_PILOT, ID.pilot_seat); put(-1, 1, 0, ID.hull_console); put(1, 1, 0, ID.hull_console); // the helmsman stands behind the seat, at (0, 1, 2)
  for (const z of [6, 8]) for (let y = 1; y <= 4; y++) { put(0, y, z, y === 4 ? mark : wing); put(1, y, z, y === 4 ? mark : wing); } // funnels
  for (let y = 5; y <= 7; y++) put(0, y, 0, wing); put(-1, 7, 0, wing); put(1, 7, 0, wing); // radar mast
  for (const z of [-7, 10]) { for (let x = -1; x <= 1; x++) put(x, 1, z, body); for (let k = 1; k <= 3; k++) put(0, 1, z + (z < 0 ? -k : k), ID.hull_dark); } // the turrets and barrels, low: the helmsman sees over the forward one
  return [...cells.values()];
}

/**
 * Pure function. A submarine's blocks: a round hull (four layers, y -3 to 0, slimmer at the top and bottom, a tapered bow and stern), a conning tower with the
 * pilot seat (y 1 to 3, a roof on it), a periscope on the tower and a deck gun at the bow. Submerged, only the periscope and the tower's roof stand over the water.
 */
export function submarineBlocks(team = "player") {
  const {body, wing, mark} = PALETTE[team], cells = new Map(), put = (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]);
  const half = 9, width = [1, 2, 2, 1]; // half widths of the layers y = 0, -1, -2, -3
  for (let z = -half; z <= half; z++) {
    const taper = Math.min(1, (half - Math.abs(z)) / 3); // the ends narrow to a point over three blocks
    for (let layer = 0; layer < width.length; layer++) {
      const hw = Math.max(0, Math.round(width[layer] * taper));
      if (taper === 0 && layer > 0) continue;
      for (let x = -hw; x <= hw; x++) put(x, -layer, z, layer === 0 ? ID.hull_floor : layer === 3 ? ID.hull_dark : body);
    }
  }
  for (let z = 1; z <= SUB_TOWER_BACK; z++) for (let x = -1; x <= 1; x++) for (let y = 1; y <= 3; y++) if (Math.abs(x) === 1 || z === 1 || z === SUB_TOWER_BACK) put(x, y, z, y === 2 ? ID.ship_glass : body);
  for (let z = 1; z <= SUB_TOWER_BACK; z++) for (let x = -1; x <= 1; x++) put(x, 4, z, wing);
  put(0, 1, 1, 0); put(0, 2, 1, 0); // the hatch, bow side
  put(...SUB_PILOT, ID.pilot_seat); // the helmsman stands behind it, at (0, 1, 3)
  for (let y = 5; y <= 7; y++) put(0, y, 2, ID.hull_dark); put(0, 7, 1, mark); // the periscope
  put(0, 1, -6, ID.hull_dark); put(0, 2, -6, mark); for (let z = -9; z <= -7; z++) put(0, 2, z, ID.hull_dark); // the deck gun and its barrel
  return [...cells.values()];
}

/**
 * Pure function. A landing craft's blocks: a flat straight hull with an open bow (the ramp is the last deck row: it lowers onto a beach), side rails and a small
 * wheelhouse aft. Unarmed; it carries your squad ashore.
 */
export function landingCraftBlocks(team = "player") {
  const {body} = PALETTE[team], {cells, put} = hullCells(team, 8, 3, true);
  for (let x = -2; x <= 2; x++) for (let z = 5; z <= 7; z++) for (let y = 1; y <= 2; y++) if (Math.abs(x) === 2 || z === 7) put(x, y, z, y === 2 ? ID.ship_glass : body);
  for (let x = -2; x <= 2; x++) for (let z = 5; z <= 7; z++) put(x, 3, z, body);
  put(0, 1, 5, 0); put(0, 2, 5, 0); // the door, bow side
  put(...LANDING_PILOT, ID.pilot_seat); put(-1, 1, 6, ID.hull_console); put(1, 1, 6, ID.hull_console);
  for (const x of [-2, 2]) for (let z = -6; z <= 3; z += 3) { put(x, 2, z, ID.crate); } // stowed gear along the rails
  return [...cells.values()];
}

/**
 * The ship registry. A type gives its blocks, the pilot cell and where the pilot stands, hull probes (local x, z), flight numbers: `top` (blocks per second),
 * accel and brake (per second squared), turn (radians per second), and its armament: `gun` (the deck gun's muzzle cell, seconds between shells, damage and blast
 * radius of a shell), `aa` (anti-air gun cells), `depth` (the stern rack's cell: the drop key lets a depth charge go, depth.js), `dive` (it can submerge: out of reach of
 * shells and bullets, harmed only by depth charges). `beach`: probe points (indices into `probes`) that may touch the shore.
 */
export const SHIPS = {
  gunboat: {name: "Gunboat", hp: 70, blocks: gunboatBlocks, pilot: GUNBOAT_PILOT, stand: [0.5, 1, 2.5], top: 20, accel: 7, brake: 12, turn: 1.1,
    probes: [[0, -7], [-2, -2], [2, -2], [-2, 4], [2, 4], [0, 7], [0, 0]], gun: {at: [0.5, 3, -5], reload: 1.3, damage: 22, blast: 3}, depth: {rack: [0.5, 1, 7]}},
  destroyer: {name: "Destroyer", hp: 220, blocks: destroyerBlocks, pilot: DESTROYER_PILOT, stand: [0.5, 1, 2.5], top: 14, accel: 3.5, brake: 7, turn: 0.55,
    probes: [[0, -14], [-3, -4], [3, -4], [-3, 6], [3, 6], [0, 14], [0, 0], [-2, -9], [2, -9]], gun: {at: [0.5, 3, -9], reload: 1.8, damage: 38, blast: 4},
    aa: [[0.5, 3, -7], [0.5, 3, 10]], depth: {rack: [0.5, 1, 14]}},
  landing_craft: {name: "Landing Craft", hp: 110, blocks: landingCraftBlocks, pilot: LANDING_PILOT, stand: [0.5, 1, 4.5], top: 11, accel: 3, brake: 6, turn: 0.7, beach: [0, 1, 2],
    probes: [[0, -8], [-3, -8], [3, -8], [-3, 0], [3, 0], [-3, 8], [3, 8], [0, 0]], gun: null},
  submarine: {name: "Submarine", hp: 90, blocks: submarineBlocks, pilot: SUB_PILOT, stand: [0.5, 1, 3.5], top: 8, accel: 2.5, brake: 5, turn: 0.45, dive: true,
    probes: [[0, -9], [-2, -3], [2, -3], [-2, 5], [2, 5], [0, 9], [0, 0]], gun: {at: [0.5, 2, -6], reload: 3, damage: 26, blast: 3}},
};

/** Pure function. A ship type by id (throws for an unknown one). @example shipType("gunboat").name // "Gunboat" */
export function shipType(id) {
  const t = SHIPS[id];
  if (!t) throw new Error(`fleet: unknown ship type ${id}`);
  return t;
}

/**
 * Pure function. One step of the ship model: the throttle lever moves with W and S, speed follows it, the ship turns toward the look (slowly when it hardly moves).
 *
 * @param {{yaw: number, speed: number, throttle: number}} s @param {{throttle: number, turn: number, aim?: {yaw: number, pitch: number}}} k @param {object} type @param {number} dt
 * @returns {{yaw: number, speed: number, throttle: number, vel: number[]}} vel: [vx, 0, vz]
 * @example shipStep({yaw: 0, speed: 0, throttle: 1}, {throttle: 0, turn: 0}, SHIPS.gunboat, 1).speed // 7
 * @example shipStep({yaw: 0, speed: 10, throttle: 1}, {throttle: 0, turn: 0}, SHIPS.gunboat, 1).vel[2] < -10 // true
 */
export function shipStep(s, k, type, dt) {
  const throttle = Math.max(-BACK_SHARE, Math.min(1, s.throttle + k.throttle * THROTTLE_RATE * dt));
  const want = throttle * type.top;
  const speed = approachBy(s.speed, want, (Math.abs(want) > Math.abs(s.speed) ? type.accel : type.brake) * dt);
  const way = TURN_AT_REST + (1 - TURN_AT_REST) * Math.min(1, Math.abs(speed) / type.top);
  const wantYaw = k.aim ? angleDiff(k.aim.yaw, s.yaw) : k.turn;
  const yaw = s.yaw + Math.max(-1, Math.min(1, wantYaw * (k.aim ? 2 : 1))) * type.turn * way * dt;
  return {yaw, speed, throttle, vel: [-Math.sin(yaw) * speed, 0, -Math.cos(yaw) * speed]};
}

/** Query. A ship type's block grid. */
function shipGrid(type, team) {
  const grid = new VoxelGrid(VoxelGrid.yOffsetFor(-1));
  for (const [x, y, z, id] of type.blocks(team)) grid.set(x, y, z, id);
  return grid;
}

/** The controller of a ship: keys, the aim, hull collisions, the deck gun, sinking. */
export class ShipController {
  /** @param {object} [state] - saved state (toJSON) */
  constructor(state = {}) {
    this.type = state.type ?? "gunboat";
    this.yaw = state.yaw ?? 0; this.speed = 0; this.throttle = 0;
    this.keys = {throttle: 0, turn: 0, fire: 0, drop: 0};
    /** A submarine's depth: true while it is (going) under, set by its brain; seconds until the next depth charge may go. */
    this.submerged = false; this.depthClock = 0;
    /** The deck gun's own aim {yaw, pitch}, set by a brain (the hull turns by `aim`; a pilot's look is both). */
    this.gunAim = null;
    /** Set each step while the pilot holds the helm: {yaw, pitch} of the look. */
    this.aim = null;
    this.team = state.team ?? "player"; this.brain = null; this.crewGone = false;
    this.maxHp = shipType(this.type).hp; this.hp = state.hp ?? this.maxHp; this.dying = false; this.deathClock = 0; this.reloadClock = 0; this.aaClock = 0; this.stuck = 0; this.wakeClock = 0;
    const type = shipType(this.type);
    this.hint = `Helm: W adds throttle, S cuts it, the mouse steers and aims the gun, left click fires${type.depth ? ", Q drops depth charges (they sink and go off under a submarine)" : ""}, right click lets go`;
  }

  /** Command. Reads the pilot's keys. */
  drive(dt, input) {
    void dt;
    const down = a => input.isDown(a) ? 1 : 0;
    this.keys = {throttle: down("forward") - down("back"), turn: down("left") - down("right"), fire: down("attack"), drop: down("drop")};
  }

  /** Query. The helmsman's seat in the ship's frame (feet point): pinned there while at the helm (assembly/pilot.js). */
  get seat() { return shipType(this.type).stand; }

  /** Command. The pilot let go: the throttle is cut and the ship drifts to a stop. */
  release() { this.keys = {throttle: 0, turn: 0, fire: 0, drop: 0}; this.aim = null; this.throttle = 0; }

  /** Query. Whether the hull would touch the shore or a solid at a pose: every probe needs water under the floor, and free air over it (a beaching craft's bow probes skip the water test). */
  blockedAt(world, x, y, z, yaw) {
    const type = shipType(this.type), s = Math.sin(yaw), c = Math.cos(yaw);
    for (let i = 0; i < type.probes.length; i++) {
      const [lx, lz] = type.probes[i], wx = Math.floor(x + lx * c + lz * s), wz = Math.floor(z - lx * s + lz * c);
      if (!type.beach?.includes(i) && !blocks[world.getBlock(wx, Math.floor(y - 0.5), wz)]?.liquid) return true;
      for (const ly of PROBE_Y) if (SOLID[world.getBlock(wx, Math.floor(y + ly), wz)]) return true;
    }
    return false;
  }

  /** Command. One step (the assembly calls it before it moves). */
  update(dt, asm) {
    const type = shipType(this.type), world = asm.manager.world, g = asm.manager.g, [px, py, pz] = asm.pos;
    if (this.brain) this.brain.think(dt, asm, this);
    this.reloadClock = Math.max(0, this.reloadClock - dt); this.depthClock = Math.max(0, this.depthClock - dt);
    if (this.dying) { this.sink(dt, asm); return; }
    const level = SEA + 1 - (this.submerged ? DIVE_DEPTH : 0), surfaced = py > SEA + 1 - DIVE_SPEED; // a submarine fires only with its deck out of the water
    if (this.keys.fire && type.gun && this.reloadClock <= 0 && (!type.dive || surfaced)) this.fireDeckGun(g, asm, type);
    if (this.keys.drop && type.depth && this.depthClock <= 0) { this.depthClock = g.fleet.depth.drop(asm, type.depth.rack); }
    this.aaClock = Math.max(0, this.aaClock - dt);
    const step = shipStep({yaw: this.yaw, speed: this.speed, throttle: this.throttle}, {...this.keys, aim: this.aim ?? undefined}, type, dt);
    this.speed = step.speed; this.throttle = step.throttle;
    if (!this.blockedAt(world, px, py, pz, step.yaw) || this.blockedAt(world, px, py, pz, this.yaw)) this.yaw = step.yaw; // a turn that would swing the hull into the bank does not happen
    const wedged = this.blockedAt(world, px, py, pz, this.yaw); // already touching (a bump from outside): it may move, to get clear
    let [vx, , vz] = step.vel;
    if (!wedged && this.blockedAt(world, px + vx * dt, py, pz + vz * dt, this.yaw)) {
      if (!this.blockedAt(world, px + vx * dt, py, pz, this.yaw)) vz = 0; else if (!this.blockedAt(world, px, py, pz + vz * dt, this.yaw)) vx = 0; else { vx = vz = 0; this.speed = 0; }
      this.stuck += dt;
    } else this.stuck = 0;
    asm.vel = [vx, type.dive ? Math.max(-DIVE_SPEED, Math.min(DIVE_SPEED, (level - py) * 2)) : py < SEA + 1 ? (SEA + 1 - py) * 2 : 0, vz]; // held at the sea level (a submarine goes to its depth)
    asm.quat = quatFromYaw(this.yaw);
    this.wake(dt, asm, g);
  }

  /** Command. Fires the deck gun along the aim (a ship with a brain aims by it). */
  fireDeckGun(g, asm, type) {
    const aim = this.gunAim ?? this.aim ?? {yaw: this.yaw, pitch: 0.1}, cp = Math.cos(aim.pitch);
    const dir = [-Math.sin(aim.yaw) * cp, Math.sin(aim.pitch), -Math.cos(aim.yaw) * cp], from = asm.toWorld(type.gun.at);
    this.reloadClock = type.gun.reload;
    g.fleet.shells.fire(asm, from, dir, type.gun);
  }

  /** Command. White foam behind a moving ship. */
  wake(dt, asm, g) {
    this.wakeClock -= dt;
    if (this.wakeClock > 0 || Math.abs(this.speed) < 1 || !g.particles) return;
    this.wakeClock = WAKE_PERIOD;
    const at = asm.toWorld([0.5, 0.5, shipType(this.type).probes[5]?.[1] ?? 6]);
    g.particles.add(at, [0, 0.5, 0], WAKE_RGB, WAKE_SIZE, WAKE_LIFE, 0);
  }

  /** Command. Out of health: no helm, the ship settles and goes down. */
  startDying(asm) {
    this.dying = true; this.keys = {throttle: 0, turn: 0, fire: 0, drop: 0}; this.aim = null;
    const g = asm.manager.g;
    if (g.assemblies.helm === asm) { g.assemblies.releaseHelmOnUse(); g.say("Your ship is sinking: abandon ship"); }
    if (this.brain) ejectCrew(asm, g, {kind: crewKind(this.team)}); // the crew leaps into the sea
    g.explode(asm.pos[0], asm.pos[1] + 1, asm.pos[2], 3, {});
  }

  /** Command. A sinking ship drifts to a stop and goes under; then it is gone. */
  sink(dt, asm) {
    this.deathClock += dt; this.speed *= Math.max(0, 1 - dt);
    asm.vel = [asm.vel[0] * 0.9, -SINK_SPEED, asm.vel[2] * 0.9];
    if (this.deathClock > SINK_SECONDS) asm.manager.g.assemblies.remove(asm);
  }

  /** Query. The name of the ship's type ("Gunboat"), for the captured ship's name (hijack/index.js). */
  get label() { return shipType(this.type).name; }

  toJSON() { return {type: this.type, yaw: this.yaw, team: this.team, hp: this.hp}; }
}
const WAKE_PERIOD = 0.12, WAKE_RGB = [0.92, 0.96, 1], WAKE_SIZE = 0.9, WAKE_LIFE = 1.2;

/**
 * Command. Builds a ship assembly (not added to the manager yet). The floor layer sits one block over the sea surface.
 * @param {{x: number, z: number, yaw?: number, id?: number, state?: object}} o - x, z: world position of local (0, 0): the corner of the middle floor cell
 */
export function buildShip({x, z, yaw = 0, id, state}) {
  const controller = new ShipController({yaw, ...state}), type = shipType(controller.type);
  const asm = new Assembly({grid: shipGrid(type, controller.team), pos: [x, SEA + 1, z], quat: quatFromYaw(controller.yaw), kind: SHIP_KIND, name: type.name, id});
  asm.controller = controller;
  asm.shadowPeriod = 0.3;
  asm.regen = {name: SHIP_KIND};
  addSeats(asm, controller.type); // the helmsman and the gunner you see at the controls of a ship nobody on your side sails (seats.js)
  return asm;
}

/** Command. Restores a saved ship (registered with the assembly manager as kind "warship"). */
export function restoreWarship(json, assemblies) {
  const asm = buildShip({x: json.pos[0], z: json.pos[2], id: json.id, state: json.controller ?? undefined});
  asm.setPose(json.pos, json.quat);
  return assemblies.add(asm);
}
