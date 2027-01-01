/**
 * The Places registry: every kind of discoverable thing in the world, and how to find the nearest one. The Places menu (Demos menu and
 * `/places`) lists the kinds and teleports to the nearest instance, generating the area on arrival.
 *
 * Add a kind with ONE call:
 *
 *   register({id: "my_kind", label: "My kind of thing", group: "Group in the menu", blurb: "One line.", time: 0.5, locate})
 *
 * `locate(gen, from)` takes the world's terrain (`game.world.terrain`, or `terrainFor(seed)` in a script) and `from = {x, z}`, and returns the
 * nearest spot `{x, y, z, yaw, pitch?, exact?}` or null. y is the feet height and yaw 0 looks toward -z; `exact: true` means the spot is a
 * ready standing place (a view of a scene), otherwise the player is settled on the nearest open ground. `locate` may also be a generator
 * function that `yield`s now and then while it searches, so the menu can search between frames instead of freezing (see `searchPlans`).
 * `time` is the hour the thing looks best at (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight); the menu can go at that hour.
 *
 * `needs` (optional) names the kind of the World Profile (universe/profiles.js) the row needs, e.g. "structure:town"; the row is listed and searched only in a world
 * that allows it. Without `needs` a row needs `place:<its id>`, which only the home world allows until a profile lists it. `planKind` rows need `structure:<kindName>`.
 * `awayOnly` rows are not listed in the home world (the row that leaves another world). `arrive(game)` (optional) runs after a plain teleport to the row and returns text to add to what is said.
 *
 * Helpers: `searchPlans` finds the nearest structure plan of a natural kind (structures/kinds.js) that passes a test, `spotOfPlan` makes a
 * spot from a plan. Most kinds are one line with them.
 */
import {planAt} from "./structures.js";
import {NATURAL} from "./structures/kinds.js";
import {createTerrain} from "./terrain.js";
import {ERA_OLD} from "./world/era.js";
import {SCENES} from "./vignettes/scenes.js";
import {SECRETS} from "./vignettes/secrets.js";
import {THREADS} from "./stories/threads.js";
import {WIZARD_SCENES} from "./stories/wizards.js";
import {STORM_TYPES} from "./lightrods/stormsites.js";
import {PLACE_NAME as AIRPORT_NAME, PLACE_BLURB as AIRPORT_BLURB} from "./airport/lore.js";
import {REGISTRIES as FIND_REGISTRIES} from "./structures/finds/kinds.js";
import {WILD} from "./wild/index.js"; // wild places: one Places row per type (wild/)
import {nearestSite as nearestFind} from "./finds/places.js";
import {siteOfCell as landmarkSite, gridOf as landmarkGrid, LM_CELL, KINDS as LANDMARKS} from "./landmarks/sites.js";
import {landmarkView} from "./landmarks/plan.js";
import {siteOfCell as islandSite, SITE_CELL as ISLAND_CELL} from "./skyisland/layout.js";
import {superSiteOfCell, SUPER_CELL} from "./skyisland/super/site.js";
import {PLACES as BIOME_PLACES} from "./biomes2/places.js";
import {VILLAGE_PLACES} from "./structures/villages/index.js";
import {WEATHER_PLACES} from "./weather/places.js";
import {AGE_PLACES} from "./ages/places.js";
import {VAST_PLACES} from "./vast/places.js";
import {LOWTIDE_PLACES} from "./worlds/lowtide/places.js";
import {CINDER_PLACES} from "./worlds/cinder/places.js";
import {AMATERIA_PLACES} from "./worlds/amateria/places.js";
import {FRONT_PLACES} from "./front/places.js";
import {ARENA_PLACES} from "./weapons/arena_places.js";
import {PLACES as SPACE_PLACES} from "./space/places.js";
import {clearArrival} from "./arrival.js";
import {BESTIARY_PLACES} from "./bestiary/sites.js";
import {LAB_PLACES} from "./testlab/places.js";
import {DUNGEON_PLACES} from "./dungeons/places.js";
import {patchAt as blightPatchAt, CELL as BLIGHT_CELL, MAX_RADIUS as BLIGHT_RADIUS} from "./plague/blightrules.js"; // the blight: patches of sick soil (plague/)
import {allows, worldIdOf, HOME} from "./universe/profiles.js"; // the World Profile: a row shows only in the worlds that allow what it needs

/** How far a search goes, in blocks. A kind that does not exist in a world must still end the search. */
export const SEARCH_RADIUS = 6000;
/** Blocks in front of a structure's south edge where a visitor arrives, looking at it, and the height above ground when arriving at a point. */
const ARRIVE_MARGIN = 6, ARRIVE_LIFT = 3;
/** A plan's focus (what the visitor comes to see) is its middle this far above the ground (blocks). */
const FOCUS_LIFT = 2;
/** Festive places: blocks south of the plaza where a visitor stands (outside the town, as the show is seen from far), and the pitch (radians, positive looks up) toward the bursts or the sky lanes. */
const FESTIVAL_STAND = 70, FESTIVAL_PITCH = 0.45, SKY_PITCH = 0.5;
/** The time a search may run before it hands the frame back, in milliseconds. */
const SLICE_MS = 8;

/** The kinds, in the order of registration. */
const kinds = new Map();

/**
 * Command. Registers a kind of discoverable thing (see the top of this file).
 *
 * @param {{id: string, label: string, group: string, blurb?: string, time?: number, seen?: string, awayOnly?: boolean, arrive?: (game) => string, locate: Function}} kind
 * @throws {Error} for a duplicate id or a missing field
 */
export function register(kind) {
  for (const k of ["id", "label", "group", "locate"]) if (!kind[k]) throw new Error(`places: a kind needs "${k}"`);
  if (kinds.has(kind.id)) throw new Error(`places: kind "${kind.id}" is already registered`);
  kinds.set(kind.id, {blurb: "", time: null, seen: null, needs: `place:${kind.id}`, ...kind});
}

/**
 * Query. Whether a row of the Places menu may appear in the world of a terrain: its `needs` must be allowed by the world's profile.
 * @param {object} gen - the world's terrain (`game.world.terrain`)
 * @param {{needs: string}} kind - a registered kind
 */
export const placeAllowed = (gen, kind) => allows(worldIdOf(gen), kind.needs) && !(kind.awayOnly && worldIdOf(gen) === HOME);

/** The group of the universe's atlas rows (universe/index.js): they repeat places registered elsewhere, so the other row wins. */
const ATLAS_GROUP = "Atlas";

/**
 * Pure function. One kind per place: of kinds with the same label (ignoring case) only one stays, a row of another group before an atlas
 * row, else the first. The stayer keeps its own place in the order.
 *
 * @param {{label: string, group: string}[]} kinds
 * @returns {{label: string, group: string}[]}
 *
 * @example oneRowPerPlace([{label: "Moon", group: "Atlas"}, {label: "moon", group: "Space"}, {label: "Keep", group: "Atlas"}]).map(k => k.group) // ["Space", "Atlas"]
 */
export function oneRowPerPlace(kinds) {
  const stayer = new Map();
  for (const kind of kinds) {
    const key = kind.label.toLowerCase(), held = stayer.get(key);
    if (!held || (held.group === ATLAS_GROUP && kind.group !== ATLAS_GROUP)) stayer.set(key, kind);
  }
  return kinds.filter(kind => stayer.get(kind.label.toLowerCase()) === kind);
}

/**
 * Query. The kinds listed in the Places menu of a world (the ones its profile allows), one row per place; the way out of another world (`awayOnly`) comes first,
 * so it is on screen when the menu opens. @param {object} gen - the world's terrain
 */
export const placeKindsIn = gen => {
  const kinds = oneRowPerPlace(placeKinds().filter(kind => placeAllowed(gen, kind)));
  return [...kinds.filter(kind => kind.awayOnly), ...kinds.filter(kind => !kind.awayOnly)];
};

/** Query. All kinds, in the order of registration. */
export const placeKinds = () => [...kinds.values()];

/** Query (memoized per seed and era). The terrain of a seed in a world era (default ERA_OLD, the era of every demo world), for scripts and tests (the game uses the world's own terrain). */
export const terrainFor = (() => { const memo = new Map(); return (seed, era = ERA_OLD) => { const key = seed + "@" + era; if (!memo.has(key)) memo.set(key, createTerrain(seed, era)); return memo.get(key); }; })();

/**
 * Pure function. The cells [[ix, iz], ...] on the square ring of Chebyshev radius r around a cell.
 *
 * @example ringCells(0, 0, 0) // [[0, 0]]
 * @example ringCells(0, 0, 1).length // 8
 * @example ringCells(5, 5, 2).every(([x, z]) => Math.max(Math.abs(x - 5), Math.abs(z - 5)) === 2) // true
 */
export function ringCells(cx, cz, r) {
  if (r === 0) return [[cx, cz]];
  const out = [];
  for (let d = -r; d <= r; d++) out.push([cx + d, cz - r], [cx + d, cz + r]);
  for (let d = -r + 1; d <= r - 1; d++) out.push([cx - r, cz + d], [cx + r, cz + d]);
  return out;
}

/**
 * Query. The nearest of the things in cells of a grid: walks rings of cells outward, `thing(ix, iz)` gives the thing of a cell (or null),
 * and stops once no closer one can exist. A generator: it yields after every cell, so a driver can slice the work.
 *
 * @param {number} cell - grid cell size @param {{x: number, z: number}} from
 * @param {(ix: number, iz: number) => ({x: number, z: number}|null)} thing - the position of the cell's thing, or null
 * @returns {Generator<void, {x: number, z: number, ix: number, iz: number}|null>}
 */
export function* nearestInGrid(cell, from, thing) {
  const cx = Math.floor(from.x / cell), cz = Math.floor(from.z / cell);
  let best = null;
  for (let r = 0; r <= Math.ceil(SEARCH_RADIUS / cell); r++) {
    if (best && best.d < (r - 1) * cell) break;
    for (const [ix, iz] of ringCells(cx, cz, r)) {
      const at = thing(ix, iz);
      if (at) { const d = Math.hypot(at.x - from.x, at.z - from.z); if (!best || d < best.d) best = {...at, ix, iz, d}; }
      yield;
    }
  }
  return best;
}

/**
 * Pure function. The middle of a plan: its `centre` when it has one, else the middle of its rectangle.
 *
 * @example centreOf({centre: [3, 4]}) // [3, 4]
 * @example centreOf({rect: [0, 0, 10, 20]}) // [5, 10]
 */
export const centreOf = plan => plan.centre ?? [(plan.rect[0] + plan.rect[2]) / 2, (plan.rect[1] + plan.rect[3]) / 2];

/**
 * Query. The nearest plan of a natural kind that passes a test.
 *
 * @param {object} gen @param {string} kindName - e.g. "vignette", "town" @param {{x: number, z: number}} from
 * @param {(plan: object) => boolean} [accept]
 * @returns {Generator<void, object|null>} the plan
 */
export function* searchPlans(gen, kindName, from, accept = () => true) {
  const cell = NATURAL.find(k => k.name === kindName).cell;
  const hit = yield* nearestInGrid(cell, from, (ix, iz) => {
    const plan = planAt(gen, kindName, ix, iz);
    if (!plan || !accept(plan)) return null;
    const [x, z] = centreOf(plan);
    return {x, z, plan};
  });
  return hit?.plan ?? null;
}

/** Pure function. The middle value of a list of numbers (the upper one for an even count). @example median([5, 1, 9]) // 5 */
const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/**
 * Query. A spot for a plan: its own `view` when it has one (a scene is looked at from a chosen place), else just south of its footprint, looking at it.
 * The spot's `focus` is the plan's middle, FOCUS_LIFT above the median ground of the middle and the corners of its footprint (a bridge's middle is a canyon floor but four of the five are rims; a hill is no taller than most of its footprint),
 * sized by the plan's radius (else half its footprint), so an arrival can be checked and cleared (arrival.js).
 *
 * @param {object} gen @param {object} plan
 * @returns {{x: number, y: number, z: number, yaw: number, pitch?: number, exact?: boolean, focus: {at: number[], size: number}}}
 */
export function spotOfPlan(gen, plan) {
  const [mx, mz] = centreOf(plan), [x0, z0, x1, z1] = plan.rect, ground = median([[mx, mz], [x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => gen.surfaceY(Math.round(x), Math.round(z))));
  const focus = {at: [mx + 0.5, ground + FOCUS_LIFT, mz + 0.5], size: plan.radius ?? Math.max(x1 - x0, z1 - z0) / 2};
  if (plan.view) return {...plan.view, exact: true, focus};
  const x = Math.round(mx), z = Math.round(plan.rect[3]) + ARRIVE_MARGIN;
  return {x: x + 0.5, y: gen.surfaceY(x, z) + ARRIVE_LIFT, z: z + 0.5, yaw: 0, focus};
}

/**
 * Query. The nearest to `from` of a list of plans (by their middle), or null.
 * @example nearestPlan([{centre: [10, 0]}, {centre: [3, 4]}], {x: 0, z: 0}).centre // [3, 4]
 */
const nearestPlan = (plans, from) => {
  const away = plan => { const [x, z] = centreOf(plan); return Math.hypot(x - from.x, z - from.z); };
  return plans.reduce((best, plan) => !best || away(plan) < away(best) ? plan : best, null);
};

/** Command. Registers a kind that is the nearest plan of a natural kind (or the nearest over a list of kinds, as the coasters of the coaster grid and the Underworld grid; optionally of one type), arriving at `spotOfPlan`. */
const planKind = (id, label, group, blurb, kindName, accept, extra = {}) => {
  const names = [].concat(kindName);
  register({id, label, group, blurb, needs: `structure:${names[0]}`, ...extra, locate: function* (gen, from) {
    const found = [];
    for (const name of names) found.push(yield* searchPlans(gen, name, from, accept));
    const plan = nearestPlan(found.filter(Boolean), from);
    return plan && spotOfPlan(gen, plan);
  }});
};

/* ---------------- the kinds of this agent: vignettes, secrets, stories, wizards ---------------- */

/** One line for each older scene and secret, shown in the Places menu (a newer type carries its own `blurb`). */
const BLURBS = {
  swing_cliff: "A swing set at the edge of a drop, facing the sunset. Sit on it and it swings.",
  bench_lamp: "A bench under a lamp post, looking out over a drop.",
  telescope: "A telescope on a hilltop. Look through it to zoom.",
  lantern_path: "A path of lanterns that leads to one lone tree.",
  cairn: "A tower of balanced stones on a ridge.",
  picnic: "A blanket and a basket at the water's edge.",
  dock: "A little dock with a fishing rod and a lantern.",
  rowboat: "A rowboat tied up at the shore. Climb in.",
  sunken_boat: "A rowboat that sank in the shallows long ago.",
  beach_chair: "A beach chair and a parasol on warm sand.",
  tire_swing: "A tire hanging from a lone tree. Swing in it.",
  hammock: "A hammock between two trees. Lie down.",
  treehouse: "A small treehouse with a rope ladder.",
  sundial_garden: "A forgotten garden with a sundial that tells the time.",
  blanket_hill: "A blanket on a hill, for lying down and looking at the sky.",
  kite_tree: "A kite stuck in a tree, its string trailing down.",
  clothesline: "Washing on a line, moving in the wind.",
  scarecrow: "A scarecrow in a small field.",
  campfire_logs: "A fire ring with log seats around it.",
  stone_circle: "Standing stones with lanterns, quiet at dusk.",
  mailbox: "A mailbox in the middle of nowhere. Open it.",
  wishing_well: "A well to throw a brass coin into.",
  birdhouses: "Birdhouses on a post.",
  snowman: "A snowman with a red scarf.",
  orchard: "A few apple trees and a ladder.",
  carved_tree: "Two sets of initials carved in a trunk.",
  waterfall_room: "A dry room behind a waterfall.",
  fairy_door: "A very small door in the foot of a tree.",
  mushroom_ring: "A ring of mushrooms in the grass.",
  whale_bones: "The bones of something huge, half buried.",
  flower_smile: "Flowers planted in the shape of a smile.",
  lone_lamp: "A lit lamp, deep in the woods, with nobody near it.",
  bottle_on_sand: "A bottle with a note, half buried in the sand.",
  cat_shed: "A cat asleep on a shed roof.",
  time_capsule: "A buried barrel. Dig where the grass is different.",
  dog_grave: "A small stone for a good dog.",
  living_room: "A sofa, a rug and a lamp, set out in a meadow.",
  door_to_nowhere: "A door standing alone in a field.",
  x_marks: "A red X on the ground.",
  look_up: "Letters laid out on the ground. Look up to read them.",
  little_library: "A little box of books on a post. Take one, leave one.",
};

/** Best hours (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight) of the scenes that care about the time of day. */
const BEST_TIME = {swing_cliff: 0.47, bench_lamp: 0.48, picnic: 0.3, telescope: 0.72, stone_circle: 0.6, lantern_path: 0.6, campfire_logs: 0.68, blanket_hill: 0.7, lone_lamp: 0.7, look_up: 0.25, rowboat: 0.5, dock: 0.5, beach_chair: 0.45};
for (const t of SCENES) planKind(`vignette:${t.key}`, t.name, "Quiet scenes", BLURBS[t.key] ?? t.blurb, "vignette", p => p.type === t.key, {time: BEST_TIME[t.key] ?? t.time ?? null, seen: `vignette:${t.key}`});
for (const t of SECRETS) planKind(`secret:${t.key}`, t.name, "Secrets", BLURBS[t.key] ?? t.blurb, "secret", p => p.type === t.key, {time: BEST_TIME[t.key] ?? t.time ?? null, seen: `secret:${t.key}`});
for (const t of THREADS) planKind(`story:${t.id}`, t.title, "Stories", "The first note of a trail that ends at a person.", "story", p => p.type === t.id, {seen: `story:${t.id}`});
for (const t of WIZARD_SCENES) planKind(t.key, t.name, "Wizards", "A wizard's home. The wizard works with light.", "wizard", p => p.type === t.key, {seen: `wizard:${t.key}`, time: t.key === "wizard_ysolde" ? 0.5 : null});

for (const t of STORM_TYPES) planKind(`stormwork:${t.key}`, t.name, "Places to visit", t.blurb, "stormwork", p => p.type === t.key, {seen: `stormwork:${t.key}`}); // lightrods/stormsites.js: new worlds only
/** Lucky Mile (luckymile/plan.js, new worlds only): one row for each standing view of the plan. Name and blurbs are invented, not approved by the owner. */
const LUCKY_ROWS = [
  ["strip", "Las Vegas: the Strip", "A wide boulevard of neon, palms, crosswalks and footbridges, with six resorts along it."],
  ["resort", "Las Vegas: casino hotel", "The front of the casino hotel (the Grand Tick), with its clock tower and nine floors of rooms."],
  ["lobby", "Las Vegas: casino hotel lobby", "A marble lobby with chandeliers and an escalator up to the mezzanine."],
  ["casino", "Las Vegas: the casino floor", "Slot machines, card tables and a roulette wheel under the chandeliers."],
  ["rooms", "Las Vegas: hotel floor", "A hotel corridor of numbered rooms. Take the lift."],
  ["roof", "Las Vegas: the roof", "The roof of the tower, over the whole Strip."],
  ["bridge", "Las Vegas: footbridge", "A glass-railed footbridge over the Strip."],
];
for (const [key, label, blurb] of LUCKY_ROWS) register({id: `luckymile:${key}`, label, group: "Places to visit", blurb, needs: "structure:luckymile", time: 0.7, locate: function* (gen, from) { const plan = yield* searchPlans(gen, "luckymile", from); return plan && {...plan.views[key], focus: spotOfPlan(gen, plan).focus}; }});

planKind("airport", AIRPORT_NAME, "Places to visit", AIRPORT_BLURB, "airport", () => true, {seen: "airport"}); // airport/site.js: new worlds only (ERA_AIRPORT); arrives on the plaza in front of the terminal
planKind("kyoto", "Kyoto", "Places to visit", "An old Kyoto-style town of wooden townhouses, a canal and a castle, with a hill of 1000 vermilion gates that climbs to a temple, a pagoda and a wooden stage. New worlds only.", "kyoto", () => true, {seen: "kyoto", time: 0.5}); // kyoto/plan.js

planKind("tokyo", "Tokyo", "Places to visit", "A dense neon district beside Kyoto: the big scramble crossing with its crowd, towers with signs and screens, a konbini, vending machines, a rail line on a viaduct with a station and trains, a lantern alley of tiny bars, a small shrine between two towers and a red-and-white lattice tower. New worlds only.", "tokyo", () => true, {seen: "tokyo", time: 0.66}); // tokyo/plan.js

/* ---------------- the other agents' kinds ---------------- */

for (const [kindName, types] of Object.entries(FIND_REGISTRIES)) for (const t of types) planKind(`${kindName}:${t.key}`, t.name, {wonder: "Wonders", vault: "Vaults", works: "Working places"}[kindName], t.blurb ?? "", kindName, p => p.type === t.key);
planKind("plague:fallen_village", "Fallen Village", "Places to visit", "A village the plague took. Its people walk as hooded zombies, its doors are webbed. Cure them with Plague Cure.", "village", p => p.fallen); // plague/fallen.js
register({id: "plague:blight", label: "Blight Patch", group: "Places to visit", blurb: "Sick green soil round a Blight Heart. It spreads slowly. Plague Cure on the heart ends it.", needs: "structure:blight", // plague/blight.js
  locate: function* (gen, from) {
    const hit = yield* nearestInGrid(BLIGHT_CELL, from, (ix, iz) => blightPatchAt(gen.seed, ix, iz));
    return hit && spotOfPlan(gen, {centre: [hit.x, hit.z], rect: [hit.x - BLIGHT_RADIUS, hit.z - BLIGHT_RADIUS, hit.x + BLIGHT_RADIUS, hit.z + BLIGHT_RADIUS]});
  }});
for (const t of WILD) planKind(`wild:${t.key}`, t.name, "Wild places", t.blurb, "wild", p => p.type === t.key, {seen: `wild:${t.key}`}); // wild/: salt pans, groves, camps, wrecks, shrines

// finds: towns with fairy lights, the evening of a festival night, and the sky lanes of the airships (finds/places.js, finds/festive/)
register({id: "festive_town", label: "Festive town", group: "Wonders", blurb: "A town with fairy lights between the houses, a lit tree in the plaza and wreaths on the gates.", time: 0.6,
  locate: (gen, from) => { const f = nearestFind(gen, {festive: true}, from.x, from.z); return f && {x: f.x + 0.5, y: gen.surfaceY(Math.round(f.x), Math.round(f.z) + FESTIVAL_STAND) + ARRIVE_LIFT, z: f.z + FESTIVAL_STAND + 0.5, yaw: 0}; }});
register({id: "festival_night", label: "Festival night", group: "Wonders", blurb: "A festive town on the evening of a festival night, a few minutes before its fireworks show. The calendar moves to the next one.", time: 0.55, festival: true,
  locate: (gen, from) => { const f = nearestFind(gen, {festive: true}, from.x, from.z); return f && {x: f.x + 0.5, y: gen.surfaceY(Math.round(f.x), Math.round(f.z) + FESTIVAL_STAND) + ARRIVE_LIFT, z: f.z + FESTIVAL_STAND + 0.5, yaw: 0, pitch: FESTIVAL_PITCH}; }});
register({id: "sky_traffic", label: "Sky traffic", group: "Wonders", blurb: "A region where airships and starships circle high above.", time: 0.3,
  locate: (gen, from) => { const f = nearestFind(gen, {sky: true}, from.x, from.z); return f && {x: f.x + 0.5, y: gen.surfaceY(Math.round(f.x), Math.round(f.z)) + ARRIVE_LIFT, z: f.z + 0.5, yaw: 0, pitch: SKY_PITCH}; }});

/** Display names and the blurb of the older natural kinds (structures/kinds.js). */
const STRUCTURES = [["city", "City"], ["town", "Town"], ["village", "Village"], ["tower", "Tower"], ["ruin", "Ruin"], ["bridge", "Bridge"], ["lshrine", "Lantern shrine"], ["shrine", "Shrine"], ["farm", "Farm"], ["camp", "Camp"]];
planKind("testlab", "Test Facility", "Places to visit", "A mossy ruin over a lift that goes down to nine test chambers: gates, cubes, light bridges, and an overseer who talks.", "testlab", () => true, {time: 0.3}); // testlab/
planKind("testlab:cornfield", "Test Facility: the door in the corn", "Places to visit", "A lone door standing in the middle of a cornfield. Open it, step through, and the ground takes you down to the test chambers.", "testlab", p => p.lab.entrance === "cornfield", {time: 0.3}); // testlab/entrances.js
planKind("testlab:rainforest", "Test Facility: the weed drop", "Places to visit", "A patch of big rainforest round a mossy ruin. West of the ruin one patch of weeds has nothing under it: step on it and you fall a long way down into the facility.", "testlab", p => p.lab.entrance === "rainforest", {time: 0.3}); // testlab/entrances.js
planKind("portal_shrine", "Ancient portal shrine", "Places to visit", "A stone arch on a paved plaza with a lit plinth and a ring of small folk kneeling. Walk up to the arch, use it, or shoot it with a Portal Gun: it opens a portal to a pedestal on another world.", "portal_shrine", () => true, {time: 0.3}); // structures/portalshrine.js, finds/shrines.js
planKind("gate_ruin", "Ancient ring gate", "Places to visit", "A whole ring of dark metal standing on a worn plaza, with a dialer on a post beside it. Right click the dialer, pick a destination, and the ring fills with light.", "gate_ruin", () => true, {time: 0.3}); // structures/gateruin.js, gates/runtime.js
/** Light Garden rewards as Places rows: [kind, label] (beacon/rewards.js). */
const REWARD_PLACES = [["vault", "Vault door"], ["stair", "Rising stair"], ["tree", "Dead tree grows"], ["fountain", "Fountain runs"], ["statue", "Golden statue"], ["garden", "Garden blooms"], ["star", "Constellation"]];
planKind("light_garden", "Light Garden", "Places to visit", "A rare garden of tall stone towers with a lantern on one and mirrors on the rest, all scrambled. Climb a stair or turn the crank at a tower's foot, aim the beam at every lamp, and the garden gives something back. Robed Keepers kneel by the altar and tell its story.", "beacon", () => true, {time: 0.3}); // beacon/site.js
for (const [kind, label] of REWARD_PLACES) planKind(`light_garden:${kind}`, `Light Garden: ${label}`, "Places to visit", `A Light Garden whose reward is: ${label.toLowerCase()}.`, "beacon", p => p.gardens[0].reward === kind, {time: 0.3}); // beacon/rewards.js
for (const p of LAB_PLACES) register(p); // a row per test chamber and per co-op lobby (testlab/places.js)
for (const [name, label] of STRUCTURES) planKind(`structure:${name}`, label, "Places to visit", `The nearest ${label.toLowerCase()}.`, name);
planKind("work:homestead", "Plowland and apiary", "Places to visit", "A fenced field where an ox pulls a plow and a farmer follows, sowing and cutting, while a beekeeper tends three hives. The rows change from day to day.", "homestead", () => true, {time: 0.18}); // work/
planKind("work:dogwalk", "Dog walkers", "Places to visit", "A town in the morning. On the roads out of it, gnomes walk their dogs on leashes.", "town", () => true, {time: 0.12}); // work/dogwalk.js
for (const [style, label, blurb] of VILLAGE_PLACES) planKind(`village:${style}`, label, "Places to visit", blurb, "village", p => p.style === style); // one row per village style (structures/villages/index.js)

// ages: the Library of Ages (linking books) and the buried city Undermere, arriving in front of its gatehouse (ages/undermere.js)
planKind("ages:library", "Library of Ages", "Places to visit", "A hall of linking books. Read one on its lectern and touch the picture to step into another Age.", "library", () => true, {time: 0.3});
for (const p of AGE_PLACES) register(p); // a row per Age with its own generator: links there (ages/places.js)
// the big structures of the tall world: Undermere at full scale, the silo city, the starship (vast/places.js)
for (const p of VAST_PLACES) register(p);
for (const p of DUNGEON_PLACES) register(p); // each built dungeon kind: entrance, set piece, treasure chamber (dungeons/places.js)
for (const p of LOWTIDE_PLACES) register(p); // Low Tide: the ferry, a Highdry village, a wreck, the Hadal Stair, the Smokers (worlds/lowtide/places.js)
for (const p of FRONT_PLACES) register(p); // the Front: one warp per mission (front/places.js)
for (const p of ARENA_PLACES) register(p); // the Shooting Arenas (weapons/arena_places.js)
for (const p of CINDER_PLACES) register(p); // the Cinderlands: the gate, its biomes, the Keep (worlds/cinder/places.js)
for (const p of AMATERIA_PLACES) register(p); // Amateria: the landing, the tower, the three machines, the Far Light (worlds/amateria/places.js)
for (const p of SPACE_PLACES) register(p); // the belt: launch yard, cube edges, world pillars, the Moon (space/places.js)

// rails and theme parks: a theme park beside a town, a mine-cart line down a mine's decline and a line between towns (themepark/, rails/)
planKind("themepark", "Theme park", "Places to visit", "A fenced fairground with a roller coaster, a Ferris wheel, a carousel, bumper cars and games. Right click the coaster's track at its station to ride.", "themepark", () => true, {time: 0.42});
// funfairs: a fenced park beside a town whose theme comes from the town: midway, haunted, water, medieval, space, farm, carnival, each with rides of its own (funfair/)
planKind("funfair", "Funfair", "Places to visit", "A fenced park beside a town with a main walk and rides on both sides. There are seven kinds (midway, haunted park, water park, medieval fair, space park, harvest fair, carnival) with different rides, colours and layouts; neighbouring towns never get the same kind. Right click a seat to sit; the belt holds you while a ride moves.", "funfair", () => true, {time: 0.42});
const FAIR_ROWS = [
  ["midway", "Midway funfair", "A funfair in red and white: a drop tower, a swing ship, an observation wheel, a carousel, bumper cars, flying chairs, teacups and go-karts.", 0.42],
  ["haunted", "Haunted park", "A park at dusk with a ghost train, a haunted house whose lift drops you from its tower, a graveyard maze and lamps with pumpkins.", 0.72],
  ["water", "Water park", "A water park with a wave pool, a lazy river, water slides, a log flume, a splash pad and a beach.", 0.38],
  ["medieval", "Medieval fair", "A fair round a castle drop, with jousting, a tavern, market stalls, a knights' carousel and flying chairs.", 0.46],
  ["space", "Space park", "A night park with a rocket drop, an orbit ride, a flying saucer, a star tunnel and go-karts.", 0.8],
  ["farm", "Harvest fair", "A harvest fair with a tractor train, a hay maze, a petting zoo, an observation wheel and barn swings.", 0.4],
  ["carnival", "Carnival", "A carnival round a striped big top with trapeze swings, a funhouse mirror maze, flying chairs, teacups, clown cars and go-karts.", 0.7],
];
for (const [theme, label, blurb, time] of FAIR_ROWS) planKind(`funfair:${theme}`, label, "Places to visit", blurb, "funfair", p => p.park.theme === theme, {time});
planKind("arcade:themepark", "Arcade stall", "Places to visit", "A small stall on the east side of the theme park's main walk, with three arcade cabinets against the back wall. Right click a cabinet to play one of the Penguin Suite games.", "themepark", () => true, {time: 0.42}); // arcade/
planKind("coaster:ridge", "Great coaster", "Places to visit", "A roller coaster a thousand blocks long or more: it runs through the mountains in tunnels, over the valleys on posts, up lift hills and down drops with a loop at the foot of the big ones. Right click the rails at the station to ride.", "greatcoaster", p => p.coaster.style === "ridge", {time: 0.4}); // coasters/
planKind("coaster:wild", "Sky-high coaster", "Places to visit", "A coaster with crests a hundred to three hundred blocks high and drops to match. Right click the rails at the station to ride.", "greatcoaster", p => p.coaster.style === "wild", {time: 0.4}); // coasters/
planKind("coaster:sky", "Sky island coaster", "Places to visit", "A coaster from one floating island to another, from a few hundred to over two thousand blocks long: it climbs over the valleys, runs through tunnels bored in the islands (lined with brick and lit) and loops on the way. Right click the rails at the station to ride.", "greatcoaster", p => p.coaster.style === "sky", {time: 0.4}); // coasters/
planKind("coaster:hyper", "Hypercoaster", "Places to visit", "A coaster built around one huge drop, well over a hundred blocks, from a chain lift as tall as a tower, then long low hills. Right click the rails at the station to ride.", "greatcoaster", p => p.coaster.style === "hyper", {time: 0.4}); // coasters/
planKind("coaster:extreme", "Extreme coaster", "Places to visit", "A coaster of short steep drops, with a loop and then a corkscrew at the foot of each, so you ride upside down again and again. Right click the rails at the station to ride.", "greatcoaster", p => p.coaster.style === "extreme", {time: 0.4}); // coasters/
planKind("coaster:wooden", "Wooden coaster", "Places to visit", "A classic timber coaster on a dense trestle of oak logs and planks: a chain lift up a big hill, then rolling hills that lift you out of the seat and banked turns, with no loops. Right click the rails at the station to ride.", "greatcoaster", p => p.coaster.style === "wooden", {time: 0.4}); // coasters/
planKind("coaster:inverted", "Inverted coaster", "Places to visit", "A coaster whose cart hangs under the rails, which tall gantries hold from above: loops, corkscrews and a zero-g roll over the crests. Right click the rails at the station to ride.", "greatcoaster", p => p.coaster.style === "inverted", {time: 0.4}); // coasters/
planKind("coaster:launch", "Launch coaster", "Places to visit", "A coaster with no chain lift: magnets along a straight beside the station throw the cart out to over fifty blocks a second, up a top hat and through a loop to the brake run. Right click the rails at the station to ride.", "greatcoaster", p => p.coaster.style === "launch", {time: 0.4}); // coasters/
planKind("coaster:hell", "Sky to Hell and Back", "Places to visit", "The wildest coaster there is: from a tower above the clouds down through the hillside, a Glow Grotto, loops and corkscrews, over the lava of the Underworld to the Emberdeep forge hall, with a Return Gate home and a launch shaft back up. Right click the rails at the station to ride.", ["greatcoaster", "underworld"], p => p.coaster.style === "hell" && !p.coaster.spiral, {time: 0.4}); // coasters/hell.js
planKind("coaster:spiral", "Spiral Hell Coaster", "Places to visit", "Sky to Hell and Back, wound into spirals: a sky helix with loops, a low run over the land, two helices down through the rock past the Glow Grotto, loops and a corkscrew over the lava of the Underworld to the Emberdeep forge hall, and a boosted helix back up. It passes through many more places. Right click the rails at the station to ride.", ["greatcoaster", "underworld"], p => p.coaster.spiral, {time: 0.4}); // coasters/spiral.js
planKind("rails:deepline", "Mine-cart line", "Places to visit", "A rail line that runs down a mine's decline with a switch to a side drift. Right click a rail to hop into a cart.", "deepline", () => true, {time: 0.3});
planKind("rails:railline", "Town rail line", "Places to visit", "A mine-cart line between two towns, over ravines on trestles. Right click a rail to ride.", "railline", () => true, {time: 0.3});
planKind("pier", "Fishing pier", "Places to visit", "A plank pier out over the water on log posts, with lanterns, moored rowboats you can row, and two fishers at the end. A fish market stall stands on the shore: buy fish there, or sell yours.", "pier", () => true, {time: 0.15}); // structures/pier.js
planKind("dinosaurs:valley", "Dinosaur Valley", "Places to visit", "A valley of tree ferns and cycads with a swamp lake, three tar pits and a smoking volcano. Long-necks, three-horns, plate-backs and duck-bills graze; raptors and a big biped hunt; flyers circle and a swimmer waits in the lake. Catch them in Buddyballs.", "dinoland", () => true, {time: 0.2}); // dinosaurs/site.js
for (const p of BESTIARY_PLACES) planKind(p.id, p.label, "Danger zones", p.blurb, p.kind, () => true, {time: p.time}); // bandit camps, pirate coves, dragon crags, safari lookouts (bestiary/sites.js)

// doors: the city has revolving and sliding glass doors, a town has gates and doors in its region's palette (doors/palettes.js)
planKind("doors:city", "Revolving and sliding doors", "Doors", "Glass towers with a revolving door and sliding doors, a mall with a wide automatic door. Walk up to one.", "city", () => true, {time: 0.3});
/** Command. Registers a row that arrives at a standing view the Lantern City plan carries (`plan.<field>`: arcadeView, streetView), on foot inside or beside the city. */
const cityView = (id, label, blurb, field, time) => register({id, label, group: "Places to visit", blurb, needs: "structure:city", time, locate: function* (gen, from) {
  const plan = yield* searchPlans(gen, "city", from, p => p[field]);
  return plan && {...plan[field], exact: true};
}});
cityView("arcade:city", "Mall arcade", "The Galleria mall in a city has four arcade cabinets on its first floor, along the east glass. You arrive in the walk in front of them. Right click one to play a Penguin Suite game (pinball, artillery, platformer and more).", "arcadeView", 0.3); // arcade/
cityView("aquarium:city", "City Aquarium", "A blue-tiled hall on the block south of the Great Lantern in a Big City. One tank runs round the back and both sides: sand, coral and kelp, a school of fish, jellyfish and squid. Walk in by the front door and down the aisle between the glass.", "aquariumView", 0.3); // structures/aquarium.js
cityView("city:traffic", "Street traffic", "A street of the Big City with taxis and cars on its lanes. They stop for you and for people crossing; step off the kerb and see.", "streetView", 0.3); // vehicles/traffic.js
cityView("city:citizens", "City sidewalks", "A city sidewalk in the day: people walk, wait at crossings, look in shop windows, and thin out at night and in rain.", "streetView", 0.3); // finds/people.js, citizens
planKind("market:city", "Street market", "Places to visit", "The block west of the Galleria mall in a Big City is a street market: two rows of awning stalls with an aisle, a basin and lamps between them. Every stall has a gnome shopkeeper with a different kind of shop: right click one to buy and sell.", "city", () => true, {time: 0.3});
planKind("doors:town", "Town gates and doors", "Doors", "A market town in the materials of its land: gates across the streets, doors in the palette of the region.", "town", () => true, {time: 0.3});
// signals/: signs, banners and flower pots outside the gates of every town (signals/town.js); the Signal Workshop demo shows the parts
planKind("signals:town", "Signs, banners and pots", "Places to visit", "A market town with a sign post, a banner and flower pots outside each gate. Use a sign to read or write it, a banner with dye to paint it.", "town", () => true, {time: 0.3});
planKind("sundries:nightmarket", "Night market", "Places to visit", "A market town's night market: four stalls that open at dusk and sell night wares (lights, moon herbs, curios, star charts).", "town", plan => plan.K >= 2, {time: 0.62}); // sundries/nightmarket.js
planKind("shops:district", "Shop district", "Places to visit", "A large town with a shop on every street: potions, sweets, bread, books, linking books, tools, pets, maps and more. A keeper works at each counter, and the Town ledger in the hall shows what the shelves hold.", "town", plan => plan.K >= 3, {time: 0.4}); // shops/ (a row for the district, not one per shop)

// military: camps (rare, open country), police stations (near roads), gun shops (near towns), abandoned checkpoints (on roads), in each region palette (military/plan.js)
const MILITARY_GROUP = "Military", MILITARY_TIME = 0.3;
for (const [kind, label, blurb] of [
  ["army_camp", "Army camp", "A fenced camp with watch towers, barracks, a mess, an armoury of locked crates, a hangar with a tank, a jeep and a helipad."],
  ["police_station", "Police station", "A station with a front desk, offices, cells, an evidence room with an armoury crate, and patrol cars in the lot."],
  ["gun_shop", "Gun shop", "A small shop near a town: a counter, a gunsmith who trades, gun racks and ammo crates."],
  ["checkpoint", "Checkpoint", "An abandoned road checkpoint: a stuck boom barrier, guard huts, sandbags, razor wire and a wrecked jeep."],
]) {
  planKind(`military:${kind}`, label, MILITARY_GROUP, blurb, kind, () => true, {time: MILITARY_TIME});
  for (const palette of ["desert", "snow"]) planKind(`military:${kind}_${palette}`, `${label} (${palette})`, MILITARY_GROUP, blurb, kind, p => p.palette === palette, {time: MILITARY_TIME});
}

register({id: "superstore", label: "IKEA", group: "Places to visit", blurb: "A flat-pack furniture superstore beside a city: showroom rooms, a cafe and a warehouse.", time: 0.3, locate: function* (gen, from) {
  const plan = yield* searchPlans(gen, "city", from, p => p.storeView);
  return plan && {...plan.storeView, exact: true};
}});

// The basement of the grown Nookery (era 4 worlds only: older worlds have the small store, whose plan has no such views).
for (const [id, label, blurb, pick] of [
  ["superstore_basement", "IKEA staff basement", "Below the superstore: the stock halls, boiler room, returns and canteen of the staff level.", v => v.basement],
  ["superstore_backrooms", "IKEA to Backrooms seam", "The lowest level under the superstore, where the store repeats itself and a wrong wallpaper leads into the Backrooms.", v => v.seam],
]) register({id, label, group: "Places to visit", blurb, time: 0.3, locate: function* (gen, from) {
  const plan = yield* searchPlans(gen, "city", from, p => p.storeViews);
  return plan && {...pick(plan.storeViews), exact: true};
}});

for (const [kind, info] of Object.entries(LANDMARKS)) register({id: `landmark:${kind}`, needs: `landmark:${kind}`, label: `Landmark: ${info.title}`, group: "Landmarks", blurb: "One of the great places of the world.", locate: function* (gen, from) {
  const grid = landmarkGrid(kind); // the real-size mountain has a grid of its own
  const hit = yield* nearestInGrid(grid.cell, from, (ix, iz) => { const s = grid.siteOfCell(gen.seed, ix, iz); return s && s.kind === kind ? {x: s.x, z: s.z, site: s} : null; });
  return hit && landmarkView(gen, hit.site); // a standing place that shows the landmark (landmarks/plan.js; edited by landmarks)
}});

register({id: "skyisland", label: "Floating island", group: "Landmarks", blurb: "An island in the sky, with a chain to climb.", locate: function* (gen, from) {
  const hit = yield* nearestInGrid(ISLAND_CELL, from, (ix, iz) => { const s = islandSite(gen, ix, iz); return s && {x: s.pos[0], z: s.pos[2], site: s}; });
  if (!hit) return null;
  const a = hit.site.chains[0].anchor;
  return {x: a.x + 0.5, y: gen.surfaceY(a.x, a.z) + ARRIVE_LIFT, z: a.z + 0.5, yaw: 0};
}});

register({id: "superisland", needs: "structure:superisland", label: "Super island", group: "Landmarks", blurb: "A huge floating farmland on giant chains, with a market town, windmills and an airship harbour. Rare. Worlds made before 2.3.23 have none.", locate: function* (gen, from) {
  const hit = yield* nearestInGrid(SUPER_CELL, from, (ix, iz) => { const s = superSiteOfCell(gen, ix, iz); return s && {x: s.pos[0], z: s.pos[2], site: s}; });
  if (!hit) return null;
  const a = hit.site.chains[0].anchor;
  return {x: a.x + 0.5, y: gen.surfaceY(a.x, a.z) + ARRIVE_LIFT, z: a.z + 0.5, yaw: 0};
}});

for (const p of BIOME_PLACES) register({id: `place:${p.id}`, label: p.name, group: {biome: "Biomes", cave: "Caves", structure: "Places to visit", deep: "The deep"}[p.kind] ?? "Places to visit", blurb: p.blurb, time: p.time,
  locate: (gen, from) => { const f = p.find(gen, from.x, from.z); return f && {x: f.x, y: f.y, z: f.z, yaw: f.yaw ?? 0, exact: true}; }});

// weather: a place to stand for each weather (weather/places.js); arriving turns the weather on (vignettes/runtime.js `visit`)
for (const p of WEATHER_PLACES) register({id: `weather:${p.id}`, label: p.name, group: "Weather", blurb: p.blurb, time: p.time, weather: p.weather,
  locate: (gen, from) => { const f = p.find(gen, from.x, from.z); return f && {x: f.x, y: f.y, z: f.z, yaw: 0}; }});
// the harbour in its drizzle (the harbour is a rainy place in the weather map)
register({id: "weather:harbour", label: "Harbour drizzle", group: "Weather", blurb: "The rainy hill city on its bay, in the weather it is known for.", time: 0.3, weather: "drizzle", locate: function* (gen, from) {
  const hit = yield* nearestInGrid(LM_CELL, from, (ix, iz) => { const s = landmarkSite(gen.seed, ix, iz); return s && s.kind === "harbour" ? {x: s.x, z: s.z, site: s} : null; });
  return hit && landmarkView(gen, hit.site);
}});

/* ---------------- running a search ---------------- */

/** Pure function. Whether a function is a generator function. @example isGenerator(function* () {}) // true */
export const isGenerator = fn => fn.constructor.name === "GeneratorFunction";

/**
 * Query. The nearest spot of a kind, searched to the end at once. Use `locateSlowly` in the game, so the search does not freeze a frame.
 *
 * @param {string} id @param {object} gen - terrain @param {{x: number, z: number}} from
 * @param {{clear?: boolean}} [options] - `clear: false` skips the arrival checks (arrival.js): the raw spot of the finder, which is all a guide needs (locate/)
 * @returns {{x: number, y: number, z: number, yaw: number, exact?: boolean}|null}
 * @throws {Error} for an unknown id
 */
export function locate(id, gen, from, {clear = true} = {}) {
  const kind = kinds.get(id);
  if (!kind) throw new Error(`places: no kind "${id}"`);
  const run = locateCleared(kind, gen, from, clear);
  for (let step = run.next(); ; step = run.next()) if (step.done) return step.value;
}

/**
 * Query (a generator: yields while it searches). The nearest spot of a kind with its arrival cleared (arrival.js): a view inside a trunk or facing a bank is moved to a place that shows the thing.
 * With `clear` false the finder's own spot is returned as it is (a guide points at the thing, it does not need a standing place).
 *
 * @returns {Generator<void, object|null>}
 */
export function* locateCleared(kind, gen, from, clear = true) {
  if (!placeAllowed(gen, kind)) return null; // the world's profile does not hold this kind: there is nothing to find
  const spot = isGenerator(kind.locate) ? yield* kind.locate(gen, from) : kind.locate(gen, from);
  if (spot?.travel) return spot; // a place that takes you there itself (space/places.js: another world, or a cube world whose chart the generator alone does not know)
  return spot && (clear ? yield* clearArrival(gen, spot) : spot);
}

/**
 * Command (runs a generator to its end in slices). Spreads a search over frames: runs `run` for SLICE_MS, waits for the next frame, goes on. The frame wait is `requestAnimationFrame`
 * in a browser and a timer in node (tests), so the same search runs in both.
 *
 * @template T @param {Generator<void, T>} run - a search that yields now and then (a `locate` generator)
 * @returns {Promise<T>} what the generator returns
 */
export async function runSlowly(run) {
  const nextFrame = typeof requestAnimationFrame === "function" ? () => new Promise(requestAnimationFrame) : () => new Promise(done => setTimeout(done, 0));
  for (;;) {
    const sliceEnd = performance.now() + SLICE_MS;
    for (let step = run.next(); ; step = run.next()) {
      if (step.done) return step.value;
      if (performance.now() > sliceEnd) break;
    }
    await nextFrame();
  }
}

/**
 * Query. Like `locate` but spread over frames: runs the search in slices of SLICE_MS and waits for the next frame between them.
 *
 * @returns {Promise<{x: number, y: number, z: number, yaw: number, exact?: boolean}|null>}
 */
export async function locateSlowly(id, gen, from, {clear = true} = {}) {
  const kind = kinds.get(id);
  if (!kind) throw new Error(`places: no kind "${id}"`);
  return runSlowly(locateCleared(kind, gen, from, clear));
}

/* ---------------- the /places chat command ---------------- */

/**
 * Pure function. The kinds a word names: the kind whose id is exactly the word, else every kind whose id or label holds it.
 *
 * @param {{id: string, label: string}[]} list @param {string} word
 * @returns {{id: string, label: string}[]}
 *
 * @example matchKinds([{id: "vignette:dock", label: "Dock"}, {id: "vignette:swing_cliff", label: "Swing on a cliff"}], "swing").map(k => k.id) // ["vignette:swing_cliff"]
 * @example matchKinds([{id: "wizard_ossian", label: "Ossian's tower"}], "wizard_ossian").length // 1
 */
export function matchKinds(list, word) {
  const w = word.toLowerCase(), exact = list.filter(k => k.id === w);
  return exact.length ? exact : list.filter(k => `${k.id} ${k.label}`.toLowerCase().includes(w));
}

/**
 * Command. Adds `/places` to a chat command registry: no argument lists the groups, a word goes to the nearest place it names.
 *
 * @param {import("./commands.js").CommandRegistry} registry
 */
export function registerPlacesMenuCommands(registry) {
  registry.register({name: "places", usage: "/places [name]", help: "List the places the world hides, or go to the nearest one: /places swing.",
    run: (game, args) => {
      const here = placeKindsIn(game.world.terrain);
      if (!args.length) return [...Map.groupBy(here, k => k.group)].map(([group, list]) => `${group}: ${list.map(k => k.id).join(", ")}`);
      const found = matchKinds(here, args.join(" "));
      if (!found.length) throw new Error(`No place called "${args.join(" ")}". /places lists them.`);
      if (found.length > 1) return `Which one? ${found.map(k => k.id).join(", ")}`;
      game.vignettes.visit(found[0].id, {bestTime: true}).then(text => game.say(text)).catch(e => { game.say(e.message); throw e; });
      return `Looking for ${found[0].label}...`;
    },
    complete: (game, index) => index === 0 ? placeKindsIn(game.world.terrain).map(k => k.id) : []});
}
