/**
 * The registry of structure kinds: natural kinds (planned per grid cell from the seed) and forced kinds (planned from a request).
 * A natural kind is {name, cell, plan(gen, ix, iz, near)} where plan returns {rect, parts} or null and `near(kindName, rect)` lists
 * the plans of an earlier kind that touch a rectangle. Later kinds use it to keep clear of earlier ones, so structures never overlap.
 * Every natural plan stays inside its own cell, so a column only has to look at the cells it overlaps.
 */
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {hash3, rng} from "../noise.js";
import {median, growRect, randInt, pick} from "./kit.js";
import {claimedBy, footprintOf} from "./claims.js";
import {planStyled} from "./villages/index.js";
import {planVillage} from "./village.js";
import {atLeast, ERA_ORGANIC, ERA_STORE_REACH} from "../world/era.js";
import {planNaturalVillage as planVillageCell} from "./villages/natural.js";
import {planBridge, findCrossing} from "./bridge.js";
import {planTower, towerOptions} from "./tower.js";
import {planRuin} from "./ruin.js";
import {planShrine} from "./shrine.js";
import {planCastle} from "./castle.js";
import {planTown} from "./town.js";
import {planCity} from "./city.js";
import {planDoorHall} from "../doors/showroom.js";
import {storeWanted, planStore, forcedStoreSpec, GRAND_REACH} from "../superstore/index.js";
import {planRoads} from "./roads.js";
import {planRegionShrines, SEARCH_STEP, SEARCH_RINGS} from "./lanternshrine.js";
import {planFarm, FARM_TYPES, reachOf} from "./farms.js";
import {planHomestead, HOMESTEAD_REACH} from "../work/homestead.js"; // a plowland and an apiary (work/)
import {nearestRoadPoint} from "./roads.js";
import {FIND_KINDS, forcedFind} from "./finds/kinds.js";
import {LANDMARK_KIND, MOUNTAIN_LANDMARK_KIND} from "../landmarks/plan.js";
import {SHRINE_GRID, planNaturalPortalShrine, planShrineSite} from "./portalshrine.js";
import {GATE_RUIN_GRID, planNaturalGateRuin, planGateRuinSite} from "./gateruin.js";
import {BEACON_GRID, planNaturalBeacon, forcedBeacon} from "../beacon/site.js"; // Light Gardens: rare mirror-tower puzzles with a reward (beacon/)
import {labKind, forcedLab} from "../testlab/natural.js"; // the Larkspur Deep Annex, a test facility under a ruin (testlab/)
import {VIGNETTE_KINDS, forcedScene} from "../vignettes/plan.js";
import {STORY_KINDS, forcedStory} from "../stories/plan.js";
import {MILITARY_KINDS, forcedMilitary} from "../military/plan.js";
import {BIOMES2_NATURAL, forcedKeep, forcedMine, forcedLattice} from "../biomes2/natural.js";
import {LIBRARY, planNaturalLibrary, forcedLibrary} from "../ages/library.js";
import {UNDERMERE, planNaturalUndermere, forcedUndermere} from "../ages/undermere.js";
import {GIANTLAND_KIND, forcedGiantland} from "../giants/plan.js";
import {DINOLAND_KIND, forcedDinoland} from "../dinosaurs/site.js";
import {STORM_KIND, forcedStorm} from "../lightrods/stormsites.js"; // laboratories, storm towers and rod fields (lightrods/stormsites.js)
import {LUCKY_KIND, forcedLuckyMile} from "../luckymile/site.js"; // Lucky Mile, the desert gambling strip (luckymile/site.js)
import {TOKYO_KIND, forcedTokyo} from "../tokyo/plan.js"; // Tokyo: a neon district beside every Kyoto (tokyo/), new worlds only
import {KYOTO_KIND, forcedKyoto} from "../kyoto/plan.js"; // Kyoto: an old town with a hill of 1000 gates (kyoto/), new worlds only
import {railKinds, forcedRailLine, forcedDeepLine} from "../rails/lines.js";
import {BESTIARY_KINDS, forcedSite} from "../bestiary/sites.js"; // bandit camps, pirate coves, dragon crags, the safari lookout (bestiary/)
import {parkKinds, forcedThemePark} from "../themepark/plan.js"; // theme parks (themepark/)
import {funfairKinds, forcedFunfair} from "../funfair/plan.js"; // funfairs (funfair/)
import {forcedShopfronts} from "./shopfronts.js"; // the Shopfront Street demo (structures/shopfronts.js)
import {coasterKinds, forcedCoaster} from "../coasters/plan.js"; // great coasters: long rides through mountains and over valleys (coasters/)
import {pierKind} from "./pier.js"; // fishing piers on lakes and the sea (structures/pier.js)
import {fallenVillage} from "../plague/fallen.js"; // one village in fourteen, far from the origin, has fallen to the plague (plague/fallen.js)
import {thinned} from "./density.js"; // dense and quiet country (living-world plan C1)
import {forcedArena} from "../tankarena/site.js"; // the Tank Arena valley between two mountains (tankarena/)
import {forcedVampireCastle} from "../vampire/site.js"; // the vampire castle on its crag, with its pikes and crypt (vampire/)
import {forcedCarrier} from "../fleet/site.js"; // the Fleet Anchorage: a flooded berth with the aircraft carrier (fleet/)
import {forcedAirbase} from "../fleet/base_site.js"; // the Airbase: a runway, hangars, a tower, a fuel dump and anti-air guns on a levelled pad (fleet/)
import {WILD_KIND, forcedWild} from "../wild/index.js"; // wild places: salt pans, groves, camps, wrecks, shrines (wild/)
import {DEEPMINE_KIND, forcedDeepMine} from "../deepmine/site.js"; // the Deep Mine: levels of tunnels from a cage shaft, a rope-hauled slope, a ventilation shaft, themed by depth (deepmine/)
import {AIRPORT_KIND, forcedAirport} from "../airport/site.js"; // the civil airport: a runway, a terminal, hangars with planes and a flight school (airport/)
import {MINESHAFT_KIND, forcedMineshaft} from "../mineshaft/site.js"; // the Mine Shaft Colony: a vertical shaft with a cart spiral, levels, a headframe and a camp of working gnomes (mineshaft/)

/** Ground must be this far above sea level at every sample of a site. */
const DRY_MARGIN = 2;

/**
 * Query. Ground samples on a centre plus rings of eight points: [{x, z}].
 *
 * @example samplePoints(0, 0, [10]).length // 9
 */
export const samplePoints = (x, z, rings) => [{x, z}, ...rings.flatMap(r => Array.from({length: 8}, (_, i) => ({x: Math.round(x + Math.cos(i * Math.PI / 4) * r), z: Math.round(z + Math.sin(i * Math.PI / 4) * r)})))];

/**
 * Query. Surface heights at the samples when the site is dry, land and not in a canyon; otherwise null.
 *
 * @param {object} gen
 * @param {{x: number, z: number}[]} points
 * @returns {number[]|null}
 */
export function dryHeights(gen, points) {
  const ys = [];
  for (const {x, z} of points) {
    const p = gen.profile(x, z);
    if (p.biome === BIOME.BAY || p.canF > 0 || p.isl || p.lm) return null; // p.lm: inside a landmark (landmarks/)
    const y = gen.surfaceY(x, z);
    if (y < SEA + DRY_MARGIN) return null;
    ys.push(y);
  }
  return ys;
}

/**
 * Query. Tries up to `tries` anchors in a cell (a hashed position at least `margin` from the cell edge) until `site` accepts one.
 *
 * @param {object} gen
 * @param {number} ix
 * @param {number} iz
 * @param {{kind: string, cell: number, margin: number, chance: number, tries: number, salt: number}} o - `kind`: the structure kind, for the claims (structures/claims.js)
 * @param {(x: number, z: number, rnd: () => number) => (object|null)} site - returns the plan for an anchor, or null
 */
function inCell(gen, ix, iz, o, site) {
  const rnd = rng(hash3(gen.seed, ix, iz, o.salt));
  if (rnd() >= o.chance) return null;
  const span = o.cell - 2 * o.margin;
  for (let t = 0; t < o.tries; t++) {
    const plan = site(ix * o.cell + o.margin + Math.floor(rnd() * (span + 1)), iz * o.cell + o.margin + Math.floor(rnd() * (span + 1)), rnd);
    if (plan && !claimedBy(gen, o.kind, footprintOf(plan)).length) return plan; // a candidate that touches the claim of an earlier structure is skipped: the next anchor is tried
  }
  return null;
}

/* ---------- villages ---------- */
const VILLAGE = {kind: "village", cell: 112, margin: 33, chance: 0.55, tries: 4, salt: 7000};
/** Forced villages (a request, and the demos) of worlds before era 2 have a fence of this radius: a flat disc of radius 30. Natural ones are planned by villages/. */
const FORCED_VILLAGE_FENCE = 27;

/** The classic round green fits flat dry ground of these biomes (and savanna in the desert lands): a spot whose two rings of ground (radii 12 and 24) vary by at most FLAT_RANGE. */
const VILLAGE_BIOMES = [BIOME.FLATS, BIOME.NEEDLE, BIOME.WOODS], FLAT_RINGS = [12, 24], FLAT_RANGE = 8;

/** Query. Whether the classic round green fits at a centre: this is the rule that placed every village before the village styles, so those villages stay where they were. */
function roundGreenFits(gen, x, z) {
  const p = gen.profile(x, z);
  if (!VILLAGE_BIOMES.includes(p.biome) && !(p.season === "desert" && p.biome === BIOME.SAVANNA)) return false;
  const ys = dryHeights(gen, samplePoints(x, z, FLAT_RINGS));
  return !!ys && Math.max(...ys) - Math.min(...ys) <= FLAT_RANGE;
}

/** Query. Village plan for a grid cell: the round green where it fits, else the style that fits the land (villages/natural.js), or null. */
const planNaturalVillage = (gen, ix, iz) => fallenVillage(planVillageCell(inCell, VILLAGE, gen, ix, iz, roundGreenFits), gen.seed);

/* ---------- towers ---------- */
const TOWER = {kind: "tower", cell: 160, margin: 14, chance: 0.4, tries: 3, salt: 7010};
const TOWER_BIOMES = [BIOME.NEEDLE, BIOME.MESA, BIOME.PEAKS, BIOME.FLATS];
/** The ground under a tower may vary this much (the footing fills below the highest point). */
const TOWER_RANGE = 7;
const THEME_BY_BIOME = {[BIOME.NEEDLE]: ["moss", "stone"], [BIOME.MESA]: ["red", "chalk"], [BIOME.PEAKS]: ["deep", "stone"], [BIOME.FLATS]: ["stone", "moss", "chalk"]};

/** Query. Tower plan for a grid cell (not on a village), or null. */
const planNaturalTower = (gen, ix, iz, near) => inCell(gen, ix, iz, TOWER, (x, z) => {
  const biome = gen.profile(x, z).biome;
  if (!TOWER_BIOMES.includes(biome)) return null;
  const ys = dryHeights(gen, samplePoints(x, z, [4]));
  if (!ys || Math.max(...ys) - Math.min(...ys) > TOWER_RANGE) return null;
  const opts = towerOptions(hash3(gen.seed, x, z, 7011));
  opts.theme = pick(THEME_BY_BIOME[biome], hash3(gen.seed, x, z, 7012));
  const plan = planTower(gen, {x, z, L: Math.max(...ys), id: ix * 31 + iz, ...opts});
  return near("village", growRect(plan.rect, 6)).length ? null : plan;
});

/* ---------- ruins ---------- */
const RUIN = {kind: "ruin", cell: 144, margin: 16, chance: 0.25, tries: 3, salt: 7020};
const RUIN_RANGE = 8;
/** Query. Ruin plan for a grid cell (not on a village or tower), or null. */
const planNaturalRuin = (gen, ix, iz, near) => inCell(gen, ix, iz, RUIN, (x, z, rnd) => {
  const ys = dryHeights(gen, samplePoints(x, z, [5]));
  if (!ys || Math.max(...ys) - Math.min(...ys) > RUIN_RANGE) return null;
  const biome = gen.profile(x, z).biome;
  const themes = biome === BIOME.MESA || biome === BIOME.DUNES ? ["red", "chalk"] : biome === BIOME.PEAKS ? ["deep", "stone"] : ["stone", "moss", "stone", "deep"];
  const plan = planRuin(gen, {x, z, L: median(ys), hw: randInt(rnd(), 3, 5), hd: randInt(rnd(), 3, 6), theme: pick(themes, Math.floor(rnd() * 100)), stairwell: rnd() < 0.4, id: ix * 37 + iz});
  return near("village", growRect(plan.rect, 4)).length || near("tower", growRect(plan.rect, 4)).length ? null : plan;
});

/* ---------- rope bridges ---------- */
const BRIDGE = {cell: 128, chance: 0.5};
/** Query. Rope bridge plan for a grid cell: a canyon crossing away from villages, or null. */
const planNaturalBridge = (gen, ix, iz, near) => {
  if (rng(hash3(gen.seed, ix, iz, 7030))() >= BRIDGE.chance) return null;
  const spec = findCrossing(gen, ix, iz, BRIDGE.cell);
  if (!spec) return null;
  const plan = planBridge(gen, spec);
  return near("village", growRect(plan.rect, 4)).length ? null : plan;
};

/* ---------- sky-island shrines ---------- */
/** Island cells in the terrain generator are 160 wide; the scan stride must be smaller than twice the smallest island radius (11). */
const SHRINE = {cell: 160, stride: 8, chance: 0.45, minRadius: 12};
/** Query. Shrine plan for the sky island found in a grid cell, or null. */
const planNaturalShrine = (gen, ix, iz) => {
  for (let z = iz * SHRINE.cell; z < (iz + 1) * SHRINE.cell; z += SHRINE.stride) for (let x = ix * SHRINE.cell; x < (ix + 1) * SHRINE.cell; x += SHRINE.stride) {
    const here = gen.islandAt(x, z);
    if (!here) continue;
    const isl = here.isl;
    if (rng(hash3(gen.seed, ix, iz, 7040))() >= SHRINE.chance || isl.R < SHRINE.minRadius) return null;
    const cx = Math.round(isl.cx), cz = Math.round(isl.cz);
    const centre = gen.islandAt(cx, cz);
    if (!centre || gen.profile(cx, cz).isl === null) return null;
    return planShrine(gen, isl, centre.top);
  }
  return null;
};

/* ---------- lantern cities ---------- */
/** A city district reaches 104 blocks from its middle, so a 600 block cell with margin 130 keeps every plan inside its cell. */
const CITY = {kind: "city", cell: 600, margin: 130, chance: 0.5, tries: 40, salt: 7090};
/** Flatness rings and the allowed height range over them (the district levels the rest). */
const CITY_RINGS = [30, 60, 90], CITY_RANGE = 16;
/** Biomes a city never sits in. */
const CITY_AVOID = [BIOME.PEAKS, BIOME.SINKHOLE, BIOME.CRATER, BIOME.OASIS, BIOME.BAY];
/** Query. City plan for a grid cell: a flat enough dry spot clear of villages, towers, ruins and bridges, or null. */
const planNaturalCity = (gen, ix, iz, near) => inCell(gen, ix, iz, CITY, (x, z) => {
  if (CITY_AVOID.includes(gen.profile(x, z).biome)) return null;
  const ys = dryHeights(gen, samplePoints(x, z, CITY_RINGS));
  if (!ys || Math.max(...ys) - Math.min(...ys) > CITY_RANGE) return null;
  const L = median(ys), plan = planCity(gen, {x, z, L, store: storeWanted(gen, {cx: x, cz: z, L, cell: CITY.cell}), cell: CITY.cell});
  return ["village", "tower", "ruin", "bridge"].some(kind => near(kind, plan.rect).length) ? null : plan;
});

/* ---------- market towns ---------- */
/** Margin: a town (size K 3) with its blend reaches 64 blocks from its middle, so 70 keeps every plan inside its cell. */
const TOWN = {kind: "town", cell: 300, margin: 70, chance: 0.85, tries: 20, salt: 7060};
/** Flatness rings and the allowed height range over them; the town levels the rest. */
const TOWN_RINGS = [16, 32], TOWN_RANGE = 14;
/** Cumulative share of towns by size K: 1 hamlet, 2 town, 3 large town. */
const TOWN_SIZE_SHARES = [0.35, 0.8];
/** Biomes a town never sits in: high peaks, and the tiny sunken or raised micro regions whose shape it would flatten. */
const TOWN_AVOID = [BIOME.PEAKS, BIOME.SINKHOLE, BIOME.CRATER, BIOME.OASIS];
/** Query. Market town plan for a grid cell: a flat enough dry spot clear of villages, towers and ruins, or null. */
const planNaturalTown = (gen, ix, iz, near) => inCell(gen, ix, iz, TOWN, (x, z, rnd) => {
  if (TOWN_AVOID.includes(gen.profile(x, z).biome)) return null;
  const ys = dryHeights(gen, samplePoints(x, z, TOWN_RINGS));
  if (!ys || Math.max(...ys) - Math.min(...ys) > TOWN_RANGE) return null;
  const roll = rnd(), K = roll < TOWN_SIZE_SHARES[0] ? 1 : roll < TOWN_SIZE_SHARES[1] ? 2 : 3;
  const plan = planTown(gen, {x, z, L: median(ys), K});
  return ["village", "tower", "ruin", "bridge", "city"].some(kind => near(kind, plan.rect).length) ? null : plan;
});

/* ---------- roads ---------- */
/** Roads belong to the town of their cell and run to towns in the 8 neighbouring cells, so a column looks one cell around for them. */
const ROAD_REACH = TOWN.cell;
/** Query. The roads that start at the town of a grid cell, or null. */
const planNaturalRoads = (gen, ix, iz, near, at) => planRoads(gen, ix, iz, at, near);

/* ---------- region lantern shrines ---------- */
/** Cell size for the shrine plans; a plan holds the shrines of regions anchored in its cell, and the site may lie a full search away. */
const LSHRINE = {cell: 256, reach: SEARCH_STEP * SEARCH_RINGS + 16};
/** Query. Lantern shrines of the regions anchored in a grid cell, or null. */
const planNaturalLanternShrines = (gen, ix, iz, near) => planRegionShrines(gen, ix, iz, LSHRINE.cell, near);

/* ---------- farms and camps ---------- */
/** Farmsteads: cell 72, so a plot (up to 23 blocks from its middle) fits with margin 24. */
const FARM = {cell: 72, margin: 24, tries: 6, salt: 7070};
/** Farm chance by distance from the nearest town's middle: a band around towns, then a thin scatter far out in the wild. */
const FARM_NEAR_FROM = 20, FARM_NEAR_TO = 230, FARM_CHANCE_NEAR = 0.45, FARM_CHANCE_FAR = 0.03;
/** Weights of the farm types (fields, orchard, barnyard, windmill). */
const FARM_WEIGHTS = {fields: 0.4, orchard: 0.2, barnyard: 0.3, windmill: 0.1};
/** A farm keeps this far from a road's centre line besides its own reach. */
const ROAD_KEEP = 6;
/** Flat ground needed for a plot: sample ring and allowed height range. */
const PLOT_RING = 8, PLOT_RANGE = 8;
/** Earlier kinds a plot keeps clear of (a farm cannot list itself: planning would recurse). */
const PLOT_BLOCKERS = ["village", "tower", "ruin", "bridge", "city", "town", "lshrine"];
/** Cells (of 300) around a point searched for the nearest town. */
const TOWN_SEARCH = 1;

/** Query. Distance from a point to the nearest town edge (negative inside a town), or Infinity when none is near. */
function townDistance(at, x, z) {
  let best = Infinity;
  for (let dz = -TOWN_SEARCH; dz <= TOWN_SEARCH; dz++) for (let dx = -TOWN_SEARCH; dx <= TOWN_SEARCH; dx++) {
    const t = at("town", Math.floor(x / TOWN.cell) + dx, Math.floor(z / TOWN.cell) + dz);
    if (t) best = Math.min(best, Math.hypot(x - t.centre[0], z - t.centre[1]) - t.radius);
  }
  return best;
}

/** Pure function. Picks a farm type from a random float by FARM_WEIGHTS. @example pickFarmType(0.05) // "fields" */
function pickFarmType(r) {
  let acc = 0;
  for (const type of FARM_TYPES) { acc += FARM_WEIGHTS[type]; if (r < acc) return type; }
  return FARM_TYPES[FARM_TYPES.length - 1];
}

/** Query. Whether a plot of `type` fits at (x, z): dry flat land, clear of other structures and roads. Returns the ground level or null. */
function plotLevel(gen, near, x, z, type) {
  if (gen.profile(x, z).biome === BIOME.PEAKS) return null;
  const ys = dryHeights(gen, samplePoints(x, z, [PLOT_RING]));
  if (!ys || Math.max(...ys) - Math.min(...ys) > PLOT_RANGE) return null;
  const reach = type === "homestead" ? HOMESTEAD_REACH : reachOf(type), rect = [x - reach, z - reach, x + reach, z + reach];
  const blockers = type === "camp" ? [...PLOT_BLOCKERS, "farm"] : type === "homestead" ? [...PLOT_BLOCKERS, "farm", "camp"] : PLOT_BLOCKERS;
  if (blockers.some(kind => near(kind, rect).length)) return null;
  const road = nearestRoadPoint(near("road", rect), x, z);
  return road && road.dist < reach + ROAD_KEEP ? null : median(ys);
}

/** Query. Farm plan for a grid cell, or null. */
const planNaturalFarm = (gen, ix, iz, near, at) => {
  const rnd = rng(hash3(gen.seed, ix, iz, FARM.salt)), span = FARM.cell - 2 * FARM.margin;
  const x0 = ix * FARM.cell + FARM.margin, z0 = iz * FARM.cell + FARM.margin;
  const d = townDistance(at, x0 + span / 2, z0 + span / 2), chance = d > FARM_NEAR_FROM && d < FARM_NEAR_TO ? FARM_CHANCE_NEAR : d >= FARM_NEAR_TO ? FARM_CHANCE_FAR : 0;
  if (rnd() >= chance) return null;
  const type = pickFarmType(rnd());
  for (let t = 0; t < FARM.tries; t++) {
    const x = x0 + Math.floor(rnd() * (span + 1)), z = z0 + Math.floor(rnd() * (span + 1)), L = plotLevel(gen, near, x, z, type);
    if (L !== null) return planFarm(gen, {x, z, L, type});
  }
  return null;
};

/** Camps: cell 96. A camp near a road is likely (it sits beside the road); in the wild they are rare. */
const CAMP = {cell: 96, margin: 16, chance_wild: 0.12, chance_road: 0.7, road_reach: 70, side_gap: 11, salt: 7080};
/** Query. Camp plan for a grid cell, or null. */
const planNaturalCamp = (gen, ix, iz, near) => {
  const rnd = rng(hash3(gen.seed, ix, iz, CAMP.salt)), span = CAMP.cell - 2 * CAMP.margin;
  let x = ix * CAMP.cell + CAMP.margin + Math.floor(rnd() * (span + 1)), z = iz * CAMP.cell + CAMP.margin + Math.floor(rnd() * (span + 1));
  const road = nearestRoadPoint(near("road", [x - CAMP.road_reach, z - CAMP.road_reach, x + CAMP.road_reach, z + CAMP.road_reach]), x, z);
  const onRoad = road && road.dist < CAMP.road_reach;
  if (rnd() >= (onRoad ? CAMP.chance_road : CAMP.chance_wild)) return null;
  if (onRoad) {
    const side = rnd() < 0.5 ? -1 : 1, clamp = (v, lo) => Math.max(lo + CAMP.margin, Math.min(lo + CAMP.cell - CAMP.margin, v));
    x = clamp(Math.round(road.x - road.dz * side * CAMP.side_gap), ix * CAMP.cell); z = clamp(Math.round(road.z + road.dx * side * CAMP.side_gap), iz * CAMP.cell);
  }
  const L = plotLevel(gen, near, x, z, "camp");
  return L === null ? null : planFarm(gen, {x, z, L, type: "camp"});
};

/** Homesteads: cell 96, like camps. Chance by distance from the nearest town: a band round towns (where the farm land is), a thin scatter far out. */
const HOMESTEAD = {cell: 96, margin: 24, tries: 6, salt: 7095, chance_near: 0.3, chance_far: 0.03};
/** Query. Homestead plan for a grid cell, or null. */
const planNaturalHomestead = (gen, ix, iz, near, at) => {
  const rnd = rng(hash3(gen.seed, ix, iz, HOMESTEAD.salt)), span = HOMESTEAD.cell - 2 * HOMESTEAD.margin;
  const x0 = ix * HOMESTEAD.cell + HOMESTEAD.margin, z0 = iz * HOMESTEAD.cell + HOMESTEAD.margin;
  const d = townDistance(at, x0 + span / 2, z0 + span / 2), chance = d > FARM_NEAR_FROM && d < FARM_NEAR_TO ? HOMESTEAD.chance_near : d >= FARM_NEAR_TO ? HOMESTEAD.chance_far : 0;
  if (rnd() >= chance) return null;
  for (let t = 0; t < HOMESTEAD.tries; t++) {
    const x = x0 + Math.floor(rnd() * (span + 1)), z = z0 + Math.floor(rnd() * (span + 1)), L = plotLevel(gen, near, x, z, "homestead");
    if (L !== null) return planHomestead(gen, {x, z, L});
  }
  return null;
};

/** @type {Array<{name: string, cell: number, plan: (gen: object, ix: number, iz: number, near: Function) => (object|null)}>} natural kinds in draw and priority order up to the bestiary sites: the pier (right after them) keeps clear of every one */
const BEFORE_PIER = [
  {name: "village", cell: VILLAGE.cell, plan: planNaturalVillage},
  {name: "tower", cell: TOWER.cell, plan: planNaturalTower},
  {name: "ruin", cell: RUIN.cell, plan: planNaturalRuin},
  {name: "bridge", cell: BRIDGE.cell, plan: planNaturalBridge},
  {name: "shrine", cell: SHRINE.cell, plan: planNaturalShrine},
  {name: "city", cell: CITY.cell, plan: planNaturalCity},
  {name: "town", cell: TOWN.cell, plan: planNaturalTown},
  {name: "road", cell: TOWN.cell, reach: ROAD_REACH, plan: planNaturalRoads},
  AIRPORT_KIND, // the civil airport (airport/site.js): new worlds only (ERA_AIRPORT). Right after the roads, which it checks itself (roads never yield) and after the city it stands beside; the farms, finds and scenes after it keep clear of its pad
  KYOTO_KIND, // Kyoto (kyoto/plan.js): new worlds only (ERA_KYOTO), its own grid; a district is 160 x 270 blocks, so it ranks right after the roads and the settlements, which it keeps clear of (the region shrines, which come next, keep clear of it), and every later kind (finds, camps, scenes) yields to it; no older plan moves because it plans nothing before ERA_KYOTO
  TOKYO_KIND, // Tokyo (tokyo/plan.js): new worlds only (ERA_TOKYO), planned only in a cell that holds a Kyoto, a few hundred blocks from it; a district is 201 x 201 blocks, so it ranks right after Kyoto, and every later kind yields to it; no older plan moves because it plans nothing before ERA_TOKYO
  LUCKY_KIND, // Las Vegas (luckymile/site.js): new worlds only (ERA_LUCKY_MILE), its own grid. A district is about 270 x 190 blocks and rare, so it draws after Kyoto but ranks right after the towns (claims.js CLAIM_RANK_AFTER): it keeps clear of the settlements and every other kind yields to it (the region shrines, which come next and never yield, keep clear of it); no older plan moves because it plans nothing before ERA_LUCKY_MILE
  {name: "lshrine", cell: LSHRINE.cell, reach: LSHRINE.reach, plan: planNaturalLanternShrines},
  {name: "farm", cell: FARM.cell, plan: planNaturalFarm},
  {name: "camp", cell: CAMP.cell, plan: planNaturalCamp},
  {name: "homestead", cell: HOMESTEAD.cell, plan: planNaturalHomestead}, // plowland and apiary (work/homestead.js)
  {name: "library", cell: LIBRARY.cell, plan: planNaturalLibrary}, // Library of Ages (ages/library.js): linking books for the Ages
  {name: "undermere", cell: UNDERMERE.cell, plan: planNaturalUndermere}, // buried city of the Ages (ages/undermere.js)
  GIANTLAND_KIND, // the Land of Giants: a hall for giants and its meadow, with the foot of the beanstalk (giants/plan.js): before the finds, which keep clear of it
  ...BIOMES2_NATURAL, // Vesper Keep (biomes2): after the roads and farms so its plateau wins
  ...FIND_KINDS,
  ...MILITARY_KINDS, // army camps, police stations, gun shops, checkpoints (src/game/military/plan.js): before the scenes, which keep clear of them
  ...VIGNETTE_KINDS, ...STORY_KINDS, // vignettes: small quiet scenes, secrets, and the notes of the stories (src/game/vignettes, src/game/stories)
  labKind(dryHeights), // the test facility: a ruin on high green ground over three tiers of test chambers (testlab/natural.js)
  ...BESTIARY_KINDS, // bandit camps, pirate coves, dragon crags, safari lookouts (bestiary/sites.js): after every settlement, scene and the test facility, which they keep clear of
  DINOLAND_KIND, // Dinosaur Valley (dinosaurs/site.js): after the bestiary sites, which it keeps clear of
  STORM_KIND, // storm places (lightrods/stormsites.js): new worlds only (ERA_STORMS), its own grid, after every kind it keeps clear of, so no older plan moves
];
/** Natural kinds in draw and priority order, without the rail lines. */
const WORLD = [
  ...BEFORE_PIER,
  pierKind(BEFORE_PIER.map(k => k.name)), // fishing piers (structures/pier.js): after every other surface kind of the home planners, which it keeps clear of
  {name: "portal_shrine", cell: SHRINE_GRID.cell, plan: planNaturalPortalShrine}, // ancient portal shrines (portalshrine.js): its own grid, so no other kind's layout changes
  {name: "beacon", cell: BEACON_GRID.cell, plan: planNaturalBeacon}, // Light Gardens (beacon/site.js): its own grid, after the portal shrine, so no other kind's layout changes
  {name: "gate_ruin", cell: GATE_RUIN_GRID.cell, plan: planNaturalGateRuin}, // ring gate ruins (gateruin.js): its own grid, after the shrines and gardens, so no other kind's layout changes
  MINESHAFT_KIND, // Mine Shaft Colony (mineshaft/site.js): its own grid, before the wild places, which keep clear of it, so no older plan moves
  DEEPMINE_KIND, // Deep Mine (deepmine/site.js): its own grid, after the colony, which it keeps clear of, and before the wild places, which keep clear of it
  WILD_KIND, // wild places (wild/index.js): its own grid, after every other surface kind, which it keeps clear of, so no older plan moves
  LANDMARK_KIND, MOUNTAIN_LANDMARK_KIND, // last: their parts draw over roads and anything else that strayed into a landmark
];

/** Kinds a rail line may touch: the towns it starts at, the roads it crosses, everything underground, and landmarks (tested through the terrain instead). */
const RAIL_SKIP = ["town", "road", "mine", "lattice", "undermere", "landmark", "landmark_mountain"]; // a landmark has no cheap plan to test: the lines test the terrain it reshapes (profile.lm)
/** Natural kinds in draw and priority order. The mine-cart lines (rails/lines.js) come last: they keep clear of every surface structure, so nothing draws over them. */
const RAILS = railKinds(WORLD.map(k => k.name).filter(name => !RAIL_SKIP.includes(name)));
/** Kinds a theme park must keep clear of: the settlements and big structures and the rail lines (the park is drawn last, over roads, farms and shrines, which are small and may be built over). */
const PARK_BLOCKERS = ["luckymile", "town", "village", "tower", "ruin", "bridge", "city", "library", "undermere", "giantland", "keep", "mine", "mineshaft", "deepmine", "homestead", "airport", "railline", "deepline", "pier", "wild", "dinoland", "army_camp", "police_station", "gun_shop", "checkpoint", ...BESTIARY_KINDS.map(k => k.name)]; // the military places (their parked vehicles stand on their own ground: a park drawn over them left cars in the air), and the bestiary sites (bestiary/sites.js) and the piers (pier.js)
/**
 * Kinds a great coaster keeps clear of: the settlements, big structures and rail lines (not roads, which it crosses on posts; not the landmarks, which it tests through the terrain).
 * Left out for cost: the kinds whose plans take seconds to make over the 1500 blocks a course reaches (gate ruins, bandit camps, portal shrines, light gardens, vignettes, dragon crags, wizards, stories),
 * and the mine decline (deepline: 5 s), the rail lines (5 s), the wild country (9 s), the lantern shrines (their plans are large and mostly empty: 29 % of tiles), the theme parks (5 s; a park lies within 240 blocks of its town, which the coaster keeps clear of), the pirate coves and army camps, which are small or quiet: a course that runs through one cuts it, as a road does.
 */
const COASTER_BLOCKERS = ["luckymile", "village", "tower", "ruin", "bridge", "city", "town", "farm", "camp", "homestead", "library", "undermere", "giantland", "keep", "mine", "mineshaft", "deepmine", "lattice", "testlab", "pier", "dinoland", "safari", "police_station", "gun_shop", "checkpoint", "wonder", "vault", "works"];
export const NATURAL = [...WORLD, ...RAILS, ...parkKinds(PARK_BLOCKERS), ...funfairKinds([...PARK_BLOCKERS, "themepark", "wonder"]), ...coasterKinds(COASTER_BLOCKERS, () => NATURAL.map(k => k.name))].map(thinned); // fewer plans in country and wild land (structures/density.js)

/**
 * Pure function. The reach of a forced request in a world: the most blocks its plan stretches from (x, z) along x or z, so a column farther away skips the plan (structures.js plansTouching).
 * The request carries a hint (universe/home.js `reach`); the grown Nookery of a world of ERA_STORE_REACH or later is wider than the hint of the old store (70), so it takes its own (GRAND_REACH).
 * Before that era the hint stands, because older worlds keep the walls they had (the outer walls past the hint were never drawn).
 *
 * @param {object} gen - terrain generator (era) @param {{kind: string, reach?: number}} req
 * @returns {number|undefined} undefined when the request has no reach (every column draws it)
 * @example forcedReach({era: 1}, {kind: "superstore", reach: 70}) // 70
 * @example forcedReach({era: 19}, {kind: "superstore", reach: 70}) // 96
 * @example forcedReach({era: 19}, {kind: "castle", reach: 45}) // 45
 */
export const forcedReach = (gen, req) => req.reach !== undefined && req.kind === "superstore" && atLeast(gen, ERA_STORE_REACH) ? Math.max(req.reach, GRAND_REACH) : req.reach;

/**
 * Query. The plan of a forced request. Throws on an unknown kind.
 *
 * @param {object} gen
 * @param {{kind: string, x: number, z: number}} req - see the list of requests in structures.js
 * @returns {{rect: number[], parts: object[]}}
 */
export function forcedPlan(gen, req) {
  const groundAt = (x, z) => Math.max(SEA + 1, gen.surfaceY(x, z));
  const id = hash3(gen.seed, req.x, req.z, 7050);
  switch (req.kind) {
    case "village": return atLeast(gen, ERA_ORGANIC) || (req.style && req.style !== "ring") ? planStyled(gen, req.style ?? "ring", req.x, req.z) : planVillage(gen, req.x, req.z, groundAt(req.x, req.z), FORCED_VILLAGE_FENCE);
    case "castle": return planCastle(gen, req.x, req.z, groundAt(req.x, req.z));
    case "tower": return planTower(gen, {x: req.x, z: req.z, L: groundAt(req.x, req.z), id, ...towerOptions(id, req)});
    case "ruin": return planRuin(gen, {x: req.x, z: req.z, L: groundAt(req.x, req.z), hw: req.hw ?? 4, hd: req.hd ?? 5, theme: req.theme ?? "stone", stairwell: req.stairwell ?? true, id});
    case "city": return planCity(gen, {x: req.x, z: req.z, L: groundAt(req.x, req.z), store: req.store ?? false, cell: CITY.cell});
    case "doors": return planDoorHall(gen, {x: req.x, z: req.z, L: groundAt(req.x, req.z)}); // the Door Hall (doors/showroom.js)
    case "superstore": return planStore(gen, {...forcedStoreSpec(req), L: groundAt(req.x, req.z)});
    case "town": return planTown(gen, {x: req.x, z: req.z, L: groundAt(req.x, req.z), K: req.K ?? 2});
    case "bridge": return planBridge(gen, forcedBridgeSpec(gen, req));
    case "library": return forcedLibrary(gen, req, groundAt(req.x, req.z));
    case "undermere": return forcedUndermere(gen, req);
    case "dinoland": return forcedDinoland(gen, req); // {x, z}: Dinosaur Valley with its middle at (x, z) (dinosaurs/site.js)
    case "giantland": return forcedGiantland(gen, req); // {x, z, rot?}: the hall of the giants at (x, z); the stalk is a big structure (giants/kind.js)
    case "keep": return forcedKeep(gen, req, groundAt(req.x, req.z));
    case "mine": return forcedMine(gen, req);
    case "deepmine": return forcedDeepMine(gen, req); // {x, z, S?}: the Deep Mine with its cage shaft at (x, z) (deepmine/site.js)
    case "mineshaft": return forcedMineshaft(gen, req); // {x, z, S?}: the Mine Shaft Colony with its shaft at (x, z) (mineshaft/site.js)
    case "lattice": return forcedLattice(gen, req);
    case "railline": return forcedRailLine(gen, req); // {x, z, x2, z2}: a rail line between two points (rails/lines.js)
    case "deepline": return forcedDeepLine(gen, req); // the decline of the forced mine at (x, z)
    case "themepark": return forcedThemePark(gen, req, groundAt(req.x, req.z)); // a theme park centred on (x, z) (themepark/plan.js)
    case "shopfronts": return forcedShopfronts(gen, req, groundAt(req.x, req.z)); // {x, z}: the Shopfront Street, a front of every shop role (structures/shopfronts.js)
    case "funfair": return forcedFunfair(gen, req, groundAt(req.x, req.z)); // {x, z, theme?}: a funfair centred on (x, z) (funfair/plan.js)
    case "greatcoaster": return forcedCoaster(gen, req); // {x, z, heading?, style?, steps?}: a long coaster starting at (x, z) (coasters/plan.js)
    case "testlab": return forcedLab(gen, req); // {x, z, L?}: the test facility at (x, z) on ground built up to its depth (testlab/natural.js)
    case "wonder": case "vault": case "works": return forcedFind(gen, req, groundAt(req.x, req.z));
    case "luckymile": return forcedLuckyMile(gen, req, groundAt(req.x, req.z)); // {x, z, link?}: Lucky Mile with the middle of its Strip at (x, z) (luckymile/site.js)
    case "tokyo": return forcedTokyo(gen, req, groundAt(req.x, req.z)); // {x, z, rot?}: a Tokyo district with its middle (the crossing) at (x, z) (tokyo/plan.js)
    case "kyoto": return forcedKyoto(gen, req, groundAt(req.x, req.z)); // {x, z, rot?}: a Kyoto district with its origin at (x, z) (kyoto/plan.js)
    case "stormwork": return forcedStorm(gen, req, groundAt(req.x, req.z)); // {x, z, type?: "lab"|"stormtower"|"rodfield"}: a storm place (lightrods/stormsites.js)
    case "vignette": case "secret": return forcedScene(gen, req);
    case "story": case "wizard": return forcedStory(gen, req);
    case "army_camp": case "police_station": case "gun_shop": case "checkpoint": return forcedMilitary(gen, req); // military/plan.js
    case "bandit_camp": case "pirate_cove": case "dragon_crag": case "safari": return forcedSite(gen, req); // bestiary/sites.js
    case "portal_shrine": return planShrineSite(gen, {x: req.x, z: req.z, L: groundAt(req.x, req.z), rot: req.rot ?? 0}); // {x, z, rot?}: an ancient portal shrine (portalshrine.js)
    case "gate_ruin": return planGateRuinSite(gen, {x: req.x, z: req.z, L: groundAt(req.x, req.z), rot: req.rot ?? 0}); // {x, z, rot?}: a ring gate ruin (gateruin.js)
    case "beacon": return forcedBeacon(gen, req); // {x, z, rot?, reward?, story?, mirrors?, mode?, splitters?, colours?}: a Light Garden (beacon/site.js)
    case "dungeon": return null; // a big-structure kind: vast/index.js places it (dungeons/kind.js)
    case "tank_arena": return forcedArena(gen, req); // {x, z}: the Tank Arena valley (tankarena/site.js)
    case "vampire_castle": return forcedVampireCastle(gen, req); // {x, z}: the vampire castle, its crag, road and pikes (vampire/site.js)
    case "carrier": return forcedCarrier(gen, req); // {x, z}: the flooded berth and the aircraft carrier (fleet/site.js)
    case "airbase": return forcedAirbase(gen, req); // {x, z}: the airbase on its levelled pad (fleet/base_site.js)
    case "airport": return forcedAirport(gen, req); // {x, z, rot?, L?, city?: {x, z, level}}: the civil airport (airport/site.js)
    case "wild": return forcedWild(gen, req, groundAt(req.x, req.z)); // {x, z, type}: a wild place (wild/index.js)
    default: throw new Error(`unknown structure request kind "${req.kind}"`);
  }
}

/**
 * Query. Bridge spec for a forced request {x, z, x2, z2}: runs along the longer axis through (x, z), sags when it crosses a canyon.
 *
 * @param {object} gen
 * @param {{x: number, z: number, x2: number, z2: number, width?: number, broken?: boolean, sag?: number}} req
 */
function forcedBridgeSpec(gen, req) {
  const axis = Math.abs(req.x2 - req.x) >= Math.abs(req.z2 - req.z) ? 0 : 1;
  const c = axis === 0 ? req.z : req.x, s0 = axis === 0 ? req.x : req.z, s1 = axis === 0 ? req.x2 : req.z2;
  const a = Math.min(s0, s1), b = Math.max(s0, s1), at = s => axis === 0 ? [s, c] : [c, s];
  let gap = 0;
  for (let s = a; s <= b; s++) { const [x, z] = at(s), p = gen.profile(x, z); if (p.canF > 0 && p.h - p.canFloor >= 6) gap++; }
  const n = b - a + 1;
  return {
    axis, c, a, b, hA: gen.surfaceY(...at(a)), hB: gen.surfaceY(...at(b)), gap, width: req.width ?? 3,
    sag: req.sag ?? (gap >= 8 ? Math.min(3, 1 + Math.floor(gap / 14)) : 0),
    broken: req.broken ? {at: Math.floor(n / 2) - 1, len: 2} : null,
  };
}
