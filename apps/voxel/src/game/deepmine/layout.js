/**
 * Deep Mine: the geometry of one site as pure functions of the surface level S (owner msg 319: "these mine shafts that have the mine cart are so two-dimensional, no depth ...
 * you go deeper and deeper and see different things ... when I'm riding these mine carts, they need to be able to go up and down").
 *
 * Local frame: (x, z) offsets from the middle of the main shaft (+x east, +z south); y is absolute, S is the ground level of the pad. The one cage shaft is at the origin and its
 * landing doors face west. Everything lies west of it:
 *
 *   surface   the headframe over the cage shaft, a yard line (rails) from the cage west along z = 0 to a tipple on the slope's top, the assay office (the buyer) and lamp room on the
 *             north side of the yard, the fan house over the ventilation shaft.
 *   levels    N levels STEP blocks apart (the number follows the height of the ground, 4 to 6): each has a station hall in front of the cage, a main drift west along z = 0 with a passing
 *             loop and a siding, and a stope (a worked-out room with its working face) reached by a crosscut north. Each level is dressed after its depth (themes.js).
 *   slope     a rope-hauled incline along z = SLOPE_Z from the tipple on the surface down to level 2, with a landing at level 1 and at level 2; a connector drift runs north from each
 *             landing to the level's main drift. The cage and the slope make a circle: ride the slope down, roll into the cage at level 2, ride it up.
 *   vent      a ventilation shaft with a ladder from the lowest level to a fan house at the surface; each level reaches it by a crosscut north of its hall behind an air door.
 */
import {hash3, rand01} from "../noise.js";
import {pieceKeys} from "../rails/route.js";

/** Blocks between two levels (a hall is HALL_AIR high: that leaves two blocks of rock between a hall and the floor of the level above). */
export const STEP = 8;
/** Air height of a hall and of a drift, and blocks of sump under the lowest floor. */
export const HALL_AIR = 5, DRIFT_AIR = 4, SUMP = 5;
/** Most levels a site has (a deeper theme list would need more themes: themes.js has six), and the fewest (the incline reaches level 2 and the deep themes begin at level 4). */
export const MAX_LEVELS = 6, MIN_LEVELS = 4;
/** Ground level a site needs for the fewest levels: the floor of level MIN_LEVELS, its sump and a floor of rock under it. */
export const MIN_GROUND = STEP * MIN_LEVELS + SUMP + 6;

/** Pure function. How many levels a site on ground level S has. @example levelCount(60) // 6 */
export const levelCount = S => Math.max(0, Math.min(MAX_LEVELS, Math.floor((S - SUMP - 6) / STEP)));
/** Pure function. The floor y of level i (1 is the first below the surface). @example floorOf(80, 2) // 64 */
export const floorOf = (S, i) => S - STEP * i;

/** The cage: its frame turns so the landing doors face west (elevator/shaft.js drawShaft: cab middle across `cu`, back row `vBack`). The front wall is at x = GATE_X. */
export const LIFT = {rot: 3, cu: 0, vBack: 0};
export const GATE_X = -2;
/** The cart row of every level and of the yard: the rails run along z = 0. The first rail cell west of the cage gate. */
export const LINE_Z = 0, FIRST_X = GATE_X - 1;
/** The station hall of a level (x range, half width in z). */
export const HALL = {x0: -12, x1: FIRST_X, half: 4};
/** The passing loop: the two tee x, how far the loop runs south of the drift, and its chamber (x range, z range). */
export const LOOP = {xa: -16, xb: -22, depth: 3};
/** The siding spur and the stope's crosscut: tee x, rail cells north of the drift, and the stope room (x range, z range) with the face at its north wall. */
export const SIDING = {x: -30, length: 4};
export const STOPE = {x: -34, crosscut: 7, room: {x0: -42, x1: -26, z0: -16, z1: -8}, face: 15};
/** Where the slope runs (z), the x of its two landings' tees (level 1 and level 2), the length of a landing's flat cells each side of its tee, the portal's x (the slope's top) and the foot's buffer. */
export const SLOPE = {z: 11, tee: [-38, -26], flat: 2, portal: -49, footLength: 3};
/** The ventilation shaft: centre (x, z) of the ladder column, the crosscut's z range from the hall's north wall, and the air door's z. */
export const VENT = {x: -8, z: -13, doorZ: -7};
/** The fewest cells a drift may end: the main drift's last cell by level kind (levels with the slope's connector run further to reach it). */
const END = {connected: -42, plain: -38};

/** Salt of the layout hashes. */
const SALT = 9707;

/** Pure function. Whether a level has the slope's connector (levels 1 and 2). */
export const connected = i => i <= 2;
/** Pure function. The x where the main drift of level i ends (its last rail cell). @example driftEnd(1) // -42 */
export const driftEnd = i => connected(i) ? END.connected : END.plain;

/**
 * Pure function. How far the stope's face is, with a little change from site to site so the faces do not all stand on one line.
 *
 * @param {number} seed @param {number} cx @param {number} cz @param {number} level
 * @returns {number} cells north of the drift the line runs (the last rail cell)
 * @example STOPE.face - 2 <= faceDepth(1, 0, 0, 1) // true
 */
export const faceDepth = (seed, cx, cz, level) => STOPE.face - Math.floor(rand01(hash3(seed + SALT, cx, cz, level)) * 3);

/**
 * Pure function. A rail line: cells [x, z], the rail height of each cell, the tees' side branches (index -> direction), and what the line is.
 *
 * @param {string} name @param {number[][]} path @param {number[]} heights @param {object} [o]
 * @returns {{name: string, path: number[][], heights: number[], joins: Map<number, number>, special: Map<number, string>, skip: number[], haul: boolean, keys: string[]}}
 */
function line(name, path, heights, {joins = new Map(), special = new Map(), skip = [], haul = false} = {}) {
  const keys = pieceKeys(path, heights, {joins, special}).map(k => haul ? k.replace("track_up_", "track_haul_") : k);
  return {name, path, heights, joins, special, skip, haul, keys};
}

/** Pure function. A straight run of cells along x from `a` to `b` at row z (a and b included, a toward b). @example run(-3, -5, 0) // [[-3, 0], [-4, 0], [-5, 0]] */
export const run = (a, b, z) => Array.from({length: Math.abs(b - a) + 1}, (_, k) => [a + Math.sign(b - a) * k, z]);
/** Pure function. A straight run along z from `a` to `b` at column x. @example runZ(0, 2, -4) // [[-4, 0], [-4, 1], [-4, 2]] */
export const runZ = (a, b, x) => Array.from({length: Math.abs(b - a) + 1}, (_, k) => [x, a + Math.sign(b - a) * k]);

/**
 * Pure function. The slope and the yard as one line: from the foot of the slope west and up to the portal, north up the tipple's side, and east along the yard to the cage gate.
 * The rail height of a slope cell falls one block per cell going east; a tee at each landing leads north to the level's connector. The slope's cells are haul rails.
 *
 * @param {number} S - ground level
 * @returns {object} a rail line (see `line`)
 * @example slopeLine(60).heights[0] // 45 (the foot: level 2's rail)
 * @example slopeLine(60).keys[0] // "track_x"
 */
export function slopeLine(S) {
  const {z, tee, flat, portal, footLength} = SLOPE, foot = tee[1] + footLength, y2 = floorOf(S, 2) + 1, y1 = floorOf(S, 1) + 1, top = S + 1;
  const heightAt = x => x >= tee[1] - flat ? y2 : x >= tee[1] - flat - STEP ? y2 + (tee[1] - flat - x) : x >= tee[0] - flat ? y1 : x >= tee[0] - flat - STEP ? y1 + (tee[0] - flat - x) : top;
  const cells = [...run(foot, portal, z).map(([x, zz]) => [x, zz, heightAt(x)]), ...runZ(z - 1, LINE_Z + 1, portal).map(([x, zz]) => [x, zz, top]), ...run(portal, FIRST_X, LINE_Z).map(([x, zz]) => [x, zz, top])];
  const path = cells.map(c => [c[0], c[1]]), heights = cells.map(c => c[2]), joins = new Map(tee.map(x => [path.findIndex(c => c[0] === x && c[1] === z), 0]));
  return line("slope", path, heights, {joins, haul: true});
}

/**
 * Pure function. The rail lines of level i: the main drift from the cage west, the passing loop, the siding, the stope's line, and (levels 1 and 2) the connector from the slope.
 *
 * @param {number} S @param {number} i - level 1..N @param {number} [faceNorth] - cells north of the drift the stope's line runs
 * @returns {object[]} rail lines
 * @example railsOf(60, 3).map(l => l.name).join() // "main,loop,siding,stope"
 */
export function railsOf(S, i, faceNorth = STOPE.face) {
  const y = floorOf(S, i) + 1, flat = path => path.map(() => y), joins = new Map(), main = run(FIRST_X, driftEnd(i), LINE_Z), at = x => main.findIndex(c => c[0] === x);
  joins.set(at(LOOP.xa), 2); joins.set(at(LOOP.xb), 2); joins.set(at(SIDING.x), 0); joins.set(at(STOPE.x), 0);
  if (connected(i)) joins.set(at(SLOPE.tee[i - 1]), 2);
  const loop = [[LOOP.xa, LINE_Z], ...runZ(LINE_Z + 1, LOOP.depth, LOOP.xa), ...run(LOOP.xa - 1, LOOP.xb + 1, LOOP.depth), ...runZ(LOOP.depth, LINE_Z + 1, LOOP.xb), [LOOP.xb, LINE_Z]];
  const siding = runZ(LINE_Z, LINE_Z - SIDING.length, SIDING.x), stope = runZ(LINE_Z, LINE_Z - faceNorth, STOPE.x);
  const out = [
    line("main", main, flat(main), {joins}),
    line("loop", loop, flat(loop), {skip: [0, loop.length - 1]}),
    line("siding", siding, flat(siding), {skip: [0]}),
    line("stope", stope, flat(stope), {skip: [0]}),
  ];
  if (connected(i)) { const x = SLOPE.tee[i - 1], conn = runZ(SLOPE.z, LINE_Z, x); out.push(line("connector", conn, flat(conn), {skip: [0, conn.length - 1]})); }
  return out;
}

/**
 * Pure function. The rails of the whole site: the slope-and-yard line and the lines of every level, with the level of each (0 for the surface).
 *
 * @param {number} S @param {number} N - levels @param {(level: number) => number} [faceOf] - cells north of the drift the stope's line runs, by level
 * @returns {Array<object>} rail lines with a `level` field
 */
export function allRails(S, N, faceOf = () => STOPE.face) {
  return [{...slopeLine(S), level: 0}, ...Array.from({length: N}, (_, k) => railsOf(S, k + 1, faceOf(k + 1)).map(l => ({...l, level: k + 1}))).flat()];
}

/**
 * Pure function. The cells [x, y, z] (block y of the rail) of a line from index `from` to `to`, for the cart props and the tests.
 *
 * @example cellsOf({path: [[1, 2], [2, 2]], heights: [5, 6]}) // [[1, 5, 2], [2, 6, 2]]
 */
export const cellsOf = (l, from = 0, to = l.path.length - 1) => l.path.slice(from, to + 1).map(([x, z], k) => [x, l.heights[from + k], z]);

/** The x of the hall's ore bin (a station beside the drift in front of the cage), where the carts of the levels without the slope stop and tip. */
export const BIN_X = -7;
/** The z of the tipple's bin on the slope's north leg (x = SLOPE.portal), where the carts of the slope tip. */
export const TIPPLE_Z = 5;

/**
 * Pure function. The ore route of a level for its working gnome's cart: from the face down the stope's line to the main drift, then (levels without the slope) east to the hall's bin,
 * or (levels 1 and 2) along the main drift to the connector, down it to the slope, up the slope to the portal and north to the tipple. Cells [x, y, z], each next to the one before.
 *
 * @param {number} S @param {number} i @param {number} [faceNorth]
 * @returns {number[][]}
 * @example routeOf(60, 3)[0] // [-34, 37, -15] (the face)
 * @example routeOf(60, 3).at(-1)[0] // -7 (the bin)
 */
export function routeOf(S, i, faceNorth = STOPE.face) {
  const rails = railsOf(S, i, faceNorth), by = name => rails.find(l => l.name === name), face = cellsOf(by("stope")).reverse(), main = cellsOf(by("main"));
  const along = (lo, hi, east) => main.filter(c => c[0] >= lo && c[0] <= hi).sort((p, q) => east ? p[0] - q[0] : q[0] - p[0]);
  if (!connected(i)) return [...face, ...along(STOPE.x + 1, BIN_X, true)];
  const tx = SLOPE.tee[i - 1], slope = slopeLine(S), at = slope.path.findIndex(c => c[0] === tx && c[1] === SLOPE.z), end = slope.path.findIndex(c => c[0] === SLOPE.portal && c[1] === TIPPLE_Z);
  const drift = tx > STOPE.x ? along(STOPE.x + 1, tx, true) : along(tx, STOPE.x - 1, false), conn = cellsOf(by("connector")).reverse().slice(1, -1);
  return [...face, ...drift, ...conn, ...cellsOf(slope, at, end)];
}
