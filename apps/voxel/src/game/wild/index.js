/**
 * Wild places (owner msg 293: "the surface should have so many more things"): the land between the towns, with places of its own to find. A wild place is
 * a type of the finds registries (see structures/finds/kinds.js for the shape), planned on its own grid, AFTER every other surface kind, which it keeps
 * clear of, so no older plan moves. Patches of land with their own look are in patches.js, built things (camps, wrecks, shrines, towers) in built.js.
 * Each place names its biomes, spawns creatures of the biome and shows in the Places menu (places.js) under "Wild places".
 */
import {makePlan} from "../structures/finds/kinds.js";
import {BIOME} from "../biomes.js";
import {seedToInt} from "../noise.js";
import {UNIVERSE_SEED} from "../universe/seed.js";
import {turnsOf} from "../structures/finds/wonders/shared.js";
import {siteRng, boxAround, insideCell, blocked, dryFlatSite, pickWeighted} from "../structures/finds/common.js";
import {FIXED_SITE_BOXES, touchesFixedSite} from "../universe/fixedboxes.js";
import {PATCH_WILD} from "./patches.js";
import {BUILT_WILD} from "./built.js";
import {LAND_WILD} from "./more_land.js";
import {MORE_BUILT_WILD} from "./more_built.js";
import {COAST_WILD} from "./more_coast.js";
import {INLAND_WILD} from "./more_inland.js";
import {SETTLE_WILD} from "./more_places.js";
import {FEN_WILD} from "./fen_hermit.js";
import {KEEPER_WILD} from "./vivid_keepers.js";
import {RACE_WILD} from "./races.js";
import {trailParts} from "./trails.js";

/**
 * Pure function. A type with a trail: its plan gets a gravel path and a signpost at the edge (trails.js). A coastal place's trail leaves inland (away from the water its frame faces);
 * any other place's trail leaves in a direction its seed picks.
 *
 * @param {object} type - registry entry @returns {object} the same entry with a plan that adds the trail parts
 * @example withTrail({key: "x", reach: 10, plan: () => ({rect: [0, 0, 1, 1], parts: []})}).key // "x"
 */
const withTrail = type => ({...type, plan: (gen, spec) => {
  const made = type.plan(gen, spec), dir = type.coastal ? ((spec.rot ?? turnsOf(spec)) + 2) & 3 : (spec.seed >> 2) & 3;
  return {...made, parts: [...made.parts, ...trailParts(gen, spec, type.reach, dir)]};
}});

/** All wild place types. */
export const WILD = [...PATCH_WILD, ...BUILT_WILD, ...LAND_WILD, ...MORE_BUILT_WILD, ...COAST_WILD, ...INLAND_WILD, ...SETTLE_WILD, ...FEN_WILD, ...KEEPER_WILD, ...RACE_WILD].map(withTrail);

/**
 * Cell grid of the wild places: cell size (a plan is at most 42 blocks from its middle, so at least 90), chance per cell, anchor tries, salt, and the kinds a place keeps
 * clear of: every earlier natural kind that stands on the surface.
 */
export const WILD_GRID = {
  cell: 144, chance: 0.9, tries: 12, salt: 7960,
  avoid: ["wonder", "vault", "works", "library", "undermere", "shrine", "vignette", "secret", "story", "wizard", "testlab", "army_camp", "police_station", "gun_shop", "checkpoint",
    "bandit_camp", "pirate_cove", "dragon_crag", "safari", "portal_shrine", "beacon", "gate_ruin", "giantland", "dinoland", "pier", "mineshaft", "deepmine", "airport"],
};

/** Anchors keep this far from the cell edge (the smallest types fit anywhere in a cell; a bigger type that does not fit inside the cell is tried again at another anchor). */
const ANCHOR_MARGIN = 14;
/**
 * In the universe seed the hand-made sites of the home (universe/home.js: the castle at z 440, the theme park, the test facility, the mine decline) stand within this many blocks of the
 * spawn. A natural plan cannot see a forced request, so wild places keep out of that disc in that seed (other seeds have no fixed sites).
 */
const HOME_SITES_RADIUS = 560;

export {FIXED_SITE_BOXES, touchesFixedSite};

/**
 * Query. The natural plan of one grid cell, or null: anchors are tried until a type allowed in the biome at the anchor fits inside the cell, clear of other
 * structures and roads, on ground that suits it. Unlike the finds, the margin is the type's own size, so small places can stand anywhere in their cell.
 * A coastal type (`coastal: true`) is the exception: its `site` walks from the anchor to a shore, its middle is that shore, and it may anchor in a bay.
 * A type with `seek(gen, x, z) -> {x, z, L} | null` walks from the anchor to a spot of its own nearby (the hermit's hut: deep in a small fen).
 *
 * @param {object} gen
 * @param {number} ix @param {number} iz - cell
 * @param {Function} near - plans of earlier kinds touching a rectangle
 * @returns {object|null}
 */
export function planWildCell(gen, ix, iz, near) {
  const {cell, chance, tries, salt, avoid} = WILD_GRID, rnd = siteRng(gen.seed, ix, iz, salt);
  if (rnd() >= chance) return null;
  const span = cell - 2 * ANCHOR_MARGIN, universe = gen.seed === seedToInt(UNIVERSE_SEED);
  for (let t = 0; t < tries; t++) {
    const x = ix * cell + ANCHOR_MARGIN + Math.floor(rnd() * (span + 1)), z = iz * cell + ANCHOR_MARGIN + Math.floor(rnd() * (span + 1)), biome = gen.profile(x, z).biome;
    const allowed = WILD.filter(ty => ty.coastal ? ty.biomes.includes(biome) : biome !== BIOME.BAY && (!ty.biomes || ty.biomes.includes(biome)));
    if (!allowed.length || universe && Math.hypot(x, z) < HOME_SITES_RADIUS) continue;
    const key = pickWeighted(allowed.map(ty => [ty.key, ty.weight]), rnd()), type = allowed.find(ty => ty.key === key);
    const shore = type.coastal ? type.site(gen, x, z, rnd) : type.seek?.(gen, x, z) ?? null; // a `seek` type moves from the anchor to a better spot nearby ({x, z, L}), or stays out
    if ((type.coastal || type.seek) && !shore) continue;
    const [px, pz] = shore ? [shore.x, shore.z] : [x, z], rect = boxAround(px, pz, type.reach);
    if (!insideCell(rect, ix, iz, cell) || blocked(near, rect, type.reach, px, pz, avoid, gen.seed) || universe && (Math.hypot(px, pz) < HOME_SITES_RADIUS)) continue;
    const site = shore ?? (type.site ? type.site(gen, x, z, rnd) : dryFlatSite(gen, x, z, type.reach, type.range));
    if (site) return makePlan(gen, type, {x: px, z: pz, ...site}, "wild", false);
  }
  return null;
}

/** The natural kind, registered in structures/kinds.js (after the gate ruins, before the landmarks). */
export const WILD_KIND = {name: "wild", cell: WILD_GRID.cell, plan: planWildCell};

/**
 * Query. The plan of a forced request {kind: "wild", type, x, z}: no site checks, the ground level read at the spot.
 *
 * @param {object} gen
 * @param {{type: string, x: number, z: number, spec?: object}} req
 * @param {number} L - ground level at the spot
 * @throws {Error} for an unknown type
 */
export function forcedWild(gen, req, L) {
  const type = WILD.find(t => t.key === req.type);
  if (!type) throw new Error(`unknown wild place type "${req.type}"`);
  const site = type.site?.(gen, req.x, req.z, siteRng(gen.seed, req.x, req.z, WILD_GRID.salt)) ?? {};
  return makePlan(gen, type, {x: req.x, z: req.z, L, ...site, ...(req.spec ?? {})}, "wild", false);
}
