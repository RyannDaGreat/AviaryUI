/**
 * The harvest fair: the tractor ride (a tractor pulls three hay wagons round a fenced dirt oval past a barn, a silo and a wheat field), the hay maze (a maze of hay bales with a
 * lookout in the middle) and the petting zoo (paddocks with blocky animals, a feed barn, a trough; two sheep wander). Earth colours: dirt, hay, oak, thatch and the theme's red.
 */
import {ID} from "../../blocks.js";
import {hash3, rng} from "../../noise.js";
import {makePath} from "../frame.js";
import {Drift} from "../drive.js";
import {cells, plaster, slab, seat, trainSpecs, basin, mazeOf} from "./kit.js";
import {outline, lampPost, cone, gableRoof} from "./medieval.js";

/** The tractor's track: its centre line (a rounded rectangle; the train starts on the east side, heading south), the half width of the dirt road, and the east side's gap in the fence. */
const TRACK = [[12, 1, 5], [12, 1, 7], [-12, 1, 7], [-12, 1, -7], [12, 1, -7]], TRACK_HALF = 2, STATION_HALF_V = 6, STATION_FROM_U = 15;
/** Blocks between the vehicles' middles on the track: a vehicle is 7 or 8 long and its hitch is a block. */
const CAR_GAP = 8;

/** Memo of `trackCells`: the track's cells never change. */
let trackMemo = null;
/**
 * Query. The cells of the road and of its two fences, by the same reach as frame.js paintPath (road within `half` + 0.5 of the centre line, fence within one and a bit more).
 * The result is computed once (it is a pure function of the constants above).
 *
 * @returns {{path: object, road: string[], fence: string[]}} cells as "u,v" keys
 */
function trackCells() {
  if (trackMemo) return trackMemo;
  const path = makePath(TRACK, {closed: true, rounds: 3}), reach = TRACK_HALF + 0.5, outer = TRACK_HALF + 1.5, span = Math.ceil(outer), road = new Set(), fence = new Set();
  for (let k = 0; k < path.n; k += 2) for (let v = Math.round(path.v[k]) - span; v <= Math.round(path.v[k]) + span; v++) for (let u = Math.round(path.u[k]) - span; u <= Math.round(path.u[k]) + span; u++) {
    const d = Math.hypot(u - path.u[k], v - path.v[k]);
    if (d <= reach) road.add(`${u},${v}`); else if (d <= outer) fence.add(`${u},${v}`);
  }
  for (const key of road) fence.delete(key);
  return trackMemo = {path, road: [...road], fence: [...fence], cells: new Set([...road, ...fence])};
}
/** Pure function. A cell key "u,v" as numbers. @example cellOf("3,-4") // [3, -4] */
const cellOf = key => key.split(",").map(Number);

/** Pure function. The blocks of a tractor, nose toward -z: hood, grille, lamps, exhaust, a cab with a seat and a roof, big black rear wheels with yellow hubs, small front wheels, a hitch. Floor layer y = 0 around cell (0, 0). */
function tractorCells({trim, accent}) {
  const {put, fill, list} = cells(), body = plaster(accent), tyre = ID.plaster_black, hub = plaster(trim);
  fill(-1, 1, -3, 1, 2, -1, body); put(0, 1, -4, hub); put(0, 2, -4, hub); put(-1, 2, -4, ID.lantern); put(1, 2, -4, ID.lantern); put(0, 3, -2, tyre); put(0, 4, -2, tyre);
  fill(-1, 1, 0, 1, 1, 2, body); put(0, 2, 1, seat("green"));
  for (const x of [-1, 1]) for (const z of [0, 2]) fill(x, 2, z, x, 5, z, ID.fence);
  fill(-1, 6, 0, 1, 6, 2, slab(trim)); put(0, 4, 0, ID.glass);
  for (const x of [-2, 2]) {
    for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) if (dy * dy + dz * dz <= 4) put(x, 2 + dy, 1 + dz, tyre);
    put(x, 2, 1, hub); fill(x, 5, 0, x, 5, 2, slab(accent)); fill(x, 0, -3, x, 1, -2, tyre);
  }
  fill(-1, 0, 1, 1, 0, 1, ID.oak_log); fill(-1, 0, -2, 1, 0, -2, ID.oak_log); put(0, 1, 3, ID.fence);
  return list();
}

/** Pure function. The blocks of a hay wagon, nose toward -z: planked floor on an axle, four black wheels, hay along both sides and at both ends, three seats, hitches front and back. Floor layer y = 0 around cell (0, 0). */
function wagonCells() {
  const {put, fill, list} = cells(), tyre = ID.plaster_black;
  fill(-1, 1, -2, 1, 1, 2, ID.oak_planks); fill(-1, 0, -1, 1, 0, -1, ID.oak_log); fill(-1, 0, 1, 1, 0, 1, ID.oak_log);
  for (const x of [-2, 2]) for (const z of [-1, 1]) fill(x, 0, z, x, 1, z, tyre);
  fill(-1, 2, -2, -1, 2, 2, ID.hay_bale); fill(1, 2, -2, 1, 2, 2, ID.hay_bale); put(0, 2, -2, ID.hay_bale); put(0, 2, 2, ID.hay_bale);
  for (const z of [-1, 0, 1]) put(0, 2, z, seat("red"));
  fill(0, 1, -4, 0, 1, -3, ID.fence); put(0, 1, 3, ID.fence);
  return list();
}

/** Where the barn, the silo and the wheat stand in the field inside the track (frame cells). */
const BARN = {u0: -8, u1: -3, half: 2}, SILO = {u: 0, v: 0}, WHEAT = {u0: 3, u1: 8, v0: -3, v1: 3};

const tractor = {
  /** Command. A fenced dirt road in a rounded oval (open to a plank platform on the walk's side), a red barn with a slate roof, a silo, a wheat field with a scarecrow, and hay, bushes and lamps round it. */
  draw(F, look) {
    const {trim, accent} = look.colours, {road, fence} = trackCells(), red = plaster(accent), white = plaster("white");
    for (const key of road) { const [u, v] = cellOf(key); F.set(u, 0, v, (u * 7 + v * 3) % 11 === 0 ? ID.mud : ID.dirt); }
    for (const key of fence) { const [u, v] = cellOf(key); if (!(u >= STATION_FROM_U && Math.abs(v) <= STATION_HALF_V)) F.set(u, 1, v, ID.fence); }
    F.fill(STATION_FROM_U, 0, -STATION_HALF_V, 17, 0, STATION_HALF_V, ID.oak_planks); F.set(17, 1, -STATION_HALF_V + 1, ID.bench_oak); F.set(17, 1, STATION_HALF_V - 1, ID.bench_oak);
    lampPost(F, look, 17, -STATION_HALF_V); lampPost(F, look, 17, STATION_HALF_V);
    const {u0, u1, half} = BARN; // the barn: red walls with white corners, a wide door toward the track's east side, a slate roof
    for (let v = -half; v <= half; v++) for (let u = u0; u <= u1; u++) {
      if (Math.abs(v) !== half && u !== u0 && u !== u1) continue;
      const corner = Math.abs(v) === half && (u === u0 || u === u1);
      F.fill(u, 1, v, u, 3, v, corner ? white : red);
    }
    F.fill(u1, 1, -1, u1, 2, 1, 0); F.fill(u1, 3, -1, u1, 3, 1, white); F.fill(u1, 1, -2, u1, 2, -2, white); F.fill(u1, 1, 2, u1, 2, 2, white);
    gableRoof(F, u0, u1, 0, half + 1, 4, {stair: "slate_tile", gable: red});
    F.fill(u0 + 1, 1, -1, u0 + 1, 2, 1, ID.hay_bale); F.set(u0 + 2, 1, 1, ID.hay_bale); F.set(u0 + 2, 1, -1, ID.barrel);
    const {u: su, v: sv} = SILO; // the silo: a 3 by 3 tower with two yellow bands and a red cap
    F.fill(su - 1, 1, sv - 1, su + 1, 6, sv + 1, ID.plaster_gray); outline(F, su - 1, sv - 1, su + 1, sv + 1, 3, plaster(trim)); outline(F, su - 1, sv - 1, su + 1, sv + 1, 5, plaster(trim));
    cone(F, su, sv, 1, 7, red); F.set(su + 2, 1, sv, ID.hay_bale);
    for (let v = WHEAT.v0; v <= WHEAT.v1; v++) for (let u = WHEAT.u0; u <= WHEAT.u1; u++) { F.set(u, 0, v, ID.tilled); if (v) F.set(u, 1, v, ID.crop_wheat); }
    F.set(6, 1, 0, ID.scarecrow); F.set(3, 1, 0, ID.pumpkin); F.set(8, 1, 0, ID.pumpkin);
    const {cells: used} = trackCells();
    for (let t = -17; t <= 17; t++) for (const [u, v] of [[t, -11], [t, 11], [-16 - (t & 1), t], [16 + (t & 1), t]]) {
      if (Math.abs(u) > 17 || Math.abs(v) > 11 || used.has(`${u},${v}`) || (u >= STATION_FROM_U && Math.abs(v) <= STATION_HALF_V + 1)) continue;
      const k = (t % 6 + 6) % 6;
      if (k === 0) F.set(u, 1, v, ID.bush); else if (k === 3) F.set(u, 1, v, ID.hay_bale); else if (k === 4 && (t & 1) === 0) F.set(u, 1, v, ID.flower_marigold);
    }
    for (const [u, v] of [[-16, -10], [16, -10], [-16, 10], [16, 10]]) { F.fill(u, 1, v, u, 3, v, ID.oak_log); F.set(u, 4, v, ID.oak_leaves); F.fill(u - 1, 4, v, u + 1, 4, v, ID.oak_leaves, id => id === 0); F.fill(u, 4, v - 1, u, 4, v + 1, ID.oak_leaves, id => id === 0); F.set(u, 5, v, ID.oak_leaves); }
  },
  /** Query. A tractor with three hay wagons round the oval: they wait at the platform, then run a lap and come back. Riders sit on the wagons and are belted while the train moves. */
  rides(R) {
    const {path} = trackCells(), colours = R.look.colours, specs = trainSpecs(R, {path, cycle: {kind: "loop", length: path.length, speed: TRAIN_SPEED, dwell: TRAIN_WAIT}, cars: 4, gap: CAR_GAP, make: k => k ? wagonCells() : tractorCells(colours), kind: "funfair_wagon", name: "Hay wagon", seats: "belt"});
    specs[0].kind = "funfair_tractor"; specs[0].name = "Tractor";
    return {assemblies: specs, steppers: []};
  },
};
/** The train's speed on the road (blocks per second) and its wait at the platform (seconds). */
const TRAIN_SPEED = 4, TRAIN_WAIT = 14;

/** The hay maze: rooms across and down (31 by 19 cells at 3 cells a room, so the maze fills the bay's width), the cells of the walls' height, the clearing's half size, the salt of the random stream. */
const MAZE = {cols: 10, rows: 6, period: 3, wallHeight: 3, clearHalf: 3, salt: 5151};

/** Memo of the mazes by seed (a park's maze is the same for every chunk column that draws it). */
const mazeMemo = new Map();
/** Query. The maze of a park's seed (a cache of a pure function of the seed). */
function mazeOfSeed(seed) {
  if (!mazeMemo.has(seed)) mazeMemo.set(seed, mazeOf(MAZE.cols, MAZE.rows, rng(hash3(seed, 0, 0, MAZE.salt)), MAZE.period));
  return mazeMemo.get(seed);
}

const haymaze = {
  /** Command. The walls (three hay bales high, lanterns on some posts), a dirt floor, arches over the entrance (south, toward the walk) and the exit (north), a clearing in the middle with a lookout of hay and planks (ladder on its south face, a pumpkin on top), a scarecrow, pumpkins and bales. */
  draw(F, look, ctx) {
    const {accent} = look.colours, maze = mazeOfSeed(ctx.seed), {width, height} = maze, {clearHalf, wallHeight, period} = MAZE;
    const halfU = (width - 1) / 2, halfV = (height - 1) / 2, inClearing = (u, v) => Math.abs(u) <= clearHalf && Math.abs(v) <= clearHalf;
    F.fill(-halfU, 0, -halfV, halfU, 0, halfV, ID.dirt);
    for (let v = -halfV; v <= halfV; v++) for (let u = -halfU; u <= halfU; u++) {
      const U = halfU - u, V = v + halfV; // the maze's own coordinates: mirrored along u, so its entrance is on the walk's side
      if (!maze.wall(U, V) || inClearing(u, v)) continue;
      F.fill(u, 1, v, u, wallHeight, v, ID.hay_bale);
      if (U % period === 0 && V % period === 0 && U > 0 && V > 0 && U < width - 1 && V < height - 1 && (U / period + V / period) % 3 === 0) F.set(u, wallHeight + 1, v, ID[look.lamp]);
    }
    for (const V of [0, height - 1]) { // an arch over the entrance (V = last, the south wall) and the exit (V = 0)
      const U0 = V ? 0 : width - 1 - period;
      for (let U = U0; U <= U0 + period; U++) F.set(halfU - U, wallHeight + 1, V - halfV, ID.oak_planks);
      for (const U of [U0, U0 + period]) F.set(halfU - U, wallHeight + 2, V - halfV, ID[look.lamp]);
      F.set(halfU - U0 - 1, wallHeight + 2, V - halfV, slab(accent)); F.set(halfU - U0 - 2, wallHeight + 2, V - halfV, slab("white"));
    }
    F.fill(-1, 1, -1, 1, 2, 1, ID.hay_bale); F.fill(-1, 3, -1, 1, 3, 1, ID.oak_planks); // the lookout: a stack of bales under a plank deck
    outline(F, -1, -1, 1, 1, 4, ID.fence); F.set(0, 4, 1, 0); F.set(0, 4, 0, ID.pumpkin); F.fill(0, 1, 2, 0, 4, 2, ID.ladder_s);
    F.set(-2, 1, 2, ID.scarecrow); F.set(-3, 1, 2, ID.hay_bale);
    for (const [u, v] of [[2, -2], [-2, -2], [2, 2], [0, -3], [0, 3]]) F.set(u, 1, v, ID.pumpkin);
    F.set(3, 1, 0, ID.hay_bale); F.set(-3, 1, 0, ID.hay_bale);
  },
};

/** The petting zoo's animals as cells [forward, side, y, id], y from 1 (the ground's first air block); forward is the way the animal faces, the side is its right (0 and 1: they are two wide). */
const ANIMALS = (() => {
  const white = ID.plaster_white, black = ID.plaster_black, pink = ID.plaster_pink, gray = ID.plaster_gray, put = (list, f, s, y, id) => list.push([f, s, y, id]);
  const sheep = [], pig = [], cow = [], goat = [], hen = [];
  for (const s of [0, 1]) {
    for (const f of [-1, 1]) { put(sheep, f, s, 1, black); put(pig, f, s, 1, pink); put(goat, f, s, 1, gray); }
    for (const f of [-1, 0, 1]) { put(sheep, f, s, 2, white); put(sheep, f, s, 3, white); put(pig, f, s, 2, pink); put(goat, f, s, 2, white); }
    put(sheep, 2, s, 3, black); put(pig, 2, s, 2, pink); put(pig, 2, s, 3, pink); put(goat, 2, 0, 3, white);
    for (const f of [-2, 1]) put(cow, f, s, 1, white);
    for (const f of [-2, -1, 0, 1]) for (const y of [2, 3]) put(cow, f, s, y, (f * 3 + s * 5 + y) % 4 === 0 ? black : white);
    put(cow, 2, s, 3, white); put(cow, 2, s, 4, white); put(cow, 3, s, 3, ID.plaster_orange);
  }
  put(sheep, -2, 0, 3, white); put(pig, 3, 0, 2, ID.plaster_orange); put(pig, 3, 1, 2, ID.plaster_orange); put(pig, -2, 0, 2, pink);
  put(cow, -3, 0, 3, black); put(cow, 2, 0, 5, ID.plaster_yellow); put(cow, 2, 1, 5, ID.plaster_yellow);
  put(goat, 2, 0, 4, gray); put(goat, -2, 0, 2, gray);
  put(hen, 0, 0, 1, white); put(hen, -1, 0, 2, ID.plaster_white_slab); put(hen, 1, 0, 2, white); put(hen, 1, 0, 3, ID.plaster_red_slab); put(hen, 2, 0, 2, ID.plaster_orange_slab);
  return {sheep, pig, cow, goat, hen};
})();
/** The way an animal faces: its forward step in (u, v). The animal's side is its forward turned right. */
const FACING = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]};

/** Command. An animal of ANIMALS at cell (u, v), facing a direction (n, s, e, w). */
function placeAnimal(F, kind, u, v, facing) {
  const [du, dv] = FACING[facing], [su, sv] = [-dv, du];
  for (const [f, s, y, id] of ANIMALS[kind]) F.set(u + f * du + s * su, y, v + f * dv + s * sv, id);
}

/** Pure function. A wandering sheep's block list: the sheep of ANIMALS with the nose toward -z (the side toward +x), floor layer y = 0. Its pivot is [1, 0, 0.5]: the middle of its body. */
function sheepCells() {
  const {put, list} = cells();
  for (const [f, s, y, id] of ANIMALS.sheep) put(s, y - 1, -f, id);
  return list();
}
/** Where the two wandering sheep walk their small circles: the paddock's cell (u, v) and the phase. The circle's radius (blocks) and the angular speed (radians per second; negative: the nose leads). */
const WANDERERS = [[-5, -6.5, 0], [0, -6.5, 3]], WANDER = {radius: 0.5, spin: -0.7};

/** Command. A paddock fence: the outline of a rectangle of cells with one gap (cells [u, v] to leave open). */
function paddock(F, u0, v0, u1, v1, gaps) {
  outline(F, u0, v0, u1, v1, 1, ID.fence);
  for (const [u, v] of gaps) F.set(u, 1, v, 0);
}

const zoo = {
  /** Command. A feed barn at the back (thatch roof, open front with a counter, hay), a dirt path, five fenced paddocks (sheep, pigs, goats on a rock, a cow with a trough, hens with a coop), a hay store, an entrance arch with a lantern and lamp posts. */
  draw(F, look) {
    const {trim, accent} = look.colours;
    F.fill(-8, 0, -1, 14, 0, 1, ID.dirt); // the path from the entrance to the barn
    F.fill(-13, 0, -4, -9, 0, 4, ID.oak_planks); // the barn: planked walls, thatched roof, open front with a counter
    for (let v = -4; v <= 4; v++) for (let u = -13; u <= -9; u++) {
      if (Math.abs(v) !== 4 && u !== -13 && u !== -9) continue;
      F.fill(u, 1, v, u, 3, v, (Math.abs(v) === 4 && (u === -13 || u === -9)) || (u === -13 && v === 0) ? ID.oak_log : ID.oak_planks);
    }
    F.fill(-9, 1, -3, -9, 3, 3, 0); for (const v of [-3, -2, -1, 1, 2, 3]) F.set(-9, 1, v, ID.counter_oak); for (const v of [-4, 4]) F.fill(-9, 1, v, -9, 3, v, ID.oak_log);
    gableRoof(F, -13, -9, 0, 5, 4, {stair: "thatch", gable: ID.oak_planks});
    F.fill(-12, 1, -3, -11, 2, -3, ID.hay_bale); F.fill(-12, 1, 3, -11, 2, 3, ID.hay_bale); F.fill(-12, 3, -3, -12, 3, -3, ID.hay_bale); F.set(-12, 1, 0, ID.barrel); F.set(-11, 1, 0, ID.barrel); F.set(-12, 2, 0, ID.barrel);
    F.set(-10, 3, 0, ID.chain); F.set(-10, 2, 0, ID.lantern_brass); F.set(-8, 1, -2, ID.crate); F.set(-8, 1, 2, ID.hay_bale);
    paddock(F, -8, -10, 3, -3, [[-3, -3]]); paddock(F, 3, -10, 10, -3, [[6, -3]]); paddock(F, 10, -10, 14, -3, [[12, -3]]); // north: sheep, pigs, goats
    paddock(F, -8, 3, 3, 10, [[-3, 3]]); paddock(F, 3, 3, 10, 10, [[6, 3]]); // south: the cow, the hens
    placeAnimal(F, "pig", 6, -6, "e"); placeAnimal(F, "pig", 7, -8, "w");
    placeAnimal(F, "goat", 11, -6, "n");
    F.fill(13, 1, -9, 13, 2, -9, ID.mossstone); F.set(13, 1, -8, ID.mossstone);
    placeAnimal(F, "cow", -2, 5, "e"); F.fill(0, 1, 9, 1, 1, 9, ID.hay_bale);
    basin(F, (u, v) => u >= -6 && u <= -4 && v === 9 ? 1 : 0, [-6, 9, -4, 9], {lining: () => ID.oak_planks, rim: () => ID.oak_planks, maxDepth: 1});
    outline(F, -7, 8, -3, 10, 1, ID.oak_planks); F.fill(-6, 1, 9, -4, 1, 9, 0);
    for (const [u, v, facing] of [[5, 5, "e"], [6, 7, "w"], [8, 5, "s"], [5, 9, "e"]]) placeAnimal(F, "hen", u, v, facing);
    F.fill(8, 1, 8, 9, 2, 9, ID.oak_planks); F.fill(7, 3, 7, 10, 3, 10, ID.thatch_slab); F.set(8, 1, 7, ID.oak_planks); // the hens' coop
    F.fill(11, 1, 5, 13, 1, 8, ID.hay_bale); F.fill(11, 2, 6, 13, 2, 8, ID.hay_bale); F.fill(12, 3, 7, 12, 3, 8, ID.hay_bale); F.set(11, 1, 9, ID.barrel); F.set(13, 1, 9, ID.crate); F.set(11, 1, 4, ID.crate); // the hay store
    for (const v of [-2, 2]) { F.fill(14, 1, v, 14, 4, v, ID.fence); }
    F.fill(14, 5, -2, 14, 5, 2, ID.oak_planks); F.fill(14, 6, -2, 14, 6, 2, slab(accent)); F.fill(14, 6, -1, 14, 6, 1, slab(trim)); F.set(14, 4, 0, ID.lantern_chained);
    for (const [u, v] of [[-7, -2], [-7, 2], [3, -2], [3, 2]]) lampPost(F, look, u, v);
    for (const v of [-6, 6]) F.set(-14, 1, v, ID.bush_bloom);
  },
  /** Query. Two sheep that wander small circles in their paddock (they are a part of the scene, nobody sits on them). */
  rides(R) {
    const {O, centre, front} = R.frame, assemblies = WANDERERS.map(([u, v, phase]) => {
      const pos = [O[0] + centre[0] + 0.5 + front * u, O[1] + 1, O[2] + centre[1] + 0.5 + v], pivot = [1, 0, 0.5];
      return {kind: "funfair_sheep", name: "Sheep", cells: sheepCells(), pivot, seats: null, at: pos, controller: new Drift({pos, radius: WANDER.radius, spin: WANDER.spin, bob: 0, phase, pivot, now: R.now})};
    });
    return {assemblies, steppers: []};
  },
};

export const FARM_SCENES = {tractor, haymaze, zoo};
