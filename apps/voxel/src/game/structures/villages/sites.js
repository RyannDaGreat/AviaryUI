/**
 * Which land fits which village style. A probe reads the ground on a centre and three rings (25 points), and each style states the land it
 * can be built on (how rough, how wet, which biomes) and how much it is liked there. `chooseStyle` picks one style among those that fit,
 * by a hash of the place, so the choice is the same on every run and for every player.
 */
import {SEA} from "../../constants.js";
import {BIOME} from "../../biomes.js";
import {hash3} from "../../noise.js";

/** Ring radii of the probe, and points per ring. */
const PROBE_RINGS = [10, 20, 30], RING_POINTS = 8;
/** A probe point counts as water when the ground is under the sea or less than this above it. */
const SHORE_MARGIN = 2;
/** Salt of the style choice and of the acceptance roll. */
const CHOICE_SALT = 7321, ACCEPT_SALT = 7322;
/** Acceptance per unit of style weight: villages stay about as common as the quiet country wants (living-world plan C1). */
const ACCEPT_PER_WEIGHT = 0.035;

/**
 * Query. Reads the land around (x, z): heights on 25 points, the share of them under or at the water, the deepest and highest, and whether any point
 * is a canyon, a floating island or a landmark (which no village is built on).
 *
 * @param {object} gen - terrain generator
 * @param {number} x @param {number} z - centre
 * @returns {{biome: number, lo: number, hi: number, range: number, wetShare: number, bad: boolean, cold: boolean, ys: number[]}}
 */
export function probeSite(gen, x, z) {
  const ys = [], p0 = gen.profile(x, z);
  let wet = 0, bad = false, cold = !!p0.cold;
  const read = (px, pz) => {
    const p = gen.profile(px, pz), y = gen.surfaceY(px, pz);
    if (p.canF > 0 || p.isl || p.lm) bad = true;
    if (p.cold) cold = true;
    if (y < SEA + SHORE_MARGIN) wet++;
    ys.push(y);
  };
  read(x, z);
  for (const r of PROBE_RINGS) for (let i = 0; i < RING_POINTS; i++) { const a = i * 2 * Math.PI / RING_POINTS; read(Math.round(x + Math.cos(a) * r), Math.round(z + Math.sin(a) * r)); }
  const lo = Math.min(...ys), hi = Math.max(...ys);
  return {biome: p0.biome, season: p0.season, lo, hi, range: hi - lo, wetShare: wet / ys.length, bad, cold, ys};
}

const FLAT_BIOMES = [BIOME.FLATS, BIOME.SAVANNA, BIOME.NEEDLE, BIOME.WOODS, BIOME.MESA, BIOME.DUNES, BIOME.TAIGA, BIOME.BLOOM, BIOME.WEALD];
/** Liking of the styles that suit a season's land best: adobe tangles and walled markets in the desert, turf burrows in the snow. */
const DESERT_LIKING = 3, WINTER_LIKING = 3.5;
const NO_TERRACE = [BIOME.PEAKS, BIOME.BAY, BIOME.SINKHOLE, BIOME.CRATER, BIOME.OASIS, BIOME.DUNES, BIOME.MESA, BIOME.MOONSPORE];
const BURROW_BIOMES = [BIOME.WOODS, BIOME.WEALD, BIOME.DELL, BIOME.FLATS, BIOME.BLOOM, BIOME.GLADE, BIOME.HOLLOW, BIOME.TAIGA, BIOME.NEEDLE, BIOME.FROST];

/**
 * Style fit table: for each style a function of a probe that returns its weight on that land (0 when it cannot be built there).
 * Weights are relative likings; a style that suits only one kind of land weighs more there.
 */
export const FITS = {
  hamlet: p => (!p.bad && p.wetShare === 0 && p.range <= 16 && FLAT_BIOMES.includes(p.biome) && p.biome !== BIOME.DUNES && p.biome !== BIOME.MESA ? 2 : 0),
  market: p => (!p.bad && p.wetShare === 0 && p.range <= 12 && FLAT_BIOMES.includes(p.biome) ? (p.season === "desert" ? DESERT_LIKING : 1.5) : 0),
  tangle: p => (!p.bad && p.wetShare === 0 && p.range <= 12 && [BIOME.SAVANNA, BIOME.FLATS, BIOME.DUNES, BIOME.MESA, BIOME.BLOOM].includes(p.biome) ? (p.season === "desert" ? DESERT_LIKING : 1.2) : 0),
  terrace: p => (!p.bad && p.wetShare === 0 && p.range >= 12 && p.range <= 44 && !NO_TERRACE.includes(p.biome) ? 3 : 0),
  burrow: p => (!p.bad && p.wetShare === 0 && p.range >= 5 && p.range <= 30 && BURROW_BIOMES.includes(p.biome) ? (p.season === "winter" ? WINTER_LIKING : 2) : 0),
  stilts: p => (!p.bad && !p.cold && p.wetShare >= 0.4 && p.wetShare <= 0.95 && p.lo >= SEA - 6 ? 4 : 0),
};

/**
 * Query. The style to build at a place, or null when the land fits none or the place does not get a village this time. The same place always answers the same.
 *
 * @param {object} gen - terrain generator
 * @param {number} x @param {number} z - centre
 * @param {string[]} [only] - restrict to these styles
 * @returns {string|null}
 */
export function chooseStyle(gen, x, z, only) {
  const probe = probeSite(gen, x, z);
  const fits = Object.entries(FITS).filter(([k]) => !only || only.includes(k)).map(([k, f]) => [k, f(probe)]).filter(([, w]) => w > 0);
  if (!fits.length) return null;
  const total = fits.reduce((s, [, w]) => s + w, 0);
  if (!only && hash3(gen.seed, x, z, ACCEPT_SALT) / 4294967296 >= Math.min(1, total * ACCEPT_PER_WEIGHT)) return null;
  let r = hash3(gen.seed, x, z, CHOICE_SALT) / 4294967296 * total;
  for (const [k, w] of fits) { if (r < w) return k; r -= w; }
  return fits[fits.length - 1][0];
}
