/**
 * Ash Plains (agents/plans/underground_biomes.md; owner msg 301: "so many lame underground areas that don't really feel special"). It was a few numbers on the province, a plain with lava channels.
 * Now a vast, flat, grey plain with two things on it:
 *
 *  - The petrified forest: groves of grey stone trunks, tall and broken, some fallen (plains_geom.js). A trunk is a Petrified Log; the groves are patches of a noise, a few lone ones stand outside them.
 *  - The battlefield at the middle of each lens: the Iron Colossus, a rusted war automaton as tall as a tower, kneeling on a planted sword with a hoard chest in its chest (a ramp of ash runs up its back
 *    to the opening), siege towers, hulls and catapults of Rusted Plate round it, a line of skulls on stakes, craters, bones.
 *  - Creatures: the ash wraith (bestiary/underground/wraith.js). It drifts toward you out of the haze, hits with a cold touch, and keeps away from light: a torch or a lantern is a shield.
 * The ground is flat on purpose (one height, FLOOR_Y) so every piece is a pure function of the seed and the cell. Cost class 2D for the shape; the forest and the battlefield are written only into
 * windows that hold some, into free air.
 */
import {lerp} from "../../noise.js";
import {ID} from "../../blocks.js";
import {CS} from "../../constants.js";
import {UW_DEFAULT} from "../underworld.js";
import {LENSES, patchNoise} from "./kit.js";
import {ISLAND, UW_PROBE_Y, toward, towardPair, uwPlace, UW_WIDE_GROUP} from "./uwkit.js";
import {FLAT_PEAK, FLOOR_Y} from "./dune_geom.js";
import {BATTLE, FOREST, TREE_REACH, treeSite, treeCells, battleColumns, battleCandidates} from "./plains_geom.js";
import {lensesOf, nearColumn, planOf} from "./lens_kit.js";
import {put} from "./nook_props.js";
import {biomePoint, warpFor, warpedOrigin} from "./field.js";

/** The island threshold of the plain (lower than any noise value: no hollows, one ground), how much the roof is lifted over the layer's (blocks) and the dry sea (no lava on the plain). */
const FLAT_LAND = -1.5, ROOF_LIFT = 10, DRY_SEA = -40;
/** Drips left on the roof: the share of the layer's chance. */
const DRIP_SHARE = 0.2;
/** The floor falls in patches of PATCH blocks of one noise (never a roll per cell: that makes a chequer board): over PATCH_ASH it is ash, else grey ash. A side is grey ash. */
const PATCH = 26, PATCH_ASH = 0.25;
/** A trunk stands only where the ground is flat: this many blocks inside the biome's rim (index.js BIOME_EDGE is 10, where the shape numbers are all the biome's). */
const FOREST_RIM = 12;
/** Places probes: columns round the Colossus at this far from its middle (blocks), and how many; a visitor arrives on the open floor facing the giant. */
const PROBE_RING = 46, PROBE_COUNT = 8;
/** Height of the hoard chest over the floor, in the Colossus's chest (plains_geom.js colossus). */
const CHEST_HEIGHT = 13;

/** Pure function. The turn of a lens's scene (quarter turns) and whether the siege tower holds a chest, from the lens's hash. @example sceneOf(5) // {rot: 1, chest: true} */
export const sceneOf = h => ({rot: h & 3, chest: (h & 4) !== 0});

/** The sample points of a battlefield (its middle and a ring at BATTLE.reach), where the plains must be the biome for the scene to stand whole. */
const RING_SAMPLES = 8;

/** Memo of `siteOf`, by seed, biome code and the lens's hash. */
const SITES = new Map();
/**
 * Query (reads the warp noise; memoized). The battlefield of a lens: the first candidate place (plains_geom.js battleCandidates) where the plains stand whole (the plains are the biome, and the ground
 * flat, BATTLE.rim inside the rim, at the middle and on two rings of RING_SAMPLES round it, at BATTLE.reach and half of it), or null.
 *
 * @param {number} seed @param {number} code - the plains' biome code @param {{x: number, z: number, r: number, h: number}} lens - the middle in the world
 * @returns {{x: number, z: number, h: number}|null}
 */
function siteOf(seed, code, lens) {
  const key = `${seed}:${code}:${lens.h}`;
  if (!SITES.has(key)) {
    const at = (x, z) => { const hit = biomePoint(seed, LENSES.warp(seed), LENSES.groups, x, UW_PROBE_Y, z); return hit?.code === code && hit.rim >= BATTLE.rim; };
    const ring = (s, radius) => Array.from({length: RING_SAMPLES}, (_, k) => at(s.x + Math.cos(2 * Math.PI * k / RING_SAMPLES) * radius, s.z + Math.sin(2 * Math.PI * k / RING_SAMPLES) * radius)).every(Boolean);
    const whole = s => at(s.x, s.z) && ring(s, BATTLE.reach) && ring(s, BATTLE.reach / 2);
    SITES.set(key, battleCandidates(lens).find(whole) ?? null);
  }
  return SITES.get(key);
}

/** Command. Writes the battlefields of the lenses of a window that reach the window of a chunk column: every voxel of the scene that stands in it, into free air. */
function buildBattle(env, plan) {
  const {x0, z0, seed} = env;
  for (const lens of plan.lenses) {
    const site = siteOf(seed, plan.code, lens);
    if (!site || !nearColumn(x0, z0, CS, site.x, site.z, BATTLE.reach)) continue;
    const {rot, chest} = sceneOf(site.h), cols = battleColumns(rot, chest);
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const col = cols.at(x0 + x - site.x, z0 + z - site.z);
      if (col) for (let j = 0; j < col.length; j += 2) if (col[j + 1]) put(env, x, FLOOR_Y + 1 + col[j], z, ID[col[j + 1]]);
    }
  }
}

/** Query (reads the warp noise). Whether a trunk's base column is inside the plains with the ground flat, and clear of every battlefield of the window's lenses. */
function treeStands(seed, plan, site) {
  if (plan.lenses.some(l => { const s = siteOf(seed, plan.code, l); return s && Math.hypot(s.x - site.x, s.z - site.z) < BATTLE.clear; })) return false;
  const hit = biomePoint(seed, LENSES.warp(seed), LENSES.groups, site.x, UW_PROBE_Y, site.z);
  return hit?.code === plan.code && hit.rim >= FOREST_RIM;
}

/** Command. Writes the trunks whose voxels reach the window of a chunk column, into free air over the flat floor. */
function buildForest(env, plan) {
  const {x0, z0, seed} = env, cell = FOREST.cell;
  for (let iz = Math.floor((z0 - TREE_REACH) / cell); iz <= Math.floor((z0 + CS + TREE_REACH) / cell); iz++) {
    for (let ix = Math.floor((x0 - TREE_REACH) / cell); ix <= Math.floor((x0 + CS + TREE_REACH) / cell); ix++) {
      const site = treeSite(seed, ix, iz);
      if (!site || !nearColumn(x0, z0, CS, site.x, site.z, TREE_REACH) || !treeStands(seed, plan, site)) continue;
      for (const [dx, dy, dz] of treeCells(site)) put(env, site.x + dx - x0, FLOOR_Y + 1 + dy, site.z + dz - z0, ID.petrified_log);
    }
  }
}

/**
 * Query (reads the warp noise). The battlefield of a lens of the plains for Places, or null.
 *
 * @param {{blob: {x: number, z: number, r: number, h: number, code: number}, seed: number}} o - the context of a biome's Places hooks
 */
function lensSite({blob, seed}) {
  const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z);
  return siteOf(seed, blob.code, {x, z, r: blob.r, h: blob.h});
}

export const ASH_PLAINS = {
  id: "ash_plains", name: "Ash Plains", layer: "underworld", danger: 2,
  place: uwPlace([250, 600], UW_WIDE_GROUP.id),
  island: "grey_ash",
  /**
   * Pure function. Wall block of an exposed cell (paint.js): island cells only. A floor is grey ash with big patches of darker ash, a side is grey ash.
   *
   * @example ASH_PLAINS.wall({floor: true, y: 0}, 3, 0, 0, 1) // 0 (rock that is not an island keeps the layer's block)
   * @example [ID.ash, ID.grey_ash].includes(ASH_PLAINS.wall({floor: true, y: 0}, 4, 5, 5, 1)) // true
   */
  wall: (c, code, wx, wz, seed) => (code !== ISLAND ? 0 : c.floor && patchNoise(seed, "plains", wx, c.y, wz, PATCH) > PATCH_ASH ? ID.ash : ID.grey_ash),
  /**
   * Pure function. The underworld numbers of a column (column.js underworldBiome), blended in by w: one flat dry ground at FLOOR_Y, with the roof lifted. Ribs and spires are gone inside
   * (a gallery is decided whole at its middle: they would stand in the plain and hide the forest).
   *
   * @example ASH_PLAINS.uw({land: 0.2, arches: 1, spires: 1}, 1, 1, 0, 0).spires // 0
   * @example ASH_PLAINS.uw({land: 0.2, sea: 5}, 1, 1, 0, 0).sea // -40
   */
  uw: (u, w) => ({
    ...u, arches: (u.arches ?? 0) * (1 - w), spires: (u.spires ?? 0) * (1 - w), land: lerp(u.land, FLAT_LAND, w), sea: lerp(u.sea ?? 0, DRY_SEA, w), dune: 0, gap: lerp(u.gap ?? 0, ROOF_LIFT, w),
    peak: towardPair("peak", u.peak, [FLAT_PEAK, FLAT_PEAK], w), terrace: toward("terrace", u.terrace, 0, w), fall: toward("fall", u.fall, 0, w), drip: toward("drip", u.drip, UW_DEFAULT.drip * DRIP_SHARE, w),
  }),
  plan: (ctx, D, code) => ({owner: "ash_plains", code, lenses: lensesOf(ctx.bio, code, D.seed)}),
  /** Command. The forest and the battlefields. Every write is a function of the seed and the cell, so each window draws its own part. */
  decorateColumn(env) {
    const plan = planOf(env, "ash_plains");
    if (!plan) return;
    buildBattle(env, plan);
    buildForest(env, plan);
  },
  /** Query. The columns Places tries first: a ring on the open floor round the Colossus nearest the lens's middle (none when no battlefield of the lens stands whole). */
  probes: ctx => {
    const site = lensSite(ctx);
    return site ? Array.from({length: PROBE_COUNT}, (_, k) => [Math.round(site.x + Math.cos(2 * Math.PI * k / PROBE_COUNT) * PROBE_RING), Math.round(site.z + Math.sin(2 * Math.PI * k / PROBE_COUNT) * PROBE_RING)]) : [];
  },
  /** Query (generates blocks). A spot is good when the Colossus stands (its hoard chest is in the chest). */
  spot: (w, x, y, z, ctx) => { const site = lensSite(ctx); return !!site && w.getBlock(site.x, FLOOR_Y + 1 + CHEST_HEIGHT, site.z) === ID.hoard_chest; },
  /** Query. What a visitor looks at on arrival: the Colossus. */
  lookAt: ctx => { const site = lensSite(ctx); return site ? {x: site.x, z: site.z} : null; },
  fog: [0.066, 0.064, 0.062], // cold grey
  haze: 0.9,
  spawns: [["ash_wraith", 3]],
  bed: "plains_hush",
  blurb: "A flat grey plain as far as the haze lets you see, with a forest of trees turned to stone, grey and broken. At the middle a battlefield: a war automaton of rusted iron as tall as a tower, kneeling on its sword, with siege towers and wrecked engines round it and skulls on stakes. Pale wraiths drift out of the haze toward you. They keep away from light.",
  inspect: [
    "Grey ash with a hard crust. Under it, the same again.",
    "A tree trunk of grey stone. The rings are still on the broken top, and so is the bark.",
    "Iron plate rusted brown and orange. A rivet is the size of your hand.",
    "A skull on a stake, grinning at the plain. Somebody put a lot of these in a row.",
    "The wraith is thin and cold. A torch is enough to keep it away.",
  ],
};
