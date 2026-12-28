/**
 * Block-built boats: a hull you build floats. Right click a Ship Helm that sits in a connected build on the water (planks, logs, cloth, bricks: anything but raw ground)
 * and the whole build is lifted into an Assembly of kind "boat". It floats by the weight of its blocks (hull.js), is rowed with W and S, turned with A and D, carried by the
 * current like the Rowboat (boats/), and stops at the shore. Right click the helm to take it, right click again to let go, sneak and right click it to set the hull back down as blocks.
 *
 * Oars: every Ship Helm in the hull is a rowing bench and carries a pair of oars on the sides of the hull at its row; the oars' pull is shared by the weight of the hull
 * (`rowPower`): one pair moves a raft quickly and a big ship slowly, so a big ship takes more benches.
 *
 * Local frame as the airship: the bow points to -z (yaw 0 faces north), +x is the right-hand side. The hull stays upright (only heave and yaw), so a deck is a flat floor for riders.
 */
import * as THREE from "three";
import {Assembly} from "./assembly.js";
import {VoxelGrid} from "./grid.js";
import {BoxBatch, tileLayer} from "./boxmesh.js";
import {collectConnected} from "./collect.js";
import {quatFromYaw, quatYaw} from "./math.js";
import {measureHull, displacement, heaveStep, restingBase, weightOf, isHullBlock} from "./hull.js";
import {blocks, ID} from "../blocks.js";
import {surfaceY} from "../waterline.js";
import {currentAt} from "../boats/current.js";
import {OarPair, stepBoat, oarsFor} from "../boats/rowing.js";
import {sailArea, sailPush, rudderRate} from "./sail.js";
import {windAloft} from "./balloon.js";

/** Kind of the assembly (saving and loading pick the code by it). */
export const BOAT_KIND = "boat";
/** Seconds between looks at the water surface under each column of the hull, and how far above and below the hull's column foot (blocks) the surface is searched. */
const SURFACE_PERIOD = 0.2, SURFACE_REACH = 6;
/** A heave step is at most this long (seconds): a long frame is split so the spring of the water plane stays stable. */
const HEAVE_SUBSTEP = 1 / 60;
/** Weight (units of water volume, hull.js) of the hull one pair of oars drives as fast as the Rowboat's two oars. */
export const REFERENCE_MASS = 10;
/** A hit on the shore faster than this (blocks per second) knocks; the share of speed kept (and sent back). */
const KNOCK_SPEED = 1.5, BOUNCE_KEEP = 0.25;
/** Oars: length, length inboard of the oarlock, blade length and width, shaft thickness, and the oarlock's height over the helm cell floor (blocks). */
const OAR_LENGTH = 2.2, OAR_INSIDE = 0.5, BLADE_LENGTH = 0.6, BLADE_WIDTH = 0.25, SHAFT = 0.1, BLADE_THICK = 0.05, OARLOCK_HEIGHT = 0.6;
/** Boxes of one oar: a shaft and a blade. */
const OAR_BOXES = 2;
/** Oar splash and wake, as the Rowboat has them: splash strength, ripple strength and radius, wake spacing in seconds, the speed under which there is no wake. */
const SPLASH_STRENGTH = 0.18, RING_STRENGTH = 0.35, RING_RADIUS = 0.9, WAKE_EVERY = 0.32, WAKE_SPEED = 0.8, WAKE_STRENGTH = 0.4, WAKE_RADIUS = 1.2, DIP_VOLUME = 0.55;
/** A launched hull must fit the assembly grid: 126 blocks tall (grid.js). */
const MAX_HULL_HEIGHT = 126;
/** The six face neighbours of a cell. */
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Hint shown when the helm is taken. */
const HINT = "Boat: W and S row, A and D turn, right click lets go. Cloth beside a tall log mast is a sail. Sneak and right click the helm to set the hull down";
/** Height (blocks) the wind is read at for a sail: the surface layer of the balloon's wind field. */
const SAIL_WIND_HEIGHT = 0;
/** Block keys that make a mast (a log or a fence post), and of a sail (Fluff, the soft coloured cube, or anything called canvas or sail). */
const isMast = id => /_log$|^log$|fence/.test(blocks[id].key), isCloth = id => /^fluff_|canvas|sail/.test(blocks[id].key);

/** Weight of a block id, kept (the block table does not change). */
const weights = new Map();
/** Query. Weight of a block id (hull.js `weightOf`). */
export const weightOfId = id => { let w = weights.get(id); if (w === undefined) { w = weightOf(blocks[id]); weights.set(id, w); } return w; };

/**
 * Pure function. How hard each oar pulls for a hull: one pair at the reference weight is as strong as the Rowboat's; a heavier hull has less per pair, more benches have more.
 *
 * @param {number} benches - Ship Helms in the hull (a pair of oars each)
 * @param {number} mass - weight of the hull
 * @returns {number}
 *
 * @example rowPower(1, 10) // 1: as the Rowboat
 * @example rowPower(1, 40) // 0.25: a big hull on one pair crawls
 * @example rowPower(4, 40) // 1: four pairs make up for it
 */
export const rowPower = (benches, mass) => benches * REFERENCE_MASS / mass;

/**
 * Pure function. Where the two oarlocks of a bench are: the outer faces of the hull at the helm's row (x of the left face, x of the right face), looking along x at the helm's height.
 *
 * @param {(x: number) => boolean} solidAt - whether a block stands at x in the helm's row
 * @param {number} x - the helm's cell
 * @returns {{left: number, right: number}} cell corners along x
 *
 * @example oarlocks(x => x >= -2 && x <= 2, 0) // {left: -2, right: 3}: the row's two ends
 * @example oarlocks(x => x === 0, 0) // {left: 0, right: 1}: a lone helm: the oars sit on its sides
 */
export function oarlocks(solidAt, x) {
  let left = x, right = x;
  while (solidAt(left - 1)) left--;
  while (solidAt(right + 1)) right++;
  return {left, right: right + 1};
}

/** The boat's controller: reads the helm's keys, rows, floats and steers the assembly, animates the oars. */
export class BoatController {
  /** @param {{yaw?: number, vx?: number, vz?: number, omega?: number, vy?: number, phase?: number}} [state] */
  constructor(state = {}) {
    this.yaw = state.yaw ?? 0; this.vx = state.vx ?? 0; this.vz = state.vz ?? 0; this.omega = state.omega ?? 0; this.vy = state.vy ?? 0; this.phase = state.phase ?? 0;
    this.keys = {forward: 0, turn: 0};
    this.hint = HINT;
    this.stale = true; // the blocks changed: weight, columns and oars are measured again
    this.hull = {columns: [], mass: 0}; this.benches = []; this.pivots = [];
    this.oarPair = new OarPair();
    this.sail = 0; // blocks of cloth beside a mast (sail.js), measured with the hull
    this.surface = []; this.surfaceClock = 0; this.waterY = null;
    this.wakeClock = 0; this.knock = 0; this.frozen = false;
  }

  /** Command. The player's keys while at the helm. */
  drive(dt, input) {
    void dt;
    const down = a => input.isDown(a) ? 1 : 0;
    this.keys = {forward: down("forward") - down("back"), turn: down("right") - down("left")};
  }

  /** Command. The player let go of the helm. */
  release() { this.keys = {forward: 0, turn: 0}; }

  /** Command. Sneak and right click on the helm: set the hull down as blocks. */
  sneakUse(manager, asm) { return moorBoat(manager, asm); }

  /** Command. Reads the hull from the blocks: columns, weight, the benches (Ship Helms) and builds a pair of oars for each. */
  measure(asm) {
    this.stale = false;
    this.hull = measureHull(fn => asm.grid.forEach(fn), weightOfId);
    this.benches = [];
    const cells = [];
    asm.grid.forEach((x, y, z, id) => { cells.push([x, y, z, id]); if (id === ID.ship_helm) this.benches.push([x, y, z]); });
    this.sail = sailArea(cells, isMast, isCloth);
    for (const pivot of this.pivots) { asm.root.remove(pivot); pivot.traverse(o => o.geometry?.dispose()); }
    asm.parts = asm.parts.filter(p => !this.pivots.includes(p.object));
    this.pivots = [];
    for (const [x, y, z] of this.benches) {
      const {left, right} = oarlocks(lx => asm.grid.get(lx, y, z) !== 0, x);
      for (const [side, at] of [[-1, left], [1, right]]) {
        const pivot = this.buildOar(asm, side);
        pivot.position.set(at, y + OARLOCK_HEIGHT, z + 0.5);
        pivot.userData.side = side;
        asm.addPart(pivot, () => {});
        this.pivots.push(pivot);
      }
    }
    this.surface = new Array(this.hull.columns.length).fill(-Infinity); this.surfaceClock = 0;
  }

  /** Command. One oar: a shaft and a blade as chunk-shader boxes on a pivot (the pivot's rotation sweeps and lifts it). */
  buildOar(asm, side) {
    const batch = new BoxBatch(OAR_BOXES, asm.manager.renderer.opaqueMaterial), layer = tileLayer("oak_planks"), out = OAR_LENGTH - OAR_INSIDE;
    const along = (a, b) => side > 0 ? [a, b] : [-b, -a];
    const [s0, s1] = along(-OAR_INSIDE, out), [b0, b1] = along(out - BLADE_LENGTH, out);
    batch.add([s0, -SHAFT / 2, -SHAFT / 2], [s1, SHAFT / 2, SHAFT / 2], layer);
    batch.add([b0, -BLADE_THICK / 2, -BLADE_WIDTH / 2], [b1, BLADE_THICK / 2, BLADE_WIDTH / 2], layer);
    batch.upload();
    const pivot = new THREE.Group();
    pivot.add(batch.mesh);
    return pivot;
  }

  /**
   * Command. Looks at the water under every column of the hull.
   * @returns {boolean} false when a column under the hull is not loaded (the boat then stands still: it must not fall through ground that is not there yet)
   */
  sampleSurface(asm, world) {
    const idAt = (x, y, z) => Math.max(0, world.getBlock(x, y, z));
    let sum = 0, wet = 0;
    for (const [i, c] of this.hull.columns.entries()) {
      const [wx, , wz] = asm.toWorld([c.x + 0.5, 0, c.z + 0.5]);
      if (world.getBlock(Math.floor(wx), Math.floor(asm.pos[1] + c.bottom), Math.floor(wz)) < 0) return false;
      const s = surfaceY(idAt, wx, wz, asm.pos[1] + c.bottom, SURFACE_REACH);
      this.surface[i] = s ?? -Infinity;
      if (s !== null) { sum += s; wet++; }
    }
    this.waterY = wet ? sum / wet : null;
    return true;
  }

  /** Command. One step (called by the assembly before it moves): the stroke, the current, the heave; sets the assembly's velocity and heading. */
  update(dt, asm) {
    const world = asm.manager.world;
    if (this.stale) this.measure(asm);
    if (!this.hull.columns.length || dt <= 0) return;
    this.surfaceClock -= dt;
    if (this.surfaceClock <= 0) {
      this.surfaceClock = SURFACE_PERIOD;
      if (!this.sampleSurface(asm, world)) { this.frozen = true; this.surfaceClock = 0; }
      else this.frozen = false;
    }
    if (this.frozen) { asm.vel = [0, 0, 0]; return; }
    // rowing, with the current of the water the hull is in
    const idAt = (x, y, z) => Math.max(0, world.getBlock(x, y, z));
    const current = this.waterY === null ? {x: 0, z: 0} : currentAt(idAt, Math.floor(asm.pos[0]), Math.floor(this.waterY - 0.05), Math.floor(asm.pos[2]));
    const power = rowPower(Math.max(1, this.benches.length), this.hull.mass);
    if (this.sail > 0) this.fillSail(dt, asm);
    const out = stepBoat({x: asm.pos[0], z: asm.pos[2], yaw: this.yaw, vx: this.vx, vz: this.vz, omega: this.omega, phase: this.phase}, {...this.keys, power, sailing: this.sail > 0}, current, dt);
    const s = out.state;
    this.yaw = s.yaw; this.vx = s.vx; this.vz = s.vz; this.omega = s.omega; this.phase = s.phase;
    // heave: float on the water by the weight of the blocks, in short steps
    const steps = Math.max(1, Math.ceil(dt / HEAVE_SUBSTEP));
    let h = {y: asm.pos[1], vy: this.vy};
    for (let i = 0; i < steps; i++) h = heaveStep(h, displacement(this.hull.columns, h.y, this.surface), this.hull.mass, dt / steps);
    this.vy = h.vy;
    asm.vel = [this.vx, (h.y - asm.pos[1]) / dt, this.vz];
    asm.quat = quatFromYaw(this.yaw); // upright: a tilted deck would make the riders' floor inexact
    this.animate(dt, asm, out);
  }

  /** Command. The wind pushes the hull along its heading by the sail area (sail.js), and the rudder turns a hull that has way on. */
  fillSail(dt, asm) {
    const wind = windAloft(asm.manager.g.weather.wind, SAIL_WIND_HEIGHT), push = sailPush(this.sail, this.hull.mass, wind, this.yaw);
    const hx = -Math.sin(this.yaw), hz = -Math.cos(this.yaw);
    this.vx += hx * push * dt; this.vz += hz * push * dt;
    if (this.keys.turn) this.omega = rudderRate(this.vx * hx + this.vz * hz, this.keys.turn);
  }

  /** Command. A move was cut back by the shore or the bed: the speed of that axis is gone (a little bounces back), and a turn that was refused stops. */
  settled(dt, asm, blocked) {
    void dt;
    if (!blocked) return;
    if (blocked.axes[0]) { this.knock = Math.max(this.knock, Math.abs(this.vx)); this.vx *= -BOUNCE_KEEP; }
    if (blocked.axes[2]) { this.knock = Math.max(this.knock, Math.abs(this.vz)); this.vz *= -BOUNCE_KEEP; }
    if (blocked.axes[1]) this.vy = 0;
    if (blocked.turn) { this.yaw = quatYaw(asm.quat); this.omega = 0; }
  }

  /** Command. Oars sweep, dip and splash; a wake behind a moving hull; a knock on the shore. */
  animate(dt, asm, out) {
    const pose = this.oarPair.step(dt, oarsFor(this.keys.forward, this.keys.turn), this.phase);
    for (const pivot of this.pivots) { const p = pose[pivot.userData.side < 0 ? "left" : "right"]; pivot.rotation.y = p.sweep; pivot.rotation.z = p.lift; }
    const g = asm.manager.g, y = this.waterY ?? asm.pos[1], speed = Math.hypot(this.vx, this.vz);
    if (this.knock > KNOCK_SPEED) g.sound("branch_creak", asm.pos[0], y, asm.pos[2], {volume: Math.min(1, this.knock / 4)});
    this.knock = 0;
    if (this.waterY === null) return;
    if (out.caught) {
      g.sound("splash_plop", asm.pos[0], y, asm.pos[2], {volume: DIP_VOLUME});
      for (const pivot of this.pivots) {
        if ((pivot.userData.side < 0 ? out.oars.left : out.oars.right) === 0) continue;
        const [bx, , bz] = asm.toWorld([pivot.position.x + pivot.userData.side * (OAR_LENGTH - OAR_INSIDE - BLADE_LENGTH / 2), 0, pivot.position.z]);
        g.fx.water.splash(bx, y, bz, SPLASH_STRENGTH);
        g.fx.ripples.ring([bx, y, bz], {strength: RING_STRENGTH, radius: RING_RADIUS, life: 1});
      }
    }
    this.wakeClock -= dt;
    if (speed > WAKE_SPEED && this.wakeClock <= 0) {
      this.wakeClock = WAKE_EVERY;
      const b = asm.grid.box, [wx, , wz] = asm.toWorld([(b.x0 + b.x1 + 1) / 2, 0, b.z1 + 1]);
      g.fx.ripples.ring([wx, y, wz], {strength: WAKE_STRENGTH, radius: WAKE_RADIUS, life: 1.4});
    }
  }

  /** Query. The state a save keeps. */
  toJSON() { return {yaw: this.yaw, vx: this.vx, vz: this.vz, omega: this.omega, vy: this.vy, phase: this.phase}; }
}

/**
 * Command. Makes the assembly of a boat from a grid and wires the controller.
 *
 * @param {import("./manager.js").Assemblies} manager
 * @param {object} o - `grid`, `pos`, `quat`, `id`, `controller` state
 * @returns {Assembly} not added to the manager yet
 */
export function makeBoat({grid, pos, quat, id, state}) {
  const asm = new Assembly({grid, pos, quat, kind: BOAT_KIND, name: "Boat", id});
  asm.sweep = true; // the shore and the bed stop it (sweep.js)
  asm.shadowPeriod = 0.5;
  asm.controller = new BoatController(state);
  asm.onEdit = () => { asm.controller.stale = true; };
  return asm;
}

/** Command. Brings a saved boat back (registered with the manager as kind "boat"). */
export function restoreBoat(json, assemblies) {
  const asm = makeBoat({grid: VoxelGrid.fromJSON(json.grid), pos: json.pos, quat: json.quat, id: json.id, state: json.controller ?? undefined});
  asm.vel = json.vel ?? [0, 0, 0];
  return assemblies.add(asm);
}

/**
 * Query (reads cells through `idAt`). The places where a hull touches a solid block that is not part of it (ground, a pier of stone, a tree): a hull joined to those cannot float free.
 *
 * @param {Array<{x: number, y: number, z: number}>} cells - the hull's cells
 * @param {(x: number, y: number, z: number) => number} idAt - block id at a world cell
 * @returns {{count: number, first: number[]|null}}
 *
 * @example groundContacts([{x: 0, y: 5, z: 0}], (x, y) => y === 4 ? ID.stone : 0) // {count: 1, first: [0, 4, 0]}
 * @example groundContacts([{x: 0, y: 5, z: 0}], () => 0) // {count: 0, first: null}
 */
export function groundContacts(cells, idAt) {
  const own = new Set(cells.map(c => `${c.x},${c.y},${c.z}`));
  let count = 0, first = null;
  for (const c of cells) for (const [dx, dy, dz] of SIDES) {
    const x = c.x + dx, y = c.y + dy, z = c.z + dz;
    if (own.has(`${x},${y},${z}`) || !blocks[idAt(x, y, z)].solid) continue;
    count++; first ??= [x, y, z];
  }
  return {count, first};
}

/**
 * Query. What a launch from a Ship Helm would lift, and why not when it cannot be done: the built blocks connected to the helm (never raw ground), the water level around
 * them, and whether the hull would float.
 *
 * @param {object} world - getBlock
 * @param {number[]} seed - the helm's cell [x, y, z]
 * @returns {{cells: Array<{x: number, y: number, z: number, id: number}>, level: number, origin: number[]}|{problem: string}}
 */
export function planLaunch(world, seed) {
  const idAt = (x, y, z) => Math.max(0, world.getBlock(x, y, z)), dry = id => blocks[id].dryId ?? id;
  let found;
  try { found = collectConnected(world, seed, {take: id => isHullBlock(blocks[dry(id)])}); } catch (error) {
    if (!error.message.startsWith("collectConnected: more than")) throw error; // the one expected failure: a flood fill with no end
    return {problem: "That is joined to something huge. Cut it free first"};
  }
  const cells = found.map(c => ({...c, id: dry(c.id)}));
  const box = cells.reduce((b, c) => ({x0: Math.min(b.x0, c.x), x1: Math.max(b.x1, c.x), y0: Math.min(b.y0, c.y), y1: Math.max(b.y1, c.y), z0: Math.min(b.z0, c.z), z1: Math.max(b.z1, c.z)}), {x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity});
  if (box.y1 - box.y0 + 1 > MAX_HULL_HEIGHT) return {problem: "That hull is too tall to launch"};
  // the water around the hull: the surface beside every footprint column that is not under the hull itself
  const foot = new Set(cells.map(c => `${c.x},${c.z}`)), rim = [];
  for (const key of foot) {
    const [x, z] = key.split(",").map(Number);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (foot.has(`${x + dx},${z + dz}`)) continue;
      const s = surfaceY(idAt, x + dx + 0.5, z + dz + 0.5, box.y0, SURFACE_REACH);
      if (s !== null) rim.push(s);
    }
  }
  if (!rim.length) return {problem: "Build the hull on the water first: there is no water around it"};
  rim.sort((a, b) => a - b);
  const level = rim[rim.length >> 1], origin = [Math.round((box.x0 + box.x1) / 2), box.y0, Math.round((box.z0 + box.z1) / 2)];
  if (box.y0 >= level) return {problem: "The hull is above the water: the bottom has to sit in it"};
  const touch = groundContacts(cells, idAt);
  if (touch.count) return {problem: `The hull touches the ground or something else that is not part of it (${touch.count} places, first at ${touch.first.join(" ")}). A boat has to float free: leave a gap of water around it, and cut a pier away`};
  const hull = measureHull(fn => { for (const c of cells) fn(c.x - origin[0], c.y - origin[1], c.z - origin[2], c.id); }, weightOfId);
  if (restingBase(hull.columns, hull.mass, hull.columns.map(() => level - origin[1])) === null) return {problem: "It is too heavy and would sink. Make it wider, hollow, or use lighter blocks"};
  return {cells, level, origin};
}

/**
 * Command. Right click on a Ship Helm that stands in the world: lifts the connected hull into a boat and sets it afloat. Says why when it cannot.
 *
 * @param {import("./manager.js").Assemblies} manager
 * @param {{x: number, y: number, z: number, id: number}} t - the aimed block
 * @returns {boolean} whether the click was used
 */
export function launchBoat(manager, t) {
  if (!blocks[t.id].helm) return false;
  const g = manager.g, plan = planLaunch(manager.world, [t.x, t.y, t.z]);
  if (plan.problem) { g.say(plan.problem); return true; }
  const {cells, level, origin} = plan;
  for (const c of cells) manager.world.setBlock(c.x, c.y, c.z, c.y < level ? ID.water_8 : 0); // the hull leaves water behind where it stood in the sea
  const asm = makeBoat({grid: gridOf(cells, origin), pos: origin, quat: quatFromYaw(0)});
  manager.add(asm);
  asm.controller.measure(asm);
  g.sound("splash_plop", origin[0], level, origin[2], {volume: DIP_VOLUME});
  g.say(`Launched: ${cells.length} blocks, ${asm.controller.benches.length} pair${asm.controller.benches.length === 1 ? "" : "s"} of oars. Right click the helm to take it`);
  return true;
}

/** Query. Grid of block cells around an origin (the lowest block on stored row 1: see grid.js). */
function gridOf(cells, origin) {
  const lowest = cells.reduce((m, c) => Math.min(m, c.y - origin[1]), 0), grid = new VoxelGrid(VoxelGrid.yOffsetFor(lowest));
  for (const c of cells) grid.set(c.x - origin[0], c.y - origin[1], c.z - origin[2], c.id);
  return grid;
}

/**
 * Command. Sets a boat's hull back down as blocks where it floats (sneak and right click its helm). The hull has to be still. Water that is not displaced flows in again.
 *
 * @param {import("./manager.js").Assemblies} manager
 * @param {Assembly} asm
 * @returns {boolean} true (the click is used)
 */
export function moorBoat(manager, asm) {
  const g = manager.g;
  if (!asm.still) { g.say("Wait for the boat to stop"); return true; }
  if (manager.helm === asm) manager.helm = null;
  const {placed, skipped} = asm.disassemble(manager.world, {force: true});
  g.say(skipped ? `Hull set down: ${placed} blocks, ${skipped} would not fit` : `Hull set down: ${placed} blocks`);
  return true;
}
