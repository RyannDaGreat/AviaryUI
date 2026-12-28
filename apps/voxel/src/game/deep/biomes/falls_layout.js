/**
 * The layout of Falls Reach (falls_reach.js), as pure geometry. Everything is a function of LENS COORDINATES, so the set pieces stand at the same place in every lens and
 * every slab draws the same cells:
 *   u = blocks east of the lens middle, v = blocks south of it (the lens is warped, so both come from biome/field.js `ox`, `oz`: a cell's u and v are not whole numbers),
 *   yr = blocks above the lens middle height; "floor" is the height of the first air cell over the ground.
 *
 * Seen from the south shore, looking north: a huge hall round a misty lake. The north wall is a sheer cliff more than two hundred blocks high. A river runs across a terrace on its
 * top and pours off the lip in one wide ribbon (and two thin ones beside it) into the lake. A stone ledge runs along the cliff foot behind the water, reached by a path that climbs
 * the west wall, and at the middle of the ledge a low door opens into a hidden room with a chest. East of the lake a river comes out of the wall and runs down a stepped channel of rapids, into the lake, that a boat can run.
 *
 *            terrace (river)   lip
 *         ====================||||=====     <- the cliff, 220+ blocks (face)
 *        ledge ...... door     ||||           (the ribbon falls 4 blocks in front of the face)
 *   path   ~~~~~~~ lake ~~~~~~~~~~ ~~> rapids -> pool
 *  (west)                 beach, entrance (south)
 */
import {lerp, smoothstep} from "../../noise.js";

/** The hall (the carved part of the lens): an ellipse centred (u, v) with radii (ru, rv). A lens is at least 190 blocks across, so the hall edge is far from its rim. */
export const HALL = {u: 0, v: -20, ru: 128, rv: 112};
/** The lake surface, as the height of its top water cell over the lens middle. */
export const SURF = -118;
/** The lake: centre, radii, and the depth (blocks under the surface, at its middle) of its bowl. Its north edge is the foot of the cliff. */
export const LAKE = {u: 6, v: -52, ru: 74, rv: 46, depth: 24};
/** Height of the first air cell on the terrace over the cliff (the ground there is LIP - 1), and of the ledge (first air cell) behind the water. */
export const LIP = 104, LEDGE = -62;
/** The cliff face: v of its straight middle part, how far the water falls in front of it (cells), the width of the straight part (half, blocks), and the sway of the rest. */
export const FACE = -96, GAP = 7, STRAIGHT = 46, SWAY = 9, BULGE = 4;
/** The falls: centre u and half width of each ribbon. The first is the great fall. Each has a pond on the terrace behind it that feeds it. */
export const FALLS = [{u: 0, half: 14}, {u: -38, half: 2}, {u: 41, half: 3}];
/** The ribbon's top and bottom rows (yr): the top is the row under the terrace ground, the bottom the row over the lake. Their difference is the height of the fall. */
export const SHEET_TOP = LIP - 1, SHEET_BOTTOM = SURF + 1;
/** The cap of rock over the gap behind a fall (it carries the terrace out to the sheet): rows from CAP_FROM to LIP - 1; the pond fills the top POND_DEEP rows of it where the water is. */
const CAP_FROM = LIP - 6, POND_DEEP = 3;
/** How far the ribbon's cells may stray from its plane (blocks of v): the warp of the lens makes cells' v irregular, so the sheet is one to two cells thick. */
const SHEET_THICK = 0.75;
/** The terrace pond: how far north of the face it runs (blocks). */
const POND_LENGTH = 34;
/** The terrace: height of its low roof over the ground. */
export const TERRACE_ROOM = 24;
/** The ledge behind the water: from u LEDGE_U[0] to LEDGE_U[1]; it is LEDGE_WIDTH cells wide from the face. */
export const LEDGE_U = [-64, 50], LEDGE_WIDTH = GAP - 2;
/** Rows over the ledge kept clear, and the rows over a path. */
const LEDGE_HEAD = 7, PATH_HEAD = 7;
/** The hidden room behind the ledge: the door (half width, height), the corridor (length), the room (half width, depth from the face, height) and the chest's spot. */
export const ROOM = {doorHalf: 2, doorHigh: 4, corridor: 7, half: 9, deep: 26, high: 7};

/** Bank: the height of the shore over the water, the share the ground rises toward the wall (talus), and the roll of the ground (blocks). */
const SHORE_UP = 3, TALUS = 24, BANK_ROLL = 3;
/** The beach rises from the lake edge: it is a bowl where the lake distance L is under SHORE_FROM, bank above SHORE_TO. */
const SHORE_FROM = 0.84, SHORE_TO = 1.16;
/** Talus climbs over this range of hall distance. */
const TALUS_FROM = 0.55, TALUS_TO = 1.0;
/** The roof: its height over the lens middle at the middle, its slow wobble, how much lower it sits at the hall edge, and the least room over any floor. */
const ROOF = 150, ROOF_ROLL = 5, ROOF_EDGE = 40, MIN_ROOM = 14;
/** The wall rolls in and out as it rises: the share of the hall radius it moves, and over how many blocks of height (one turn). */
export const BULGE_SHARE = 0.045, BULGE_WAVE = 84;
/** Hall edge distance over which columns are still planned (the wall's bulge may reach out this far). */
export const PLAN_EDGE = 1.06;

/** The path up the west wall, as [u, v, yr of the first air cell]; the last point is the start of the ledge. Half its width, and its soft shoulder. */
export const PATH_HALF = 2.4, PATH_SHOULDER = 4;
const PATH_POINTS = [[-30, 74, -108], [-70, 52, -104], [-102, 14, -96], [-112, -30, -86], [-100, -64, -76], [-80, -86, -68]];

/** The rapids: where the foot is (u, where the water runs into the lake), the centre line v, the channel half width, treads (each drops one block over two cells), the banks' shoulder length (cells), and the sway of the centre line. */
export const RUN = {u: 72, v: -48, half: 2, steps: 14, shoulder: 14, sway: 0, swayWave: 12, head: 6};
/** Pure function. Cells along the rapids at which the channel ends and the pool begins. @example runEnd() // 28 */
export const runEnd = () => 2 * RUN.steps;

/** Rainbow: its centre (u, v) and the height of its feet (yr), the radius of its first band, the width of a band, and how far a band's plane is thick (blocks). Six bands: red outside, violet inside. */
export const RAINBOW = {u: 0, v: -83, y: SURF + 1, radius: 34, band: 2, thick: 1.2};
export const HUES = ["red", "orange", "yellow", "green", "blue", "violet"];
/** The six prism shafts of light: [u, v] of each (hue in the order of HUES), and the half width (blocks) of a shaft. */
export const SHAFTS = [[-44, -66], [-26, -52], [-8, -60], [14, -52], [34, -62], [54, -70]];
export const SHAFT_HALF = 1.3;

/**
 * Pure function. How far a point is from the lake's middle in lake radii (1 is the shore at the water line).
 *
 * @param {number} u @param {number} v
 * @returns {number}
 * @example lakeDistance(LAKE.u, LAKE.v) // 0
 * @example lakeDistance(LAKE.u + LAKE.ru, LAKE.v) // 1
 */
export const lakeDistance = (u, v) => Math.hypot((u - LAKE.u) / LAKE.ru, (v - LAKE.v) / LAKE.rv);

/**
 * Pure function. How far a point is from the middle of the hall in hall radii (1 is the hall's edge).
 *
 * @param {number} u @param {number} v
 * @returns {number}
 * @example hallDistance(HALL.u, HALL.v) // 0
 * @example hallDistance(HALL.u + HALL.ru, HALL.v) // 1
 */
export const hallDistance = (u, v) => Math.hypot((u - HALL.u) / HALL.ru, (v - HALL.v) / HALL.rv);

/**
 * Pure function. The cliff face at a height: v of the face over u. The middle part (|u| under STRAIGHT) is a straight wall; farther out it sways, and bulges south as it goes
 * down from the lip (BULGE blocks at the most, in slow waves), so the cliff has shelves and never recedes (the terrace boundary is the face at the lip).
 *
 * @param {number} u @param {number} yr
 * @returns {number} v
 * @example faceAt(0, 0) // -96
 * @example faceAt(0, LIP) // -96
 * @example faceAt(60, LIP) === faceAt(60, LIP + 20) // true (nothing bulges at or over the lip)
 * @example faceAt(60, -30) >= faceAt(60, LIP) // true
 */
export function faceAt(u, yr) {
  const apart = smoothstep(STRAIGHT, STRAIGHT + 18, Math.abs(u));
  const sway = SWAY * Math.sin(u / 19 + 1) * apart;
  const bulge = BULGE * (0.5 + 0.5 * Math.sin(yr / 11 + u / 9)) * apart * (1 - smoothstep(LIP - 36, LIP, yr));
  return FACE + sway + bulge;
}

/**
 * Pure function. The lake bed and shore: the height of the first air cell over the ground of the lake bowl, the beach and the bank, with the talus rising toward the wall.
 *
 * @param {number} u @param {number} v @param {number} roll - a slow noise in [-1, 1]
 * @returns {number} yr
 * @example terrainFloor(LAKE.u, LAKE.v, 0) // -145 (the deepest part of the lake bed)
 * @example terrainFloor(LAKE.u, 40, 0) // -115 (the south shore, 3 over the water)
 * @example terrainFloor(-110, -30, 0) > terrainFloor(-60, 40, 0) + 10 // true (the ground climbs toward the west wall)
 */
export function terrainFloor(u, v, roll) {
  const L = lakeDistance(u, v), h = hallDistance(u, v);
  const bowl = SURF - 3 - LAKE.depth * Math.max(0, 1 - L * L);
  const bank = SURF + SHORE_UP + BANK_ROLL * roll + TALUS * smoothstep(TALUS_FROM, TALUS_TO, h);
  return Math.round(lerp(bowl, bank, smoothstep(SHORE_FROM, SHORE_TO, L)));
}

/**
 * Pure function. The path up the west wall at a point: the nearest point of the polyline, its first-air-cell height, and the distance to it. The last segment ends at the ledge.
 *
 * @param {number} u @param {number} v
 * @returns {{floor: number, d: number}} d in blocks (horizontal), floor in yr
 * @example pathAt(-30, 74).d // 0
 * @example pathAt(-30, 74).floor // -108
 * @example pathAt(0, 0).d > 50 // true
 */
export function pathAt(u, v) {
  const pts = pathPoints();
  let best = {floor: 0, d: Infinity};
  for (let i = 0; i + 1 < pts.length; i++) {
    const [u0, v0, y0] = pts[i], [u1, v1, y1] = pts[i + 1], du = u1 - u0, dv = v1 - v0, len2 = du * du + dv * dv;
    const t = Math.max(0, Math.min(1, ((u - u0) * du + (v - v0) * dv) / len2)), d = Math.hypot(u - (u0 + t * du), v - (v0 + t * dv));
    if (d < best.d) best = {floor: Math.round(lerp(y0, y1, t)), d};
  }
  return best;
}

/** Pure function. The path's points, the last one on the ledge (its v is the ledge's middle at LEDGE_U[0]). @example pathPoints().length // 7 @example pathPoints()[6][2] // -62 */
export const pathPoints = () => [...PATH_POINTS, [LEDGE_U[0] + 2, faceAt(LEDGE_U[0] + 2, LEDGE) + LEDGE_WIDTH / 2, LEDGE]];

/**
 * Pure function. The fall (index in FALLS) whose ribbon, pond or gap a point belongs to, within `margin` blocks of its width, or -1.
 *
 * @param {number} u @param {number} margin
 * @returns {number}
 * @example fallNear(0, 0) // 0
 * @example fallNear(-38, 0) // 1
 * @example fallNear(-20, 0) // -1
 */
export function fallNear(u, margin) {
  for (let f = 0; f < FALLS.length; f++) if (Math.abs(u - FALLS[f].u) <= FALLS[f].half + margin) return f;
  return -1;
}

/** Pure function. Whether a point is on the ledge behind the water (columns whose first air cell is LEDGE). @example onLedge(-30, FACE + 1) // true @example onLedge(-30, FACE + 20) // false */
export const onLedge = (u, v) => u >= LEDGE_U[0] && u <= LEDGE_U[1] && v >= faceAt(u, LEDGE) && v < faceAt(u, LEDGE) + LEDGE_WIDTH;

/** Pure function. Whether a column is north of the cliff's lip: the terrace, whose ground is LIP - 1. @example onTerrace(0, -120) // true @example onTerrace(0, -50) // false */
export const onTerrace = (u, v) => v < faceAt(u, LIP);

/**
 * Pure function. Whether a terrace column is in the pond of a fall (the pond feeds the ribbon): it runs POND_LENGTH north of the face, as wide as the ribbon.
 *
 * @param {number} u @param {number} v
 * @returns {boolean}
 * @example inPond(0, FACE - 10) // true
 * @example inPond(20, FACE - 10) // false
 */
export function inPond(u, v) {
  const f = fallNear(u, 0);
  return f >= 0 && v >= FACE - POND_LENGTH && v < FACE + GAP - SHEET_THICK;
}

/**
 * Pure function. The ribbon of a fall at a cell: whether the cell is water of the sheet (one to two cells thick, from the row under the terrace to the row over the lake).
 *
 * @param {number} u @param {number} v @param {number} yr
 * @returns {boolean}
 * @example inSheet(0, FACE + GAP, 0) // true
 * @example inSheet(0, FACE + GAP, LIP) // false (that is the terrace)
 * @example inSheet(20, FACE + GAP, 0) // false (beside the ribbon)
 */
export const inSheet = (u, v, yr) => yr >= SHEET_BOTTOM && yr <= SHEET_TOP && Math.abs(v - (FACE + GAP)) <= SHEET_THICK && fallNear(u, 0) >= 0;

/**
 * Pure function. Whether a cell of the gap columns (between the face and the sheet) is the rock cap that carries the terrace out to the sheet: rock for the six rows under the
 * ground over the whole width of a fall plus two cells, except the top POND_DEEP rows under the ribbon itself, which are the pond's water (air in the mask).
 *
 * @param {number} u @param {number} v @param {number} yr
 * @returns {0|1|2} 0 not a cap cell, 1 rock, 2 pond water (an air cell for the decorator to fill)
 * @example capCell(0, FACE + 1, LIP - 5) // 1
 * @example capCell(0, FACE + 1, LIP - 1) // 2
 * @example capCell(0, FACE + 1, 0) // 0
 * @example capCell(8, FACE + 1, LIP - 1) // 2
 */
export function capCell(u, v, yr) {
  if (yr < CAP_FROM || yr >= LIP || v < FACE || v >= FACE + GAP - SHEET_THICK) return 0;
  const f = fallNear(u, 2);
  if (f < 0) return 0;
  return fallNear(u, 0) >= 0 && yr >= LIP - POND_DEEP ? 2 : 1;
}

/**
 * Pure function. Whether a cell is in the hidden room behind the ledge: a low door at the middle of the cliff foot, a short corridor into the rock and a rounded room.
 *
 * @param {number} u @param {number} v @param {number} yr
 * @returns {boolean}
 * @example inRoom(0, FACE - 3, LEDGE + 1) // true (the corridor)
 * @example inRoom(0, FACE - 15, LEDGE + 1) // true (the room)
 * @example inRoom(0, FACE - 15, LEDGE + 20) // false
 * @example inRoom(30, FACE - 3, LEDGE + 1) // false
 */
export function inRoom(u, v, yr) {
  const rel = yr - LEDGE, back = FACE - v;
  if (rel < 0 || back < 0 || back > ROOM.deep) return false;
  if (back <= ROOM.corridor) return Math.abs(u) <= ROOM.doorHalf && rel <= ROOM.doorHigh;
  const along = (back - ROOM.corridor) / (ROOM.deep - ROOM.corridor), across = Math.abs(u) / ROOM.half;
  return rel <= ROOM.high && across * across + (along - 0.5) * (along - 0.5) * 3 <= 1;
}

/** Pure function. Where the chest stands, as [u, v, yr] (in the middle of the room's back). @example roomChest() // [0, -118, -62] */
export const roomChest = () => [0, FACE - ROOM.deep + 4, LEDGE];

/**
 * Pure function. The rapids at a column. They run west: s counts the cells from the head (a spring pool in the east wall, s < 0) down the channel to the foot at s = runEnd(),
 * where the water runs into the lake. The foot is at u = RUN.u.
 *
 * @param {number} u @param {number} v
 * @returns {{s: number, d: number, kind: "none"|"channel"|"bank"|"foot"}} d: distance from the centre line (the foot is the cell row where the channel meets the lake)
 * @example runAt(RUN.u + 10, RUN.v + RUN.sway * Math.sin((runEnd() - 10) / RUN.swayWave)).kind // "channel"
 * @example runAt(RUN.u + 10, RUN.v + 12).kind // "bank"
 * @example runAt(RUN.u + 10, RUN.v + 60).kind // "none"
 * @example runAt(RUN.u - 4, RUN.v).kind // "none"
 */
export function runAt(u, v) {
  const end = runEnd(), s = RUN.u + end - u;
  const centre = RUN.v + RUN.sway * Math.sin(Math.max(0, s) / RUN.swayWave), d = Math.abs(v - centre);
  if (s < -RUN.head) return {s, d, kind: "none"};
  if (s >= end && s < end + 1.5 && d <= RUN.half) return {s, d, kind: "foot"};
  if (s <= end && d <= RUN.half) return {s, d, kind: "channel"};
  if (s <= end && d <= RUN.half + RUN.shoulder) return {s, d, kind: "bank"};
  return {s, d, kind: "none"};
}

/** Pure function. The tread (step number) a cell s along the channel is on: one block lower every two cells. @example tread(0) // 0 @example tread(5.5) // 2 */
export const tread = s => Math.floor(Math.max(0, s) / 2);

/** Pure function. The lower water layer of a tread: the lake's surface at the foot, one block higher for each tread up to the head. @example lowerLayer(RUN.steps - 1) // -117 */
export const lowerLayer = k => SURF + RUN.steps - k;

/**
 * Pure function. The first air cell (yr) of the rapids' ground at a column: the channel bed plus one, the banks a little over the water that run level with it and fall to the
 * land beside over RUN.shoulder cells (the rapids stand on a mound that grows toward the head), the foot left as it is. `land` is the floor the land has
 * there without the rapids.
 *
 * @param {{s: number, d: number, kind: string}} r - runAt's answer @param {number} land
 * @returns {number} yr
 * @example runFloor({s: 0, d: 0, kind: "channel"}, -100) // -104
 * @example runFloor({s: 10, d: 30, kind: "bank"}, -100) // -100
 * @example runFloor({s: 28, d: 0, kind: "foot"}, -140) // -140
 */
export function runFloor(r, land) {
  if (r.kind === "foot") return land;
  const bed = lowerLayer(tread(Math.min(r.s, runEnd() - 1))) - 1;
  if (r.kind === "channel") return bed + 1;
  const bankFloor = bed + 4, rise = Math.max(0, (r.d - RUN.half - 1) / RUN.shoulder);
  return Math.round(Math.max(land, lerp(bankFloor, land, Math.min(1, rise))));
}

/**
 * Pure function. The water of the rapids at a cell, as a level (8 source, 7 .. 5 flowing) or 0 for none: the head is a spring of level 8 two deep, the lower layer of a tread is
 * level 7, the upper 7 on an even cell and 6 on an odd one, and an even cell after the first has a level 5 cell on top where the water shoots off the last tread. The foot is level 7
 * and 5 over the lake.
 *
 * @param {{s: number, d: number, kind: string}} r - runAt's answer @param {number} yr
 * @returns {number} 0, or the water level
 * @example runWater({s: -2, d: 0, kind: "channel"}, lowerLayer(0)) // 8
 * @example runWater({s: 1, d: 0, kind: "channel"}, lowerLayer(0) + 1) // 6
 * @example runWater({s: 2, d: 0, kind: "channel"}, lowerLayer(1) + 2) // 5
 * @example runWater({s: 3, d: 0, kind: "bank"}, SURF) // 0
 */
export function runWater(r, yr) {
  if (r.kind === "foot") return yr === SURF + 1 ? 7 : yr === SURF + 2 ? 5 : 0;
  if (r.kind !== "channel") return 0;
  const k = tread(r.s), lower = lowerLayer(k), even = Math.floor(r.s) % 2 === 0;
  if (r.s < 0) return yr === lower || yr === lower + 1 ? 8 : 0;
  if (yr === lower) return 7;
  if (yr === lower + 1) return even ? 7 : 6;
  return even && r.s >= 2 && yr === lower + 2 ? 5 : 0;
}

/**
 * Pure function. The roof of the hall over the lens middle at a column: a dome that sinks toward the hall edge, never closer than MIN_ROOM over the floor.
 *
 * @param {number} u @param {number} v @param {number} floor - the column's floor @param {number} roll - a slow noise in [-1, 1]
 * @returns {number}
 * @example roofAt(HALL.u, HALL.v, -110, 0) // 150
 * @example roofAt(HALL.u, HALL.v, 140, 0) // 154 (a high floor keeps its room)
 */
export const roofAt = (u, v, floor, roll) => Math.max(ROOF + ROOF_ROLL * roll - ROOF_EDGE * smoothstep(0.7, 1.05, hallDistance(u, v)), floor + MIN_ROOM);

/**
 * Pure function. The rainbow at a cell: the hue index (0 red outside .. 5 violet inside) or -1. A half ring in a vertical plane over the lake in front of the fall, standing on the lake.
 *
 * @param {number} u @param {number} v @param {number} yr
 * @returns {number}
 * @example rainbowHue(RAINBOW.u + RAINBOW.radius + 11, RAINBOW.v, RAINBOW.y) // 0 (the red foot)
 * @example rainbowHue(0, RAINBOW.v, RAINBOW.y + RAINBOW.radius + 11) // 0 (the top of the red band)
 * @example rainbowHue(0, RAINBOW.v + 5, RAINBOW.y + RAINBOW.radius + 11) // -1 (too far from the plane)
 */
export function rainbowHue(u, v, yr) {
  if (Math.abs(v - RAINBOW.v) > RAINBOW.thick || yr < RAINBOW.y) return -1;
  const r = Math.hypot(u - RAINBOW.u, yr - RAINBOW.y) - RAINBOW.radius, band = Math.floor(r / RAINBOW.band);
  return band < 0 || band >= HUES.length ? -1 : HUES.length - 1 - band;
}

/**
 * Pure function. The prism shaft at a column: the hue index (the order of HUES) or -1. Shafts fall from the roof straight down.
 *
 * @param {number} u @param {number} v
 * @returns {number}
 * @example shaftHue(SHAFTS[2][0], SHAFTS[2][1]) // 2
 * @example shaftHue(0, 80) // -1
 */
export function shaftHue(u, v) {
  for (let i = 0; i < SHAFTS.length; i++) if (Math.abs(u - SHAFTS[i][0]) <= SHAFT_HALF && Math.abs(v - SHAFTS[i][1]) <= SHAFT_HALF) return i;
  return -1;
}

/** Bits of a column's `flags` in the plan. HALL: the column is planned. TERRACE: north of the lip. POND: a terrace column of a pond. GAP: between a fall's face and its sheet (cap cells). LEDGE, PATH: walkways. RUN: the rapids' channel or banks. FOOT: where the rapids run into the lake. ROOM: the hidden room may be under it. CLIFF: the cliff's bulge may reach it. BOW, SHAFT: the rainbow or a prism shaft may be in it. */
export const FLAG = {HALL: 1, TERRACE: 2, POND: 4, GAP: 8, LEDGE: 16, PATH: 32, RUN: 64, ROOM: 128, CLIFF: 256, BOW: 512, SHAFT: 1024, FOOT: 2048};
/** Rock kept under the floor and over the roof of the hall, so the province's own caves do not open into it. */
export const FLOOR_SEAL = 3, ROOF_SEAL = 3;
/** The cliff's bulge reaches no farther south than this v (FACE plus the sway and the bulge, and a cell). */
const CLIFF_REACH = FACE + SWAY + BULGE + 1;
/** The rainbow's columns: u within this of its middle (the outer band's radius and a cell), v within its plane's thickness plus a cell. */
const BOW_REACH = RAINBOW.radius + HUES.length * RAINBOW.band + 1;

/**
 * Pure function. The plan of a column: its floor and roof (first air cell and last air cell, over the lens middle) and its flags.
 *
 * @param {number} u @param {number} v @param {number} rollA - slow noise in [-1, 1] for the ground @param {number} rollB - slow noise for the roof
 * @param {{up: number, down: number}} room - the lens's room over and under its middle here (spanRoom)
 * @returns {{floor: number, roof: number, flags: number, edge: number}} flags 0 and roof <= floor outside the hall
 * @example columnPlan(0, 50, 0, 0, {up: 160, down: 160}).floor // -113
 * @example columnPlan(0, -120, 0, 0, {up: 160, down: 160}).flags & FLAG.TERRACE // 2
 * @example columnPlan(300, 0, 0, 0, {up: 160, down: 160}).flags // 0
 * @example columnPlan(FALLS[0].u, FACE + 1, 0, 0, {up: 160, down: 160}).flags & FLAG.GAP // 8
 * @example columnPlan(-30, FACE + 1, 0, 0, {up: 160, down: 160}).floor // -62 (the ledge)
 */
export function columnPlan(u, v, rollA, rollB, room) {
  const edge = hallDistance(u, v);
  if (edge >= PLAN_EDGE) return {floor: 0, roof: 0, flags: 0, edge};
  let flags = FLAG.HALL, floor;
  if (onTerrace(u, v)) {
    flags |= FLAG.TERRACE;
    if (inPond(u, v)) flags |= FLAG.POND;
    floor = flags & FLAG.POND ? LIP - POND_DEEP : LIP;
    if (Math.abs(u) <= ROOM.half + 1 && v >= FACE - ROOM.deep - 1) flags |= FLAG.ROOM;
  } else {
    floor = terrainFloor(u, v, rollA);
    const path = pathAt(u, v);
    if (path.d <= PATH_HALF + PATH_SHOULDER) { floor = Math.round(lerp(path.floor, floor, smoothstep(PATH_HALF, PATH_HALF + PATH_SHOULDER, path.d))); flags |= FLAG.PATH; }
    const run = runAt(u, v);
    if (run.kind === "foot") flags |= FLAG.FOOT;
    else if (run.kind !== "none") { floor = runFloor(run, floor); flags |= FLAG.RUN; }
    if (onLedge(u, v)) { floor = LEDGE; flags |= FLAG.LEDGE; }
    if (v >= FACE && v < FACE + GAP && fallNear(u, 2) >= 0) flags |= FLAG.GAP;
    if (v < CLIFF_REACH) flags |= FLAG.CLIFF;
  }
  if (Math.abs(u - RAINBOW.u) <= BOW_REACH && Math.abs(v - RAINBOW.v) <= RAINBOW.thick + 1) flags |= FLAG.BOW;
  if (shaftHue(u, v) >= 0) flags |= FLAG.SHAFT;
  floor = Math.max(floor, FLOOR_SEAL + 1 - room.down);
  const roof0 = roofAt(u, v, floor, rollB), roof = Math.min(flags & FLAG.TERRACE ? Math.min(roof0, floor + TERRACE_ROOM) : roof0, room.up - ROOF_SEAL - 1);
  return {floor, roof, flags, edge};
}

/** The block kinds a hall cell can have (the shaper turns them into cave values). */
export const CELL = {AIR: 0, ROCK: 1};

/**
 * Pure function. Whether a cell of a planned column is air or rock.
 *
 * @param {number} u @param {number} v @param {number} yr - over the lens middle
 * @param {number} floor @param {number} roof @param {number} flags @param {number} edge - hallDistance of the column
 * @param {number} phase - the column's phase of the wall's roll (a slow noise, radians)
 * @returns {0|1} CELL.AIR or CELL.ROCK
 * @example cellAt(0, 50, -100, -115, 150, FLAG.HALL, 0.2, 0) // 0 (air over the south shore)
 * @example cellAt(0, 50, -120, -115, 150, FLAG.HALL, 0.2, 0) // 1 (under the ground)
 * @example cellAt(0, FACE - 3, LEDGE + 1, LIP, LIP + 20, FLAG.HALL | FLAG.TERRACE | FLAG.ROOM, 0.7, 0) // 0 (the corridor to the hidden room)
 * @example cellAt(0, FACE - 3, LEDGE + 30, LIP, LIP + 20, FLAG.HALL | FLAG.TERRACE | FLAG.ROOM, 0.7, 0) // 1 (the cliff)
 * @example cellAt(20, FACE - 20, 0, -115, 150, FLAG.HALL | FLAG.CLIFF, 0.7, 0) // 1 (inside the cliff, whatever the column's floor)
 */
export function cellAt(u, v, yr, floor, roof, flags, edge, phase) {
  if (edge * (1 + BULGE_SHARE * Math.sin(yr * (2 * Math.PI / BULGE_WAVE) + phase)) >= 1) return CELL.ROCK;
  if (flags & FLAG.TERRACE) {
    if (yr >= floor) return yr <= roof ? CELL.AIR : CELL.ROCK;
    return flags & FLAG.ROOM && inRoom(u, v, yr) ? CELL.AIR : CELL.ROCK;
  }
  if (yr < floor || yr > roof) return CELL.ROCK;
  if (flags & FLAG.LEDGE && yr < floor + LEDGE_HEAD) return CELL.AIR;
  if (flags & FLAG.PATH && yr < floor + PATH_HEAD) return CELL.AIR;
  if (flags & FLAG.CLIFF && yr < LIP && v < faceAt(u, yr)) return CELL.ROCK;
  if (flags & FLAG.GAP) { const cap = capCell(u, v, yr); if (cap) return cap === 1 ? CELL.ROCK : CELL.AIR; }
  return CELL.AIR;
}
