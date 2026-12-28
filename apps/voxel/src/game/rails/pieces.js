/**
 * Cell rail pieces: what each rail block is (its ports, slope, special job) and the path a cart takes through it. Pure data and
 * geometry, no world and no blocks registry: `blocks.js` registers a block for every entry of `PIECES` and keeps the descriptor in `def.rail`.
 *
 * Directions: 0 north (-z), 1 east (+x), 2 south (+z), 3 west (-x), as everywhere in the game. A piece has PORTS: the cell edges
 * a cart can enter or leave by. A port has a height: 0 (rail level of this cell) or 1 (one block higher: the top of a slope).
 * Two cells connect when they share an edge and the heights meet (see `neighbourOffsets`).
 */

export const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];
/** Pure function. The opposite direction. @example opposite(0) // 2 */
export const opposite = d => (d + 2) % 4;

/** Height (blocks) of the cart's floor above the cell's base. It is the top of the rail block (a flat carpet two sixteenths high). */
export const RAIL_Y = 2 / 16;

/** Names of the kinds. */
export const KINDS = ["straight", "curve", "slope", "tee", "cross", "boost", "brake", "station", "detect", "haul", "cage"];

/**
 * Descriptor of every cell rail block: key -> {kind, ports, hi?, arrow?, state?, on?}.
 * Straight x runs east-west, z north-south. Curves are named by the two edges they join. A slope `up_n` climbs toward the north.
 * A tee misses one side (`tee_n` has ports east, south, west) and has a throw state 0 or 1.
 */
export const PIECES = {};
const add = (key, desc) => { PIECES[key] = {key, ...desc}; };
add("track_z", {kind: "straight", ports: [0, 2]});
add("track_x", {kind: "straight", ports: [1, 3]});
const CURVES = [["track_ne", 0, 1], ["track_es", 1, 2], ["track_sw", 2, 3], ["track_wn", 3, 0]];
for (const [key, a, b] of CURVES) add(key, {kind: "curve", ports: [a, b]});
for (let d = 0; d < 4; d++) add(`track_up_${"nesw"[d]}`, {kind: "slope", ports: [d, opposite(d)], hi: d});
for (let m = 0; m < 4; m++) for (const state of [0, 1]) add(`track_tee_${"nesw"[m]}${state}`, {kind: "tee", ports: [0, 1, 2, 3].filter(d => d !== m), missing: m, state});
add("track_cross", {kind: "cross", ports: [0, 1, 2, 3]});
for (let d = 0; d < 4; d++) add(`track_boost_${"nesw"[d]}`, {kind: "boost", ports: [d, opposite(d)], arrow: d});
for (const [name, kind] of [["brake", "brake"], ["station", "station"], ["detect", "detect"]]) {
  add(`track_${name}_z`, {kind, ports: [0, 2]}); add(`track_${name}_x`, {kind, ports: [1, 3]});
}
add("track_detect_on_z", {kind: "detect", ports: [0, 2], on: true}); add("track_detect_on_x", {kind: "detect", ports: [1, 3], on: true});
// the old mine rails (biomes2) are plain straights
add("mine_rail_z", {kind: "straight", ports: [0, 2]}); add("mine_rail_x", {kind: "straight", ports: [1, 3]});
// an ore cart standing on a mine rail (biomes2 replaces the rail block): a straight whose axis comes from its neighbours, see RailNet.pieceAt
add("mine_cart", {kind: "straight", ports: [], virtual: true});

/**
 * Pieces added later (they are registered after every other block, so no id moves: rails/blockdefs.js `registerLateRailBlocks`).
 *  - `track_haul_<d>`: a rope-hauled slope, a slope that climbs toward direction d. A cart on it is pulled up at the rope's speed and lowered at a controlled speed (rails/cart.js).
 *  - `cage_rail_<axis>`: the rail on the floor of a mine cage (an elevator cab part, elevator/): a station that holds the cart while the cage travels.
 *  - `gate_rail_<axis>`: the open landing gate of a cage shaft (an elevator door in its open form) that carries a rail through the wall; its closed form is `elevator_gate_<axis>`.
 */
export const LATE_PIECES = {};
const addLate = (key, desc) => { LATE_PIECES[key] = {key, ...desc}; };
for (let d = 0; d < 4; d++) addLate(`track_haul_${"nesw"[d]}`, {kind: "haul", ports: [d, opposite(d)], hi: d});
for (const [axis, ports] of [["x", [1, 3]], ["z", [0, 2]]]) {
  addLate(`cage_rail_${axis}`, {kind: "cage", ports});
  addLate(`gate_rail_${axis}`, {kind: "straight", ports, gate: axis});
}

/** The items a player holds to place rails: item key -> the piece key placed first (auto-connection reshapes it). */
export const RAIL_ITEMS = {track_x: "track_x", track_cross: "track_cross", track_boost_n: "track_boost_n", track_brake_x: "track_brake_x", track_station_x: "track_station_x", track_detect_x: "track_detect_x"};

/** Pure function. Height of a piece's port in a direction: 1 at the high end of a slope, else 0. @example portHeight(PIECES.track_up_n, 0) // 1 */
export const portHeight = (piece, dir) => piece.hi === dir ? 1 : 0;

/** Pure function. Whether a piece has a port in a direction. @example hasPort(PIECES.track_x, 1) // true */
export const hasPort = (piece, dir) => piece.ports.includes(dir);

/**
 * Pure function. The cells a port can lead to: [{dx, dy, dz, height}] where `height` is the neighbour's port height needed there.
 * A flat port meets a flat port of the next cell (same level) or the high end of a slope that climbs toward us (one block lower);
 * a high port (top of a slope) meets a flat port one block up, or a high port of a slope that falls away (same level).
 *
 * @param {number} dir - port direction
 * @param {number} h - this port's height (0 or 1)
 * @example neighbourOffsets(1, 0) // [{dx: 1, dy: 0, dz: 0, height: 0}, {dx: 1, dy: -1, dz: 0, height: 1}]
 * @example neighbourOffsets(0, 1)[0] // {dx: 0, dy: 1, dz: -1, height: 0}
 */
export function neighbourOffsets(dir, h) {
  return [0, 1].map(hn => ({dx: DX[dir], dy: h - hn, dz: DZ[dir], height: hn}));
}

const EDGE = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
const CORNER = {"0,1": [1, 0], "1,2": [1, 1], "2,3": [0, 1], "0,3": [0, 0]};

/**
 * Pure function. Path through a cell from port `a` to port `b`: points [x, y, z] in the cell (0..1; y includes the rail height).
 * Opposite ports make a straight line (a ramp when the heights differ), adjacent ports a quarter circle of radius 0.5.
 *
 * @param {number} a @param {number} b - port directions
 * @param {number} ha @param {number} hb - port heights (0 or 1)
 * @returns {number[][]}
 *
 * @example cellPath(0, 2, 0, 0) // [[0.5, 0.125, 0], [0.5, 0.125, 0.5], [0.5, 0.125, 1]]
 * @example cellPath(0, 1, 0, 0)[0] // [0.5, 0.125, 0]
 */
export function cellPath(a, b, ha = 0, hb = 0) {
  const A = EDGE[a], B = EDGE[b];
  if (opposite(a) === b) return [0, 0.5, 1].map(k => [A[0] + (B[0] - A[0]) * k, RAIL_Y + ha + (hb - ha) * k, A[1] + (B[1] - A[1]) * k]);
  const c = CORNER[[Math.min(a, b), Math.max(a, b)].join()], u = [A[0] - c[0], A[1] - c[1]], w = [B[0] - c[0], B[1] - c[1]], pts = [];
  for (let i = 0; i <= 6; i++) { const th = Math.PI / 2 * i / 6; pts.push([c[0] + u[0] * Math.cos(th) + w[0] * Math.sin(th), RAIL_Y + ha + (hb - ha) * i / 6, c[1] + u[1] * Math.cos(th) + w[1] * Math.sin(th)]); }
  return pts;
}

/**
 * Pure function. The piece that has exactly these connected directions (the auto-connection result for a normal rail).
 * One direction makes a straight along that axis; two opposite directions a straight; two adjacent ones a curve. A slope is
 * chosen with `hi` (the direction that is one block up).
 *
 * @param {number[]} dirs - 1 or 2 directions
 * @param {number} [hi] - direction of the high end, or undefined for a flat piece
 * @returns {string} piece key
 *
 * @example shapeFor([0, 1]) // "track_ne"
 * @example shapeFor([3]) // "track_x"
 * @example shapeFor([0, 2], 0) // "track_up_n"
 */
export function shapeFor(dirs, hi) {
  if (hi !== undefined) return `track_up_${"nesw"[hi]}`;
  if (dirs.length === 1) return dirs[0] % 2 === 0 ? "track_z" : "track_x";
  const [a, b] = [...dirs].sort();
  if (opposite(a) === b) return a % 2 === 0 ? "track_z" : "track_x";
  return CURVES.find(([, p, q]) => p === a && q === b || p === b && q === a)[0];
}

/**
 * Pure function. The tee or cross for a set of connected directions (3 or 4); the missing side of a tee is the direction not in the set.
 * @example shapeForSwitch([1, 2, 3], 0) // "track_tee_n0"
 * @example shapeForSwitch([0, 1, 2, 3], 1) // "track_cross"
 */
export function shapeForSwitch(dirs, state = 0) {
  if (dirs.length >= 4) return "track_cross";
  if (dirs.length < 3) return shapeFor(dirs);
  return `track_tee_${"nesw"[[0, 1, 2, 3].find(d => !dirs.includes(d))]}${state}`;
}

/** Pure function. Whether a piece is a plain bendable rail (straight, curve, slope): the kinds the auto-connection may reshape. */
export const bendable = piece => (piece.kind === "straight" || piece.kind === "curve" || piece.kind === "slope") && !piece.gate;

/**
 * Pure function. Which way the next exit of a junction goes for a rider's wish. `entry` is the port the cart came in by (it travels the
 * opposite way, out of that edge's neighbour). Each other port is classed relative to the travel direction: straight on, left, right.
 *
 * @param {number[]} ports - ports of the piece
 * @param {number} entry - port the cart entered by
 * @param {-1|0|1} wish - -1 left, 1 right, 0 none (use `state`)
 * @param {object} piece - for `state` and `missing` of a tee
 * @returns {number} the exit port
 *
 * @example chooseExit([1, 2, 3], 3, 1, {kind: "tee", state: 0, missing: 0}) // 2 (heading east, right is south)
 * @example chooseExit([1, 2, 3], 3, 0, {kind: "tee", state: 0, missing: 0}) // 1 (straight on)
 * @example chooseExit([1, 2, 3], 1, 0, {kind: "tee", state: 1, missing: 0}) // 2 (heading west, state 1 turns off)
 */
export function chooseExit(ports, entry, wish, piece) {
  const heading = opposite(entry), exits = ports.filter(p => p !== entry);
  if (exits.length === 1) return exits[0];
  const rel = p => (p - heading + 4) % 4; // 0 straight on, 1 right, 3 left
  const straight = exits.find(p => rel(p) === 0), right = exits.find(p => rel(p) === 1), left = exits.find(p => rel(p) === 3);
  if (wish > 0 && right !== undefined) return right;
  if (wish < 0 && left !== undefined) return left;
  if (wish !== 0) return straight ?? (wish > 0 ? left : right) ?? exits[0];
  if (piece.kind === "cross") return straight;
  if (straight === undefined) return piece.state === 1 ? left ?? right : right ?? left; // entering by the stem: the state picks the arm
  const turn = right ?? left; // state 1 throws the switch: a cart with no wish leaves by the side branch
  return piece.state === 1 && turn !== undefined ? turn : straight;
}
