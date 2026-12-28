/**
 * Where annexes stand: the natural kind (one per grid cell at most, on high lush ground) and the forced request used by demos.
 * structures/kinds.js plugs `labKind(dryHeights)` into the natural kinds and `forcedLab` into forced requests.
 */
import {BIOME} from "../biomes.js";
import {hash3, rng} from "../noise.js";
import {SEA} from "../constants.js";
import {planLab, hashUnit} from "./plan.js";
import {rectsOverlap} from "../structures/kit.js";
import {claimedBy, footprintOf} from "../structures/claims.js";
import {ENTRY, MIN_DROP, dropOf} from "./entrances.js";
import {KIND, CELL, CELL_MARGIN, CELL_CHANCE, CELL_TRIES, CELL_SALT, MIN_GROUND} from "./constants.js";

/** The biomes of a ruin in the green: woods, weald, bog, bloom, glade, dell (there is no jungle biome in this world), and the taiga, the
 * only forest of the winter lands (seasons.js; elsewhere it becomes another forest). */
const LAB_BIOMES = [BIOME.WOODS, BIOME.WEALD, BIOME.BOG, BIOME.BLOOM, BIOME.GLADE, BIOME.DELL, BIOME.TAIGA];
/** Farmland biomes, where an annex hides under a cornfield with a lone door in it. */
const FIELD_BIOMES = [BIOME.FLATS, BIOME.SAVANNA];
/** Wet woods, where an annex may sit in a patch of big rainforest with a weed-covered drop (when the ground is high enough for a real drop). */
const RAIN_BIOMES = [BIOME.WOODS, BIOME.BOG, BIOME.WEALD, BIOME.GLADE];
/** Share of the annexes in wet woods that get the rainforest (the rest keep the plain ruin). */
const RAIN_SHARE = 0.6;
/** Salt of the cornfield's random stream (the ruin keeps CELL_SALT). */
const FIELD_SALT = 8801;

/**
 * Pure function. The surface entrance of an annex standing in a biome at ground level L: a cornfield on farmland, the rainforest drop in wet
 * woods on high enough ground (for a share of them, by `pick` in [0, 1)), else the ruin.
 *
 * @param {number} biome - BIOME id
 * @param {number} L - ground level at the entrance
 * @param {number} pick - a random number in [0, 1)
 * @returns {string} an ENTRY value
 *
 * @example entryFor(BIOME.FLATS, 50, 0.9) // "cornfield"
 * @example entryFor(BIOME.WOODS, 60, 0.1) // "rainforest"
 * @example entryFor(BIOME.WOODS, 44, 0.1) // "ruin" (the drop would be too short)
 */
export function entryFor(biome, L, pick) {
  if (FIELD_BIOMES.includes(biome)) return ENTRY.cornfield;
  if (RAIN_BIOMES.includes(biome) && pick < RAIN_SHARE && dropOf(L) >= MIN_DROP) return ENTRY.rainforest;
  return ENTRY.ruin;
}
/** Surface kinds an annex keeps clear of (their plans are earlier in the natural kind list). */
const LAB_BLOCKERS = ["village", "tower", "ruin", "bridge", "shrine", "city", "town", "road", "lshrine", "farm", "camp", "homestead", "library", "undermere"];
/** What a rainforest keeps clear of: the big neighbours only. Roads, farms, camps and the small shrines may stand in a forest (trees and
 * undergrowth only grow into open air on natural ground, so they never cut into them). */
const FOREST_BLOCKERS = ["village", "tower", "ruin", "bridge", "city", "town", "library", "undermere"];
/** Earlier kinds that dig under the ground where an annex's chambers lie: their rooms and galleries and the annex's walls would cut each other. */
const DIGGERS = ["mine", "lattice", "keep"];
/**
 * Query. Whether a digging structure's drawn parts (a mine's galleries and shaft, a lattice, a keep's dungeon) touch the rectangle. Their plans come before
 * the annex, and a mine gallery driven into a test chamber's wall ended its rail on a wall (the coherence checker's rails.dead_end at testlab@-2933,2092).
 *
 * @param {Function} near - kinds.js near(kind, rect) @param {number[]} rect - [x0, z0, x1, z1]
 * @returns {boolean}
 */
const touchesDigger = (near, rect) => DIGGERS.some(kind => near(kind, rect).some(other => other.parts.some(part => rectsOverlap(part.rect, rect))));
/** Ground samples over the footprint: u from -8 to 88 and v from -10 to 17, with these steps. */
const SAMPLE_U = [-8, 88, 12], SAMPLE_V = [-10, 17, 9];

/**
 * Pure function. The sample points (x, z) that cover an annex at (ox, oz).
 *
 * @example labSamples(0, 0).length // 36
 */
export function labSamples(ox, oz) {
  const pts = [];
  for (let u = SAMPLE_U[0]; u <= SAMPLE_U[1]; u += SAMPLE_U[2]) for (let v = SAMPLE_V[0]; v <= SAMPLE_V[1]; v += SAMPLE_V[2]) pts.push({x: ox + u, z: oz + v});
  return pts;
}

/**
 * Query. The natural kind of the annex for structures/kinds.js.
 *
 * @param {Function} dryHeights - kinds.js `dryHeights(gen, points)`: ground heights or null
 * @returns {{name: string, cell: number, plan: Function}}
 */
export function labKind(dryHeights) {
  return {name: KIND, cell: CELL, plan(gen, ix, iz, near) {
    const rnd = rng(hash3(gen.seed, ix, iz, CELL_SALT));
    if (rnd() >= CELL_CHANCE) return null;
    const free = plan => !LAB_BLOCKERS.some(k => near(k, plan.coreRect).length) && !touchesDigger(near, plan.coreRect) && !claimedBy(gen, KIND, footprintOf(plan)).length; // and the claims of earlier structures (structures/claims.js): the search goes on to the next spot // the core only, as before the co-op wing and the forest existed
    const wingFree = plan => !plan.wingRect || !LAB_BLOCKERS.some(k => near(k, plan.wingRect).length) && !touchesDigger(near, plan.wingRect);
    const forestFree = plan => !FOREST_BLOCKERS.some(k => near(k, plan.coreRect).length);
    // first the ruins in the green, drawn exactly as before the other entrances existed (so no annex of an older world moves); a ruin in wet
    // woods on high ground may become the rainforest entrance at the same spot, when the forest has room
    const ruin = findSpot(gen, ix, iz, rnd, dryHeights, LAB_BIOMES, free, (x, z, L) => planLab(gen, {ox: x, oz: z, L}));
    if (ruin) {
      const {ox, oz, L} = ruin.lab, entry = entryFor(gen.profile(ox, oz).biome, L, hashUnit(gen.seed, ox, oz));
      const plain = wingFree(ruin) ? ruin : planLab(gen, {ox, oz, L, coop: false}); // the co-op wing only where nothing else stands
      if (entry === ENTRY.ruin) return plain;
      const forest = planLab(gen, {ox, oz, L, entry, coop: plain.lab.coop});
      return forestFree(forest) ? forest : plain;
    }
    // then, in cells with no ruin, a cornfield on farmland (its own random stream)
    const field = rng(hash3(gen.seed, ix, iz, FIELD_SALT));
    const corn = findSpot(gen, ix, iz, field, dryHeights, FIELD_BIOMES, free, (x, z, L) => planLab(gen, {ox: x, oz: z, L, entry: ENTRY.cornfield}));
    return !corn || wingFree(corn) ? corn : planLab(gen, {ox: corn.lab.ox, oz: corn.lab.oz, L: corn.lab.L, entry: ENTRY.cornfield, coop: false});
  }};
}

/**
 * Query. The first spot of a cell (up to CELL_TRIES random tries) in one of `biomes` with the whole footprint on dry ground at least MIN_GROUND
 * high, whose plan passes `ok`.
 *
 * @param {object} gen @param {number} ix @param {number} iz - the grid cell
 * @param {() => number} rnd - the cell's random stream (advanced)
 * @param {Function} dryHeights - kinds.js `dryHeights`
 * @param {number[]} biomes - BIOME ids
 * @param {(plan: object) => boolean} ok - the plan keeps clear of other structures
 * @param {(x: number, z: number, L: number) => object} make - the plan at a spot
 * @returns {object|null}
 */
function findSpot(gen, ix, iz, rnd, dryHeights, biomes, ok, make) {
  const span = CELL - 2 * CELL_MARGIN;
  for (let t = 0; t < CELL_TRIES; t++) {
    const x = ix * CELL + CELL_MARGIN + Math.floor(rnd() * (span + 1)), z = iz * CELL + CELL_MARGIN + Math.floor(rnd() * (span + 1));
    if (!biomes.includes(gen.profile(x, z).biome)) continue;
    const ys = dryHeights(gen, labSamples(x, z));
    if (!ys || Math.min(...ys) < MIN_GROUND) continue;
    const plan = make(x, z, gen.surfaceY(x, z));
    if (ok(plan)) return plan;
  }
  return null;
}

/**
 * Query. The plan of a forced request {kind: "testlab", x, z, L?, entry?}: the annex at (x, z) on ground built up to at least MIN_GROUND, so it works on any terrain.
 *
 * @param {object} gen
 * @param {{x: number, z: number, L?: number, entry?: string}} req - entry: an ENTRY value (default the ruin)
 * @returns {object}
 */
export function forcedLab(gen, req) {
  const ground = Math.max(SEA + 1, gen.surfaceY(req.x, req.z));
  return planLab(gen, {ox: req.x, oz: req.z, L: Math.max(req.L ?? ground, MIN_GROUND), fill: true, entry: req.entry ?? ENTRY.ruin});
}

