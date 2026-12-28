// storm295: severe storms (supercell, tornado) are pure, deterministic and stay in storm country (Clover Flats, Tawny Plains), on a fake biome map and on the real terrain.
// Run: node tests/storm295.mjs [--json out.json]     Exit code 1 on a failed check.
import {writeFileSync} from "node:fs";
import {stormsNear, cellPick, cellStorm, trackEnds, evaluate, stageStorm, tornadoWind, tornadoWindIn, tornadoGale, tornadoReach, holds, fitsStorm, STORM_COUNTRY} from "../src/game/weather/storms.js";
import {tubeData, hang} from "../src/game/weather/funnel.js";
import {facingOf} from "../src/game/weather/stormrun.js";
import {BIOME} from "../src/game/biomes.js";
import {terrainFor} from "../src/game/places.js";
import {WEATHER_PLACES} from "../src/game/weather/places.js";

let failed = 0;
const out = {};
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const ALL_FLATS = () => BIOME.FLATS, NO_STORM_COUNTRY = () => BIOME.DUNES;
const HALF = x => x < 500 ? BIOME.FLATS : BIOME.DUNES; // (a fresh function each time would lose the memo; this one is made once) // the east is dunes beyond x = 500
const SLOTS = 40, STEP = 20, SLOT_SECONDS = 1200;

// ---- pure basics
check(STORM_COUNTRY.length === 2 && fitsStorm(BIOME.FLATS) && fitsStorm(BIOME.SAVANNA) && !fitsStorm(BIOME.DUNES) && !fitsStorm(BIOME.FROST) && !fitsStorm(BIOME.BAY), "storm country is Clover Flats and Tawny Plains only");
check(JSON.stringify(stormsNear(7, 5000, 0, 0, 1500, ALL_FLATS)) === JSON.stringify(stormsNear(7, 5000, 0, 0, 1500, ALL_FLATS)), "the same seed and time give the same storms");
check(JSON.stringify(stormsNear(7, 5000, 0, 0, 1500, ALL_FLATS)) !== JSON.stringify(stormsNear(8, 5000, 0, 0, 1500, ALL_FLATS)) || stormsNear(7, 5000, 0, 0, 1500, ALL_FLATS).length === 0, "another seed gives other storms");

// ---- the rule: no storm country, no storms, at any time, in any slot
let seen = 0;
for (let seed = 1; seed <= 6; seed++) for (let t = 0; t < SLOTS * SLOT_SECONDS; t += 150) seen += stormsNear(seed, t, 100, -200, 1500, NO_STORM_COUNTRY).length;
check(seen === 0, `no storm in a world with no storm country (6 seeds x ${SLOTS} slots)`);
// every biome that is not storm country
for (const [name, id] of Object.entries(BIOME)) {
  if (fitsStorm(id)) continue;
  let n = 0;
  for (let seed = 1; seed <= 2; seed++) for (let t = 0; t < 10 * SLOT_SECONDS; t += 150) n += stormsNear(seed, t, 0, 0, 1500, () => id).length;
  if (n) check(false, `biome ${name} has storms`);
}
check(true, "no other biome has a storm");

// ---- the rule at an edge: east of x = 500 is dunes; every storm and tornado is inside the flats, whole
let storms = 0, tornadoes = 0, worst = -Infinity, worstSuper = -Infinity, worstTouch = -Infinity;
for (let seed = 1; seed <= 12; seed++) for (let t = 0; t < 12 * SLOT_SECONDS; t += STEP) for (const s of stormsNear(seed, t, 300, 0, 1500, HALF)) {
  if (s.strength > 0) { storms++; worstSuper = Math.max(worstSuper, s.x + 40); }
  if (s.tornado) { tornadoes++; worst = Math.max(worst, s.tornado.x + s.tornado.reach); worstTouch = Math.max(worstTouch, s.tornado.x + s.tornado.reach - 500); }
}
check(storms > 0 && tornadoes > 0, `the edge test saw storms and tornadoes (${storms} storm samples, ${tornadoes} tornado samples)`);
check(worst < 500, `no tornado reaches past the edge (the farthest reach is ${worst.toFixed(0)} against the edge at 500)`);
check(worstSuper < 500, `no supercell core crosses the edge (${worstSuper.toFixed(0)})`);
out.edge = {storms, tornadoes, farthestReach: worst, farthestCore: worstSuper};

// ---- a storm dies at the edge: one made to run east ends before it
const east = {id: "east", x0: 100, z0: 0, vx: 1.5, vz: 0, t0: 0, life: 700, tornado: {born: 100, life: 300, intensity: 1}};
const ends = trackEnds(east, HALF);
check(ends.end < 700 && ends.end > 0, `a storm running east dies before its life ends (${ends.end} s of 700)`);
check(evaluate(east, ends.end + 1, ends) === null, "after it dies nothing of it exists");
check(ends.tornadoEnd === null || ends.tornadoEnd <= ends.end, "the tornado never outlives its storm");
check(evaluate(east, 10, ends).strength < 1 && evaluate(east, 80, ends).strength === 1, "a storm builds up (not full at 10 s, full at 80 s)");
const flat = evaluate({id: "f", x0: 0, z0: 0, vx: 0, vz: 0, t0: 0, life: 600, tornado: {born: 200, life: 200, intensity: 0.5}}, 210, {end: 600, tornadoEnd: 400});
check(flat.tornado && flat.tornado.phase === "forming" && flat.tornado.strength < 1, "a new tornado is forming and not yet at full strength");
const rope = evaluate({id: "f", x0: 0, z0: 0, vx: 0, vz: 0, t0: 0, life: 600, tornado: {born: 200, life: 200, intensity: 0.5}}, 395, {end: 600, tornadoEnd: 400});
check(rope.tornado.phase === "roping out" && rope.tornado.strength < 0.1, "a tornado thins out at its end");

// ---- most days are sunny: the share of time a storm is alive within 1500 blocks of a point in storm country
let alive = 0, withTornado = 0, samples = 0;
for (let seed = 1; seed <= 12; seed++) for (let t = 0; t < 30 * SLOT_SECONDS; t += 60) { const list = stormsNear(seed, t, 0, 0, 1500, ALL_FLATS); samples++; if (list.length) alive++; if (list.some(s => s.tornado)) withTornado++; }
out.share = {samples, storm: alive / samples, tornado: withTornado / samples};
console.log(`     in all-flats country: a storm within 1500 blocks ${(100 * alive / samples).toFixed(1)}% of the time, a tornado ${(100 * withTornado / samples).toFixed(1)}%`);
check(alive / samples < 0.6 && withTornado / samples < alive / samples, "storms are the exception, tornadoes rarer still");

// ---- the wind of a tornado
const tor = {x: 0, z: 0, radius: 20, reach: 60, strength: 1, intensity: 1}, weak = {...tor, intensity: 0};
const speed = ([a, , c]) => Math.hypot(a, c);
check(speed(tornadoWind(tor, 20, 0, 0)) > speed(tornadoWind(tor, 5, 0, 0)) && speed(tornadoWind(tor, 20, 0, 0)) > speed(tornadoWind(tor, 50, 0, 0)), "the swirl is fastest at the core edge, weaker inside and outside");
check(tornadoWind(tor, 80, 0, 0).every(v => v === 0), "no wind beyond the reach");
check(tornadoWind(tor, 10, 0, 0)[1] > 20 && tornadoWind(tor, 10, 200, 0)[1] === 0, "lift in the core, none far above the ground");
check(speed(tornadoWind(weak, 8, 0, 0)) < speed(tornadoWind(tor, 20, 0, 0)) / 2, "a weak tornado blows much less than a strong one");
const [a, , c] = tornadoWind(tor, 20, 0, 0);
check(c > 0 && a < 0, "the swirl runs counterclockwise (east of the axis it goes +z) and pulls in (-x)");
check(tornadoWind({...tor, strength: 0}, 10, 0, 0).every(v => v === 0), "a tornado of strength 0 does not blow");
check(tornadoGale({strength: 1, reach: 60}, 0) === 1 && tornadoGale({strength: 1, reach: 60}, 1000) === 0, "the weather wind rises near a tornado and is untouched far away");
check(tornadoReach(1) > tornadoReach(0), "a stronger tornado reaches farther");
check(tubeData().index.length === 28 * 20 * 6 && hang(1) === 1 && hang(0) === 0, "the funnel geometry and its descent");
check(Math.abs(facingOf(0) + Math.PI / 2) < 1e-9, "yaw 0 faces -z");

// ---- staging (demos, /weather tornado)
const staged = stageStorm({x: 0, z: 0, facing: 0, t: 100, tornado: true}, ALL_FLATS);
const stagedEnds = trackEnds(staged, ALL_FLATS);
check(stagedEnds.tornadoEnd > staged.t0 + 100, "a staged tornado lives a good while");
let threw = false;
try { stageStorm({x: 0, z: 0, facing: 0, t: 100, tornado: true}, NO_STORM_COUNTRY); } catch (e) { threw = /storm country/.test(e.message); }
check(threw, "staging a tornado outside storm country fails loudly");
threw = false;
const STRIP = x => Math.abs(x) < 25 ? BIOME.FLATS : BIOME.DUNES; // a strip of flats 50 wide: no room for a tornado (its reach is 15 to 45)
try { stageStorm({x: 0, z: 0, facing: 0, t: 100, tornado: true}, STRIP); } catch (e) { threw = true; }
check(threw, "staging a tornado in a strip of storm country too narrow for it fails loudly (no room)");

// ---- the real terrain: every tornado, with its whole reach round it checked at 48 points, is storm country
const terrain = terrainFor("penguin"), real = (x, z) => terrain.biomeAt(Math.floor(x), Math.floor(z));
const RING = 48, GRID = 3;
let cells = 0, tornadoSamples = 0, bad = 0, firstBad = null, superBad = 0, blownOutside = 0, gridPoints = 0;
// the roomiest storm country of the sample world (found by scanning it: tests/storm295_scan.mjs in the scratchpad) and two ordinary places
const origins = [[1200, 3312], [-1344, 5760], [3840, 5328], [-4848, 5136], [0, 0], [-2200, -2600]];
const SWEEP = 14;
const t0 = Date.now();
for (const [ox, oz] of origins) for (let seed of [1, 2, 3, 4, 5, 6]) for (let t = 0; t < SWEEP * SLOT_SECONDS; t += 30) for (const s of stormsNear(seed, t, ox, oz, 2000, real)) {
  cells++;
  if (!fitsStorm(real(s.x, s.z))) superBad++;
  if (!s.tornado) continue;
  tornadoSamples++;
  const r = s.tornado.reach;
  let ok = fitsStorm(real(s.tornado.x, s.tornado.z));
  for (const share of [1, 0.75, 0.5, 0.25]) for (let i = 0; i < RING && ok; i++) { const an = i / RING * Math.PI * 2; ok = fitsStorm(real(s.tornado.x + Math.cos(an) * r * share, s.tornado.z + Math.sin(an) * r * share)); }
  if (!ok) { bad++; firstBad ??= {seed, t, x: s.tornado.x, z: s.tornado.z, reach: r}; }
  for (let gz = -r; gz <= r; gz += GRID) for (let gx = -r; gx <= r; gx += GRID) { // the guard: no wind on a point that is not storm country
    const px = s.tornado.x + gx, pz = s.tornado.z + gz; gridPoints++;
    if (!fitsStorm(real(px, pz)) && tornadoWindIn({...s.tornado, strength: 1}, px, 3, pz, real).some(v => v !== 0)) blownOutside++;
  }
}
console.log(`     real terrain: bad ${bad}/${tornadoSamples}; ${cells} storm samples, ${tornadoSamples} tornado samples, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
check(tornadoSamples > 0, "the real terrain test saw tornadoes");
check(blownOutside === 0, `the wind of a tornado never blows on ground that is not storm country (${gridPoints} points on a ${GRID}-block grid over every sampled tornado's reach)`);
check(bad <= tornadoSamples * 0.01, `the reach of 99% of tornado samples is storm country all through (${bad} of ${tornadoSamples} touch a speck of another biome, checked ${RING} points on each of 4 circles)${firstBad ? " first: " + JSON.stringify(firstBad) : ""}`);
check(superBad === 0, "no supercell centre stands outside storm country");
out.real = {cells, tornadoSamples, bad, superBad, blownOutside, gridPoints};

// ---- places: the weather places list the storms and every one can be found
const ids = WEATHER_PLACES.map(p => p.id);
check(["tornado", "supercell"].every(id => ids.includes(id)), `the Places list has Tornado and Severe thunderstorm (${ids.join(", ")})`);

if (process.argv.includes("--json")) writeFileSync(process.argv[process.argv.indexOf("--json") + 1], JSON.stringify(out, null, 1));
console.log(failed ? `${failed} failed` : "storm295: ok");
process.exit(failed ? 1 : 0);
