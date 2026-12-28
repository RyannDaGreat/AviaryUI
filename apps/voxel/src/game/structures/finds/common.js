/**
 * Shared helpers of the world-finds structures (wonders, vaults, working places): site checks, weighted picks, point-of-interest records
 * and the pieces every plan needs. A plan is {rect, parts: [{rect, draw(b)}], kind, ...}; `b` is the column builder from ../kit.js.
 */
import {SEA} from "../../constants.js";
import {BIOME} from "../../biomes.js";
import {hash3, rng} from "../../noise.js";
import {rectsOverlap} from "../kit.js";
import {nearestRoadPoint} from "../roads.js";
import {touchesGymSite} from "../gymsites.js";
import {touchesFixedSiteIn} from "../../universe/fixedboxes.js";

/** A site may not be closer than this to a road's centre line, besides the plan's own reach. */
export const ROAD_KEEP = 6;
/** Kinds of structure a find keeps clear of (earlier kinds in the natural list). */
export const FIND_BLOCKERS = ["village", "tower", "ruin", "bridge", "city", "town", "lshrine", "farm", "camp", "homestead", "keep", "mine", "lattice", "giantland"]; // keep, mine, lattice (biomes2): a lighthouse stood inside Vesper Keep

/**
 * Query. Ground samples on a centre plus rings of eight points: [{x, z}].
 *
 * @example groundPoints(0, 0, [10]).length // 9
 */
export const groundPoints = (x, z, rings) => [{x, z}, ...rings.flatMap(r => Array.from({length: 8}, (_, i) => ({x: Math.round(x + Math.cos(i * Math.PI / 4) * r), z: Math.round(z + Math.sin(i * Math.PI / 4) * r)})))];

/**
 * Query. Surface heights (y of the top ground block) at samples, with how wet and how steep the site is. Samples in a canyon or on a floating
 * island are reported as `bad`.
 *
 * @param {object} gen
 * @param {{x: number, z: number}[]} points
 * @returns {{ys: number[], wet: number, bad: boolean, biomes: Set<number>}} wet = share of samples whose ground is under the sea
 */
export function survey(gen, points) {
  const ys = [], biomes = new Set();
  let wet = 0, bad = false;
  for (const {x, z} of points) {
    const p = gen.profile(x, z), y = gen.surfaceY(x, z);
    ys.push(y); biomes.add(p.biome);
    if (y < SEA + 1) wet++;
    if (p.canF > 0 || p.isl || p.lm) bad = true;
  }
  return {ys, wet: wet / points.length, bad, biomes};
}

/** Pure function. Spread of a list of heights. @example spread([3, 9, 5]) // 6 */
export const spread = ys => Math.max(...ys) - Math.min(...ys);

/** Pure function. The median of heights (upper median). @example medianOf([5, 1, 9]) // 5 */
export const medianOf = ys => [...ys].sort((a, b) => a - b)[Math.floor(ys.length / 2)];

/** Biggest ring radius sampled by a default site, the height range allowed over it, and the blocks above the sea the lowest sample must stand. */
const DEFAULT_RING_MAX = 10, DEFAULT_RANGE = 12, DRY_MARGIN = 2;

/**
 * Query. The default ground check of a find: dry land (no bay, canyon or island) whose height varies little over a ring of the plan's size.
 *
 * @param {object} gen
 * @param {number} x @param {number} z - site middle
 * @param {number} reach - half size of the plan (the ring is this wide, up to DEFAULT_RING_MAX)
 * @param {number} [range] - the largest height spread allowed
 * @returns {{L: number}|null} the ground level at the middle (median of the samples), or null for a bad site
 */
export function dryFlatSite(gen, x, z, reach, range = DEFAULT_RANGE) {
  const {ys, bad, biomes} = survey(gen, groundPoints(x, z, [Math.min(DEFAULT_RING_MAX, reach)]));
  return bad || biomes.has(BIOME.BAY) || Math.min(...ys) < SEA + DRY_MARGIN || spread(ys) > range ? null : {L: medianOf(ys)};
}

/**
 * Pure function. Picks a key from [[key, weight], ...] by a float in [0, 1).
 *
 * @example pickWeighted([["a", 1], ["b", 3]], 0.5) // "b"
 * @example pickWeighted([["a", 1], ["b", 3]], 0.1) // "a"
 */
export function pickWeighted(pairs, r) {
  const total = pairs.reduce((s, [, w]) => s + w, 0);
  let acc = r * total;
  for (const [k, w] of pairs) { acc -= w; if (acc < 0) return k; }
  return pairs[pairs.length - 1][0];
}

/**
 * Pure function. Whether a plan really has a part in a rectangle. A plan's own rectangle can be much bigger than its parts (the lantern shrines
 * of one cell span the whole cell), so only the parts count.
 *
 * @example touchesParts({parts: [{rect: [0, 0, 4, 4]}]}, [10, 10, 12, 12]) // false
 * @example touchesParts({parts: [{rect: [0, 0, 4, 4]}]}, [3, 3, 12, 12]) // true
 * @example touchesParts({}, [0, 0, 1, 1]) // true (no parts listed: the plan's rectangle counts)
 */
export const touchesParts = (plan, rect) => !plan.parts || plan.parts.some(part => rectsOverlap(part.rect, rect));

/**
 * Query. Whether an earlier kind of structure, a road, a Buddy gym or a fixed site of the universe seed (a natural plan cannot see a forced request) is in the way of a rectangle.
 *
 * @param {(kind: string, rect: number[]) => object[]} near
 * @param {number[]} rect - [x0, z0, x1, z1]
 * @param {number} reach - half size of the site (for the road distance)
 * @param {number} x @param {number} z - site middle
 * @param {string[]} [extra] - more kinds to avoid
 * @param {number} seed - integer seed of the world (fixed sites exist in the universe seed only)
 */
export function blocked(near, rect, reach, x, z, extra = [], seed) {
  if (touchesGymSite(rect) || touchesFixedSiteIn(seed, rect) || [...FIND_BLOCKERS, ...extra].some(kind => near(kind, rect).some(plan => touchesParts(plan, rect)))) return true;
  const road = nearestRoadPoint(near("road", rect), x, z);
  return !!road && road.dist < reach + ROAD_KEEP;
}

/**
 * Query. The part that reports a point of interest (for the map and the rumour boards): a one cell part that drops a `poi` record.
 *
 * @param {number} x @param {number} y @param {number} z - world position
 * @param {string} type - "wonder", "crypt", "mine", ...
 * @param {string} name - display name
 */
export const poiPart = (x, y, z, type, name) => ({rect: [x, z, x, z], draw: b => b.prop("poi", x + 0.5, y, z + 0.5, {type, name})});

/** Pure function. A deterministic random generator for a place: `siteRng(seed, x, z, salt)() -> [0, 1)`. */
export const siteRng = (seed, x, z, salt) => rng(hash3(seed, x, z, salt));

/** Pure function. A rectangle of half size `reach` around (x, z). @example boxAround(10, 20, 5) // [5, 15, 15, 25] */
export const boxAround = (x, z, reach) => [x - reach, z - reach, x + reach, z + reach];

/**
 * Pure function. Whether an inclusive rectangle lies inside a cell of a grid (so a plan never leaks into a neighbour's cell).
 *
 * @example insideCell([10, 10, 20, 20], 0, 0, 32) // true
 * @example insideCell([10, 10, 40, 20], 0, 0, 32) // false
 */
export const insideCell = (rect, ix, iz, cell) => rect[0] >= ix * cell && rect[1] >= iz * cell && rect[2] < (ix + 1) * cell && rect[3] < (iz + 1) * cell;

/**
 * Command. Drops a farmer record: a gnome who walks a round over crop cells, picks them (the crop block goes and grows back), and carries
 * bundles to a stack. All positions are local (u, v) of the frame `f`; the record travels to finds/people.js (see farmerSteps there).
 *
 * @param {object} f - frame (kit.js makeFrame)
 * @param {number} L - ground level
 * @param {{home: number[], stack: number[], crops: number[][], tunic?: string}} o - home and stack spots [u, v]; crops [[u, v, y, blockId], ...]
 */
export function emitFarmer(f, L, {home, stack, crops, tunic}) {
  const at = ([u, v]) => [f.wx(u, v) + 0.5, f.wz(u, v) + 0.5];
  const wx = f.wx(home[0], home[1]), wz = f.wz(home[0], home[1]);
  f.prop("farmer", home[0], L + 1, home[1], {home: at(home), stack: at(stack), crops: crops.map(([u, v, y, id]) => [f.wx(u, v), y, f.wz(u, v), id]), tunic, phase: hash3(wx, 0, wz, 7633) % FARMER_PHASES});
}
/** Farmers of one place start at one of this many seconds into their round, so fields do not move in step. */
const FARMER_PHASES = 400;

export {BIOME, rectsOverlap};
