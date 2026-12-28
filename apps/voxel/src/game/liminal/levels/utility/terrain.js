/**
 * Shape of the Utility Halls as pure functions: the storeys (heights, moods), the lattice of the parking decks (pillars, stalls, aisles), the
 * drive ramps between storeys, the fire stair cores and the rectangles of the designed places. Nothing here touches blocks (decks.js and the zone
 * files turn the answers into columns).
 *
 * Heights: y = 0 is bedrock. A storey k has a floor block layer FLOORS[k] (people stand on y + 1) and a second slab layer under it; the free
 * rows of the storey are FLOORS[k] + 1 .. FLOORS[k + 1] - 2, so its clearance is its pitch minus 2. FLOORS[STOREYS.length] is the roof slab.
 *
 * Plan: the lattice cell is 11 x 16 blocks (x, z): `u` = x mod 11, `v` = z mod 16. In a cell the aisle is v 0..5, the first row of stalls
 * v 6..10 and the second v 11..15 (back to back, the pillars stand on the join at v 10..11). Stalls are 3 wide (u 2..4, 5..7, 8..10) and the
 * pillars take u 0..1. A supercell is 12 x 6 cells (132 x 96 blocks): the ramps and the stair core repeat in every supercell.
 */
import {hash3, rand01} from "../../../noise.js";

/** Height of every column of the level. Technical: the column array is allocated whole (16 x 16 x COLUMN_H cells of 2 bytes). The roof is near y 256. */
export const COLUMN_H = 384;
/** Lattice cell and supercell sizes (blocks, x and z). */
export const CELL = {x: 11, z: 16}, SUPER = {x: 132, z: 96};
/** Rows of the cell: aisle v 0..5, stalls v 6..10 and 11..15; the lane of a drive ramp inside the aisle; the two pillar columns and rows. */
export const AISLE_ROWS = 6, RAMP_LANE = [1, 4], PILLAR_U = [0, 1], PILLAR_V = [10, 11];
/** u of the first block of each stall (the painted line stands on it). */
export const STALL_U = [2, 5, 8];

/**
 * The storeys from the bottom: pitch (floor to floor, blocks) and mood. Moods: plain (cold white tubes, some dead), sodium (orange lamps),
 * dim (most tubes dead), dark (no light but the exit signs), flooded (ankle-deep water, tubes). A pitch of 6 or 7 is a low ceiling, 12 a
 * double-height deck. Stair cores need an even pitch of at most 12 or an odd one (the landing is between the flights).
 */
export const STOREYS = [
  {p: 8, mood: "plain"}, {p: 8, mood: "sodium"}, {p: 7, mood: "flooded"}, {p: 12, mood: "plain"}, {p: 8, mood: "dark"}, {p: 6, mood: "plain"}, {p: 8, mood: "sodium"},
  {p: 8, mood: "flooded"}, {p: 12, mood: "plain"}, {p: 8, mood: "plain"}, {p: 7, mood: "dim"}, {p: 8, mood: "plain"}, {p: 8, mood: "sodium"}, {p: 12, mood: "dark"},
  {p: 6, mood: "plain"}, {p: 8, mood: "flooded"}, {p: 8, mood: "plain"}, {p: 8, mood: "sodium"}, {p: 12, mood: "plain"}, {p: 7, mood: "dim"}, {p: 8, mood: "dark"},
  {p: 8, mood: "plain"}, {p: 12, mood: "sodium"}, {p: 8, mood: "plain"}, {p: 7, mood: "plain"}, {p: 12, mood: "plain"}, {p: 8, mood: "sodium"}, {p: 8, mood: "plain"},
];
export const STOREY_COUNT = STOREYS.length;
/** y of the first floor layer: the foundation below it is solid (the sump of the pipe well cuts into it). */
export const FIRST_FLOOR = 16;
/** y of the floor layer of every storey, and the roof slab layer last. */
export const FLOORS = STOREYS.reduce((acc, s) => (acc.push(acc[acc.length - 1] + s.p), acc), [FIRST_FLOOR]);
export const ROOF = FLOORS[STOREY_COUNT];
/** The storey the arrival corridor is on (a plain, normal deck about half way up). */
export const ARRIVAL_STOREY = 11;
/** The storeys whose floors are all iron grating inside the grate region. */
export const GRATE_STOREYS = [8, 19];

/** Pure function. Positive remainder. @example mod(-1, 11) // 10 @example mod(23, 11) // 1 */
export const mod = (a, n) => ((a % n) + n) % n;

/** Pure function. Free rows of a storey. @example clearance(0) // 6 */
export const clearance = k => STOREYS[k].p - 2;

/**
 * Pure function. The storey whose free space holds a height, or -1 in a slab, the foundation or above the roof.
 *
 * @example storeyAt(FLOORS[3] + 2) // 3
 * @example storeyAt(FLOORS[3]) // -1
 */
export function storeyAt(y) {
  for (let k = 0; k < STOREY_COUNT; k++) if (y > FLOORS[k] && y <= FLOORS[k + 1] - 2) return k;
  return -1;
}

/** Pure function. Whether the floor of storey k is iron grating inside the grate region. @example isGrateStorey(10) // true @example isGrateStorey(3) // false */
export const isGrateStorey = k => k >= GRATE_STOREYS[0] && k <= GRATE_STOREYS[1];

/** Pure function. Whether the floor at a world cell of storey k is iron grating. @example inGrate(0, 100, 10) // true @example inGrate(500, 100, 10) // false */
export const inGrate = (x, z, k) => isGrateStorey(k) && x >= GRATE.x0 && x <= GRATE.x1 && z >= GRATE.z0 && z <= GRATE.z1;

/* ---------- designed places (world rectangles, inclusive) ---------- */

/** The pipe well: outer wall ring x0..x1, z0..z1 (22 x 22 inside). */
export const WELL = {x0: -12, z0: -12, x1: 11, z1: 11};
/**
 * The bottom of the well: the basin's floor layer, the top layer of its water, and the layer of the grating landing round it (the deepest
 * landing, people stand on y + 1). Under the landing ring the foundation stays solid; the inner pool (WELL_POOL blocks in from the wall) is water.
 */
export const SUMP = {floor: 2, water: 5, landing: 6};
/** Width of the grating landing round the inside of the well's wall (blocks), at every storey and at the sump. */
export const WELL_RING = 3;
/** Free room behind the well's south wall, at the sump: the freight lift's bay (inclusive x and z, and its free rows above the landing). */
export const LIFT_BAY = {x0: -2, x1: 2, z0: 12, z1: 16, rows: 4};
/** Everything the well draws: its wall ring and the lift bay behind the south wall. */
export const WELL_AREA = {x0: WELL.x0, z0: WELL.z0, x1: WELL.x1, z1: LIFT_BAY.z1 + 1};
/** The arrival corridor's shell (the corridor runs from the heavy door at x0 east to the open end at x1). */
export const ARRIVAL = {x0: -53, z0: -2, x1: -40, z1: 2};
/** The grate floors: a region of the decks where every floor of GRATE_STOREYS is iron grating. */
export const GRATE = {x0: -70, z0: 40, x1: 70, z1: 170};
/** The tunnel field north of the well: solid mass with the pipe tunnels carved through it. Its north and south faces lie on the edges of aisles (z -192..-187 and -96..-91), so the tunnels open on a deck. */
export const TUNNELS = {x0: -110, z0: -186, x1: 30, z1: -97};
/** The electrical station east of the well: a brick chamber with its floor on storey STATION_FLOOR_STOREY. */
export const STATION = {x0: 80, z0: -36, x1: 160, z1: 36};
export const STATION_FLOOR_STOREY = 3;
/** Rectangles that no ramp, stair core or parked car may overlap (each grown by CLEAR blocks). */
const CLEAR = 3;
const KEEP_CLEAR = [WELL_AREA, ARRIVAL, TUNNELS, STATION];

/** Pure function. Whether two inclusive rectangles {x0, z0, x1, z1} overlap. @example overlaps({x0: 0, z0: 0, x1: 5, z1: 5}, {x0: 5, z0: 5, x1: 9, z1: 9}) // true */
export const overlaps = (a, b) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.z0 <= b.z1 && a.z1 >= b.z0;

/** Pure function. Whether a rectangle touches a designed place (grown by CLEAR). @example touchesZone({x0: -10, z0: -10, x1: 0, z1: 0}) // true (inside the well) */
export const touchesZone = r => KEEP_CLEAR.some(z => overlaps(r, {x0: z.x0 - CLEAR, z0: z.z0 - CLEAR, x1: z.x1 + CLEAR, z1: z.z1 + CLEAR}));

/* ---------- drive ramps ---------- */

/** Aisle rows of a supercell that carry ramps (row 1 is in front of the stair core's doors). */
const RAMP_ROWS = [0, 2, 3, 4, 5];
/** Blocks left free at the start of a row and between ramps (a ramp's rails and the landing before the next). */
const RAMP_GAP = 2;

/**
 * Pure function. Where the ramp from each storey to the one above stands in a supercell: {k, row, x0, len, p}. Ramps are packed along the
 * aisle rows one after another, so the top of one ramp meets the foot of the next on the storey above (a long climb along a row). Each takes
 * two blocks of run for every block of rise (half-block steps: slab, block, slab, block).
 *
 * @returns {{k: number, row: number, x0: number, len: number, p: number}[]}
 * @throws {Error} when the ramps do not fit in the rows
 * @example packRamps(STOREYS.slice(0, 3))[0] // {k: 0, row: 0, x0: 2, len: 16, p: 8}
 */
export function packRamps(storeys) {
  const out = [];
  let r = 0, x = RAMP_GAP;
  for (let k = 0; k < storeys.length - 1; k++) {
    const len = 2 * storeys[k].p;
    if (x + len > SUPER.x - RAMP_GAP) { r++; x = RAMP_GAP; }
    if (r >= RAMP_ROWS.length) throw new Error(`utility: the ramps do not fit in ${RAMP_ROWS.length} aisle rows (storey ${k})`);
    out.push({k, row: RAMP_ROWS[r], x0: x, len, p: storeys[k].p});
    x += len + RAMP_GAP;
  }
  return out;
}
export const RAMP_SLOTS = packRamps(STOREYS);

/**
 * Pure function. The ramps (world rectangles) that touch a world rectangle, as {k, x0, z0, x1, z1 (lane, inclusive), len, p}. Ramps that would
 * overlap a designed place do not exist.
 *
 * @example rampsNear({x0: 0, z0: 0, x1: 15, z1: 15}).every(r => r.x1 >= 0 && r.x0 <= 15) // true
 */
export function rampsNear(rect) {
  const out = [];
  for (let sz = Math.floor(rect.z0 / SUPER.z); sz <= Math.floor(rect.z1 / SUPER.z); sz++) for (let sx = Math.floor(rect.x0 / SUPER.x); sx <= Math.floor(rect.x1 / SUPER.x); sx++) {
    for (const s of RAMP_SLOTS) {
      const zr = sz * SUPER.z + CELL.z * s.row, x0 = sx * SUPER.x + s.x0;
      const r = {k: s.k, p: s.p, len: s.len, x0, x1: x0 + s.len - 1, z0: zr + RAMP_LANE[0], z1: zr + RAMP_LANE[1]};
      const footprint = {...r, z0: zr, z1: zr + AISLE_ROWS - 1};
      if (overlaps(r, rect) && !touchesZone(footprint)) out.push(r);
    }
  }
  return out;
}

/**
 * Pure function. The top of a ramp at its i-th block along the run, as half-blocks above the floor surface of its lower storey (i = 0: 1, the
 * first half step; the last block: 2 * rise).
 *
 * @example rampHalfSteps(0) // 1
 * @example rampHalfSteps(15) // 16
 */
export const rampHalfSteps = i => i + 1;

/* ---------- stair cores ---------- */

/** Cell (i, j) of the supercell where the stair core stands: its bay block (x: cell i, z: the two rows of stalls of aisle row j). */
export const CORE_CELL = {i: 7, j: 1};
/** The core: 11 wide (u 0..10), 10 deep (v 0..9, from the first stall row), walls on the edge; flight A at columns CORE_A, flight B at CORE_B, doors at CORE_DOOR. */
export const CORE = {w: 11, d: 10, A: [1, 3], B: [7, 9], doorA: 2, doorB: 8};

/**
 * Pure function. The stair cores (world rectangles) that touch a world rectangle, as {x0, z0, x1, z1}.
 *
 * @example coresNear({x0: 77, z0: 22, x1: 87, z1: 31}).length // 1 (the core of the first supercell)
 */
export function coresNear(rect) {
  const out = [];
  for (let sz = Math.floor(rect.z0 / SUPER.z); sz <= Math.floor(rect.z1 / SUPER.z); sz++) for (let sx = Math.floor(rect.x0 / SUPER.x); sx <= Math.floor(rect.x1 / SUPER.x); sx++) {
    const x0 = sx * SUPER.x + CORE_CELL.i * CELL.x, z0 = sz * SUPER.z + CORE_CELL.j * CELL.z + AISLE_ROWS;
    const r = {x0, z0, x1: x0 + CORE.w - 1, z1: z0 + CORE.d - 1};
    if (overlaps(r, rect) && !touchesZone(r)) out.push(r);
  }
  return out;
}

/**
 * Pure function. The flights of a storey's stair: the first flight climbs `a` steps from the floor to a landing, the second `b` steps from the
 * landing to the next floor; their sum is the pitch.
 *
 * @example flights(8) // {a: 4, b: 4}
 * @example flights(7) // {a: 4, b: 3}
 */
export const flights = p => ({a: Math.ceil(p / 2), b: p - Math.ceil(p / 2)});

/* ---------- small deterministic rolls ---------- */

/** Pure function. A number in [0, 1) from a seed and three integers. @example roll(1, 2, 3, 4) === roll(1, 2, 3, 4) // true */
export const roll = (seed, a, b, c) => rand01(hash3(seed, a, b, c));
