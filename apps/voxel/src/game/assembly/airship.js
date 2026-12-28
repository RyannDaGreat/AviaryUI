/**
 * The airship: a small steampunk ship (a planked hull with a cloth envelope, a boiler and chimney, a helm on the stern deck and two propellers)
 * built as an assembly. It is the test of the assembly system: you walk on the deck, take the helm with a right click and fly it with
 * W and S (forward, back), A and D (turn), Space and Shift (up, down); a right click lets go. Anything on deck rides along.
 *
 * Local frame: the bow points to -z (yaw 0 faces north), the pivot corner is near the middle of the deck, the deck floor is the layer y = 0
 * (you stand at y = 1). The helm block is at `HELM_CELL`.
 */
import * as THREE from "three";
import {Assembly} from "./assembly.js";
import {VoxelGrid} from "./grid.js";
import {BoxBatch, tileLayer} from "./boxmesh.js";
import {quatFromYaw} from "./math.js";
import {ID, SOLID} from "../blocks.js";
import {addSeats} from "../vehicles/seats.js";

/** Cell of the helm block. */
export const HELM_CELL = [0, 2, 7];
/** Where the helmsman stands (feet point): one block in front of the helm, on the stern castle's deck. */
export const HELM_SEAT = [0.5, 2, 6.5];
/** Flight numbers: top speed (blocks per second) forward and backward, acceleration, turn rate (radians per second), climb speed, and how fast the controls ease. */
const SPEED_FORWARD = 10, SPEED_BACK = 3.5, ACCEL = 3.2, TURN_RATE = 0.7, CLIMB_SPEED = 4.5, EASE = 2.2;
/** Idle bob of an airship hanging in the air: height (blocks), period (seconds). */
const BOB_HEIGHT = 0.18, BOB_PERIOD = 5.5;
/** Radius around the hull (blocks) checked against the terrain before a move is allowed. */
const HULL_HALF_LENGTH = 9.5, HULL_HALF_WIDTH = 4, HULL_DEPTH = 4;
/** Propeller blade length and width (blocks), and turns per second at full speed. */
const BLADE_LENGTH = 2.6, BLADE_WIDTH = 0.55, BLADE_THICK = 0.18, PROP_REVS_FULL = 7, PROP_REVS_IDLE = 0.4;
/** Where the propeller hubs are (local x of the left one, y, z of both). */
const PROP_X = 5.9, PROP_Y = -0.5, PROP_Z = 6.5;
/** Smoke from the chimney: cell of the chimney top and seconds between puffs. */
const CHIMNEY_TOP = [-2, 8, 2], SMOKE_PERIOD = 0.14;
/** Smoke puff look: colour, size (blocks), life (seconds), gravity (negative lifts it). */
const SMOKE_RGB = [0.75, 0.75, 0.78], SMOKE_SIZE = 0.4, SMOKE_LIFE = 2.2, SMOKE_GRAVITY = -0.2;
/** The envelope: centre, half sizes (x, y, z) in blocks. */
const ENVELOPE = {c: [0, 13, -1], r: [4.4, 4, 9.6]};

/** Pure function. Half width of the hull at a z (blocks): a pointed bow, full width amidships, a slight taper at the stern. @example hullHalfWidth(-9) // 0 */
export function hullHalfWidth(z) {
  if (z < -4) return Math.max(0, Math.round((z + 9) * 0.6));
  if (z > 6) return 3 - (z > 7 ? 1 : 0);
  return 3;
}

/**
 * Pure function. The blocks of the airship as [x, y, z, id] local cells.
 *
 * @returns {number[][]}
 *
 * @example airshipBlocks().some(b => b[3] === ID.ship_helm) // true
 */
export function airshipBlocks() {
  const cells = new Map();
  const put = (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]);
  const stair = (base, facing) => ID[`${base}_stair_${facing}`];
  const DECK = ID.pine_planks, HULL = ID.bog_planks, TRIM = ID.basalt_brick;
  // hull: deck, then a V of planks below it
  for (let z = -9; z <= 8; z++) {
    const hw = hullHalfWidth(z);
    for (let x = -hw; x <= hw; x++) {
      put(x, 0, z, Math.abs(x) === hw ? TRIM : DECK);
      for (let layer = 1; layer <= 3; layer++) if (Math.abs(x) <= hw - layer + 1 && hw - layer + 1 >= 0 && !(layer === 3 && z < -6)) put(x, -layer, z, HULL);
    }
  }
  // rails along the sides, with a gap amidships to step aboard; a bow post
  for (let z = -8; z <= 8; z++) {
    const hw = hullHalfWidth(z);
    if (hw === 0 || (z >= 0 && z <= 1)) continue;
    put(-hw, 1, z, ID.fence); put(hw, 1, z, ID.fence);
  }
  put(0, 1, -9, ID.fence); put(0, 2, -9, ID.fence); put(0, 3, -9, ID.lantern);
  // stern castle: a raised deck with steps, the helm in the middle, a rail around it
  for (let x = -3; x <= 3; x++) for (let z = 5; z <= 8; z++) { if (Math.abs(x) <= hullHalfWidth(z)) put(x, 1, z, z === 5 ? stair("pine_planks", "s") : DECK); }
  for (let z = 5; z <= 8; z++) { const hw = hullHalfWidth(z); put(-hw, 2, z, ID.fence); put(hw, 2, z, ID.fence); }
  for (let x = -2; x <= 2; x++) put(x, 2, 8, ID.fence);
  put(-3, 3, 8, ID.lantern); put(3, 3, 8, ID.lantern); put(-3, 2, 8, ID.fence); put(3, 2, 8, ID.fence);
  put(...HELM_CELL, ID.ship_helm);
  // boiler and chimney amidships, with a lit window
  for (let y = 1; y <= 3; y++) for (let x = -2; x <= -1; x++) for (let z = 1; z <= 3; z++) put(x, y, z, y === 2 && z === 2 && x === -1 ? ID.window_lit : ID.red_brick);
  for (let y = 4; y <= 8; y++) put(-2, y, 2, y === 8 ? ID.basalt_brick : ID.red_brick);
  // cargo: crates and a barrel aft of the boiler; a chest at the bow
  put(2, 1, 3, ID.crate); put(2, 2, 3, ID.barrel); put(1, 1, 3, ID.barrel); put(0, 1, -5, ID.crate);
  // rudder fin and a tail light
  for (let y = -1; y <= 2; y++) put(0, y, 9, y < 1 ? HULL : ID.basalt_brick);
  // the envelope: striped cloth, hung from ropes at the rails
  const {c, r} = ENVELOPE;
  for (let x = -5; x <= 5; x++) for (let y = 6; y <= 18; y++) for (let z = -11; z <= 9; z++) {
    const d = ((x - c[0]) / r[0]) ** 2 + ((y + 0.5 - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2;
    if (d <= 1) put(x, y, z, (Math.floor((z + 20) / 2) % 2) ? ID.fluff_white : ID.fluff_red);
  }
  for (const rz of [-6, -2, 2, 5]) for (const sx of [-1, 1]) {
    const hw = hullHalfWidth(rz);
    for (let y = 2; y <= 6; y++) put(sx * hw, y, rz, ID.rope_rail);
  }
  return [...cells.values()];
}

/** Query. Grid of the airship's blocks. */
function airshipGrid() {
  const blocks = airshipBlocks(), grid = new VoxelGrid(VoxelGrid.yOffsetFor(Math.min(...blocks.map(b => b[1]))));
  for (const [x, y, z, id] of blocks) grid.set(x, y, z, id);
  return grid;
}

/**
 * Pure function. Easing toward a target at a rate (1 = reaches it in about a second): the new value after dt seconds.
 *
 * @example approach(0, 10, 1, 0.5) // 5
 * @example approach(9, 10, 1, 5) // 10
 */
export const approach = (value, target, rate, dt) => value + (target - value) * Math.min(1, rate * dt);

/** The airship's flight controller: reads the helm's keys, flies the assembly, spins the propellers, puffs smoke. */
export class AirshipController {
  /** @param {{yaw: number}} [state] */
  constructor(state = {yaw: 0}) {
    this.yaw = state.yaw ?? 0;
    this.speed = state.speed ?? 0;
    this.turn = 0; this.climb = 0;
    this.keys = {fwd: 0, turn: 0, climb: 0};
    this.hint = "Helm: W and S go and stop, A and D turn, Space climbs, Shift descends, right click lets go";
    this.bobClock = 0; this.smokeClock = 0; this.spin = 0; this.props = [];
    this.baseY = null;
  }

  /** Command. The player's keys while at the helm. */
  drive(dt, input) {
    void dt;
    const down = a => input.isDown(a) ? 1 : 0;
    this.keys = {fwd: down("forward") - down("back"), turn: down("left") - down("right"), climb: down("jump") - down("sneak")};
  }

  /** Query. The helmsman's seat in the airship's frame (feet point): on the stern castle in front of the helm, facing the bow. The pilot is pinned there (assembly/pilot.js). */
  get seat() { return HELM_SEAT; }

  /** Command. The player let go of the helm. */
  release() { this.keys = {fwd: 0, turn: 0, climb: 0}; }

  /** Query. Whether a move of the hull to a place would put it into terrain (a few probe cells around the hull). */
  blockedAt(world, x, y, z, yaw) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    for (const [lx, lz] of [[0, -HULL_HALF_LENGTH], [0, HULL_HALF_LENGTH], [-HULL_HALF_WIDTH, 0], [HULL_HALF_WIDTH, 0], [0, 0]]) {
      const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      for (const dy of [-HULL_DEPTH, -HULL_DEPTH / 2, 0, 1.5]) {
        const id = world.getBlock(Math.floor(wx), Math.floor(y + dy), Math.floor(wz));
        if (SOLID[id]) return true;
      }
    }
    return false;
  }

  /** Command. One step of flight (called by the assembly before it moves). */
  update(dt, asm) {
    const k = this.keys, world = asm.manager.world;
    this.speed = approach(this.speed, k.fwd > 0 ? SPEED_FORWARD : k.fwd < 0 ? -SPEED_BACK : 0, k.fwd ? ACCEL / SPEED_FORWARD : 1.2, dt);
    this.turn = approach(this.turn, k.turn * TURN_RATE, EASE, dt);
    this.climb = approach(this.climb, k.climb * CLIMB_SPEED, EASE, dt);
    this.yaw += this.turn * dt;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    let vx = fx * this.speed, vz = fz * this.speed, vy = this.climb;
    // terrain stops the hull: try the move, and slide along with whatever part of it is free
    const dx = vx * dt, dy = vy * dt, dz = vz * dt;
    if (this.blockedAt(world, asm.pos[0] + dx, asm.pos[1] + dy, asm.pos[2] + dz, this.yaw)) {
      if (!this.blockedAt(world, asm.pos[0], asm.pos[1] + dy, asm.pos[2], this.yaw)) { vx = 0; vz = 0; }
      else { vx = vy = vz = 0; this.speed = 0; this.climb = 0; }
    }
    // idle bob, so a parked ship hangs in the air instead of sitting like a model
    this.bobClock += dt;
    const bobVy = Math.cos(this.bobClock * Math.PI * 2 / BOB_PERIOD) * BOB_HEIGHT * Math.PI * 2 / BOB_PERIOD;
    asm.vel = [vx, vy + bobVy, vz];
    asm.quat = quatFromYaw(this.yaw); // upright: a tilted deck would make the riders' floor inexact
    this.animate(dt, asm);
  }

  /** Command. Propellers and chimney smoke. */
  animate(dt, asm) {
    const throttle = Math.abs(this.speed) / SPEED_FORWARD;
    this.spin += (PROP_REVS_IDLE + (PROP_REVS_FULL - PROP_REVS_IDLE) * Math.max(throttle, Math.abs(this.climb) / CLIMB_SPEED * 0.5)) * Math.PI * 2 * dt;
    for (const [i, p] of this.props.entries()) p.rotation.z = this.spin * (i ? -1 : 1);
    this.smokeClock += dt;
    const g = asm.manager.g;
    if (this.smokeClock >= SMOKE_PERIOD && g.particles) {
      this.smokeClock = 0;
      const top = asm.toWorld([CHIMNEY_TOP[0] + 0.5, CHIMNEY_TOP[1] + 1, CHIMNEY_TOP[2] + 0.5]);
      g.particles.add(top, [asm.speed[0] * 0.6 + (Math.random() - 0.5) * 0.4, 1.4 + Math.random(), asm.speed[2] * 0.6 + (Math.random() - 0.5) * 0.4], SMOKE_RGB, SMOKE_SIZE, SMOKE_LIFE, SMOKE_GRAVITY);
    }
  }

  toJSON() { return {yaw: this.yaw, speed: this.speed}; }
}

/**
 * Command. Builds the airship assembly (not added to the manager yet).
 *
 * @param {object} game - the Game (needs renderer for the propeller materials)
 * @param {object} o
 * @param {number} o.x @param {number} o.y @param {number} o.z - world position of the pivot corner
 * @param {number} [o.yaw] - heading, radians (0 faces north, -z)
 * @param {number} [o.id] - assembly id when restoring
 * @param {object} [o.state] - controller state when restoring
 * @returns {Assembly}
 */
export function buildAirship(game, {x, y, z, yaw = 0, id, state}) {
  const controller = new AirshipController({yaw, ...state});
  const asm = new Assembly({grid: airshipGrid(), pos: [x, y, z], quat: quatFromYaw(controller.yaw), kind: "airship", name: "Airship", id});
  asm.controller = controller;
  asm.shadowPeriod = 0.35;
  asm.regen = {name: "airship"};
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * PROP_X, PROP_Y, PROP_Z);
    const batch = new BoxBatch(3, game.renderer.opaqueMaterial), layer = tileLayer("oak_planks"), hub = tileLayer("basalt_brick");
    batch.add([-BLADE_LENGTH / 2, -BLADE_WIDTH / 2, -BLADE_THICK / 2], [BLADE_LENGTH / 2, BLADE_WIDTH / 2, BLADE_THICK / 2], layer);
    batch.add([-BLADE_WIDTH / 2, -BLADE_LENGTH / 2, -BLADE_THICK / 2], [BLADE_WIDTH / 2, BLADE_LENGTH / 2, BLADE_THICK / 2], layer);
    batch.add([-0.28, -0.28, -0.4], [0.28, 0.28, 0.4], hub);
    batch.upload();
    pivot.add(batch.mesh);
    controller.props.push(pivot);
    asm.addPart(pivot, () => {});
    // an arm from the hull to the hub
    asm.setBlock(side * 4, -1, 6, ID.basalt_brick);
  }
  addSeats(asm, "airship"); // a figure at the helm whenever a crew is aboard (seats.js; nobody flies an airship but you, so none shows today)
  return asm;
}

/** Command. Restores a saved airship (registered with the manager as kind "airship"). */
export function restoreAirship(json, assemblies) {
  const [x, y, z] = json.pos;
  const asm = buildAirship(assemblies.g, {x, y, z, yaw: json.controller?.yaw ?? 0, id: json.id, state: json.controller ?? undefined});
  asm.setPose(json.pos, json.quat);
  // edits to the hull since it was built: a plain assembly saves its blocks only when it has no `regen`; the airship regenerates, so its edits are listed
  for (const [key, id] of json.edits ?? []) { const [lx, ly, lz] = key.split(",").map(Number); asm.setBlock(lx, ly, lz, id); }
  return assemblies.add(asm);
}

