/**
 * The water park: the wave pool (waves run in from the deep end, swan boats drift), the lazy river (tubes float round an island), the water slides (rafts ride down three
 * chutes from a tower), the log flume (boats climb a lift and drop), the splash pad and the beach. Pools are real water dug in and sealed (kit.js basin); the chutes and the flume
 * trough are plaster painted along a path (frame.js paintPath), since water cannot run down a stair of blocks.
 */
import {ID} from "../../blocks.js";
import {makePath, paintPath, disc} from "../frame.js";
import {Drift, clockOf} from "../drive.js";
import {cells, plaster, slab, seat, trainSpecs, basin, channelDepth, MIDDLE} from "./kit.js";

/** Height of the water's surface over the ground's top block (blocks): the source blocks reach the top block, whose water is 0.9 high. */
const SURFACE = 0.9;

/** Command. A parasol: a pole and a 3 by 3 disc of slabs in a colour. */
function parasol(F, u, v, key) {
  F.fill(u, 1, v, u, 4, v, ID.fence);
  F.fill(u - 1, 5, v - 1, u + 1, 5, v + 1, slab(key)); F.set(u, 6, v, plaster(key));
}

/** Command. A palm: a trunk that leans one block, a crown of leaves and a coconut. */
function palm(F, u, v, lean = 1) {
  F.fill(u, 1, v, u, 4, v, ID.palm_log); F.fill(u + lean, 5, v, u + lean, 6, v, ID.palm_log);
  for (const [du, dv] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) F.set(u + lean + du, 7, v + dv, ID.palm_leaves);
  F.set(u + lean + 1, 6, v, ID.palm_leaves); F.set(u + lean - 1, 6, v, ID.palm_leaves); F.set(u + lean, 6, v + 1, ID.fruit_coconut);
}

/** Command. A sun lounger: two slabs of a colour with a white pillow slab at the head (toward -v). */
function lounger(F, u, v, key) {
  F.set(u, 1, v, slab(key)); F.set(u, 1, v + 1, slab(key)); F.set(u, 1, v - 1, ID.plaster_white_slab);
}

/** Pure function. The blocks of a swan boat: a white body 3 by 3, a curved neck and an orange beak at the bow (-z), one seat. Floor layer y = 0 around cell (0, 0). */
function swanCells({trim}) {
  const {put, fill, list} = cells();
  fill(-1, 0, -1, 1, 0, 1, ID.plaster_white); fill(-1, 1, 1, 1, 1, 1, ID.plaster_white); fill(-1, 1, -1, -1, 1, 0, ID.plaster_white); fill(1, 1, -1, 1, 1, 0, ID.plaster_white);
  put(0, 0, 2, ID.plaster_white); put(0, 1, 2, ID.plaster_white); put(0, 2, 2, plaster(trim));
  put(0, 1, -2, ID.plaster_white); put(0, 2, -2, ID.plaster_white); put(0, 3, -2, ID.plaster_white); put(0, 3, -3, ID.plaster_white); put(0, 3, -4, plaster("orange"));
  put(0, 1, 0, seat("blue"));
  return list();
}

/** Pure function. The blocks of a swimming ring: a ring of a colour with a white middle block under a seat. Floor layer y = 0 around cell (0, 0). */
function tubeCells(key) {
  const {put, fill, list} = cells();
  fill(-1, 0, -1, 1, 0, 1, plaster(key)); put(0, 0, 0, ID.plaster_white); put(0, 1, 0, seat("red"));
  return list();
}

/** The half width of a wave crest (blocks): 13 either side of its middle. */
const WAVE_HALF = 13;
/** Pure function. The foam crest of a wave: a row of white slabs with blue slabs behind it. The local origin is the cell corner at its middle. */
function waveCells() {
  const {fill, list} = cells();
  fill(-WAVE_HALF, 0, 0, WAVE_HALF, 0, 0, ID.plaster_white_slab); fill(-WAVE_HALF, 0, 1, WAVE_HALF, 0, 1, ID.plaster_blue_slab);
  return list();
}

/** Controller of a wave: a crest that runs from the deep end to the beach every `period` seconds, rising as it comes and sinking into the water at both ends. */
class WaveRun {
  /** @param {{x: number, z0: number, z1: number, y: number, period: number, now?: () => number}} o - world x of the crest's middle, z of its start and end, the water's surface y */
  constructor({x, z0, z1, y, period, now = Date.now}) { Object.assign(this, {x, z0, z1, y, period, now}); }

  /** Command. Puts the crest where the clock says. */
  update(dt, asm) {
    void dt;
    const k = (clockOf(this.now) % this.period) / this.period, up = Math.sin(Math.PI * k);
    asm.pos = [this.x, this.y - 1 + up * 1.1, this.z0 + (this.z1 - this.z0) * k];
    asm.quat = [0, 0, 0, 1];
  }
}

/** Pure function. The world position of the middle of cell (u, v). */
const middleOf = (R, u, v) => [R.frame.O[0] + R.frame.centre[0] + 0.5 + R.frame.front * u, R.frame.O[2] + R.frame.centre[1] + 0.5 + v];

/** The wave pool: the pool's cells run u -12..12 and v -9..3; depth 1 near the beach (south), 4 at the deep end. */
const POOL = {half: 12, north: -9, south: 3};

const wavepool = {
  /** Command. The pool (deeper toward the north), the beach to the south with loungers, parasols and palms, a lifeguard chair, and the wave machine's wall at the deep end. */
  draw(F, look) {
    const {main, trim, accent} = look.colours, {half, north, south} = POOL;
    const depthOf = (u, v) => Math.abs(u) <= half && v >= north && v <= south ? (v > 0 ? 1 : v > -3 ? 2 : v > -6 ? 3 : 4) : 0;
    basin(F, depthOf, [-half, north, half, south], {lining: (u, v) => (u + v) & 1 ? plaster(main) : plaster(trim), rim: () => ID.chalk_brick, maxDepth: 4});
    F.fill(-half - 3, 0, south + 2, half + 3, 0, south + 8, ID.sand);
    for (const [u, key] of [[-9, main], [-5, accent], [-1, main], [4, accent], [8, main]]) lounger(F, u, south + 5, key);
    for (const [u, key] of [[-7, accent], [2, main], [10, trim]]) parasol(F, u, south + 7, key);
    palm(F, -half - 2, south + 3); palm(F, half + 2, south + 4, -1); palm(F, -half - 2, north + 1); palm(F, half + 2, north + 1, -1);
    F.fill(10, 1, south + 3, 10, 3, south + 3, ID.fence); F.set(10, 4, south + 3, ID.chair_white); F.fill(9, 5, south + 2, 11, 5, south + 4, slab(accent)); // the lifeguard chair
    F.fill(-13, 0, north - 2, 13, 1, north - 2, ID.chalk_brick); F.fill(-13, 2, north - 2, 13, 2, north - 2, ID.fence); // the wave machine's wall
    for (let u = -12; u <= 12; u += 4) F.fill(u, 3, north - 2, u, 4, north - 2, ID[look.lamp]);
  },
  /** Query. A wave crest that runs to the beach every few seconds, and three swan boats on their own small circles (free seats). */
  rides(R) {
    const {O, centre} = R.frame, y = O[1] + SURFACE, x = O[0] + centre[0], z0 = O[2] + centre[1] + POOL.north, z1 = O[2] + centre[1] + POOL.south;
    const wave = {kind: "funfair_wave", name: "Wave", cells: waveCells(), pivot: [0, 0, 0], seats: null, at: [x, y, z0], controller: new WaveRun({x, z0, z1, y, period: 14, now: R.now})};
    const swans = [[-6, -5, 0], [5, -1, 2], [-2, 1, 4]].map(([u, v, phase]) => {
      const [sx, sz] = middleOf(R, u, v);
      return {kind: "funfair_swan", name: "Swan boat", cells: swanCells(R.look.colours), pivot: MIDDLE, seats: "free", at: [sx, y, sz], controller: new Drift({pos: [sx, y, sz], radius: 2.5, spin: 0.25, bob: 0.06, phase, pivot: MIDDLE, now: R.now})};
    });
    return {assemblies: [wave, ...swans], steppers: []};
  },
};

/** The lazy river's centre line: a rounded loop 22 by 14 blocks, at the water's surface. */
const RIVER = [[-11, SURFACE, -7], [11, SURFACE, -7], [11, SURFACE, 7], [-11, SURFACE, 7]];

const lazyriver = {
  /** Command. A channel of real water round a grass island with palms, a deck with a bench and a parasol; lamp posts on the banks. Swim in from any side. */
  draw(F, look) {
    const {main, trim, accent} = look.colours, path = makePath(RIVER, {closed: true, rounds: 4});
    basin(F, channelDepth(path, 2, 2), [-15, -10, 15, 10], {lining: (u, v) => (u + v) & 1 ? plaster(main) : plaster(accent), rim: () => ID.chalk_brick, maxDepth: 2});
    palm(F, -4, -1); palm(F, 4, 2, -1); palm(F, 0, -3);
    F.fill(-2, 0, 2, 2, 0, 3, ID.oak_planks); parasol(F, 0, 3, accent); F.set(-2, 1, 2, ID.bench_oak);
    for (const [u, v] of [[-14, -4], [14, -4], [-14, 4], [14, 4]]) { F.fill(u, 1, v, u, 3, v, ID.fence); F.set(u, 4, v, ID[look.lamp]); }
    for (let u = -9; u <= 9; u += 6) { F.fill(u, 1, 11, u, 4, 11, ID.fence); F.set(u, 5, 11, plaster(trim)); }
  },
  /** Query. Six tubes that float round the river at a walking pace; sit on one any time. */
  rides(R) {
    const path = makePath(RIVER, {closed: true, rounds: 4}), keys = ["red", "yellow", "white", "orange", "pink", "green"];
    const assemblies = keys.flatMap((key, k) => trainSpecs(R, {path, cycle: {kind: "flow", length: path.length, speed: 1.4}, cars: 1, gap: 0, make: () => tubeCells(key), kind: "funfair_tube", name: "Tube", seats: "free"}).map(s => { s.controller.offset = k * path.length / keys.length; return s; }));
    return {assemblies, steppers: []};
  },
};

/** The three chutes of the slides tower as paths [u, y, v], from the deck's south edge (v -4) down to the splash pool (v 6): two straight, one with an S bend. y is the surface of the bed. */
const CHUTES = [
  [[-9, 16, -4], [-9, 16, -2], [-9, 1.2, 5], [-9, 1.2, 7]],
  [[-5, 16, -4], [-5, 16, -2], [-4, 11, 0], [-6, 6, 2], [-5, 1.2, 5], [-5, 1.2, 7]],
  [[-1, 16, -4], [-1, 16, -2], [-1, 1.2, 5], [-1, 1.2, 7]],
];

const slides = {
  /** Command. A tower with a ladder up its north face and a deck on top, three chutes (white sides, striped bed) down to a shallow splash pool at the south end. */
  draw(F, look) {
    const {main, trim, accent} = look.colours;
    F.fill(-7, 0, -10, -5, 14, -8, plaster(main)); F.fill(-7, 6, -10, -5, 6, -8, plaster(trim)); F.fill(-7, 11, -10, -5, 11, -8, plaster(trim));
    F.fill(-11, 15, -11, -1, 15, -5, ID.oak_planks); F.fill(-11, 16, -11, -1, 16, -5, ID.fence); F.fill(-10, 16, -10, -2, 16, -6, 0);
    for (const u of [-9, -5, -1]) F.set(u, 16, -5, 0); // the chutes start in gaps of the fence
    F.fill(-6, 1, -11, -6, 15, -11, ID.ladder_n); F.fill(-6, 16, -11, -6, 16, -11, 0); // the ladder leans on the tower's north face; the deck's fence is open over it
    for (const pts of CHUTES) paintPath(F, makePath(pts, {rounds: 3}), {half: 1, floor: (u, v) => (u + v) & 1 ? plaster(accent) : plaster(main), wall: plaster(trim), wallHeight: 1, post: ID.oak_log, postGap: 3, postFrom: 3});
    const depthOf = (u, v) => u >= -12 && u <= 3 && v >= 7 && v <= 10 ? 1 : 0;
    basin(F, depthOf, [-12, 7, 3, 10], {lining: (u, v) => (u + v) & 1 ? plaster(main) : plaster(trim), rim: () => ID.chalk_brick, maxDepth: 1});
    F.fill(-11, 1, -4, -11, 3, -4, ID.fence); F.set(-11, 4, -4, ID[look.lamp]);
  },
  /** Query. A ring raft on each chute: it waits at the top, rides down, waits at the bottom to let riders off, and goes back up empty and fast. */
  rides(R) {
    const assemblies = CHUTES.flatMap((pts, i) => {
      const path = makePath(pts, {rounds: 3}), cycle = {kind: "ping", length: path.length, speed: 6.5, backSpeed: 11, dwell: 9 + i * 2};
      return trainSpecs(R, {path, cycle, cars: 1, gap: 0, make: () => tubeCells(["yellow", "red", "orange"][i]), kind: "funfair_raft", name: "Raft", seats: "belt"});
    });
    return {assemblies, steppers: []};
  },
};

/** The flume's centre line: the station on the east side heading north, a lift, the top run west, the drop on the west side and the return along the south. */
const FLUME = [[12, 1, 9], [12, 1, 1], [12, 9, -7], [12, 9, -9], [-12, 9, -9], [-12, 9, -3], [-12, 1, 4], [-12, 1, 9], [4, 1, 9]];

const flume = {
  /** Command. An open wooden trough with a blue bed, on a trestle where it is high; a station with a platform; foam at the splashdown; lamp posts. */
  draw(F, look) {
    const {main, trim, accent} = look.colours;
    paintPath(F, makePath(FLUME, {closed: true, rounds: 3}), {half: 1, floor: plaster(accent), wall: ID.oak_planks, wallHeight: 1, post: ID.oak_log, postGap: 3, postFrom: 3});
    F.fill(14, 0, 2, 16, 1, 9, ID.oak_planks); F.fill(14, 2, 2, 14, 2, 9, ID.fence); F.fill(16, 2, 2, 16, 2, 9, ID.fence); F.fill(14, 2, 2, 16, 2, 2, ID.fence); F.fill(14, 2, 9, 14, 2, 9, ID.fence); F.fill(16, 2, 9, 16, 2, 9, ID.fence);
    F.fill(15, 3, 2, 15, 7, 2, ID.fence); F.fill(14, 8, 2, 16, 8, 2, plaster(main)); F.set(15, 9, 2, ID[look.lamp]);
    F.fill(-14, 0, 3, -10, 0, 7, ID.plaster_white_slab); F.fill(-14, 1, 3, -14, 2, 3, plaster(trim));
    for (const u of [-6, 0, 6]) { F.fill(u, 1, 12, u, 4, 12, ID.fence); F.set(u, 5, 12, plaster(main)); }
  },
  /** Query. Three log boats on the loop: they wait in the station, climb, run the top and drop. Riders are belted while the boats move. */
  rides(R) {
    const path = makePath(FLUME, {closed: true, rounds: 3});
    const make = () => {
      const {put, fill, list} = cells();
      fill(-1, 0, -2, 1, 0, 2, ID.oak_planks); fill(-1, 1, -2, -1, 1, 2, ID.oak_log); fill(1, 1, -2, 1, 1, 2, ID.oak_log); fill(-1, 1, 2, 1, 1, 2, ID.oak_log);
      put(0, 0, -3, ID.oak_planks); put(0, 1, -3, ID.oak_log); put(0, 1, 0, seat("red")); put(0, 1, 1, seat("red"));
      return list();
    };
    return {assemblies: trainSpecs(R, {path, cycle: {kind: "loop", length: path.length, speed: 6, dwell: 10}, cars: 3, gap: 14, make, kind: "funfair_boat", name: "Log boat", seats: "belt"}), steppers: []};
  },
};

const splashpad = {
  /** Command. A shallow tiled pool with five mushroom fountains (a pillar with water on top that spills down into the pool), benches round it, and four lamp posts. */
  draw(F, look) {
    const {main, trim, accent} = look.colours, depthOf = (u, v) => Math.hypot(u, v) <= 8.5 ? 1 : 0;
    basin(F, depthOf, [-9, -9, 9, 9], {lining: (u, v) => ((u >> 1) + (v >> 1)) & 1 ? plaster(main) : plaster(accent), rim: (u, v) => (u + v) & 1 ? ID.chalk_brick : plaster(trim), maxDepth: 1});
    for (const [u, v, h] of [[-4, -4, 3], [4, -4, 3], [-4, 4, 3], [4, 4, 3], [0, 0, 5]]) { F.fill(u, 0, v, u, h, v, ID.plaster_white); F.set(u, h + 1, v, ID.water_8); }
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + Math.PI / 8; F.set(Math.round(11 * Math.cos(a)), 1, Math.round(11 * Math.sin(a)), ID.bench_oak); }
    for (const [u, v] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) { F.fill(u, 1, v, u, 3, v, ID.fence); F.set(u, 4, v, ID[look.lamp]); }
  },
};

const beach = {
  /** Command. A sand beach with a strip of shallow water at its north edge, loungers and parasols, a volleyball net, a sandcastle and a drinks stand with a striped roof. */
  draw(F, look) {
    const {main, trim, accent} = look.colours, depthOf = (u, v) => Math.abs(u) <= 12 && v >= -9 && v <= -7 ? 1 : 0;
    F.fill(-14, 0, -10, 14, 0, 9, ID.sand);
    basin(F, depthOf, [-12, -9, 12, -7], {lining: () => ID.sand, rim: () => ID.sand, maxDepth: 1});
    for (const [u, v, key] of [[-10, -3, main], [-7, -3, accent], [-4, -3, trim], [6, -3, accent], [9, -3, main]]) lounger(F, u, v, key);
    parasol(F, -8, -1, accent); parasol(F, 7, -1, main);
    F.fill(-3, 1, 3, -3, 4, 3, ID.fence); F.fill(3, 1, 3, 3, 4, 3, ID.fence); F.fill(-2, 4, 3, 2, 4, 3, ID.rope); // a volleyball net
    disc(F, 0, 6, 2, 1, 1, ID.sand); F.fill(-1, 2, 6, 1, 2, 6, ID.sand); F.set(0, 3, 6, ID.sand); F.set(0, 4, 6, plaster("red")); // a sandcastle with a flag
    F.fill(10, 1, 5, 14, 3, 7, plaster(trim)); F.fill(11, 1, 5, 13, 2, 6, 0); F.fill(10, 4, 4, 14, 4, 8, slab(accent)); F.fill(11, 1, 5, 13, 1, 5, ID.counter_white);
    palm(F, -13, 6); palm(F, 13, -4, -1); palm(F, -13, -5);
  },
};

export const WATER_SCENES = {wavepool, lazyriver, slides, flume, splashpad, beach};
