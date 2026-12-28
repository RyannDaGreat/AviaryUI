// rainroof295: rain must not fall (or sound) where something is over you. Checks without a browser:
//  1. the old fall line (equal steps along the ground) jumped over thin roofs in a wind, the new one (equal steps of height) does not
//  2. open sky = rain, a roof 1 block over = none, a roof 40 over = none, a cave = none, in every wind; the edge of a roof fades over a few blocks
//  3. the same through the real rain heightmap and `Weather.coverAt` (tree canopy, a roof placed after the fact, a vehicle cab)
//  4. the rain sound: outdoors > under a roof > under a high roof > cave (silent), and the weather going off silences the rain sound
//  5. what it costs on the CPU
// Usage: node apps/voxel/tests/rainroof295.mjs   (exit code 1 when a check fails)
import {openAlong, softOpen, roofLevel, FADE_RADIUS, TAP_COUNT, CLIMB_STEPS, COVER_GLSL} from "../src/game/weather/cover.js";
import {Heightmap, WINDOW} from "../src/game/weather/heightmap.js";
import {Weather} from "../src/game/weather/index.js";
import {RAIN} from "../src/game/weather/precip.js";
import {rainBedGains, bedLoudness, roofTickRate} from "../src/game/sound/rainlevel.js";
import {blocks, ID} from "../src/game/blocks.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** The fall line the game had before: 8 samples 1.1 blocks apart along the ground, each tested only at its own height (copied from the old shader, in JS). */
function oldOpenAlong(read, x, y, z, dx, dz, fall) {
  const here = read(Math.floor(x), Math.floor(z));
  let sky = y >= here.top;
  const speed = Math.hypot(dx, dz);
  if (speed < 0.05) return sky ? 1 : 0;
  if (!sky && y >= here.under) return 0;
  const rise = fall / speed;
  for (let i = 1; i <= 8; i++) {
    const d = i * 1.1, c = read(Math.floor(x - dx / speed * d), Math.floor(z - dz / speed * d));
    const py = y + rise * d;
    sky = py >= c.top;
    if (!sky && py >= c.under) return 0;
  }
  return sky ? 1 : 0;
}

/** Winds to try: no wind, and speeds 2, 8 and 16 blocks per second (the game's lean is 16 at full wind) from 8 directions. */
const WINDS = [[0, 0], ...[2, 8, 16].flatMap(speed => Array.from({length: 8}, (_, k) => [speed * Math.cos(k * Math.PI / 4), speed * Math.sin(k * Math.PI / 4)]))];
const FALL = RAIN.fall;

// column readers of the scenes: ground at 10, a roof of columns |x| <= half and |z| <= half over [under, top)
const ground = {top: 10, under: 0};
const scene = (half, under, top) => (x, z) => Math.abs(x) <= half && Math.abs(z) <= half ? {top, under} : ground;
const open = (read, x, y, z, w, fn = softOpen) => fn(read, x, y, z, w[0], w[1], FALL);

// 1. the old line leaked through a thin roof in a wind
{
  const roof1 = scene(20, 14, 15); // a one block roof, 4 blocks over the ground
  let oldLeaks = 0, newLeaks = 0, tried = 0;
  for (const w of WINDS) for (let y = 11; y < 14; y += 0.25) for (const x of [-6.5, 0.5, 5.5]) { tried++; oldLeaks += oldOpenAlong(roof1, x, y, 0.5, w[0], w[1], FALL); newLeaks += openAlong(roof1, x, y, 0.5, w[0], w[1], FALL); }
  check("old fall line let rain through a 1 block roof in a wind (the bug)", oldLeaks > tried * 0.1, `${oldLeaks} of ${tried} points`);
  check("new fall line lets none through a 1 block roof, any wind, any height", newLeaks === 0, `${newLeaks} of ${tried}`);
}

// 2. open sky, roofs near and far, a cave
{
  const sky = () => ground, near = scene(20, 14, 15), far = scene(20, 52, 53), cave = scene(20, 18, 120), thin = scene(20, 14, 15);
  for (const [name, read, y, want] of [["open sky", sky, 12, 1], ["roof 1 block over the head", near, 12, 0], ["roof 2.5 blocks over the head", thin, 12.5, 0], ["roof 40 blocks over the head", far, 12, 0], ["cave under 100 blocks of rock", cave, 12, 0]]) {
    const values = WINDS.map(w => open(read, 0.5, y, 0.5, w));
    check(`${name}: open = ${want} in every wind`, values.every(v => v === want), `min ${Math.min(...values)} max ${Math.max(...values)}`);
  }
  const edgeValues = WINDS.map(w => [w, open(near, 18.5, 12, 0.5, w)]);
  check("a roof 1 block over the head stays closed near its edge in every wind but a strong one from outside", edgeValues.every(([w, v]) => v === 0 || Math.hypot(...w) > 8), edgeValues.filter(([, v]) => v).map(([w, v]) => w.map(n => n.toFixed(0)) + "=" + v.toFixed(2)).join(" "));
  const a = open(scene(9, 14, 15), 8.7, 12, 0.5, [-16, 0], openAlong), b = open(scene(9, 14, 15), -8.7, 12, 0.5, [-16, 0], openAlong);
  check("wind blows rain in under the windward edge of a roof, not the lee edge", a >= b, `windward ${a} lee ${b}`);
}

// edge of a roof: the rain fades in over a few blocks, steadily
{
  const read = scene(9, 14, 15), values = [];
  for (let x = 2; x <= 16; x += 0.25) values.push([x, softOpen(read, x, 12, 0.5, 0, 0, FALL)]);
  const monotone = values.every((v, i) => i === 0 || v[1] >= values[i - 1][1] - 1e-9), biggest = Math.max(...values.map((v, i) => i ? v[1] - values[i - 1][1] : 0));
  const faded = values.filter(v => v[1] > 0.05 && v[1] < 0.95);
  check("edge: far under the roof no rain, far outside full rain", values[0][1] === 0 && values.at(-1)[1] === 1);
  check("edge: rain rises steadily", monotone && biggest <= 1 / TAP_COUNT + 1e-9, `largest step ${biggest.toFixed(3)} per 0.25 block`);
  const width = faded.length ? faded.at(-1)[0] - faded[0][0] : 0;
  check("edge: the fade is at least a block wide, so stepping out does not switch the rain", width >= FADE_RADIUS, `${width.toFixed(2)} blocks (${faded.map(v => v[1].toFixed(2)).join(" ")})`);
}

// 3. the real heightmap, coverAt, tree canopy, a roof added later, a vehicle cab
const STONE = ID.stone, LEAF = blocks.findIndex(d => d.leaf);
/** A world of stone up to y = 9, in a 128 x 256 x 128 block array centred on x = z = 0 (typed array like the real columns), with 'block' events. */
const SIDE = 128, HIGH = 256, HALF = SIDE / 2;
const makeWorld = () => {
  const cells = new Uint16Array(SIDE * HIGH * SIDE), listeners = [], at = (x, y, z) => ((x + HALF) * HIGH + y) * SIDE + z + HALF;
  for (let x = -HALF; x < HALF; x++) for (let z = -HALF; z < HALF; z++) cells.fill(STONE, at(x, 0, z), at(x, 10, z));
  const world = {
    getBlock: (x, y, z) => x < -HALF || x >= HALF || z < -HALF || z >= HALF || y < 0 || y >= HIGH ? 0 : cells[at(x, y, z)],
    column: (cx, cz) => ({ready: true, top: HIGH - 1, get: (lx, y, lz) => world.getBlock(cx * 16 + lx, y, cz * 16 + lz)}),
    on: (name, fn) => { if (name === "block") listeners.push(fn); },
    set(x, y, z, id) { cells[at(x, y, z)] = id; for (const fn of listeners) fn(x, y, z); },
    box(x0, x1, y0, y1, z0, z1, id) { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) world.set(x, y, z, id); },
  };
  const hm = new Heightmap();
  hm.attach(world);
  const refresh = () => hm.update(0, 0, WINDOW * WINDOW);
  const weather = {heightmap: hm, wind: {vector: [0, 0]}, g: {assemblies: {list: []}}, cabAt: Weather.prototype.cabAt};
  const cover = (x, y, z) => Weather.prototype.coverAt.call(weather, x, y, z);
  return {world, hm, refresh, weather, cover};
};
{
  const t = makeWorld(); t.refresh();
  const head = 11.6; // a player on the ground: eyes 1.6 over the ground
  const sky = t.cover(0.5, head, 0.5);
  check("heightmap: open sky is full rain, no roof", sky.open === 1 && sky.roof === 0, JSON.stringify(sky));
  t.weather.wind.vector = [0.5, 0.3];
  check("heightmap: open sky in a wind", t.cover(0.5, head, 0.5).open === 1);
  // a plank roof 1.4 blocks over the head (a block at y = 13), 9 wide
  t.world.box(-9, 9, 13, 13, -9, 9, STONE); t.refresh();
  const roof = t.cover(0.5, head, 0.5);
  check("heightmap: a roof 1 block over the head: no rain, a loud patter", roof.open === 0 && roof.roof > 0.4, JSON.stringify(roof));
  const windy = [[0.5, 0], [-0.5, 0.2], [0.2, -0.6]].map(w => { t.weather.wind.vector = w; return t.cover(0.5, head, 0.5).open; });
  check("heightmap: the same roof in three winds", windy.every(v => v === 0), windy.join(","));
  t.weather.wind.vector = [0, 0];
  // a roof placed after the fact: a block change refreshes its column at once (no wait for the cursor)
  const out = t.cover(30.5, head, 0.5);
  check("heightmap: beside the roof, far away, open", out.open === 1);
  t.world.set(30, 14, 0, STONE); t.hm.update(0, 0, 0); // budget 0: only the changed column is refreshed
  check("heightmap: a block put over a point takes the rain away at once", t.cover(30.5, head, 0.5).open < 1);
  // roof 40 over
  t.world.box(-9, 9, 13, 13, -9, 9, 0); t.world.box(-14, 14, 52, 52, -14, 14, STONE); t.refresh();
  const high = t.cover(0.5, head, 0.5);
  check("heightmap: a roof 40 blocks over: no rain, almost no patter", high.open === 0 && high.roof < 0.01, JSON.stringify(high));
  // a cave: rock from 14 to 120 over a hollow from 10 to 13 (reaching 8 blocks in every direction)
  t.world.box(-14, 14, 52, 52, -14, 14, 0); t.world.box(-20, 20, 14, 120, -20, 20, STONE); t.refresh();
  const cave = t.cover(0.5, head, 0.5);
  check("heightmap: a cave: no rain, no roof sound", cave.open === 0 && cave.roof < 1e-3, JSON.stringify(cave));
  // a tunnel mouth: wind blows rain in a little, not far in
  const inside = [3.5, 9.5, 15.5].map(x => { t.world.box(-20, 20, 14, 120, -20, 20, STONE); t.world.box(-20, 20, 10, 13, -1, 1, 0); t.refresh(); t.weather.wind.vector = [0.5, 0]; return t.cover(x, head - 0.4, 0.5).open; });
  check("heightmap: deep in a tunnel there is no rain", inside.every(v => v === 0), inside.join(","));
  // a tree canopy: leaves over the head
  const t2 = makeWorld(); t2.world.box(-3, 3, 16, 17, -3, 3, LEAF); t2.refresh();
  const tree = t2.cover(0.5, head, 0.5);
  check("heightmap: under a tree canopy: no rain, a leaf patter", tree.open === 0 && tree.leaf && tree.roof > 0.01, JSON.stringify(tree));
  // a car cab: an assembly with a roof block over the seat; the world itself is open sky
  const t3 = makeWorld(); t3.refresh();
  const cab = {grid: {box: {x0: -1, x1: 1, y0: 0, y1: 3, z0: -1, z1: 1}}, toLocal: p => [p[0], p[1] - 11, p[2]], blockAt: (x, y, z) => y === 3 ? STONE : 0};
  t3.weather.g.assemblies.list.push(cab);
  const driving = t3.cover(0.5, 12.5, 0.5);
  check("cab: inside a vehicle with a roof: no rain, a patter", driving.open === 0 && driving.roof > 0.3, JSON.stringify(driving));
  check("cab: beside the vehicle: open sky", t3.cover(5.5, 12.5, 0.5).open === 1);
  check("cab: above its roof: open sky", t3.cover(0.5, 16, 0.5).open === 1);
}

// 4. sound
{
  const levels = {
    "outdoors": {open: 1, roof: 0, leaf: false},
    "under a 1 block roof 1.4 over the head": {open: 0, roof: roofLevel(1.4, 1), leaf: false},
    "under a 1 block roof 40 over the head": {open: 0, roof: roofLevel(40, 1), leaf: false},
    "in a cave": {open: 0, roof: roofLevel(3, 100), leaf: false},
  };
  const loud = Object.fromEntries(Object.entries(levels).map(([k, c]) => [k, bedLoudness(rainBedGains(c, 0))]));
  const ks = Object.keys(levels);
  check("sound: outdoors is louder than under a roof", loud[ks[0]] > loud[ks[1]], ks.map(k => `${k}: ${loud[k].toFixed(3)}`).join("; "));
  check("sound: under a roof there is muffled patter, quieter than outdoors", loud[ks[1]] > 0.1 && loud[ks[1]] < loud[ks[0]] * 0.5);
  check("sound: a roof far above is much quieter", loud[ks[2]] < loud[ks[1]] * 0.05);
  check("sound: in a cave the rain is silent (no bed, no ticks)", loud[ks[3]] < 1e-3 && roofTickRate(1, levels[ks[3]]) < 0.1, `loudness ${loud[ks[3]].toExponential(2)} ticks/s ${roofTickRate(1, levels[ks[3]]).toExponential(2)}`);
  check("sound: roof ticks only where there is a roof", roofTickRate(1, levels[ks[0]]) === 0 && roofTickRate(1, levels[ks[1]]) > 100);
  // the weather going off (deep underground, a world without weather) takes the rain sound with it
  const fake = {g: {soundscape: {rain: 0.7}, landmarkWeather: {soundSent: 0.7}}, soundSent: 0.7, precip: {update() {}}, dome: {setVisible() {}}, live: {wetness: {set() {}}, rainNow: {value: 1}, windGain: {value: 1}}, bolts: {clear() {}}, storms: {funnels: {clear() {}}}};
  Weather.prototype.hide.call(fake);
  check("sound: the weather going off silences the rain sound (it used to keep its last level underground)", fake.g.soundscape.rain === 0 && fake.soundSent === null && fake.g.landmarkWeather.soundSent === -1);
}

// 5. cost on the CPU
{
  const t = makeWorld(); t.world.box(-9, 9, 13, 13, -9, 9, STONE); t.refresh(); t.weather.wind.vector = [0.4, 0.2];
  const time = (n, fn) => { fn(); const t0 = performance.now(); for (let i = 0; i < n; i++) fn(); return (performance.now() - t0) / n; };
  const covered = time(2000, () => t.cover(0.5, 11.6, 0.5)), edge = time(2000, () => t.cover(9.5, 11.6, 0.5)), openAir = time(2000, () => t.cover(30.5, 11.6, 0.5));
  const upkeep = time(200, () => { t.world.set(5, 20, 5, STONE); t.world.set(5, 20, 5, 0); t.hm.update(0, 0, 160); });
  console.log(`cost: coverAt under a roof ${covered.toFixed(4)} ms, at its edge ${edge.toFixed(4)} ms, in the open ${openAir.toFixed(4)} ms; heightmap update (160 columns and a block change) ${upkeep.toFixed(4)} ms`);
  check("cost: coverAt (called every 0.1 s by the sound) is far under 0.5 ms", Math.max(covered, edge, openAir) < 0.5);
  check("cost: the per frame heightmap upkeep is under 0.5 ms", upkeep < 0.5);
}

// the shader text carries the same constants as the JS twin
check("GLSL twin: same climb steps, same taps", COVER_GLSL.includes(`i <= ${CLIMB_STEPS}`) && (COVER_GLSL.match(/sum \+= /g) ?? []).length === TAP_COUNT && COVER_GLSL.includes(`/ ${TAP_COUNT}.0`));

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
