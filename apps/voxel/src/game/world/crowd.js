/**
 * How many gnomes live where (era 6, world/era.js ERA_QUIET). Before this, every cave camp and every village house had its people everywhere, so a world felt crowded
 * with gnomes. Now the world is cut into AREAS (about AREA_WAVELENGTH blocks across). Each area draws one LEVEL from three: NONE (no gnomes: peace and quiet),
 * SMALL (a few camps, one or two gnomes each, now and then a handful) or CROWD (camps all over, and a camp may be a big gathering with a long tail: mostly a handful, rarely dozens).
 * No biome is always empty and no biome is always full: a biome only shifts the odds of the three (ODDS). Inside an area, POCKETS (about POCKET_WAVELENGTH blocks)
 * decide which camps stand, so camps come in patches and never as an even sprinkle.
 *
 * Everything is a pure function of the seed and the place (same world, same gnomes) and nothing here reads a block, so every planner and worker can ask.
 */
import {makeNoise, fbm2} from "../noise.js";

/** The three levels of an area. */
export const NONE = 0, SMALL = 1, CROWD = 2;
/** Blocks across one area and one pocket (the wavelength of the noise that draws each; features are about half a wavelength). */
export const AREA_WAVELENGTH = 400, POCKET_WAVELENGTH = 90;
/** Noise octaves of the fields (more octaves make ragged edges; two keep the patches round). */
const OCTAVES = 2;
/**
 * Technical reason for the sample count: a field turns a noise value into its rank among SAMPLES values of the same noise, so the answer is uniform on 0..1 whatever the noise's
 * own spread is (simplex noise is bell shaped: "the top 40 percent" cannot be a plain threshold). The samples lie SAMPLE_STEP wavelengths apart on a square of SAMPLE_SIDE.
 * 4096 samples put the rank error under 2 percent, which no player can see.
 */
const SAMPLE_SIDE = 64, SAMPLE_STEP = 0.7;

/**
 * Odds of an area's level by the biome the camp or village belongs to: [none, small, crowd], each above zero (no biome is always empty or always full) and adding to 1.
 * The default is mostly quiet. The crystal halls and the magma shore keep a high chance of a crowd (they are good places for gnomes), the rare camps (a few per world)
 * are given higher odds of a crowd so that a seed still has some of each. Owner R197: "Crystal area is really cool WITH gnomes! Just I want a chance there will be, and chance of small, and a chance of None."
 */
export const ODDS = {
  default: [0.45, 0.40, 0.15],
  crystal_geode_hall: [0.25, 0.35, 0.40],
  magma_chamber: [0.30, 0.40, 0.30],
  rime_hollows: [0.35, 0.40, 0.25],
  flooded_cathedral: [0.35, 0.40, 0.25],
  fossil_gallery: [0.10, 0.30, 0.60],
  buried_halls: [0.10, 0.30, 0.60],
  root_caverns: [0.10, 0.30, 0.60],
  clockwork_ruins: [0.10, 0.30, 0.60],
  village: [0.25, 0.45, 0.30],
};

/** Share of the pockets of an area that hold a camp (or a house with a resident), by level. A camp the old rules would have built stands only in such a pocket (in a CROWD area every pocket holds all of them). */
export const PICK = [0, 0.4, 1];
/** The tail of the gathering size by level: size n has chance about (n + 1) to the power -TAIL (a Pareto tail), so a lower number means bigger crowds. SMALL: mostly none, a few have one or two. CROWD: about 4 in 10 have some, one in 30 has ten or more. */
export const TAIL = [Infinity, 2.5, 1.4];

const fields = new Map();

/**
 * Near-pure function (fills a cache per seed and salt). The uniform field of a seed: (x, z) -> rank in [0, 1) of a smooth noise value, features about `wavelength / 2` blocks wide.
 *
 * @param {number|string} seed @param {string} salt - different salts are different fields @param {number} wavelength
 * @returns {(x: number, z: number) => number}
 * @example uniformField(1, "area", 400)(10, 20) // 0.37 (some number from 0 up to 1, always the same for these arguments)
 */
export function uniformField(seed, salt, wavelength) {
  const key = `${seed}:${salt}:${wavelength}`;
  let f = fields.get(key);
  if (f) return f;
  const n = makeNoise(seed, `crowd_${salt}`).n2, at = (x, z) => fbm2(n, x / wavelength, z / wavelength, OCTAVES), samples = new Float64Array(SAMPLE_SIDE * SAMPLE_SIDE);
  for (let j = 0; j < SAMPLE_SIDE; j++) for (let i = 0; i < SAMPLE_SIDE; i++) samples[j * SAMPLE_SIDE + i] = at((i - SAMPLE_SIDE / 2) * wavelength * SAMPLE_STEP, (j - SAMPLE_SIDE / 2) * wavelength * SAMPLE_STEP);
  samples.sort();
  f = (x, z) => {
    const v = at(x, z);
    let lo = 0, hi = samples.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (samples[mid] < v) lo = mid + 1; else hi = mid; }
    return lo / samples.length;
  };
  fields.set(key, f);
  return f;
}

/**
 * Near-pure function (fills the field cache). The level of the area at (x, z) for a biome's odds: NONE, SMALL or CROWD.
 *
 * @param {number|string} seed @param {string} biome - a key of ODDS (anything else takes the default) @param {number} x @param {number} z
 * @returns {number} NONE (0), SMALL (1) or CROWD (2)
 * @example areaLevel(7, "crystal_geode_hall", 100, -300) // 1 (a few gnomes here; the same every time for this seed)
 */
export function areaLevel(seed, biome, x, z) {
  const [none, small] = ODDS[biome] ?? ODDS.default, u = uniformField(seed, "area", AREA_WAVELENGTH)(x, z);
  return u < none ? NONE : u < none + small ? SMALL : CROWD;
}

/**
 * Near-pure function. Whether a camp (or a house's resident) the old rules would have built at (x, z) stands: the area is not NONE and the pocket there is one of the PICK share.
 *
 * @param {number|string} seed @param {string} biome @param {number} x @param {number} z
 * @returns {boolean}
 * @example typeof stands(7, "village", 0, 0) // "boolean"
 */
export function stands(seed, biome, x, z) {
  const level = areaLevel(seed, biome, x, z);
  return level !== NONE && uniformField(seed, "pocket", POCKET_WAVELENGTH)(x, z) < PICK[level];
}

/**
 * Pure function. How many of a camp's guards stand (the camp itself, with its trader, always stands): in a SMALL area a camp is often just its trader, in a CROWD area both guards stand as before.
 * `u` is a uniform number in [0, 1) from the camp's hash.
 *
 * @param {number} level - NONE, SMALL or CROWD @param {number} u
 * @returns {number} 0, 1 or 2
 * @example guardCount(CROWD, 0.5) // 2
 * @example guardCount(SMALL, 0.3) // 0
 * @example guardCount(SMALL, 0.7) // 1
 * @example guardCount(SMALL, 0.95) // 2
 */
export const guardCount = (level, u) => level === CROWD ? 2 : u < 0.6 ? 0 : u < 0.9 ? 1 : 2;

/**
 * Pure function. How many extra gnomes gather at a camp: a heavy tail, so most camps have none, a few have a handful and rarely there is a big crowd.
 * `u` is a uniform number in [0, 1) from the camp's hash. The result is the whole number n with chance (n + 1) to the power -TAIL of being n or more; it has NO upper bound
 * of its own: the camp places as many as it finds free standing cells (deep/folk/site.js), which is the only real limit.
 *
 * @param {number} level - NONE, SMALL or CROWD @param {number} u
 * @returns {number}
 * @example crowdSize(CROWD, 0.5) // 0 (half of the camps have no extras)
 * @example crowdSize(CROWD, 0.95) // 7
 * @example crowdSize(SMALL, 0.95) // 2
 * @example crowdSize(NONE, 0.99) // 0
 */
export function crowdSize(level, u) {
  return level === NONE ? 0 : Math.floor(Math.pow(1 - u, -1 / TAIL[level]) - 1);
}

/** The fields of a plain ambient gnome's spawn record: where it stands and nothing else (no shop, post, camp, role or plan: those gnomes have a job in their place and always stand). */
const PLAIN_RECORD = new Set(["kind", "x", "y", "z", "flag"]); // flag: the place's flag (era 7, people/themes.js) says how the gnome dresses, not what it does

/**
 * Near-pure function. The spawn records of a surface column after the quiet rules: a plain gnome (a house's resident, a gnome standing about a square) stays only where a village's
 * pocket stands (`stands`), so a village is full, half full or empty by area and by pocket. Every other record, and the order, stays as it was.
 *
 * @param {number|string} seed @param {object[]} spawns - records {kind, x, y, z, ...}
 * @returns {object[]}
 * @example quietSpawns(1, [{kind: "cow", x: 0, y: 5, z: 0}]).length // 1
 * @example quietSpawns(1, [{kind: "gnome", x: 0, y: 5, z: 0, shop: "smith"}]).length // 1 (a shopkeeper always stands)
 */
export function quietSpawns(seed, spawns) {
  return spawns.filter(r => r.kind !== "gnome" || !Object.keys(r).every(k => PLAIN_RECORD.has(k)) || stands(seed, "village", r.x, r.z));
}
