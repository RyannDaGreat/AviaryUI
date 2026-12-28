/**
 * The carnival: the big top (a striped tent with a ring, stands and two trapezes you can ride), the funhouse (a mirror maze under a clown), the flying chairs, the teacups and the
 * go-karts (a track with walls where you can drive a kart yourself; the others follow the track by themselves). The swings, teacups and go-karts are used by other themes too.
 */
import {ID} from "../../blocks.js";
import {rng} from "../../noise.js";
import {quatFromAxisAngle} from "../../assembly/math.js";
import {disc, ring, makePath, paintPath, pathPoint, yawOfHeading, poseFor} from "../frame.js";
import {SpinRide, KartController, KartField, KART, clockOf} from "../drive.js";
import {cells, plaster, slab, seat, mazeOf, MIDDLE} from "./kit.js";

/** Pure function. Cells of a flat disc into a block list builder (cells within `r` of the middle of cell (0, 0)). */
function discCells(put, r, y, id) {
  const R = Math.ceil(r);
  for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) if (Math.hypot(x, z) <= r) put(x, y, z, id);
}
/** Command. Cells of a flat ring (radius r0 to r1) into a block list builder; `skip(x, z)` leaves cells out. */
function ringCells(put, r0, r1, y, id, skip) {
  const R = Math.ceil(r1);
  for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const d = Math.hypot(x, z); if (d >= r0 && d <= r1 && !skip?.(x, z)) put(x, y, z, id); }
}
/** Pure function. The stripe of a cell round a middle: which of `sectors` equal slices of the circle it is in. @example sectorOf(5, 0, 24) // 0  @example sectorOf(0, 5, 24) // 6 */
const sectorOf = (u, v, sectors) => Math.floor(((Math.atan2(v, u) / (2 * Math.PI) + 1) % 1) * sectors);

/* ---------- the flying chairs ---------- */
/** The mast's height (the canopy's layer), the radius of the canopy and of the ring the chairs hang on, the chairs' height and their count. */
const SWING = {mast: 16, canopy: 8, chairR: 6.5, chairY: 2, chairs: 12};

/** Pure function. The turning part of the flying chairs: a striped canopy, a hub and a spire, and twelve chairs on chains. Layer y = 0 is the walk's first air layer; around cell (0, 0). */
function swingCells({main, trim, accent}) {
  const {put, fill, list} = cells(), {mast, canopy, chairR, chairY, chairs} = SWING;
  fill(-1, mast, -1, 1, mast + 1, 1, plaster(trim));
  for (let z = -canopy; z <= canopy; z++) for (let x = -canopy; x <= canopy; x++) {
    const d = Math.hypot(x, z);
    if (d >= 1.5 && d <= canopy) put(x, mast, z, sectorOf(x, z, 16) & 1 ? plaster(main) : plaster(trim));
    if (d >= canopy - 1 && d <= canopy) put(x, mast + 1, z, slab(accent));
  }
  fill(0, mast + 2, 0, 0, mast + 4, 0, ID.fence); put(0, mast + 5, 0, ID.fairy_warm);
  for (let k = 0; k < chairs; k++) {
    const a = k * 2 * Math.PI / chairs, x = Math.round(chairR * Math.cos(a)), z = Math.round(chairR * Math.sin(a));
    fill(x, chairY + 1, z, x, mast - 1, z, ID.chain); put(x, chairY, z, seat(["red", "blue", "green"][k % 3]));
  }
  return list();
}

const swings = {
  /** Command. A tall striped mast on a round pad with a ring of lights; lamp posts at the corners. The canopy and the chairs that hang from it turn (an assembly). */
  draw(F, look) {
    const {main, trim, accent} = look.colours, {mast} = SWING;
    disc(F, 0, 0, 9.5, 0, 0, plaster("black")); ring(F, 0, 0, 8.8, 9.5, 0, 0, plaster(accent)); disc(F, 0, 0, 2.5, 0, 0, plaster(main));
    for (let y = 1; y <= mast; y++) F.fill(-1, y, -1, 1, y, 1, y % 4 < 2 ? plaster(main) : plaster(trim));
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; F.set(Math.round(7.8 * Math.cos(a)), 0, Math.round(7.8 * Math.sin(a)), ID[look.lamp]); }
    for (const [u, v] of [[10, 10], [-10, 10], [10, -10], [-10, -10]]) { F.fill(u, 1, v, u, 4, v, ID.fence); F.set(u, 5, v, ID[look.lamp]); }
  },
  /** Query. The canopy turns with its twelve chairs: it stops to load, then speeds up, turns and slows down. Riders are belted while it turns. */
  rides(R) {
    const {O, centre} = R.frame, pos = [O[0] + centre[0] + 0.5, O[1] + 1, O[2] + centre[1] + 0.5];
    return {assemblies: [{kind: "funfair_swings", name: "Flying chairs", cells: swingCells(R.look.colours), pivot: MIDDLE, seats: "belt", at: pos, controller: new SpinRide({spin: 1.2, load: 12, run: 26, pos, pivot: MIDDLE, now: R.now})}], steppers: []};
  },
};

/* ---------- the teacups ---------- */
/** The teacups: the radius of the plate they ride on, how many cups, the turn of a cup for one turn of the plate (a whole number, so a cup never jumps). */
const CUPS = {plateR: 6.2, count: 4, spinPerPlate: -3, radius: 2.8};

/** Pure function. A teacup: a 5 by 5 round floor with a coloured rim (open on one side), a post with a wheel in the middle and two seats. Floor layer y = 0 around cell (0, 0). */
function cupCells(key) {
  const {put, fill, list} = cells();
  discCells(put, 2.5, 0, plaster(key)); ringCells(put, 2.1, CUPS.radius, 1, plaster("white"), (x, z) => x >= 2 && Math.abs(z) <= 1);
  ringCells(put, 2.4, CUPS.radius, 2, slab(key), (x, z) => x >= 2 && Math.abs(z) <= 1);
  fill(0, 1, 0, 0, 2, 0, ID.fence); put(0, 3, 0, plaster("white"));
  put(-1, 1, -1, seat("red")); put(-1, 1, 1, seat("red")); put(1, 1, 0, seat("blue"));
  return list();
}

/** Controller of one teacup: it rides round the plate (the plate's turn comes from the shared SpinRide) and turns on its own axis. */
class Cup {
  /** @param {{plate: SpinRide, phase: number, centre: number[], y: number}} o - centre: world [x, z] of the plate's middle */
  constructor({plate, phase, centre, y}) { Object.assign(this, {plate, phase, centre, y}); }

  /** The clock of the plate (the tests and the net set it). */
  get now() { return this.plate.now; }
  set now(fn) { this.plate.now = fn; }

  /** Query. Same as the plate's: whether the seats are held. */
  state() { return this.plate.state(); }

  /** Command. Puts the cup on the plate where the clock says, turned by its own spin. */
  update(dt, asm) {
    void dt;
    const {angle} = this.plate.state(), a = angle + this.phase, spin = angle * CUPS.spinPerPlate + this.phase;
    asm.pos = poseFor([this.centre[0] + CUPS.plateR * Math.cos(a), this.y, this.centre[1] + CUPS.plateR * Math.sin(a)], spin, MIDDLE);
    asm.quat = quatFromAxisAngle([0, 1, 0], spin);
  }
}

const teacups = {
  /** Command. A round plate with a striped rim, a post with a lamp in the middle and lamp posts at the corners. */
  draw(F, look) {
    const {main, trim, accent} = look.colours;
    disc(F, 0, 0, 9.4, 0, 0, plaster(main)); ring(F, 0, 0, 8.6, 9.4, 0, 0, plaster(accent));
    for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12; F.set(Math.round(9 * Math.cos(a)), 0, Math.round(9 * Math.sin(a)), k & 1 ? plaster(trim) : plaster(accent)); }
    F.fill(0, 1, 0, 0, 3, 0, plaster(trim)); F.set(0, 4, 0, ID[look.lamp]);
    for (const [u, v] of [[10, 10], [-10, 10], [10, -10], [-10, -10]]) { F.fill(u, 1, v, u, 3, v, ID.fence); F.set(u, 4, v, ID[look.lamp]); }
  },
  /** Query. Four cups ride round the plate and each turns on its own axis: they stop to load, speed up, turn and slow down (belted while moving). */
  rides(R) {
    const {O, centre} = R.frame, middle = [O[0] + centre[0] + 0.5, O[2] + centre[1] + 0.5], plate = new SpinRide({spin: 0.9, load: 14, run: 26, pos: [middle[0], 0, middle[1]], now: R.now});
    const keys = [R.look.colours.main, R.look.colours.accent, R.look.colours.trim, R.look.colours.accent];
    return {assemblies: Array.from({length: CUPS.count}, (_, k) => ({kind: "funfair_teacup", name: "Teacup", cells: cupCells(keys[k]), pivot: MIDDLE, seats: "belt", at: [middle[0] + CUPS.plateR, O[1] + 1, middle[1]],
      controller: new Cup({plate, phase: k * 2 * Math.PI / CUPS.count, centre: middle, y: O[1] + 1})})), steppers: []};
  },
};

/* ---------- the go-karts ---------- */
/** The track's centre line [u, y, v] (closed, a lap with a chicane), the half width of the floor and the kart's lane inside the walls. */
const KART_LOOP = [[-14, 1, -6], [-2, 1, -7], [4, 1, -3], [13, 1, -6], [14, 1, 6], [3, 1, 7], [-4, 1, 3], [-13, 1, 6]];
const TRACK_HALF = 3, LANE = TRACK_HALF + 0.5 - KART.radius;
/** Where the karts start on the lap (arc length, blocks behind the line) and their colours. */
const GRID = [[0, "red"], [-5, "yellow"], [-10, "blue"], [-15, "green"]];

/** Pure function. A go-kart: 2 wide by 4 long with four wheels, a bumper, a console (the steering) and a spoiler; the nose is -z; the middle of the kart is the origin. */
function kartCells(key) {
  const {put, fill, list} = cells(), c = plaster(key);
  fill(-1, 0, -2, 0, 0, 1, c); fill(-1, 0, -3, 0, 0, -3, ID.plaster_white);
  for (const [x, z] of [[-2, -2], [1, -2], [-2, 1], [1, 1]]) put(x, 0, z, ID.plaster_black_slab);
  put(0, 1, -1, ID.driver_console); put(-1, 1, -1, ID.plaster_white);
  for (const x of [-1, 0]) { put(x, 1, 1, ID.fence); put(x, 2, 1, ID.fence); }
  fill(-1, 3, 1, 0, 3, 1, c);
  return list();
}

const gokarts = {
  /** Command. A closed track (grey floor with a chequered line, striped walls), an infield with flowers and a flag, tyre stacks at the bends and lamp posts. */
  draw(F, look) {
    const {main, trim, accent} = look.colours, path = makePath(KART_LOOP, {closed: true, rounds: 3});
    paintPath(F, path, {half: TRACK_HALF, floor: (u, v) => u === -13 ? ((u + v) & 1 ? ID.plaster_black : ID.plaster_white) : ID.plaster_gray, wall: ID.plaster_white, wallHeight: 1});
    paintPath(F, path, {half: TRACK_HALF, floor: (u, v) => u === -13 ? ((u + v) & 1 ? ID.plaster_black : ID.plaster_white) : ID.plaster_gray, wall: plaster(accent), wallHeight: 0, skip: (u, v) => (u + v) % 4 > 1});
    F.fill(0, 1, 0, 0, 6, 0, ID.fence); F.fill(1, 5, 0, 2, 6, 0, plaster(trim)); F.fill(1, 4, 0, 2, 4, 0, plaster(main));
    for (const [u, v] of [[-16, -9], [15, -9], [16, 9], [-15, 9]]) { F.set(u, 1, v, ID.barrel); F.set(u, 2, v, ID.barrel); F.set(u + 1, 1, v, ID.barrel); }
    for (const [u, v] of [[-10, 11], [10, 11], [-10, -11], [10, -11]]) { F.fill(u, 1, v, u, 3, v, ID.fence); F.set(u, 4, v, ID[look.lamp]); }
  },
  /** Query. Four karts on the track. Sit in one (right click the console) and drive: W and S, A and D. Karts nobody drives follow the track by themselves. */
  rides(R) {
    const path = makePath(KART_LOOP, {closed: true, rounds: 3}), {O, centre, front} = R.frame, track = {path, frame: R.frame, half: LANE}, p = [0, 0, 0, 0, 0];
    const assemblies = GRID.map(([behind, key], i) => {
      pathPoint(path, ((behind % path.length) + path.length) % path.length, p);
      const at = {x: O[0] + centre[0] + 0.5 + front * p[0], y: O[1] + 1, z: O[2] + centre[1] + 0.5 + p[2], yaw: yawOfHeading(p[3], p[4], front)};
      const controller = new KartController(at, track);
      return {kind: "funfair_kart", name: "Go-kart", cells: kartCells(key), pivot: [0, 0, 0], seats: null, at: [at.x, at.y, at.z], controller, netKey: `kart${i}`};
    });
    void clockOf;
    return {assemblies, steppers: [new KartField(assemblies, track)]};
  },
};

/* ---------- the big top ---------- */
/** The tent: radius at the wall, the wall's height, the roof's top layer, the number of stripes, and the seats' tiers (inner and outer radius). */
const TENT = {r: 14.4, wall: 5, top: 20, stripes: 24, ringR: 8.5};
/** Pure function. The roof's radius at layer y (a cone from the wall's top to a point at the top layer). @example roofRadius(6) // 14.4 */
const roofRadius = y => TENT.r * (1 - (y - (TENT.wall + 1)) / (TENT.top - TENT.wall));
/** The trapezes: the layer of the beam they hang from, the length of their chains, the swing's angle and period (seconds), and how long they rest and swing in a cycle. */
const TRAPEZE = {beam: 17, drop: 15, angle: 0.55, period: 5, rest: 9, swing: 21};

/** Pure function. A trapeze: two chains and a bar with two seats; the pivot is the middle of local cell (0, 0, 0) at the beam. */
function trapezeCells() {
  const {put, fill, list} = cells(), {drop} = TRAPEZE;
  for (const z of [-1, 1]) fill(0, -drop + 1, z, 0, 0, z, ID.chain);
  fill(-1, -drop, -1, 1, -drop, 1, ID.oak_planks); put(-1, -drop + 1, 0, seat("red")); put(1, -drop + 1, 0, seat("blue"));
  return list();
}

/** Controller of a pendulum: the assembly swings about a horizontal axis along z through the world point `pivot` (the middle of its local cell (0, 0, 0)); it rests, then swings with a smooth rise and fall. */
class Trapeze {
  /** @param {{pivot: number[], flip?: number, now?: () => number}} o - `flip`: -1 swings the other way (so a pair swings against each other) */
  constructor({pivot, flip = 1, now = Date.now}) { Object.assign(this, {pivot, flip, now}); }

  /** Query. {angle, moving} now. */
  state() {
    const {rest, swing, period, angle} = TRAPEZE, t = clockOf(this.now) % (rest + swing), k = (t - rest) / swing;
    if (k <= 0) return {angle: 0, moving: false};
    return {angle: this.flip * angle * Math.sin(Math.PI * k) * Math.sin(2 * Math.PI * (t - rest) / period), moving: true};
  }

  /** Command. Puts the bar where the clock says (the local point (0.5, 0.5, 0.5) stays on the pivot). */
  update(dt, asm) {
    void dt;
    const {angle} = this.state(), c = Math.cos(angle), s = Math.sin(angle), l = MIDDLE_LOCAL;
    asm.quat = quatFromAxisAngle([0, 0, 1], angle);
    asm.pos = [this.pivot[0] - (c * l[0] - s * l[1]), this.pivot[1] - (s * l[0] + c * l[1]), this.pivot[2] - l[2]];
  }
}
const MIDDLE_LOCAL = [0.5, 0.5, 0.5];

const bigtop = {
  /** Command. A striped tent (a ring wall, a cone roof, a doorway toward the walk), a sawdust ring with a striped edge, two tiers of stands, a beam in the roof with a flag on top. */
  draw(F, look) {
    const {main, trim, accent} = look.colours, {r, wall, top, stripes, ringR} = TENT, stripe = (u, v) => sectorOf(u, v, stripes) & 1 ? plaster(main) : plaster(trim);
    const door = (u, v) => u > 0 && Math.abs(v) <= 2;
    for (let v = -15; v <= 15; v++) for (let u = -15; u <= 15; u++) {
      const d = Math.hypot(u, v);
      if (d <= ringR) F.set(u, 0, v, ID.sand);
      else if (d <= ringR + 1) F.set(u, 0, v, sectorOf(u, v, stripes) & 1 ? plaster(accent) : plaster(trim));
      if (d >= 10 && d <= 11.4 && !door(u, v)) F.set(u, 1, v, ID.oak_planks);
      if (d >= 11.4 && d <= 12.8 && !door(u, v)) { F.set(u, 1, v, ID.oak_planks); F.set(u, 2, v, ID.oak_planks); }
      if (d > r - 1.3 && d <= r) for (let y = 0; y <= wall; y++) if (!(door(u, v) && y >= 1 && y <= 4 && Math.abs(v) <= 2)) F.set(u, y, v, stripe(u, v));
    }
    for (let y = wall + 1; y <= top; y++) {
      const rr = roofRadius(y);
      for (let v = -15; v <= 15; v++) for (let u = -15; u <= 15; u++) { const d = Math.hypot(u, v); if (d <= rr && d > rr - 1.3 - (y === top ? 1 : 0)) F.set(u, y, v, stripe(u, v)); }
    }
    for (let v = -3; v <= 3; v++) F.set(0, TRAPEZE.beam, v, ID.oak_log);
    F.fill(0, top + 1, 0, 0, top + 2, 0, ID.fence); F.fill(1, top + 2, 0, 2, top + 2, 0, plaster(accent));
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + Math.PI / 8, u = Math.round(9 * Math.cos(a)), v = Math.round(9 * Math.sin(a)); F.fill(u, 9, v, u, 10, v, ID.chain); F.set(u, 8, v, ID[look.lamp]); }
    for (const [u, v] of [[15, 15], [-15, 15], [15, -15], [-15, -15]]) { F.fill(u, 1, v, u, 4, v, ID.fence); F.set(u, 5, v, ID[look.lamp]); }
  },
  /** Query. Two trapeze bars hang from the beam in the roof and swing against each other: they rest low while riders sit, then swing wide and ease back (belted while swinging). */
  rides(R) {
    const {O, centre} = R.frame;
    return {assemblies: [-2, 2].map((v, i) => {
      const pivot = [O[0] + centre[0] + 0.5, O[1] + TRAPEZE.beam + 0.5, O[2] + centre[1] + 0.5 + v];
      return {kind: "funfair_trapeze", name: "Trapeze", cells: trapezeCells(), pivot: MIDDLE_LOCAL, seats: "belt", at: [pivot[0] - 0.5, pivot[1] - 0.5, pivot[2] - 0.5], controller: new Trapeze({pivot, flip: i ? -1 : 1, now: R.now})};
    }), steppers: []};
  },
};

/* ---------- the funhouse ---------- */
/** The mirror maze: rooms across and down (rooms of 3 blocks), the walls' height. */
const FUN = {rooms: 5, wallH: 4};

/** Pure function. The pinwheel on the funhouse's roof: four arms with a coloured block at each tip, turning about the middle of cell (0, 0). */
function pinwheelCells({main, accent, trim}) {
  const {put, fill, list} = cells();
  put(0, 0, 0, ID.fence);
  for (const [x, z, key] of [[1, 0, main], [-1, 0, accent], [0, 1, trim], [0, -1, main]]) { fill(x, 0, z, x * 4, 0, z * 4, ID.plaster_white); fill(x * 4 + (x ? 0 : 1), 0, z * 4 + (z ? 0 : 1), x * 4 + (x ? 0 : 1), 0, z * 4 + (z ? 0 : 1), plaster(key)); }
  return list();
}

const funhouse = {
  /** Command. A mirror maze of glass walls with an entrance on the south and an exit on the north, a striped roof, a clown's face above (hair, eyes, red nose, a hat), and a pinwheel on top. */
  draw(F, look, ctx) {
    const {main, trim, accent} = look.colours, maze = mazeOf(FUN.rooms, FUN.rooms, rng(ctx.seed | 0)), half = (maze.width - 1) >> 1;
    for (let v = 0; v < maze.height; v++) for (let u = 0; u < maze.width; u++) {
      F.set(u - half, 0, v - half, (u + v) & 1 ? plaster(main) : plaster(trim));
      if (maze.wall(u, v)) F.fill(u - half, 1, v - half, u - half, FUN.wallH, v - half, ID.glass);
      F.set(u - half, FUN.wallH + 1, v - half, (u >> 1) & 1 ? plaster(main) : plaster(accent));
    }
    const base = FUN.wallH + 1, top = base + 5;
    for (let y = 1; y <= 5; y++) F.fill(-2, base + y, -2, 2, base + y, 2, ID.plaster_white); // the head: a 5 by 5 cube
    F.fill(-2, top + 1, -2, 2, top + 1, 2, plaster(accent)); F.fill(-1, top + 2, -1, 1, top + 3, 1, plaster(main)); // the hat
    F.fill(-2, base + 3, -3, 2, base + 5, -3, ID.plaster_orange); F.fill(-2, base + 3, 3, 2, base + 5, 3, ID.plaster_orange); // the hair either side
    F.set(2, base + 4, -1, ID.plaster_black); F.set(2, base + 4, 1, ID.plaster_black); // eyes
    F.set(3, base + 3, 0, ID.plaster_red); F.fill(2, base + 2, -1, 2, base + 2, 1, ID.plaster_red); // nose and smile
    F.fill(0, top + 4, 0, 0, top + 6, 0, ID.fence); // the pole of the pinwheel
    for (const [u, v] of [[9, 9], [-9, 9], [9, -9], [-9, -9]]) { F.fill(u, 1, v, u, 3, v, ID.fence); F.set(u, 4, v, ID[look.lamp]); }
  },
  /** Query. The pinwheel on the funhouse's roof turns all the time (nobody rides it). */
  rides(R) {
    const {O, centre} = R.frame, pos = [O[0] + centre[0] + 0.5, O[1] + FUN.wallH + 1 + 5 + 7, O[2] + centre[1] + 0.5];
    return {assemblies: [{kind: "funfair_pinwheel", name: "Pinwheel", cells: pinwheelCells(R.look.colours), pivot: MIDDLE, seats: null, at: pos, controller: new SpinRide({spin: 1.6, pos, pivot: MIDDLE, now: R.now})}], steppers: []};
  },
};

export const CARNIVAL_SCENES = {swings, teacups, gokarts, bigtop, funhouse};
