/**
 * The moving rides of a theme park as block lists and controllers: the Ferris wheel (a wheel assembly and a level gondola on each of its
 * hangers), the carousel (one turning floor with its canopy and ponies) and the bumper cars (a car assembly each, a car is driven from its
 * console). The block lists are pure; `runtime.js` makes the assemblies from them.
 *
 * Palette: cream plaster, red plaster as the main colour, yellow, teal and blue only on the cars and stalls, oak timber, warm fairy lights.
 * Every shape is stepped in whole blocks (the rim is a 16 sided polygon drawn in blocks, not a circle).
 *
 * Local frames: the wheel and the carousel are drawn around the corner (0, 0) of their axis so that turning them about it is exact: cells run
 * from -n to n - 1. A gondola and a car are drawn around the cell column (0, 0).
 */
import {ID} from "../blocks.js";
import {quatFromYaw, quatYaw, quatFromAxisAngle} from "../assembly/math.js";

/** Keys of the plaster colours a car or gondola may wear. */
export const COLOURS = ["red", "teal", "yellow", "blue", "white"];
const plaster = key => ID[`plaster_${key}`];

/** Block list builder: `put(x, y, z, id)` and `fill(x0, y0, z0, x1, y1, z1, id)` (inclusive corners); later writes win. */
function cells() {
  const map = new Map();
  const put = (x, y, z, id) => map.set(`${x},${y},${z}`, [x, y, z, id]);
  const fill = (x0, y0, z0, x1, y1, z1, id) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id); };
  return {put, fill, list: () => [...map.values()]};
}

/**
 * Pure function. The cells a straight segment passes, as integer [x, y] cells in order, without repeats (the segment points are in cell
 * corner coordinates: a point (3.4, -0.2) is in cell (3, -1)).
 *
 * @param {number[]} a - [x, y] start
 * @param {number[]} b - [x, y] end
 * @returns {number[][]}
 *
 * @example lineCells([0.5, 0.5], [3.5, 0.5]) // [[0, 0], [1, 0], [2, 0], [3, 0]]
 * @example lineCells([0.5, 0.5], [2.5, 2.5]).length // 5 (a diagonal also steps through the corner cells)
 */
export function lineCells(a, b) {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4) || 1, out = [], seen = new Set();
  for (let i = 0; i <= steps; i++) {
    const x = Math.floor(a[0] + (b[0] - a[0]) * i / steps), y = Math.floor(a[1] + (b[1] - a[1]) * i / steps), key = `${x},${y}`;
    if (!seen.has(key)) { seen.add(key); out.push([x, y]); }
  }
  return out;
}

/**
 * Pure function. The corners of a regular polygon around the origin, `n` of them, the first one straight below the middle (angle -90 degrees).
 *
 * @example ringVertices(10, 4).map(v => v.map(c => Math.round(c))) // [[0, -10], [10, 0], [0, 10], [-10, 0]]
 */
export const ringVertices = (radius, n) => Array.from({length: n}, (_, k) => { const t = -Math.PI / 2 + k * 2 * Math.PI / n; return [radius * Math.cos(t), radius * Math.sin(t)]; });

/** Sides of the wheel's rim polygon; every second corner carries a gondola. */
const RIM_SIDES = 16;

/**
 * Pure function. The blocks of the Ferris wheel: two rims, spokes, a hub with an axle, and a cross bar at every
 * gondola corner. Cells run around the axis corner (0, 0); z runs -3..3 with the rims at z = -2 and 2 and the axle end caps at +-3.
 *
 * @param {number} radius - rim radius, blocks
 * @returns {number[][]} [x, y, z, id] cells
 *
 * @example wheelBlocks(10.5).some(b => b[3] === ID.fairy_warm) // true (lit rim)
 */
export function wheelBlocks(radius, colours = {main: "red", trim: "white"}) {
  const {put, fill, list} = cells(), verts = ringVertices(radius, RIM_SIDES), rimPlanes = [-2, 2], white = plaster(colours.trim), red = plaster(colours.main);
  fill(-1, -1, -3, 0, 0, 3, ID.oak_log); // axle block through the hub
  fill(-1, -1, -1, 0, 0, 1, red);
  verts.forEach((v, k) => {
    const next = verts[(k + 1) % RIM_SIDES];
    for (const z of rimPlanes) {
      for (const [x, y] of lineCells(v, next)) put(x, y, z, k % 2 ? white : red);
      for (const [x, y] of lineCells([0, 0], v).slice(2)) put(x, y, z, ID.fence); // the spoke
    }
  });
  verts.forEach((v, k) => { // after the segments, so that no line overwrites a corner
    const [cx, cy] = [Math.floor(v[0]), Math.floor(v[1])];
    for (const z of rimPlanes) put(cx, cy, z, k % 2 ? ID.fairy_warm : ID.fairy_red); // the lights sit on the corners
    if (k % 2 === 0) fill(cx, cy, -1, cx, cy, 1, white); // the bar the gondola hangs from
  });
  return list();
}

/**
 * Pure function. A gondola: a floor, fenced sides, a roof and a hanger, around the cell column (0, 0); the floor is the layer y = 0 and the
 * hanger ends at y = 6 (the roof of the cabin is y = 3). The south side (+z) is open: you step in from the platform.
 *
 * @param {string} colour - key of a plaster colour
 * @returns {number[][]} [x, y, z, id] cells
 *
 * @example gondolaBlocks("red").some(b => b[1] === 5) // true (the hanger)
 */
export function gondolaBlocks(colour) {
  const {put, fill, list} = cells(), c = plaster(colour);
  fill(-1, 0, -1, 1, 0, 1, c);
  for (const x of [-1, 1]) fill(x, 1, -1, x, 2, 1, ID.fence);
  fill(-1, 1, -1, 1, 1, -1, ID.fence);
  fill(-1, 3, -1, 1, 3, 1, ID.plaster_white);
  put(0, 3, 0, ID.fairy_warm);
  fill(0, 4, 0, 0, 5, 0, ID.fence);
  return list();
}

/**
 * Pure function. The carousel: a turning floor in the shape of an octagon (cells run -6..5 around the axis corner), a fence round its edge, a
 * central column, eight poles, a canopy of two steps and eight ponies. Layer y = 0 is the floor.
 *
 * @returns {number[][]} [x, y, z, id] cells
 *
 * @example carouselBlocks().filter(b => b[1] === 0).length > 100 // true
 */
export function carouselBlocks(colours = {main: "red", trim: "white", accent: "yellow"}) {
  const {put, fill, list} = cells(), RIM = 8.5, ROOF = 7.5, main = plaster(colours.main), trim = plaster(colours.trim), accent = plaster(colours.accent);
  const inside = (i, j, reach) => Math.abs(i + 0.5) <= reach - 2.5 && Math.abs(j + 0.5) <= reach - 2.5 || Math.abs(i + 0.5) + Math.abs(j + 0.5) <= reach;
  for (let j = -6; j <= 5; j++) for (let i = -6; i <= 5; i++) {
    if (!inside(i, j, RIM)) continue;
    const edge = !inside(i + 1, j, RIM) || !inside(i - 1, j, RIM) || !inside(i, j + 1, RIM) || !inside(i, j - 1, RIM);
    put(i, 0, j, edge ? main : (i + j) & 1 ? trim : ID.chalk_brick);
    if (edge) put(i, 1, j, ID.fence);
  }
  fill(-1, 1, -1, 0, 7, 0, ID.oak_log);
  for (const [i, j] of [[4, 1], [4, -2], [-5, 1], [-5, -2], [1, 4], [-2, 4], [1, -5], [-2, -5]]) fill(i, 1, j, i, 4, j, ID.oak_log);
  for (let j = -6; j <= 5; j++) for (let i = -6; i <= 5; i++) {
    if (inside(i, j, ROOF)) put(i, 5, j, (Math.abs(i + 0.5) + Math.abs(j + 0.5)) > ROOF - 1.5 ? trim : main);
    if (inside(i, j, ROOF - 3)) put(i, 6, j, accent);
    if (inside(i, j, ROOF) && !inside(i + 1, j, ROOF) && !(i & 1)) put(i, 4, j, ID.fairy_warm);
  }
  for (let k = 0; k < 8; k++) { // ponies: a white body and a yellow head on a spot ring, every other one on the outer ring
    const t = k * Math.PI / 4, r = k % 2 ? 3.3 : 4.2, i = Math.floor(r * Math.cos(t)), j = Math.floor(r * Math.sin(t));
    put(i, 1, j, trim); put(i, 2, j, accent);
  }
  return list();
}

/**
 * Pure function. A bumper car: a 4 by 4 floor around the axis corner (cells -2..1), a low body, a driver console in front of the standing spot
 * and a pole with a light at the back. The standing spot is the corner (0, 0) at y = 1.
 *
 * @param {string} colour - key of a plaster colour
 * @returns {number[][]} [x, y, z, id] cells
 *
 * @example carBlocks("teal").some(b => b[3] === ID.driver_console) // true
 */
export function carBlocks(colour) {
  const {put, fill, list} = cells(), c = plaster(colour);
  fill(-2, 0, -2, 1, 0, 1, c);
  fill(-2, 1, -2, 1, 1, -2, c); fill(-2, 1, -1, -2, 1, 1, c); fill(1, 1, -1, 1, 1, 1, c); fill(-2, 1, 1, 1, 1, 1, c);
  put(0, 1, -1, ID.driver_console);
  put(-1, 1, -1, ID.plaster_white); // a headlight on each side of the console
  put(-1, 2, 1, ID.fence); put(-1, 3, 1, ID.fence); put(-1, 4, 1, ID.fairy_red);
  return list();
}

/**
 * Pure function. Turn of the Ferris wheel from its quaternion (about the z axis).
 *
 * @example wheelAngle([0, 0, 0, 1]) // 0
 * @example wheelAngle([0, 0, Math.sin(0.25), Math.cos(0.25)]) // 0.5
 */
export const wheelAngle = q => 2 * Math.atan2(q[2], q[3]);

/**
 * Pure function. The turn of a ride at a time of the world clock: it runs from the same clock on every machine, so every player sees it at the same angle.
 *
 * @param {number} spin - radians per second
 * @param {number} nowMs - the wall clock (Date.now())
 * @returns {number} angle in [0, 2 PI)
 *
 * @example clockAngle(0.5, 4000).toFixed(2) // "2.00"
 * @example clockAngle(Math.PI, 1000).toFixed(2) // "3.14"
 * @example clockAngle(Math.PI, 2000).toFixed(2) // "0.00"
 */
export const clockAngle = (spin, nowMs) => ((spin * nowMs / 1000) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);

/** Controller of the wheel: it turns with the world clock (so every player sees the same angle). Saved nowhere (the park builds it again). */
export class WheelController {
  /** @param {number} spin - radians per second about +z @param {() => number} [now] - wall clock in ms */
  constructor(spin, now = Date.now) { this.spin = spin; this.now = now; }

  /** Command. Sets the turn the clock says; called before every step. */
  update(dt, asm) { void dt; asm.angVel = [0, 0, 0]; asm.quat = quatFromAxisAngle([0, 0, 1], clockAngle(this.spin, this.now())); }
}

/**
 * Controller of a gondola: it hangs level from its corner of the wheel and follows it round, whatever the wheel turns to.
 */
export class GondolaController {
  /**
   * @param {object} wheel - the wheel assembly
   * @param {number} k - which gondola (0..count - 1)
   * @param {number} count - gondolas on the wheel
   * @param {{x: number, y: number, z: number, radius: number}} hub
   */
  constructor(wheel, k, count, hub) { this.wheel = wheel; this.k = k; this.count = count; this.hub = hub; }

  /** Query. Where the pivot of the gondola is for a wheel angle: the hanger corner on the rim, the cabin hanging under it. */
  pivot(angle) {
    const t = -Math.PI / 2 + this.k * 2 * Math.PI / this.count + angle, {x, y, z, radius} = this.hub;
    return [x + radius * Math.cos(t) - 0.5, y + radius * Math.sin(t) - 0.5 - HANGER_TOP, z];
  }

  /** Command. Puts the gondola on its corner of the rim. */
  update(dt, asm) { void dt; asm.pos = this.pivot(wheelAngle(this.wheel.quat)); }
}
/** Height of the hanger's top above the floor of a gondola (blocks). */
export const HANGER_TOP = 6;

/** Controller of the carousel: a turn about the vertical axis that follows the world clock (every player sees the same angle). */
export class CarouselController {
  /** @param {number} spin - radians per second @param {() => number} [now] - wall clock in ms */
  constructor(spin, now = Date.now) { this.spin = spin; this.now = now; }

  /** Command. Sets the turn the clock says. */
  update(dt, asm) { void dt; asm.angVel = [0, 0, 0]; asm.quat = quatFromYaw(clockAngle(this.spin, this.now())); }
}

/** Bumper car physics: top speed, acceleration, how fast it turns, how much of its speed the floor takes per second, the bounce off walls and cars, the car radius. */
export const CAR = {top: 7, accel: 9, turn: 2.2, drag: 1.4, bounce: 0.8, radius: 2.1};
/** How long an unmanned car keeps one steering choice (seconds, from and to), and how often it drives. */
const WANDER = {from: 1, to: 3};

/**
 * Pure function. One step of a car against its arena: drive, turn, slow down, bounce off the walls. `s` is {x, z, vx, vz, yaw}, `keys`
 * is {fwd, turn} (-1, 0 or 1). Returns the new state.
 *
 * @param {object} s
 * @param {{fwd: number, turn: number}} keys
 * @param {number} dt
 * @param {{x0: number, x1: number, z0: number, z1: number}} box - the middle of the car stays inside it, shrunk by the car radius
 *
 * @example stepCar({x: 10, z: 10, vx: 0, vz: 0, yaw: 0}, {fwd: 1, turn: 0}, 0.5, {x0: 0, x1: 20, z0: 0, z1: 20}).vz < 0 // true (yaw 0 faces north, -z)
 */
export function stepCar(s, keys, dt, box) {
  const yaw = s.yaw + keys.turn * CAR.turn * dt, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  let vx = s.vx + fx * keys.fwd * CAR.accel * dt, vz = s.vz + fz * keys.fwd * CAR.accel * dt;
  const keep = Math.max(0, 1 - CAR.drag * dt), speed = Math.hypot(vx, vz), cap = speed > CAR.top ? CAR.top / speed : 1;
  vx *= keep * cap; vz *= keep * cap;
  let x = s.x + vx * dt, z = s.z + vz * dt;
  if (x < box.x0 + CAR.radius) { x = box.x0 + CAR.radius; vx = Math.abs(vx) * CAR.bounce; }
  if (x > box.x1 - CAR.radius) { x = box.x1 - CAR.radius; vx = -Math.abs(vx) * CAR.bounce; }
  if (z < box.z0 + CAR.radius) { z = box.z0 + CAR.radius; vz = Math.abs(vz) * CAR.bounce; }
  if (z > box.z1 - CAR.radius) { z = box.z1 - CAR.radius; vz = -Math.abs(vz) * CAR.bounce; }
  return {x, z, vx, vz, yaw};
}

/**
 * Pure function. Two cars that overlap are pushed apart and trade the speed along the line between them (an elastic bump of equal masses,
 * softened by the bounce). Mutates the two states. Returns the speed of the bump (0 when they do not touch).
 *
 * @example (() => { const a = {x: 0, z: 0, vx: 4, vz: 0}, b = {x: 3, z: 0, vx: 0, vz: 0}; return bumpCars(a, b) > 0 && b.vx > a.vx; })() // true
 */
export function bumpCars(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, dist = Math.hypot(dx, dz) || 1e-6, min = CAR.radius * 2;
  if (dist >= min) return 0;
  const nx = dx / dist, nz = dz / dist, push = (min - dist) / 2;
  a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
  const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (rel <= 0) return 0;
  const j = rel * (1 + CAR.bounce) / 2;
  a.vx -= nx * j; a.vz -= nz * j; b.vx += nx * j; b.vz += nz * j;
  return rel;
}

/**
 * Controller of one bumper car. Its state lives in `s` (x, z, vx, vz, yaw); the arena steps all cars together (`ArenaCars`). Driven from the
 * console (the helm), or wandering when nobody drives it.
 */
export class CarController {
  /** @param {{x: number, y: number, z: number, yaw?: number}} at - y is the height of the floor layer */
  constructor(at) {
    this.y = at.y;
    this.s = {x: at.x, z: at.z, vx: 0, vz: 0, yaw: at.yaw ?? 0};
    this.keys = {fwd: 0, turn: 0}; this.driven = false;
    this.wander = {fwd: 1, turn: 0, left: 0};
    this.hint = "Bumper car: W goes, S backs, A and D turn, right click gets out";
  }

  /** Command. The driver's keys. */
  drive(dt, input) {
    void dt;
    const down = a => input.isDown(a) ? 1 : 0;
    this.keys = {fwd: down("forward") - down("back"), turn: down("left") - down("right")};
    this.driven = true;
  }

  /** Command. Another player drove this car and let go (net/vehicles.js): it carries on from where it stands. */
  netHanded(asm) { Object.assign(this.s, {x: asm.pos[0], z: asm.pos[2], vx: 0, vz: 0, yaw: quatYaw(asm.quat)}); }

  /** Command. The driver got out. */
  release() { this.keys = {fwd: 0, turn: 0}; this.driven = false; }

  /** Query. The keys the car uses this step: the driver's, or a wanderer's (an unmanned car keeps drifting about so the arena is alive). */
  steer(dt) {
    if (this.driven) return this.keys;
    const w = this.wander;
    w.left -= dt;
    if (w.left <= 0) { w.left = WANDER.from + Math.random() * (WANDER.to - WANDER.from); w.turn = Math.floor(Math.random() * 3) - 1; w.fwd = Math.random() < 0.8 ? 1 : 0; }
    return w;
  }

  /** Command. Sets the assembly on the state (the arena has already stepped it). */
  update(dt, asm) { void dt; asm.pos = [this.s.x, this.y, this.s.z]; asm.quat = quatFromYaw(this.s.yaw); }
}

/** Pure function. The heading of a quaternion, re-exported for the tests. */
export const headingOf = quatYaw;

/**
 * The cars of one arena stepped together: every car drives or wanders, bounces off the arena walls and bumps the others.
 */
export class ArenaCars {
  /** @param {{x0: number, x1: number, z0: number, z1: number}} box - inner floor of the arena @param {{controller: CarController}[]} cars - car assemblies */
  constructor(box, cars) { this.box = box; this.cars = cars; this.bumped = 0; }

  /** Command. One step; returns the strongest bump of the step (speed of two cars hitting, 0 for none). */
  step(dt) {
    let strongest = 0;
    for (const {controller: c} of this.cars) c.s = stepCar(c.s, c.steer(dt), dt, this.box);
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) strongest = Math.max(strongest, bumpCars(this.cars[i].controller.s, this.cars[j].controller.s));
    return strongest;
  }
}
