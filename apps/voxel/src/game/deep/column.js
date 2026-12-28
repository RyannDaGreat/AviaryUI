/**
 * The 2D context of one chunk column of the deep, shared by all its slabs (and cached): for every (x, z) of the column plus a ring of one
 * block around it, the wobbly boundaries between the layers, each layer's blended province numbers (caves, tunnels, liquid table, openings
 * down), the feature of the nearest province, the 2D shape of the underworld, and the shafts, rib galleries and spires that reach in.
 */
import {CS} from "../constants.js";
import {fbm2, hash3, rand01} from "../noise.js";
import {LAYERS, BOUNDARY_WOBBLE, BOUNDARY_SCALE} from "./layers.js";
import {provinceAt, blendCharacter} from "./provinces.js";
import {shaftsNear} from "./shafts.js";
import {underworldColumn, ribGallery, ribSpans, RIB_CELL, RIB_REACH, spireOfCell, spireReach, SPIRES, NEEDLES, lavaFallAt, seaLevel, SEA_Y} from "./underworld.js";
import {biomeSpans, biomeAt, biomeOf, biomePlans, spanAt, BIOME_EDGE} from "./biomes/index.js";

/** The context covers x and z from -PAD to CS - 1 + PAD (the ring lets the painter see the neighbours of edge cells). */
export const PAD = 1, SIDE = CS + 2 * PAD, AREA = SIDE * SIDE;
/** Layers above the underworld (they have caves, tunnels and liquid tables); the underworld is the last layer. */
export const CAVE_LAYERS = LAYERS.length - 1;
/** A liquid table this low (share of the layer) counts as none. */
const FILL_MIN = 0.02;
/** Scale (blocks) of the noise that picks where the floor between two layers has openings. */
const OPEN_SCALE = 90;
/** Height at which a column asks which underworld biome it is in (biomes/index.js): the middle of the cavern over the lava sea. Underworld
 * biomes are 2D regions, so their spans must cover this height. */
export const UW_PROBE = SEA_Y + 30;
/** Feature names to small codes (per layer, from provinces.js CHARACTERS); 0 is none. */
export const FEATURES = ["", "mine", "one_hue"];

/** Pure function. Index of a context cell from local (x, z), x and z in -PAD .. CS - 1 + PAD. @example ctxIndex(-1, -1) // 0 */
export const ctxIndex = (x, z) => (z + PAD) * SIDE + (x + PAD);

/**
 * Query (reads the seeded noise; allocates). The column context of chunk column (cx, cz).
 *
 * @param {{seed: number, N: object}} D - the deep generator's seed and noise fields
 * @returns {object} typed arrays indexed by ctxIndex: `bound` (CAVE_LAYERS rows: the bottom of layer L), `cave`, `tunnel`, `table`, `open`, `feature`
 *   (CAVE_LAYERS rows each), underworld `bedrock`, `bed`, `roof`, `land`, `hole`, `fall`, `sea` (height of the sea surface), `water` (1: the sea is water), per cell `ribs` (null or [[lo, hi]]); lists `shafts`, `spires`;
 *   `minBottom` (lowest boundary above the underworld), `plans` (biomes/index.js biomePlans), `x0`, `z0`
 */
export function columnContext(D, cx, cz) {
  const {seed, N} = D, x0 = cx * CS, z0 = cz * CS, L = CAVE_LAYERS;
  const c = {
    x0, z0, bound: new Int16Array(L * AREA), cave: new Float32Array(L * AREA), tunnel: new Float32Array(L * AREA), table: new Float32Array(L * AREA),
    open: new Uint8Array(L * AREA), feature: new Uint8Array(L * AREA), bedrock: new Int16Array(AREA), bed: new Int16Array(AREA), roof: new Int16Array(AREA),
    land: new Float32Array(AREA), hole: new Uint8Array(AREA), fall: new Uint8Array(AREA), sea: new Int16Array(AREA), water: new Uint8Array(AREA), ribs: new Array(AREA).fill(null), minBottom: 0,
    bio: biomeSpans(seed, x0 - PAD, z0 - PAD, SIDE), // the underground biomes over the column and its ring (biomes/field.js), index ctxIndex
  };
  const uw = (x, z) => underworldBiome(seed, x, z, blendCharacter(provinceAt(seed, x, z), "underworld", L), biomeAt(seed, x, UW_PROBE, z));
  const galleries = [], spires = [];
  for (let iz = Math.floor((z0 - RIB_REACH) / RIB_CELL); iz <= Math.floor((z0 + CS + RIB_REACH) / RIB_CELL); iz++)
    for (let ix = Math.floor((x0 - RIB_REACH) / RIB_CELL); ix <= Math.floor((x0 + CS + RIB_REACH) / RIB_CELL); ix++) { const g = ribGallery(seed, ix, iz, uw); if (g) galleries.push(g); }
  for (const [grid, key] of [[SPIRES, "spires"], [NEEDLES, "needles"]]) {
    const reach = spireReach(grid), chanceAt = (x, z) => uw(x, z)[key] ?? 0;
    for (let iz = Math.floor((z0 - reach) / grid.cell); iz <= Math.floor((z0 + CS + reach) / grid.cell); iz++)
      for (let ix = Math.floor((x0 - reach) / grid.cell); ix <= Math.floor((x0 + CS + reach) / grid.cell); ix++) { const s = spireOfCell(seed, ix, iz, chanceAt, grid); if (s) spires.push(s); }
  }
  c.spires = spires;
  c.shafts = shaftsNear(seed, x0 - PAD, z0 - PAD, x0 + CS - 1 + PAD, z0 + CS - 1 + PAD);
  let minBottom = 0;
  for (let z = -PAD; z < CS + PAD; z++) for (let x = -PAD; x < CS + PAD; x++) {
    const wx = x0 + x, wz = z0 + z, k = ctxIndex(x, z), prov = provinceAt(seed, wx, wz);
    for (let l = 0; l < L; l++) c.bound[l * AREA + k] = boundaryY(N, l, wx, wz);
    for (let l = 0; l < L; l++) {
      const ch = blendCharacter(prov, LAYERS[l].id, l), i = l * AREA + k, top = l === 0 ? 0 : c.bound[(l - 1) * AREA + k], bottom = c.bound[i];
      c.cave[i] = ch.cave; c.tunnel[i] = ch.tunnel; c.feature[i] = FEATURES.indexOf(ch.feature ?? "");
      c.table[i] = ch.fill > FILL_MIN ? bottom + ch.fill * (top - bottom) : -Infinity;
      c.open[i] = c.table[i] === -Infinity && (0.5 + 0.5 * N.open.n2(wx / OPEN_SCALE + l * 17, wz / OPEN_SCALE)) < ch.open ? 1 : 0;
    }
    const s = spanAt(c.bio, k, UW_PROBE), top = c.bound[(L - 1) * AREA + k];
    const u = underworldBiome(seed, wx, wz, blendCharacter(prov, "underworld", L), s < 0 ? null : {biome: biomeOf(c.bio.code[s]), rim: c.bio.rim[s], r: c.bio.blob[s].r});
    minBottom = Math.min(minBottom, top);
    const col = underworldColumn(seed, N, wx, wz, top, u, c.table[(L - 1) * AREA + k] === -Infinity);
    c.bedrock[k] = col.bedrock; c.bed[k] = col.bed; c.roof[k] = col.roof; c.land[k] = col.land; c.hole[k] = col.hole;
    c.sea[k] = seaLevel(u); c.water[k] = u.water ? 1 : 0;
    c.fall[k] = !col.hole && col.land === -Infinity && lavaFallAt(seed, wx, wz, u.fall, u.curtains) ? 1 : 0;
    const spans = galleries.flatMap(g => ribSpans(g, wx, wz));
    if (spans.length) c.ribs[k] = spans;
  }
  c.minBottom = minBottom;
  c.plans = biomePlans(D, c); // after every other array: a plan may read them
  return c;
}

/**
 * Pure function. The underworld numbers of a column (provinces.js gives {land, arches, spires}; the keys a biome may add are listed at the head
 * of underworld.js) after the biome it lies in (biomes/index.js `uw`), blended in over BIOME_EDGE blocks from the biome's rim.
 *
 * @param {number} seed @param {number} x @param {number} z @param {object} u - the province's blended numbers
 * @param {{biome: object, rim: number, r: number}|null} hit - the biome at UW_PROBE (biomeAt or a column span): `rim` blocks inside its edge, `r` the lens's radius; passed on to the biome's `uw` as its sixth argument
 * @returns {object}
 * @example underworldBiome(1, 0, 0, {land: 0.2}, null).land // 0.2
 * @example underworldBiome(1, 0, 0, {land: 0.2}, {biome: {uw: (u, w) => ({...u, land: u.land - w})}, rim: 50}).land // -0.8
 */
export function underworldBiome(seed, x, z, u, hit) {
  return hit?.biome.uw ? hit.biome.uw(u, Math.min(1, hit.rim / BIOME_EDGE), seed, x, z, hit) : u;
}

/**
 * Pure function of the seeded noise. The bottom of cave layer l at (x, z): the table's nominal bottom moved up or down by up to BOUNDARY_WOBBLE.
 *
 * @param {object} N @param {number} l - cave layer index (0 .. CAVE_LAYERS - 1) @param {number} x @param {number} z
 * @returns {number} y
 * @example // Math.abs(boundaryY(N, 0, x, z) - LAYERS[0].bottom) <= BOUNDARY_WOBBLE for any x, z
 */
export function boundaryY(N, l, x, z) {
  return LAYERS[l].bottom + Math.round(BOUNDARY_WOBBLE * Math.max(-1, Math.min(1, 1.4 * fbm2(N.bound.n2, x / BOUNDARY_SCALE + l * 31, z / BOUNDARY_SCALE, 2))));
}

/**
 * Pure function of the seeded noise. The index of the layer that holds the cell (x, y, z), for y < 0 (0 is the top layer).
 *
 * @param {object} N @param {number} x @param {number} y @param {number} z
 * @returns {number}
 * @example // layerOf(N, 0, -1, 0) // 0, and layerOf(N, 0, MIN_Y, 0) // LAYERS.length - 1
 */
export function layerOf(N, x, y, z) {
  for (let l = 0; l < CAVE_LAYERS; l++) if (y >= boundaryY(N, l, x, z)) return l;
  return CAVE_LAYERS;
}

/** Pure function. A float in [0, 1) for a cell and salt. @example cellRoll(1, 2, 3, 4, 5) === cellRoll(1, 2, 3, 4, 5) // true */
export const cellRoll = (seed, x, y, z, salt) => rand01(hash3(seed + salt, x, y, z));
