/**
 * Danger zones (agents/plans/bestiary.md, "Danger ratings"): every spot of the home world has a rating from 0 Safe to 5 Deadly. A site
 * (bandit camp, pirate cove, dragon crag) rates its own ground; elsewhere the region's biome sets it, a few regions of the wild biomes are
 * one step rougher, and the ground round the spawn is always Safe. The ratings are a function of the terrain and of the sites the world
 * generator reports (each site drawn reports itself as a `bestiary_site` record, bestiary/sites.js), so every player sees the same ratings,
 * and the main thread never plans structures itself.
 *
 * The bestiary runtime installs a `zoneAllows` hook that mobs.js asks before a hostile kind spawns by itself; it also shows the banner, the
 * signs and the rating in the region pill.
 */
import {BIOME} from "../biomes.js";
import {hash3} from "../noise.js";
import {settlementAt, PLANS_PER_LOOK} from "./settlements.js";
import {allows, worldIdOf} from "../universe/profiles.js"; // the World Profile: which worlds have danger zones (universe/profiles.js)

/** The ratings: word and colour (signs, banner, pill). Index = rating. */
export const DANGER = [
  {word: "Safe", color: "#4caf50"}, {word: "Calm", color: "#3aa8a0"}, {word: "Wild", color: "#e0b020"},
  {word: "Rough", color: "#e07a20"}, {word: "Perilous", color: "#d83a30"}, {word: "Deadly", color: "#8a3ac8"},
];
/** Highest rating. */
export const MAX_DANGER = DANGER.length - 1;

/** Base rating of each land biome (bestiary.md table). Biomes not listed (Ages, cube worlds, Low Tide) have no rating. */
export const BIOME_DANGER = {
  [BIOME.BLOOM]: 0, [BIOME.DELL]: 0, [BIOME.GLADE]: 0, [BIOME.CRATER]: 0,
  [BIOME.FLATS]: 1, [BIOME.WOODS]: 1, [BIOME.WEALD]: 1, [BIOME.BAY]: 1, [BIOME.OASIS]: 1, [BIOME.SINKHOLE]: 1,
  [BIOME.SAVANNA]: 2, [BIOME.TAIGA]: 2, [BIOME.NEEDLE]: 2, [BIOME.FROST]: 2, [BIOME.BOG]: 2,
  [BIOME.HOLLOW]: 3, [BIOME.MOONSPORE]: 3, [BIOME.MESA]: 3, [BIOME.DUNES]: 3, [BIOME.PEAKS]: 3,
};
/** Ground within this many blocks of the spawn (0, 0) is Safe, whatever its region: the home ground to come back to. */
export const HOME_RADIUS = 300;
/** One region in ROUGH_ONE_IN of the Wild biomes is a step rougher (chosen by the region hash), up to ROUGH_CAP. */
const ROUGH_ONE_IN = 6, ROUGH_CAP = 3, ROUGH_SALT = 9183;
/** Under the surface by more than this (blocks), the surface rating does not gate: caves keep their own rules. */
export const UNDERGROUND = 12;
/** A site's zone reaches this far (blocks) beyond its plan's own radius. */
const SITE_MARGIN = 8;

/**
 * Pure function. The rating of a region from its biome and hash (the home ground is handled by `zoneAt`).
 *
 * @param {{id: number, biome: number}} region - regions.js record
 * @param {number} seed - terrain seed (uint32)
 * @returns {number|null} 0..MAX_DANGER, or null for a biome without a rating
 * @example regionDanger({id: 1, biome: BIOME.BLOOM}, 7) // 0
 * @example regionDanger({id: 5, biome: BIOME.MESA}, 7) // 3
 * @example regionDanger({id: 5, biome: 999}, 7) // null
 */
export function regionDanger(region, seed) {
  const base = BIOME_DANGER[region.biome];
  if (base === undefined) return null;
  const rough = base >= 2 && hash3(seed, region.id, 0, ROUGH_SALT) % ROUGH_ONE_IN === 0;
  return rough ? Math.min(ROUGH_CAP, base + 1) : base;
}

/**
 * Pure function. The rated sites whose zone covers a point (or comes within `range` of it), roughest first.
 *
 * @param {Iterable<{site: string, name: string, x: number, z: number, radius: number, danger: number|null}>} sites - reported sites
 * @param {number} x @param {number} z
 * @param {number} [range]
 * @returns {object[]}
 * @example sitesAt([{site: "bandit_camp", name: "Dustjaw Camp", x: 0, z: 0, radius: 20, danger: 4}], 25, 0).length // 1
 * @example sitesAt([{site: "bandit_camp", name: "Dustjaw Camp", x: 0, z: 0, radius: 20, danger: 4}], 40, 0).length // 0
 */
export function sitesAt(sites, x, z, range = 0) {
  const hits = [];
  for (const s of sites) if (s.danger !== null && Math.hypot(s.x - x, s.z - z) <= s.radius + SITE_MARGIN + range) hits.push(s);
  return hits.sort((a, b) => b.danger - a.danger);
}

/**
 * Query (reads the terrain's regions). The zone of a point: {key, name, danger, kind ("site" | "place" | "settlement" | "home" | "region"), tier}; null where
 * nothing is rated (an Age, a cube world, Low Tide). The key changes exactly when the player crosses into another zone. `tier` is the region's
 * size layer (regions.js: 0 mega, 1 large, 2 medium, 3 small, 4 micro), or null for a site or a place. A site beats a place, a place beats the
 * region under it (a place is a small fixed area such as a gym, an arena or a demo's build: places.js); a place has the rating of the land it stands on.
 * With `withSettlements`, a village, hamlet, town or city (and 32 blocks around it) is one zone too, between a place and the region (settlements.js);
 * only the zone card asks for it, so spawning and signs keep reading the plain land.
 *
 * @param {object} gen - the world's terrain (regionAt, regionName, seed, age)
 * @param {Iterable<object>} sites - reported sites (see sitesAt)
 * @param {number} x @param {number} z
 * @param {{id: string, name: string, x: number, z: number, radius: number}[]} [places] - fixed areas (see places.js)
 * @param {boolean|number} [withSettlements] - whether a settlement under the point is a zone of its own; a number is how many new plan cells the look may plan (true: PLANS_PER_LOOK)
 * @returns {{key: string, name: string, danger: number, kind: string, tier: number|null}|null}
 */
export function zoneAt(gen, sites, x, z, places = [], withSettlements = false) {
  if (!allows(worldIdOf(gen), "banner:danger_zone") || !gen.regionAt) return null;
  const site = sitesAt(sites, x, z)[0];
  if (site) return {key: `site:${site.site}:${site.x},${site.z}`, name: site.name, danger: site.danger, kind: "site", tier: null};
  const {region} = gen.regionAt(x, z), danger = regionDanger(region, gen.seed);
  if (danger === null) return null;
  const home = Math.hypot(x, z) < HOME_RADIUS, rating = home ? 0 : danger;
  const place = places.find(p => Math.hypot(p.x - x, p.z - z) <= p.radius);
  if (place) return {key: `place:${place.id}`, name: place.name, danger: rating, kind: "place", tier: null};
  const settlement = withSettlements ? settlementAt(gen, x, z, withSettlements === true ? PLANS_PER_LOOK : withSettlements) : null;
  if (settlement) return {key: settlement.key, name: settlement.name, danger: rating, kind: "settlement", tier: null};
  return {key: `${home ? "home" : "region"}:${region.id}`, name: gen.regionName(region), danger: rating, kind: home ? "home" : "region", tier: region.tier};
}

/**
 * Query. Whether a creature kind may appear by itself at a spot: its least rating (`def.danger`, default 1 for hostile kinds) is at most the
 * zone's. Deep underground and where nothing is rated, the zones do not gate.
 *
 * @param {object} gen - the world's terrain
 * @param {Iterable<object>} sites - reported sites
 * @param {number} x @param {number} y @param {number} z - the spawn cell
 * @param {{danger?: number}} def - mobs.js kind definition
 * @returns {boolean}
 */
export function dangerAllows(gen, sites, x, y, z, def) {
  if (gen.age || !gen.regionAt || y < gen.surfaceY(x, z) - UNDERGROUND) return true;
  const zone = zoneAt(gen, sites, x, z);
  return !zone || zone.danger >= (def.danger ?? 1);
}

/**
 * Pure function. The banner text of a zone: name, rating word and number.
 *
 * @param {{name: string, danger: number}} zone
 * @returns {string}
 * @example bannerText({name: "Grostkul Range", danger: 2}) // "Grostkul Range: Wild, danger 2 of 5"
 */
export const bannerText = zone => `${zone.name}: ${DANGER[zone.danger].word}, danger ${zone.danger} of ${MAX_DANGER}`;
