/**
 * Far land samples: what the land looks like from straight above at a point and over a cell, worked out from the same generator the
 * chunks come from, so far land has the colours and heights of the real blocks.
 *
 * Distant Horizons (the long-distance mod of a well-known block game) builds its far land from real generated blocks: a block's colour
 * is the average of its tile, grass and plants give their colour to the ground under them, snow tints what it lies on, and a coarse cell
 * is made from many finer ones. A whole real column costs 50 to 100 ms here (caves, ores, structures), far too much for thousands of
 * far columns, so this module asks the generator only for the surface:
 * - ground: the real surface height (terrain.surfaceY, with the overhang noise and canyons) and the top block (terrain.lodSample);
 * - water and ice where the ground lies under the sea;
 * - plants on the ground (the generator's own roll per cell, nature/flora.js `coverFor`), which tint it;
 * - snow cover by biome and height (nature/snow.js `snowDepth`);
 * - trees as expected cover: the share of tree attempts that plant here (the biome's density, thickened in copses), the species the
 *   generator would pick, and each species' crown measured from real trees (nature/trees.js `buildTree`): its area seen from above,
 *   the height of its top and its average top colour, including autumn leaves and snow on the leaves.
 * A cell averages a lattice of points in linear light (colour) and in height, like a coarse cell of Distant Horizons merges finer data.
 *
 * MIRROR of terrain.js: the tree, plant and snow rules below repeat a few internal rules and constants of terrain.js (`treeDensity`,
 * `treeSite`, `growTrees`, `decorateSurface`, `snowField`, the field scales). If those change, far land drifts from the chunks;
 * tests/lod.mjs compares far cells with real generated columns in many biomes and fails when the colour or height error grows.
 */
import {BIOME} from "../biomes.js";
import {SEA} from "../constants.js";
import {ID, blocks} from "../blocks.js";
import {rng, rand01, clamp} from "../noise.js";
import {TREE_DENSITY, COPSE_GAIN, SHORE_HEIGHT, speciesFor, isOpenBiome, baseWood} from "../nature/species.js";
import {buildTree} from "../trees.js";
import {snowDepth} from "../nature/snow.js";
import {snowShare, autumnOf, leafTint, seasonBloom} from "../seasons.js";
import {coverFor, bloomGain} from "../nature/flora.js";
import {SHORE} from "../nature/shore.js";
import {MOON_TREE_DENSITY, mushroomTree, moonTreeKind} from "../biomes2/worldgen.js";
import {KIND, WATER_TOP, packLinear} from "./mesh.js";

/* ---------- MIRROR of terrain.js (see the module comment) ---------- */
/** Tree attempts per chunk column of 16 x 16 blocks (terrain.js TREE_ATTEMPTS). */
const TREE_ATTEMPTS = 24;
/** Blocks per chunk column. */
const COLUMN_AREA = 256;
/** Copse field scale and the density floor outside a copse (terrain.js COPSE_SCALE, COPSE_FLOOR). */
const COPSE_SCALE = 70, COPSE_FLOOR = 0.25;
/** Scales of the grass tint, flower patch, giant and autumn fields (terrain.js TINT_SCALE, PATCH_SCALE, GIANT_SCALE, AUTUMN_SCALE). */
const TINT_SCALE = 55, PATCH_SCALE = 8, GIANT_SCALE = 160, AUTUMN_SCALE = 180;
/** Giant field gain and the offsets of the autumn and flower-copse fields (terrain.js treeSite, autumnAt, decorateSurface; the autumn ramp itself is seasons.js autumnOf). */
const GIANT_GAIN = 1.6, AUTUMN_OFFSET = 4000, BLOOM_OFFSET = 700;
/** A glade is open inside this share of its radius; no trees on peaks above this height; moon trees need this much land over the sea (terrain.js GLADE_OPEN_TO, growTrees, growMoonTree). */
const GLADE_OPEN_TO = 0.9, PEAK_TREELINE = 82, MOON_LAND = 3;
/** Plant rolls (terrain.js decorateSurface hashes with salts 21, 22, 23). */
const PLANT_SALTS = [21, 22, 23];
/** Taiga patch and drift field scales and the taiga field's x offset (terrain.js TAIGA_SNOW_SCALE, DRIFT_SCALE, snowAsk; the snow rules themselves are seasons.js snowShare). */
const TAIGA_SNOW_SCALE = 50, DRIFT_SCALE = 12, TAIGA_SNOW_OFFSET = 55;
/** Leaves under snow: share of top leaves with a dusting (nature/snow.js LEAF_DUSTING_CHANCE). */
const LEAF_DUSTING_CHANCE = 0.6;
/* ---------- end of the mirror ---------- */

/**
 * Share of planting attempts that end as a crown of the full measured size. Measured: over 19 places of seed "penguin" (agents report
 * voxel24-lod), the cover of real columns was about 0.78 of what every attempt planting a whole crown would give (sites the generator
 * turns down, crowns cut by neighbours' trunks and by the column top), in the woods, weald, taiga, bog, needle, savanna and dell alike.
 */
const PLANTED_SHARE = 0.78;
/** Share of a cross-shaped plant's colour in the look from above (the rest is the ground between its blades). */
export const PLANT_SHARE = 0.5;
/** Picks per point that stand for the species mix (the generator draws one pick per attempt, uniform in [0, 1)). */
const SPECIES_PICKS = 8;
/** Trees built per species and leaf look to measure an average crown. */
const TREES_PER_CROWN = 6;
/** Buckets of the tint field for the crown table: leaf colours step at tints 0.28, 0.34, 0.67 and 0.72 (nature/trees.js oakLeaf, mapleLeaf). */
const TINT_BUCKETS = 10;
/** Leaves turn when the autumn field passes this (nature/trees.js: "above 0.5 oak, birch and maple turn"). */
const AUTUMN_TURN = 0.5;
/** Cells up to this wide average a point per block (a 2-wide cell: 2 x 2). */
const DENSE_CELL = 2;
/**
 * Points per side of the lattice wider cells average (cost grows with its square). Against real generated columns at 19 places
 * (lod24 evalvar.mjs), 3 x 3 instead of 4 x 4 costs 0.2 to 0.7 sRGB bytes of colour error and no height error, and samples
 * about 40% faster (56 instead of 90 to 107 microseconds per cell); 2 x 2 costs up to 3.6 bytes.
 */
export const CELL_POINTS = 3;
/**
 * Crowns shade each other and the ground under them: the near chunks draw a forest darker than its leaf tiles (ambient occlusion and
 * shadows the far land does not have). A cell under full cover is drawn this much darker.
 */
export const CANOPY_SHADE = 0.3;
/** A cell is water when at least this share of its points is. */
const WATER_SHARE = 0.5;

/**
 * Pure function. Mean linear colour, mean height above the base, and area seen from above of a set of tree cells.
 *
 * @param {Array<[number, number, number, number, boolean]>} cells - [dx, dy, dz, id, leaf] (nature/trees.js)
 * @param {{top: Float32Array}} palette - linear top colour per block id
 * @returns {{area: number, height: number, rgb: number[]}} height: mean top face height over the base block, area: blocks
 *
 * @example crownOf([[0, 3, 0, 1, true], [0, 4, 0, 1, true], [1, 2, 0, 1, true]], {top: new Float32Array([0, 0, 0, 0.5, 0.5, 0.5])}) // {area: 2, height: 4, rgb: [0.5, 0.5, 0.5]}
 */
export function crownOf(cells, palette) {
  const tops = new Map();
  for (const [dx, dy, dz, id] of cells) {
    const k = `${dx},${dz}`, t = tops.get(k);
    if (!t || dy > t.dy) tops.set(k, {dy, id});
  }
  let h = 0;
  const rgb = [0, 0, 0];
  for (const {dy, id} of tops.values()) { h += dy + 1; for (let c = 0; c < 3; c++) rgb[c] += palette.top[id * 3 + c]; }
  const n = Math.max(1, tops.size);
  return {area: tops.size, height: h / n, rgb: rgb.map(v => v / n)};
}

/**
 * Near-pure function (keeps caches of crowns and of the generator's profiles). The far land sampler of one world.
 *
 * @param {object} terrain - terrain.js generator (profile, surfaceY, lodSample, N, hashAt, shoreClassAt); or any generator with
 *   `lodPoint(x, z, palette)` returning what `point` returns (another world's own rules; then nothing else of it is read here)
 * @param {{top: Float32Array, side: Float32Array, water: number[], ice: number[]}} palette - linear colours (palette.js)
 * @returns {{point: Function, cell: Function}}
 *
 * @example // createSampler(createTerrain("penguin"), palette).cell(256, 0, 8) // {top, topRGB, sideRGB, kind, ...}
 */
export function createSampler(terrain, palette) {
  const N = terrain.N;
  const field01 = (name, x, z, scale) => clamp(0.5 + 0.62 * N[name].n2(x / scale, z / scale), 0, 1);
  const crowns = new Map();
  const snowTop = palette.top.slice(ID.snow * 3, ID.snow * 3 + 3);

  /** Query (cached). The average crown of a species with a leaf look (tint bucket, autumn 0 or 1; `moon` for the glowing mushrooms). */
  function crown(kind, tintB, autumnB, base, open) {
    const key = `${kind}|${tintB}|${autumnB}|${base}|${open}`;
    let c = crowns.get(key);
    if (c) return c;
    const ctx = {tint: (tintB + 0.5) / TINT_BUCKETS, autumn: autumnB, open, base};
    const all = [];
    for (let i = 0; i < TREES_PER_CROWN; i++) all.push(crownOf(kind === "moon" ? mushroomTree(moonTreeKind((i + 0.5) / TREES_PER_CROWN), rng(i + 1)) : buildTree(kind, rng(i + 1), ctx), palette));
    const area = all.reduce((s, t) => s + t.area, 0) / all.length;
    c = {area, height: all.reduce((s, t) => s + t.height * t.area, 0) / Math.max(1, area * all.length), rgb: [0, 1, 2].map(k => all.reduce((s, t) => s + t.rgb[k] * t.area, 0) / Math.max(1, area * all.length))};
    crowns.set(key, c);
    return c;
  }

  /** The fields seasons.js snowShare asks for (one object reused). The far land counts bays as open water, as before. */
  const snowAsk = {
    x: 0, z: 0,
    drift() { return field01("drift", this.x + TAIGA_SNOW_OFFSET, this.z, TAIGA_SNOW_SCALE); },
    frozen: () => false,
    at(x, z) { this.x = x; this.z = z; return this; },
  };
  /** Query. Share of snow (0..1) the generator gives a place (terrain.js snowField.snowiness: the same seasons.js rule). */
  const snowiness = (p, x, z, y) => snowShare(p.reg.region.season, p.biome, y, snowAsk.at(x, z));

  /**
   * Query. Expected tree cover at a point: {cover 0..1, height of the crowns' top over the ground, linear rgb of the crowns}, or null.
   * The generator makes TREE_ATTEMPTS attempts per column, each plants with the local density; crowns overlap at random, so the share
   * of ground under crowns is 1 - exp(-trees per block * crown area).
   */
  function canopy(p, x, z, y, topId, snow) {
    if (p.lm?.noTrees || y <= SEA || p.pool) return null;
    let density, kinds;
    if (p.biome === BIOME.MOONSPORE) {
      if (p.h < SEA + MOON_LAND) return null;
      density = MOON_TREE_DENSITY; kinds = [["moon", 1]];
    } else {
      if (p.shape?.blob.biome === BIOME.GLADE && p.shape.d < GLADE_OPEN_TO) return null;
      if (p.biome === BIOME.PEAKS && y > PEAK_TREELINE) return null;
      const base = TREE_DENSITY[p.biome] ?? 0, gain = COPSE_GAIN[p.biome];
      if (base === 0) return null;
      density = gain ? base * (COPSE_FLOOR + (gain - COPSE_FLOOR) * field01("copse", x, z, COPSE_SCALE) ** 2) : base;
      const giant = N.giant.n2(x / GIANT_SCALE, z / GIANT_SCALE) * GIANT_GAIN;
      const sand = topId === ID.sand || topId === ID.redsand, shore = p.h < SEA + SHORE_HEIGHT;
      const c = {giant, humid: p.humid, temp: p.temp, shore, sand, swamp: shore && terrain.shoreClassAt(x, z) === SHORE.MANGROVE, y};
      const counts = new Map();
      for (let i = 0; i < SPECIES_PICKS; i++) {
        const kind = speciesFor(p.biome, (i + 0.5) / SPECIES_PICKS, c);
        if (!kind) continue;
        if (kind === "cactus" ? !sand : topId === ID.stone || topId === ID.snow || topId === ID.gravel || topId === ID.salt) continue;
        if (p.biome === BIOME.MESA && !sand && kind !== "boulder" && kind !== "snag") continue;
        counts.set(kind, (counts.get(kind) ?? 0) + 1);
      }
      kinds = [...counts].map(([k, n]) => [k, n / SPECIES_PICKS]);
      kinds.base = baseWood(p.biome, giant);
    }
    if (!kinds.length) return null;
    const season = p.reg.region.season;
    const tintB = Math.min(TINT_BUCKETS - 1, Math.floor(leafTint(season, field01("tint", x, z, TINT_SCALE)) * TINT_BUCKETS));
    const autumn = autumnOf(season, field01("patch", x + AUTUMN_OFFSET, z, AUTUMN_SCALE));
    const autumnB = autumn > AUTUMN_TURN ? 1 : 0;
    const perBlock = density * TREE_ATTEMPTS / COLUMN_AREA * PLANTED_SHARE, open = isOpenBiome(p.biome);
    let mass = 0, h = 0;
    const rgb = [0, 0, 0];
    for (const [kind, share] of kinds) {
      const cr = crown(kind, tintB, autumnB, kinds.base ?? "oak", open), m = perBlock * share * cr.area;
      mass += m; h += m * cr.height;
      for (let k = 0; k < 3; k++) rgb[k] += m * cr.rgb[k];
    }
    if (mass <= 0) return null;
    const dust = snow > 0 ? LEAF_DUSTING_CHANCE : 0; // the top leaves of a snowy place carry a dusting
    for (let k = 0; k < 3; k++) rgb[k] = (rgb[k] / mass) * (1 - dust) + snowTop[k] * dust;
    return {cover: 1 - Math.exp(-mass), height: h / mass, rgb, density};
  }

  const out = {top: 0, ground: 0, rgb: [0, 0, 0], side: [0, 0, 0], water: false, frozen: false, cover: 0};
  /**
   * Query. What the land at integer (x, z) looks like from above. Returns a shared object (copy what you keep):
   * top (y of the visible top, crowns averaged in by their cover), ground (y of the ground's top face), rgb and side (linear colours of
   * the top and of the walls), water, frozen, cover (tree cover 0..1).
   */
  function point(x, z) {
    const p = terrain.profile(x, z), ls = terrain.lodSample(x, z);
    const y = terrain.surfaceY(x, z);
    if (y < SEA) { // the sea, a bay or a lake at sea level
      const frozen = ls.water !== null ? ls.frozen : (p.cold || p.reg.biome === BIOME.FROST);
      const c = frozen ? palette.ice : palette.water;
      out.top = out.ground = frozen ? SEA + 1 : SEA + WATER_TOP; out.water = true; out.frozen = frozen; out.cover = 0;
      for (let k = 0; k < 3; k++) out.rgb[k] = out.side[k] = c[k];
      return out;
    }
    const id = ls.water !== null ? ID.sand : ls.id; // the cheap sample saw sea where the real surface stands above it: a beach
    let ground = y + 1;
    for (let k = 0; k < 3; k++) { out.rgb[k] = palette.top[id * 3 + k]; out.side[k] = palette.side[id * 3 + k]; }
    const snow = snowiness(p, x, z, y);
    const eighths = snow > 0 && blocks[id].solid ? snowDepth(snow, N.drift.n2(x / DRIFT_SCALE, z / DRIFT_SCALE), 0, 0) : 0;
    if (eighths > 0) {
      ground += eighths / 8;
      for (let k = 0; k < 3; k++) out.rgb[k] = snowTop[k];
    } else {
      const r = PLANT_SALTS.map(s => rand01(terrain.hashAt(x, y, z, s)));
      const plant = coverFor(id, p.biome, {r: r[0], r2: r[1], r3: r[2], patch: field01("patch", x, z, PATCH_SCALE), autumn: autumnOf(p.reg.region.season, field01("patch", x + AUTUMN_OFFSET, z, AUTUMN_SCALE)), bloomGain: seasonBloom(p.reg.region.season, bloomGain(field01("copse", x + BLOOM_OFFSET, z, COPSE_SCALE))), shore: null, tide: false});
      if (plant) for (let k = 0; k < 3; k++) out.rgb[k] = out.rgb[k] * (1 - PLANT_SHARE) + palette.top[plant * 3 + k] * PLANT_SHARE;
    }
    const cn = canopy(p, x, z, y, id, snow);
    out.ground = ground; out.top = ground; out.water = false; out.frozen = false; out.cover = 0;
    if (cn) {
      out.cover = cn.cover; out.top = ground + cn.cover * cn.height;
      for (let k = 0; k < 3; k++) { out.rgb[k] = out.rgb[k] * (1 - cn.cover) + cn.rgb[k] * cn.cover; out.side[k] = out.side[k] * (1 - cn.cover) + cn.rgb[k] * cn.cover; }
    }
    return out;
  }

  /**
   * Query. One far cell: the points of a lattice inside the cell [x0, x0 + size) x [z0, z0 + size), averaged.
   * @returns {{top: number, topRGB: number, sideRGB: number, kind: number, rough: number, cover: number, shade: number}} top: y of the top face;
   *   colours as 0xRRGGBB sRGB; kind: KIND; rough: the spread (standard deviation) of the points' tops in blocks; cover: tree cover 0..1;
   *   shade: ambient brightness 0..1 (CANOPY_SHADE)
   */
  function cell(x0, z0, size) {
    const k = size <= DENSE_CELL ? size : CELL_POINTS, step = size / k, point = look;
    let n = 0, wet = 0, ice = 0, land = 0, landTop = 0, landTop2 = 0, cover = 0;
    const rgb = [0, 0, 0], side = [0, 0, 0];
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const s = point(Math.floor(x0 + (i + 0.5) * step), Math.floor(z0 + (j + 0.5) * step));
      for (let c = 0; c < 3; c++) { rgb[c] += s.rgb[c]; side[c] += s.side[c]; }
      n++; cover += s.cover;
      if (s.water) { wet++; if (s.frozen) ice++; } else { land++; landTop += s.top; landTop2 += s.top * s.top; }
    }
    const water = wet >= WATER_SHARE * n, frozen = ice * 2 > wet;
    const mean = land ? landTop / land : 0;
    return {
      top: water ? (frozen ? SEA + 1 : SEA + WATER_TOP) : mean,
      topRGB: packLinear(rgb.map(v => v / n)), sideRGB: packLinear(side.map(v => v / n)),
      kind: water ? (frozen ? KIND.ICE : KIND.WATER) : KIND.LAND,
      rough: land ? Math.sqrt(Math.max(0, landTop2 / land - mean * mean)) : 0,
      cover: cover / n, shade: 1 - CANOPY_SHADE * cover / n,
    };
  }

  // a generator may say itself what its land looks like from above (another world: the Moon, a cube world): then its rules, not these
  const look = typeof terrain.lodPoint === "function" ? (x, z) => terrain.lodPoint(x, z, palette) : point;
  return {point: look, cell, crown};
}
