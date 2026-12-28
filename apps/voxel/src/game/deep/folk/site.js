/**
 * The camps of the cave folk, as the deep generator builds them (called from deep/decorate.js for every window that holds a nook with a camp: camps.js CAMPS).
 *
 * A camp starts at a floor cell (free air for a post over rock) where a hash says so (one in the nook's `oneIn` such cells) and where the ground is flat enough for its core: a post (two fence blocks and the camp's
 * lamp), a stall (two crates), a place for the trader to stand, and a place for a guard. Everything else is set where it fits and left out where it does not: a cot, a stool,
 * a barrel and a crate, two lanterns on chains from the roof, a short rail with a crate at its end, and a road (below). Nothing is built over a cell another decoration has taken.
 *
 * The road passes the camp along x or z (the one with more floor), ROAD_START cells from the post each way, and runs on to the edge of the column on both sides: mine rail on the floor where it is flat, a deck of bridge planks
 * (with the rail on it) over a gap of up to BRIDGE_MAX cells, a lamp post every POST_EVERY cells, a crate where each end is. The generator builds one 16 by 16 column at a time and a column
 * cannot know what its neighbour holds, so a road stops at its column's edge: it points the way out of the camp, it does not join another camp (the escort, escort.js, walks that way).
 * The camp also reports its people as spawn records (the trader with its `folk_<role>` shop, two guards): see deep/index.js, mobs.js.
 *
 * Like the nooks (deep/biomes/nooks.js), a camp is a pure function of the seed and the cells of its window (decorate.js slab independence): nothing reaches
 * farther than CAMP_REACH cells from its post and everything stays inside the column.
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {hash3, rand01} from "../../noise.js";
import {CAMPS, siteId} from "./camps.js";
import {ERA_QUIET} from "../../world/era.js";
import {areaLevel, stands, crowdSize, guardCount, CROWD} from "../../world/crowd.js";

/** Hash salt of a camp's roll (decorate.js has 6101 to 6107, nooks.js 9411 to 9417, the other biomes 9211 and 9307). */
const SALT = 9431, SALT_CROWD = 9433;
/** The farthest a camp part reaches from its post (cells), so a camp fits in a window's padding (DEEP_PAD, 32) and in the column margin: the rail runs 5 cells, a guard stands 3 away. */
export const CAMP_REACH = 5;
/** Free air above the floor that a post, a stall, a person and a plain prop need (cells). */
const POST_HEIGHT = 3, PERSON_HEIGHT = 2, PROP_HEIGHT = 1;
/** Chains of a hanging lantern: the roof must be this far above the floor at most, and the lantern hangs this far above the floor. */
const ROOF_REACH = 10, LANTERN_HEIGHT = 2;
/** Cells the rail stub runs from its end crate, and which way (-x). */
const RAIL_LENGTH = 4;
/** The road: the two axes it may run along [dx, dz, rail block key], the cells between the post and its first rail, the least cells that make a road side, the widest gap a deck spans, and the cells between lamp posts. */
const AXES = [[1, 0, "mine_rail_x"], [0, 1, "mine_rail_z"]];
const ROAD_START = 4, ROAD_MIN = 4, BRIDGE_MAX = 3, POST_EVERY = 4;
/** Two camps keep at least this many cells apart (the camps of one window, in the order the loop meets them: the same in every window that holds both). */
const CAMP_GAP = 2 * CAMP_REACH;

/** The core of a camp: its post, the counter of its stall, where the trader stands. All three are needed. [dx, dz]. */
const POST = [0, 0], COUNTER = [[2, -1], [3, -1]], TRADER = [2, 0];
/** Places a guard may stand, in order; a camp needs at least one. */
const GUARDS = [[-2, 2], [1, 3], [-3, -1]];
/** Props set where they fit: [dx, dz, block key]. */
const PROPS = [[-2, -2, "cot"], [-2, 0, "stool_oak"], [-3, 2, "barrel"], [-2, 3, "crate"]];
/** Lanterns hung from the roof where it is near: [dx, dz]. */
const HANGING = [[3, 2], [-3, -2]];
/** Where the rail stub starts (its crate stands at the end, the rail runs away from it along -x): [dx, dz]. */
const RAIL_END = [-1, 3];

/**
 * The keys of every block a camp builds: its post, stall, props, hanging lanterns, rails and bridge deck, and the lamp of each camp (camps.js). Not part of any layer's palette: a camp is a
 * structure, like Undermere, and tests/deep.mjs lets these keys stand in a layer.
 */
export const CAMP_BLOCK_KEYS = [...new Set(["fence", "crate", "barrel", "chain", "hang_lantern", "bridge_plank", ...AXES.map(a => a[2]), ...PROPS.map(p => p[2]), ...Object.values(CAMPS).map(c => c.lamp)])];

/**
 * Pure function. Whether a floor cell starts a camp: its hash is under 1 in `oneIn`.
 *
 * @param {number} seed @param {number} wx @param {number} y @param {number} wz - world cell @param {number} oneIn
 * @returns {boolean}
 * @example startsCamp(1, 0, -300, 0, 1) // true (one in one)
 * @example Array.from({length: 20000}, (_, i) => startsCamp(7, i, -300, 3, 5000)).filter(Boolean).length < 20 // true (about 4)
 */
export const startsCamp = (seed, wx, y, wz, oneIn) => rand01(hash3(seed + SALT, wx, y, wz)) < 1 / oneIn;

/**
 * Query. Whether a cell of the window is a free standing place `height` cells tall: inside the column margin, rock under it, free air in it, nothing of another decoration.
 *
 * @param {object} env - decorate.js env @param {number} x @param {number} y @param {number} z - window cell (y is a world height) @param {number} height
 * @returns {boolean}
 */
function standable(env, x, y, z, height) {
  if (x < 0 || z < 0 || x >= CS || z >= CS || env.code(x, y - 1, z) < ROCK_CODE) return false;
  for (let k = 0; k < height; k++) if (env.code(x, y + k, z) !== AIR_CODE || env.w[colIndex(x, y + k - env.wy0, z)] !== 0) return false;
  return true;
}

/** How far (cells) a part of the camp may stand above or below the post's floor: the floors of a nook are rough, a camp sits on a slope. */
const STEP = 1;

/**
 * Query. The height at which a part of the camp can stand at a column: the post's own height first, then a step up, then a step down.
 *
 * @param {object} env @param {number} x @param {number} y - the post's floor cell @param {number} z @param {number} height
 * @returns {number|null} the floor cell's height, or null when nothing fits
 */
function groundAt(env, x, y, z, height) {
  for (const dy of [0, 1, -1].slice(0, 2 * STEP + 1)) if (standable(env, x, y + dy, z, height)) return y + dy;
  return null;
}

/** The shape mask codes of deep/shape.js (a biome module may not import that file: nooks.js and kit.js hold the same two numbers; tests/folk_site.mjs checks them). */
const AIR_CODE = 0, ROCK_CODE = 3;

/** Command. Writes a block into a free cell of the window. */
function set(env, x, y, z, id) { env.w[colIndex(x, y - env.wy0, z)] = id; }

/**
 * Command. A lantern on a chain: the chain hangs from the roof down to just over LANTERN_HEIGHT, the lantern at its end. Only where the roof is within ROOF_REACH and the
 * whole strand is free air. Returns whether it hung.
 *
 * @param {object} env @param {number} x @param {number} y @param {number} z - the floor cell under the strand
 */
function hangLantern(env, x, y, z) {
  let roof = y + LANTERN_HEIGHT + 1;
  while (roof <= y + ROOF_REACH && env.code(x, roof, z) === AIR_CODE) roof++;
  if (roof > y + ROOF_REACH || env.code(x, roof, z) < ROCK_CODE) return false;
  for (let c = y + LANTERN_HEIGHT; c < roof; c++) if (env.w[colIndex(x, c - env.wy0, z)] !== 0) return false;
  for (let c = y + LANTERN_HEIGHT + 1; c < roof; c++) set(env, x, c, z, ID.chain);
  set(env, x, y + LANTERN_HEIGHT, z, ID.hang_lantern);
  return true;
}

/**
 * Command. Tries to build the camp of `nook` whose post stands at the floor cell (x, y, z): the core must fit, then the rest is set where it fits.
 *
 * @param {object} env @param {number} x @param {number} y @param {number} z - the post's floor cell (window x and z, world y)
 * @param {string} nook - a key of CAMPS
 * @returns {{post: number[], trader: number[], guards: number[][]}|null} the cells of the camp's people (window x, world y, window z), or null when it did not fit
 */
export function buildCamp(env, x, y, z, nook) {
  const camp = CAMPS[nook], lamp = ID[camp.lamp], ground = ([dx, dz], h) => groundAt(env, x + dx, y, z + dz, h);
  const post = ground(POST, POST_HEIGHT), counter = COUNTER.map(c => ground(c, PROP_HEIGHT)), trader = ground(TRADER, PERSON_HEIGHT);
  if (post !== y || counter.includes(null) || trader === null) return null;
  const guards = GUARDS.map(g => [g, ground(g, PERSON_HEIGHT)]).filter(([, gy]) => gy !== null);
  if (!guards.length) return null;
  set(env, x, y, z, ID.fence); set(env, x, y + 1, z, ID.fence); set(env, x, y + 2, z, lamp);
  COUNTER.forEach(([dx, dz], i) => set(env, x + dx, counter[i], z + dz, i === 0 ? ID.crate : ID.barrel));
  for (const [dx, dz, key] of PROPS) { const py = ground([dx, dz], PROP_HEIGHT); if (py !== null) set(env, x + dx, py, z + dz, ID[key]); }
  for (const [dx, dz] of HANGING) hangLantern(env, x + dx, y, z + dz);
  buildRail(env, x, y, z);
  buildRoad(env, x, y, z, lamp);
  return {post: [x, y, z], trader: [x + TRADER[0], trader, z + TRADER[1]], guards: guards.slice(0, 2).map(([[dx, dz], gy]) => [x + dx, gy, z + dz])};
}

/**
 * Query. Whether a deck of planks can span the cell at floor level y: nothing but free air at the plank's cell, the walking cell and the head room, in the window and clear of other decorations.
 *
 * @param {object} env @param {number} x @param {number} z @param {number} y - the floor cell (the plank takes the cell under it)
 * @returns {boolean}
 */
function deckable(env, x, z, y) {
  if (x < 0 || z < 0 || x >= CS || z >= CS) return false;
  for (let k = -1; k < PERSON_HEIGHT; k++) if (env.code(x, y + k, z) !== AIR_CODE || env.w[colIndex(x, y + k - env.wy0, z)] !== 0) return false;
  return true;
}

/**
 * Query. The road from a camp along one axis: the cells it covers in order, each with its floor height and whether it is a deck. It follows the floor (a step of one up or down a cell)
 * and spans a gap with a deck at the level it stands at; it ends at the column's edge, at a gap too wide, or at a wall.
 *
 * @param {object} env @param {number} x @param {number} y @param {number} z - the post's floor cell @param {number[]} axis - [dx, dz, rail key]
 * @returns {{cx: number, cz: number, y: number, deck: boolean}[]}
 */
export function planRoad(env, x, y, z, [dx, dz]) {
  const cells = [], at = n => [x + dx * n, z + dz * n];
  let level = y, i = ROAD_START;
  for (;;) {
    const [cx, cz] = at(i);
    if (cx < 0 || cz < 0 || cx >= CS || cz >= CS) return cells;
    const gy = groundAt(env, cx, level, cz, PERSON_HEIGHT);
    if (gy !== null) { cells.push({cx, cz, y: gy, deck: false}); level = gy; i++; continue; }
    let span = 0;
    for (let n = 1; n <= BRIDGE_MAX && !span; n++) {
      if (!deckable(env, ...at(i + n - 1), level)) break;
      const [bx, bz] = at(i + n);
      if (groundAt(env, bx, level, bz, PERSON_HEIGHT) !== null) span = n;
    }
    if (!span) return cells;
    for (let k = 0; k < span; k++) { const [dxk, dzk] = at(i + k); cells.push({cx: dxk, cz: dzk, y: level, deck: true}); }
    i += span;
  }
}

/**
 * Command. Builds the camp's road: along the axis whose two sides together have more cells (x when equal), each side that has at least ROAD_MIN cells.
 *
 * @param {object} env @param {number} x @param {number} y @param {number} z - the post's floor cell @param {number} lamp - the camp's lamp block id
 * @returns {number} how many cells the road has (0 when there is none)
 */
export function buildRoad(env, x, y, z, lamp) {
  const sides = AXES.map(([dx, dz, key]) => [[dx, dz, key], [-dx, -dz, key]].map(axis => ({axis, plan: planRoad(env, x, y, z, axis)})));
  const best = sides.reduce((a, b) => (b[0].plan.length + b[1].plan.length > a[0].plan.length + a[1].plan.length ? b : a));
  return best.reduce((total, {axis, plan}) => total + (plan.length >= ROAD_MIN ? layRoad(env, plan, axis, lamp) : 0), 0);
}

/** Command. Lays one side of a road: rail on the floor, planks under it over a gap, a lamp post at the side every POST_EVERY cells, a crate at the end. Returns the cells laid. */
function layRoad(env, best, [dx, dz, key], lamp) {
  best.forEach(({cx, cz, y: gy, deck}, k) => {
    if (deck) set(env, cx, gy - 1, cz, ID.bridge_plank);
    set(env, cx, gy, cz, k === best.length - 1 ? ID.crate : ID[key]);
    if (k % POST_EVERY !== POST_EVERY - 1 || deck || k === best.length - 1) return;
    for (const side of [1, -1]) {
      const px = cx + dz * side, pz = cz + dx * side, py = groundAt(env, px, gy, pz, POST_HEIGHT);
      if (py === null) continue;
      set(env, px, py, pz, ID.fence); set(env, px, py + 1, pz, ID.fence); set(env, px, py + 2, pz, lamp);
      break;
    }
  });
  return best.length;
}

/** Command. A short mine rail along -x that ends in a crate (the camp's ore cart stands somewhere else): only where every cell is free floor. */
function buildRail(env, x, y, z) {
  const ex = x + RAIL_END[0], ez = z + RAIL_END[1];
  for (let k = 0; k <= RAIL_LENGTH; k++) if (!standable(env, ex - k, y, ez, PROP_HEIGHT)) return;
  set(env, ex, y, ez, ID.crate);
  for (let k = 1; k <= RAIL_LENGTH; k++) set(env, ex - k, y, ez, ID.mine_rail_x);
}

/**
 * Query. The cells where extra gnomes of a camp can stand, in a scattered but fixed order: free standing cells (head room, nothing built) within CAMP_REACH of the post that no person of the camp holds.
 * Their number is the only limit of a gathering's size (a gnome needs a cell of its own: two in one cell never separate, mobs.js).
 *
 * @param {object} env @param {number[]} post - [x, y, z] window cell of the post @param {number[][]} taken - cells [x, y, z] the trader and guards hold
 * @returns {number[][]} [x, y, z] window cells (y a world height)
 */
function gatherCells(env, [x, y, z], taken) {
  const cells = [];
  for (let dz = -CAMP_REACH; dz <= CAMP_REACH; dz++) for (let dx = -CAMP_REACH; dx <= CAMP_REACH; dx++) {
    const gy = groundAt(env, x + dx, y, z + dz, PERSON_HEIGHT);
    if (gy !== null && !(dx === 0 && dz === 0) && !taken.some(t => t[0] === x + dx && t[1] === gy && t[2] === z + dz)) cells.push([x + dx, gy, z + dz]);
  }
  return cells.sort((a, b) => hash3(env.seed + SALT_CROWD, a[0], a[1], a[2]) - hash3(env.seed + SALT_CROWD, b[0], b[1], b[2]));
}

/**
 * Command. Builds the camps of one nook in a window: every floor cell of the nook whose hash starts a camp, kept CAMP_REACH cells from the column edge. Pushes the camp's
 * people into `env.spawns` as gnome spawn records (world x, y, z).
 *
 * @param {object} env - decorate.js env, with `spawns` @param {object} biome - a record of BIOMES that has a camp (camps.js CAMPS)
 */
export function growCamps(env, biome) {
  const camp = CAMPS[biome.id], {seed, x0, z0} = env, lo = CAMP_REACH, hi = CS - CAMP_REACH;
  env.camps ??= [];
  for (let z = lo; z < hi; z++) for (let x = lo; x < hi; x++) for (let y = env.wy0 + 2; y < env.wy1 - ROOF_REACH; y++) {
    if (!standable(env, x, y, z, POST_HEIGHT) || env.biome(x, y, z) !== biome || (biome.campCell && !biome.campCell(env, {x, y, z})) || !startsCamp(seed, x0 + x, y, z0 + z, camp.oneIn)) continue;
    const quiet = env.era >= ERA_QUIET; // era 6: whole areas have no camps, others a few, others many (world/crowd.js)
    if (quiet && !stands(seed, biome.id, x0 + x, z0 + z)) continue;
    if (env.camps.some(c => Math.abs(c[0] - x) < CAMP_GAP && Math.abs(c[1] - y) < CAMP_GAP && Math.abs(c[2] - z) < CAMP_GAP)) continue;
    const built = buildCamp(env, x, y, z, biome.id);
    if (!built) continue;
    env.camps.push([x, y, z]);
    const id = siteId(x0 + x, y, z0 + z), world = ([cx, cy, cz]) => [x0 + cx, cy, z0 + cz];
    const person = (cell, extra) => { const [wx, wy, wz] = world(cell); return {kind: "gnome", x: wx, y: wy, z: wz, folk: {id, nook: biome.id}, ...extra}; };
    const level = quiet ? areaLevel(seed, biome.id, x0 + x, z0 + z) : CROWD, roll = rand01(hash3(seed + SALT_CROWD, x0 + x, y, z0 + z)), guards = quiet ? built.guards.slice(0, guardCount(level, roll)) : built.guards;
    env.spawns.push(person(built.trader, {shop: `folk_${camp.role}`}), ...guards.map(g => person(g, {guard: true})));
    if (!quiet) continue;
    const extra = crowdSize(level, rand01(hash3(seed + SALT_CROWD + 1, x0 + x, y, z0 + z))); // a gathering: mostly none, rarely a crowd; plain gnomes with no shop and no post
    env.spawns.push(...gatherCells(env, [x, y, z], [built.trader, ...built.guards]).slice(0, extra).map(cell => person(cell)));
  }
}
