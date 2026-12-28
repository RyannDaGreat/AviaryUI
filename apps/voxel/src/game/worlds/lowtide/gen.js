/**
 * Column generator of Low Tide (runs in the world workers and on the main thread): the ground of each biome from fields.js, cliff ore that
 * the last Flood scoured out, the walls of the Hadal Stair, salt pools of the Brine Flats, then the features (features.js).
 *
 * The cycle number (Floods so far) rides in the world `extras` as {kind: "lowtide_cycle", n}; it moves wrecks and ore, nothing else.
 */
import {makeColumn} from "../../ages/kit.js";
import {B, scatter} from "../../ages/gen/common.js";
import {makeNoise, hash3, rand01} from "../../noise.js";
import {createFields, stairFrame, BRINE_LEVEL} from "./fields.js";
import {drawFeatures, onRoad} from "./features.js";
import {LT_BIOME, STAIR, SHELF_TOP} from "./age.js";

/** Kind of the world extra that carries the cycle number. */
export const CYCLE_EXTRA = "lowtide_cycle";
/** A cliff face (ground this many blocks above a neighbour) shows ore the Flood scoured out: chances per face cell of coal, copper, iron. */
const CLIFF = 3, ORE = [["coal_ore", 0.05], ["copper_ore", 0.035], ["iron_ore", 0.025]];
/** Highdry slopes: grass above this many blocks under the island top; rust and chalk bands below. */
const GREEN_DEPTH = 18;
/** Brine pools: where the pool noise passes this, the flat holds a pool one block deep. */
const BRINE_POOL = 0.45;
/** Shelf weed: chance per sand cell. */
const WEED_CHANCE = 0.012;
/** Stair: every MARK_EVERY blocks along it a marked stone sits in the walls, and every MURAL_EVERY a mural. */
const MARK_EVERY = 12, MURAL_EVERY = 48;
/** Salt of the ore hash. */
const SALT_ORE = 901;

/**
 * Pure function. The cycle number from a world's extras (0 when none).
 * @example cycleOf([{kind: "lowtide_cycle", n: 3}]) // 3
 * @example cycleOf([]) // 0
 */
export const cycleOf = extras => extras?.find(e => e.kind === CYCLE_EXTRA)?.n ?? 0;

/** Pure function. Top block key and the soil under it for a biome at a height. @example topOf(240, 37, false, 0)[0] // "lt_ripple_sand" */
export function topOf(biome, h, wet, islandTop) {
  switch (biome) {
    case LT_BIOME.SHELF: return [wet ? "lt_wet_sand" : "lt_ripple_sand", "sand"];
    case LT_BIOME.KELP: return ["lt_mud", "lt_mud"];
    case LT_BIOME.BLEACH: return ["lt_bone_sand", "lt_bone_sand"];
    case LT_BIOME.WRECKS: return [wet ? "gravel" : "lt_mud", "lt_mud"];
    case LT_BIOME.BRINE: return ["lt_salt_crust", "sand"];
    case LT_BIOME.SMOKERS: return ["lt_vent_rock", "basalt"];
    case LT_BIOME.STAIR: return ["lt_stair_stone", "lt_stair_stone"];
    case LT_BIOME.HIGHDRY: return h > islandTop - GREEN_DEPTH ? ["grass", "dirt"] : [Math.floor(h / 3) % 3 === 0 ? "rustrock" : h % 5 === 0 ? "chalk" : "stone", "stone"];
    default: return [wet ? "lt_wet_sand" : "lt_mud", "lt_mud"];
  }
}

/**
 * Near-pure function (allocates noise tables and caches). The generator of one Low Tide world.
 *
 * @param {number} seed - uint32
 * @returns {{seed: number, fields: object, column: Function, surfaceY: Function, biomeAt: Function, lodPoint: Function}}
 */
export function lowTideGenerator(seed) {
  const fields = createFields(seed), {land, islandsNear} = fields, nPool = makeNoise(seed, "lt_brinepool");
  const W = 18; // the column plus one cell all round, for slopes and the Stair's walls
  const H = new Int32Array(W * W), BIO = new Uint8Array(W * W), STAIRS = new Uint8Array(W * W), ISL = new Array(W * W);

  /** Command. Builds one chunk column. @param {number} cx @param {number} cz @param {object[]} [extras] */
  function column(cx, cz, extras) {
    const c = makeColumn(cx, cz), cycle = cycleOf(extras);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const g = land(c.x0 + i - 1, c.z0 + j - 1), k = j * W + i;
      H[k] = g.h; BIO[k] = g.biome - LT_BIOME.SHELF; STAIRS[k] = g.stair ? 1 : 0; ISL[k] = g.island;
    }
    for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
      const k = (z - c.z0 + 1) * W + (x - c.x0 + 1), h = H[k], biome = BIO[k] + LT_BIOME.SHELF;
      c.biomes[(z - c.z0) * (W - 2) + (x - c.x0)] = biome;
      const low = Math.min(H[k - 1], H[k + 1], H[k - W], H[k + W]);
      const nearStair = !STAIRS[k] && (STAIRS[k - 1] || STAIRS[k + 1] || STAIRS[k - W] || STAIRS[k + W]);
      const wet = biome === LT_BIOME.SHELF ? h <= SHELF_TOP && scatter(seed, x, 1, z) < 0.6 : low < h - 1 ? false : scatter(seed, x, 2, z) < 0.15;
      let [top, soil] = topOf(biome, h, wet, ISL[k]?.top ?? 0);
      if (nearStair) { top = "lt_stair_stone"; soil = "lt_stair_stone"; }
      else if (onRoad(x, z) && biome !== LT_BIOME.HIGHDRY && biome !== LT_BIOME.STAIR && biome !== LT_BIOME.TRENCH && biome !== LT_BIOME.SMOKERS) top = "lt_road";
      c.set(x, 0, z, B("bedrock"));
      c.layers(x, z, 1, h, [[B(top), 1], [B(soil), nearStair ? h : 3], [B("stone"), 999]]);
      // cliff faces show ore that this cycle's Flood scoured out
      if (h - low >= CLIFF && biome !== LT_BIOME.STAIR) for (let y = low + 1; y < h; y++) {
        const r = rand01(hash3(seed + cycle * 131, x, y, z ^ SALT_ORE));
        let acc = 0;
        for (const [ore, p] of ORE) { acc += p; if (r < acc) { c.set(x, y, z, B(ore)); break; } }
      }
      if (biome === LT_BIOME.BRINE && h <= BRINE_LEVEL + 1 && nPool.n2(x / 34, z / 34) > BRINE_POOL) c.set(x, h, z, B("water_8"));
      if (biome === LT_BIOME.SHELF && !wet && scatter(seed, x, 3, z) < WEED_CHANCE) c.set(x, h + 1, z, B("lt_weed"));
      if (STAIRS[k]) {
        const {u} = stairFrame(x, z);
        if (u > 0 && Math.round(u) % MARK_EVERY === 0) c.set(x, h, z, B("lt_stair_glyph"));
      }
      if (nearStair) {
        const {u} = stairFrame(x, z);
        if (u > MURAL_EVERY / 2 && Math.round(u) % MURAL_EVERY === 0) c.set(x, h - 1 - Math.floor(u / STAIR.step) % 2, z, B("lt_mural"));
      }
    }
    drawFeatures(c, seed, cycle, land, islandsNear);
    return c.finish();
  }

  const lodOut = {top: 0, ground: 0, rgb: [0, 0, 0], side: [0, 0, 0], water: false, frozen: false, cover: 0};
  /**
   * Query. The far land at (x, z) for lod/sample.js: ground height and the top block's colour (a shared object: copy what you keep).
   * @param {number} x @param {number} z @param {{top: Float32Array, side: Float32Array}} palette - linear colours per block id
   */
  function lodPoint(x, z, palette) {
    const g = land(x, z), [top] = topOf(g.biome, g.h, false, g.island?.top ?? 0), id = B(top), side = B(g.biome === LT_BIOME.HIGHDRY ? "stone" : top);
    lodOut.top = lodOut.ground = g.h + 1;
    for (let k = 0; k < 3; k++) { lodOut.rgb[k] = palette.top[id * 3 + k]; lodOut.side[k] = palette.side[side * 3 + k]; }
    return lodOut;
  }

  return {seed, fields, column, surfaceY: (x, z) => land(x, z).h, biomeAt: (x, z) => land(x, z).biome, lodPoint};
}
