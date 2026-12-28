// Lightning rods: where bolts land (a rod that covers the point wins, no fire inside its cover, no rod means the old strike exactly), the rod list of a world,
// the field of rods that strike one after another, and the blocks and items. Usage: node apps/voxel/tests/lightrods.mjs   (exit code 1 when a check fails)
import {Weather} from "../src/game/weather/index.js";
import {protectRadius, covers, pickRod, resolveStrike, onRod, fieldStrokes, SPHERE, FIELD_RADIUS} from "../src/game/lightrods/targeting.js";
import {Rods} from "../src/game/lightrods/index.js";
import {blocks, ID} from "../src/game/blocks.js";
import "../src/game/summon/register.js";
import {ITEM, recipes} from "../src/game/items.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- pure rules
check("reach of a rod: zero at zero height, grows with height, stops at the sphere", protectRadius(0) === 0 && protectRadius(-3) === 0 && protectRadius(3) < protectRadius(12) && protectRadius(12) < SPHERE && protectRadius(SPHERE) === SPHERE && protectRadius(500) === SPHERE);
check("a rod covers a near point lower than its tip", covers({x: 0, y: 10, z: 0}, 5, 0, 5));
check("a rod does not cover a point beyond its reach", !covers({x: 0, y: 10, z: 0}, 20, 0, 5));
check("a rod does not cover something taller than itself", !covers({x: 0, y: 10, z: 0}, 0, 0, 40));
check("no rods: pickRod finds none", pickRod([], 0, 0, 5) === null);
check("the highest covering tip wins", pickRod([{x: 3, y: 9, z: 0}, {x: 1, y: 14, z: 0}], 0, 0, 5).y === 14);
check("same height: the nearer rod wins", pickRod([{x: 6, y: 12, z: 0}, {x: 2, y: 12, z: 0}], 0, 0, 5).x === 2);
const land = {x: 5, z: 5, top: 30};
check("resolveStrike with no rods: the bolt lands where it was headed and may start a fire", same(resolveStrike(land, []), {x: 5, y: 30, z: 5, rod: null, fire: true}));
const rod = {x: 7, y: 40, z: 5};
const hit = resolveStrike(land, [rod]);
check("a covering rod takes the bolt at its tip and starts no fire", hit.rod === rod && hit.x === 7 && hit.y === 41 && hit.z === 5 && hit.fire === false);
check("a rod too far away takes nothing", resolveStrike(land, [{x: 200, y: 90, z: 5}]).rod === null);
let worst = 0; // every point inside the cover of a rod (sampled on a grid) resolves to that rod: no fire anywhere in its protected disc
const tall = {x: 0, y: 30, z: 0};
for (let x = -30; x <= 30; x += 2) for (let z = -30; z <= 30; z += 2) for (const top of [4, 10, 25]) {
  const inside = covers(tall, x + 0.5, z + 0.5, top), r = resolveStrike({x, z, top}, [tall]);
  if (inside !== (r.rod === tall) || (inside && r.fire)) worst++;
}
check("inside the cover every bolt goes to the rod and starts no fire; outside it is the old strike", worst === 0, `${worst} wrong of the grid`);

// ---- rod fields
const row = Array.from({length: 6}, (_, i) => ({x: i * 8, y: 30, z: 0}));
check("a single rod has no field", fieldStrokes([row[0]], row[0], Math.random).length === 0);
const all = fieldStrokes(row, row[0], () => 0);
check("a field strikes the other rods one after another (fixed random: all of them, in rising delay)", all.length === 5 && all.every((s, i) => i === 0 || s.delay > all[i - 1].delay) && all.every(s => s.rod !== row[0]));
check("rods further than the field radius are left alone", fieldStrokes([row[0], {x: FIELD_RADIUS + 5, y: 30, z: 0}], row[0], () => 0).length === 0);
let n = 0, seed = 1; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 400; i++) n += fieldStrokes(row, row[0], rng).length;
check("with real randomness a field strikes about 70% of its other rods", Math.abs(n / 400 / 5 - 0.7) < 0.07, `mean share ${(n / 400 / 5).toFixed(3)}`);

// ---- the rods of a world (a stub world: columns that say what blocks they hold)
const listeners = {};
const world = {on: (type, fn) => (listeners[type] ??= []).push(fn)};
const rods = new Rods(world);
const fakeCol = (cx, cz, cells) => ({cx, cz, forEachWhere: (table, fn) => { for (const [lx, y, lz, id] of cells) if (table[id]) fn(id, lx, y, lz); }});
const colA = fakeCol(0, 0, [[3, 20, 4, ID.lightning_rod], [5, 20, 5, ID.stone], [6, 9, 6, ID.rod_pole]]), colB = fakeCol(-1, 2, [[15, 11, 0, ID.lightning_rod]]);
listeners.ready.forEach(f => { f(colA); f(colB); });
check("a column that becomes ready is scanned: rods are found, poles and other blocks are not", rods.count === 2 && rods.near(3.5, 4.5, 2).length === 1 && rods.near(3.5, 4.5, 2)[0].y === 20);
listeners.block.forEach(f => f(10, 30, 10, 0, ID.lightning_rod));
check("a rod placed is recorded", rods.count === 3 && rods.near(10.5, 10.5, 1).length === 1);
listeners.block.forEach(f => f(10, 30, 10, ID.lightning_rod, 0));
check("a rod broken is dropped", rods.count === 2);
listeners.block.forEach(f => f(11, 30, 10, 0, ID.rod_pole));
check("a pole placed is not a rod", rods.count === 2);
listeners.unload.forEach(f => f(colB));
check("a column that unloads forgets its rods", rods.count === 1);
listeners.ready.forEach(f => f(fakeCol(0, 0, [])));
check("a column that is scanned again with no rod drops the old list (a saved world is read the same way)", rods.count === 0);

// ---- the strike of the weather, with and without rods (stub game: records what the strike did)
function run(rodList, {roll = 0, x = 100.4, z = 100.4, aimed = null, follow = false} = {}) {
  const calls = [];
  const stubRods = rodList === null ? null : {near: () => rodList, within: () => rodList, count: rodList.length};
  const self = Object.create(Weather.prototype);
  Object.assign(self, {
    g: {player: {body: {x: 0, z: 0}, eye: [0, 70, 0]}, net: {running: false}, sfxWire: {thunder: (...a) => calls.push(["thunder", ...a])}, sound: (...a) => calls.push(["sound", a[0]]),
      particles: {burst: (...a) => calls.push(["sparks", a[0]])}, emit: (...a) => calls.push(["emit", ...a])},
    heightmap: {scanAt: (px, pz) => ({top: Math.abs(px - 100) <= 6 && Math.abs(pz - 100) <= 6 ? 30 + (px === 103 && pz === 103 ? 4 : 0) : 20})},
    bolts: {strike: (...a) => calls.push(["bolt", a[0], a[3], a[5]])}, fires: {ignite: (...a) => { calls.push(["ignite", ...a]); return true; }},
    local: {rain: 0}, rods: stubRods, queued: [],
  });
  const realRandom = Math.random; Math.random = () => roll;
  try { self.strike(x, z, aimed, follow); } finally { Math.random = realRandom; }
  return {calls, queued: self.queued};
}
/** The strike of weather/index.js as it was before rods (2.3.22), copied: the reference for "no rod means the old behaviour exactly". Same stub game, same calls recorded. */
function oldStrike(x, z, roll) {
  const calls = [], b = {x: 0, z: 0}, top0 = (px, pz) => Math.abs(px - 100) <= 6 && Math.abs(pz - 100) <= 6 ? 30 + (px === 103 && pz === 103 ? 4 : 0) : 20;
  const ROD_RADIUS = 6, ROD_STEP = 3, SEA = 0, FLASH_HALF = 220, IGNITE_CHANCE = 0.3;
  let gx = Math.floor(x), gz = Math.floor(z), top = top0(gx, gz);
  for (let dz = -ROD_RADIUS; dz <= ROD_RADIUS; dz += ROD_STEP) for (let dx = -ROD_RADIUS; dx <= ROD_RADIUS; dx += ROD_STEP) {
    const t = top0(Math.floor(x) + dx, Math.floor(z) + dz);
    if (t > top) { top = t; gx = Math.floor(x) + dx; gz = Math.floor(z) + dz; }
  }
  const y = top > 0 ? top : SEA + 2, d = Math.hypot(gx - b.x, gz - b.z);
  calls.push(["bolt", [gx + 0.5, y, gz + 0.5], 1 / (1 + (d / FLASH_HALF) ** 2), null]);
  calls.push(["thunder", gx + 0.5, y, gz + 0.5]);
  if (top > 0 && roll < IGNITE_CHANCE) calls.push(["ignite", gx, y - 1, gz]);
  return calls;
}
const none = run(null), empty = run([]);
check("no rod list at all and an empty rod list strike exactly the same", same(none.calls, empty.calls), JSON.stringify(none.calls));
check("no rods: the strike equals the copied pre-rod code, call for call (spot, flash, thunder, fire), at three random rolls", [0, 0.2, 0.9].every(roll => same(run(null, {roll}).calls, oldStrike(100.4, 100.4, roll))) && same(run([], {x: 40.2, z: 61.7}).calls, oldStrike(40.2, 61.7, 0)));
const plain = none.calls;
check("old behaviour: the bolt lands on the tallest block within 6 blocks and starts a fire (a world with no rods)", plain.some(c => c[0] === "bolt" && c[1][0] === 103.5 && c[1][1] === 34 && c[1][2] === 103.5) && plain.some(c => c[0] === "ignite"));
const guarded = run([{x: 103, y: 60, z: 103}]);
check("a rod in reach: the bolt lands on the rod tip", guarded.calls.some(c => c[0] === "bolt" && c[1][0] === 103.5 && c[1][1] === 61 && c[1][2] === 103.5));
check("a rod in reach: no fire at all, with the fire roll at its most likely", !guarded.calls.some(c => c[0] === "ignite"));
check("a rod strike: forks, sparks, a crack and thunder", guarded.calls.some(c => c[0] === "bolt" && c[3] > 3) && ["sparks", "sound", "thunder"].every(k => guarded.calls.some(c => c[0] === k)));
const lowRod = run([{x: 103, y: 30, z: 103}]);
check("a rod lower than the thing it would guard covers nothing: the old strike", same(lowRod.calls, plain), JSON.stringify(lowRod.calls));
const farRod = run([{x: 160, y: 90, z: 100}]);
check("a rod out of reach: the old strike", same(farRod.calls, plain));
const field = run([{x: 103, y: 60, z: 103}, {x: 110, y: 60, z: 103}, {x: 117, y: 60, z: 103}]);
check("a rod field: the other rods are queued for later strokes", field.queued.length === 2 && field.queued.every(q => q.left > 0));
const followed = run([{x: 103, y: 60, z: 103}, {x: 110, y: 60, z: 103}], {aimed: {x: 103, y: 60, z: 103}, follow: true});
check("a later stroke of a field starts no further field", followed.queued.length === 0 && followed.calls.some(c => c[0] === "bolt"));
const aimedStrike = run([{x: 103, y: 60, z: 103}], {aimed: {x: 103, y: 60, z: 103}});
check("a strike aimed at a rod lands on that rod", aimedStrike.calls.some(c => c[0] === "bolt" && c[1][1] === 61) && !aimedStrike.calls.some(c => c[0] === "ignite"));
check("onRod puts the strike on the tip block's top face", same(onRod({x: 1, y: 9, z: 2}), {x: 1, y: 10, z: 2, rod: {x: 1, y: 9, z: 2}, fire: false}));

// ---- the blocks and items
const def = blocks[ID.lightning_rod], pole = blocks[ID.rod_pole];
check("the Lightning Rod is a thin box block marked as a rod; the pole is not", def.lightningRod === true && def.shape === "box" && !pole.lightningRod);
check("both rod blocks have items and recipes", !!ITEM.lightning_rod && !!ITEM.rod_pole && recipes.some(r => r.out === "lightning_rod") && recipes.some(r => r.out === "rod_pole"));
check("the rod model uses existing tiles only (every box face has a layer)", def.boxes.every(b => b[6].every(t => Number.isInteger(t) && t > 0)) && pole.boxes.every(b => b[6].every(t => Number.isInteger(t) && t > 0)));

console.log(failed ? `${failed} FAILED` : "all lightning rod checks passed");
process.exit(failed ? 1 : 0);
