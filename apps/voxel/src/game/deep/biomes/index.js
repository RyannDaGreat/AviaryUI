/**
 * The underground biomes of the deep (agents/plans/underground_biomes.md): the registry, the placement groups, and the queries the
 * generator and the main thread ask. One file per biome in this folder exports its record; BIOMES lists them.
 *
 * A biome record (only `id`, `name` and `place` are required; the generator falls back to the layer's own character for every missing hook):
 *   id, name: key and display name; `layer`: the layer id it belongs to (for the palette checks and the Places menu)
 *   place: the field.js placement row {group, weight, radius, half, y, clip, up?, down?, first?} (`first: true` puts the lens before every other lens where they overlap, so a built city is never cut by a bigger biome; buried_halls.js)
 *   cave, tunnel: cave numbers that replace the province's inside the biome (blended toward the rim)
 *   plan(ctx, D, code): called once per chunk column that holds the biome (column.js, cached with the column context); returns the biome's 2D pattern of
 *     the column (typically typed arrays indexed by ctxIndex; use eachSpan to fill only where the biome is). Reads ctx.bio (spans), ctx.x0, ctx.z0, D.
 *     A 2D pattern is never written inside `shaper`: it would be redone for every row of the slab.
 *   shaper(v, x, y, z, w, col, i, D, plan, k): returns a new cave value (above 0 is air) for a cell; `w` is the blend weight (0 at the rim, 1 inside),
 *     col.mid[i], col.lo[i], col.hi[i] the blob's middle height and the span here, D the generator ({seed, N}), plan the column's plan (null without
 *     a `plan`), k the cell's ctxIndex
 *   pool: {liquid: "water" | "lava", top}: every cave cell of the biome at or under mid + top (blocks; flat in a blob) is that liquid; `top` may be a
 *     function (plan, k) => blocks, for a surface that differs from column to column
 *   dry: true (or 0..1): the layer's own liquid table is lowered toward the layer's bottom by that share (times the blend), so the biome has no standing
 *     water or lava of the layer
 *   waterBlock: block key painted in place of water for the biome's water cells (a resin pool: the same cells, another block)
 *   floors: true when the biome cuts through the rock floor between two layers (a chasm)
 *   inner: block key of the rock inside its walls; wall(c, code, x, z, seed): block id of an exposed solid cell (c: paint.js wallBlock's argument), 0 = the layer's
 *   innerAt(code, y): block key of the mass inside a cell of the mask code at height y (a falsy answer means `inner` / the layer's own); the Glass Spires tint their needles by height
 *   island: block key of the mass inside its islands (the underworld; the layer's cinder glass without it)
 *   ores: [[block id, share]] of its walls instead of the layer's
 *   noOres: true when the walls of the biome never show ore (a built city; buried_halls.js)
 *   wall(c, code, x, z, seed, plan, k): the last two are the biome's own column plan (`plan`) and the cell's column index, for a biome whose blocks follow a layout
 *   keepLayer: true when the background decorations of the layer (stone drips, seaweed, ember lilies) still grow inside the biome
 *   signature: the decoration set of a region (regions.js): "forest" (giant fungus and glow turf cover),
 *     "spores" (the cover without giants), "flooded" (drips, seaweed, kelp), "dripstone" (many drips). The layer no longer carries these: a cell with none grows plain stone
 *   decorate(env, cell): grows plants and landmarks into an air cell of the biome (decorate.js env and cell); decorateColumn(env, cells): once per window
 *   uw(u, w, seed, x, z): adjusts the underworld numbers of a column inside the biome (the keys at the head of underworld.js, blended by w)
 *   fog: linear rgb the deep fog leans toward inside the biome (game.js, probe.js); danger: 0..5
 *   flicker: {amp, hz}: the light breathes by up to `amp` (a share of the brightness) about `hz` times a second inside the biome (probe.js `flicker`, render.js)
 *   heat: 0..1 strength of a heat shimmer inside the biome: the scene wobbles a little, as seen through hot air over lava (probe.js `heat`, shaders/heat.js, shaders/post.js)
 *   ambient: a factor on the deep band's least light inside the biome (layers.js caveAmbient; probe.js eases it), for rock so dark that the plain floor leaves it black
 *   spawns: [[kind, weight, flags?]] the creatures that spawn here (spawns.js); flags {water: true} for a kind that lives in water, {margin: true} for one
 *     that may also spawn up to MARGIN blocks past the biome's rim. Inside a biome these replace the layer's own cave creatures for the kinds' medium.
 *   boss: the keeper kind that comes near a hoard chest of the biome (lairs.js; the chest itself comes from the biome's decorate, see nooks.js `lair`)
 *   spot(w, x, y, z, {blob, seed}): an extra test of the Places standing spot (places.js findBiomeSpot): Still Cenote wants a shore, not a side cave; `lookAt({blob, seed})` -> {x, z}: the spot faces that point (the Silk Warren faces its Great Web)
 *   bed: name of an ambience bed (sound/ambience.js BEDS) that plays inside the biome; blurb: the Places row's text (places.js); inspect: lines for the
 *     inspect registry (inspect.js), said for any block looked at inside the biome
 *
 * Placement rows are either group rows or core rows (field.js placementGroups): `place: {core: "<id of another biome>", scale, half, y, clip}` puts the
 * biome as a second lens at the middle of every lens of the other.
 *
 * Codes: a biome's code is its index in BIOMES plus 1 (0 is "no biome"). Codes live only in generator memory, never in saves.
 */
import {ASH_DUNES} from "./ash_dunes.js";
import {LAVA_DELTA} from "./lava_delta.js";
import {STILL_CENOTE} from "./still_cenote.js";
import {ROOT_MAT} from "./root_mat.js";
import {VEIN_TERRACES} from "./vein_terraces.js";
import {SALT_BED} from "./salt_bed.js";
import {MOON_MEADOW} from "./moon_meadow.js";
import {HANGING_CAPS} from "./hanging_caps.js";
import {EMBER_ORCHARD} from "./ember_orchard.js";
import {COLUMN_HALL} from "./column_hall.js";
import {GLOWWORM_CAVE} from "./glowworm_cave.js";
import {NOOKS} from "./nooks.js";
import {NOOKS2} from "./nooks2.js";
import {makeFallsReach} from "./falls_reach.js";
import {CAMP_RATES, campify} from "./camps2.js";
import {GROUPS as UPPER, LENSES} from "./kit.js";
import {UW_BIG_GROUP, UW_DELTA_GROUP, UW_WIDE_GROUP, UW_CITY_GROUP} from "./uwkit.js";
import {GLOWCAP_FOREST} from "./glowcap_forest.js";
import {SPORE_MAZE, DROWNED_GALLERIES, DRIPSTONE_GROVE, CLAY_BEDS, LODESTONE_MASS, SINTER_SPRINGS} from "./regions.js";
import {GLASS_HOLLOWS} from "./glass_hollows.js";
import {GEODE_FIELD} from "./geode_field.js";
import {CRYSTAL_GARDEN} from "./crystal_garden.js";
import {ASH_PLAINS} from "./ash_plains.js";
import {OBSIDIAN_SPIRES, LAVA_FALLS, LONG_DRIPS, GLASS_SPIRES} from "./uwregions.js";
import {EMBER_SPIRES} from "./ember_spires.js";
import {RIB_HALLS} from "./rib_halls.js";
import {CINDER_SHOALS} from "./cinder_shoals.js";
import {LAVA_LAKES} from "./lava_lakes.js";
import {MAGMA_FIELD} from "./magma_field.js";
import {placementGroups, biomeColumn, biomePoint, blobOf, coreBlobs, spanAt, spanWeight, eachSpan, warpFor} from "./field.js";

/**
 * Placement groups in priority order (pockets first, so a pocket inside a big biome wins). Cell sizes are in blocks; `none` is the weight of
 * a cell that holds no biome (every group keeps some, so no biome fills its band).
 */
export const GROUPS = [UW_BIG_GROUP, UW_DELTA_GROUP, UW_WIDE_GROUP, UPPER.mo_pocket, UPPER.mo_small, UPPER.mo_mid, UPPER.mo_large, UPPER.mo_huge, UPPER.mo_rare, UPPER.mo_nook, UPPER.mo_nook2, UPPER.mo_geode, UPPER.mo_falls, UW_CITY_GROUP];

/** Falls Reach, the waterfall cavern (falls_reach.js, falls_layout.js): the water Falls Reach; the old lava one is Lava Falls (uwregions.js). */
export const FALLS_REACH = makeFallsReach();

/** The biomes, in the order their codes are given. Append new biomes at the end. */
export const BIOMES = [ASH_DUNES, LAVA_DELTA, STILL_CENOTE, ROOT_MAT, VEIN_TERRACES, SALT_BED, MOON_MEADOW, HANGING_CAPS, EMBER_ORCHARD, COLUMN_HALL,
  CRYSTAL_GARDEN, GEODE_FIELD, GLOWCAP_FOREST, SPORE_MAZE, MAGMA_FIELD, LAVA_LAKES, DROWNED_GALLERIES, DRIPSTONE_GROVE, CLAY_BEDS, LODESTONE_MASS, SINTER_SPRINGS, GLASS_HOLLOWS,
  ASH_PLAINS, RIB_HALLS, OBSIDIAN_SPIRES, LAVA_FALLS, CINDER_SHOALS, LONG_DRIPS, GLASS_SPIRES, GLOWWORM_CAVE, ...NOOKS, ...NOOKS2, FALLS_REACH, EMBER_SPIRES];
for (const b of BIOMES) if (CAMP_RATES[b.id]) campify(b); // the hostile camps of the nooks (camps2.js)

/** Pure function. The placement groups with their rows (checked when this file loads). */
export const PLACEMENT = placementGroups(GROUPS, BIOMES.map((b, i) => ({code: i + 1, id: b.id, place: b.place})));

/** Blocks of blend at a biome's rim and its top and bottom (cave numbers lean from the layer's to the biome's over this distance). */
export const BIOME_EDGE = 10;

LENSES.groups = PLACEMENT; LENSES.warp = seed => warpFor(seed); // for the plans that need the middle of their own lens (kit.js LENSES)

/** Pure function. The biome record of a code, or null for 0. @example biomeOf(0) // null */
export const biomeOf = code => code ? BIOMES[code - 1] : null;

/**
 * Query (reads the warp noise). The biome spans of a square of cells (a chunk column and its ring): see field.js biomeColumn.
 *
 * @param {number} seed @param {number} x0 @param {number} z0 - world position of cell 0 @param {number} side
 * @returns {object}
 */
export const biomeSpans = (seed, x0, z0, side) => biomeColumn(seed, warpFor(seed), PLACEMENT, x0, z0, side);

/**
 * Query (reads the warp noise). The biome at a world cell, or null: {biome, code, lo, hi, mid, rim}.
 *
 * @param {number} seed @param {number} x @param {number} y @param {number} z
 * @returns {object|null}
 */
export function biomeAt(seed, x, y, z) {
  if (!BIOMES.length || y >= 0) return null;
  const p = biomePoint(seed, warpFor(seed), PLACEMENT, x, y, z);
  return p && {biome: biomeOf(p.code), ...p};
}

/**
 * Query (reads the warp noise). The biome at a cell of a world's terrain, or null: always null in an Age (`terrain.age`: linked worlds have no deep
 * biomes) and above the deep band. The main thread asks this for spawns, fog, sound and the inspect lines.
 *
 * @param {{seed: number, age?: object}} terrain - world.terrain @param {number} x @param {number} y @param {number} z
 * @returns {object|null} biomeAt's answer
 * @example worldBiomeAt({seed: 1, age: {}}, 0, -50, 0) // null
 */
export const worldBiomeAt = (terrain, x, y, z) => terrain.age ? null : biomeAt(terrain.seed, x, y, z);

/**
 * Query (reads the registry and the cell hashes, no noise). The lenses of one biome near a point, nearest middle first: every blob of the
 * biome's group (or, for a core, of its parent's cores) in `rings` rings of cells round the point, as field.js blobs. The Places finder starts from these.
 *
 * @param {number} seed @param {number} code - the biome's code @param {number} fromX @param {number} fromZ @param {number} rings - cells searched each way
 * @returns {object[]} blobs, sorted by distance of their middle to (fromX, fromZ)
 */
export function blobsOfBiome(seed, code, fromX, fromZ, rings) {
  const out = [];
  for (const g of PLACEMENT) {
    const mine = g.rows.some(r => r.code === code), core = Object.values(g.cores).some(rows => rows.some(r => r.code === code));
    if (!mine && !core) continue;
    const ix0 = Math.floor(fromX / g.cell), iz0 = Math.floor(fromZ / g.cell);
    for (let iz = iz0 - rings; iz <= iz0 + rings; iz++) for (let ix = ix0 - rings; ix <= ix0 + rings; ix++) {
      const b = blobOf(seed, g, ix, iz);
      if (b) out.push(...[b, ...coreBlobs(g, b)].filter(c => c.code === code));
    }
  }
  return out.sort((a, b) => Math.hypot(a.x - fromX, a.z - fromZ) - Math.hypot(b.x - fromX, b.z - fromZ));
}

/**
 * Query (runs each biome's `plan`). The plans of the biomes that have a span in a column context, as an array indexed by biome code (null for a biome
 * without a `plan`, undefined for a code that does not appear): the 2D patterns that `shaper` and `decorate` read, built once per chunk column.
 *
 * @param {{seed: number, N: object}} D @param {object} ctx - column.js columnContext, with ctx.bio filled
 * @returns {(object|null|undefined)[]}
 */
export function biomePlans(D, ctx) {
  const plans = [], {code, count} = ctx.bio;
  for (let i = 0; i < count; i++) if (plans[code[i]] === undefined) plans[code[i]] = biomeOf(code[i]).plan?.(ctx, D, code[i]) ?? null;
  return plans;
}

export {spanAt, spanWeight, eachSpan};
