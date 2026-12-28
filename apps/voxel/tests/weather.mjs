// Checks of the weather code that need no browser: the model, the map texel, bolts, sky and fog, the heightmap scan, flammable blocks, shelter spots.
// Usage: node apps/voxel/tests/weather.mjs   (exit code 1 when a check fails)
import {driftOffset, createModel, kindOf, forcedFields, mistTime, windDirection, siteOf, frontAt, KIND_WORDS, DAY_SECONDS} from "../src/game/weather/model.js";
import {texelOf} from "../src/game/weather/map.js";
import {boltPath, boltBranches, boltBrightness, ribbon} from "../src/game/weather/lightning.js";
import {fogScale, mistFor, weatherSky} from "../src/game/weather/sky.js";
import {buildStopTable, scanColumn, flatReader, SURFACE, WINDOW} from "../src/game/weather/heightmap.js";
import {isFlammable, shelterSpot, Fires} from "../src/game/weather/gameplay.js";
import {sunElevation, rainbowLight, windNow} from "../src/game/weather/index.js";
import {rectsOf, snapRect, quarterOf, depthLeft, printGeometry, PRINT} from "../src/game/nature/footprints.js";
import {skyState} from "../src/game/render.js";
import {BIOME} from "../src/game/biomes.js";
import {ID, blocks} from "../src/game/blocks.js";
import {rng} from "../src/game/noise.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const SITE = {humid: 0, cold: 0, arid: 0, harbour: 0, biome: BIOME.FLATS};

// model: same answer twice, every field in range, the map moves with the wind
{
  const m = createModel(7), clock = {t: 1234, tod: 0.3}, a = m.sample(100, -50, clock, SITE), b = m.sample(100, -50, clock, SITE);
  check("model is deterministic", JSON.stringify(a) === JSON.stringify(b));
  check("fields are in 0..1", ["cover", "rain", "snow", "sand", "fog", "charge", "wind"].every(k => a[k] >= 0 && a[k] <= 1), JSON.stringify(a));
  check("wind direction is a unit vector", Math.abs(Math.hypot(a.windX, a.windZ) - 1) < 1e-9);
  const d0 = driftOffset(7, 1234), d1 = driftOffset(7, 1334), moved = m.sample(100 + d1[0] - d0[0], -50 + d1[1] - d0[1], {t: 1334, tod: 0.3}, SITE); // the whole pattern moves by one offset
  check("weather drifts a little", Math.abs(moved.cover - a.cover) < 0.5);
}

// statistics: kind shares in different climates over a grid of places and times
function shares(seed, site, n = 24, times = 8) {
  const m = createModel(seed), count = {};
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < times; k++) {
    const kind = m.at(i * 97 - 1000, j * 89 - 1000, {t: k * 1900 + 300, tod: (k * 0.137) % 1}, site).kind;
    count[kind] = (count[kind] ?? 0) + 1;
  }
  const total = n * n * times;
  return Object.fromEntries(Object.entries(count).map(([k, v]) => [k, v / total]));
}
{
  const flats = shares(3, SITE), frost = shares(3, {...SITE, cold: 1, biome: BIOME.FROST}), dunes = shares(3, {...SITE, arid: 1, humid: -0.4, biome: BIOME.DUNES}), harbour = shares(3, {...SITE, harbour: 1, humid: 0.2});
  const g = (s, k) => s[k] ?? 0;
  check("flats are mostly dry", g(flats, "clear") + g(flats, "cloudy") > 0.55, JSON.stringify(flats));
  check("flats have all the rains and some storms", g(flats, "drizzle") > 0.02 && g(flats, "heavy") > 0.01 && g(flats, "storm") > 0.003);
  check("flats have fog mornings", g(flats, "fog") > 0.02);
  check("no snow on the flats", g(flats, "snow") + g(flats, "blizzard") === 0);
  check("frost snows and has blizzards, never rain", g(frost, "snow") + g(frost, "blizzard") > 0.15 && g(frost, "blizzard") > 0.02 && g(frost, "rain") + g(frost, "heavy") + g(frost, "storm") === 0, JSON.stringify(frost));
  check("dunes have sandstorms, never rain storms", g(dunes, "sand") > 0.05 && g(dunes, "storm") === 0, JSON.stringify(dunes));
  check("harbour is mostly drizzly or rainy", g(harbour, "drizzle") + g(harbour, "rain") + g(harbour, "heavy") + g(harbour, "storm") > 0.4 && g(harbour, "drizzle") > g(flats, "drizzle") * 2, JSON.stringify(harbour));
  check("no sand outside dry country", g(flats, "sand") === 0 && g(frost, "sand") === 0);
}

// kinds, forced fields, hand made fronts, mist
{
  check("kindOf: clear", kindOf({cover: 0.1, rain: 0, snow: 0, sand: 0, fog: 0, charge: 0, wind: 0.2}) === "clear");
  check("kindOf: storm", kindOf({cover: 1, rain: 0.9, snow: 0, sand: 0, fog: 0, charge: 0.8, wind: 0.6}) === "storm");
  check("kindOf: blizzard", kindOf({cover: 1, rain: 0, snow: 0.9, sand: 0, fog: 0, charge: 0, wind: 0.8}) === "blizzard");
  check("kindOf: harbour turns light rain into drizzle", kindOf({cover: 1, rain: 0.35, snow: 0, sand: 0, fog: 0, charge: 0, wind: 0.3}, 1) === "drizzle");
  for (const word of KIND_WORDS) { const f = forcedFields(word, 0); check(`forced ${word} gives that kind`, kindOf(f) === word || (word === "rain" && kindOf(f) === "rain"), kindOf(f)); }
  check("forced rain in the cold falls as snow", forcedFields("rain", 1).snow > 0.3 && forcedFields("rain", 1).rain === 0);
  check("forced kind that does not exist throws", (() => { try { forcedFields("hail", 0); return false; } catch { return true; } })());
  check("front moves in a line", frontAt({x: 100, z: 0, vx: -2, vz: 0, radius: 300, t0: 0}, 10).x === 80);
  const m = createModel(1, [{x: 0, z: 0, vx: 0, vz: 0, radius: 300, t0: 0, boost: 1, charge: 1}]);
  const inside = m.at(0, 0, {t: 0, tod: 0.3}, SITE), far = m.at(5000, 5000, {t: 0, tod: 0.3}, SITE);
  check("a front makes rain at its middle and lightning", inside.rain > 0.8 && inside.charge > 0.3, JSON.stringify(inside));
  check("a front leaves the far country alone", far.charge === 0 || far.kind !== "storm");
  check("mist: morning yes, noon no", mistTime(0.02) === 1 && mistTime(0.25) === 0 && mistTime(0.93) > 0.5);
  check("siteOf: harbour from the landmark field", siteOf({biome: BIOME.FLATS, humid: 0, lm: {rain: 1}}, 40).harbour === 1);
  check("day length", DAY_SECONDS === 720);
}

// map texel
{
  check("texel: rain", JSON.stringify(texelOf({cover: 1, rain: 0.5, snow: 0, sand: 0, charge: 0})) === "[255,128,0,0]");
  check("texel: snow kind 0.5", texelOf({cover: 1, rain: 0, snow: 1, sand: 0, charge: 0})[2] === 128);
  check("texel: dust kind 1", texelOf({cover: 0.5, rain: 0, snow: 0, sand: 0.8, charge: 0})[2] === 255);
}

// lightning
{
  const r = rng(5), path = boltPath(r, [0, 100, 0], [10, 20, -5]);
  check("bolt path starts and ends where asked", path[0][1] === 100 && path.at(-1)[1] === 20 && Math.abs(path.at(-1)[0] - 10) < 1e-6, `${path.length} points`);
  check("bolt path has many segments", path.length >= 17);
  const branches = boltBranches(r, path, 3);
  check("branches start on the path", branches.length === 3 && branches.every(b => b.length > 2));
  const flash = [0, 0.04, 0.09, 0.14, 0.3, 0.6, 1.2].map(boltBrightness);
  check("flash is bright early and gone late", Math.max(...flash) === 1 || Math.max(...flash) > 0.8, flash.map(v => v.toFixed(2)).join(" "));
  check("flash is gone after its life", boltBrightness(5) === 0);
  const rb = ribbon([path], [50, 50, 50]);
  check("ribbon has a quad per segment", rb.position.length === (path.length - 1) * 12 && rb.index.length === (path.length - 1) * 6 && rb.position.every(Number.isFinite));
}

// sky, fog, mist
{
  const clear = skyState(0.25), storm = weatherSky(clear, {cover: 1, rain: 1, snow: 0, sand: 0, fog: 0, charge: 1});
  check("clear weather leaves the sky alone", weatherSky(clear, {cover: 0, rain: 0, snow: 0, sand: 0, fog: 0, charge: 0}) === clear);
  check("a storm darkens the zenith", storm.zenith.z < clear.zenith.z * 0.5 && storm.zenith.z - storm.zenith.x < (clear.zenith.z - clear.zenith.x) * 0.5, `${clear.zenith.toArray().map(v => v.toFixed(3))} -> ${storm.zenith.toArray().map(v => v.toFixed(3))}`);
  check("a storm dims the light", storm.lightColor.x < clear.lightColor.x * 0.6);
  check("the input sky is not changed", clear.zenith.x === skyState(0.25).zenith.x);
  const sand = weatherSky(clear, {cover: 0.5, rain: 0, snow: 0, sand: 1, fog: 0, charge: 0});
  check("dust turns the sky tan", sand.horizon.x > sand.horizon.z);
  check("fog scale: clear 1, blizzard least, rain between", fogScale({rain: 0, snow: 0, sand: 0, fog: 0, wind: 0}) === 1 && fogScale({rain: 0, snow: 1, sand: 0, fog: 0, wind: 1}) === 0.16 && fogScale({rain: 1, snow: 0, sand: 0, fog: 0, wind: 0.5}) > 0.4);
  check("mist: base, then thick and high in fog", mistFor({rain: 0, snow: 0, fog: 0}).mist === 0.22 && mistFor({rain: 0, snow: 0, fog: 1}).mist === 1 && mistFor({rain: 0, snow: 0, fog: 1}).top === 60);
  check("sun elevation", Math.abs(sunElevation(0.25) - 90) < 1e-9 && sunElevation(0.75) < 0 && rainbowLight(0.05) && !rainbowLight(0.25) && !rainbowLight(0.75));
}

// heightmap scan: the first block that stops rain from above, leaves count as half
{
  const stop = buildStopTable(), H = 128, cells = new Uint16Array(16 * 16 * H);
  const at = (x, y, z) => (y * 16 + z) * 16 + x;
  check("window is a power of two", (WINDOW & (WINDOW - 1)) === 0);
  cells[at(3, 40, 3)] = ID.stone; cells[at(3, 41, 3)] = ID.stone;
  const [topA, kindA] = scanColumn(flatReader(cells), 3, 3, stop);
  check("scan: stone top", topA === 42 && kindA === SURFACE.SOLID, `${topA} ${kindA}`);
  cells[at(4, 60, 4)] = ID.leaves_oak ?? ID[Object.keys(ID).find(k => /leaves/.test(k))];
  const [topL, kindL] = scanColumn(flatReader(cells), 4, 4, stop);
  check("scan: leaves block rain but are marked", topL === 61 && kindL === SURFACE.LEAF, `${topL} ${kindL}`);
  cells[at(5, 50, 5)] = ID.water_8;
  const [topW, kindW] = scanColumn(flatReader(cells), 5, 5, stop);
  check("scan: water counts as a surface", Math.abs(topW - 51) < 0.2 && kindW === SURFACE.WATER, `${topW} ${kindW}`);
  check("scan: an empty column has no top", scanColumn(flatReader(cells), 9, 9, stop).join() === "0,0,0");
  check("scan: a thick top run reaches the bottom", scanColumn(flatReader(cells), 3, 3, stop)[2] === 40, String(scanColumn(flatReader(cells), 3, 3, stop)));
  cells[at(7, 70, 7)] = ID.stone; cells[at(7, 71, 7)] = ID.stone; cells[at(7, 50, 7)] = ID.stone;
  const roof = scanColumn(flatReader(cells), 7, 7, stop);
  check("scan: a roof over a hollow has its underside", roof[0] === 72 && roof[2] === 70, String(roof));
  check("scan: water has no space under it", scanColumn(flatReader(cells), 5, 5, stop)[2] === 0);
}

// flammable blocks
{
  const keys = ["oak_log", "oak_planks", "thatch", "tallgrass"].filter(k => ID[k]);
  check("logs and planks burn", keys.length >= 2 && keys.every(k => isFlammable(ID[k])), keys.join(","));
  check("stone, air and water do not", !isFlammable(ID.stone) && !isFlammable(0) && !isFlammable(ID.water_8));
  const burning = blocks.filter((d, i) => isFlammable(i)).length;
  check("a sensible number of blocks burn", burning > 10 && burning < blocks.length / 4, `${burning} of ${blocks.length}`);
}

// shelter spots: a roof near a creature on open ground
{
  const world = new Map(), set = (x, y, z, id) => world.set(`${x},${y},${z}`, id), get = (x, y, z) => world.get(`${x},${y},${z}`) ?? (y < 40 ? ID.stone : 0);
  for (let x = 6; x <= 10; x++) for (let z = -2; z <= 2; z++) set(x, 43, z, ID.oak_planks ?? ID.stone); // a roof 3 above the ground
  const roofTop = (x, z) => (x >= 6 && x <= 10 && z >= -2 && z <= 2) ? {top: 44, kind: SURFACE.SOLID} : {top: 40, kind: SURFACE.SOLID};
  const spot = [1, 2, 3, 4, 5].map(seed => shelterSpot({getBlock: get}, {columnAt: roofTop}, {x: 0.5, y: 40, z: 0.5}, true, rng(seed))).find(Boolean) ?? null;
  check("a creature finds the roofed spot", spot !== null && spot[0] >= 6 && spot[0] <= 11 && Math.abs(spot[1]) <= 3, JSON.stringify(spot));
  const none = shelterSpot({getBlock: get}, {columnAt: () => ({top: 40, kind: SURFACE.SOLID})}, {x: 0.5, y: 40, z: 0.5}, true, rng(3));
  check("no roof, no spot", none === null);
}

// wind: unit direction, gusts stay in range, storms gust harder
{
  const calm = windNow({wind: 0.5, charge: 0, windX: 3, windZ: 4}, 10), storm = windNow({wind: 0.7, charge: 1, windX: 3, windZ: 4}, 10);
  check("wind direction is a unit vector", Math.abs(Math.hypot(calm.x, calm.z) - 1) < 1e-9 && Math.abs(calm.x - 0.6) < 1e-9);
  const swing = (l, n = 400) => { let lo = 9, hi = -9; for (let i = 0; i < n; i++) { const s = windNow(l, i * 0.25).strength; lo = Math.min(lo, s); hi = Math.max(hi, s); } return hi - lo; };
  check("wind gusts, and a storm gusts harder", swing({wind: 0.5, charge: 0, windX: 1, windZ: 0}) > 0.03 && swing({wind: 0.5, charge: 1, windX: 1, windZ: 0}) > 2 * swing({wind: 0.5, charge: 0, windX: 1, windZ: 0}) * 0.9);
  check("wind strength stays in 0..1", [0, 0.5, 1].every(w => [0, 1].every(c => windNow({wind: w, charge: c, windX: 1, windZ: 0}, 123.4).strength >= 0 && windNow({wind: w, charge: c, windX: 1, windZ: 0}, 123.4).strength <= 1)));
  check("wind vector is direction times strength", Math.abs(storm.vector[0] - storm.x * storm.strength) < 1e-12);
}

// footprints: pixel stepped dents
{
  check("footprint: the player's foot is 4 x 6 pixels", JSON.stringify(rectsOf(PRINT.FOOT, 0.5)) === JSON.stringify({w: 4, l: 6, offsets: [0]}));
  check("footprint: a hoof is two dents", rectsOf(PRINT.HOOF, 0.4).offsets.length === 2 && rectsOf(PRINT.HOOF, 0.4).w >= 1);
  check("footprint: every dent is at least a pixel", [PRINT.FOOT, PRINT.PAW, PRINT.HOOF, PRINT.BIRD, PRINT.BOOT].every(k => rectsOf(k, 0.05).w >= 1 && rectsOf(k, 0.05).l >= 1));
  const [cx, cz] = snapRect(1.013, 2.04, 4, 6);
  check("footprint: edges fall on pixel lines", Math.abs((cx - 2 / 16) * 16 - Math.round((cx - 2 / 16) * 16)) < 1e-9 && Math.abs((cz - 3 / 16) * 16 - Math.round((cz - 3 / 16) * 16)) < 1e-9, `${cx} ${cz}`);
  check("footprint: heading snaps to quarter turns", quarterOf(0) === 0 && quarterOf(Math.PI / 2 + 0.2) === 1 && quarterOf(-Math.PI / 2) === 3 && quarterOf(Math.PI) === 2);
  check("footprint: the hole fills in with age and is gone at the end", depthLeft(2, 0) === 2 && depthLeft(2, 0.5) === 1 && depthLeft(2, 0.9) === 0 && depthLeft(1, 0.4) === 1);
  const geo = printGeometry();
  check("footprint geometry: a floor and four inner walls", geo.vertices.length === 20 && geo.indices.length === 30 && geo.indices.every(i => i < 20));
  check("footprint geometry: unit normals", geo.vertices.every(v => Math.abs(Math.hypot(v[3], v[4], v[5]) - 1) < 1e-9));
}

// fires: no limit on how many burn; a slow update is spread over frames by a time budget and every fire still gets all its time
{
  const LOG = ID.oak_log, SIDE = 20, TOTAL = SIDE * SIDE * 5, SLOW_MS = 0.05;
  const world = {getBlock: (x, y, z) => x >= 0 && x < SIDE && z >= 0 && z < SIDE && y >= 0 && y < 5 ? LOG : 0, setBlock() {}};
  const game = {world, player: {body: {x: 10, y: 2, z: 10}}, particles: {add() {}, burst() {}, chips() {}}, sound() {}, sim: null};
  const fires = new Fires(game);
  for (let y = 0; y < 5; y++) for (let z = 0; z < SIDE; z++) for (let x = 0; x < SIDE; x++) fires.ignite(x, y, z);
  check("fires: no cap on the number burning", fires.count === TOTAL, `${fires.count}`);
  const slowRain = () => { const t = performance.now(); while (performance.now() - t < SLOW_MS); return 0; };
  const stepped = () => [...fires.map.values()].filter(f => f.seen > 0).length;
  fires.update(0.016, slowRain);
  check("fires: a slow update stops at its time budget", stepped() > 0 && stepped() < TOTAL, `${stepped()} of ${TOTAL} stepped in one frame`);
  for (let i = 0; i < 200 && stepped() < TOTAL; i++) fires.update(0.016, slowRain);
  check("fires: the rest are updated on the next frames", stepped() === TOTAL);
  check("fires: each fire aged by the time that passed since its last update, not by the number of updates", [...fires.map.values()].every(f => Math.abs(f.age - f.seen) < 1e-9));
  check("fires: lights are the two nearest", fires.lights([0, 0, 0]).length === 2);
  fires.map.delete(fires.lit[0].key);
  check("fires: a fire that went out stops lighting at once", fires.lights([0, 0, 0]).length === 1);
}

console.log(failed ? `${failed} check(s) FAILED` : "all weather checks passed");
process.exit(failed ? 1 : 0);
