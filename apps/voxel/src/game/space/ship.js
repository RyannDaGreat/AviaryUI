/**
 * The spaceship: an assembly (assembly/) you walk on and fly. A cabin of hull plates with a glass cockpit at the bow, the pilot console (a helm
 * block: right click takes the controls), two engines at the stern, short wings, crates and a cot. The ship flies in two regimes (space/flight.js):
 * in the air of a world it moves as an assembly with a level floor; in space it stays where it is in the world and the Space runtime moves the
 * belt round it instead (space/index.js), so the riders' floor is still level and nothing about riding changes.
 *
 * Local frame: the bow points to -z (yaw 0 faces chart north), the floor is the layer y = 0 (you stand at y = 1), x = 0 is the middle.
 */
import {Assembly} from "../assembly/assembly.js";
import {VoxelGrid} from "../assembly/grid.js";
import {quatFromYaw} from "../assembly/math.js";
import {ID, SOLID} from "../blocks.js";
import {airStep, landingKey} from "./flight.js";

/** Probe heights (local y) checked at each probe point of a ship type: the floor, the cabin and the roof. */
const PROBE_Y = [0.1, 2, 4.5];
/** Exhaust: seconds between puffs per thruster at full thrust, puff colour, size (blocks) idling and at full thrust, life (seconds), back speed (blocks per second) idling and at full thrust. */
const EXHAUST_PERIOD = 0.05, EXHAUST_RGB = [1, 0.62, 0.25], EXHAUST_SIZE = [0.3, 0.8], EXHAUST_LIFE = 0.6, EXHAUST_SPEED = [6, 16];
/** Dust blown off the ground under the engines: only below this height (blocks) over the ground, puffs per exhaust period at full thrust, colour, size, life (seconds), outward speed (blocks per second). */
export const DUST_HEIGHT = 14, DUST_PUFFS = 5, DUST_RGB = [0.66, 0.63, 0.57], DUST_SIZE = 0.7, DUST_LIFE = 1.4, DUST_SPEED = 7;
/** The landing assist burns the engines (thrust 0..1) below this height (blocks) over the ground, so a landing roars as a launch does. */
const RETRO_HEIGHT = 60, RETRO_THRUST = 0.7;
/** Ground contact: a ship whose floor is within this height (blocks) of the ground and not climbing counts as landed (the engines idle). */
const LANDED_GAP = 0.15;
/** The landing assist stops sinking at this height (blocks) over the ground while the land under the ship has not loaded yet: a world streams in under a ship that comes down into it from space, and a hull must not sink into land that is not there. */
const GROUND_WAIT = 80;

/**
 * Pure function. The ship's blocks as [x, y, z, block key] local cells.
 *
 * @returns {Array<[number, number, number, string]>}
 * @example shuttleBlocks().some(b => b[3] === "pilot_seat") // true
 * @example shuttleBlocks().filter(b => b[3] === "ship_thruster").length // 8
 */
export function shuttleBlocks() {
  const cells = new Map();
  const put = (x, y, z, key) => cells.set(`${x},${y},${z}`, [x, y, z, key]);
  const box = (x0, y0, z0, x1, y1, z1, key) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, key); };
  // cabin: floor, walls with windows, roof with a strip of lights
  box(-3, 0, -6, 3, 0, 8, "hull_floor");
  for (let z = -6; z <= 8; z++) for (const x of [-4, 4]) { put(x, 0, z, "hull_dark"); for (let y = 1; y <= 3; y++) put(x, y, z, y === 2 && z % 3 === 0 && z > -5 ? "ship_glass" : "hull_plate"); }
  box(-4, 4, -5, 4, 4, 8, "hull_plate");
  for (let z = -3; z <= 7; z += 3) put(0, 4, z, "hull_lit");
  box(-3, 1, 8, 3, 3, 8, "hull_plate"); put(0, 2, 8, "ship_glass"); // the back wall with a small window
  // cockpit: a glass canopy over the console, stepping down to the nose
  for (const x of [-4, 4]) put(x, 3, -6, "ship_glass");
  box(-4, 4, -6, 4, 4, -6, "ship_glass");
  box(-3, 0, -8, 3, 0, -7, "hull_floor"); box(-2, 0, -9, 2, 0, -9, "hull_dark");
  for (const z of [-7, -8]) for (const x of [-4, 4]) { put(x, 0, z, "hull_dark"); put(x, 1, z, "hull_plate"); put(x, 2, z, "ship_glass"); }
  box(-3, 3, -8, 3, 3, -7, "ship_glass");
  box(-3, 1, -9, 3, 2, -9, "ship_glass"); for (const x of [-3, 3]) put(x, 1, -9, "hull_plate");
  box(-1, 0, -10, 1, 1, -10, "hull_dark");
  put(0, 1, -7, "pilot_seat"); put(-2, 1, -8, "hull_console"); put(2, 1, -8, "hull_console");
  put(...PASSENGER_SEAT, "vehicle_seat"); // a passenger's seat by the right side window (space/crew/ride.js sells rides in it)
  // windows to watch the land fall away: a glass floor under the pilot and the console (floor layer y = 0), and tall side windows by the seat
  box(-2, 0, -8, 2, 0, -4, "ship_glass");
  for (const x of [-4, 4]) for (let z = -5; z <= -3; z++) { put(x, 2, z, "ship_glass"); put(x, 3, z, "ship_glass"); }
  // door on the left side with two slab steps outside (half a block each: walkable without a jump)
  for (const z of [1, 2]) { put(-4, 1, z, "air"); put(-4, 2, z, "air"); put(-5, 0, z, "polished_slab"); }
  // inside: crates, a cot, a lamp by the door
  put(3, 1, 6, "crate"); put(3, 1, 7, "crate"); put(-3, 1, 7, "cot"); put(-3, 3, 3, "lantern_chained");
  // engines: two nacelles at the stern, thrusters facing back
  box(-3, 1, 7, -2, 2, 8, "hull_dark"); box(2, 1, 7, 3, 2, 8, "hull_dark");
  for (const [x, y, z] of SHUTTLE_THRUSTERS) put(x, y, z, "ship_thruster");
  // wings and a fin
  for (let z = 2; z <= 7; z++) { const reach = z < 4 ? 6 : 8; for (let x = 5; x <= reach; x++) { put(x, 1, z, "hull_dark"); put(-x, 1, z, "hull_dark"); } }
  put(8, 1, 7, "hull_lit"); put(-8, 1, 7, "hull_lit");
  box(0, 5, 4, 0, 5, 8, "hull_dark"); box(0, 6, 6, 0, 6, 8, "hull_dark");
  return [...cells.values()];
}

/** Local cell of the shuttle's passenger seat: beside the tall window of the right wall, on the hull floor (the glass floor ends at x = 2). */
export const PASSENGER_SEAT = [3, 1, -4];

/** Thruster cells of the shuttle (their +z faces glow). */
const SHUTTLE_THRUSTERS = [[-3, 1, 9], [-2, 1, 9], [-3, 2, 9], [-2, 2, 9], [2, 1, 9], [3, 1, 9], [2, 2, 9], [3, 2, 9]];

/**
 * The ship registry: every type of spaceship. A type gives its blocks (local cells, bow toward -z, floor at y = 0), the pilot console cell, where the
 * pilot stands, its thrusters (exhaust), its hull bounds and the probe points (local x, z) checked against the terrain, and its flight factors
 * (multiplying space/flight.js AIR and SPACE_SPEED). New types (haulers, fighters for a later combat system) are one more row.
 */
export const SHIP_TYPES = {
  shuttle: {
    name: "Shuttle", blocks: shuttleBlocks, pilot: [0, 1, -7], stand: [0.5, 1, -5.5], thrusters: SHUTTLE_THRUSTERS,
    hull: {x0: -8, x1: 8, y0: 0, y1: 6, z0: -10, z1: 9},
    probes: [[0, -10], [0, 9], [-4, -6], [4, -6], [-4, 8], [4, 8], [-8, 5], [8, 5], [0, 0]],
    speed: 1,
  },
};

/** Pure function. A ship type by id (throws for an unknown one). @example shipType("shuttle").name // "Shuttle" */
export function shipType(id) {
  const t = SHIP_TYPES[id];
  if (!t) throw new Error(`space: unknown ship type ${id}`);
  return t;
}

/** Query. A ship type's block grid (block keys turned into ids; failing loudly on an unknown key). */
function shipGrid(type) {
  const grid = new VoxelGrid(VoxelGrid.yOffsetFor(0));
  for (const [x, y, z, key] of type.blocks()) {
    const id = ID[key];
    if (id === undefined) throw new Error(`space: unknown ship block ${key}`);
    grid.set(x, y, z, id);
  }
  return grid;
}

/**
 * Command. One period's puffs of exhaust from a ship's thrusters: longer, bigger and faster the harder the engines work.
 *
 * @param {object} g - the game (particles)
 * @param {{thrusters: number[][], toWorld: (p: number[]) => number[], back: number[], vel: number[], thrust: number}} o - local thruster cells, ship-to-world point map, world direction out of the nozzles, ship velocity, power 0..1
 */
export function emitExhaust(g, {thrusters, toWorld, back, vel, thrust}) {
  const speed = EXHAUST_SPEED[0] + (EXHAUST_SPEED[1] - EXHAUST_SPEED[0]) * thrust, size = EXHAUST_SIZE[0] + (EXHAUST_SIZE[1] - EXHAUST_SIZE[0]) * thrust;
  for (const [x, y, z] of thrusters) {
    if (Math.random() > 0.5) continue;
    g.particles.add(toWorld([x + 0.5, y + 0.5, z + 1.1]), [back[0] * speed + vel[0] * 0.5, back[1] * speed + vel[1] * 0.5 - 0.5, back[2] * speed + vel[2] * 0.5], EXHAUST_RGB, size, EXHAUST_LIFE, 0);
  }
}

/**
 * Command. Dust thrown out along the ground from under the engines: more of it the lower and the harder the ship pushes.
 *
 * @param {object} g - the game (particles)
 * @param {{at: number[], groundY: number, height: number, thrust: number}} o - world point under the engines, ground height there, height of the ship over it, power 0..1
 */
export function emitDust(g, {at, groundY, height, thrust}) {
  const n = Math.round(DUST_PUFFS * thrust * (1 - height / DUST_HEIGHT)), y = groundY + 1.2;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 5, v = DUST_SPEED * (0.5 + Math.random());
    g.particles.add([at[0] + Math.cos(a) * r, y, at[2] + Math.sin(a) * r], [Math.cos(a) * v, 0.8 + Math.random(), Math.sin(a) * v], DUST_RGB, DUST_SIZE * (0.6 + Math.random() * 0.8), DUST_LIFE, 0.5);
  }
}

/**
 * The flight controller of a ship. `mode` is "air" (flying or standing in a world) or "space" (out in the belt; the Space runtime owns the belt
 * state `space` = {pos, vel, quat} and the assembly stays still). The Space runtime reads `keys` and the regime and may switch the mode.
 */
export class ShipController {
  /** @param {object} [state] - saved state (toJSON) */
  constructor(state = {}) {
    this.type = state.type ?? "shuttle";
    this.mode = state.mode ?? "air";
    this.yaw = state.yaw ?? 0; this.speed = 0; this.climb = 0; this.turn = 0;
    this.space = state.space ?? null;
    /** Home world only: the place the ship left from (the middle of the home cube's top face in space), [x, z]. */
    this.anchor = state.anchor ?? null;
    /** Just out of the station's bay: no docking until the ship has been away from the station (space/index.js dockable). */
    this.undocked = state.undocked ?? false;
    /** The landing assist: set when a ship comes down into a world from space; it sinks the ship gently to the ground unless a climb key is held (flight.js landingKey). */
    this.descending = state.descending ?? false;
    /** Id of the world the ship just came down over, until the ship touches down (the first landing there then shows its title card). Saved with the ship, so it survives the move into the new world. */
    this.arrival = state.arrival ?? null;
    /** The cruise drive's target: the id of the world the navigation computer sent the ship to, or null (nav.js, flight.js CRUISE). Space only; not saved. */
    this.cruise = null;
    /** The ship is on its way into another world (the link takes some frames): space/index.js leaves it alone until the old world is gone. Not saved. */
    this.transit = false;
    this.keys = {fwd: 0, turn: 0, climb: 0, boost: 0, fire: 0, rocket: 0};
    /** Set by the Space runtime each step while the mouse steers: in the air {yaw, pitch} of the look (world yaw, up positive); null when keys steer. */
    this.aim = null;
    /** Set by the Space runtime each step in space: the mouse turn of this step, {yaw, pitch} in radians (left and up positive); null when keys steer. */
    this.look = null;
    this.hint = "At the helm. Space lifts off, W flies, left click fires, K fires a rocket, right click lets go";
    this.height = 0; this.landed = !this.descending; this.thrust = 0; this.exhaustClock = 0; this.spool = 0; this.lateral = 0;
    /** Set by the Space runtime: height of the ground under the ship (blocks), for the air speed and the landing. */
    this.groundY = null;
    /** The player has been told that the landing assist waits for the land to load (so it is said once per wait). */
    this.waitSaid = false;
  }

  /**
   * Command (says so once per wait). Whether the landing assist holds the ship in the air: it is within GROUND_WAIT of the ground and the land under it is not ready yet (the blocks and
   * meshes of the 3 x 3 columns under the hull). A world streams in while a ship comes down into it from space (game.js start, spec.soft).
   */
  waitsForGround(world, asm) {
    const wait = this.height <= GROUND_WAIT && !world.readyAt(Math.floor(asm.pos[0]), Math.floor(this.groundY ?? asm.pos[1] - 1), Math.floor(asm.pos[2]));
    if (wait && !this.waitSaid) { asm.manager.g.say("The ship waits for the land under it to load"); this.waitSaid = true; }
    if (!wait) this.waitSaid = false;
    return wait;
  }

  /** Command. Reads the pilot's keys. */
  drive(dt, input) {
    void dt;
    const down = a => input.isDown(a) || input.isDown(a, "Alt") ? 1 : 0; // Alt holds the aim and the keys still fly the ship (space/index.js steer)
    this.keys = {fwd: down("forward") - down("back"), turn: down("left") - down("right"), climb: down("jump") - down("sneak"), boost: down("sprint"), fire: down("attack"), rocket: down("rocket")};
  }

  /** Query. The pilot's seat in the ship's frame (feet point): pinned there while at the helm (assembly/pilot.js). */
  get seat() { return shipType(this.type).stand; }

  /** Command. The pilot let go. */
  release() { this.keys = {fwd: 0, turn: 0, climb: 0, boost: 0, fire: 0, rocket: 0}; }

  /** Query. Whether the hull would touch solid terrain at a pose (probe points round the hull). */
  blockedAt(world, x, y, z, yaw) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    for (const [lx, lz] of shipType(this.type).probes) {
      const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      for (const ly of PROBE_Y) if (SOLID[world.getBlock(Math.floor(wx), Math.floor(y + ly), Math.floor(wz))]) return true;
    }
    return false;
  }

  /** Command. One step (the assembly calls it before it moves). In space the hull stays still. */
  update(dt, asm) {
    if (this.mode === "space") { asm.vel = [0, 0, 0]; this.thrust = this.cruise ? 1 : Math.max(Math.abs(this.keys.fwd), this.look ? Math.abs(this.keys.climb) * 0.5 : 0); this.animate(dt, asm); return; }
    const world = asm.manager.world, ground = this.groundY ?? asm.pos[1] - 1;
    this.height = asm.pos[1] - ground;
    if (this.descending && (this.keys.climb > 0 || this.landed)) this.descending = false; // a climb key takes the controls back; the ground ends the assist
    const keys = {...this.keys, aim: this.aim ?? undefined};
    if (this.descending && !keys.climb) keys.climb = this.waitsForGround(world, asm) ? 0 : landingKey(this.height, keys.boost);
    const step = airStep(this, keys, this.height, dt);
    this.spool = step.spool; this.lateral = step.lateral;
    let [vx, vy, vz] = step.vel;
    this.yaw = step.yaw; this.speed = step.speed; this.climb = step.climb; this.turn = step.turn;
    const dx = vx * dt, dy = vy * dt, dz = vz * dt, [px, py, pz] = asm.pos;
    // the hull stops at terrain: slide along whatever part of the move is free (vertical first, so a landing ship can still slide off a slope)
    if (this.blockedAt(world, px + dx, py + dy, pz + dz, this.yaw)) {
      if (!this.blockedAt(world, px, py + dy, pz, this.yaw)) { vx = 0; vz = 0; this.speed = 0; }
      else if (!this.blockedAt(world, px + dx, py, pz + dz, this.yaw)) { vy = 0; this.climb = 0; }
      else { vx = vy = vz = 0; this.speed = 0; this.climb = 0; }
    }
    this.landed = vy <= 0 && this.blockedAt(world, px, py - LANDED_GAP, pz, this.yaw);
    asm.vel = [vx, vy, vz];
    asm.quat = quatFromYaw(this.yaw); // level: a tilted floor would make the riders' floor inexact
    const idle = this.landed && !keys.fwd && keys.climb <= 0, retro = this.descending && this.height < RETRO_HEIGHT ? RETRO_THRUST : 0;
    this.thrust = idle ? 0 : Math.max(this.spool, Math.abs(keys.fwd), retro, 0.25);
    this.animate(dt, asm);
  }

  /** Command. Exhaust from the thrusters while the engines work. */
  animate(dt, asm) {
    const g = asm.manager.g;
    if (!this.thrust || !g.particles) return;
    this.exhaustClock += dt * this.thrust;
    if (this.exhaustClock < EXHAUST_PERIOD) return;
    this.exhaustClock = 0;
    emitExhaust(g, {thrusters: shipType(this.type).thrusters, toWorld: p => asm.toWorld(p), back: asm.dirToWorld([0, 0, 1]), vel: asm.speed, thrust: this.thrust});
    if (this.mode === "air" && this.groundY !== null && this.height < DUST_HEIGHT) emitDust(g, {at: asm.toWorld([0.5, 0, 6]), groundY: this.groundY, height: this.height, thrust: this.thrust});
  }

  toJSON() { return {type: this.type, mode: this.mode, yaw: this.yaw, space: this.space, anchor: this.anchor, undocked: this.undocked, descending: this.descending, arrival: this.arrival}; }
}

/**
 * Command. Builds a ship assembly (not added to the manager yet).
 *
 * @param {{x: number, y: number, z: number, yaw?: number, id?: number, state?: object}} o - world position of local (0, 0, 0) (the floor's middle cell
 *   corner); state may name the `type` (default "shuttle")
 * @returns {Assembly}
 */
export function buildShip({x, y, z, yaw = 0, id, state}) {
  const controller = new ShipController({yaw, ...state}), type = shipType(controller.type);
  const asm = new Assembly({grid: shipGrid(type), pos: [x, y, z], quat: quatFromYaw(controller.yaw), kind: "spaceship", name: type.name, id});
  asm.controller = controller;
  asm.canSit = true; // the passenger seat takes a rider (assembly/interact.js)
  asm.shadowPeriod = 0.3;
  asm.regen = {name: "spaceship"};
  return asm;
}

/** Command. Restores a saved ship (registered with the assembly manager as kind "spaceship"). */
export function restoreShip(json, assemblies) {
  const asm = buildShip({x: json.pos[0], y: json.pos[1], z: json.pos[2], id: json.id, state: json.controller ?? undefined});
  asm.setPose(json.pos, json.quat);
  for (const [key, id] of json.edits ?? []) { const [lx, ly, lz] = key.split(",").map(Number); asm.setBlock(lx, ly, lz, id); }
  return assemblies.add(asm);
}
