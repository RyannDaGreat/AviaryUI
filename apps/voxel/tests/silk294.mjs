// Checks of the Silk Warren (deep/biomes/silk_warren.js, silk_geom.js, silk_blocks.js, silk_watch.js, bestiary/underground/spiders.js).
//  - the pure helpers of the geometry and of the spiders (the examples of their docs, run);
//  - crawling: a spider goes from the floor up a wall and over the roof to a point, and falls when it touches nothing;
//  - the web's tremor, and the egg sac that hatches;
//  - the blocks, the creature kinds and the matron's numbers.
// Run: node tests/silk294.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {KINDS} from "../src/game/mobs.js";
import {TABLES} from "../src/game/loot.js";
import {caverShares, caveFloorRoof, SILK_WARREN} from "../src/game/deep/biomes/silk_warren.js";
import {domeCell, DOME, angleGap} from "../src/game/deep/biomes/silk_geom.js";
import {SilkWatch, bodyCells, TREMOR_EVERY} from "../src/game/deep/biomes/silk_watch.js";
import {pickSurface, turnOnto, tangent, rollFor, clingPose, poseOffset, threadLength, crawl, spiderAi, dropperAi, DROPPER, spiderParts, CLING_DIRS, SPIDER} from "../src/game/bestiary/underground/spiders.js";
import {KEEPER} from "../src/game/bestiary/underground/lairs.js";
import {isDeclared} from "../src/game/universe/profiles.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

/* ---------- pure helpers ---------- */
check("pickSurface: stays on its own surface, else the floor first, else none",
  pickSurface([true, true, false, false, false, false], 1) === 1 && pickSurface([true, false, false, false, false, false], -1) === 0 && pickSurface([false, false, false, true, false, false], 1) === 3 && pickSurface(Array(6).fill(false), 0) === -1);
check("turnOnto: a wall ahead of a spider on the floor", turnOnto([true, false, true, false, false, false], 0, [1, 0, 0]) === 2 && turnOnto([true, false, false, false, false, false], 0, [1, 0, 0]) === -1);
check("tangent removes the part along the surface", same(tangent([3, 4, 0], [0, -1, 0]).map(v => v + 0), [3, 0, 0]) && same(tangent([0, 0, 5], [0, 1, 0]), [0, 0, 5]));
check("rollFor: floor 0, roof PI, wall a quarter turn", rollFor([0, -1, 0], 0) === 0 && near(rollFor([0, 1, 0], 0), Math.PI) && near(rollFor([1, 0, 0], 0), Math.PI / 2));
check("clingPose: a wall ahead pitches the nose up, the roof rolls", near(clingPose([0, 0, -1], 0).pitch, Math.PI / 2) && near(clingPose([0, 1, 0], 0).roll, Math.PI));
check("poseOffset: flipped on the roof the feet go up by the height; on the floor no move", near(poseOffset({pitch: 0, roll: Math.PI}, 0, 1)[1], 1) && same(poseOffset({pitch: 0, roll: 0}, 0, 1), [0, 0, 0]));
check("threadLength is never negative", threadLength(30, 27.5) === 2.5 && threadLength(30, 31) === 0);
check("bodyCells: feet, middle, head", same(bodyCells({x: 1.5, y: 10, z: 2.5, h: 1.8}), [[1, 10, 2], [1, 11, 2]]));
check("caverShares: none at the rim, whole inside, the arena round the heart", caverShares(0, 100).cavern === 0 && caverShares(66, 100).cavern === 1 && caverShares(66, 5).arena === 1 && caverShares(66, 100).arena === 0);
check("caveFloorRoof: a lump-free cavern and the dais", same(caveFloorRoof({cavern: 1, arena: 1}, 20, 1, 1), {floor: -10, roof: 47}) && caveFloorRoof({cavern: 1, arena: 1}, 0, 0, 0).floor === -8);
check("angleGap wraps", near(angleGap(0.1, 2 * Math.PI - 0.1), 0.2));
check("the dome has a shell, and its centre is empty", domeCell(0, DOME.radius, 0) === "cable" && domeCell(0, 3, 0) === null && domeCell(DOME.radius, -3, 0) === null);

/* ---------- crawling on a fake world ---------- */
/** A room: rock under y 0, a wall from x 6, a roof from y 15, open air else. */
const room = {getBlock: (x, y, z) => y < 0 || x >= 6 || y >= 15 ? ID.stone : 0};
let clock = {t: 0};
/** One AI step for a body, as mobs.js `think` gives it. */
const step = (m, goal, speed, dt = 1 / 30) => crawl({m, dt, mobs: {world: room, time: clock.t += dt}, face: () => {}}, goal, speed);
const spider = (x, y, z) => ({body: {x, y, z, w: 1.2, h: 0.8, vx: 0, vy: 0, vz: 0, onGround: false}, bst: {}, yaw: 0, state: "idle", speedNow: 0});
const run = (m, goal, speed, n) => { for (let i = 0; i < n; i++) step(m, goal, speed); return m; };
const flat = run(spider(2, 0, 0), [-3, 0, 0], 3, 120);
check("a spider on the floor walks to a point on the floor and stays on it", flat.body.x < -2.5 && near(flat.body.y, 0, 0.1) && flat.bst.cling === 0, `x ${flat.body.x.toFixed(2)} y ${flat.body.y.toFixed(2)}`);
const wall = run(spider(2, 0, 0), [5.4, 10, 0], 3, 300);
check("it climbs the wall to a point high on it", wall.body.y > 8.5 && wall.body.x > 4.5 && wall.bst.cling === 2, `x ${wall.body.x.toFixed(2)} y ${wall.body.y.toFixed(2)} cling ${wall.bst.cling}`);
const roof = run(spider(2, 0, 0), [0, 14.2, 0], 3, 900);
check("it climbs the wall and goes on over the roof to a point under it", roof.body.y > 13.5 && Math.abs(roof.body.x) < 1.5 && roof.bst.cling === 1, `x ${roof.body.x.toFixed(2)} y ${roof.body.y.toFixed(2)} cling ${roof.bst.cling}`);
const fall = run(spider(2, 7, 0), null, 0, 30);
check("a spider that touches nothing falls", fall.body.y < 6.5, `y ${fall.body.y.toFixed(2)}`);
check("every cling direction is a unit axis", CLING_DIRS.every(d => d.reduce((s, v) => s + v * v, 0) === 1));

/* ---------- the thread spider ---------- */
{
  const m = {...spider(0, 11, 0), age: 0, id: 1, kind: "thread_spider", health: 14, def: {health: 14}, cooldown: 0, timer: 0, provoked: 0, tell: 0, body: {x: 0, y: 11, z: 0, w: 0.9, h: 0.6, vx: 0, vy: 0, vz: 0, onGround: false}}, hurt = [], states = new Set();
  const player = {x: 1.5, y: 1, z: 0, w: 0.6, dead: false};
  const mobs = {world: room, time: 0, hooks: {sound: () => {}, hurtPlayer: (d) => hurt.push(d), particles: {burst: () => {}}}};
  for (let i = 0; i < 900; i++) {
    mobs.time += 1 / 30; m.age += 1 / 30; m.timer -= 1 / 30;
    const dist = Math.hypot(player.x - m.body.x, player.z - m.body.z);
    dropperAi({m, mobs, dt: 1 / 30, toP: Math.atan2(-(player.x - m.body.x), -(player.z - m.body.z)), dist, ctx: {player}, face: () => {}});
    states.add(m.state);
  }
  check("a thread spider drops on you, bites once per drop, and climbs back to its hang", ["hang", "drop", "hold", "climb"].every(s => states.has(s)) && hurt.length >= 1 && hurt.length <= 3 && m.body.y > 10, `states ${[...states]} bites ${hurt.length} y ${m.body.y.toFixed(2)}`);
}

/* ---------- the giant spider ---------- */
{
  const mk = () => ({...spider(0, 0, 0), age: 0, id: 2, kind: "giant_spider", health: 26, def: {health: 26}, cooldown: 0, timer: 0, provoked: 0, tell: 0, state: "idle", body: {x: 0, y: 0, z: 0, w: 1.2, h: 0.8, vx: 0, vy: 0, vz: 0, onGround: true}});
  const m = mk(), hurt = [], states = new Set(), player = {x: -6, y: 0, z: 0, w: 0.6, dead: false};
  const mobs = {world: room, time: 0, silkAlarm: null, hooks: {sound: () => {}, hurtPlayer: d => hurt.push(d), particles: {burst: () => {}}}};
  for (let i = 0; i < 600; i++) {
    mobs.time += 1 / 30; m.age += 1 / 30; m.timer -= 1 / 30; m.cooldown -= 1 / 30;
    const dist = Math.hypot(player.x - m.body.x, player.z - m.body.z);
    spiderAi({m, mobs, dt: 1 / 30, toP: Math.atan2(-(player.x - m.body.x), -(player.z - m.body.z)), dist, ctx: {player}, face: () => {}}, SPIDER.giant_spider, "giant_spider");
    states.add(m.state);
  }
  check("a giant spider closes in, leaps and bites, and runs up the wall after", ["chase", "ltell", "leap", "flee"].every(s => states.has(s)) && hurt.length >= 1, `states ${[...states]} hits ${hurt.length}`);
  const s2 = mk(), far = {x: 5, y: 0, z: 0}, alarmed = {...mobs, silkAlarm: {x: -9, y: 0, z: 0, until: 99}};
  for (let i = 0; i < 400; i++) { alarmed.time += 1 / 30; s2.age += 1 / 30; spiderAi({m: s2, mobs: alarmed, dt: 1 / 30, toP: 0, dist: 99, ctx: {player: {...far, x: 400, dead: false}}, face: () => {}}, SPIDER.giant_spider, "giant_spider"); }
  check("with nobody in sight, a spider crawls toward the tremor of a web", s2.body.x < -6, `x ${s2.body.x.toFixed(2)}`);
}

/* ---------- the web's tremor and the egg sac ---------- */
/** A game with a world of one block id at one cell, enough for SilkWatch. */
function fakeGame(at, id) {
  const log = {sounds: [], spawned: [], set: [], said: [], shakes: 0};
  const g = {
    world: {getBlock: (x, y, z) => x === at[0] && y === at[1] && z === at[2] ? id : 0},
    mobs: {time: 100, silkAlarm: null, spawn: (kind, x, y, z, extra) => { const m = {kind, x, y, z, extra}; log.spawned.push(m); return m; }},
    sim: {set: (x, y, z, v) => log.set.push([x, y, z, v])}, particles: {burst: () => {}},
    sound: name => log.sounds.push(name), say: t => log.said.push(t), shakeView: () => { log.shakes++; },
  };
  return {g, log};
}
const body = {x: 5.5, y: 3, z: 5.5, h: 1.8};
{
  const {g, log} = fakeGame([5, 3, 5], ID.silk_sheet_y), w = new SilkWatch(g);
  w.update(0.016, body);
  check("touching silk twangs, shakes, tells the world once and alarms the spiders", log.sounds.includes("ug_web_twang") && log.shakes === 1 && log.said.length === 1 && g.mobs.silkAlarm?.until > g.mobs.time, JSON.stringify(g.mobs.silkAlarm));
  w.update(0.5, body);
  check("staying in the silk does not twang again before TREMOR_EVERY", log.sounds.filter(s => s === "ug_web_twang").length === 1);
  w.update(TREMOR_EVERY, body);
  check("it twangs again after TREMOR_EVERY", log.sounds.filter(s => s === "ug_web_twang").length === 2 && log.said.length === 1);
  w.update(0.1, {...body, y: 30});
  check("leaving the silk ends it", w.inSilk === false);
}
{
  const {g, log} = fakeGame([5, 3, 5], ID.egg_sac), w = new SilkWatch(g);
  w.update(0.016, body);
  check("an egg sac under the body hatches: removed, three angry spiderlings", log.spawned.length === 3 && log.spawned.every(s => s.kind === "spiderling") && same(log.set, [[5, 3, 5, 0]]) && log.sounds.includes("ug_egg_burst"));
  const again = fakeGame([5, 3, 5], ID.egg_sac);
  new SilkWatch(again.g).onBreak(blocks[ID.egg_sac], 5, 3, 5);
  check("a broken egg sac hatches without removing the block twice", again.log.spawned.length === 3 && again.log.set.length === 0);
}

/* ---------- blocks, kinds, numbers ---------- */
check("the silk blocks cut fast with a sword (cutBy)", ["silk_sheet_y", "silk_sheet_x", "silk_sheet_z", "silk_cable", "silk_cocoon", "silk_victim"].every(k => blocks[ID[k]].cutBy === "weapon"));
check("sheets slow and are walk-through; the cable climbs", blocks[ID.silk_sheet_y].slow < 1 && !blocks[ID.silk_sheet_y].solid && blocks[ID.silk_cable].climb);
check("the cocoons are containers with loot tables that exist", TABLES[blocks[ID.silk_cocoon].loot] && TABLES[blocks[ID.silk_victim].loot]);
check("the egg sac names a kind that exists", KINDS[blocks[ID.egg_sac].hatch.kind]);
check("the three spiders exist and are declared", ["spiderling", "giant_spider", "thread_spider"].every(k => KINDS[k] && isDeclared(`creature:${k}`)));
check("the biome's spawn rows name kinds that exist", SILK_WARREN.spawns.every(([k]) => KINDS[k]));
check("the matron is big: a body wider than 3 blocks, the number of a spit, the call of her young", KINDS.silk_matron.size[0] >= 3 && KEEPER.silk_matron.spit.damage > 0 && KEEPER.silk_matron.adds[0] === "spiderling" && KEEPER.silk_matron.call === "ug_matron_screech");
check("a spider model has eight legs with two segments each", spiderParts(1, {body: "#000", mark: "#fff", leg: "#111"}).filter(p => /^(leg|shin)\d$/.test(p.name)).length === 16);
check("only the giant spider leaps", SPIDER.giant_spider.leap && !SPIDER.spiderling.leap);

console.log(failed ? `${failed} checks FAILED` : "all Silk Warren checks passed");
process.exit(failed ? 1 : 0);
