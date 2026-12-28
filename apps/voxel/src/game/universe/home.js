/**
 * Atlas rows of the home world's classic demo places (the atlas agent's file; universe/index.js describes a row). Coordinates are those of
 * the sample world (seed "penguin"); they were found with the demo checkers (tests/demos_node.mjs, tests/demos.cjs), so a change of the world's
 * terrain or structures can break one, and `node tests/demos_node.mjs` says which. A row whose demo starts at a VIEWS row of demoviews.js
 * reads it from there (`view`), so the numbers live in one place.
 */
import {VIEWS} from "../demoviews.js";
import {locate, terrainFor, searchPlans} from "../places.js";
import {clearArrival} from "../arrival.js";
import {skyIslandArrival, airshipSpot} from "../skyisland/arrival.js";
import {UNIVERSE_SEED} from "./seed.js";
import {VAST_DEMOS} from "../vast/demos.js";

/** The showpiece castle (structures.js forced "castle", 70 x 70) on the flattest ground near the spawn, south of it. */
const CASTLE_SITE = {kind: "castle", x: 0, z: 440, reach: 45};
/**
 * The fixed sites of the classic demos (structures.js forced requests), each on flat dry land of the sample world, none overlapping another.
 * `reach`: the most blocks the site's plan reaches from (x, z) along x or z (tests/universe.mjs checks it), so a column farther away skips it.
 */
const DOOR_HALL_SITE = {kind: "doors", x: 760, z: 1100, reach: 70}, STORE_SITE = {kind: "superstore", x: 1160, z: -480, reach: 70}, LIBRARY_SITE = {kind: "library", x: 120, z: -300, reach: 30};
const PARK_SITE = {kind: "themepark", x: 256, z: -127, reach: 80}, LAB_SITE = {kind: "testlab", x: 300, z: 200, reach: 100}, DEEP_LINE_SITE = {kind: "deepline", x: -99, z: 272, reach: 110};

/**
 * Pure function. The start and subject of a row from a demo's VIEWS row (demoviews.js).
 * @example view("cavern").start // [108.5, 26, 12.5, 0, 0.1]
 */
const view = id => ({start: VIEWS[id].start, subject: VIEWS[id].subject});

/**
 * Lantern City: the demo starts on the street that runs north to south one street line east of the Great Lantern (structures/city.js: street lines every
 * PITCH = 22 blocks, 11 off the middle), CITY_STREET_Z blocks south of the middle (mid-block, between two crossings: 44 is halfway between the lines 33 and 55),
 * looking north along it between the towers. The city is where the sample world has one (the nearest city plan), not a hard-coded spot: a changed
 * world rule would move it. CITY_PITCH is the look up, and the subject is the street air CITY_SUBJECT_AHEAD blocks ahead, CITY_SUBJECT_HEIGHT blocks above the street, with the towers on both sides.
 */
const CITY_STREET_X = 11, CITY_STREET_Z = 44, CITY_PITCH = 0.05, CITY_SUBJECT_HEIGHT = 8, CITY_SUBJECT_AHEAD = 30, CITY_SUBJECT_REACH = 80;
/** The chain of the sky island demo is the subject: this far above the ground at its foot (blocks) the focus column starts, and its size. */
const CHAIN_FOCUS_LIFT = 2, CHAIN_FOCUS_SIZE = 3;
/** An airship this close (blocks) to the airship meadow counts as the one waiting there, so a visit does not build a second ship into its cells. */
const AIRSHIP_NEAR = 64;

/**
 * Pure function. The player and subject of a demo that starts at a Places spot: `spot` is the arrival of a Places kind (places.js, arrival cleared) or a spot run through `cleared`. The subject is the spot's focus (arrival.js).
 * An arrival that is not `exact` has a rough height (the watermill's hangs 2 blocks over its ground): the player gets no height then, so the game settles it on open ground like the Places arrival does (game.js needsGround).
 * @example startFromSpot({x: 1, y: 40, z: 2, yaw: 0, exact: true}).player.y // 40
 * @example startFromSpot({x: 1, y: 40, z: 2, yaw: 0}).player.y // undefined
 * @example startFromSpot({x: 1, y: 40, z: 2, yaw: 0}).subject // {open: true} (a spot with no focus is checked for an open view)
 */
const startFromSpot = spot => ({player: {x: spot.x, y: spot.exact ? spot.y : undefined, z: spot.z, yaw: spot.yaw, pitch: spot.pitch ?? 0}, subject: spot.focus ? {focus: spot.focus} : {open: true}});
/** Query (memoized). The start of a military demo: the visiting spot of the nearest place of a kind in the sample world (see places.js). */
export const militaryStart = (() => { const memo = new Map(); return id => { if (!memo.has(id)) memo.set(id, startFromSpot(locate(id, terrainFor(UNIVERSE_SEED), {x: 0, z: 0}))); return memo.get(id); }; })();
/** Query (memoized). The start of the sky island demo: the foot of the nearest town island's chain, with the arrival cleared (no drop in the first steps), facing the chain. */
export const skyIslandStart = (() => { let memo; return () => memo ??= (() => {
  const at = skyIslandArrival(UNIVERSE_SEED, [0, 0], true), anchor = at.site.chains[0].anchor, terrain = terrainFor(UNIVERSE_SEED);
  const focus = {at: [anchor.x + 0.5, terrain.surfaceY(anchor.x, anchor.z) + CHAIN_FOCUS_LIFT, anchor.z + 0.5], size: CHAIN_FOCUS_SIZE};
  const run = clearArrival(terrain, {x: at.x, y: at.y, z: at.z, yaw: at.yaw, pitch: at.pitch, exact: true, focus});
  for (let step = run.next(); ; step = run.next()) if (step.done) return startFromSpot(step.value);
})(); })();
/** Query (memoized). The nearest Lantern City plan of the sample world, searched to the end. */
const nearestCity = (() => { let plan; return () => plan ??= (() => { const run = searchPlans(terrainFor(UNIVERSE_SEED), "city", {x: 0, z: 0}); for (let step = run.next(); ; step = run.next()) if (step.done) return step.value; })(); })();
/** Query. The start of the Lantern City demo and its subject (see CITY_STREET_X). */
export const cityStart = () => {
  const plan = nearestCity(), [cx, cz] = plan.centre, x = cx + CITY_STREET_X + 0.5, z = cz + CITY_STREET_Z + 0.5;
  return {player: {x, y: plan.level + 1, z, yaw: 0, pitch: CITY_PITCH}, subject: {at: [x, plan.level + CITY_SUBJECT_HEIGHT, z - CITY_SUBJECT_AHEAD], within: CITY_SUBJECT_REACH}};
};

/**
 * Command. A visit to the airship meadow: builds the airship over it unless one already waits nearby (a ship flown away leaves the meadow empty).
 * Adds an assembly to the game.
 */
async function airshipArrives(game) {
  const {ship} = airshipSpot(UNIVERSE_SEED);
  if (game.assemblies.list.some(a => a.kind === "airship" && Math.hypot(a.pos[0] - ship.x, a.pos[2] - ship.z) < AIRSHIP_NEAR)) return;
  const {buildAirship} = await import("../assembly/airship.js");
  const asm = buildAirship(game, ship);
  asm.netKey = "meadow-airship"; // every machine builds this one: online they are one ship (net/vehicles.js)
  game.assemblies.add(asm);
}

/** Query. The player start of a demo of the big structures (vast/), read from its own file so the numbers live there. @throws {Error} for an unknown demo */
function vastStart(id) {
  const demo = VAST_DEMOS.find(d => d.id === id);
  if (!demo) throw new Error(`universe: no demo "${id}" of the big structures`);
  return demo.spec.player;
}

/**
 * Part kinds that together tell a workshop already stands (light/workshop.js places a lantern, a splitter and a lift; signals/workshop.js a servo
 * and a stone plate), and how near the player (blocks) they must be. One kind alone is not enough: the light districts put lanterns about the land.
 */
const WORKSHOP_MARK = {beam_workshop: ["lantern", "splitter", "lift"], signal_workshop: ["servo", "plate_stone"]}, WORKSHOP_REACH = 40;
/** Milliseconds between checks while a visit's land loads. */
const LOAD_POLL_MS = 100;

/**
 * Command. A visit to a workshop site: once the land has loaded, the light engine builds the workshop round the player (`pendingBuild`,
 * light/index.js) unless one already stands there (all its marker parts within WORKSHOP_REACH of the player). Edits the world through the build.
 *
 * @param {string} build - a key of light/workshop.js BUILDS
 * @returns {(game: object) => Promise<void>}
 */
const workshopArrives = build => async game => {
  while (game.loading) await new Promise(resolve => setTimeout(resolve, LOAD_POLL_MS));
  const b = game.player.body, near = new Set();
  for (const part of game.light.net.parts.values()) if (Math.hypot(part.x - b.x, part.z - b.z) < WORKSHOP_REACH) near.add(part.kind);
  if (!WORKSHOP_MARK[build].every(kind => near.has(kind))) game.light.pendingBuild = build;
};

export const HOME_ROWS = [
  {id: "castle", name: "Castle grounds", body: "home", ring: "core", made: "site", reach: "walk", sites: [CASTLE_SITE],
    blurb: "A big stone castle on open ground south of the spawn. You start on the gravel path in front of its gate.",
    start: [0.5, 40, 478.5, 0, 0.1], subject: {at: [0.5, 44, 469], within: 40}},
  {id: "doors", name: "Door Hall", body: "home", ring: "middle", made: "site", reach: "walk", sites: [DOOR_HALL_SITE], ...view("doors"),
    blurb: "A hall with every door, gate, trapdoor and shutter of the game, south-east of the spawn."},
  {id: "superstore", name: "IKEA", body: "home", ring: "middle", made: "site", reach: "walk", sites: [STORE_SITE], ...view("superstore"),
    blurb: "The flat-pack furniture superstore beside the city east of the spawn."},
  {id: "ages", name: "Library of Ages", body: "home", ring: "core", made: "site", reach: "walk", sites: [LIBRARY_SITE], ...view("ages"),
    blurb: "The hall of linking books north of the spawn. Each book takes you to another Age."},
  {id: "coaster_park", name: "Coaster Park", body: "home", ring: "core", made: "site", reach: "walk", sites: [PARK_SITE], ...view("coaster_park"),
    blurb: "The theme park on the flats north-east of the spawn: a roller coaster, a Ferris wheel, a carousel and games."},
  {id: "deep_mine_line", name: "Deep Mine Line station", body: "home", ring: "core", made: "site", reach: "walk", sites: [DEEP_LINE_SITE], ...view("deep_mine_line"),
    blurb: "The surface station of the cart line that runs down into the Brightpick Mine."},
  {id: "test_facility", name: "Test Facility", body: "home", ring: "core", made: "site", reach: "walk", sites: [LAB_SITE], ...view("test_facility"),
    blurb: "The mossy ruin over the lift down to the test chambers, south-east of the spawn."},
  {id: "rift", name: "Castle gate court", body: "home", ring: "core", made: "site", reach: "walk", sites: [CASTLE_SITE], ...view("rift"),
    blurb: "The court inside the castle's gate, with walls to open portals on."},
  {id: "crossing", name: "Gnome Crossing", body: "home", ring: "middle", made: "terrain", reach: "walk", ...view("crossing"),
    blurb: "A gnome village beside a canyon with a rope bridge."},
  {id: "cavern", name: "Deep Cavern", body: "home", ring: "spawn", made: "terrain", reach: "dig", ...view("cavern"),
    blurb: "The floor of a huge cavern under the spawn hills."},
  {id: "tower", name: "Watchtower", body: "home", ring: "core", made: "terrain", reach: "walk", ...view("tower"),
    blurb: "A five floor stone tower in the hills north of the spawn."},
  {id: "ruin", name: "Mossy Ruin", body: "home", ring: "core", made: "terrain", reach: "walk", ...view("ruin"),
    blurb: "A crumbled hall with a hidden stairwell."},
  {id: "market", name: "Market Town", body: "home", ring: "spawn", made: "terrain", reach: "walk", ...view("market"),
    blurb: "The market town next to the spawn: streets, a plaza and shops."},
  {id: "countryside", name: "Countryside farms", body: "home", ring: "spawn", made: "terrain", reach: "walk", ...view("countryside"),
    blurb: "Farms, fields and windmills around a town near the spawn."},
  {id: "explorer", name: "Explorer's Road", body: "home", ring: "core", made: "terrain", reach: "walk", ...view("explorer"),
    blurb: "The road past the fossil giant and the windmill farm."},
  {id: "festival", name: "Festival town", body: "home", ring: "core", made: "terrain", reach: "walk", ...view("festival"),
    blurb: "The town with fairy lights, seen from outside its walls."},
  {id: "skyraft", name: "Floating Island with Waterfall", body: "home", ring: "core", made: "terrain", reach: "fly", ...view("skyraft"),
    blurb: "A floating island with a waterfall, north of the spawn."},
  {id: "ember", name: "Ember Depths", body: "home", ring: "core", made: "terrain", reach: "dig", ...view("ember"),
    blurb: "A cave of lava and slag mites."},
  {id: "hollow", name: "Mushroom Hollow", body: "home", ring: "middle", made: "terrain", reach: "walk", ...view("hollow"),
    blurb: "Moonspore Fen: blue-violet turf and giant glowing mushrooms, west of the spawn."},
  {id: "crystals", name: "Crystal Caves", body: "home", ring: "spawn", made: "terrain", reach: "dig", ...view("crystals"),
    blurb: "A cave of glowing crystal clusters under the spawn hills."},
  {id: "keep", name: "Castle", body: "home", ring: "middle", made: "terrain", reach: "walk", ...view("keep"),
    blurb: "A great walled castle with three dungeon floors, far north-east of the spawn."},
  {id: "wanderer", name: "Spawn cliff", body: "home", ring: "spawn", made: "terrain", reach: "walk", ...view("wanderer"),
    blurb: "The hilltop where a new world starts."},
  {id: "sunset", name: "Sunset swing", body: "home", ring: "core", made: "terrain", reach: "walk", ...view("sunset"),
    blurb: "A swing on a cliff over the water, south of the spawn."},
  {id: "wizards", name: "Wizard Towers", body: "home", ring: "middle", made: "terrain", reach: "walk", ...view("wizards"),
    blurb: "A crooked mossy tower and a brass observatory, west of the spawn."},
  {id: "trail", name: "Note Trail", body: "home", ring: "core", made: "terrain", reach: "walk", ...view("trail"),
    blurb: "The first note of a trail of notes across the hills."},
  {id: "mine", name: "Brightpick Mine", body: "home", ring: "core", made: "terrain", reach: "walk", ...view("mine"),
    blurb: "The headframe over the old timber mine."},
  {id: "lattice", name: "Underground Station", body: "home", ring: "deep", made: "terrain", reach: "dig", ...view("lattice"),
    blurb: "A sealed station of graphite hull deep in the rock under the spawn."},
  {id: "blizzard", name: "Frostbite Shelf", body: "home", ring: "far", made: "terrain", reach: "walk", ...view("blizzard"),
    blurb: "A snowy shelf in the winter lands, 3.5 km north of the spawn."},
  {id: "underworld", name: "Underworld shore", body: "home", ring: "deep", made: "terrain", reach: "dig", ...view("underworld"),
    blurb: "An ash shore of the lava sea a thousand blocks under the spawn."},
  {id: "mountain", name: "Great Mountain base camp", body: "home", ring: "far", made: "terrain", reach: "walk", ...view("mountain"),
    blurb: "The base camp of Pilelmuw Peak, far to the south-east."},
  {id: "summit", name: "Great Mountain summit", body: "home", ring: "far", made: "terrain", reach: "fly", flying: true, ...view("summit"),
    blurb: "In the air just over the top of Pilelmuw Peak."},
  {id: "flats", name: "Clover Flats", body: "home", ring: "core", made: "terrain", reach: "walk", ...view("fireflies"),
    blurb: "Open grassland north-east of the spawn, with room to see the sky."},
  {id: "fresh", name: "Fresh start oak", body: "home", ring: "spawn", made: "terrain", reach: "walk", ...view("fresh"),
    blurb: "Level ground beside an oak near the spawn: a place to punch your first tree."},
  {id: "city", name: "Big City", body: "home", ring: "middle", made: "terrain", reach: "walk", start: () => cityStart().player, subject: () => cityStart().subject,
    blurb: "A street between the glass towers of the nearest city, north-west of the spawn."},
  {id: "mall_arcade", name: "Mall arcade", body: "home", ring: "middle", made: "terrain", reach: "walk", start: () => militaryStart("arcade:city").player, subject: () => militaryStart("arcade:city").subject,
    blurb: "The first floor of the city mall, in the walk in front of four arcade cabinets."},
  {id: "aquarium", name: "City Aquarium", body: "home", ring: "middle", made: "terrain", reach: "walk", start: () => militaryStart("aquarium:city").player, subject: () => militaryStart("aquarium:city").subject,
    blurb: "A blue-tiled hall in the city: a tank round the back and both sides, with fish, jellyfish and squid behind glass."},
  {id: "street_traffic", name: "Street traffic", body: "home", ring: "middle", made: "terrain", reach: "walk", start: () => militaryStart("city:traffic").player, subject: () => militaryStart("city:traffic").subject,
    blurb: "A city street where taxis and cars drive the lanes and stop for you."},
  {id: "skyisland", name: "Sky Island chain", body: "home", ring: "middle", made: "terrain", reach: "walk", start: () => skyIslandStart().player, subject: () => skyIslandStart().subject,
    blurb: "The foot of a chain that holds a town island in the sky."},
  {id: "army_camp", name: "Army camp", body: "home", ring: "core", made: "terrain", reach: "walk", start: () => militaryStart("military:army_camp").player, subject: () => militaryStart("military:army_camp").subject,
    blurb: "The fenced army camp south-east of the spawn."},
  {id: "police_station", name: "Police station", body: "home", ring: "core", made: "terrain", reach: "walk", start: () => militaryStart("military:police_station").player, subject: () => militaryStart("military:police_station").subject,
    blurb: "The police station south of the spawn."},
  {id: "airship", name: "Airship meadow", body: "home", ring: "spawn", made: "build", reach: "walk", start: () => airshipSpot(UNIVERSE_SEED).player, arrive: airshipArrives,
    blurb: "A meadow near the spawn where an airship waits. A visit builds one if none is there."},
  {id: "undermere", name: "Undermere balcony", body: "home", ring: "deep", made: "vast", reach: "book", start: () => vastStart("undermere"),
    blurb: "A balcony high in the wall of the buried city's cavern, 300 blocks under the ground east of the spawn."},
  {id: "undermere_relit", name: "Undermere island", body: "home", ring: "deep", made: "vast", reach: "book", start: () => vastStart("undermere_relit"),
    blurb: "The island at the foot of the stone column in the middle of Undermere's lake."},
  {id: "downhold", name: "Downhold (underground silo city)", body: "home", ring: "deep", made: "vast", reach: "walk", start: () => vastStart("downhold"),
    blurb: "The silo city sunk into the ground far north-east of the spawn."},
  {id: "hesper", name: "Starship Hesper: bridge", body: "home", ring: "sky", made: "vast", reach: "lift", start: () => vastStart("hesper"),
    blurb: "The bridge of the survey ship Hesper, 300 blocks over the land north-west of the spawn."},
  {id: "test_descent", name: "Test Facility: The Old Annex", body: "home", ring: "deep", made: "vast", reach: "lift", start: () => vastStart("test_descent"),
    blurb: "The bottom of the test facility's Deep Lift, 200 blocks down."},
  {id: "beams", name: "Beam Workshop site", body: "home", ring: "core", made: "build", reach: "walk", ...view("beams"), arrive: workshopArrives("beam_workshop"),
    blurb: "A levelled yard south-east of the spawn with the beam and brass workshop. The first visit of a world builds it."},
  {id: "signals", name: "Signal Workshop site", body: "home", ring: "core", made: "build", reach: "walk", ...view("signals"), arrive: workshopArrives("signal_workshop"),
    blurb: "A levelled yard south of the spawn with the signal machines. The first visit of a world builds it."},
  {id: "zombies", name: "Zombie flats", body: "home", ring: "core", made: "terrain", reach: "walk", ...view("zombies"),
    blurb: "Open treeless mesa north of the spawn, with no shade: zombies come out at night and burn at sunrise."},
];
