// Every world has its own weather (owner msg 289, idea 9): the kinds, the climate, the map and the clock of each world, from its World Profile.
// Usage: node apps/voxel/tests/weather_worlds.mjs   (exit code 1 when a check fails)
import {createModel, restrictFields, KIND_WORDS} from "../src/game/weather/model.js";
import {siteForWorld, coldAtPlace, underWorld} from "../src/game/weather/world.js";
import {Weather} from "../src/game/weather/index.js";
import {weatherKindsIn, climateOf, allows} from "../src/game/universe/profiles.js";
import {CUBE_WORLDS, faceBiome} from "../src/game/space/worlds.js";
import {AGES} from "../src/game/ages/catalog.js";
import {seedToInt} from "../src/game/noise.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** The kinds seen over a grid of places and times in a world: shares by kind. The site is `siteAt(i, j)`; the seed is the world's own. */
function shares(worldId, siteAt, n = 20, times = 8) {
  const kinds = weatherKindsIn(worldId), m = createModel(seedToInt(`age:${worldId}:penguin`), [], kinds), count = {};
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < times; k++) {
    const kind = m.at(i * 97 - 1000, j * 89 - 1000, {t: k * 1900 + 300, tod: (k * 0.137) % 1}, siteAt(i, j)).kind;
    count[kind] = (count[kind] ?? 0) + 1;
  }
  return count;
}
const faceSite = (worldId, worldIndex, face, y = 40) => siteForWorld(worldId, {biome: faceBiome(worldIndex, face)}, y);
const indexOf = id => CUBE_WORLDS.findIndex(w => w.id === id);
const seen = count => Object.keys(count).sort().join(" ");

// 1. which worlds have weather, which kinds
check("kinds: the Moon has none, home all, the four air cubes and three Ages their own",
  weatherKindsIn("moon").length === 0 && weatherKindsIn("home").length === KIND_WORDS.length && weatherKindsIn("station").length === 0
  && seen(Object.fromEntries(weatherKindsIn("frost").map(k => [k, 1]))) === "blizzard clear cloudy fog snow" && !weatherKindsIn("tide").includes("snow") && !weatherKindsIn("ember").includes("rain")
  && !weatherKindsIn("bough").includes("storm"));
check("kinds: every kind a world lists is a kind of the model", ["garden", "tide", "ember", "frost", "bough", "moor", "ropeway"].every(id => weatherKindsIn(id).every(k => KIND_WORDS.includes(k))));
check("kinds: no Age with a frozen hour or a roof (Kettle, Noonwatch, Gloam...) and no airless world has weather", AGES.filter(a => !["bough", "moor", "ropeway"].includes(a.id)).every(a => !allows(a.id, "weather:system")) && !allows("moon", "weather:system"));

// 2. the climate of a place, per world
{
  const garden = indexOf("garden"), frost = indexOf("frost"), ember = indexOf("ember"), tide = indexOf("tide");
  check("climate: every home biome a face or a world is like exists (no throw over every face)", CUBE_WORLDS.every((w, wi) => w.faces.every((_, f) => !!siteForWorld(w.id, {biome: faceBiome(wi, f)}, 40))));
  check("climate: the Frost Cube is cold on every face, the Ember Cube dry", CUBE_WORLDS[frost].faces.every((_, f) => faceSite("frost", frost, f).cold === 1) && CUBE_WORLDS[ember].faces.every((_, f) => faceSite("ember", ember, f).arid === 1));
  check("climate: the Garden Cube's pine face is cold, its desert face dry, its meadow neither", faceSite("garden", garden, 4).cold > 0.5 && faceSite("garden", garden, 5).arid === 1 && faceSite("garden", garden, 0).cold === 0 && faceSite("garden", garden, 0).arid === 0);
  check("climate: the Tide Cube is a harbour", faceSite("tide", tide, 0).harbour === 0.4 && faceSite("tide", tide, 0).humid > 0.15);
  check("climate: an Age has its own (Greatbough is damp)", siteForWorld("bough", {biome: 200}, 40).humid === climateOf("bough").humid);
  check("cold: snow builds where the climate is cold, in the world's own terms", coldAtPlace("frost", {biome: faceBiome(frost, 0)}, 40) === 1 && coldAtPlace("tide", {biome: faceBiome(tide, 0)}, 40) === 0
    && coldAtPlace("home", {biome: 4, season: "winter"}, 40, 0) === 1);
}

// 3. what falls in each world: statistics over a grid (the model, the climate and the kinds together)
{
  const frost = indexOf("frost"), tide = indexOf("tide"), ember = indexOf("ember"), garden = indexOf("garden");
  const f = shares("frost", () => faceSite("frost", frost, 0)), t = shares("tide", () => faceSite("tide", tide, 0)), e = shares("ember", () => faceSite("ember", ember, 3));
  const b = shares("bough", () => siteForWorld("bough", {biome: 200}, 40));
  const gPine = shares("garden", () => faceSite("garden", garden, 4)), gDesert = shares("garden", () => faceSite("garden", garden, 5)), gMeadow = shares("garden", () => faceSite("garden", garden, 0));
  const allowed = id => weatherKindsIn(id);
  check("frost: only its own kinds, snow and a blizzard in them, no rain", Object.keys(f).every(k => allowed("frost").includes(k)) && (f.snow ?? 0) + (f.blizzard ?? 0) > 20 && !f.rain && !f.drizzle && !f.heavy && !f.storm, JSON.stringify(f));
  check("tide: rain, drizzle and storms, no snow, no dust", Object.keys(t).every(k => allowed("tide").includes(k)) && (t.drizzle ?? 0) + (t.rain ?? 0) > 20 && !t.snow && !t.blizzard && !t.sand, JSON.stringify(t));
  check("ember: dust storms and clear sky, no rain, no snow, no fog", Object.keys(e).every(k => allowed("ember").includes(k)) && (e.sand ?? 0) > 20 && !e.rain && !e.drizzle && !e.snow && !e.fog, JSON.stringify(e));
  check("Greatbough: rain but no heavy rain and no thunderstorm", Object.keys(b).every(k => allowed("bough").includes(k)) && (b.rain ?? 0) + (b.drizzle ?? 0) > 20 && !b.heavy && !b.storm, JSON.stringify(b));
  check("garden: the pine face snows, the desert face has dust storms, the meadow rains", (gPine.snow ?? 0) + (gPine.blizzard ?? 0) > 20 && (gDesert.sand ?? 0) > 20 && (gMeadow.rain ?? 0) + (gMeadow.drizzle ?? 0) > 20 && !gMeadow.snow, `${seen(gPine)} | ${seen(gDesert)} | ${seen(gMeadow)}`);
}

// 4. a limited world's fields
{
  const rainy = {cover: 1, rain: 0.8, snow: 0, sand: 0.4, fog: 0.5, charge: 1, wind: 0.7};
  const snow = restrictFields(rainy, ["clear", "snow", "blizzard"]);
  check("restrict: rain falls as snow where only snow falls; dust, fog and lightning are gone", snow.snow === 0.8 && snow.rain === 0 && snow.sand === 0 && snow.fog === 0 && snow.charge === 0);
  check("restrict: a world with every kind is unchanged", JSON.stringify(restrictFields(rainy, KIND_WORDS)) === JSON.stringify(rainy));
  check("restrict: no heavy rain keeps rain under the heavy level", restrictFields(rainy, ["rain", "drizzle"]).rain < 0.58 && restrictFields(rainy, ["drizzle"]).rain < 0.3);
  check("restrict: snow becomes rain where only rain falls", restrictFields({...rainy, rain: 0, snow: 0.5}, ["rain", "heavy"]).rain === 0.5);
  check("restrict: the input is not changed", rainy.rain === 0.8 && rainy.charge === 1);
}

// 5. per world state: separate seeds give separate maps, a forced kind the world does not have is refused, a forced kind is limited too
{
  const seeds = ["garden", "tide", "ember", "frost", "bough", "moor", "ropeway", "home"].map(id => seedToInt(`age:${id}:penguin`)), clock = {t: 5000, tod: 0.3}, site = {humid: 0, cold: 0, arid: 0, harbour: 0, biome: 1};
  const covers = seeds.map(s => createModel(s).sample(0, 0, clock, site).wind);
  check("state: each world has its own weather map (eight worlds, eight different winds at the same place and time)", new Set(covers.map(c => c.toFixed(4))).size === covers.length, covers.map(c => c.toFixed(2)).join(" "));
  const frostLike = {kinds: weatherKindsIn("frost"), worldId: "frost", worldName: "Frost Cube", forced: null, g: {}};
  let said = "";
  try { Weather.prototype.set.call(frostLike, "rain"); } catch (e) { said = e.message; }
  check("state: a kind the world does not have is refused, with the list", /Frost Cube has no "rain"/.test(said) && /snow/.test(said), said);
  const forced = Weather.prototype.fieldsAt.call({forced: "storm", kinds: weatherKindsIn("frost"), seed: 1, t: 0, model: null}, 0, 0, {cold: 0});
  check("state: a forced storm in a world with no rain is limited to what it has", forced.charge === 0 && forced.rain === 0 && forced.snow > 0.5, JSON.stringify(forced));
  const homeForced = Weather.prototype.fieldsAt.call({forced: "storm", kinds: null, seed: 1, t: 0, model: null}, 0, 0, {cold: 0});
  check("state: at home a forced storm is a storm", homeForced.charge === 1 && homeForced.rain > 0.9);
}

// 6. the sky: the weather joins an Age's own fog and mist
{
  const a = underWorld({fogScale: 0.5, mist: 0.5, sky: 1}, {fogScale: 0.8, mist: 0.4, sky: 2});
  check("sky: the weather's fog scales the world's own; its extra mist adds to the world's", Math.abs(a.fogScale - 0.4) < 1e-9 && a.mist > 0.4, JSON.stringify(a));
  check("sky: at home the weather's arguments stand", underWorld({fogScale: 0.5, mist: 0.5}, {}).fogScale === 0.5);
}

console.log(failed ? `${failed} check(s) FAILED` : "all per-world weather checks passed");
process.exit(failed ? 1 : 0);
