/**
 * Power from the world: water wheels turned by flowing water and windmill sails turned by the weather's wind. Both are kinetic sources
 * (kinetics.js) with a signed speed of their own, so a wheel in a stream drives shafts, cogs and the steam machines exactly like a rotor,
 * at the speed the water gives it. Models are in power-views.js.
 *
 * Water: every cell of the world's water has a velocity (blocks per second): a falling column (flowing water with water above it) falls at
 * FALL_SPEED, other water runs down its level slope (see waterVelocity). A wheel takes the angular speed of the water in the ring of cells its
 * paddles sweep:
 *
 *   ω = Σ (r × v) · a / Σ |r|²    over the water cells of the ring (r from the hub, v the cell's water velocity, a the wheel's axis)
 *
 * so still water holds a wheel (it counts in the sum and turns nothing), water falling on one side turns it hard, and water on both sides
 * pushing opposite ways cancels. The power it gives (load units, see kinetics.js) grows with how much water hits the paddles and how fast.
 *
 * Wind: sails face along their axle; the wind's push is its strength times how squarely it meets the sail disc, times the share of the
 * sail circle that is open air (sails in a wall do not turn).
 */
import {DIR_DX, DIR_DY, DIR_DZ} from "./constants.js";
import {RPM_TO_RAD, axisOf} from "./kinetics.js";
import {definePart} from "./parts.js";

/** Speed (blocks per second) of falling water where it meets a paddle: a 2 block fall reaches about this (sqrt(2 g h) with the game's gravity). */
export const FALL_SPEED = 5;
/** Speed (blocks per second) of water running down a slope of one level step per block: a channel fed from a source runs at this. */
export const FLOW_SPEED = 1;
/** Load units (kinetics.js) a wheel carries per block per second of water hitting its paddles: a great wheel under a 2 block fall carries about 20. */
const LOAD_PER_FLOW = 2;
/** Ticks between two looks at the water or the wind (it changes slowly; parts are spread over the ticks by their cell key). */
const SAMPLE_TICKS = 10;
/** Sails: radians per second at full gale (wind strength 1) with the wind square on, and the load units they carry then. */
const SAIL_RATE = 3, SAIL_LOAD = 48;
/** Length of a sail arm in blocks (the sails sweep a circle this big; power-views.js draws the arms this long). */
export const SAIL_LENGTH = 3;

/**
 * Pure function. The axis vector a part turns about, in world axes: a positive speed turns it counter-clockwise looking down this vector
 * (the same turn views.js gives a part's model, made along local +z and turned by the facing).
 *
 * @example turnAxis(2) // [-1, 0, 0] (a part facing east turns about -x)
 * @example turnAxis(0) // [0, 0, 1]
 */
export const turnAxis = facing => [-DIR_DX[facing], -DIR_DY[facing], -DIR_DZ[facing]].map(v => v || 0);

/**
 * Pure function. Velocity of the water in a cell, in blocks per second, or null when the cell holds no water.
 *
 * @param {(x: number, y: number, z: number) => number} levelAt - water level of a cell: 8 a source, 7..1 flowing, 0 no water
 * @param {number} x @param {number} y @param {number} z
 * @returns {number[]|null} [vx, vy, vz]
 *
 * @example waterVelocity(() => 8, 0, 0, 0) // [0, 0, 0] (a lake: still)
 * @example waterVelocity((x, y) => (y === 0 ? 7 : y === 1 ? 7 : 0), 0, 0, 0) // [0, -5, 0] (falling: water above a flowing cell)
 * @example waterVelocity((x, y) => (y === 0 ? 7 - x : 0), 0, 0, 0) // [1, 0, 0] (a channel losing a level per block toward +x)
 * @example waterVelocity(() => 0, 0, 0, 0) // null
 */
export function waterVelocity(levelAt, x, y, z) {
  const level = levelAt(x, y, z);
  if (!level) return null;
  if (level < 8 && levelAt(x, y + 1, z)) return [0, -FALL_SPEED, 0];
  let vx = 0, vz = 0;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const n = levelAt(x + dx, y, z + dz);
    if (!n) continue;
    vx += (level - n) * dx; vz += (level - n) * dz; // water runs from the higher level to the lower (a central difference: two steps per block)
  }
  return [vx * FLOW_SPEED / 2, 0, vz * FLOW_SPEED / 2];
}

/**
 * Pure function. The cells a wheel's paddles sweep: offsets in the plane across its axis whose centres lie `inner`..`outer` blocks from the hub.
 *
 * @param {number} axis - 0 x, 1 y, 2 z
 * @returns {number[][]} [dx, dy, dz] offsets
 *
 * @example ringCells(0, 1, 1.5).length // 8 (the eight cells round a one block wheel)
 * @example ringCells(2, 1, 1.5).every(([, , dz]) => dz === 0) // true
 */
export function ringCells(axis, inner, outer) {
  const out = [], reach = Math.floor(outer);
  for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
    const d = Math.hypot(i, j);
    if (d < inner || d > outer) continue;
    out.push(axis === 0 ? [0, i, j] : axis === 1 ? [i, 0, j] : [i, j, 0]);
  }
  return out;
}

/**
 * Pure function. What water does to a wheel: its angular speed (radians per second about `a`, see the file header) and the water speed hitting
 * its paddles (blocks per second, summed over the cells: the measure of its power).
 *
 * @param {Array<{r: number[], v: number[]}>} cells - water cells of the ring: offset from the hub and the water's velocity
 * @param {number[]} a - axis vector (unit)
 * @returns {{omega: number, push: number}}
 *
 * @example wheelDrive([{r: [0, 0, -2], v: [0, -5, 0]}], [1, 0, 0]) // {omega: -2.5, push: 5} (water falling past the north side of an x wheel: the north side goes down)
 * @example wheelDrive([{r: [0, 0, -2], v: [0, -5, 0]}, {r: [0, 0, 2], v: [0, -5, 0]}], [1, 0, 0]).omega // 0 (both sides: it cannot turn)
 * @example wheelDrive([{r: [0, -2, 0], v: [0, 0, 0]}], [1, 0, 0]) // {omega: 0, push: 0} (still water)
 */
export function wheelDrive(cells, a) {
  let torque = 0, inertia = 0, push = 0;
  for (const {r, v} of cells) {
    const t = (r[1] * v[2] - r[2] * v[1]) * a[0] + (r[2] * v[0] - r[0] * v[2]) * a[1] + (r[0] * v[1] - r[1] * v[0]) * a[2];
    const rr = r[0] * r[0] + r[1] * r[1] + r[2] * r[2];
    torque += t; inertia += rr; push += Math.abs(t) / Math.sqrt(rr);
  }
  return {omega: inertia ? torque / inertia : 0, push};
}

/**
 * Pure function. What the wind does to sails: radians per second and load units.
 *
 * @param {{x: number, z: number, strength: number}} wind - weather.js windNow: unit direction and strength 0..1
 * @param {number} facing - the sails' facing (0, 2, 4, 6)
 * @param {number} open - share of the sail circle that is open air, 0..1
 * @returns {{omega: number, load: number}}
 *
 * @example sailDrive({x: 1, z: 0, strength: 0.5}, 2, 1) // {omega: 1.5, load: 24} (half a gale square on)
 * @example sailDrive({x: 1, z: 0, strength: 0.5}, 0, 1).omega // 0 (wind along the sail disc)
 * @example sailDrive({x: -1, z: 0, strength: 1}, 2, 0.5).omega // 1.5 (from behind turns it too; half the circle is blocked)
 */
export function sailDrive(wind, facing, open) {
  const square = Math.abs(wind.x * DIR_DX[facing] + wind.z * DIR_DZ[facing]), push = wind.strength * square * open;
  return {omega: SAIL_RATE * push, load: SAIL_LOAD * push};
}

/** Pure function. Whether a part takes its next look at the world on this tick (once every SAMPLE_TICKS, spread over parts by cell key). */
const sampleNow = (part, net) => ((net.tickCount + (part.key % SAMPLE_TICKS) + SAMPLE_TICKS) % SAMPLE_TICKS) === 0 || part.rpm === undefined;

/**
 * Pure function. The facing a shaft on the same axis has (shafts face 2, 0 or up only): kinetic speeds are signed about that facing's turn
 * axis, so a part whose model faces the other way round turns its model about this one.
 *
 * @example axleFace(6) // 2
 * @example axleFace(4) // 0
 */
export const axleFace = face => (axisOf(face) === 0 ? 2 : axisOf(face) === 2 ? 0 : face);

/**
 * Pure function. Sign of a sails' speed that turns them clockwise seen from in front (the way they face), about their axle's turn axis.
 *
 * @example sailSign(2) // -1
 * @example sailSign(6) // 1
 */
export const sailSign = facing => {
  const a = turnAxis(axleFace(facing));
  return a[0] * DIR_DX[facing] + a[2] * DIR_DZ[facing];
};

/** Axle ports of the wheels and sails: both ends of their axis. */
const axlePort = (part, face) => axisOf(part.facing) === axisOf(face);

/**
 * Command. Registers a water wheel kind: paddles out to `radius` blocks; it reads the water in the ring `inner`..`outer` blocks from the hub.
 * The wheel stores its wanted speed (`rpm`) and power (`cap`) on the part; the kinetic solver reads them.
 */
function waterWheel(kind, {radius, inner, outer, ...spec}) {
  const rings = [0, 1, 2].map(axis => ringCells(axis, inner, outer));
  definePart(kind, {
    faces: [2, 0], place: "axle", radius, ...spec,
    kin: {role: "source", port: axlePort, capacity: part => part.cap ?? 0, speed: part => part.rpm ?? 0},
    tick(part, power, net) {
      if (!sampleNow(part, net)) return false;
      const level = (x, y, z) => net.waterLevel(x, y, z), cells = [];
      for (const [dx, dy, dz] of rings[axisOf(part.facing)]) {
        const v = waterVelocity(level, part.x + dx, part.y + dy, part.z + dz);
        if (v) cells.push({r: [dx, dy, dz], v});
      }
      const {omega, push} = wheelDrive(cells, turnAxis(part.facing));
      part.rpm = omega / RPM_TO_RAD; part.cap = omega ? Math.round(push * LOAD_PER_FLOW) : 0;
      return false;
    },
    rule: part => (part.rpm ? `Turns at the water's pace and carries ${part.cap} load.` : "Still water holds it. It needs water that runs or falls."),
  });
}

waterWheel("water_wheel", {
  name: "Water Wheel", block: "beam_water_wheel", color: "#8a6038", box: [2, 2, 2, 14, 14, 14], view: "water_wheel",
  radius: 0.8, inner: 1, outer: 1.5,
  hint: "Turns in running or falling water beside it and drives the shafts on its axle. Use it to turn its axle.",
});
waterWheel("great_water_wheel", {
  name: "Great Water Wheel", block: "beam_great_water_wheel", color: "#6a4a2a", box: [0, 0, 0, 16, 16, 16], view: "great_water_wheel",
  radius: 2.4, inner: 1, outer: 2.9,
  hint: "A wheel five blocks across. Water falling on one side of it turns it slowly with great force. Use it to turn its axle.",
});

/** Cells of the circle the sails sweep, per facing axis (x or z), not counting the hub. */
const SAIL_RINGS = [0, 2].map(axis => ringCells(axis, 1, SAIL_LENGTH));

definePart("windmill_sails", {
  name: "Windmill Sails", block: "beam_windmill_sails", color: "#efe6d0", box: [3, 3, 3, 13, 13, 13], faces: [0, 2, 4, 6], place: "flat", view: "windmill_sails",
  hint: "Four cloth sails that the wind turns. They need open air around them and turn fastest with the wind square on.",
  kin: {role: "source", port: axlePort, capacity: part => part.cap ?? 0, speed: part => part.rpm ?? 0},
  tick(part, power, net) {
    if (!sampleNow(part, net)) return false;
    const ring = SAIL_RINGS[axisOf(part.facing) === 0 ? 0 : 1];
    let open = 0;
    for (const [dx, dy, dz] of ring) if (net.cellOpen(part.x + dx, part.y + dy, part.z + dz)) open++;
    const {omega, load} = sailDrive(net.hooks.wind(), part.facing, open / ring.length);
    part.rpm = sailSign(part.facing) * omega / RPM_TO_RAD; part.cap = Math.round(load);
    return false;
  },
  rule: part => (part.cap ? `The wind carries ${part.cap} load on them.` : "No wind reaches them, or the sails are boxed in."),
});
