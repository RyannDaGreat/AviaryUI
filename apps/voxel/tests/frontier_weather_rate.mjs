// How often the Frontier's weather is wet, by season, from the game's own weather model with the Frontier's climate (universe/profiles.js). Prints a table; fails when a season is never or always wet.
// Usage: node tests/frontier_weather_rate.mjs
import {createModel, kindOf, DAY_SECONDS} from "../src/game/weather/model.js";
import {siteForWorld} from "../src/game/weather/world.js";
import {weatherKindsIn} from "../src/game/universe/profiles.js";
import {seedToInt} from "../src/game/noise.js";
import {RAIN_SEEK, SNOW_SEEK} from "../src/game/frontier/world/shelter.js";

const SEASONS = [["spring", 0.125], ["summer", 0.375], ["autumn", 0.625], ["winter", 0.875]], SEEDS = ["v3", "v7", "frontier-6", "x", "y"], PLACES = [[550, 470], [300, 900], [900, 300]];
const DAYS = 12, PER_DAY = 48, kinds = weatherKindsIn("frontier");
if (!kinds.includes("rain")) throw new Error("the Frontier has no weather kinds: " + JSON.stringify(kinds));
const rows = [];
for (const [name, phase] of SEASONS) {
  let n = 0, wet = 0, snow = 0, cloudy = 0; const byKind = {};
  for (const seed of SEEDS) { const model = createModel(seedToInt(seed), [], kinds);
    for (const [x, z] of PLACES) { const site = siteForWorld("frontier", {biome: 1, humid: 0}, 42, phase);
      for (let i = 0; i < DAYS * PER_DAY; i++) { const t = i / PER_DAY * DAY_SECONDS, tod = (i / PER_DAY) % 1, f = model.sample(x, z, {t, tod}, site), k = kindOf(f, site.harbour); n++; byKind[k] = (byKind[k] ?? 0) + 1; if (f.rain >= RAIN_SEEK) wet++; if (f.snow >= SNOW_SEEK) snow++; if (f.cover > 0.5) cloudy++; } } }
  rows.push({season: name, "share of time sending people in (rain)": +(wet / n).toFixed(3), "hard snow": +(snow / n).toFixed(3), cloudy: +(cloudy / n).toFixed(3), kinds: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, +(v / n).toFixed(3)]))});
}
for (const r of rows) console.log(JSON.stringify(r));
const wets = rows.map(r => r["share of time sending people in (rain)"] + r["hard snow"]);
if (!wets.every(w => w > 0 && w < 0.6)) throw new Error("a season is never or mostly wet: " + wets.join());
console.log("ok   every season has some wet weather and none is mostly wet");
