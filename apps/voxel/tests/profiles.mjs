// World Profiles (src/game/universe/profiles.js), without a browser.
//  1. Declared: every kind a registry holds (structures, creatures, loot tables, weather states, music themes, shops, sound events, props, landmarks) is DECLARED in
//     profiles.js, so a new feature has to say which worlds it appears in. Every allowed kind is declared (no typos), every world of the catalogs has a profile.
//  2. Home: the home world allows everything, and its structure plans are exactly those of the ungated planner (a sample of cells, every kind).
//  3. Leaks: a large sample of each non-home world (every natural plan of every kind, every column's creature spawns and props, the forced fixed sites, the Places rows,
//     the sounds, the weather, the music, the shops, the loot) holds nothing its profile denies: no theme park, village, mirror or beam post, bird, wind or rain on the Moon.
// Run: node tests/profiles.mjs [--quick]     Exit code 1 when a check fails.
import * as THREE from "three";
import fs from "node:fs";
import {allows, worldIdOf, profileOf, worldIds, allowedIn, defaultMusic, DECLARED, HOME, isDeclared} from "../src/game/universe/profiles.js";
import {NATURAL} from "../src/game/structures/kinds.js";
import {planAt, cellsAround, structuresIn, keepClearOfFixedSites, yieldToClaims} from "../src/game/structures.js";
import {rectsOverlap} from "../src/game/structures/kit.js";
import {createTerrain} from "../src/game/terrain.js";
import {placeKinds, placeKindsIn} from "../src/game/places.js";
import {FIXED_SITES} from "../src/game/universe/index.js";
import {KINDS as CREATURES, Mobs} from "../src/game/mobs.js";
import {TABLES} from "../src/game/loot.js";
import {KINDS as WEATHER_KINDS} from "../src/game/weather/model.js";
import {THEMES} from "../src/game/music/themes.js";
import {SHOPS} from "../src/game/trades.js";
import {KINDS as LANDMARKS} from "../src/game/landmarks/sites.js";
import {PROP_KINDS} from "../src/game/finds/propkinds.js";
import {CUBE_WORLDS, STATION} from "../src/game/space/worlds.js";
import {AGES} from "../src/game/ages/catalog.js";
import {LEVELS} from "../src/game/liminal/levels/registry.js";
import {airless} from "../src/game/space/air.js";
import {chartToExtra, makeChart} from "../src/game/space/cube.js";
import {Soundscape} from "../src/game/sound/index.js";
import {Music} from "../src/game/music/index.js";
import {Weather} from "../src/game/weather/index.js";
import {Finds} from "../src/game/finds/index.js";
import {zoneAt} from "../src/game/bestiary/zones.js";
import {FRONT_TABLES} from "../src/game/front/loot.js";

/** The loot tables a world holds that are its own (space/moonloot.js: the Moon's sample capsules); every other table is denied outside the home world. */
/** The shops a world keeps of its own (the Armory keeper of the Front: front/armory.js). */
const OWN_SHOPS = {front: ["shop:armory"], station: ["shop:spaceoutfit"]}; // the store room of the Orbital Station has a keeper (space/orbital.js)
const OWN_LOOT = {moon: ["loot:moon_sample", "loot:lunar_cache"], cinder: ["loot:cinder_keep"], front: Object.keys(FRONT_TABLES).map(n => `loot:${n}`), ...Object.fromEntries(["yellowrooms", "chasm", "hotel", "utility", "stacks"].map(id => [id, ["loot:backrooms_reel", "loot:backrooms_outpost"]]))}; // the Backrooms levels hold the boxes of the survey (liminal/survey/loot.js)

const QUICK = process.argv.includes("--quick");
let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

/** Half width (blocks) of the plan sample of a non-home world and of the home regression sample, and the columns sampled along a side for spawns and props. */
const LEAK_HALF = QUICK ? 600 : 2400, HOME_HALF = QUICK ? 150 : 400, COLUMN_SIDE = QUICK ? 12 : 30, COLUMN_STRIDE = 7;
/** The ids of the worlds that are not the home world, and their seeds. */
/** The worlds with air that have weather of their own (weather_worlds.mjs tests what each one gets). */
const WEATHER_WORLDS = ["garden", "tide", "ember", "frost", "dust", "glow", "titan", "bough", "moor", "ropeway"];
const OTHER = worldIds().filter(id => id !== HOME), seedOf = id => `age:${id}:penguin`;

/* ---------- 1. declared ---------- */
const names = obj => Array.isArray(obj) ? obj : Object.keys(obj);
const missing = (category, registry) => registry.map(n => `${category}:${n}`).filter(k => !DECLARED[category].includes(k));
const eventsOf = fs.readFileSync(new URL("../src/game/sound/index.js", import.meta.url), "utf8").match(/^ {6}\w+: \{rate:/gm).map(m => m.trim().split(":")[0]);
const propRecords = [...fs.readdirSync(new URL("../src/game/", import.meta.url), {recursive: true, withFileTypes: true})].filter(e => e.isFile() && e.name.endsWith(".js"))
  .flatMap(e => [...fs.readFileSync(`${e.parentPath}/${e.name}`, "utf8").matchAll(/(?:\bprop\(|\bprop: )"([a-z_]+)"/g)].map(m => m[1]));
const REGISTRIES = {
  structure: names(NATURAL.map(k => k.name)),
  creature: names(CREATURES), loot: names(TABLES), weather: ["system", ...names(WEATHER_KINDS)], music: names(THEMES), shop: names(SHOPS), landmark: names(LANDMARKS),
  sound: [...eventsOf, ...["wind", "water", "lava", "cave", "night", "rain"].map(b => `bed_${b}`)], prop: [...names(PROP_KINDS), ...new Set(propRecords)],
};
for (const [category, registry] of Object.entries(REGISTRIES)) {
  const lost = missing(category, registry);
  check(`declared: every ${category} kind of its registry is in DECLARED`, !lost.length, lost.length ? `NOT DECLARED (add to universe/profiles.js DECLARED, then allow it in the worlds it belongs in): ${lost.join(" ")}` : `(${registry.length} kinds)`);
}
check("declared: every Places row names what it needs", placeKinds().every(k => typeof k.needs === "string" && isDeclared(k.needs)), `(${placeKinds().length} rows)`);
check("declared: every allowed kind of every profile is declared (no typos)", OTHER.every(id => [...profileOf(id).allow].every(isDeclared)),
  OTHER.flatMap(id => [...profileOf(id).allow].filter(k => !isDeclared(k)).map(k => `${id}: ${k}`)).join(" "));
check("declared: no kind is declared twice", Object.values(DECLARED).every(list => new Set(list).size === list.length));
const WORLDS = ["home", ...CUBE_WORLDS.map(w => w.id), STATION.id, ...AGES.filter(a => !a.cube).map(a => a.id), "lowtide", "yellowrooms", ...LEVELS.map(l => l.id)];
check("profiles: every world of the catalogs has a profile", WORLDS.every(id => { try { return profileOf(id).id === id; } catch { return false; } }), WORLDS.filter(id => !worldIds().includes(id)).join(" "));
check("profiles: an unknown world is an error, not a default", (() => { try { allows("sky_planet_x", "creature:dog"); return false; } catch (e) { return /no World Profile/.test(e.message); } })());
check("flags: atmosphere of every cube world and the station agrees with space/air.js", CUBE_WORLDS.every(w => profileOf(w.id).flags.atmosphere === !airless({cube: w})) && profileOf("station").flags.atmosphere === false);
check("flags: gravity and day length come from the world's row", CUBE_WORLDS.every(w => profileOf(w.id).flags.gravity === w.gravity && profileOf(w.id).flags.dayLength === 720 / w.look.rate));
check("worldIdOf: the terrain of each world names it", ["moon", "garden", "kettle", "lowtide", "yellowrooms", "station"].every(id => worldIdOf(createTerrain(seedOf(id))) === id) && worldIdOf(createTerrain("penguin")) === HOME);

/* ---------- 2. home keeps everything ---------- */
check("home: allows every declared kind and any kind not declared yet", Object.values(DECLARED).flat().every(k => allows(HOME, k)) && allows(HOME, "structure:invented_in_2027"));
check("non-home: a kind nobody listed is denied", OTHER.every(id => !allows(id, "structure:invented_in_2027") && !allows(id, "creature:invented_in_2027")));
const homeGen = createTerrain("penguin"), rawPlans = new Map();
/** The planner as it was before profiles: no world check (the keep-out of the fixed sites and the placement claims are not profile rules, so they stay). */
function rawAt(gen, name, ix, iz) {
  const key = `${name}:${ix},${iz}`;
  if (!rawPlans.has(key)) rawPlans.set(key, yieldToClaims(gen, name, keepClearOfFixedSites(gen.seed, name, NATURAL.find(k => k.name === name).plan(gen, ix, iz, (n, rect) => rawIn(gen, n, rect), (n, jx, jz) => rawAt(gen, n, jx, jz)))));
  return rawPlans.get(key);
}
const rawIn = (gen, name, rect) => cellsAround(NATURAL.find(k => k.name === name), rect).map(([ix, iz]) => rawAt(gen, name, ix, iz)).filter(p => p && rectsOverlap(p.rect, rect));
const summary = p => p && JSON.stringify({rect: p.rect, type: p.type, parts: p.parts?.map(q => q.rect)});
const rawGen = createTerrain("penguin");
let homePlans = 0, homeSame = true;
for (const kind of NATURAL) for (const [ix, iz] of cellsAround(kind, [-HOME_HALF, -HOME_HALF, HOME_HALF, HOME_HALF])) {
  const a = summary(planAt(homeGen, kind.name, ix, iz)), b = summary(rawAt(rawGen, kind.name, ix, iz));
  if (a) homePlans++;
  if (a !== b) { homeSame = false; console.log("  home plan differs:", kind.name, ix, iz); }
}
check("home: the plan lists are identical to the ungated planner", homeSame && homePlans > 0, `(${homePlans} plans over ${2 * HOME_HALF} x ${2 * HOME_HALF} blocks)`);

/* ---------- 3. leaks ---------- */
const mobsOf = gen => Object.create(Mobs.prototype, {world: {value: {terrain: gen}}});
for (const id of OTHER) {
  const seed = seedOf(id), gen = createTerrain(seed), counts = {};
  // every natural plan of every kind over a large area
  for (const kind of NATURAL) for (const [ix, iz] of cellsAround(kind, [-LEAK_HALF, -LEAK_HALF, LEAK_HALF, LEAK_HALF])) if (planAt(gen, kind.name, ix, iz)) counts[kind.name] = (counts[kind.name] ?? 0) + 1;
  check(`leak ${id}: no natural structure plan of any kind over ${2 * LEAK_HALF} x ${2 * LEAK_HALF} blocks`, !Object.keys(counts).length, JSON.stringify(counts));
  // the universe's fixed sites (the theme park, the test facility, the villages...) and a chart record, asked as forced requests
  const rect = [-LEAK_HALF, -LEAK_HALF, LEAK_HALF, LEAK_HALF], extras = [...FIXED_SITES, chartToExtra(makeChart(2048))];
  const forced = structuresIn(gen, rect, extras);
  check(`leak ${id}: no fixed site or forced request stands`, !forced.length, forced.map(f => f.kind).join(" "));
  // the creatures and props the world's own generator reports
  const spawned = {};
  for (let j = 0; j < COLUMN_SIDE; j++) for (let i = 0; i < COLUMN_SIDE; i++) for (const s of gen.generateColumn((i - COLUMN_SIDE / 2) * COLUMN_STRIDE, (j - COLUMN_SIDE / 2) * COLUMN_STRIDE, []).spawns ?? []) {
    const kind = s.kind === "@prop" ? `prop:${s.prop}` : `creature:${s.kind}`;
    if (!allows(id, kind)) spawned[kind] = (spawned[kind] ?? 0) + 1;
  }
  check(`leak ${id}: the generator reports no creature spawn or prop the profile denies (${COLUMN_SIDE * COLUMN_SIDE} columns)`, !Object.keys(spawned).length, JSON.stringify(spawned));
  // Places rows
  const rows = placeKindsIn(gen), bad = rows.filter(k => /themepark|village|town|city|vignette|secret|story|wizard|wonder|vault|works|military|bandit|pirate|dragon|safari|portal_shrine|gate_ruin|landmark|farm|camp|dungeon|weather:/i.test(k.id));
  check(`leak ${id}: the Places menu lists no home structure (${rows.length} of ${placeKinds().length} rows)`, !bad.length && rows.every(k => allows(id, k.needs)), bad.map(k => k.id).join(" "));
  // creatures that may live by themselves
  const mobs = mobsOf(gen), living = Object.keys(CREATURES).filter(k => mobs.mayLive(k));
  check(`leak ${id}: only the profile's creatures may live here`, living.length === allowedIn(id, "creature").length && living.every(k => allows(id, `creature:${k}`)), living.join(" "));
  // the rest of the categories: whatever is allowed is only what the profile lists, and weather is off
  check(`leak ${id}: weather only where the profile gives a world weather, and never without air`, allows(id, "weather:system") === WEATHER_WORLDS.includes(id)
    && (allows(id, "weather:system") ? profileOf(id).flags.atmosphere : !allowedIn(id, "weather").length));
  check(`leak ${id}: no danger zone banner, no loot table but the world's own, no shop`, !allows(id, "banner:danger_zone") && allowedIn(id, "loot").every(k => OWN_LOOT[id]?.includes(k)) && allowedIn(id, "shop").every(k => OWN_SHOPS[id]?.includes(k)));
  check(`leak ${id}: no home theme replaces the world's music`, defaultMusic(id) === (id === "yellowrooms" || LEVELS.some(l => l.id === id) ? null : "age") && !allows(id, "music:meadow") && !allows(id, "music:town"));
}
/* ---------- 4. the entry points of the systems ask the profile (each method run on a stand-in with the world's terrain) ---------- */
const worldOf = id => ({terrain: createTerrain(id === HOME ? "penguin" : seedOf(id))}), BEDS = {wind: 1, water: 1, lava: 1, cave: 1, night: 1, rain: 0};
const beds = id => Soundscape.prototype.profiled.call({g: {world: worldOf(id)}}, BEDS);
check("sound: the ambience beds follow the profile (home all, moon none, ember lava and wind and cave, tide water and wind)",
  JSON.stringify(beds(HOME)) === JSON.stringify(BEDS) && Object.values(beds("moon")).every(v => v === 0) && beds("ember").lava === 1 && beds("ember").night === 0 && beds("ember").water === 0
  && beds("tide").water === 1 && beds("tide").lava === 0);
const decide = (id, rule, theme) => Music.prototype.profiled.call({g: {world: worldOf(id)}}, {rule, theme, variant: "day", explicit: false});
check("music: home keeps every theme; a home theme on a cube world becomes the Age theme; a recorded music box always plays",
  decide(HOME, "town", "town").theme === "town" && decide("moon", "town", "town").theme === "age" && decide("frost", "fireworks", "fireworks").theme === "age" && decide("moon", "music-box", "town").theme === "town"
  && decide("yellowrooms", "region", "meadow").theme === null);
const weatherOn = id => Object.getOwnPropertyDescriptor(Weather.prototype, "active").get.call({running: true, g: {settings: {}, world: worldOf(id), backdrop: false, deepShare: 0}});
check("weather: runs at home and in the worlds with weather of their own, nowhere else", weatherOn(HOME) === true && OTHER.every(id => weatherOn(id) === WEATHER_WORLDS.includes(id)));
check("banner: no danger zone outside the home world", zoneAt(createTerrain(seedOf("moon")), [], 5, 5) === null && zoneAt(createTerrain(seedOf("garden")), [], 5, 5) === null);
{
  const taken = id => { const log = []; Finds.prototype.takeProps.call({world: worldOf(id), people: {addWorshipper: s => log.push(s.prop)}, props: {add: p => log.push(...p.map(s => s.prop))}, addPoi() {}},
    [{kind: "@prop", prop: "worshipper", x: 0, y: 0, z: 0}, {kind: "@prop", prop: "sails", x: 0, y: 0, z: 0}, {kind: "gnome", x: 0, y: 0, z: 0}], {cx: 0, cz: 0}); return log.join(); };
  check("props: a worshipper kneels in the Garden, not on the Moon; a windmill's sails turn at home only", taken(HOME) === "worshipper,sails" && taken("garden") === "worshipper" && taken("moon") === "");
}
check("creatures: Mobs.mayLive (random spawns, spawn points and the bestiary's herds ask it) follows the profile", (() => {
  const mobs = mobsOf(createTerrain(seedOf("moon")));
  return mobs.mayLive("wolf") === false && mobs.mayLive("dustleaper") === true && mobsOf(createTerrain("penguin")).mayLive("wolf") === true;
})());

const AIRLESS = ["moon", "station"];
for (const id of AIRLESS) {
  const air = allowedIn(id, "sound");
  check(`airless ${id}: no birds, wind, rain, surf, frogs or crickets`, !air.length, air.join(" "));
  check(`airless ${id}: no gnomes (but the keeper of the station's store room), villages, theme park, mirror or beam posts`, [...(id === "station" ? [] : ["creature:gnome"]), "structure:village", "structure:town", "structure:themepark", "structure:vignette", "prop:worshipper", "prop:farmer"].every(k => !allows(id, k))
    && Object.values(DECLARED).flat().filter(k => /mirror|beam/.test(k)).every(k => !allows(id, k)));
}
check("moon: only the Moon's own creatures and the aliens", allowedIn("moon", "creature").join() === "creature:dustleaper,creature:dustwisp,creature:gritback,creature:cheesebot,creature:glimmerling,creature:plasmaspitter,creature:voidjelly"); // the aliens (space/aliens.js) are on the Moon too
check("moon: craters, the great crater, Shackleton, the pillars, the landing pad", ["structure:great_crater", "structure:shackleton", "structure:pillar", "structure:landing_pad"].every(k => allows("moon", k)));
check("tide has surf and sea birds, ember has lava, frost has wind, garden has bees", allows("tide", "sound:waves") && allows("tide", "sound:gulls") && allows("ember", "sound:bed_lava") && allows("frost", "sound:bed_wind") && allows("garden", "creature:bee"));
check("ember has no birds, tide has no bees", !allows("ember", "sound:birds") && !allows("ember", "creature:finch") && !allows("tide", "creature:bee"));

console.log(failed ? `${failed} check(s) FAILED` : "all World Profile checks passed");
process.exit(failed ? 1 : 0);
