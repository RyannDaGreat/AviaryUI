/**
 * The submarine: an iron and copper hull with glass ports, a bow viewport and a glass canopy, built as an assembly. Put the Submarine item on the water and right click any
 * part of the hull to climb in: you sit at the helm inside the cabin and look out through the glass. W and S drive, A and D turn, Space rises, Shift dives, and it holds its depth
 * when you let go of the keys. Right click lets go (you climb out through the hatch on top, and an empty submarine floats up to the surface by itself). Sneak and right click
 * packs it up into its item.
 *
 * Air: the tank holds AIR_SECONDS of air for a crew under the surface. While you are aboard and submerged the tank drains and your breath stays full; at the surface the
 * hatch is open and the tank refills. With the tank empty the ballast blows: it floats up by itself (and your breath stops being topped up until the air is back).
 *
 * Local frame as the balloon: the bow points to -z (yaw 0 faces north), the pivot cell (0, 0, 0) is the pilot's cell, the cabin floor is the layer y = 0 (its top, y = 1, is where
 * you sit), the hull spans y = -1 to 4. An ellipsoid shell centred on (0.5, 2, 0.5) in cell corners, so cells are symmetric about x = 0 and z = 0.
 */
import {Assembly} from "./assembly.js";
import {VoxelGrid} from "./grid.js";
import {quatFromYaw, quatYaw} from "./math.js";
import {overlapCount} from "./sweep.js";
import {approach} from "./airship.js";
import {ID, blocks} from "../blocks.js";
import {surfaceY, mediumAt} from "../waterline.js";
import {PLAYER} from "../player.js";

/** Kind of the assembly (saving and loading pick the code by it) and the item that places it. */
export const SUBMARINE_KIND = "submarine", SUBMARINE_ITEM = "submarine";
/** Where the pilot sits (the feet), the helm cell, the middle of the hull (the cell its water is read at) and the top of the highest hull cell, in local blocks. */
export const SEAT = [0.5, 1, 0.5], HELM_CELL = [0, 1, -2], HULL_MID = [0.5, 2, 0.5], HULL_TOP = 5;
/** The hull's ellipsoid: centre in local cell corners, outer and inner radii (x, y, z) in blocks. The wall is one block thick. */
const HULL = {c: HULL_MID, outer: [2.5, 2.5, 4.5], inner: [1.5, 1.5, 3.5]};
/** Every this many blocks along the hull (counted from the middle) a copper ring runs round it. */
const RING_EVERY = 3;
/** Side ports: the hull rows (y) and the lengthwise cells (z) that are glass. Canopy: the lowest row of glass over the cabin, and how far it reaches across and along (blocks from the middle). */
const PORT_ROWS = [1, 2], PORT_CELLS = [-2, 0, 2], CANOPY = {y: 3, halfWidth: 1, halfLength: 2};
/** The cabin floor: plates fill the pit of the cabin at and below this row, across half this width and half this length (blocks from the middle). */
const FLOOR = {y: 0, halfWidth: 1, halfLength: 3};
/** The hull sits this far (blocks) above the water when surfaced: its top is out of the water, the hatch is open. */
export const FREEBOARD = 1.2;
/** Speed forward and backward (blocks per second) and how fast the real speed follows (per second: water is thick). */
const CRUISE = 6, REVERSE = 2.5, SPEED_EASE = 1.2;
/** Turn rate (radians per second) on A and D and its ease (per second). */
const TURN_RATE = 0.7, TURN_EASE = 2.5;
/** Dive and climb speed (blocks per second), how fast the real speed follows (per second), and how fast an empty submarine rises to the surface. */
const DEPTH_SPEED = 2.5, DEPTH_EASE = 2, FLOAT_UP = 1.5;
/** How fast a submarine that sits too high (placed above its trim, or lifted by a wave) settles back down to it (per second). */
const SETTLE_RATE = 4;
/** Out of the water a submarine falls: gravity and top speed (blocks per second squared and per second), and how fast it loses way (per second). */
const FALL_GRAVITY = 24, FALL_MAX = 30, STRANDED_DRAG = 3;
/** Air tank: seconds of air for a crew under the surface, seconds of air gained per second at the surface (a minute at the surface is a full tank). */
export const AIR_SECONDS = 300, AIR_REFILL = 5;
/** Warnings: the share of the tank that gets a message when the tank falls below it, with the message. */
const AIR_WARNINGS = [[0.5, "Air tank half empty"], [0.25, "Air tank a quarter full: surface soon"], [0.1, "Air nearly gone: surface now"], [0, "Out of air: surface now"]];
/** Bubbles: seconds between puffs from the stern while moving under water, the lowest speed that makes them, and the puff: colour, size, life, gravity (negative rises), local cell of the screw. */
const BUBBLE_EVERY = 0.12, BUBBLE_SPEED = 0.5, BUBBLE_RGB = [0.8, 0.92, 1], BUBBLE_SIZE = 0.12, BUBBLE_LIFE = 1.4, BUBBLE_RISE = -2, SCREW = [0.5, 2.5, 5.5];
/** How far above the hull the player is put when climbing out through the hatch (blocks above the top). */
const HATCH_LIFT = 0.15;
const HINT = "Submarine: W and S go, A and D turn, Space rises, Shift dives, right click lets go. Surface to refill the air tank. Sneak and right click the hull to pack it up";

/**
 * Pure function. Whether a cell is in a hull ellipsoid: normalised distance of the cell's centre from the hull's centre, at most 1.
 * @example inEllipsoid(0, 0, 0, HULL.outer) // true: the middle
 * @example inEllipsoid(5, 2, 0, HULL.outer) // false
 */
const inEllipsoid = (x, y, z, radii) => ((x) / radii[0]) ** 2 + ((y + 0.5 - HULL.c[1]) / radii[1]) ** 2 + ((z) / radii[2]) ** 2 <= 1;

/**
 * Pure function. The blocks of the submarine as [x, y, z, id] local cells: a shell of iron plate with copper rings, a cabin floor, glass side ports, bow viewport and canopy, a helm and a
 * lamp inside, a fin on top at the stern and a screw behind.
 *
 * @returns {number[][]}
 *
 * @example submarineBlocks().some(b => b[3] === ID.ship_helm) // true
 * @example submarineBlocks().filter(b => b[3] === ID.glass).length > 20 // true: ports, a bow viewport and a canopy
 */
export function submarineBlocks() {
  const cells = new Map(), put = (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]);
  const R = Math.ceil(HULL.outer[2]);
  for (let y = -1; y <= 4; y++) for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) {
    if (!inEllipsoid(x, y, z, HULL.outer) || inEllipsoid(x, y, z, HULL.inner)) continue;
    put(x, y, z, z % RING_EVERY === 0 ? ID.copper_hull : ID.iron_plate);
  }
  const shell = (x, y, z) => cells.has(`${x},${y},${z}`);
  const glaze = (x, y, z) => { if (shell(x, y, z)) put(x, y, z, ID.glass); };
  for (const y of PORT_ROWS) for (const z of PORT_CELLS) for (const side of [-1, 1]) for (let x = 2; x <= R; x++) glaze(side * x, y, z); // ports through the side walls
  for (let x = -CANOPY.halfWidth; x <= CANOPY.halfWidth; x++) for (let z = -CANOPY.halfLength; z <= CANOPY.halfLength; z++) for (let y = CANOPY.y; y <= 4; y++) glaze(x, y, z);
  for (let x = -1; x <= 1; x++) for (const y of PORT_ROWS) for (let z = -R; z <= -R + 1; z++) glaze(x, y, z); // the bow viewport
  for (let x = -FLOOR.halfWidth; x <= FLOOR.halfWidth; x++) for (let z = -FLOOR.halfLength; z <= FLOOR.halfLength; z++) for (let y = -1; y <= FLOOR.y; y++) if (!shell(x, y, z) && inEllipsoid(x, y, z, HULL.outer)) put(x, y, z, ID.iron_plate);
  put(...HELM_CELL, ID.ship_helm);
  put(-1, 1, 1, ID.lantern);
  for (const [x, y, z] of [[0, 4, 3], [0, 5, 3], [0, 4, 4], [0, 5, 4], [0, 6, 4]]) put(x, y, z, ID.iron_plate); // the fin
  for (const [x, y, z] of [[0, 2, 5], [-1, 2, 5], [1, 2, 5], [0, 1, 5], [0, 3, 5]]) put(x, y, z, ID.iron_plate); // the screw
  return [...cells.values()];
}

/** Query. Grid of the submarine's blocks. */
function submarineGrid() {
  const list = submarineBlocks(), grid = new VoxelGrid(VoxelGrid.yOffsetFor(Math.min(...list.map(b => b[1]))));
  for (const [x, y, z, id] of list) grid.set(x, y, z, id);
  return grid;
}

/**
 * Pure function. The air in the tank after dt seconds: it drains while the crew is under the surface and refills at the surface; between the two (nobody aboard, under water) it holds.
 *
 * @param {number} air - seconds of air
 * @param {"under"|"surface"|"idle"} state - the crew is aboard under the surface, the hull is at the surface, or empty under water
 * @param {number} dt - seconds
 * @returns {number} between 0 and AIR_SECONDS
 *
 * @example stepAir(300, "under", 10) // 290
 * @example stepAir(100, "surface", 10) // 150
 * @example stepAir(100, "idle", 10) // 100
 * @example stepAir(2, "under", 10) // 0: it never goes below nothing
 * @example stepAir(299, "surface", 10) // 300: or above the tank
 */
export function stepAir(air, state, dt) {
  const change = state === "under" ? -dt : state === "surface" ? AIR_REFILL * dt : 0;
  return Math.min(AIR_SECONDS, Math.max(0, air + change));
}

/**
 * Pure function. The warning for a drop of the tank: the message of the lowest threshold the air fell through this step, or null.
 *
 * @param {number} before - seconds of air a step ago
 * @param {number} after - seconds of air now
 * @returns {string|null}
 *
 * @example airWarning(151, 149) // "Air tank half empty"
 * @example airWarning(100, 99) // null: nothing crossed
 * @example airWarning(76, 74) // "Air tank a quarter full: surface soon"
 * @example airWarning(1, 0) // "Out of air: surface now"
 * @example airWarning(149, 151) // null: refilling gives no warning
 */
export function airWarning(before, after) {
  const crossed = AIR_WARNINGS.filter(([share]) => before > share * AIR_SECONDS && after <= share * AIR_SECONDS);
  return crossed.length ? crossed[crossed.length - 1][1] : null;
}

/**
 * Pure function. The vertical speed the keys ask for: up on Space, down on Shift, none (hold the depth) otherwise. A submarine nobody drives (or one with no air for the crew) floats up.
 *
 * @param {{rise: boolean, dive: boolean}} keys
 * @param {boolean} driven - someone is at the helm
 * @returns {number} blocks per second, up positive
 *
 * @example depthTarget({rise: false, dive: false}, true) // 0
 * @example depthTarget({rise: false, dive: true}, true) // -2.5
 * @example depthTarget({rise: true, dive: true}, true) // 0: both cancel
 * @example depthTarget({rise: false, dive: true}, false) // 1.5: nobody at the helm: it floats up
 */
export const depthTarget = (keys, driven) => driven ? ((keys.rise ? 1 : 0) - (keys.dive ? 1 : 0)) * DEPTH_SPEED : FLOAT_UP;

/**
 * Pure function. Limits a vertical speed so the hull does not rise above its trim at the surface: the speed that just reaches the ceiling in this step, and a hull that is already
 * above it settles back down.
 *
 * @param {number} vy - blocks per second
 * @param {number} y - height of the pivot cell
 * @param {number} ceiling - the highest the pivot may be (surface + FREEBOARD - HULL_TOP)
 * @param {number} dt
 * @returns {number}
 *
 * @example limitRise(2, 10, 20, 0.1) // 2: far below the ceiling
 * @example limitRise(2, 19.9, 20, 0.1) // 1: only a tenth of a block to go
 * @example limitRise(2, 21, 20, 0.1) // -4: above it: settles back down
 */
export function limitRise(vy, y, ceiling, dt) {
  if (y > ceiling) return Math.min(vy, (ceiling - y) * SETTLE_RATE);
  return Math.min(vy, (ceiling - y) / dt);
}

/**
 * Query (reads cells through `idAt`). The height of the water surface above a point in the water: the cell must hold water, then the column is followed up to its top.
 *
 * @param {(x: number, y: number, z: number) => number} idAt - block id at a cell (0 for an unloaded column)
 * @param {number} x @param {number} y @param {number} z - a point in the water
 * @returns {number|null} the surface height, or null when the point is not in water
 *
 * @example waterSurfaceAt((x, y, z) => y <= 9 ? ID.water_8 : 0, 0.5, 4.5, 0.5) // 9.9: the pool's top cell is y = 9
 * @example waterSurfaceAt(() => 0, 0.5, 4.5, 0.5) // null: dry
 */
export function waterSurfaceAt(idAt, x, y, z) {
  const cx = Math.floor(x), cz = Math.floor(z), isWater = cy => blocks[idAt(cx, cy, cz)].liquid === "water";
  let cy = Math.floor(y);
  if (!isWater(cy)) return null;
  while (isWater(cy + 1)) cy++;
  return surfaceY(idAt, x, z, cy, 0);
}

/** The submarine's controller: reads the helm's keys, drives and dives, keeps the air tank, pins the pilot to the seat. */
export class SubmarineController {
  /** @param {{yaw?: number, speed?: number, vy?: number, omega?: number, air?: number}} [state] */
  constructor(state = {}) {
    this.yaw = state.yaw ?? 0; this.speed = state.speed ?? 0; this.vy = state.vy ?? 0; this.omega = state.omega ?? 0; this.air = state.air ?? AIR_SECONDS;
    this.keys = {forward: 0, turn: 0, rise: false, dive: false};
    this.hint = HINT;
    this.pinned = false; this.surface = null; this.bubbleClock = 0; this.frozen = false;
  }

  /** Command. The player's keys while at the helm. */
  drive(dt, input) {
    void dt;
    const down = a => input.isDown(a) ? 1 : 0;
    this.keys = {forward: down("forward") - down("back"), turn: down("left") - down("right"), rise: input.isDown("jump"), dive: input.isDown("sneak")};
  }

  /** Command. The player let go of the helm (the pilot is put outside on the next step). */
  release() { this.keys = {forward: 0, turn: 0, rise: false, dive: false}; }

  /** Query. Whether the hull top is out of the water (at the surface: the hatch is open). */
  surfaced(asm) { return this.surface !== null && asm.pos[1] + HULL_TOP >= this.surface; }

  /** Command. One step (called by the assembly before it moves): the water at the hull, the way, the depth, the turn; sets the velocity and the heading. */
  update(dt, asm) {
    const manager = asm.manager, world = manager.world;
    if (dt <= 0) return;
    const idAt = (x, y, z) => Math.max(0, world.getBlock(x, y, z));
    if (world.getBlock(Math.floor(asm.pos[0]), Math.floor(asm.pos[1]) - 2, Math.floor(asm.pos[2])) < 0) { asm.vel = [0, 0, 0]; this.frozen = true; return; } // the sea bed under it is not loaded: it must not fall through it
    this.frozen = false;
    const driven = manager.helm === asm, mid = asm.toWorld(HULL_MID), k = this.keys;
    this.surface = waterSurfaceAt(idAt, mid[0], mid[1], mid[2]);
    if (this.surface === null) { // out of the water: it falls, and loses way
      this.vy = Math.max(this.vy - FALL_GRAVITY * dt, -FALL_MAX);
      this.speed = approach(this.speed, 0, STRANDED_DRAG, dt);
    } else {
      this.vy = approach(this.vy, depthTarget(k, driven && this.air > 0), DEPTH_EASE, dt);
      this.vy = limitRise(this.vy, asm.pos[1], this.surface + FREEBOARD - HULL_TOP, dt);
      this.speed = approach(this.speed, driven ? k.forward * (k.forward > 0 ? CRUISE : REVERSE) : 0, SPEED_EASE, dt);
    }
    this.omega = approach(this.omega, driven ? k.turn * TURN_RATE : 0, TURN_EASE, dt);
    this.yaw += this.omega * dt;
    asm.vel = [-Math.sin(this.yaw) * this.speed, this.vy, -Math.cos(this.yaw) * this.speed];
    asm.quat = quatFromYaw(this.yaw); // upright: the pilot's seat and the interior stay level
  }

  /** Command. After the move: a hit on the sea bed or the shore stops that axis; then the pilot is put at the seat, the air tank and the breath are kept, bubbles rise from the screw. */
  settled(dt, asm, blocked) {
    if (blocked) {
      if (blocked.axes[1]) this.vy = 0;
      if (blocked.axes[0] || blocked.axes[2]) this.speed = 0;
      if (blocked.turn) { this.yaw = quatYaw(asm.quat); this.omega = 0; }
    }
    if (this.frozen) return;
    const manager = asm.manager, g = manager.g, driven = manager.helm === asm;
    if (driven && !this.pinned) this.board(asm, g);
    if (!driven && this.pinned) this.leave(asm, g);
    const state = this.surfaced(asm) ? "surface" : driven ? "under" : "idle", before = this.air;
    this.air = stepAir(this.air, this.surface === null ? "idle" : state, dt);
    if (this.pinned) this.keepPilot(asm, g, dt, before);
    this.bubbles(dt, asm, g);
  }

  /** Command. The pilot sits down: faces the way the bow points. */
  board(asm, g) {
    this.pinned = true;
    g.player.yaw = this.yaw;
    g.sound("lever_clunk", asm.pos[0], asm.pos[1] + 2, asm.pos[2], {volume: 0.6});
    g.say(`Air tank: ${Math.round(this.air / 60 * 10) / 10} minutes`);
  }

  /** Command. The pilot is put at the seat of the new pose and the view turns with the hull; breath stays full while there is air; a low tank warns. */
  keepPilot(asm, g, dt, airBefore) {
    const p = g.player, [x, y, z] = asm.toWorld(SEAT);
    p.locked = {x, y, z};
    Object.assign(p.body, p.locked, {vx: 0, vy: 0, vz: 0});
    p.yaw += this.omega * dt;
    if (this.air > 0) p.breath = PLAYER.maxBreath;
    const warning = airWarning(airBefore, this.air);
    if (warning) g.say(warning);
  }

  /** Command. The pilot climbs out through the hatch on top of the hull (no teleport for a dead player). */
  leave(asm, g) {
    const p = g.player;
    this.pinned = false;
    p.locked = null;
    if (p.dead) return;
    const [x, y, z] = asm.toWorld([SEAT[0], HULL_TOP + HATCH_LIFT, SEAT[2]]);
    p.teleport(x, y, z);
    g.sound("lever_clunk", x, y, z, {volume: 0.5});
  }

  /** Command. Bubbles from the screw while it moves under water. */
  bubbles(dt, asm, g) {
    this.bubbleClock -= dt;
    if (this.bubbleClock > 0 || Math.abs(this.speed) < BUBBLE_SPEED || this.surface === null || this.surfaced(asm)) return;
    this.bubbleClock = BUBBLE_EVERY;
    const at = asm.toWorld(SCREW);
    g.particles.add(at, [(Math.random() - 0.5) * 0.4, 0.3, (Math.random() - 0.5) * 0.4], BUBBLE_RGB, BUBBLE_SIZE, BUBBLE_LIFE, BUBBLE_RISE);
  }

  /** Command. Sneak and right click on the hull: pack the submarine up into its item (only when it is nearly still). */
  sneakUse(manager, asm) {
    const g = manager.g;
    if (Math.abs(this.speed) > 0.3 || Math.abs(this.vy) > 0.3) { g.say("Let the submarine stop first"); return true; }
    if (this.pinned) this.leave(asm, g);
    if (manager.helm === asm) manager.helm = null;
    const [x, y, z] = asm.pos;
    manager.remove(asm);
    g.drop(SUBMARINE_ITEM, 1, x, y + HULL_TOP, z);
    g.sound("equip", x, y, z, {volume: 0.5});
    return true;
  }

  /** Query. Any part of the hull takes the helm: you climb in wherever you right click. */
  get helmAnywhere() { return true; }

  /** Query. The state a save keeps. */
  toJSON() { return {yaw: this.yaw, speed: this.speed, vy: this.vy, omega: this.omega, air: this.air}; }
}

/**
 * Command. Builds the submarine assembly (not added to the manager yet).
 *
 * @param {object} o
 * @param {number[]} o.pos - world position of the pivot cell's corner
 * @param {number} [o.yaw] @param {number} [o.id] - assembly id when restoring
 * @param {object} [o.state] - controller state when restoring
 * @returns {Assembly}
 */
export function buildSubmarine({pos, yaw = 0, id, state}) {
  const controller = new SubmarineController({yaw, ...state});
  const asm = new Assembly({grid: submarineGrid(), pos, quat: quatFromYaw(controller.yaw), kind: SUBMARINE_KIND, name: "Submarine", id});
  asm.controller = controller;
  asm.sweep = true; // the sea bed, rocks and shores stop it (sweep.js)
  asm.shadowPeriod = 0.5;
  asm.regen = {name: SUBMARINE_KIND};
  return asm;
}

/** Command. Restores a saved submarine (registered with the manager as kind "submarine"): the built design, then the edits made since. */
export function restoreSubmarine(json, assemblies) {
  const asm = buildSubmarine({pos: json.pos, yaw: json.controller?.yaw ?? 0, id: json.id, state: json.controller ?? undefined});
  asm.setPose(json.pos, json.quat);
  for (const [key, id] of json.edits ?? []) { const [lx, ly, lz] = key.split(",").map(Number); asm.setBlock(lx, ly, lz, id); }
  return assemblies.add(asm);
}

/** The ray looks this far (blocks) for water, in steps of PLACE_STEP, when a submarine is put down. */
const PLACE_REACH = 6, PLACE_STEP = 0.1;

/**
 * Command. Right click with the Submarine item: sets the submarine on the first water the view meets, afloat at the surface, if there is room for the whole hull. Says why when there is none.
 *
 * @param {import("./manager.js").Assemblies} manager
 * @returns {boolean} whether the click was used
 */
export function placeSubmarine(manager) {
  const g = manager.g, p = g.player, idAt = (x, y, z) => Math.max(0, g.world.getBlock(x, y, z)), [ex, ey, ez] = p.eye, [dx, dy, dz] = p.dir;
  for (let t = 0; t <= PLACE_REACH; t += PLACE_STEP) {
    const x = ex + dx * t, y = ey + dy * t, z = ez + dz * t;
    if (mediumAt(idAt, x, y, z) !== "water") continue;
    const surface = waterSurfaceAt(idAt, x, y, z);
    const asm = buildSubmarine({pos: [x - SEAT[0], surface + FREEBOARD - HULL_TOP, z - SEAT[2]], yaw: p.yaw});
    asm.manager = manager;
    if (overlapCount(asm, manager.world, manager.list, 1) > 0) { g.say("No room for a submarine here: it needs open water about 6 blocks deep and 9 long"); return true; }
    manager.add(asm);
    if (p.mode === "survival") g.inventory.takeOne(g.inventory.selected);
    g.sound("splash_plop", x, surface, z, {volume: 0.6});
    g.say("Submarine ready. Right click the hull to climb in");
    return true;
  }
  return false;
}
