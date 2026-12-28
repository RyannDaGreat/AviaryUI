/**
 * The Cinder Keep: a fortress somebody started to build in the world and nobody finished. A square curtain wall with a tower at each corner, a gate on the south
 * side, a courtyard with a forge pit (lava behind a low rim), and a two storey hall with reliquaries (loot) and a stair. It is ruined on purpose: the wall has
 * missing stretches and the hall's roof has holes. Wretches live in it and wisps fly over it.
 *
 * It stands on a cell grid (CELL blocks). A cell holds a keep with chance CHANCE when the ground there is dry and flat enough (the site test reads `baseAt`, the
 * ground before keeps, so the result does not depend on itself). The ground is graded: flat at the keep's level inside the footprint, blending back over APRON.
 * `keepColumn` is the whole design as a pure function of the local cell (u, v) (u east, v south, in blocks from the middle): a list of vertical runs, so the
 * generator, the tests and the spawner share it.
 */
import {hash3, rand01, smoothstep, lerp} from "../../noise.js";
import {SEA_Y} from "./age.js";

/** Grid cell (blocks) and chance of a keep per cell. */
export const CELL = 650, CHANCE = 0.75;
/** The footprint's half width (the outer wall's outside face), and the blocks the ground blends back over. */
export const HALF = 22, APRON = 16;
/** No keep this close to the origin (the arrival apron, and the first minutes of play stay quiet). */
const ORIGIN_CLEAR = 220;
/** A site is dry and flat enough when every sample (the middle, corners and edge middles of the footprint) is at least this far over the lava and they differ by at most FLAT. */
const DRY = 3, FLAT = 7;
/** Sites tried in a cell before it holds no keep (each a fresh jitter; the shores and canyons leave few flat dry spots). */
const SITE_TRIES = 4;
/** Hash salts. */
const SALT = {cell: 6101, ruin: 6102, tower: 6103, roof: 6104, spawn: 6105};
/** Wall: thickness (blocks, from the outside face in), mean height over the ground and the ruin's depth (blocks the height may drop). Towers: the footprint's edge (|u| and |v| from here out) and height. */
const WALL = {thick: 3, height: 7, ruin: 5}, TOWER = {from: 16, height: 14};
/**
 * The hall's rectangle (u0, u1, v0, v1; its wall is 2 thick), the roof's height over the ground, the upper floor's block height (its top is one over: a stair of STAIR_STEPS
 * steps climbs to it) and the first row of the upper floor going north (v).
 */
const HALL = {u: [-8, 8], v: [-15, -3], roof: 11, upper: 5, upperV: -9};
const STAIR_STEPS = HALL.upper - 1;
/** The forge pit's rectangle (u0, u1, v0, v1). */
const PIT = {u: [10, 15], v: [2, 7]};

/**
 * Pure function. The keep of one grid cell, or null.
 *
 * @param {number} seed @param {number} ix @param {number} iz - cell
 * @param {(x: number, z: number) => number} baseAt - ground height before keeps
 * @returns {{x: number, z: number, y: number, id: string}|null} y: the courtyard's floor (the top solid block)
 * @example keepOfCell(1, 0, 0, () => 60) === keepOfCell(1, 0, 0, () => 60) // true: deterministic (null or a keep)
 */
export function keepOfCell(seed, ix, iz, baseAt) {
  const h = k => rand01(hash3(seed + SALT.cell, ix, k, iz));
  if (h(0) >= CHANCE) return null;
  const e = HALF - 1, offsets = [[0, 0], [-e, -e], [e, -e], [-e, e], [e, e], [0, -e], [0, e], [-e, 0], [e, 0]];
  for (let attempt = 0; attempt < SITE_TRIES; attempt++) { // the first jittered site in the cell that is dry and flat enough
    const x = Math.round((ix + 0.2 + 0.6 * h(1 + 2 * attempt)) * CELL), z = Math.round((iz + 0.2 + 0.6 * h(2 + 2 * attempt)) * CELL);
    if (Math.hypot(x, z) < ORIGIN_CLEAR) continue;
    const samples = offsets.map(([u, v]) => baseAt(x + u, z + v));
    if (Math.min(...samples) >= SEA_Y + DRY && Math.max(...samples) - Math.min(...samples) <= FLAT) return {x, z, y: Math.round(samples[0]), id: `${ix},${iz}`};
  }
  return null;
}

/** Memo of keeps by seed and cell (a keep is asked for at every column of the land and its apron). */
const MEMO = new Map();

/**
 * Query (memoised). The keeps whose footprint and apron reach a point.
 *
 * @param {number} seed @param {number} x @param {number} z @param {(x: number, z: number) => number} baseAt
 * @param {number} [margin] - extra blocks of reach (a column asks from its middle with the half width of the column and its ring)
 * @returns {object[]} keeps (keepOfCell rows)
 */
export function keepsNear(seed, x, z, baseAt, margin = 0) {
  const out = [], ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const key = `${seed}:${ix + dx}:${iz + dz}`;
    if (!MEMO.has(key)) MEMO.set(key, keepOfCell(seed, ix + dx, iz + dz, baseAt));
    const keep = MEMO.get(key);
    if (keep && Math.max(Math.abs(x - keep.x), Math.abs(z - keep.z)) <= HALF + APRON + margin) out.push(keep);
  }
  return out;
}

/**
 * Pure function. The ground height at (x, z) once a keep has graded it: the keep's floor inside the footprint, easing back to `h` over the apron.
 *
 * @example keepGrade({x: 0, z: 0, y: 60}, 0, 0, 70) // 60
 * @example keepGrade({x: 0, z: 0, y: 60}, 22 + 16, 0, 70) // 70
 * @example keepGrade({x: 0, z: 0, y: 60}, 22 + 8, 0, 70) // 65
 */
export function keepGrade(keep, x, z, h) {
  const d = Math.max(Math.abs(x - keep.x), Math.abs(z - keep.z)) - HALF;
  return d <= 0 ? keep.y : d >= APRON ? h : lerp(keep.y, h, smoothstep(0, APRON, d));
}

/** Pure function. A hash in [0, 1) of a local cell and a salt. */
const roll = (seed, salt, u, k, v) => rand01(hash3(seed + salt, u, k, v));

/**
 * Pure function. The height of the outer wall at a local cell of its ring (blocks over the courtyard floor): the mean, a ruin that drops whole stretches (five blocks
 * long) to a stub, and a little wobble.
 *
 * @example wallHeight(1, 22, 0) >= 1 // true
 */
export function wallHeight(seed, u, v) {
  const along = Math.abs(u) === Math.max(Math.abs(u), Math.abs(v)) ? v : u, stretch = Math.floor(along / 5);
  const broken = roll(seed, SALT.ruin, Math.sign(u) * 7 + (Math.abs(u) > Math.abs(v) ? 1 : 0), stretch, Math.sign(v) * 3 + 1) < 0.22;
  return broken ? 1 + Math.floor(roll(seed, SALT.ruin, u, 1, v) * 2) : WALL.height + Math.floor(roll(seed, SALT.ruin, u, 2, v) * 3) - 1;
}

/**
 * Pure function. The vertical runs of the keep at a local cell: [from, to, block key], heights over the courtyard floor (0 is the floor block itself, negative is under it),
 * in the order they are written (later runs win). Air is the key "air". The same for any seed except where the ruin and the roof holes fall.
 *
 * @param {number} seed - the keep's hash seed @param {number} u - east of the middle @param {number} v - south of the middle
 * @returns {Array<[number, number, string]>}
 * @example keepColumn(1, 0, 0)[0] // [0, 0, "cn_keep_floor"]  (the middle of the courtyard)
 * @example keepColumn(1, 0, 21).some(([a, b, k]) => k === "air") // true  (the gate stands open on the south wall: u 0, v 21)
 */
export function keepColumn(seed, u, v) {
  const au = Math.abs(u), av = Math.abs(v), r = Math.max(au, av), out = [];
  if (r > HALF) return out;
  out.push([0, 0, roll(seed, SALT.ruin, u, 9, v) < 0.18 ? "basalt_brick" : "cn_keep_floor"]);
  const corner = au >= TOWER.from && av >= TOWER.from;
  if (corner) { // a tower: a walled well, open to the sky of rock, with a door on each inner side
    const edge = au === TOWER.from || av === TOWER.from || r === HALF, doorSide = (au === TOWER.from && av >= 18 && av <= 20) || (av === TOWER.from && au >= 18 && au <= 20);
    const high = TOWER.height - Math.floor(roll(seed, SALT.tower, u, 1, v) * 3 * (r === HALF ? 1 : 0.5));
    if (edge) { out.push([1, high, "cn_keep_brick"]); if (doorSide) out.push([1, 3, "air"], [4, 4, "cn_keep_brick"]); if ((u + v) % 2 === 0) out.push([high + 1, high + 1, "cn_keep_brick"]); }
    if (u === Math.sign(u) * 21 && v === Math.sign(v) * 21 && roll(seed, SALT.tower, Math.sign(u), 5, Math.sign(v)) < 0.5) out.push([1, 1, "cn_reliquary"]);
    if (u === Math.sign(u) * 21 && v === Math.sign(v) * 20) out.push([5, 5, "cn_ember_lamp"]);
    return out;
  }
  if (r >= HALF - WALL.thick + 1) { // the curtain wall
    const gate = v >= HALF - WALL.thick + 1 && au <= 1 && v > 0;
    if (gate) { out.push([1, 6, "air"], [7, 7, "cn_keep_brick"], [8, 8, au === 0 ? "cn_ember_lamp" : "cn_keep_brick"]); return out; }
    const h = wallHeight(seed, u, v);
    out.push([1, h, "cn_keep_brick"]);
    if (h > 3 && (u + v) % 2 === 0) out.push([h + 1, h + 1, "cn_keep_brick"]);
    return out;
  }
  if (u >= PIT.u[0] - 1 && u <= PIT.u[1] + 1 && v >= PIT.v[0] - 1 && v <= PIT.v[1] + 1) { // the forge pit: lava below the floor, a low rim round it
    const rim = u < PIT.u[0] || u > PIT.u[1] || v < PIT.v[0] || v > PIT.v[1];
    if (rim) out.push([1, 1, "cn_keep_brick"]);
    else out.push([-3, -3, "cn_keep_brick"], [-2, 0, "lava_8"]);
    return out;
  }
  const [hu0, hu1] = HALL.u, [hv0, hv1] = HALL.v;
  if (u >= hu0 && u <= hu1 && v >= hv0 && v <= hv1) return out.concat(hallColumn(seed, u, v));
  return out;
}

/** Pure function. The runs of the hall at a local cell inside its rectangle (the floor run is already written). */
function hallColumn(seed, u, v) {
  const [hu0, hu1] = HALL.u, [hv0, hv1] = HALL.v, out = [];
  const wall = u <= hu0 + 1 || u >= hu1 - 1 || v <= hv0 + 1 || v >= hv1 - 1;
  const door = v >= hv1 - 1 && Math.abs(u) <= 1;
  const roof = HALL.roof, holey = roll(seed, SALT.roof, u, 3, v) < 0.3 && (Math.abs(u) > 3 || v > hv1 - 5);
  if (wall) {
    out.push([1, roof, "cn_keep_brick"]);
    if (door) out.push([1, 4, "air"]);
    const slit = (u <= hu0 + 1 || u >= hu1 - 1) && (v === -6 || v === -12);
    if (slit) out.push([3, 5, "cinder_glass"]);
    if (!door && !slit && (u + v) % 3 === 0) out.push([3, 3, "cn_ember_lamp"]);
  } else {
    if (!holey) out.push([roof, roof, "cn_keep_brick"]);
    const upper = v <= HALL.upperV && Math.abs(u) <= 6;
    if (upper) out.push([HALL.upper, HALL.upper, "cn_keep_floor"]);
    if (u >= -6 && u <= -5 && v > HALL.upperV && v <= HALL.upperV + STAIR_STEPS) out.push([1, HALL.upperV + STAIR_STEPS + 1 - v, "cn_keep_brick"]); // the stair: a block higher with every block along, to the upper floor's level
    if (v === hv0 + 2 && (u === -4 || u === 4)) out.push([1, 1, "cn_reliquary"]);
    if (v === hv0 + 2 && u === 0) out.push([HALL.upper + 1, HALL.upper + 1, "cn_reliquary"]);
  }
  return out;
}

/**
 * Pure function. The creatures the keep keeps, as spawn points relative to its middle: [kind, u, v, dy] (dy over the courtyard floor).
 *
 * @example keepSpawns().filter(s => s[0] === "cn_wretch").length // 5
 */
export const keepSpawns = () => [
  ["cn_wretch", -6, 6, 1], ["cn_wretch", 5, 8, 1], ["cn_wretch", -12, -4, 1], ["cn_wretch", 0, -8, 1], ["cn_wretch", 3, -12, HALL.upper + 1],
  ["cn_wisp", -19, -19, 12], ["cn_wisp", 19, 19, 12], ["cn_wisp", 0, 0, 8],
];

/**
 * Command. Draws a keep into a column kit (ages/kit.js makeColumn) and reports its spawn points to it. Cells outside the column are ignored by `c.set`.
 *
 * @param {object} c - the column @param {object} keep - a keepOfCell row @param {(key: string) => number} B - block id by key
 */
export function drawKeep(c, keep, B) {
  const seed = (keep.x * 73856093) ^ (keep.z * 19349663), x0 = Math.max(c.x0, keep.x - HALF), x1 = Math.min(c.x1, keep.x + HALF), z0 = Math.max(c.z0, keep.z - HALF), z1 = Math.min(c.z1, keep.z + HALF);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    for (const [from, to, key] of keepColumn(seed, x - keep.x, z - keep.z)) c.box(x, keep.y + from, z, x, keep.y + to, z, key === "air" ? 0 : B(key));
  }
  for (const [kind, u, v, dy] of keepSpawns()) {
    const x = keep.x + u, z = keep.z + v;
    if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1) c.spawns.push({kind, x, y: keep.y + dy, z});
  }
}

/** Pure function. Whether a point lies in a keep's footprint (the biome of its columns is the Keep's). @example inKeep({x: 0, z: 0}, 22, -22) // true */
export const inKeep = (keep, x, z) => Math.max(Math.abs(x - keep.x), Math.abs(z - keep.z)) <= HALF;

