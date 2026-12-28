/**
 * Regions: the world as a patchwork of named places of very different sizes.
 *
 * Five scales share one map. A coarse Voronoi layer (mega regions, about 900 blocks across) covers everything; on top of it
 * four layers of blobs (large, medium, small, micro) are stamped, the finest one winning. So a continental taiga can hold a
 * flower meadow, which holds a glade, which holds a sinkhole, all with their own palette, plants and life. Borders are warped
 * and dithered with smooth patch noise, so they are ragged and mixed instead of straight.
 *
 * Everything is a pure function of (seed, x, z): a region has an id (a hash), an anchor, a size, a season and a biome. The terrain
 * generator asks `regionAt(x, z)`; the atlas asks for names and shrine sites.
 *
 * Seasons (seasons.js): a mega region takes the season of its anchor, a blob the season of the mega region round its centre, and the
 * season turns the biome the climate picked into one that fits (no Frostbite Shelf in summer, no dunes in winter).
 */
import {BIOME, BIOMES} from "./biomes.js";
import {hash3, rng, makeNoise, smoothstep, lerp, clamp} from "./noise.js";
import {seasonalBiome} from "./seasons.js";

/** Mega region cells: one jittered anchor per cell, each column belongs to the nearest anchor. */
const MEGA = {cell: 900, jitterLo: 0.15, jitterHi: 0.85, warp: 110, blend: 60, patch: 16};
/**
 * Blob layers, coarse to fine. cell = grid size, chance = share of cells with a blob, rMin/rMax = blob radius range,
 * warp = border wobble in blocks, patch = size of the dither patches at the border, band = border width as a share of the radius.
 */
export const BLOB_TIERS = [
  {name: "large", group: 0, cell: 380, chance: 0.6, rMin: 110, rMax: 210, warp: 50, patch: 14, band: 0.1},
  {name: "medium", group: 1, cell: 170, chance: 0.45, rMin: 38, rMax: 85, warp: 20, patch: 9, band: 0.14},
  {name: "small", group: 1, cell: 90, chance: 0.34, rMin: 17, rMax: 40, warp: 9, patch: 6, band: 0.18},
  {name: "micro", group: 2, cell: 50, chance: 0.3, rMin: 6, rMax: 15, warp: 3, patch: 3, band: 0.22},
];
/** Feature size (blocks) of the warp noise for each warp group: 0 mega and large, 1 medium and small, 2 micro. Offsets decorrelate the two warp axes. */
const WARP_SCALES = [260, 70, 18];
const WARP_OFFSET_X = 31.7, WARP_OFFSET_Z = -12.3;
/** Index of the finest blob layer, and the tier number a mega region gets (blob layers are tiers 1..4). */
const FINEST = BLOB_TIERS.length - 1;
/** How far the blob corner cells reach: a blob is found from the 3 x 3 cells around a column. */
const CELL_RING = 1;
/** Where in its cell (share of the cell width) a blob centre may sit. */
const CENTRE_LO = 0.2, CENTRE_HI = 0.8;
/** Shape of the blob radius spread: a power above 1 makes small blobs more common than large ones. */
const RADIUS_BIAS = 1.4;
/** Climate noise added to the anchor climate so equal climates still give different biomes. */
const CLIMATE_JITTER = 0.18;
/**
 * Rarity of a biome: the share of the regions that picked it and keep it (the rest pick again without it). The more vibrant a biome looks the rarer it is (owner msg 295):
 * the glowing Moonspore Fen is a landmark to find, not a common forest. The numbers follow vividness.js and are checked by tests/vivid_rarity.mjs (which holds the budgets
 * and their reasons). A region keeps its biome only if the biome it ends as after its season turned it (seasons.js seasonalBiome) is kept too: spring turns a savanna into a bloom meadow.
 */
export const BLOB_RARITY = {[BIOME.MOONSPORE]: 0.3, [BIOME.HOLLOW]: 0.4, [BIOME.BLOOM]: 0.3, [BIOME.DELL]: 0.5, [BIOME.MESA]: 0.25};
/**
 * Pure function. The biome a region picks: the climate pick, or when the region's rarity roll does not keep it (or the biome its season turns it into), a pick that leaves out every
 * biome the roll does not keep. A roll of 0.1 keeps everything, a roll of 0.9 keeps only the biomes with rarity above 0.9.
 *
 * @param {number} pickRoll - random float in [0, 1) for the pick @param {number} rarityRoll - random float in [0, 1) for the rarity
 * @param {number} temp @param {number} humid @param {{sharp: number, list: Array<[number, number]>}} set
 * @param {string} season - the region's season @param {number[]} exclude - biome ids not to pick
 * @returns {number} biome id (before the season turns it)
 *
 * @example pickKept(0.5, 0.0, -0.45, 0, {sharp: 12, list: [[4, 1], [5, 1]]}, "summer", []) // 4 (a low roll keeps whatever was picked)
 * @example pickKept(0.5, 0.99, 0.0, 0.4, {sharp: 1, list: [[BIOME.BOG, 1], [BIOME.MOONSPORE, 50]]}, "summer", []) // BIOME.BOG (the rare fen is dropped for a high roll)
 */
export function pickKept(pickRoll, rarityRoll, temp, humid, set, season, exclude) {
  const kept = b => rarityRoll < (BLOB_RARITY[b] ?? 1) && rarityRoll < (BLOB_RARITY[seasonalBiome(season, b)] ?? 1);
  const first = pickByClimate(pickRoll, temp, humid, set, exclude);
  return kept(first) ? first : pickByClimate(pickRoll, temp, humid, set, [...exclude, ...set.list.map(([b]) => b).filter(b => !kept(b))]);
}
/** Salt separating the hashes of the region layers. */
const SALT = 4242;
/** Offset and stride that turn a cell pair into one number (cells stay within +-CELL_LIMIT, far beyond any world a player walks). */
const CELL_LIMIT = 1 << 15, CELL_STRIDE = 1 << 16;
/** Pure function. One number for a grid cell, so Map lookups need no string. @example cellKey(0, 0) === cellKey(0, 0) // true */
const cellKey = (ix, iz) => (ix + CELL_LIMIT) * CELL_STRIDE + iz + CELL_LIMIT;

/** Climate prototype (temp, humid) of each land biome: a region picks the biomes whose prototype is near its climate. */
const PROTO = {
  [BIOME.FLATS]: [0.05, 0.0], [BIOME.WOODS]: [0.0, 0.25], [BIOME.NEEDLE]: [-0.2, 0.1], [BIOME.TAIGA]: [-0.3, 0.25], [BIOME.FROST]: [-0.45, 0.0],
  [BIOME.MESA]: [0.4, -0.2], [BIOME.DUNES]: [0.35, -0.3], [BIOME.SAVANNA]: [0.25, -0.05], [BIOME.BOG]: [0.15, 0.4], [BIOME.HOLLOW]: [0.05, 0.45], [BIOME.MOONSPORE]: [0.0, 0.4],
  [BIOME.BLOOM]: [0.1, 0.05], [BIOME.WEALD]: [-0.05, 0.25], [BIOME.DELL]: [0.05, 0.15],
};
/** Candidate biomes per layer with a base weight, and how sharply the climate matters (higher = stricter). */
const SETS = {
  mega: {sharp: 12, list: [[BIOME.FLATS, 1], [BIOME.WOODS, 1], [BIOME.TAIGA, 1.2], [BIOME.FROST, 1], [BIOME.MESA, 0.8], [BIOME.DUNES, 0.8], [BIOME.SAVANNA, 1.2], [BIOME.BOG, 0.6], [BIOME.NEEDLE, 0.6]]},
  large: {sharp: 5, list: [[BIOME.FLATS, 0.5], [BIOME.WOODS, 1], [BIOME.NEEDLE, 1], [BIOME.TAIGA, 0.8], [BIOME.SAVANNA, 1], [BIOME.WEALD, 1.2], [BIOME.BOG, 0.8], [BIOME.DUNES, 0.5], [BIOME.MESA, 0.5], [BIOME.BLOOM, 0.7], [BIOME.HOLLOW, 0.5], [BIOME.MOONSPORE, 0.7]]},
  medium: {sharp: 3, list: [[BIOME.BLOOM, 0.8], [BIOME.WEALD, 1.1], [BIOME.DELL, 0.8], [BIOME.HOLLOW, 0.8], [BIOME.MOONSPORE, 1], [BIOME.BOG, 0.8], [BIOME.WOODS, 0.6], [BIOME.MESA, 0.5], [BIOME.NEEDLE, 0.6], [BIOME.SAVANNA, 0.6], [BIOME.DUNES, 0.5], [BIOME.FROST, 0.4]]},
  small: {sharp: 2, list: [[BIOME.BLOOM, 0.7], [BIOME.DELL, 0.8], [BIOME.WEALD, 1], [BIOME.HOLLOW, 0.9], [BIOME.BOG, 0.7], [BIOME.WOODS, 0.5], [BIOME.NEEDLE, 0.5], [BIOME.MESA, 0.4]]},
};
/** Micro regions and the parent biomes each one may appear in, with weights. */
const MICRO = [
  {biome: BIOME.GLADE, parents: {[BIOME.WOODS]: 3, [BIOME.WEALD]: 3, [BIOME.TAIGA]: 2, [BIOME.NEEDLE]: 2, [BIOME.FLATS]: 1, [BIOME.DELL]: 1, [BIOME.BLOOM]: 1, [BIOME.HOLLOW]: 1}},
  {biome: BIOME.SINKHOLE, parents: {[BIOME.FLATS]: 1, [BIOME.WOODS]: 1, [BIOME.SAVANNA]: 1, [BIOME.TAIGA]: 1, [BIOME.NEEDLE]: 1, [BIOME.WEALD]: 1, [BIOME.BLOOM]: 1, [BIOME.DUNES]: 1, [BIOME.MESA]: 1, [BIOME.BOG]: 0.5}},
  {biome: BIOME.OASIS, parents: {[BIOME.DUNES]: 4, [BIOME.MESA]: 3, [BIOME.SAVANNA]: 2}},
  {biome: BIOME.CRATER, parents: {[BIOME.FLATS]: 2, [BIOME.SAVANNA]: 2, [BIOME.BLOOM]: 2, [BIOME.WOODS]: 1, [BIOME.TAIGA]: 1, [BIOME.WEALD]: 1}},
];

/** Name pieces: a place name is two or three of these joined, then the biome noun. */
const ONSET = ["Br", "Cl", "D", "F", "G", "H", "K", "L", "M", "N", "P", "R", "S", "T", "V", "W", "Th", "Fl", "Gr", "St", "Ash", "Elm", "Quil"];
const VOWEL = ["a", "e", "i", "o", "u", "ai", "ou", "ea", "o", "a"];
const CODA = ["n", "l", "r", "m", "th", "ck", "ld", "rn", "st", "w", "nd", "rk", ""];
/** Share of names that get a third syllable. */
const LONG_NAME_SHARE = 0.4;

/**
 * Pure function. A place name from a hash: two or three syllables.
 *
 * @param {number} h - uint32 hash
 * @returns {string}
 *
 * @example placeName(12345) // "Quilmaith" style: capitalised syllables joined
 */
export function placeName(h) {
  const r = rng(h);
  const syl = () => ONSET[Math.floor(r() * ONSET.length)] + VOWEL[Math.floor(r() * VOWEL.length)] + CODA[Math.floor(r() * CODA.length)];
  const name = syl().toLowerCase() + syl().toLowerCase() + (r() < LONG_NAME_SHARE ? syl().toLowerCase() : "");
  return name[0].toUpperCase() + name.slice(1);
}

/**
 * Pure function. Picks a biome from a weighted list, biased toward the ones whose climate prototype is near (temp, humid).
 *
 * @param {number} r - random float in [0, 1)
 * @param {number} temp
 * @param {number} humid
 * @param {{sharp: number, list: Array<[number, number]>}} set
 * @param {number[]} [exclude] - biome ids not to pick
 * @returns {number} biome id
 *
 * @example pickByClimate(0.5, -0.45, 0, {sharp: 12, list: [[4, 1], [5, 1]]}) // 4 (the cold one)
 */
export function pickByClimate(r, temp, humid, set, exclude = []) {
  const ws = set.list.filter(([b]) => !exclude.includes(b)).map(([b, w]) => [b, w * Math.exp(-set.sharp * ((temp - PROTO[b][0]) ** 2 + (humid - PROTO[b][1]) ** 2))]);
  const total = ws.reduce((s, [, w]) => s + w, 0);
  let t = r * total;
  for (const [b, w] of ws) { t -= w; if (t <= 0) return b; }
  return ws[ws.length - 1][0];
}

/**
 * Query. Creates the region map of a world.
 *
 * @param {number} seed - uint32
 * @param {(x: number, z: number) => {temp: number, humid: number}} climateAt - the smooth climate fields of the terrain
 * @param {(x: number, z: number) => string} seasonAt - the season of a region anchored at a point (seasons.js regionSeason)
 * @returns {{regionAt: Function, regionOf: Function, name: Function, siteOf: Function}}
 */
export function createRegions(seed, climateAt, seasonAt) {
  const W1 = makeNoise(seed, "rw1"), W2 = makeNoise(seed, "rw2"), P = makeNoise(seed, "rpatch");
  const megaCache = new Map(), blobCache = BLOB_TIERS.map(() => new Map());

  /** Warp noise is shared by the layers of one feature size: it is computed once per point and size group. */
  const warpCache = WARP_SCALES.map(() => null);
  let warpX = NaN, warpZ = NaN;
  /** Query (cached for the last point). Domain warp of a point: amplitude `amp` blocks, features of size group `group`. */
  const warped = (x, z, amp, group) => {
    if (x !== warpX || z !== warpZ) { warpX = x; warpZ = z; warpCache.fill(null); }
    const scale = WARP_SCALES[group];
    const u = warpCache[group] ??= [W1.n2(x / scale, z / scale), W2.n2(x / scale + WARP_OFFSET_X, z / scale + WARP_OFFSET_Z)];
    return [x + amp * u[0], z + amp * u[1]];
  };

  /** Query (cached). The anchor and biome of a mega cell. */
  function megaCell(ix, iz) {
    const key = cellKey(ix, iz);
    let c = megaCache.get(key);
    if (!c) {
      const r = rng(hash3(seed, ix, iz, SALT));
      const ax = (ix + lerp(MEGA.jitterLo, MEGA.jitterHi, r())) * MEGA.cell, az = (iz + lerp(MEGA.jitterLo, MEGA.jitterHi, r())) * MEGA.cell;
      const cl = climateAt(ax, az);
      const season = seasonAt(ax, az);
      const pickRoll = r(), temp = cl.temp + (r() - 0.5) * 2 * CLIMATE_JITTER, humid = cl.humid + (r() - 0.5) * 2 * CLIMATE_JITTER, rarityRoll = r(); // the rarity roll comes last, so every older roll keeps its value
      const biome = seasonalBiome(season, pickKept(pickRoll, rarityRoll, temp, humid, SETS.mega, season, []));
      c = {id: hash3(seed, ix, iz, SALT + 1), tier: 0, size: "mega", season, biome, ax, az, radius: MEGA.cell / 2};
      megaCache.set(key, c);
    }
    return c;
  }

  /** Query. The mega region of a point (nearest anchor in warped space) and the second one, with their distance gap. */
  function megaAt(x, z) {
    const [wx, wz] = warped(x, z, MEGA.warp, 0);
    const cx = Math.floor(wx / MEGA.cell), cz = Math.floor(wz / MEGA.cell);
    let best = null, second = null, d1 = Infinity, d2 = Infinity;
    for (let dz = -CELL_RING; dz <= CELL_RING; dz++) for (let dx = -CELL_RING; dx <= CELL_RING; dx++) {
      const c = megaCell(cx + dx, cz + dz), d = Math.hypot(wx - c.ax, wz - c.az);
      if (d < d1) { second = best; d2 = d1; best = c; d1 = d; } else if (d < d2) { second = c; d2 = d; }
    }
    const gap = d2 - d1;
    // inside the blend band the second region shows through in smooth patches (a ragged border, not a line)
    const patch = (P.n2(x / MEGA.patch, z / MEGA.patch) + 1) / 2;
    const mixed = gap < MEGA.blend && patch > 0.5 + 0.5 * (gap / MEGA.blend);
    const region = mixed ? second : best;
    return {region, d: clamp(d1 / region.radius, 0, 1), edge: 1 - smoothstep(0, MEGA.blend, gap), biome: region.biome};
  }

  /** Query (cached). The blob of a cell in a blob layer, or null when the cell holds none (or no biome fits). */
  function blobCell(ti, ix, iz) {
    const memo = blobCache[ti], key = cellKey(ix, iz);
    if (memo.has(key)) return memo.get(key);
    const T = BLOB_TIERS[ti], r = rng(hash3(seed, ti * 7919 + ix, iz, SALT + 2));
    let blob = null;
    const present = r() < T.chance;
    const ax = (ix + lerp(CENTRE_LO, CENTRE_HI, r())) * T.cell, az = (iz + lerp(CENTRE_LO, CENTRE_HI, r())) * T.cell;
    const radius = lerp(T.rMin, T.rMax, Math.pow(r(), RADIUS_BIAS));
    const pickRoll = r(), jitterT = r(), jitterH = r(), rarityRoll = r(); // the rarity roll comes last, so every older roll keeps its value
    if (present) {
      const parent = resolve(ax, az, ti - 1).biome, season = megaAt(ax, az).region.season;
      const cl = climateAt(ax, az);
      let biome = null;
      if (ti === FINEST) {
        const fits = MICRO.filter(m => m.parents[parent]);
        const total = fits.reduce((s, m) => s + m.parents[parent], 0);
        let t = pickRoll * total;
        for (const m of fits) { t -= m.parents[parent]; if (t <= 0) { biome = m.biome; break; } }
      } else {
        const temp = cl.temp + (jitterT - 0.5) * 2 * CLIMATE_JITTER, humid = cl.humid + (jitterH - 0.5) * 2 * CLIMATE_JITTER;
        biome = pickKept(pickRoll, rarityRoll, temp, humid, SETS[T.name], season, [parent]);
      }
      if (biome !== null) blob = {id: hash3(seed, ti * 7919 + ix, iz, SALT + 3), tier: ti + 1, size: T.name, season, biome: seasonalBiome(season, biome), ax, az, radius, parent};
    }
    memo.set(key, blob);
    return blob;
  }

  /**
   * Query. The blob of a layer nearest (in radii) to a warped point, and that distance; [null, 1] when none covers it.
   * A blob centre lies in the middle 60 % of its cell, so cells whose centre area is farther than the largest radius are skipped without a lookup.
   */
  function nearestBlob(ti, wx, wz) {
    const T = BLOB_TIERS[ti], cx = Math.floor(wx / T.cell), cz = Math.floor(wz / T.cell);
    let best = null, bd = 1;
    for (let dz = -CELL_RING; dz <= CELL_RING; dz++) for (let dx = -CELL_RING; dx <= CELL_RING; dx++) {
      const ix = cx + dx, iz = cz + dz;
      const gx = Math.max(0, (ix + CENTRE_LO) * T.cell - wx, wx - (ix + CENTRE_HI) * T.cell), gz = Math.max(0, (iz + CENTRE_LO) * T.cell - wz, wz - (iz + CENTRE_HI) * T.cell);
      if (gx * gx + gz * gz > T.rMax * T.rMax) continue;
      const b = blobCell(ti, ix, iz);
      if (!b) continue;
      const d = Math.hypot(wx - b.ax, wz - b.az) / b.radius;
      if (d < bd) { bd = d; best = b; }
    }
    return [best, bd];
  }

  /** Query. The blob of one layer that covers a point (smallest warped distance below 1, dithered at the rim), or null. */
  function blobHit(ti, x, z) {
    const T = BLOB_TIERS[ti];
    const [wx, wz] = warped(x, z, T.warp, T.group);
    const [best, bd] = nearestBlob(ti, wx, wz);
    if (!best) return null;
    const w = clamp((1 - bd) / T.band, 0, 1);
    if (w < 1 && (P.n2(x / T.patch + ti * 17.3, z / T.patch - ti * 5.1) + 1) / 2 >= w) return null;
    return {region: best, d: bd, edge: 1 - w, biome: best.biome};
  }

  /** Query. The region hit at a point, looking at blob layers from `fromTier` (finest = 3) down to the coarsest, then the mega layer. */
  function resolve(x, z, fromTier = FINEST) {
    for (let ti = fromTier; ti >= 0; ti--) { const hit = blobHit(ti, x, z); if (hit) return hit; }
    return megaAt(x, z);
  }

  /**
   * Query. The region at a world position.
   * @returns {{region: object, d: number, edge: number, biome: number}} region {id, tier 0..4, size, season, biome, ax, az, radius}; d = 0 at the
   *   centre .. 1 at the rim; edge = 0 deep inside .. 1 at the border (used to mix palettes); biome = biome id
   * @throws {RangeError} when x or z is NaN, Infinity or missing: every finite point has a region (tests/seasons.mjs), so this is always a bug of the caller
   */
  const regionAt = (x, z) => {
    if (!Number.isFinite(x + z)) throw new RangeError(`regions: there is no region at (x=${x}, z=${z}): the point is not finite, so the caller computed a NaN or missing position`);
    return resolve(x, z);
  };

  /** Query. A region's display name, like "Marrowick Flats", from its id and biome. */
  const name = region => {
    const nouns = BIOMES[region.biome].nouns, h = hash3(seed, region.id, region.tier, SALT + 4);
    return `${placeName(h)} ${nouns[(h >>> 8) % nouns.length]}`;
  };

  /** Query. Region records whose anchor lies inside a world rectangle [x0, z0, x1, z1] (all layers). Anchors sit in their own cell, so a ring of cells is enough. */
  function regionsIn(rect) {
    const out = [];
    const mx0 = Math.floor(rect[0] / MEGA.cell) - 1, mx1 = Math.floor(rect[2] / MEGA.cell) + 1, mz0 = Math.floor(rect[1] / MEGA.cell) - 1, mz1 = Math.floor(rect[3] / MEGA.cell) + 1;
    for (let iz = mz0; iz <= mz1; iz++) for (let ix = mx0; ix <= mx1; ix++) { const c = megaCell(ix, iz); if (c.ax >= rect[0] && c.ax <= rect[2] && c.az >= rect[1] && c.az <= rect[3]) out.push(c); }
    BLOB_TIERS.forEach((T, ti) => {
      for (let iz = Math.floor(rect[1] / T.cell) - 1; iz <= Math.floor(rect[3] / T.cell) + 1; iz++) for (let ix = Math.floor(rect[0] / T.cell) - 1; ix <= Math.floor(rect[2] / T.cell) + 1; ix++) {
        const b = blobCell(ti, ix, iz);
        if (b && b.ax >= rect[0] && b.ax <= rect[2] && b.az >= rect[1] && b.az <= rect[3]) out.push(b);
      }
    });
    return out;
  }

  /**
   * Query. Terrain shape of the micro region under a point, independent of the dithered biome border so heights stay smooth:
   * {dh: block offset to add to the ground height, pool: true where a pond sits, d, blob} or null outside any micro region.
   */
  function shapeAt(x, z) {
    const ti = FINEST, T = BLOB_TIERS[ti];
    const [wx, wz] = warped(x, z, T.warp, T.group);
    const [best, bd] = nearestBlob(ti, wx, wz);
    return best ? {...heightShape(best.biome, bd, best.radius), d: bd, blob: best} : null;
  }

  return {regionAt, shapeAt, name, regionsIn};
}

/** Share of a sinkhole or oasis radius that is flat pond bottom. */
const POOL_SHARE = {[BIOME.SINKHOLE]: 0.42, [BIOME.OASIS]: 0.34};

/**
 * Pure function. How a micro region reshapes the ground: a height offset (blocks) at normalised distance d (0 centre, 1 rim),
 * and whether the point is inside the pond.
 *
 * @param {number} biome - BIOME.SINKHOLE, OASIS, CRATER or GLADE (anything else gives no change)
 * @param {number} d - normalised distance from the centre, 0..1
 * @param {number} radius - blob radius in blocks
 * @returns {{dh: number, pool: boolean}}
 *
 * @example heightShape(BIOME.SINKHOLE, 0, 10).dh // -10 (a sinkhole of radius 10 sinks 10 blocks)
 * @example heightShape(BIOME.SINKHOLE, 1, 10).dh // 0 (no change at the rim)
 * @example heightShape(BIOME.CRATER, 0.78, 12).dh > 4 // true (the rim is raised)
 */
export function heightShape(biome, d, radius) {
  switch (biome) {
    case BIOME.SINKHOLE: { const depth = 4 + 0.6 * radius, flat = POOL_SHARE[biome]; return {dh: -depth * smoothstep(1, 0.5, Math.max(d, flat)), pool: d < flat}; }
    case BIOME.OASIS: { const flat = POOL_SHARE[biome]; return {dh: -3.5 * smoothstep(1, 0.3, Math.max(d, flat)), pool: d < flat}; }
    case BIOME.CRATER: { const rim = Math.exp(-(((d - 0.78) / 0.14) ** 2)), floor = smoothstep(0.7, 0.5, d); return {dh: 6 * rim - 3.5 * floor, pool: false}; }
    case BIOME.GLADE: return {dh: 1.5 * smoothstep(0.6, 0, d), pool: false};
    default: return {dh: 0, pool: false};
  }
}
