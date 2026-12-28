/**
 * Ash Dunes (agents/plans/underground_biomes.md, U1; owner msg 301: "so many lame underground areas that don't really feel special"). It was one dry plain of grey ash with ripples. Now:
 *
 *  - Shape: towering wind-sculpted dunes. A row of crests across the wind, a gentle slope up the windward side and a steep fall down the lee, up to 50 blocks high, their lines bending and their
 *    heights varying (underworld.js `towers`). Over them the small wind ripples. Soft dense haze hangs over all of it (`haze`), and every few minutes an ash storm blows through (ash_storm.js).
 *  - The Great Worm: at the middle of each lens the dunes part round a wide basin and the bones of a dune worm as long as a street lie in it, its skull on a long neck 40 blocks up with amber in the
 *    sockets (dune_bones.js). A hoard chest lies under the middle arch.
 *  - Ruins: sandstone gates, towers and one giant head stand half buried in scoops of the dunes (dune_geom.js), some with a chest.
 *  - Creatures: the ash ox (a herd that grazes the ashbloom) and the dune worm, now big enough to see coming (bestiary/underground/ash.js): it runs under the ash toward you trailing dust,
 *    rumbles, and breaches. The counter is to read the line and stand on rock, or on the ruins.
 * Cost class 2D for the shape (underworld numbers per column); the bones and the ruins are written only into windows that hold one, each a pure function of the seed and the cell.
 */
import {lerp} from "../../noise.js";
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {UW_DEFAULT} from "../underworld.js";
import {LENSES, patchNoise} from "./kit.js";
import {ISLAND, UW_PROBE_Y, toward, towardPair, uwPlace} from "./uwkit.js";
import {EYE} from "./fossil_bones.js";
import {toLocal, fromLocal} from "./fossil_site.js";
import {wormModel, CHEST, MIDDLE_U} from "./dune_bones.js";
import {FLAT_PEAK, FLOOR_Y, RUIN, RUIN_REACH, basinOpen, ruinOpen, ruinSite, ruinColumns} from "./dune_geom.js";
import {lensesOf, nearColumn, planOf} from "./lens_kit.js";
import {put} from "./nook_props.js";
import {biomePoint, warpFor, warpedOrigin} from "./field.js";

/** Island threshold of the dunes (lower is more land: this leaves a few wind-scoured hollows of bare rock), of the flat places (no hollow at all), the height of the great dunes (blocks), how much taller than FLAT_PEAK the ground's base is in the open (blocks), ripple height (blocks), roof lift (blocks), and the dry sea level offset (-40 or lower leaves the sea bed bare). */
const LAND = -0.55, FLAT_LAND = -1.5, TOWERS = 50, PEAK_SPREAD = 6, RIPPLE = 3, ROOF_LIFT = 18, DRY_SEA = -40;
/** Drips left on the roof: the share of the layer's chance. */
const DRIP_SHARE = 0.2;
/** The walls fall in patches of PATCH blocks of one noise (never a roll per cell: that makes a chequer board): over PATCH_DARK a floor is ash, else grey ash; on a side, bands of ash BAND_HEIGHT blocks thick over BAND_AT. */
const PATCH = 14, PATCH_DARK = 0.5, BAND_AT = 0.55, BAND_WAVE = 0.7;
/** Chance per floor cell of grey ash that an ashbloom grows on it. */
const BLOOM_CHANCE = 0.012;
/** The fog distance inside the dunes as a share of the plain cave's (under 1: denser haze; render.js fogScale), and the least depth of an ash storm's haze (ash_storm.js). */
const HAZE = 0.85;
/** Places probes: columns round the skeleton at this far from its middle (blocks), and how many; a visitor arrives on the basin floor facing the bones. */
const PROBE_RING = 40, PROBE_COUNT = 8;
/** How far from a lens's middle the bones reach (blocks), and the bone piles round the chest: [u, v] offsets. */
const BONES_REACH = 52, CHEST_PILES = [[1, 1], [-1, 1], [0, -1]];

/**
 * Pure function. The place of the Great Worm's bones for a lens: its middle column and how it is turned (axis along x or z, and which way its head points), from the lens's hash.
 *
 * @param {number} x @param {number} z - the lens's middle (world) @param {number} h - the lens's hash
 * @returns {{cx: number, cz: number, axis: number, flip: number, vflip: number}}
 * @example boneSite(10.4, -3.2, 0) // {cx: 10, cz: -4, axis: 0, flip: -1, vflip: -1}
 */
export const boneSite = (x, z, h) => ({cx: Math.floor(x), cz: Math.floor(z), axis: h & 1, flip: h & 2 ? 1 : -1, vflip: h & 4 ? 1 : -1});

/** Pure function. The world column of the hoard chest of a bone site. @example fromLocal(boneSite(0, 0, 0), 8, 0) // the chest is MIDDLE_U blocks along the spine from the middle */
export const chestCell = site => fromLocal(site, CHEST.u - MIDDLE_U, CHEST.v);

/** Command. Writes the Great Worm's bones of a lens into the window of a chunk column: the skeleton by column, the chest and a few bone piles round it. */
function buildBones(env, lens) {
  const {x0, z0} = env, site = boneSite(lens.x, lens.z, lens.h), model = wormModel();
  if (!nearColumn(x0, z0, CS, site.cx, site.cz, BONES_REACH)) return;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const [u, v] = toLocal(site, x0 + x, z0 + z), col = model.at(u + MIDDLE_U, v);
    if (col) for (let j = 0; j < col.length; j += 2) put(env, x, FLOOR_Y + 1 + col[j], z, col[j + 1] === EYE ? ID.fo_amber_clear : ID.bone_block);
  }
  const [cx, cz] = chestCell(site);
  put(env, cx - x0, FLOOR_Y + 1, cz - z0, ID.hoard_chest);
  for (const [du, dv] of CHEST_PILES) { const [px, pz] = fromLocal(site, CHEST.u - MIDDLE_U + du, CHEST.v + dv); put(env, px - x0, FLOOR_Y + 1, pz - z0, ID.dg_bones); }
}

/**
 * Query (reads the warp noise). Whether a ruin site is built: its middle lies inside the dunes with at least RUIN.rim blocks to the rim (the field is asked through kit.js LENSES, which
 * biomes/index.js fills: a biome file may not import index.js), and it is not near the middle of a lens (the basin's slope).
 *
 * @param {number} seed @param {number} code - the dunes' biome code @param {{x: number, z: number}} site @param {{x: number, z: number}[]} lenses
 */
function ruinStands(seed, code, site, lenses) {
  if (lenses.some(l => Math.hypot(l.x - site.x, l.z - site.z) < RUIN.clear)) return false;
  const hit = biomePoint(seed, LENSES.warp(seed), LENSES.groups, site.x, UW_PROBE_Y, site.z);
  return hit?.code === code && hit.rim >= RUIN.rim;
}

/** Command. Writes the ruins whose voxels reach the window of a chunk column. A voxel is written into air only, so the dunes cover a ruin's lower walls and the ruin stands up out of them. */
function buildRuins(env, plan) {
  const {x0, z0, seed} = env;
  for (let iz = Math.floor((z0 - RUIN_REACH) / RUIN.cell); iz <= Math.floor((z0 + CS + RUIN_REACH) / RUIN.cell); iz++) {
    for (let ix = Math.floor((x0 - RUIN_REACH) / RUIN.cell); ix <= Math.floor((x0 + CS + RUIN_REACH) / RUIN.cell); ix++) {
      const site = ruinSite(seed, ix, iz);
      if (!site || !nearColumn(x0, z0, CS, site.x, site.z, RUIN_REACH) || !ruinStands(seed, plan.code, site, plan.lenses)) continue;
      const cols = ruinColumns(site.kind, site.chest, site.rot);
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const col = cols.at(x0 + x - site.x, z0 + z - site.z);
        if (col) for (let j = 0; j < col.length; j += 2) if (col[j + 1]) put(env, x, FLOOR_Y + 1 + col[j], z, ID[col[j + 1]]);
      }
    }
  }
}

export const ASH_DUNES = {
  id: "ash_dunes", name: "Ash Dunes", layer: "underworld", danger: 3,
  place: uwPlace([120, 220]),
  island: "grey_ash",
  /**
   * Pure function. Wall block of an exposed cell (paint.js): island cells only, in patches and bands: a floor is grey ash with patches of darker ash, a side is grey ash with bands of ash. The roof and ribs keep the layer's basalt.
   *
   * @example ASH_DUNES.wall({floor: true, y: 0}, 3, 0, 0, 1) // 0 (rock that is not an island keeps the layer's block)
   * @example [ID.ash, ID.grey_ash].includes(ASH_DUNES.wall({floor: true, y: 0}, 4, 5, 5, 1)) // true
   */
  wall: (c, code, wx, wz, seed) => {
    if (code !== ISLAND) return 0;
    const n = patchNoise(seed, "dunes", wx, c.y, wz, PATCH);
    if (c.floor) return n > PATCH_DARK ? ID.ash : ID.grey_ash;
    return Math.sin(c.y * BAND_WAVE + n * 3) > BAND_AT ? ID.ash : ID.grey_ash;
  },
  /**
   * Pure function. The underworld numbers of a column (column.js underworldBiome), blended in by w: towering dunes in the open, flat floor in the basin at the lens's middle and on the pad of each ruin.
   * The hit carries `rim` and `r`, so the distance from the middle is r - rim.
   *
   * Rib galleries and spires are gone inside (they would stand in the basin and hide the bones): a gallery is decided at its middle, so it is whole or absent.
   *
   * @example ASH_DUNES.uw({land: 0.2, arches: 1}, 1, 1, 0, 0, {rim: 1, r: 200}).arches // 0
   * @example ASH_DUNES.uw({land: 0.2}, 1, 1, 0, 0, {rim: 1, r: 200}).towers // 0 (the middle of the lens: the basin is flat)
   * @example ASH_DUNES.uw({land: 0.2}, 1, 1, 0, 0, {rim: 100, r: 200}).towers > 0 // true (100 blocks out: dunes)
   */
  uw: (u, w, seed, x, z, hit) => {
    const open = Math.min(basinOpen(hit ? hit.r - hit.rim : Infinity), ruinOpen(seed, x, z));
    return {
      ...u, arches: (u.arches ?? 0) * (1 - w), spires: (u.spires ?? 0) * (1 - w), land: lerp(u.land, lerp(FLAT_LAND, LAND, open), w), sea: lerp(u.sea ?? 0, DRY_SEA, w), dune: RIPPLE * open * w, towers: TOWERS * open * w, gap: lerp(u.gap ?? 0, ROOF_LIFT, w),
      peak: towardPair("peak", u.peak, [FLAT_PEAK, FLAT_PEAK + PEAK_SPREAD * open], w), terrace: toward("terrace", u.terrace, 0, w), fall: toward("fall", u.fall, 0, w),
      drip: toward("drip", u.drip, UW_DEFAULT.drip * DRIP_SHARE, w),
    };
  },
  plan: (ctx, D, code) => ({owner: "ash_dunes", code, lenses: lensesOf(ctx.bio, code, D.seed)}),
  /** Command. Grows an ashbloom on some floor cells of grey ash (decorate.js: cell {x, y, z, wx, wz, c, floor, r}). */
  decorate(env, {x, y, z, c, floor, r}) {
    if (!floor || c !== 0 || r >= BLOOM_CHANCE) return;
    const i = colIndex(x, y - env.wy0, z);
    if (env.w[i] === 0 && env.w[colIndex(x, y - 1 - env.wy0, z)] === ID.grey_ash) env.w[i] = ID.ashbloom;
  },
  /** Command. The Great Worm's bones at the middle of each lens, and the ruins. Every write is a function of the seed and the cell, so each window draws its own part. */
  decorateColumn(env) {
    const plan = planOf(env, "ash_dunes");
    if (!plan) return;
    for (const lens of plan.lenses) buildBones(env, lens);
    buildRuins(env, plan);
  },
  /** Query. The columns Places tries first: a ring on the basin floor round the skeleton (the lens is warped, so its middle is the warped origin of the blob). */
  probes: ({blob, seed}) => {
    const [cx, cz] = warpedOrigin(warpFor(seed), blob.x, blob.z);
    return Array.from({length: PROBE_COUNT}, (_, k) => [Math.round(cx + Math.cos(2 * Math.PI * k / PROBE_COUNT) * PROBE_RING), Math.round(cz + Math.sin(2 * Math.PI * k / PROBE_COUNT) * PROBE_RING)]);
  },
  /** Query (generates blocks). A spot is good when the lens has its bones (another biome that outranks the dunes may cover the middle): the hoard chest lies on the floor. */
  spot: (w, x, y, z, {blob, seed}) => { const [cx, cz] = warpedOrigin(warpFor(seed), blob.x, blob.z), [kx, kz] = chestCell(boneSite(cx, cz, blob.h)); return w.getBlock(kx, FLOOR_Y + 1, kz) === ID.hoard_chest; },
  /** Query. What a visitor looks at on arrival: the skull's neck, over the middle of the skeleton. */
  lookAt: ({blob, seed}) => { const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z); return {x, z}; },
  fog: [0.085, 0.078, 0.070], // a pale grey haze
  haze: HAZE,
  storm: true,
  spawns: [["ash_ox", 3], ["dune_worm", 3]],
  bed: "dune_song",
  blurb: "Grey dunes as tall as a tower, combed by the wind into long crests with a steep side and a gentle side, under a soft haze. A basin at the middle holds the bones of a dune worm as long as a street, its skull on a long neck over the arches of its spine. Sandstone gates and towers stand half buried in the sand. Every few minutes an ash storm blows through. Something moves under the sand.",
  inspect: [
    "Grey ash, fine as flour. Wind has combed it into crests, a gentle slope on the windward side and a steep fall on the lee.",
    "Hoofprints, and beside them a long smooth furrow, as if something had been dragged under the ash.",
    "No lava here. It drained away and left the ash.",
    "Sandstone, cut square and carved, with a dune against one side of it. Whoever built it did not expect the sand.",
    "A bone as thick as a tree. The worm that left it was longer than a street.",
  ],
};
