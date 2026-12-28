/**
 * Column generator of the Cinderlands (runs in the world workers and on the main thread): the ground of each biome from fields.js, the lava sea under it, the roof over it
 * with the bedrock lid, ore in the rock, the ground cover (ember seams, spore buds, bone piles), then the features (features.js) and the keeps (keep.js).
 *
 * A column is built from the fields of an 18 x 18 square (the column and a ring of one cell): the ring gives the slope at the edge, which decides where a canyon wall shows rock.
 */
import {makeColumn} from "../../ages/kit.js";
import {blocks} from "../../blocks.js";
import {B, scatter} from "../../ages/gen/common.js";
import {hash3, rand01} from "../../noise.js";
import {createFields, biomeOfCode, CODE} from "./fields.js";
import {drawFeatures, spawnPoints, SEAM, BONE_PILE, BUD, SALT} from "./features.js";
import {keepsNear, drawKeep, inKeep, HALF as KEEP_HALF} from "./keep.js";
import {SEA_Y, TOP_Y, CN_BIOME, ARRIVAL} from "./age.js";

/** A cliff face (ground this many blocks over a neighbour) shows bare rock in the gorges and glowing seams elsewhere. */
const CLIFF = 3;
/** Rock: share of cells that are basalt (the rest is cinderstone), ore chance per rock cell, the depth below the surface where ore starts (the crust is ore free). */
const BASALT_SHARE = 0.3, ORE_CHANCE = 0.012, ORE_DEPTH = 4;
/** Bedrock: the floor's rough top (cells of the layer over y 0 that are bedrock by chance 0.5). */
const BEDROCK_ROUGH = 2;
/** The least gap between the ground and the roof's lowest block (blocks), so a high ridge never meets a drip. */
const HEADROOM = 8;
/** Blocks over a keep's floor that are cleared before it is drawn: past the tallest tree (17 plus its cap) and the keep's own towers (14). */
const KEEP_CLEAR_UP = 40;
/** The slice of the hash salts used for the rock and the ore. */
const SALT_ROCK = 6301, SALT_ORE = 6302;

/**
 * Pure function. The top block and the soil under it for a region at a cell.
 *
 * @param {number} code - the region code (0: plains) @param {boolean} cliff - a steep face @param {number} roll - a hash in [0, 1) of the cell
 * @returns {[string, string]} [top block key, soil block key]
 * @example topOf(0, false, 0.5) // ["cn_ash_turf", "ashsoil"]
 * @example topOf(CODE.GORGE, true, 0.5)[0] // "cn_cinderstone"
 */
export function topOf(code, cliff, roll) {
  switch (code) {
    case CODE.EMBER: return [roll < 0.7 ? "cn_glow_turf" : "cn_ash_turf", "ashsoil"];
    case CODE.GORGE: return cliff ? [roll < 0.18 ? "magmarock" : "cn_cinderstone", "cn_cinderstone"] : ["basalt", "cn_cinderstone"];
    case CODE.BONE: return [roll < 0.06 ? "bone_block" : "cn_bone_dust", "cn_bone_dust"];
    case CODE.SPIRES: return ["basalt", "basalt"];
    case CODE.SHOALS: return ["slagrock", "basalt"];
    default: return ["cn_ash_turf", "ashsoil"];
  }
}

/**
 * Command (reads the column). A spawn point moved up out of any block it was put in (a tree, a spire, a pile of bone drawn over it), so no creature starts inside rock.
 *
 * @param {object} c - the column kit @param {{kind: string, x: number, y: number, z: number}} s
 * @returns {object} the same point, y raised to the first cell with air at the feet and over the head
 */
export function settle(c, s) {
  let y = Math.floor(s.y);
  const blocked = yy => blocks[c.get(Math.floor(s.x), yy, Math.floor(s.z))]?.solid;
  while (y < TOP_Y - 2 && (blocked(y) || blocked(y + 1))) y++;
  return {...s, y};
}

/**
 * Near-pure function (allocates noise tables and caches). The generator of one Cinderlands.
 *
 * @param {number} seed - uint32
 * @returns {{seed: number, fields: object, column: Function, surfaceY: Function, biomeAt: Function, land: Function}}
 */
export function cinderGenerator(seed) {
  const fields = createFields(seed), W = 18, N = W - 2;
  const H = new Int32Array(W * W), CD = new Uint8Array(W * W), RIM = new Float32Array(W * W), ROOF = new Int32Array(W * W);

  /** Command. Builds one chunk column. @param {number} cx @param {number} cz */
  function column(cx, cz) {
    const c = makeColumn(cx, cz), spans = fields.regionsIn(c.x0 - 1, c.z0 - 1, W), keeps = keepsNear(seed, c.x0 + N / 2, c.z0 + N / 2, fields.baseAt, N);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i, x = c.x0 + i - 1, z = c.z0 + j - 1, region = fields.cellRegion(spans, k, x, z);
      CD[k] = region.code; RIM[k] = region.rim;
      H[k] = fields.groundAt(CD[k], RIM[k], x, z, keeps);
      ROOF[k] = Math.max(fields.roofAt(x, z), H[k] + HEADROOM);
    }
    const stone = B("cn_cinderstone"), basalt = B("basalt"), ore = B("cn_cinder_ore"), bedrock = B("bedrock"), lava = B("lava_8");
    for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
      const k = (z - c.z0 + 1) * W + (x - c.x0 + 1), h = H[k], code = CD[k], roof = ROOF[k], low = Math.min(H[k - 1], H[k + 1], H[k - W], H[k + W]);
      const keep = keeps.find(kp => inKeep(kp, x, z)), cliff = h - low >= CLIFF, roll = rand01(hash3(seed + SALT_ROCK, x, 1, z));
      c.biomes[(z - c.z0) * N + (x - c.x0)] = keep ? CN_BIOME.KEEP : h <= SEA_Y && code !== CODE.SHOALS ? CN_BIOME.SHOALS : biomeOfCode(code);
      const [top, soil] = keep ? ["cn_keep_floor", "cn_cinderstone"] : topOf(code, cliff, roll);
      for (let y = 0; y <= BEDROCK_ROUGH; y++) c.set(x, y, z, y === 0 || scatter(seed, x, y, z) < 0.5 ? bedrock : basalt);
      c.layers(x, z, BEDROCK_ROUGH + 1, h, [[B(top), 1], [B(soil), 3], [stone, 999]]);
      for (let y = BEDROCK_ROUGH + 1; y < h - ORE_DEPTH; y++) { // rock: basalt in patches, ore in the cinderstone
        const r = rand01(hash3(seed + SALT_ORE, x, y, z));
        if (r < ORE_CHANCE) c.set(x, y, z, ore);
        else if (r > 1 - BASALT_SHARE * rand01(hash3(seed + SALT_ROCK, x >> 2, y >> 2, z >> 2))) c.set(x, y, z, basalt);
      }
      if (h < SEA_Y) c.box(x, h + 1, z, x, SEA_Y, z, lava);
      c.box(x, roof, z, x, TOP_Y, z, basalt);
      c.set(x, TOP_Y, z, bedrock); c.set(x, TOP_Y - 1, z, bedrock);
      decorate(c, x, z, h, code, cliff, k);
    }
    const here = (x, z) => { const k = (z - c.z0 + 1) * W + (x - c.x0 + 1); return {h: H[k], code: CD[k], rim: RIM[k]}; };
    const ctx = {seed, fields, here, roof: (x, z) => ROOF[(z - c.z0 + 1) * W + (x - c.x0 + 1)]};
    drawFeatures(c, ctx);
    for (const keep of keeps) { // a keep stands on cleared ground: whatever the features grew over its footprint (a tree, a spire, a pile of bone) goes first
      c.box(keep.x - KEEP_HALF, keep.y + 1, keep.z - KEEP_HALF, keep.x + KEEP_HALF, keep.y + KEEP_CLEAR_UP, keep.z + KEEP_HALF, 0);
      drawKeep(c, keep, B);
    }
    for (const s of [...spawnPoints(c, ctx), ...c.spawns.splice(0)]) c.spawns.push(settle(c, s));
    return c.finish();
  }

  /** Command. The ground cover of one cell: glowing seams on the plains, spore buds in the Emberwood, bone piles in the bone fields. */
  function decorate(c, x, z, h, code, cliff, k) {
    if (h <= SEA_Y || Math.hypot(x, z) < ARRIVAL.clear) return;
    const r = rand01(hash3(seed + SALT.seam, x, 3, z));
    if (code === CODE.EMBER) { if (r < BUD) c.set(x, h + 1, z, B("cn_spore_bud")); }
    else if (code === CODE.BONE) { if (r < BONE_PILE) { c.set(x, h + 1, z, B("bone_block")); if (r < BONE_PILE / 3) c.set(x, h + 2, z, B("bone_block")); } }
    else if (code === 0 || code === CODE.SPIRES) { if (r < SEAM) c.set(x, h, z, B("magmarock")); }
    if (cliff && code !== CODE.GORGE && r > 1 - SEAM * 3) c.set(x, h, z, B("magmarock"));
  }

  /** Query. The ground height (the lava's surface where the ground is under it) at a cell: what spawning and the map call the surface. */
  const surfaceY = (x, z) => Math.max(fields.land(x, z).h, SEA_Y);

  return {seed, fields, column, surfaceY, biomeAt: (x, z) => fields.land(x, z).biome, land: fields.land};
}
