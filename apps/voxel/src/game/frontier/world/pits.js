/**
 * The quarries and mines (the "pit" workplaces of paint.js): a gallery dug under the pit lot, block by block, as the sim's cumulative stone and ore grow. A shaft in the lot's floor leads down to a
 * two-block-high gallery under the town; the gallery grows square ring by square ring round the shaft, leaving a pillar of rock at every fourth cell (room-and-pillar mining), without end (only the
 * world itself stops it). Pure functions of the lot and the amounts; the acting (pickaxe blows, the rubble carried up and out) is in pitview.js. Every number here is invented and not approved by owner.
 *
 * Glossary: gallery = the dug-out space under a pit lot; origin = the shaft's cell (the middle of the lot); column = one cell of the gallery seen from above, with a lower and an upper block; ring = the columns
 * at one Chebyshev distance r from the origin (the gallery's growth order: ring 0, then ring 1, ...); block index i = the i-th block dug (a column's lower block first, then its upper); pillar = a column left
 * standing (multiples of 4 on both axes, but not the origin); face = the block being dug now; rubble = a dug block lying on the floor of its column until a miner carries it out; stand = where a miner stands to dig.
 */
import {GROUND_Y, doorOf, yardCell} from "./paint.js";
import {PICK_REACH} from "./workacts.js";
import {HANDS_AHEAD} from "./rigclimb.js";

/** Units of the sim's stone (or ore) one block dug stands for: one unit, so a day's output (about two units in the sim's smallest quarry town) shows. */
export const UNITS_PER_BLOCK = 1;
/** Pickaxe blows to break one block (the crack goes through the game's crack stages over them). */
export const STROKES_PER_BLOCK = 3;
/** The sim good each pit job digs. */
export const PIT_GOOD = {quarrier: "stone", miner: "ore"};
/** The block a broken block leaves lying: stone breaks to cobble, the miner's dig to rubble (the yard and station of a mine are rock, never ore: ore is only in the ground's veins, minevein.js). */
export const RUBBLE_KEY = {quarrier: "cobble", miner: "rubble"};
/** Solid blocks left between the lot's floor and the gallery's roof (the floor block itself and two more): the town above stands on rock. */
export const ROOF_BLOCKS = 3;
/** World height of a column's lower and upper block. */
export const LOWER_Y = GROUND_Y - ROOF_BLOCKS - 1, UPPER_Y = LOWER_Y + 1;
/** How far below a standing figure's usual feet (the ground's top plus one) a figure in the gallery stands (avatars add it as `lift`): the floor block's top is at LOWER_Y. */
export const GALLERY_LIFT = LOWER_Y - (GROUND_Y + 1);
/** Distance between pillars along both axes (a pillar at every multiple of this, except the origin): the rock keeps the roof up; a miner's timbered props would stand in their place. */
export const PILLAR_EVERY = 4;

/**
 * Pure function. The strokes (pickaxe blows) the sim's amount of a good calls for in all.
 * @param {number} units @returns {number}
 * @example pitStrokes(2.5) // 7
 * @example pitStrokes(0) // 0
 */
export const pitStrokes = units => Math.floor(units / UNITS_PER_BLOCK * STROKES_PER_BLOCK);

/**
 * Pure function. Whether a column is a pillar (left standing).
 * @param {number} dx @param {number} dz - the column, from the origin @returns {boolean}
 * @example isPillar(4, -8) // true
 * @example isPillar(0, 0) // false (the shaft)
 * @example isPillar(4, 1) // false
 */
export const isPillar = (dx, dz) => (dx !== 0 || dz !== 0) && dx % PILLAR_EVERY === 0 && dz % PILLAR_EVERY === 0;

/**
 * Pure function. How many columns lie in rings 0..R (the square of half-width R) that are not pillars.
 * @param {number} R @returns {number}
 * @example columnsUpTo(0) // 1
 * @example columnsUpTo(3) // 49
 * @example columnsUpTo(4) // 73 (81 cells, 8 of them pillars)
 */
export const columnsUpTo = R => R < 0 ? 0 : (2 * R + 1) ** 2 - ((2 * Math.floor(R / PILLAR_EVERY) + 1) ** 2 - 1);

/** Rings dug out from the start: the shaft's foot is a 3x3 chamber (the first miners' room), so the first block dug already has two open columns behind the miner's stand. */
export const PRE_OPEN_RINGS = 1;
/** Index of the first column dug by blows (the columns before it are the chamber). */
export const FIRST_COLUMN = columnsUpTo(PRE_OPEN_RINGS);

const ringCache = new Map();
/**
 * Pure function (cached). The columns of ring r that are not pillars, in dig order: along the north side west to east, down the east side, back along the south side, up the west side.
 * @param {number} r @returns {number[][]} [[dx, dz], ...]
 * @example ringColumns(0) // [[0, 0]]
 * @example ringColumns(1)[0] // [0, -1] (ring 1 starts above the origin so that every column has an already dug neighbour)
 * @example ringColumns(4).length // 24 (32 cells on the ring, 8 of them pillars)
 * @example ringColumns(2)[0] // [1, -2]
 */
export function ringColumns(r) {
  if (ringCache.has(r)) return ringCache.get(r);
  const all = [];
  if (r === 0) all.push([0, 0]);
  else {
    for (let x = -r; x <= r; x++) all.push([x, -r]);
    for (let z = -r + 1; z <= r; z++) all.push([r, z]);
    for (let x = r - 1; x >= -r; x--) all.push([x, r]);
    for (let z = r - 1; z >= -r + 1; z--) all.push([-r, z]);
  }
  const start = r === 0 ? 0 : all.findIndex(([dx, dz]) => dz === -r && dx === (r === 1 ? 0 : 1)); // a start cell whose inner neighbour (ring r-1) is dug and never a pillar
  const cols = [...all.slice(start), ...all.slice(0, start)].filter(([dx, dz]) => !isPillar(dx, dz)), ordered = r <= PRE_OPEN_RINGS ? cols : standableOrder(r, cols);
  ringCache.set(r, ordered);
  return ordered;
}

/**
 * Pure function. Puts the columns of a ring in an order where each one, when its turn comes, has a dug neighbour with a second dug column behind it in line (so the miner can stand a pick's reach from it):
 * the first column of the list that has, again and again; a column that has none yet waits (the last ones, if none ever has, keep list order).
 * @param {number} r @param {number[][]} cols - the ring's columns in walking order @returns {number[][]}
 * @example standableOrder(2, ringColumns(2)).length // 16
 */
function standableOrder(r, cols) {
  const placed = new Set(), left = [...cols], out = [];
  const open = (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < r && !isPillar(x, z)) || placed.has(`${x},${z}`);
  const options = ([dx, dz]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([sx, sz]) => open(dx - sx, dz - sz));
  while (left.length) {
    let i = left.findIndex(c => options(c).some(([sx, sz]) => open(c[0] - 2 * sx, c[1] - 2 * sz)));
    if (i < 0) i = left.findIndex(c => options(c).length);
    if (i < 0) throw new Error(`pits: ring ${r} column ${left[0]} has no dug neighbour`);
    const [c] = left.splice(i, 1); placed.add(`${c[0]},${c[1]}`); out.push(c);
  }
  return out;
}

/**
 * Pure function. The ring a column index belongs to and its place in that ring.
 * @param {number} c - column index (0 = the origin) @returns {{r: number, k: number, dx: number, dz: number}}
 * @example columnAt(0) // {r: 0, k: 0, dx: 0, dz: 0}
 * @example columnAt(1).r // 1
 */
export function columnAt(c) {
  let r = 0;
  while (columnsUpTo(r) <= c) r++;
  const k = c - columnsUpTo(r - 1), [dx, dz] = ringColumns(r)[k];
  return {r, k, dx, dz};
}

/**
 * Pure function. The index of a column in dig order, or -1 for a pillar.
 * @param {number} dx @param {number} dz @returns {number}
 * @example columnIndex(0, 0) // 0
 * @example columnIndex(4, 4) // -1
 */
export function columnIndex(dx, dz) {
  if (isPillar(dx, dz)) return -1;
  const r = Math.max(Math.abs(dx), Math.abs(dz)), k = ringColumns(r).findIndex(c => c[0] === dx && c[1] === dz);
  return columnsUpTo(r - 1) + k;
}

/**
 * Pure function. Whether a column is dug out (both its blocks gone) once `blocks` blocks are broken. The origin column is open from the start (the shaft's foot); the others follow in dig order, two blocks each.
 * @param {number} dx @param {number} dz @param {number} blocks @returns {boolean}
 * @example columnDug(0, 0, 0) // true
 * @example columnDug(1, -2, 1) // false (only the lower block)
 * @example columnDug(1, -2, 2) // true
 * @example columnDug(4, 4, 999) // false (a pillar)
 */
export const columnDug = (dx, dz, blocks) => { const c = columnIndex(dx, dz); return c >= 0 && (c < FIRST_COLUMN || 2 * (c - FIRST_COLUMN) + 2 <= blocks); };

/**
 * Pure function. Where the next block is dug and where a miner stands to dig it: the block's column, which of its two blocks (1 lower, 2 upper), and a neighbouring column already dug out, so that the
 * miner stands in open gallery with the pick reaching the block (the neighbour with a second open column behind it when there is one).
 *
 * @param {number} blocks - broken so far @returns {{col: number[], layer: number, stand: number[], dir: number[], deep: boolean}} col/stand: [dx, dz] columns; dir = the unit step from the stand to the block's column; deep = a second open column lies behind the stand
 * @example digFace(0) // {col: [1, -2], layer: 1, stand: [1, -1], dir: [0, -1], deep: true}
 * @example digFace(1).layer // 2
 * @example digFace(2).col // [2, -1]
 */
export function digFace(blocks) {
  const c = FIRST_COLUMN + Math.floor(blocks / 2), {dx, dz} = columnAt(c), layer = blocks % 2 + 1;
  const open = (x, z) => { const i = columnIndex(x, z); return i >= 0 && i < c; };
  const options = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([sx, sz]) => ({stand: [dx - sx, dz - sz], dir: [sx, sz]})).filter(o => open(...o.stand));
  if (!options.length) throw new Error(`pits: column ${c} (${dx}, ${dz}) has no dug neighbour`);
  const deepOf = o => open(o.stand[0] - o.dir[0], o.stand[1] - o.dir[1]), best = options.find(deepOf) ?? options[0];
  return {col: [dx, dz], layer, stand: best.stand, dir: best.dir, deep: deepOf(best)};
}

/** How far into the stand cell from its centre a miner may stand (the cell is half a block each way; a little short of its edge so the body stays in the cell). */
const STAND_EDGE = 0.45;

/**
 * Pure function. The point a miner stands at to dig a face, from the origin's cell centre: back from the block's near face by the pick's reach (workacts.js PICK_REACH), so the pick's point meets it; with no
 * second open column behind, no further back than the stand cell's edge (the pick then bites a little into the block, never the miner into the rock).
 * @param {{col: number[], dir: number[], deep: boolean, layer: number}} face - a digFace @returns {number[]} [dx, dz] in blocks from the origin's cell centre
 * @example pickStand({col: [3, 0], dir: [1, 0], deep: true, layer: 1}) // [1.252, 0] (the near face is 0.5 from the block centre; the low blow reaches 1.248)
 * @example pickStand({col: [1, 0], dir: [1, 0], deep: false, layer: 1}) // [-0.45, 0] (no open column behind: at the stand cell's edge)
 */
export function pickStand(face) {
  const centre = [face.col[0] - face.dir[0], face.col[1] - face.dir[1]], along = face.deep ? PICK_REACH[face.layer] - 0.5 : STAND_EDGE;
  return [centre[0] - face.dir[0] * along, centre[1] - face.dir[1] * along];
}

/**
 * Pure function. The columns with rubble lying on their floor: the columns of the blocks broken after the first `hauled` and up to `blocks`.
 * @param {number} blocks - broken in all @param {number} hauled - carried out in all @returns {number[]} distinct column indexes, ascending
 * @example rubbleColumns(5, 4) // [11] (the 5th block broken is the lower block of the third column dug, index 9 + 2)
 * @example rubbleColumns(6, 4) // [11]
 */
export function rubbleColumns(blocks, hauled) {
  const cols = new Set();
  for (let i = hauled + 1; i <= blocks; i++) cols.add(FIRST_COLUMN + Math.floor((i - 1) / 2));
  return [...cols].sort((a, b) => a - b);
}

/**
 * Pure function. How many broken blocks are carried out once `done` blows are struck: all but the one just broken (its rubble lies until the next block's first blow).
 * @param {number} done - blows struck @returns {number}
 * @example hauledTarget(6) // 1 (two blocks broken, the second one's rubble still lies)
 * @example hauledTarget(7) // 2 (a blow into the third block: the second's rubble is carried out)
 */
export const hauledTarget = done => Math.floor(done / STROKES_PER_BLOCK) - (done % STROKES_PER_BLOCK === 0 && done > 0 ? 1 : 0);

/**
 * Pure function. The origin cell of a pit: the middle cell of its lot.
 * @param {{x0: number, z0: number, x1: number, z1: number}} lot @returns {number[]} [x, z]
 * @example pitOrigin({x0: 905, z0: 360, x1: 911, z1: 366}) // [908, 363]
 */
export const pitOrigin = lot => [(lot.x0 + lot.x1) >> 1, (lot.z0 + lot.z1) >> 1];

/** Block a miner hangs in the roof to see by (an ember lamp: warm light, as a lantern would give). */
export const LAMP_KEY = "emberlamp";

/**
 * Pure function. Whether a column is the middle of a room between pillars (a lamp hangs in its roof once it is dug out): two cells past a pillar line on both axes.
 * @param {number} dx @param {number} dz @returns {boolean}
 * @example isLampColumn(2, 2) // true
 * @example isLampColumn(-2, 6) // true
 * @example isLampColumn(1, 2) // false
 */
export const isLampColumn = (dx, dz) => ((dx % PILLAR_EVERY) + PILLAR_EVERY) % PILLAR_EVERY === PILLAR_EVERY / 2 && ((dz % PILLAR_EVERY) + PILLAR_EVERY) % PILLAR_EVERY === PILLAR_EVERY / 2;

/**
 * Pure function. The ring items of the gallery: for ring 0 up to the ring of the block being dug, the world cells (x, y, z) dug out so far and the rubble cells. Ring 0 always holds the shaft (the lot's
 * floor and the roof) and the origin column's two blocks.
 *
 * @param {number[]} origin - [x, z] @param {number} blocks - broken in all @param {number[]} rubbleCols - column indexes with rubble (from rubbleColumns)
 * @returns {Array<{r: number, dug: number[][], rubble: number[][], lamps: number[][], ladder: number[][]}>} dug/rubble/lamps/ladder: [x, y, z] cells (a lamp is a roof block over the middle of a dug room; the ladder is in ring 0 only)
 * @example galleryRings([10, 10], 0, [])[0].dug.length // 5 (the shaft through the floor and roof, y 40 to 38, and the origin column's two blocks)
 * @example galleryRings([10, 10], 1, []).length // 3 (rings 0 and 1 are the chamber; the first block broken is in ring 2)
 * @example galleryRings([10, 10], 1, [9])[2].rubble // [[11, 36, 8]]
 */
export function galleryRings(origin, blocks, rubbleCols) {
  const sig = `${blocks}|${rubbleCols.join(",")}`, answer = answerKept.get(`${origin[0]},${origin[1]}`);
  if (answer?.sig === sig) return answer.rings; // nothing changed since the last paint: the same rings (the join of the rubble columns is far cheaper than finding each one's ring)
  const rings = ringsOf(origin, blocks, rubbleCols);
  answerKept.set(`${origin[0]},${origin[1]}`, {sig, rings});
  return rings;
}

/** The last answer of galleryRings for each origin. */
const answerKept = new Map();

/**
 * Query (keeps the rings it built, see ringKept). galleryRings without the whole-answer keep: the ring of each rubble column is found, each ring is the kept one or built again.
 * @param {number[]} origin @param {number} blocks @param {number[]} rubbleCols @returns {object[]} the rings, as galleryRings
 */
function ringsOf(origin, blocks, rubbleCols) {
  const lastColumn = blocks > 0 ? FIRST_COLUMN + Math.floor((blocks - 1) / 2) : FIRST_COLUMN - 1, lastRing = columnAt(lastColumn).r, rubbleOf = new Map();
  for (const c of rubbleCols) { const r = columnAt(c).r; rubbleOf.set(r, [...(rubbleOf.get(r) ?? []), c]); } // the rubble columns by ring
  return Array.from({length: lastRing + 1}, (_, r) => ringKept(origin, r, blocks, rubbleOf.get(r) ?? []));
}

/** The last ring built for each (origin, ring r): a ring whose dug blocks and rubble did not change is the same object, so the view finds it painted already (pitview.js items). */
const lastRingOf = new Map();

/**
 * Query (keeps the last ring built for each origin and ring, in `lastRingOf`). One ring of galleryRings: the one kept when what decides it is the same (the blocks of the ring dug so far and its rubble columns), else built again.
 * @param {number[]} origin - [x, z] @param {number} r - ring @param {number} blocks - broken in all @param {number[]} rubbleCols - this ring's columns with rubble
 * @returns {{r: number, dug: number[][], rubble: number[][], lamps: number[][], ladder: number[][]}}
 * @example ringKept([10, 10], 3, 500, []) === ringKept([10, 10], 3, 501, []) // true when ring 3 was whole before block 500 (same object)
 */
export function ringKept(origin, r, blocks, rubbleCols) {
  const first = columnsUpTo(r - 1), end = first + ringColumns(r).length, lo = 2 * (first - FIRST_COLUMN), hi = 2 * (end - FIRST_COLUMN); // blocks before lo: none of the ring is dug; from hi on: all of it is
  const sig = `${Math.min(Math.max(blocks, lo), hi)}|${rubbleCols.join(",")}`, key = `${origin[0]},${origin[1]},${r}`, kept = lastRingOf.get(key);
  if (kept?.sig === sig) return kept.ring;
  const ring = buildRing(origin, r, blocks, new Set(rubbleCols));
  lastRingOf.set(key, {sig, ring});
  return ring;
}

/**
 * Pure function. One ring of the gallery built from nothing (see galleryRings, which keeps the rings it built).
 * @param {number[]} origin - [x, z] @param {number} r - ring @param {number} blocks - broken in all @param {Set<number>} rubble - column indexes with rubble
 * @returns {{r: number, dug: number[][], rubble: number[][], lamps: number[][], ladder: number[][]}}
 * @example buildRing([10, 10], 0, 0, new Set()).dug.length // 5
 */
export function buildRing(origin, r, blocks, rubble) {
  const dug = [], rub = [], lamps = [];
  if (r === 0) for (let y = GROUND_Y; y > LOWER_Y + 1; y--) dug.push([origin[0], y, origin[1]]); // the shaft through the floor and the roof
  ringColumns(r).forEach(([dx, dz], k) => {
    const c = columnsUpTo(r - 1) + k;
    for (const [layer, y] of [[0, LOWER_Y], [1, UPPER_Y]]) if (c < FIRST_COLUMN || 2 * (c - FIRST_COLUMN) + layer < blocks) dug.push([origin[0] + dx, y, origin[1] + dz]);
    if (rubble.has(c)) rub.push([origin[0] + dx, LOWER_Y, origin[1] + dz]);
    if (isLampColumn(dx, dz) && (c < FIRST_COLUMN || 2 * (c - FIRST_COLUMN) + 1 < blocks)) lamps.push([origin[0] + dx, UPPER_Y + 1, origin[1] + dz]);
  });
  return {r, dug, rubble: rub, lamps, ladder: r === 0 ? ladderCells(origin) : []};
}

/** The ladder block of the shaft: it stands against the shaft cell's east wall (blocks.js ladder_w: the plate on the east side, pointing west), so the climber is in the cell, facing east. */
export const LADDER_KEY = "ladder_w";
/** Blocks thick the ladder plate is (blocks.js ladder box: 3 of 16). */
const LADDER_THICK = 3 / 16;

/**
 * Pure function. The ladder blocks of a pit's shaft: the cell from the gallery floor to one block above the lot's floor (the top rungs stand above it, to hold when stepping off).
 * @param {number[]} origin - [x, z] @returns {number[][]} [x, y, z] cells, lowest first
 * @example ladderCells([10, 10]).length // 6 (y 36 to 41: the shaft's five blocks and one above the floor)
 */
export const ladderCells = origin => Array.from({length: GROUND_Y + 1 - LOWER_Y + 1}, (_, i) => [origin[0], LOWER_Y + i, origin[1]]);

/**
 * Pure function. Where a climber stands on the ladder and what they face: facing east (+x), their hands one HANDS_AHEAD from the rungs' plane (the middle of the ladder plate).
 * @param {number[]} origin - [x, z] of the shaft @returns {{stand: number[], face: number[]}} [x, z]
 * @example ladderStand([10, 10]).stand // [10.6865, 10.5]
 */
export function ladderStand(origin) {
  const plate = origin[0] + 1 - LADDER_THICK / 2;
  return {stand: [plate - HANDS_AHEAD, origin[1] + 0.5], face: [plate, origin[1] + 0.5]};
}

/**
 * Pure function. The world block cell being broken now: its column's lower or upper block.
 * @param {number[]} origin - [x, z] @param {number} blocks - broken so far @returns {number[]} [x, y, z]
 * @example faceCell([10, 10], 0) // [11, 36, 8]
 * @example faceCell([10, 10], 1) // [11, 37, 8]
 */
export function faceCell(origin, blocks) {
  const f = digFace(blocks);
  return [origin[0] + f.col[0], f.layer === 1 ? LOWER_Y : UPPER_Y, origin[1] + f.col[1]];
}

/**
 * Pure function. The way between two points of a pit lot and the street, through its door: inside the lot a straight line (the room is empty but for the face), out through the door and in again
 * otherwise. Waypoints after the start.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {number[]} from - [x, z] @param {number[]} to - [x, z]
 * @returns {number[][]}
 * @example pitRoute({x0: 0, z0: 0, x1: 6, z1: 6, face: "n"}, [3.5, 4], [1.5, 4]) // [[1.5, 4]]
 * @example pitRoute({x0: 0, z0: 0, x1: 6, z1: 6, face: "n"}, [3.5, 4], [3.5, -2]) // [[3.5, 1.5], [3.5, 0.5], [3.5, -0.5], [3.5, -2]]
 */
export function pitRoute(lot, from, to) {
  const inside = p => p[0] >= lot.x0 + 1 && p[0] <= lot.x1 && p[1] >= lot.z0 + 1 && p[1] <= lot.z1, {door, out} = doorOf(lot), mid = c => [c[0] + 0.5, c[1] + 0.5];
  const inner = [2 * door[0] - out[0], 2 * door[1] - out[1]], inA = inside(from), inB = inside(to);
  if (inA && inB) return [to];
  if (!inA && inB) return [mid(out), mid(door), mid(inner), to];
  if (inA && !inB) return [mid(inner), mid(door), mid(out), to];
  return [to];
}

/**
 * Pure function. Where a miner puts a carried block down: the cell beside the door's outside cell, next to the yard plinth (paint.js yardCell, where the stock pile shows), and the point they face.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @returns {{stand: number[], face: number[]}}
 * @example pitStore({x0: 905, z0: 360, x1: 911, z1: 366, face: "n"}).face // [910.5, 359.5]
 */
export function pitStore(lot) {
  const {out} = doorOf(lot), yard = yardCell(lot), side = [Math.sign(yard[0] - out[0]), Math.sign(yard[1] - out[1])];
  return {stand: [out[0] + side[0] + 0.5, out[1] + side[1] + 0.5], face: [yard[0] + 0.5, yard[1] + 0.5]};
}
