/**
 * Kyoto: the numbers of the layout (era 22, world/era.js ERA_KYOTO). Pure geometry, no blocks. The district is drawn in a local frame (kit.js makeFrame):
 * u runs east, v runs south (so "north" is -v and the hill lies at the back), the street junction at the south foot of the hill is (0, 0).
 *
 *   v  +62 .. -22   the old town: lanes, machiya rows, a canal with arched bridges, tea houses, a market street, a shrine with a water basin, a garden with a pond,
 *                   a bamboo grove and a small castle on a stone base
 *   v  -27 .. -146  the hill of the thousand gates: GATE_ROWS terraces of 6 blocks, each a straight stretch of path through GATES_PER_ROW vermilion gates, the rows
 *                   joined at alternate ends so the path winds up the hill like a switchback (each row is one block higher than the one before)
 *   v -147 .. -181  the temple terrace on top: a hall with a wooden stage over the east flank, a five tier pagoda, a gate
 *
 * Every number here is read by plan.js, town.js, hill.js and tests/kyoto.mjs.
 */

/** Gates on the hill: 20 rows of 50 is exactly one thousand (the owner asked for 1000 gates, R265). */
export const GATE_ROWS = 20, GATES_PER_ROW = 50;
/** Blocks between the gates of a row along the path (a gate is one block thick, so there is one block of air between two), and between the middles of two rows (path 3 + two posts + a bank cell each side). */
export const GATE_PITCH = 2, ROW_PITCH = 6;
/** v of the middle of row 0, and u of the west-most gate of a row (rows are symmetric around u = 0). */
export const ROW0_V = -30, GATE_U0 = -(GATES_PER_ROW - 1);
/** The path of a row runs this far past its last gates on each end, to the turn lane that joins it to the next row (u of the lane's middle). */
export const TURN_U = 53;
/** Where the temple terrace starts (v of its south edge) and ends, and its height above the plateau (one more than the last row). */
export const TERRACE_V0 = ROW0_V - ROW_PITCH * GATE_ROWS + 3, TERRACE_V1 = TERRACE_V0 - 35, TERRACE_RISE = GATE_ROWS + 1;
/** The plan's local extent: u from -HALF_U to HALF_U, v from V_BACK (north, behind the hill) to V_FRONT (south edge of the town). */
export const HALF_U = 80, V_FRONT = 66, V_BACK = TERRACE_V1 - TERRACE_RISE - 2;
/** Highest block above the plateau (pagoda spire), so the builder column and the site pick leave room. */
export const TALLEST = TERRACE_RISE + 34;

/**
 * Pure function. The row of the hill a v belongs to: row k holds the six cells v = rowV(k) - 2 .. rowV(k) + 3; -1 for the town side, GATE_ROWS for the terrace.
 *
 * @param {number} v - local v
 * @returns {number} -1 (town), 0..GATE_ROWS - 1 (a row) or GATE_ROWS (the temple terrace and behind it)
 *
 * @example rowOf(-20) // -1
 * @example rowOf(-27) // 0
 * @example rowOf(-32) // 0
 * @example rowOf(-33) // 1
 * @example rowOf(-146) // 19
 * @example rowOf(-147) // 20
 */
export const rowOf = v => v > ROW0_V + 3 ? -1 : Math.min(GATE_ROWS, Math.floor((ROW0_V + 3 - v) / ROW_PITCH));

/**
 * Pure function. The v of the middle of a row. @example rowV(0) // -30
 * @example rowV(19) // -144
 */
export const rowV = k => ROW0_V - ROW_PITCH * k;

/**
 * Pure function. Height of the ground above the plateau at a local cell (0 in the town): the step of its row on the hill (one block per row, the path is the terrace), the
 * temple terrace on top, and an earth skirt that falls one block per block from the edge of the hill and the terrace down to the plateau.
 *
 * @param {number} u @param {number} v
 * @returns {number} blocks above the plateau level L (an integer >= 0)
 *
 * @example hillRise(0, 0) // 0 (the town)
 * @example hillRise(0, -30) // 1 (row 0)
 * @example hillRise(0, -144) // 20 (row 19)
 * @example hillRise(0, -160) // 21 (the temple terrace)
 * @example hillRise(60, -30) // 0 (the skirt of row 0 has met the plateau)
 * @example hillRise(60, -160) // 16 (the skirt of the terrace, 5 blocks out from its edge)
 */
export function hillRise(u, v) {
  const k = rowOf(v);
  if (k < 0) return 0;
  const top = k + 1, edge = TURN_U + 2;
  const out = Math.max(Math.abs(u) - edge, 0), back = k === GATE_ROWS ? Math.max(TERRACE_V1 - v, 0) : 0;
  return Math.max(top - Math.max(out, back), 0);
}

/**
 * Pure function. The gates of one row: `[u, v]` of each gate's middle post line (the gate spans v - 2 .. v + 2 with its beams one block further out).
 *
 * @param {number} k - row 0..GATE_ROWS - 1
 * @returns {number[][]}
 *
 * @example gatesOfRow(0).length // 50
 * @example gatesOfRow(0)[0] // [-49, -30]
 * @example gatesOfRow(1).at(-1) // [49, -36]
 */
export const gatesOfRow = k => Array.from({length: GATES_PER_ROW}, (_, j) => [GATE_U0 + GATE_PITCH * j, rowV(k)]);

/**
 * Pure function. Which end of a row its path continues at: rows 0, 2, 4... turn up at the east end (+1), rows 1, 3, 5... at the west end (-1).
 * The last row's turn leads up to the temple terrace.
 *
 * @example turnSide(0) // 1
 * @example turnSide(1) // -1
 */
export const turnSide = k => k % 2 === 0 ? 1 : -1;

/** Total gates of the hill. @example TOTAL_GATES // 1000 */
export const TOTAL_GATES = GATE_ROWS * GATES_PER_ROW;

/** Fixed places of the district (local u, v): the shrine court, the pond garden, the bamboo grove (boxes [u0, v0, u1, v1]), the castle, the hall of the temple and the pagoda. */
export const SHRINE_AT = [-40, -17], GARDEN_BOX = [-38, 40, -6, 64], GROVE_BOX = [6, 40, 40, 64], CASTLE_AT = [-56, 50];
export const HALL = {cu: 6, cv: TERRACE_V1 + 15, hw: 16, hd: 7}, PAGODA_AT = [-30, TERRACE_V1 + 16];

/** The grid: one cell per district. The cell must hold the district turned any way (its farthest corner from the origin is -V_BACK blocks), so MARGIN keeps the anchor that far from the edges. */
export const MARGIN = Math.ceil(-V_BACK) + 8;
export const KYOTO_GRID = {cell: 1536, chance: 0.9, tries: 20, salt: 7960};
