/**
 * The shape of the underworld, the last layer: one open cavern over a sea of lava, as pure functions of (x, z) and the seed. A thick basalt
 * roof hangs ridged drips; dark islands of cinder glass rise from the sea bed in terraces; galleries of basalt ribs arch over the lava like a
 * ribcage with a spine along the top; spires of basalt stand from the sea to the roof; lava falls from the roof; in dry provinces of the
 * Basalt Deep the roof has skylights. The bedrock floor lies at MIN_Y.
 *
 * The numbers of a column (`u`) come from its province (provinces.js: land, arches, spires) and the underworld biome it lies in (biomes/,
 * column.js underworldBiome), which may add any of these keys; a missing key keeps today's value, so the old characters are unchanged:
 * scale (island noise scale, blocks), peak ([lowest, highest] full height over the shore), terrace (step; 0 for smooth slopes), ridge (0..1 mix
 * of ridged noise: lava in long channels), dune (ripple height on island tops, blocks), towers (height of the great wind-sculpted dunes, blocks; 0 or missing: none), gap (roof moved up, blocks), sea (sea level moved up, blocks;
 * -40 or lower leaves the sea bed dry), water (1: the sea is water, not lava; the biome must keep land round its rim so water never meets lava), drip (drip chance),
 * dripLength (length factor), dripJoin (a drip whose tip hangs within this many blocks over an island grows down to it and makes a column; 0 or missing: none), fall (lava fall chance), curtains (share of falls that are wide curtains), needles (chance of a thin glass needle
 * per NEEDLES cell), ribs, ribSpacing, ribSpan, ribHeight, ribThick ([low, high] ranges of a rib gallery, at most RIB_MAX).
 */
import {MIN_Y} from "../constants.js";
import {hash3, rand01, fbm2, smoothstep, lerp} from "../noise.js";

/** The lava sea's surface (y). The sea is about 30 blocks deep over its bed; the cavern rises about 90 blocks over it. */
export const SEA_Y = MIN_Y + 40;
/** Bedrock: the floor y MIN_Y and up to this many rough blocks over it. The sea bed lies this high over MIN_Y, give or take its wobble. */
const BEDROCK_ROUGH = 3, BED_HEIGHT = 7, BED_WOBBLE = 3;
/** Roof: thickness under the layer boundary (blocks), its wobble (blocks) and scale, and the least gap over the sea. */
const ROOF_THICK = 18, ROOF_WOBBLE = 8, ROOF_SCALE = 140, ROOF_MIN_GAP = 34;
/** Hanging drips of the roof: one cone per DRIP_CELL cell with this chance, radius and length ranges (blocks); a slow noise (scale) makes some stretches of roof bare and others thick with long ones. */
const DRIP_CELL = 7, DRIP_CHANCE = 0.55, DRIP_RADIUS = [1.5, 3.5], DRIP_LENGTH = [3, 34], DRIP_FIELD_SCALE = 90;
/**
 * Islands: noise scale (blocks); the cliff band (noise units over the threshold in which an island rises to its full height); the lowest and
 * highest full height over the shore (blocks, from a slow hill noise of HILL_SCALE blocks); the shore height over the sea; the terrace step.
 */
const ISLAND_SCALE = 110, CLIFF_BAND = 0.1, PEAK = [8, 34], HILL_SCALE = 260, TERRACE = 4;
export const SHORE = 2;
/** Ridged islands (u.ridge): the ridged value 2|n| - RIDGE_SHIFT is compared to the land threshold, so lava runs where |n| is small. */
const RIDGE_SHIFT = 0.3;
/** Dunes (u.dune): ripples of this wavelength (blocks) across this direction, bent by the hill noise (radians per unit of it). */
const DUNE_WAVE = 22, DUNE_DIR = [0.8, 0.6], DUNE_BEND = 6;
/**
 * Great dunes (u.towers): wavelength across the wind (blocks), the wind's direction (x, z), the share of one wavelength that is the gentle windward slope (the rest is the steep lee side), how far (radians per
 * unit of the hill noise) and (per unit of the swirl noise) the crest lines bend, the scales (blocks) of the swirl and of the crest height noises, and the lowest share of the full height a crest has.
 */
export const TOWER_WIND = [0.866, 0.5];
const TOWER_WAVE = 104, TOWER_WINDWARD = 0.7, TOWER_HILL_BEND = 1.1, TOWER_SWIRL_BEND = 0.45, TOWER_SWIRL_SCALE = 170, TOWER_CREST_SCALE = 230, TOWER_LOWEST = 0.4;
/** Skylights in the roof: noise scale (blocks), threshold, and the most they reach up into the Basalt Deep (blocks over the boundary; domed: the middle reaches highest). */
const HOLE_SCALE = 80, HOLE_FROM = 0.6, HOLE_RISE = 30;
/** Rib galleries: cell size (blocks); ribs per gallery, spacing, half span, height over the sea, thickness (blocks). */
export const RIB_CELL = 176;
const RIBS = [3, 7], RIB_SPACING = [9, 12], RIB_SPAN = [16, 30], RIB_HEIGHT = [30, 58], RIB_THICK = [2.6, 3.6];
/** The largest rib numbers a biome may give (u.ribs ...): column.js looks RIB_REACH blocks around a column for galleries, so a bigger gallery would be cut at chunk edges. */
export const RIB_MAX = {ribs: 12, spacing: 12, span: 44, thick: 5.2};
/**
 * Pure function. The height of the sea surface in a column: SEA_Y moved by the column's `sea` number. Land stays at its own heights (they are
 * measured from SEA_Y), so a lowered sea shows the sea bed or the island sides, a raised one drowns the low land.
 *
 * @param {{sea?: number}} u - the column's numbers
 * @returns {number} y of the highest sea cell
 * @example seaLevel({}) === SEA_Y // true (today's sea)
 * @example seaLevel({sea: -40}) === MIN_Y // true (dry: the sea is under the bed)
 */
export const seaLevel = u => SEA_Y + Math.round(u.sea ?? 0);

/** Rib feet stand this far under the sea surface; the vertical thickness of a rib on its steep feet is capped at this (blocks). */
const RIB_FOOT = 5, RIB_STEEP_CAP = 10;
/** Spires: cell size (blocks), radius range (blocks), the narrowest share of the radius (at mid height). */
export const SPIRE_CELL = 56;
const SPIRE_RADIUS = [2.5, 5.5], SPIRE_WAIST = 0.55;
/** The two spire grids: today's spires, and thin glass needles on a finer grid (chance u.needles, 0 unless a biome sets it). */
export const SPIRES = {cell: SPIRE_CELL, radius: SPIRE_RADIUS, waist: SPIRE_WAIST, salt: 4402};
export const NEEDLES = {cell: 24, radius: [1.5, 3.2], waist: 0.4, salt: 4405};
/** Lava falls: cell size (blocks), chance per cell, the width of a curtain (u.curtains; blocks). */
const FALL_CELL = 44, FALL_CHANCE = 0.4, CURTAIN_WIDTH = 12;
/** The numbers a column has when no biome and no province sets them (a biome that blends toward zero of a feature needs the number it blends from). */
export const UW_DEFAULT = {drip: DRIP_CHANCE, fall: FALL_CHANCE, scale: ISLAND_SCALE, peak: PEAK, terrace: TERRACE};
/** Hash salts (any constants that differ from each other). */
const SALT_RIB = 4401, SALT_FALL = 4403, SALT_DRIP = 4404;

/**
 * Pure function. The height (blocks, 0 to amp) of the great dunes at a phase along the wind: a gentle windward slope up to a sharp crest, then a steep lee side down.
 *
 * @param {number} phase - any real number (the fractional part is used) @param {number} amp - the crest height
 * @returns {number}
 * @example towerProfile(0, 50) // 0 (the foot of the windward slope)
 * @example towerProfile(TOWER_WINDWARD, 50) // 50 (the crest)
 * @example Math.round(towerProfile(0.35, 50)) // 16 (halfway up the windward side is lower than half: the slope steepens toward the crest)
 * @example towerProfile(0.85, 50) // 12.5 (the lee side falls fast)
 */
export function towerProfile(phase, amp) {
  const f = phase - Math.floor(phase);
  if (f < TOWER_WINDWARD) return amp * (f / TOWER_WINDWARD) ** 1.6;
  return amp * (1 - (f - TOWER_WINDWARD) / (1 - TOWER_WINDWARD)) ** 2;
}

/**
 * Pure function of the seeded noise. The height (blocks) of the great dunes at (x, z): rows of crests across the wind whose lines bend and whose heights vary (a bay between two tall ones).
 *
 * @param {{n2: Function}} iso - the island noise (N.uw_isl) @param {number} x @param {number} z @param {number} amp - u.towers @param {number} hill - the hill noise at (x, z), -1..1
 * @returns {number} 0..amp
 * @example towerHeight({n2: () => 0}, 0, 0, 0, 0) // 0 (no dunes where the amplitude is 0)
 */
export function towerHeight(iso, x, z, amp, hill) {
  if (!amp) return 0;
  const swirl = iso.n2(x / TOWER_SWIRL_SCALE + 200, z / TOWER_SWIRL_SCALE + 90), crest = 0.5 + 0.5 * iso.n2(x / TOWER_CREST_SCALE + 17, z / TOWER_CREST_SCALE + 311);
  const phase = (x * TOWER_WIND[0] + z * TOWER_WIND[1]) / TOWER_WAVE + TOWER_HILL_BEND * hill + TOWER_SWIRL_BEND * swirl;
  return towerProfile(phase, amp * (TOWER_LOWEST + (1 - TOWER_LOWEST) * crest));
}

/**
 * Pure function of the seeded noise. The 2D shape of the underworld at (x, z).
 *
 * @param {number} seed @param {object} N - noise fields: uw_roof, uw_drip, uw_isl, uw_bed, uw_hole (each {n2})
 * @param {number} x @param {number} z @param {number} top - the layer's top boundary here (y)
 * @param {object} u - the column's numbers (see the head of this file; `land`: the island threshold, lower is more land)
 * @param {boolean} dryAbove - the Basalt Deep has no lava at its bottom here (skylights allowed)
 * @returns {{bedrock: number, bed: number, roof: number, land: number, hole: number}} highest bedrock y, highest sea-bed y, lowest roof y, island top y (-Infinity for open sea),
 *   skylight: 0 for none, else how far (blocks) it reaches up over the layer boundary
 * @example // underworldColumn(seed, N, 0, 0, -864, {land: 0.3}, false).roof > SEA_Y // true for any seed
 */
export function underworldColumn(seed, N, x, z, top, u, dryAbove) {
  const bedrock = MIN_Y + Math.floor(rand01(hash3(seed, x, 77, z)) * BEDROCK_ROUGH);
  const bed = MIN_Y + BED_HEIGHT + Math.round(BED_WOBBLE * N.uw_bed.n2(x / 30, z / 30));
  const drip = dripAt(seed, x, z, 0.5 + 0.5 * N.uw_drip.n2(x / DRIP_FIELD_SCALE, z / DRIP_FIELD_SCALE), u.drip, u.dripLength);
  const roof = Math.max(SEA_Y + ROOF_MIN_GAP, Math.round(top - ROOF_THICK + (u.gap ?? 0) + ROOF_WOBBLE * N.uw_roof.n2(x / ROOF_SCALE, z / ROOF_SCALE) - drip));
  const scale = u.scale ?? ISLAND_SCALE, n0 = fbm2(N.uw_isl.n2, x / scale, z / scale, 3), n = u.ridge ? lerp(n0, 2 * Math.abs(n0) - RIDGE_SHIFT, u.ridge) : n0;
  const [p0, p1] = u.peak ?? PEAK, hill = N.uw_isl.n2(x / HILL_SCALE + 50, z / HILL_SCALE), peak = p0 + (p1 - p0) * (0.5 + 0.5 * hill), step = u.terrace ?? TERRACE;
  const rise = peak * smoothstep(0, CLIFF_BAND, n - u.land), dune = u.dune ? u.dune * (1 - Math.abs(Math.sin((x * DUNE_DIR[0] + z * DUNE_DIR[1]) * 2 * Math.PI / DUNE_WAVE + DUNE_BEND * hill))) : 0;
  const landTop = n > u.land ? SEA_Y + SHORE + (step > 0 ? Math.floor(rise / step) * step : Math.round(rise)) + Math.round(dune) + Math.round(towerHeight(N.uw_isl, x, z, u.towers, hill)) : -Infinity;
  const h = N.uw_hole.n2(x / HOLE_SCALE, z / HOLE_SCALE), hole = dryAbove && h > HOLE_FROM ? Math.max(1, Math.round(HOLE_RISE * Math.sqrt((h - HOLE_FROM) / (1 - HOLE_FROM)))) : 0;
  const joined = u.dripJoin && drip > 0 && landTop > -Infinity && roof - landTop <= u.dripJoin; // a drip over an island that is nearly there reaches it: a column
  return {bedrock, bed, roof: joined ? landTop + 1 : roof, land: landTop, hole};
}

/**
 * Pure function. How far the roof's drips hang down at (x, z) (blocks): the longest of the cones of the nearby drip cells. `field` in [0, 1]
 * scales the lengths (a slow noise: bare roof where it is low); `chance` per cell and `length` (a factor) come from the column's numbers.
 *
 * @example dripAt(1, 5, 5, 0) // 0 (no drips where the field is 0)
 * @example dripAt(1, 5, 5, 1, 0) // 0 (no drip cells)
 */
export function dripAt(seed, x, z, field, chance = DRIP_CHANCE, length = 1) {
  const ix = Math.floor(x / DRIP_CELL), iz = Math.floor(z / DRIP_CELL);
  let best = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const h = k => rand01(hash3(seed + SALT_DRIP, ix + dx, k, iz + dz));
    if (h(0) >= chance) continue;
    const px = (ix + dx + h(1)) * DRIP_CELL, pz = (iz + dz + h(2)) * DRIP_CELL, r = DRIP_RADIUS[0] + h(3) * (DRIP_RADIUS[1] - DRIP_RADIUS[0]);
    const d = Math.hypot(x + 0.5 - px, z + 0.5 - pz);
    if (d < r) best = Math.max(best, (1 - d / r) * (DRIP_LENGTH[0] + h(4) * (DRIP_LENGTH[1] - DRIP_LENGTH[0])) * length * field * field);
  }
  return Math.round(best);
}

/**
 * Pure function. The rib gallery of a cell, or null. `numbersAt(x, z)` gives the column numbers at the gallery's middle: `arches` (the chance)
 * and, optionally, the rib ranges (head of this file).
 *
 * @param {number} seed @param {number} ix @param {number} iz @param {(x: number, z: number) => object} numbersAt
 * @returns {{x: number, z: number, cos: number, sin: number, ribs: number[], span: number, height: number, thick: number}|null}
 * @example const g = ribGallery(3, 0, 0, () => ({arches: 1})); g.ribs.length >= 3 && g.span >= 16 // true
 * @example ribGallery(3, 0, 0, () => ({arches: 1, ribs: [10, 10]})).ribs.length // 10
 * @example ribGallery(3, 0, 0, () => ({arches: 0})) // null
 */
export function ribGallery(seed, ix, iz, numbersAt) {
  const h = k => rand01(hash3(seed + SALT_RIB, ix, k, iz)), pick = ([a, b], k) => a + h(k) * (b - a);
  const x = (ix + 0.25 + h(1) * 0.5) * RIB_CELL, z = (iz + 0.25 + h(2) * 0.5) * RIB_CELL, u = numbersAt(x, z);
  if (h(0) >= u.arches) return null;
  const n = Math.round(pick(u.ribs ?? RIBS, 3)), spacing = pick(u.ribSpacing ?? RIB_SPACING, 4), a = h(5) * Math.PI;
  return {x, z, cos: Math.cos(a), sin: Math.sin(a), ribs: Array.from({length: n}, (_, k) => (k - (n - 1) / 2) * spacing),
    span: pick(u.ribSpan ?? RIB_SPAN, 6), height: pick(u.ribHeight ?? RIB_HEIGHT, 7), thick: pick(u.ribThick ?? RIB_THICK, 8)};
}

/** The widest a rib gallery may reach from its middle (blocks): half its length, its half span and thickness, at RIB_MAX. */
export const RIB_REACH = Math.ceil(((RIB_MAX.ribs - 1) / 2) * RIB_MAX.spacing + RIB_MAX.span + RIB_MAX.thick * 2);

/**
 * Pure function. The y intervals [lo, hi] (inclusive) a rib gallery fills at the column (x, z): parabolic ribs across the gallery's axis,
 * thicker toward their feet, and a spine along the tops.
 *
 * @param {object} g - ribGallery(...) @param {number} x @param {number} z
 * @returns {number[][]} intervals
 * @example ribSpans({x: 0, z: 0, cos: 1, sin: 0, ribs: [0], span: 20, height: 40, thick: 3}, 0, 0)[0][1] > SEA_Y + 30 // true (the top of the rib)
 * @example ribSpans({x: 0, z: 0, cos: 1, sin: 0, ribs: [0], span: 20, height: 40, thick: 3}, 10, 0) // [] (between ribs)
 */
export function ribSpans(g, x, z) {
  const dx = x + 0.5 - g.x, dz = z + 0.5 - g.z, u = dx * g.cos + dz * g.sin, w = -dx * g.sin + dz * g.cos, out = [];
  const base = SEA_Y - RIB_FOOT, aw = Math.abs(w);
  for (const uk of g.ribs) {
    const t = Math.min(1, aw / g.span), th = g.thick * (1 + 0.6 * t * t);
    if (Math.abs(u - uk) > th / 2 || aw > g.span + th) continue;
    const yc = base + g.height * (1 - t * t), slope = 2 * g.height * aw / (g.span * g.span);
    const hv = Math.min(RIB_STEEP_CAP, th / 2 * Math.sqrt(1 + slope * slope));
    out.push([Math.floor(yc - hv), Math.ceil(yc + hv)]);
  }
  const first = g.ribs[0], last = g.ribs[g.ribs.length - 1];
  if (g.ribs.length > 1 && aw <= g.thick / 2 && u >= first && u <= last) out.push([Math.floor(base + g.height - g.thick / 2), Math.ceil(base + g.height + g.thick / 2)]);
  return out;
}

/**
 * Pure function. The spire of a cell of a spire grid (SPIRES or NEEDLES), or null (`chanceAt(x, z)`: the chance there).
 *
 * @returns {{x: number, z: number, r: number, waist: number}|null}
 * @example spireOfCell(2, 0, 0, () => 0) // null
 * @example spireOfCell(2, 0, 0, () => 1, NEEDLES).r <= 3.2 // true
 */
export function spireOfCell(seed, ix, iz, chanceAt, grid = SPIRES) {
  const h = k => rand01(hash3(seed + grid.salt, ix, k, iz));
  const x = (ix + 0.2 + h(1) * 0.6) * grid.cell, z = (iz + 0.2 + h(2) * 0.6) * grid.cell;
  if (h(0) >= chanceAt(x, z)) return null;
  return {x, z, r: grid.radius[0] + h(3) * (grid.radius[1] - grid.radius[0]), waist: grid.waist};
}

/** Pure function. The widest a spire of a grid reaches from its middle (blocks). @example spireReach(SPIRES) // 7 */
export const spireReach = grid => Math.ceil(grid.radius[1]) + 1;

/**
 * Pure function. Whether a spire fills the cell (x, y, z): an hourglass of basalt from the sea bed to the roof, narrowest at mid height.
 *
 * @param {{x: number, z: number, r: number, waist?: number}} s @param {number} bottom - sea bed y @param {number} top - roof y
 * @example inSpire({x: 0, z: 0, r: 4}, 0, -950, 0, -1000, -900) // true
 * @example inSpire({x: 0, z: 0, r: 4}, 9, -950, 0, -1000, -900) // false
 */
export function inSpire(s, x, y, z, bottom, top) {
  const t = Math.abs(((y - bottom) / Math.max(1, top - bottom)) * 2 - 1);
  const waist = s.waist ?? SPIRE_WAIST;
  return Math.hypot(x + 0.5 - s.x, z + 0.5 - s.z) <= s.r * (waist + (1 - waist) * t ** 1.5);
}

/**
 * Pure function. Whether lava falls from the roof down the column (x, z): one or two blocks wide falls, at most one to a FALL_CELL cell with
 * `chance`; a `curtains` share of them are CURTAIN_WIDTH wide along x.
 *
 * @example typeof lavaFallAt(1, 10, 10) // "boolean"
 * @example lavaFallAt(1, 10, 10, 0) // false
 */
export function lavaFallAt(seed, x, z, chance = FALL_CHANCE, curtains = 0) {
  const ix = Math.floor(x / FALL_CELL), iz = Math.floor(z / FALL_CELL), h = k => rand01(hash3(seed + SALT_FALL, ix, k, iz));
  if (h(0) >= chance) return false;
  if (h(4) < curtains) { const fx = ix * FALL_CELL + 2 + Math.floor(h(1) * (FALL_CELL - 4 - CURTAIN_WIDTH)), fz = iz * FALL_CELL + 2 + Math.floor(h(2) * (FALL_CELL - 4)); return x >= fx && x < fx + CURTAIN_WIDTH && z >= fz && z < fz + 2; }
  const fx = ix * FALL_CELL + 2 + Math.floor(h(1) * (FALL_CELL - 4)), fz = iz * FALL_CELL + 2 + Math.floor(h(2) * (FALL_CELL - 4)), w = h(3) < 0.5 ? 1 : 2;
  return x >= fx && x < fx + w && z >= fz && z < fz + w;
}
