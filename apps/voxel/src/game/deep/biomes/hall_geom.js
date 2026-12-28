/**
 * The geometry of the Column Hall (column_hall.js): a buried temple standing in a field of basalt columns, as pure functions of a position in the temple's own frame, so every window of
 * the world draws the same temple (decorate.js slab independence).
 *
 * The frame: u runs along the processional way, from the gate (negative) to the sanctum (positive); v runs across it. Both are cell offsets from the middle of the biome's lens, so
 * the temple lies on an integer grid and its walls and columns are straight in the world (`frameOf`, `toUV`). Heights are blocks over the lens middle (`rel`); `h` is blocks over the
 * floor under the cell.
 *
 *  - The avenue: a flat way cut through the basalt columns from the lens rim to the gate, lined with fire bowls.
 *  - The gate: a thick wall with one doorway.
 *  - The hypostyle hall: a forest of colossal columns on a grid. Two rows of tall nave columns line the processional way, four rows of shorter aisle columns stand beyond them, and the
 *    roof is stepped: the nave roof stands higher than the aisle roof. Beams join the columns and the roof between the beams is recessed, like coffers. Light falls in shafts down the
 *    middle. Pairs of stone guardians stand in the gaps of the nave colonnade, facing the way.
 *  - The sanctum: past a doorway and three steps, a closed room with a dais, a sealed sarcophagus on it, four glyph plinths in front, and four glyphs on the back wall that give the order.
 */
import {hash3, rand01, smoothstep} from "../../noise.js";
import {GLYPHS} from "./hall_blocks.js";

/** The four ways a hall can face (the way from its gate to its sanctum): [x, z] steps. */
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** Hash salts of the facing, and of the shuffles of the glyph orders. */
const SALT = {facing: 6201, solution: 6202, plinths: 6203};

/** Cell kinds of a column of the hall: plain basalt field, air of the temple (sealed: rock over and under it), solid mass of the temple, and air of the avenue (open to the field's own caves above). */
export const PLAIN = 0, AIR = 1, MASS = 2, AVENUE_AIR = 3;
/** The floor of the avenue, the hall and the gate (rel: blocks over the lens middle). */
export const FLOOR = -8;
/** The temple's mass: u from the gate's outer face to the sanctum's back, and half width. Outside it is the basalt field (or the avenue). */
export const BOX = {u: [-74, 80], v: 44};
/** The avenue: half width and the roof height over its floor. */
export const AVENUE = {half: 13, height: 28};
/** The gate: its thickness runs from BOX.u[0] to GATE_END; the doorway's half width and height. */
export const GATE_END = -62, DOORWAY = {half: 5, height: 18};
/** The hypostyle hall: u from the gate's back to the wall of the sanctum, and half width. */
export const HALL = {u: [GATE_END, 40], half: 39};
/** The column grid: u of the first rank, blocks between ranks, ranks, and the rows (v, radius): the nave rows and the aisle rows. */
export const GRID = {u0: -56, step: 12, ranks: 8, rows: [[9, 4], [-9, 4], [21, 2.6], [-21, 2.6], [33, 2.6], [-33, 2.6]]};
/** A column's flare at its capital (blocks of radius), how many blocks the capital's bell is tall, the plinth's height, and how much wider the plinth is. */
export const CAPITAL = {flare: 1.5, bell: 8, plinth: 2, plinthFlare: 1};
/** Roof height over the floor of the nave (|v| at most NAVE_HALF) and of the aisles; beams hang BEAM_DROP under it, the coffers between them are COFFER over it. */
export const NAVE_HALF = 15, NAVE_HEIGHT = 44, AISLE_HEIGHT = 30, BEAM_DROP = 2, COFFER = 2, BEAM_HALF = 1;
/** The doorway to the sanctum (u from, to; half width, height), and the sanctum itself (u from, to; half width, height over its floor, rise of its floor over the hall's). */
export const DOOR2 = {u: [40, 43], half: 4, height: 16};
export const SANCTUM = {u: [43, 77], half: 12, height: 22, rise: 3};
/** The dais: u from, half width, rise over the sanctum floor. */
export const DAIS = {u: 62, half: 6, rise: 2};
/** Gaps between nave columns along u: the middle of gap g is GAP_U0 + g * GRID.step. Gaps with guardians, with shafts of light and with fire bowls. */
export const GAP_U0 = GRID.u0 + GRID.step / 2, GAPS = 8;
export const GUARDED = [4, 5, 6, 7], SHAFTED = [1, 3, 4, 5, 6, 7], BOWLED = [0, 1, 2, 3];
/** The sarcophagus (u of its cells), the plinths' u and v, the glyph wall's u, v and height over the sanctum floor, the fire bowls' places of the sanctum. */
export const SARCOPHAGUS = {u: [69, 70, 71], v: 0};
export const PLINTHS = {u: 58, v: [-3, -1, 1, 3]};
export const DISPLAY = {u: 76, v: [-3, -1, 1, 3], h: 8};
export const SANCTUM_BOWLS = [[46, 10], [46, -10], [60, 9], [60, -9], [75, 11], [75, -11]];
/** Fire bowls of the avenue: one every BOWL_EVERY blocks of u, at |v| = BOWL_V. Of the gate: at u = GATE_BOWL_U and |v| = GATE_BOWL_V. */
export const BOWL_EVERY = 12, BOWL_V = 9, GATE_BOWL_U = BOX.u[0] - 1, GATE_BOWL_V = 8;
/** A guardian stands on a 3 x 3 plinth, centred this far from the way (|v|), and rises this many blocks over the floor. */
export const GUARDIAN_V = 4, GUARDIAN_HEIGHT = 12;
/** The shaft of light: a 2 x 2 column, from this u offset (cells) of the gap's middle. */
const SHAFT = {u: [-1, 0], v: [-1, 0]};

/**
 * Pure function. The frame of a hall: the integer cell of its middle and the way it faces, from the seed and the lens.
 *
 * @param {number} seed @param {{x: number, z: number}} middle - lensMiddle @param {number} lensX @param {number} lensZ - the lens's own middle (hashed: it is the lens's name)
 * @returns {{cx: number, cz: number, dir: number}}
 * @example frameOf(1, {x: 10.4, z: -3.2}, 100, 200).cx // 10
 * @example [0, 1, 2, 3].includes(frameOf(1, {x: 0, z: 0}, 5, 5).dir) // true
 */
export const frameOf = (seed, middle, lensX, lensZ) => ({cx: Math.floor(middle.x), cz: Math.floor(middle.z), dir: hash3(seed + SALT.facing, Math.round(lensX), 0, Math.round(lensZ)) & 3});

/**
 * Pure function. The (u, v) of a world cell in a frame.
 *
 * @param {{cx: number, cz: number, dir: number}} f @param {number} wx @param {number} wz
 * @returns {number[]} [u, v]
 * @example toUV({cx: 0, cz: 0, dir: 0}, 5, 3) // [5, 3]
 * @example toUV({cx: 0, cz: 0, dir: 1}, 5, 3) // [3, -5]
 * @example toUV({cx: 10, cz: 10, dir: 2}, 7, 12) // [3, -2]
 */
export function toUV({cx, cz, dir}, wx, wz) {
  const [ax, az] = DIRS[dir], dx = wx - cx, dz = wz - cz;
  return [dx * ax + dz * az, -dx * az + dz * ax];
}

/**
 * Pure function. The world cell of a (u, v) in a frame (the inverse of toUV).
 *
 * @example fromUV({cx: 10, cz: 10, dir: 2}, 3, -2) // [7, 12]
 * @example fromUV({cx: 0, cz: 0, dir: 1}, 3, -5) // [5, 3]
 */
export function fromUV({cx, cz, dir}, u, v) {
  const [ax, az] = DIRS[dir];
  return [cx + u * ax - v * az, cz + u * az + v * ax];
}

/**
 * Pure function. How deep a position is inside the nearest column of the grid (the column's radius minus the distance from its axis); very negative when no column is near.
 *
 * @param {number} u @param {number} v
 * @returns {number}
 * @example columnDepth(-56, 9) // 4
 * @example columnDepth(-50, 0) < -4 // true
 * @example columnDepth(-56 + 12 * 7, -33) // 2.6
 */
export function columnDepth(u, v) {
  const rank = Math.round((u - GRID.u0) / GRID.step);
  if (rank < 0 || rank >= GRID.ranks) return -Infinity;
  const du = u - (GRID.u0 + rank * GRID.step);
  let best = -Infinity;
  for (const [rv, r] of GRID.rows) best = Math.max(best, r - Math.hypot(du, v - rv));
  return best;
}

/** Pure function. Whether a position lies on a beam: within BEAM_HALF of a rank's line (along v) or of a row's line (along u). @example onBeam(-56, 0) // true @example onBeam(-50, 3) // false */
export const onBeam = (u, v) => {
  const rank = Math.round((u - GRID.u0) / GRID.step);
  return Math.abs(u - (GRID.u0 + rank * GRID.step)) <= BEAM_HALF || GRID.rows.some(([rv]) => Math.abs(v - rv) <= BEAM_HALF);
};

/**
 * Pure function. What the temple makes of a column of the world: its kind (PLAIN field, AIR, MASS), the floor and the top of the air (rel), the column's depth, and the roof's base
 * height over the floor (for the capital).
 *
 * @param {number} u @param {number} v
 * @returns {{kind: number, floor: number, top: number, base: number, depth: number}}
 * @example cellPlan(-100, 0).kind // 3 (the avenue)
 * @example cellPlan(-100, 30).kind // 0 (the basalt field beside it)
 * @example cellPlan(-65, 0) // {kind: 1, floor: -8, top: 10, base: 0, depth: -Infinity} (the doorway of the gate)
 * @example cellPlan(-65, 9).kind // 2 (the gate beside the doorway)
 * @example cellPlan(-50, 0).top // 38 (a coffer in the nave: floor + NAVE_HEIGHT + COFFER)
 * @example cellPlan(-56, 9).depth // 4 (a nave column)
 */
export function cellPlan(u, v) {
  const av = Math.abs(v), air = (floor, top, base = 0, depth = -Infinity, kind = AIR) => ({kind, floor, top, base, depth}), mass = {kind: MASS, floor: 0, top: -1, base: 0, depth: -Infinity};
  if (u < BOX.u[0]) return av <= AVENUE.half ? air(FLOOR, FLOOR + AVENUE.height, 0, -Infinity, AVENUE_AIR) : {...mass, kind: PLAIN};
  if (u > BOX.u[1] || av > BOX.v) return {...mass, kind: PLAIN};
  if (u < GATE_END) return av <= DOORWAY.half ? air(FLOOR, FLOOR + DOORWAY.height) : mass;
  if (u < HALL.u[1]) {
    if (av > HALL.half) return mass;
    const base = av <= NAVE_HALF ? NAVE_HEIGHT : AISLE_HEIGHT, beam = onBeam(u, v);
    return air(FLOOR, FLOOR + base + (beam ? -BEAM_DROP : COFFER), base, columnDepth(u, v));
  }
  if (u < DOOR2.u[1]) return av <= DOOR2.half ? air(FLOOR + (u - DOOR2.u[0]), FLOOR + DOOR2.height) : mass;
  if (u < SANCTUM.u[1]) {
    if (av > SANCTUM.half) return mass;
    const floor = FLOOR + SANCTUM.rise + (u >= DAIS.u && av <= DAIS.half ? DAIS.rise : 0);
    return air(floor, FLOOR + SANCTUM.rise + SANCTUM.height);
  }
  return mass;
}

/**
 * Pure function. Whether a cell of a column is solid column or capital or plinth, for a column that is `depth` deep at a cell and `base` tall.
 *
 * @param {number} depth - columnDepth @param {number} h - blocks over the floor @param {number} base - the roof's base height over the floor
 * @returns {boolean}
 * @example columnSolid(1, 10, 44) // true (inside the shaft)
 * @example columnSolid(-0.5, 10, 44) // false (beside the shaft)
 * @example columnSolid(-0.5, 0, 44) // true (the plinth is wider)
 * @example columnSolid(-1, 40, 44) // true (the bell of the capital is wider)
 * @example columnSolid(-1, 20, 44) // false
 */
export function columnSolid(depth, h, base) {
  if (depth > 0) return true;
  if (h < CAPITAL.plinth) return depth > -CAPITAL.plinthFlare;
  return depth + CAPITAL.flare * smoothstep(base - CAPITAL.bell - 1, base - 2, h) > 0;
}

/** Pure function. The u of the middle of gap g of the nave colonnade. @example gapU(4) // -2 @example gapU(7) // 34 */
export const gapU = g => GAP_U0 + g * GRID.step;

/**
 * Pure function. The gap a u lies in or beside (the gap whose middle is nearest), and the signed distance to its middle.
 *
 * @example gapOf(-2) // {g: 4, du: 0}
 * @example gapOf(-3) // {g: 4, du: -1}
 */
export const gapOf = u => { const g = Math.round((u - GAP_U0) / GRID.step); return {g, du: u - gapU(g)}; };

/**
 * Pure function. The block key of a cell of a guardian statue: (s, t, h) are the offsets along u from the statue's middle (-1..1), across (0 nearest the way, 2 farthest) and over the floor.
 * A 3 x 3 plinth, two legs, a kilt, a torso, shoulders and a head with two glowing eyes and a crown. Null for air.
 *
 * @param {number} s @param {number} t @param {number} h
 * @returns {string|null}
 * @example statueCell(0, 1, 0) // "temple_stone"
 * @example statueCell(-1, 1, 2) // "guardian_stone"
 * @example statueCell(0, 1, 2) // null (between the legs)
 * @example statueCell(1, 0, 9) // "guardian_eye"
 * @example statueCell(0, 0, 9) // "guardian_stone" (the nose)
 * @example statueCell(0, 0, 30) // null
 */
export function statueCell(s, t, h) {
  if (h === 0) return "temple_stone";
  if (h <= 3) return t === 1 && s !== 0 ? "guardian_stone" : null;
  if (h <= 7) return t === 1 || (h === 5 && t === 0 && s === 0) ? "guardian_stone" : null;
  if (h <= 9) return t <= 1 ? (h === 9 && t === 0 && s !== 0 ? "guardian_eye" : "guardian_stone") : null;
  return h <= 11 && t === 1 && s === 0 ? "guardian_stone" : null;
}

/**
 * Pure function. The glyph order that opens the sarcophagus whose canonical cell is (x, z), and the order of the four plinths in their row: two different shuffles of 0 to 3.
 *
 * @param {number} x @param {number} z
 * @returns {{solution: number[], plinths: number[]}}
 * @example glyphOrders(5, 5).solution.slice().sort().join() // "0,1,2,3"
 * @example glyphOrders(5, 5).solution.join() !== glyphOrders(5, 5).plinths.join() // true
 */
export function glyphOrders(x, z) {
  const shuffle = salt => { const a = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = Math.floor(rand01(hash3(salt, x + i, 0, z)) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const solution = shuffle(SALT.solution);
  let plinths = shuffle(SALT.plinths);
  if (plinths.join() === solution.join()) plinths = [...plinths.slice(1), plinths[0]];
  return {solution, plinths};
}

/**
 * Pure function. The block key of the prop that stands in the air cell (u, v) of the temple at height h over the floor, or null. Statues, fire bowls, shafts of light (`light_shaft`),
 * the sealed sarcophagus, the glyph plinths and the glyph wall. `orders` is glyphOrders of the sarcophagus's canonical cell (x, z).
 *
 * @param {number} u @param {number} v @param {number} h @param {{solution: number[], plinths: number[]}} orders
 * @returns {string|null}
 * @example propAt(70, 0, 0, glyphOrders(0, 0)) // "sarcophagus_sealed"
 * @example propAt(-2, 4, 0, glyphOrders(0, 0)) // "temple_stone" (the plinth of a guardian)
 * @example propAt(-2, 0, 5, glyphOrders(0, 0)) // "light_shaft"
 * @example propAt(-26, 4, 0, glyphOrders(0, 0)) // "fire_bowl"
 * @example propAt(-26, 0, 0, glyphOrders(0, 0)) // null
 */
export function propAt(u, v, h, orders) {
  const av = Math.abs(v);
  if (u < BOX.u[0]) return h === 0 && ((u % BOWL_EVERY === 0 && av === BOWL_V) || (u === GATE_BOWL_U && av === GATE_BOWL_V)) ? "fire_bowl" : null;
  if (u < GATE_END) return null;
  if (u < HALL.u[1] && av <= HALL.half) return hallProp(u, v, av, h);
  if (u < SANCTUM.u[0]) return null;
  if (u < SANCTUM.u[1]) return sanctumProp(u, v, h, orders);
  return null;
}

/** Pure function. The block key of glyph n. @example glyphKey(0) // "glyph_sun" */
export const glyphKey = n => `glyph_${GLYPHS[n][0]}`;

/** Pure function. The props of the hypostyle hall (see propAt). */
function hallProp(u, v, av, h) {
  const {g, du} = gapOf(u);
  if (g < 0 || g >= GAPS) return null;
  if (SHAFTED.includes(g) && du >= SHAFT.u[0] && du <= SHAFT.u[1] && v >= SHAFT.v[0] && v <= SHAFT.v[1] && h > 0) return "light_shaft";
  if (GUARDED.includes(g) && Math.abs(du) <= 1 && av >= GUARDIAN_V - 1 && av <= GUARDIAN_V + 1) return statueCell(du, av - (GUARDIAN_V - 1), h);
  if (BOWLED.includes(g) && du === 0 && av === GUARDIAN_V && h === 0) return "fire_bowl";
  return null;
}

/** Pure function. The props of the sanctum (see propAt). */
function sanctumProp(u, v, h, orders) {
  if (h === 0) {
    if (v === SARCOPHAGUS.v && SARCOPHAGUS.u.includes(u)) return "sarcophagus_sealed";
    if (u === PLINTHS.u && PLINTHS.v.includes(v)) return glyphKey(orders.plinths[PLINTHS.v.indexOf(v)]);
    if (SANCTUM_BOWLS.some(([bu, bv]) => bu === u && bv === v)) return "fire_bowl";
  }
  if (u === DISPLAY.u && h === DISPLAY.h && DISPLAY.v.includes(v)) return glyphKey(orders.solution[DISPLAY.v.indexOf(v)]);
  return null;
}
