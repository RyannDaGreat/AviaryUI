/**
 * Block ids for the shape mask of a window (shape.js): each layer's PLAIN rock (layers.js), and the region biomes' own blocks over it (biomes/: a biome's
 * `wall` and `inner`). The layer only sets the background rock; crystals, agate, glowing turf, magma rock and the like belong to the region biomes (owner msg 282i).
 * Rock inside the walls is one block per layer (so a 16 x 16 x 16 section of plain rock is uniform and costs no memory); only cells that touch air, water or lava
 * get the variety: bands, floors, a few cracks and ores. Ores therefore show in cave walls, never hidden inside the rock.
 */
import {ID} from "../blocks.js";
import {CS, colIndex} from "../constants.js";
import {hash3, rand01} from "../noise.js";
import {AREA, CAVE_LAYERS, PAD, SIDE, ctxIndex} from "./column.js";
import {AIR, WATER, LAVA, ROCK, ISLAND, RIB, BEDROCK, isSolidCode} from "./shape.js";
import {biomeOf} from "./biomes/index.js";

/** Rock inside the walls of each layer (top to bottom). */
const INNER = [ID.deepstone, ID.deepstone, ID.slate, ID.basalt, ID.basalt];
/** Ores of each layer's walls: [key, share] (shares add to 1), and the share of wall cells that are ore. Ores come in clumps of ORE_CLUMP blocks. */
const ORES = [
  [[ID.coal_ore, 0.45], [ID.copper_ore, 0.3], [ID.iron_ore, 0.25]],
  [[ID.iron_ore, 0.4], [ID.frostgem_ore, 0.4], [ID.sunstone_ore, 0.2]],
  [[ID.iron_ore, 0.55], [ID.copper_ore, 0.3], [ID.frostgem_ore, 0.15]],
  [[ID.iron_ore, 0.4], [ID.sunstone_ore, 0.6]],
  [[ID.sunstone_ore, 1]],
];
const ORE_RATE = [0.05, 0.04, 0.035, 0.04, 0.02], ORE_CLUMP = 2;
/** Shares of the wall materials (each a cumulative threshold on one roll). */
const FLOOD = {clay: 0.5, gravel: 0.72, slateBand: 0.55};
/** Background Basalt Deep walls: only a few cracks of magma rock and a little slagrock (the Magma Field, biomes/regions.js, has the glowing walls); beside lava the magma share is high. */
const EMBER_VENT = 0.025, SLAG = 0.03, MAGMA = 0.012, MAGMA_BY_LAVA = 0.4, ROOF_MAGMA = 0.3, CLIFF_MAGMA = 0.08, RIB_MAGMA = 0.04;
/** Hash salts. */
const SALT_PAINT = 3301, SALT_ORE = 3302;
const FLOODED = 0, CRYSTAL = 1, GLOWCAP = 2, BASALT = 3, UNDERWORLD = 4;

/**
 * Query (reads the seeded noise). Paints the window of a column: block ids for x, z in 0..15 and y in [wy0, wy1).
 *
 * @param {{seed: number, N: object}} D @param {object} ctx @param {Uint8Array} mask - shape.js classify
 * @param {number} wy0 @param {number} wy1
 * @param {Uint8Array|null} [bio] - biome codes of the mask cells (shape.js classify), or null when no biome reaches the window
 * @returns {Uint16Array} ids, index colIndex(x, y - wy0, z)
 */
export function paint(D, ctx, mask, wy0, wy1, bio = null) {
  const WH = wy1 - wy0, out = new Uint16Array(CS * CS * WH), {seed, N} = D, {x0, z0} = ctx;
  const at = (x, ly, z) => ly < 0 || ly >= WH ? ROCK : mask[(ly * SIDE + (z + PAD)) * SIDE + (x + PAD)];
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const k = ctxIndex(x, z), wx = x0 + x, wz = z0 + z, band = 3 * N.band.n2(wx / 40, wz / 40);
    for (let ly = 0; ly < WH; ly++) {
      const code = at(x, ly, z), i = colIndex(x, ly, z), y = wy0 + ly;
      if (code === AIR) continue;
      if (code === WATER) { const key = bio && biomeOf(bio[(ly * SIDE + (z + PAD)) * SIDE + (x + PAD)])?.waterBlock; out[i] = key ? blockId(key) : ID.water_8; continue; }
      if (code === LAVA) { out[i] = ID.lava_8; continue; }
      if (code === BEDROCK) { out[i] = ID.bedrock; continue; }
      const l = layerAt(ctx, k, y), up = at(x, ly + 1, z), down = at(x, ly - 1, z), bcode = bio ? bio[(ly * SIDE + (z + PAD)) * SIDE + (x + PAD)] : 0, bb = biomeOf(bcode);
      const exposed = !isSolidCode(up) || !isSolidCode(down) || !isSolidCode(at(x + 1, ly, z)) || !isSolidCode(at(x - 1, ly, z)) || !isSolidCode(at(x, ly, z + 1)) || !isSolidCode(at(x, ly, z - 1));
      if (!exposed) { out[i] = bb?.innerAt?.(code, y) ? blockId(bb.innerAt(code, y)) : bb?.inner ? blockId(bb.inner) : code === ISLAND ? (bb?.island ? blockId(bb.island) : ID.cinder_glass) : INNER[l]; continue; }
      const r = rand01(hash3(seed + SALT_PAINT, wx, y, wz));
      if (!bb?.noOres && (l < UNDERWORLD ? code === ROCK : code === ISLAND && up !== AIR) && oreHere(seed, wx, y, wz, ORE_RATE[l])) { out[i] = pickOre(bb?.ores ?? ORES[l], rand01(hash3(seed + SALT_ORE, wx, y, wz))); continue; }
      const c = {r, y, band, floor: up === AIR, ceiling: down === AIR, wet: up === WATER, lavaNear: up === LAVA || down === LAVA || at(x + 1, ly, z) === LAVA || at(x - 1, ly, z) === LAVA || at(x, ly, z + 1) === LAVA || at(x, ly, z - 1) === LAVA, agate: bb?.agate ? N.agate.n3(wx / 14, y / 10, wz / 14) : 0};
      out[i] = (bb?.wall && bb.wall(c, code, wx, wz, seed, ctx.plans[bcode], k)) || wallBlock(l, code, c);
    }
  }
  return out;
}

/**
 * Pure function. The block id of a block key that a biome names; throws for an unknown key, so a typo does not paint air.
 *
 * @example blockId("water_8") === ID.water_8 // true
 */
const blockId = key => {
  if (ID[key] === undefined) throw new Error(`deep/paint.js: a biome names the unknown block ${key}`);
  return ID[key];
};

/**
 * Pure function. The layer index of a cell from the column context (the boundaries; below the last one, the underworld).
 *
 * @param {object} ctx @param {number} k @param {number} y
 * @returns {number}
 */
export function layerAt(ctx, k, y) {
  for (let l = 0; l < CAVE_LAYERS; l++) if (y >= ctx.bound[l * AREA + k]) return l;
  return CAVE_LAYERS;
}

/**
 * Pure function. The block of an exposed solid cell (one that touches air or a liquid) of a layer.
 *
 * @param {number} l - layer index @param {number} code - mask code (ROCK, ISLAND, RIB)
 * @param {{r: number, y: number, band: number, floor: boolean, ceiling: boolean, wet: boolean, lavaNear: boolean, agate: number}} c
 *   r: roll in [0, 1); band: slow noise that bends the slate bands; floor: air above; ceiling: air below; wet: water above; lavaNear: lava beside; agate: agate blob noise (0 unless the cell's biome has `agate: true`)
 * @returns {number} block id
 * @example wallBlock(4, ISLAND, {r: 0.5, y: -980, band: 0, floor: true, ceiling: false, wet: false, lavaNear: false, agate: 0}) === ID.ash // true
 * @example wallBlock(3, ROCK, {r: 0.5, y: -700, band: 0, floor: false, ceiling: false, wet: false, lavaNear: false, agate: 0}) === ID.basalt // true (plain)
 * @example wallBlock(3, ROCK, {r: 0.3, y: -700, band: 0, floor: false, ceiling: false, wet: false, lavaNear: true, agate: 0}) === ID.magmarock // true (beside lava)
 * @example wallBlock(1, ROCK, {r: 0.5, y: -300, band: 0, floor: true, ceiling: false, wet: false, lavaNear: false, agate: 1}) === ID.deepstone // true (no crystal, no agate: that is the Crystal Garden)
 */
export function wallBlock(l, code, c) {
  switch (l) {
    case FLOODED:
      if (c.floor || c.wet) return c.r < FLOOD.clay ? ID.clay : c.r < FLOOD.gravel ? ID.gravel : ID.slate;
      return Math.sin(c.y * 0.9 + c.band) > 1 - 2 * FLOOD.slateBand ? ID.slate : ID.deepstone;
    case CRYSTAL: return ID.deepstone;
    case GLOWCAP: return ID.slate;
    case BASALT: return c.r < (c.lavaNear ? MAGMA_BY_LAVA : MAGMA) ? ID.magmarock : c.r < MAGMA + SLAG ? ID.slagrock : ID.basalt;
    default:
      if (code === ISLAND) return c.floor ? (c.r < EMBER_VENT ? ID.magmarock : ID.ash) : c.r < CLIFF_MAGMA ? ID.magmarock : ID.cinder_glass;
      if (code === RIB) return c.r < RIB_MAGMA ? ID.magmarock : ID.basalt;
      return c.ceiling && c.r < ROOF_MAGMA ? ID.magmarock : ID.basalt;
  }
}

/** Pure function. Whether an exposed wall cell is ore: clumps of ORE_CLUMP blocks, `rate` of them. @example oreHere(1, 0, 0, 0, 0) // false */
export const oreHere = (seed, x, y, z, rate) => rand01(hash3(seed + SALT_ORE, Math.floor(x / ORE_CLUMP), Math.floor(y / ORE_CLUMP), Math.floor(z / ORE_CLUMP))) < rate;

/** Pure function. The ore of a weighted table for a roll in [0, 1). @example pickOre([[7, 0.5], [9, 0.5]], 0.7) // 9 */
export function pickOre(table, r) {
  for (const [id, share] of table) { r -= share; if (r < 0) return id; }
  return table[table.length - 1][0];
}
