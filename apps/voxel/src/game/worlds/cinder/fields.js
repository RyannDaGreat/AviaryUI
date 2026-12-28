/**
 * The land of the Cinderlands as pure fields of (x, z): ground height, roof height and biome. Shared by the column generator (gen.js), the far land
 * (lodPoint), the spawner (spawns.js), the places and the demos.
 *
 * Where each biome lies comes from the machinery the Underworld biomes use (deep/biomes/field.js: blobs of a jittered grid, their edge bent by a warp noise);
 * here the blobs are flat discs (a 2D region: the lens is thicker than the column is tall). Ash Plains is the ground between the discs. At a disc's rim the
 * biome's height blends into the plains (`rim` distance, EDGE blocks), so no cliff marks a border.
 *
 * Shape of the ground, from coarse to fine: `cont`, a slow swell that makes seas and ridges; the biome's own shape on top (a canyon cut, a plateau, an islet
 * field); `detail`, a few blocks of ripple. Where the ground is at or under SEA_Y the cell holds lava up to SEA_Y. The roof is a slow swell round ROOF_Y with the
 * Underworld's hanging drips (deep/underworld.js dripAt). The flat arrival apron at the origin and the keeps (keep.js) are cut into the ground last.
 */
import {makeNoise, fbm2, smoothstep, lerp} from "../../noise.js";
import {placementGroups, biomePoint, biomeColumn} from "../../deep/biomes/field.js";
import {dripAt} from "../../deep/underworld.js";
import {SEA_Y, ROOF_Y, ARRIVAL_Y, ARRIVAL, MOUNT_TOP, CN_BIOME} from "./age.js";
import {keepsNear, keepGrade} from "./keep.js";

/** Noise scales (blocks per noise unit): the continental swell, the ripple, the canyon line, the roof swell, the roof's drip field. */
const CONT_SCALE = 240, DETAIL_SCALE = 26, CANYON_SCALE = 90, ROOF_SCALE = 120, DRIP_FIELD_SCALE = 90, ISLET_SCALE = 30;
/** Blocks of blend at a biome's rim: the biome's height leans into the plains over this distance. */
export const EDGE = 56;
/** A region's code is its biome id minus ASH, plus 1 (0 is "no region": the plains). */
export const CODE = Object.fromEntries(Object.entries(CN_BIOME).filter(([k]) => k !== "ASH" && k !== "KEEP").map(([k, id]) => [k, id - CN_BIOME.ASH + 1]));
/** Pure function. The biome id of a region code (0: the plains). @example biomeOfCode(CODE.EMBER) // 151 */
export const biomeOfCode = code => code ? code - 1 + CN_BIOME.ASH : CN_BIOME.ASH;

/**
 * The placement group: one grid of 520 block cells with a quarter of the cells empty. The reach rule of field.js caps a radius at 1.2 x cell - warp - half a column,
 * so 520 allows radii to 560 less the warp: discs 300 to 1000 blocks across, a few minutes of walking each, plains between them.
 */
const GROUP = {id: "cn_big", cell: 520, none: 1.1};
/** A region's placement row: a flat disc (the lens is 400 thick and clipped far above and below the column, so it has no height of its own). */
const place = (radius, weight = 1) => ({group: GROUP.id, weight, radius, half: [200, 200], y: [0, 0], clip: [1000, -1000]});
const ROWS = [
  {code: CODE.EMBER, id: "cn_ember", place: place([180, 480], 1.2)},
  {code: CODE.GORGE, id: "cn_gorge", place: place([160, 420])},
  {code: CODE.BONE, id: "cn_bone", place: place([180, 460])},
  {code: CODE.SPIRES, id: "cn_spires", place: place([150, 400])},
  {code: CODE.SHOALS, id: "cn_shoals", place: place([140, 380], 0.9)},
];
export const PLACEMENT = placementGroups([GROUP], ROWS);

/** Roof: swell amplitude (blocks) and the share of cells with no drip chance by default (the plains have a few long drips, the forest hangs thick with short ones). */
const ROOF_SWELL = 7, DRIP_CHANCE = 0.4;

/** The arrival stays Ash Plains: no region within this many blocks of the origin (a region's rim distance counts from here outward, so the ground blends in smoothly). */
const ORIGIN_PLAINS = 110;

/**
 * Pure function. A region hit with the origin kept clear: plains inside ORIGIN_PLAINS, and the rim distance capped by the distance outside it.
 *
 * @example clearOrigin(2, 300, 10, 0) // {code: 0, rim: Infinity}
 * @example clearOrigin(2, 300, 160, 0) // {code: 2, rim: 50}
 * @example clearOrigin(2, 30, 500, 0) // {code: 2, rim: 30}
 */
export function clearOrigin(code, rim, x, z) {
  const out = Math.hypot(x, z) - ORIGIN_PLAINS;
  return out <= 0 ? {code: 0, rim: Infinity} : {code, rim: Math.min(rim, out)};
}

/**
 * Near-pure function (allocates noise tables). The fields of one world.
 *
 * @param {number} seed - uint32
 * @returns {{seed: number, land: Function, regionAt: Function, regionsIn: Function, roofAt: Function, grounds: Function, noise: object}}
 */
export function createFields(seed) {
  const N = {cont: makeNoise(seed, "cn_cont"), detail: makeNoise(seed, "cn_detail"), canyon: makeNoise(seed, "cn_canyon"), roof: makeNoise(seed, "cn_roof"),
    drip: makeNoise(seed, "cn_drip"), islet: makeNoise(seed, "cn_islet"), wa: makeNoise(seed, "cn_warp_a"), wb: makeNoise(seed, "cn_warp_b"), hill: makeNoise(seed, "cn_hill")};
  const warp = {a: N.wa.n2, b: N.wb.n2};

  /** Pure function of position. How high the biome of a region code makes the ground over the sea (blocks, before the arrival and the keeps), the plains' own value if code is 0. */
  function elevation(code, x, z) {
    const cont = fbm2(N.cont.n2, x / CONT_SCALE, z / CONT_SCALE, 3), ripple = N.detail.n2(x / DETAIL_SCALE, z / DETAIL_SCALE);
    switch (code) {
      case CODE.EMBER: return 7 + 6 * cont + 3 * N.hill.n2(x / 60, z / 60) + 0.8 * ripple;
      case CODE.GORGE: {
        const line = 1 - Math.abs(N.canyon.n2(x / CANYON_SCALE, z / CANYON_SCALE)), cut = smoothstep(0.84, 0.95, line), plateau = 15 + 3 * cont + 0.8 * ripple;
        return plateau - cut * (plateau + 8);
      }
      case CODE.BONE: return 9 + 3.5 * cont + 1.2 * ripple + 2 * Math.max(0, N.hill.n2(x / 22, z / 22) - 0.5);
      case CODE.SPIRES: return 5 + 5 * cont + 1.5 * ripple;
      case CODE.SHOALS: { const isle = fbm2(N.islet.n2, x / ISLET_SCALE, z / ISLET_SCALE, 2); return -9 + 12 * smoothstep(0.22, 0.5, isle) + 2 * cont; }
      default: return 4 + 9 * cont + 2.2 * ripple;
    }
  }

  /** Pure function of position. The ground height (y of the top solid block) before the keeps: the biome blended into the plains, with the arrival apron cut in. */
  function baseGround(code, rim, x, z) {
    let e = elevation(0, x, z);
    if (code) e = lerp(e, elevation(code, x, z), smoothstep(0, EDGE, rim));
    let h = SEA_Y + e;
    const d = Math.hypot(x, z);
    if (d < ARRIVAL.clear + ARRIVAL.fade) h = lerp(ARRIVAL_Y, h, smoothstep(ARRIVAL.clear, ARRIVAL.clear + ARRIVAL.fade, d));
    return h;
  }

  /** Query. The ground height before the keeps at a cell (a keep's site test reads it). */
  const baseAt = (x, z) => { const {code, rim} = regionAt(x, z); return baseGround(code, rim, x, z); };

  /** Pure function of position. The ground height (y of the top solid block): the base ground with the keeps cut in, clamped to the world. */
  function groundAt(code, rim, x, z, keeps = keepsNear(seed, x, z, baseAt)) {
    let h = baseGround(code, rim, x, z);
    for (const keep of keeps) h = keepGrade(keep, x, z, h);
    return Math.max(SEA_Y - 30, Math.min(MOUNT_TOP, Math.round(h)));
  }

  /** Query. The region at one point: {code, rim} or {code: 0, rim: Infinity} on the plains. */
  function regionAt(x, z) {
    const hit = biomePoint(seed, warp, PLACEMENT, x, 0, z);
    return hit ? clearOrigin(hit.code, hit.rim, x, z) : {code: 0, rim: Infinity};
  }

  /** Query. The region spans of a square of cells (field.js biomeColumn): a chunk column and its ring. Read one cell with `cellRegion`. */
  const regionsIn = (x0, z0, side) => biomeColumn(seed, warp, PLACEMENT, x0, z0, side);

  /** Pure function. The region of cell k of `regionsIn(...)` at world (x, z): {code, rim}, the plains where no span lies or the origin is kept clear. */
  const cellRegion = (spans, k, x, z) => spans.start[k] < spans.start[k + 1] ? clearOrigin(spans.code[spans.start[k]], spans.rim[spans.start[k]], x, z) : {code: 0, rim: Infinity};

  /** Pure function of position. The lowest block of the roof over a cell (y): a swell round ROOF_Y with the drips hanging from it. */
  function roofAt(x, z) {
    const swell = Math.round(ROOF_SWELL * N.roof.n2(x / ROOF_SCALE, z / ROOF_SCALE)), field = 0.5 + 0.5 * N.drip.n2(x / DRIP_FIELD_SCALE, z / DRIP_FIELD_SCALE);
    return ROOF_Y + swell - dripAt(seed, x, z, field, DRIP_CHANCE);
  }

  /** Query. Everything a cell needs: ground height, biome id, whether the ground is under the lava, the roof. */
  function land(x, z) {
    const {code, rim} = regionAt(x, z), h = groundAt(code, rim, x, z);
    return {h, code, rim, biome: biomeOfCode(code), lava: h < SEA_Y, roof: roofAt(x, z)};
  }

  return {seed, land, regionAt, regionsIn, cellRegion, roofAt, groundAt, baseAt, noise: N};
}
