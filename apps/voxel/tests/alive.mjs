// Living-world checks that need no browser (agents/plans/alive.md): the memory store and its save round trip, village deaths that stay.
// Usage: node apps/voxel/tests/alive.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {Memory} from "../src/game/alive/memory.js";
import {Alive} from "../src/game/alive/runtime.js";
import {toSaveObject, fromSaveObject} from "../src/game/save.js";
import {dayPhase, sinceDaily, WORK_START, WORK_END, EVENING_ROUND, MORNING_ROUND} from "../src/game/alive/dayphase.js";
import {People, farmerSteps, farmerAt, lampRound, litUpTo} from "../src/game/finds/people.js";
import {landY, isUnderground} from "../src/game/alive/height.js";
import {decide} from "../src/game/music/rules.js";
import {createTerrain} from "../src/game/terrain.js";
import {Soundscape} from "../src/game/sound/index.js";
import {NearGrid} from "../src/game/alive/near.js";
import {hearDelay, rowsByKind, REACTIONS} from "../src/game/alive/reactions.js";
import {GOAL, GOAL_HOLD} from "../src/game/alive/drives.js";
import {updateShelter} from "../src/game/weather/gameplay.js";
import {createOcclusion, OCCLUSION_BUDGET_MS} from "../src/game/sound/occlusion.js";
import {buildTables} from "../src/game/sound/materials.js";
import {shoreSpots, bedSpot} from "../src/game/alive/routines.js";
import {SURFACE} from "../src/game/weather/heightmap.js";
import {NATURAL, plansOverlapping} from "../src/game/structures.js";
import {densityClass, keepsPlan, DENSITY_CELL} from "../src/game/structures/density.js";
import {placeScaleAt, placeFogAround, PlaceFog} from "../src/game/alive/placefog.js";
import {gnomeName, fearAt, tendVillages, GRAVE_DAYS, HEAL_DAYS} from "../src/game/alive/villages.js";
import {isPerch, perchSpots, perchTarget} from "../src/game/alive/perch.js";
import {newHunt, hungry, eatSpot} from "../src/game/alive/hunt.js";
import {cullKey, cullLeft, spawnShare, HUNTED_OUT, RECOVER_DAYS} from "../src/game/alive/herds.js";
import {voicePitch, callSpacing, birdShare, answererOf, HUSH_SECONDS, RETURN_SECONDS} from "../src/game/alive/voice.js";
import {FarSounds, roadTowns, clockPassed, nearestTowns, BELL_TIMES, BELL_STROKES, TOWN_BELL_RANGE, CARAVAN_BELL_RANGE} from "../src/game/alive/farsounds.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const realRandom = Math.random;
/** Near-pure function (advances its own state). A seeded uniform [0, 1) source (mulberry32), so chases and calls play the same on every run. */
const seeded = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** A flat world: stone below y 0, air above, full sky light. */
const flat = {minY: -64, seed: "penguin", terrain: {}, getBlock: (x, y) => (y < 0 ? ID.stone : 0), getLight: () => ({sky: 15, block: 0}), topY: () => -1, column: () => null, raycast: () => null};
const hooks = () => ({sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, say: () => {}});
/** The parts of a stand-in game Alive reads besides the creatures and the clock: a scene, a player far off, the world and a block setter. */
const aliveParts = world => ({renderer: {scene: new THREE.Scene()}, player: {body: {x: -40, y: 0, z: 0}}, world, sim: {set: (x, y, z, id) => world.setBlock?.(x, y, z, id)}, settings: {}});
/** A stand-in game: what Alive reads. */
const fakeGame = (day = 3, tod = 0.4) => ({mobs: new Mobs(new THREE.Scene(), flat, hooks()), ...aliveParts(flat), shops: {civic: {onDeath() {}}, folk: {onDeath() {}}}, finds: {day, people: {lightAt: () => 1}}, timeOfDay: tod});

/* ---------- the memory store ---------- */
{
  const mem = new Memory();
  mem.record("killed", "gnome:1,2,3", 2.5, {what: "gnome"});
  const d = mem.record("killed", "gnome:1,2,3", 4.25);
  check("deeds merge per (kind, place): one record, counted", mem.deeds.size === 1 && d.n === 2 && d.day === 4.25 && d.what === "gnome");
  const back = new Memory(JSON.parse(JSON.stringify(mem.toJSON())));
  check("memory survives JSON", back.deed("killed", "gnome:1,2,3")?.n === 2);
  let threw = false; try { new Memory({v: 999}); } catch { threw = true; }
  check("a memory from a newer format is refused", threw);
}

/* ---------- D0.2: a killed village gnome stays dead after a reload ---------- */
{
  const g = fakeGame();
  g.alive = new Alive(g, null);
  g.mobs.addSpawnPoints([{kind: "gnome", x: 4, y: 0, z: 4}]);
  const ctx = {player: {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.4, day: 1, lamp: 0, heldKey: null, spawning: false};
  g.mobs.spawnPointsNear(ctx);
  const gnome = g.mobs.list.find(m => m.spawnKey);
  check("the spawn point made a gnome", !!gnome);
  g.mobs.kill(gnome);
  const file = JSON.parse(JSON.stringify(toSaveObject({name: "t", seed: "penguin", edits: new Map(), memory: g.alive.toJSON()})));
  const spec = fromSaveObject(file);
  const g2 = fakeGame();
  g2.alive = new Alive(g2, spec.memory);
  g2.mobs.addSpawnPoints([{kind: "gnome", x: 4, y: 0, z: 4}]);
  g2.mobs.spawnPointsNear(ctx);
  check("after save and reload the spawn point stays empty", g2.mobs.list.length === 0, `${g2.mobs.list.length} creatures`);
  check("the deed has the place and the world day", spec.memory.deeds[0].place === gnome.spawnKey && spec.memory.deeds[0].day === 3.4);
}

/* ---------- D0.3: farmers keep hours, lamplighters walk at dusk and dawn ---------- */
{
  const DAY_S = 720;
  check("day phases", dayPhase(0.25) === "day" && dayPhase(0.48) === "dusk" && dayPhase(0.75) === "night" && dayPhase(0.99) === "dawn" && dayPhase(0.01) === "dawn");
  check("sinceDaily wraps past midnight", Math.round(sinceDaily(0.01, 0.95, 100, 1000)) === 60 && sinceDaily(0.125, 0.25, 200, 1000) === null && sinceDaily(0.375, 0.25, 200, 1000) === 125);
  const steps = farmerSteps({home: [0, 0], stack: [9, 0], crops: [[3, 5, 0, 7], [4, 5, 0, 7], [5, 5, 2, 7], [6, 5, 3, 7]]});
  check("a farmer is indoors at night (0.7)", farmerAt(steps, 0.7, DAY_S) === null);
  check("a farmer works the field at 0.1", farmerAt(steps, 0.1, DAY_S)?.step >= 0);
  check("the shift starts at home", farmerAt(steps, WORK_START, DAY_S).x === 0 && farmerAt(steps, WORK_START, DAY_S).z === 0);
  const home = farmerAt(steps, WORK_END + 0.002, DAY_S);
  check("after the shift the farmer walks home", home?.step === -1 && home.moving);
  let hours = 0; for (let t = 0; t < 1; t += 0.001) if (farmerAt(steps, t, DAY_S)) hours++;
  check("farmers are out less than half the day", hours < 500, `${hours / 10} %`);
  check("lamplighter at home at noon", lampRound(200, 0.25, DAY_S, 1.9, 20) === null);
  check("lamplighter on the road at dusk", lampRound(200, EVENING_ROUND + 0.02, DAY_S, 1.9, 20)?.dir === 1);
  check("lamplighter on the road at dawn", lampRound(200, MORNING_ROUND + 0.02, DAY_S, 1.9, 20) !== null);
  // the People manager: at night no farmer is drawn, by day one is
  const crops = new Map();
  const world = {getLight: () => ({sky: 15, block: 0}), topY: () => 4, getBlock: (x, y, z) => crops.get(`${x},${y},${z}`) ?? 0, setBlock: (x, y, z, id) => crops.set(`${x},${y},${z}`, id)};
  const people = new People(new THREE.Scene(), world);
  people.addFarmer({x: 0, y: 5, z: 0, home: [0, 0], stack: [9, 0], crops: [[3, 5, 0, 7], [4, 5, 0, 7]]}, "0,0");
  people.update(0.05, (10 + 0.7) * DAY_S, {x: 0, z: 0}, 1, DAY_S);
  check("People: no farmer drawn at 0.7", people.stats.drawn === 0);
  people.update(0.05, (11 + 0.1) * DAY_S, {x: 0, z: 0}, 0, DAY_S);
  check("People: the farmer is out at 0.1", people.stats.drawn === 1);
}

/* ---------- D0.4: music and ambience heights from the place ---------- */
{
  const terrain = createTerrain("penguin"), world = {terrain, topY: () => { throw new Error("topY: the sample terrain has surfaceY"); }};
  let sky = 0, high = 0;
  for (let i = 0; i < 2000; i++) {
    const x = Math.round(Math.sin(i * 12.9898) * 3000), z = Math.round(Math.sin(i * 78.233) * 3000), land = landY(world, x, z);
    if (land >= 84) high++;
    const scene = {is: {}, y: land + 1, land, above: 1, underground: false, deep: false, rain: 0, outdoors: 1, region: "meadow"};
    if (decide(scene).theme === "sky") sky++;
  }
  check("2000 standing spots: never 'High in the sky' on the ground", sky === 0, `${high} of them stand above the old y 84`);
  check("a dark cave above y 60 inside a mountain is underground", isUnderground(0, 90, 140));
  check("a dark room on the surface is not underground", !isUnderground(2, 61, 60));
}

/* ---------- D0.5: fish, butterflies and fireflies borrow no voices ---------- */
{
  const played = [];
  const pond = {...flat, getBlock: (x, y, z) => (y < -4 ? ID.stone : y < 0 ? ID.water_8 : 0), topY: () => -1};
  const mobs = new Mobs(new THREE.Scene(), pond, {...hooks(), sound: (name, x, y, z) => played.push(name)});
  for (let i = 0; i < 4; i++) { mobs.spawn("fish", i, -2, 0, {group: 1}); mobs.spawn("butterfly", i, 1.5, 3, {group: 2}); }
  const ctx = {player: {x: 0, y: 0, z: 1, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: false};
  for (let t = 0; t < 120; t += 0.05) mobs.update(0.05, ctx);
  for (const m of [...mobs.list]) mobs.hurt(m, 99, 0, 0);
  const borrowed = played.filter(n => n === "mob_puddlehop_hop" || n === "mob_glowmoth_flutter").length;
  const own = played.filter(n => n !== null); // only the cry of a hit and of a death, from their own families (bestiary/voices.js): fish splat, butterflies buzz; they call out in no other way
  check("120 s near fish and butterflies and killing them: no borrowed sounds, only their own hurt and death cries", borrowed === 0 && own.every(n => /^cv_(splat|buzz)_(hurt|die)$/.test(n)) && own.length === 8, `${played.length} calls, ${borrowed} borrowed, own: ${[...new Set(own)].join(",")}`);
}

/* ---------- D0.6: the summit gust follows the weather's wind ---------- */
{
  const self = wind => ({g: {audio: {internals: {rand: Math.random, listener: {x: 0, y: 120, z: 0}}, play: () => {}}, weather: {wind: {strength: wind}}},
    facts: () => ({underwater: false, y: 120}), env: {description: {sky: 1}}});
  const gusts = wind => Soundscape.prototype.makeEvents.call(self(wind)).gusts.rate();
  check("calm weather on a summit: no gust whoosh", gusts(0.12) === 0);
  check("a gale on a summit: gusts at the full rate", gusts(0.9) === 5, `${gusts(0.9)} per minute`);
}

/* ---------- D0.7: creature lights build nothing per call ---------- */
{
  const mobs = new Mobs(new THREE.Scene(), flat, hooks());
  for (let i = 0; i < 40; i++) mobs.spawn(i % 3 ? "glowmoth" : "sheep", Math.sin(i * 1.7) * 30, 2, Math.cos(i * 2.3) * 30);
  const naive = (near, k) => mobs.list.filter(m => m.def.light).map(m => ({m, d: Math.hypot(m.body.x - near[0], m.body.z - near[2])})).sort((a, b) => a.d - b.d).slice(0, k).map(({m}) => [m.body.x, m.body.y + 0.3, m.body.z, m.def.light]);
  let same = true;
  for (const [near, k] of [[[0, 0, 0], 8], [[10, 0, -5], 3], [[0, 0, 0], 100], [[50, 0, 50], 1]]) same &&= JSON.stringify(mobs.lights(near, k)) === JSON.stringify(naive(near, k));
  check("lights(): the same nearest lights as the old sort", same);
  const a = mobs.lights([0, 0, 0], 8), a0 = a[0], b = mobs.lights([5, 0, 5], 8);
  check("lights(): the list and its entries are reused", a === b && b.includes(a0));
}

/* ---------- A1: who is near whom ---------- */
{
  const things = Array.from({length: 300}, (_, i) => ({id: i, body: {x: Math.sin(i * 12.9898) * 60, z: Math.cos(i * 78.233) * 60}}));
  const grid = new NearGrid();
  grid.rebuild(things);
  const even = t => t.id % 2 === 0, d = (t, x, z) => Math.hypot(t.body.x - x, t.body.z - z);
  let same = true;
  for (const [x, z, r] of [[0, 0, 5], [10, -7, 12], [-55, 40, 20], [3, 3, 0.5], [0, 0, 200]]) {
    const pool = things.filter(t => even(t) && d(t, x, z) <= r).sort((a, b) => d(a, x, z) - d(b, x, z));
    const self = pool[0];
    const rest = pool.filter(t => t !== self);
    same &&= grid.nearest(x, z, r, even, self) === (rest[0] ?? null) && grid.count(x, z, r, even) === pool.length;
  }
  check("the grid finds the same nearest and counts as a full scan", same);
  things[0].body.x = 500; grid.rebuild(things);
  check("a rebuild moves things to their new cell", grid.nearest(500, things[0].body.z, 1, () => true) === things[0]);
}

/* ---------- A2: the reaction table and hearing ---------- */
{
  check("hearing: a sound 343 blocks off lands a second later, plus the creature's own delay", hearDelay(7, 343).toFixed(2) === "1.16");
  const byKind = rowsByKind(REACTIONS);
  check("every herd kind has a row for hostiles it sees", ["sheep", "goat", "horse", "deer"].every(k => byKind.get(k).some(r => r.seen === "hostile")));
  const herd = () => {
    const mobs = new Mobs(new THREE.Scene(), flat, hooks()), group = mobs.nextGroup++;
    for (let i = 0; i < 6; i++) mobs.spawn("sheep", (i % 3) * 1.3, 0, Math.floor(i / 3) * 1.3, {group, home: [0, 0]});
    return mobs;
  };
  const ctx = {player: {x: -30, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: false}; // the player west of the herd, a hostile east: running from the player would mean running east
  const run = (mobs, seconds, every = () => {}) => { for (let s = 0; s < seconds * 60; s++) { mobs.update(1 / 60, ctx); every(); } };
  const sheep = mobs => mobs.list.filter(m => m.kind === "sheep");
  {
    const mobs = herd();
    mobs.spawn("mite", 8, 0, 0);
    const fled = new Set();
    run(mobs, 2, () => sheep(mobs).forEach(m => { if (m.fleeTimer > 0) fled.add(m); }));
    check("sheep flee a hostile 8 blocks off, the player far away", fled.size >= 2, `${fled.size} of 6 fled`);
    const away = sheep(mobs).filter(m => m.fleeFrom && m.body.x < 0).length;
    check("they run away from it, not from the player", away >= 2, `${away} ran west`);
  }
  {
    const mobs = herd();
    run(mobs, 0.2);
    mobs.hearSound("explosion", 10, 0, 0);
    const heard = new Set();
    run(mobs, 1.2, () => sheep(mobs).forEach(m => { if (m.fleeTimer > 0 || m.look) heard.add(m); }));
    check("an explosion 10 blocks off: the herd reacts within a second and a bit", heard.size >= 5, `${heard.size} of 6`);
    const quiet = herd();
    quiet.hearSound("mob_sheep_idle", 2, 0, 0);
    run(quiet, 1.2);
    check("a quiet sound goes on no bus", quiet.hearing.events.length === 0 && sheep(quiet).every(m => m.fleeTimer <= 0));
  }
}

/* ---------- A3: one goal owner ---------- */
{
  const mobs = new Mobs(new THREE.Scene(), flat, hooks());
  const sheep = mobs.spawn("sheep", 0, 0, 0, {home: [0, 0]});
  const ctx = {player: {x: -40, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: false}; // far enough not to scare it, near enough that nothing despawns (mobs.js DESPAWN_DISTANCE 72)
  const changes = [];
  let mite = null;
  const script = [ // [time s, what happens]
    [1, () => { sheep.spots.shelter = [6, 6]; }], // rain: weather gives it a dry spot
    [2, () => { sheep.spots.bed = [-6, 4]; }], // dusk: a bed spot (plan B1); rain still wins
    ...Array.from({length: 10}, (_, i) => [3 + i * 0.3, () => { sheep.spots.shelter = i % 2 ? [6, 6] : null; }]), // rain at the threshold: the spot comes and goes
    [6.5, () => { sheep.spots.shelter = [6, 6]; mite = mobs.spawn("mite", sheep.body.x + 7, 0, sheep.body.z); }], // a hostile comes close
    [8, () => { mobs.remove(mite); }],
    [14, () => { sheep.spots.shelter = null; }], // the rain is over: to bed
  ];
  for (let s = 0, t = 0; s < 45 * 60; s++, t = s / 60) { // long enough to walk back from wherever it fled
    while (script.length && script[0][0] <= t) script.shift()[1]();
    mobs.update(1 / 60, ctx);
    if (sheep.goal !== (changes.at(-1)?.goal ?? GOAL.wander)) changes.push({t, goal: sheep.goal});
  }
  const names = changes.map(c => Object.keys(GOAL).find(k => GOAL[k] === c.goal));
  check("the goal follows the priorities: shelter, flee, shelter, bed", names.join(" ") === "shelter flee shelter bed", names.join(" "));
  const flips = changes.filter((c, i) => i >= 2 && c.goal === changes[i - 2].goal && c.t - changes[i - 2].t < GOAL_HOLD);
  check("never back and forth within a second", flips.length === 0, JSON.stringify(changes.map(c => [+c.t.toFixed(2), c.goal])));
  check("in bed it waits at the bed spot", Math.hypot(sheep.body.x + 6, sheep.body.z - 4) < 3, `${sheep.body.x.toFixed(1)}, ${sheep.body.z.toFixed(1)}`);
  check("its home is never overwritten", sheep.home[0] === 0 && sheep.home[1] === 0);
  updateShelter({world: flat, weather: {heightmap: null}, player: {body: {x: 0, z: 0}}, mobs}, false);
  check("dry weather takes the shelter spot away", sheep.spots.shelter === null);
}

/* ---------- D1: occlusion budget rails ---------- */
{
  const WALL = [3, 4], HIGH = 6, CALL_PERIOD = 6 / 4, FRAMES = 1200; // a 2-block stone wall 6 high and 80 long; sheep call 4x as often as usual
  const get = (x, y, z) => (y < 0 ? ID.stone : x >= WALL[0] && x <= WALL[1] && y < HIGH && Math.abs(z) < 40 ? ID.stone : 0);
  const tables = buildTables(), pen = Array.from({length: 30}, (_, i) => [6 + (i % 6) * 1.1, 1, -8 + Math.floor(i / 6) * 3.3]), head = [0.5, 1.6, 0.5];
  const run = budgetMs => {
    const occ = createOcclusion(get, tables, {budgetMs}), ms = [];
    let rand = 7;
    for (let f = 0; f < FRAMES; f++) {
      occ.frame(); ms.push(occ.frameMs());
      for (const s of pen) {
        rand = (rand * 16807) % 2147483647;
        s[2] += (rand % 3 - 1) * 0.1; // they walk about the pen, so the cache misses often
        if (rand / 2147483647 < 1 / 60 / CALL_PERIOD) occ.occlude(s[0], s[1], s[2], ...head);
      }
      occ.occlude(9, 1, 0, ...head); // a looping emitter behind the wall asks every frame
    }
    ms.sort((a, b) => a - b);
    return {p50: ms[FRAMES >> 1], p99: ms[Math.floor(FRAMES * 0.99)], max: ms.at(-1), rays: occ.rays()};
  };
  const free = run(Infinity), railed = run(OCCLUSION_BUDGET_MS), f = v => v.toFixed(3);
  check("30 sheep behind a wall at 4x calls: occlusion stays under 0.2 ms a frame", railed.p99 <= OCCLUSION_BUDGET_MS,
    `p50 ${f(railed.p50)} p99 ${f(railed.p99)} max ${f(railed.max)} ms, ${railed.rays} rays (no rail: p99 ${f(free.p99)} max ${f(free.max)} ms, ${free.rays} rays)`);
  const door = (x, y, z) => (z >= 4 && z < 6 && y >= 0 && y < 2 ? 0 : get(x, y, z)), occ = createOcclusion(door, tables);
  check("a door in the wall beside the straight line is still found", occ.occlude(9, 1, 0.5, 0.5, 1.6, 0.5).detour);
}

/* ---------- B1: dusk for herds ---------- */
{
  const pondCol = (x, z) => (x >= 10 ? {top: 0, kind: 1} : {top: 1, kind: 0});
  check("shore spots: the land just west of the water, nearest first", JSON.stringify(shoreSpots(pondCol, 0, 0, 20, 2, 2, 1)) === "[[9.5,0.5],[9.5,-1.5]]");
  check("bed spots spiral around home", JSON.stringify(bedSpot([10, 20], 0)) === "[10,20]" && JSON.stringify(bedSpot([0, 0], 4).map(v => +v.toFixed(2))) === "[-2.36,-0.42]");
  const POND = [12, 22, -6, 6], inPond = (x, z) => x >= POND[0] && x <= POND[1] && z >= POND[2] && z <= POND[3];
  const world = {...flat, getBlock: (x, y, z) => (inPond(x, z) ? (y < -3 ? ID.stone : y < 0 ? ID.water_8 : 0) : y < 0 ? ID.stone : 0)};
  const columnAt = (x, z) => ({top: inPond(x, z) ? -1 : 0, kind: inPond(x, z) ? SURFACE.WATER : SURFACE.SOLID});
  const mobs = new Mobs(new THREE.Scene(), world, hooks()), groups = [];
  for (const [cx, cz] of [[-4, 0], [0, 14]]) { const group = mobs.nextGroup++; groups.push(group); for (let i = 0; i < 5; i++) mobs.spawn("sheep", cx + (i % 3) * 1.3, 0, cz + Math.floor(i / 3) * 1.3, {group, home: [cx, cz]}); }
  const game = {mobs, ...aliveParts(world), finds: {day: 2, people: {lightAt: () => 1}}, timeOfDay: 0.40, weather: {heightmap: {columnAt}}};
  const alive = new Alive(game, null);
  const ctx = {player: {x: -40, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.4, day: 2, lamp: 0, heldKey: null, spawning: false};
  const waterGap = b => Math.max(POND[0] - b.x, b.x - POND[1] - 1, POND[2] - b.z, b.z - POND[3] - 1, 0); // blocks to the pond's edge
  const step = () => { game.timeOfDay = ctx.timeOfDay = (game.timeOfDay + 1 / 60 / 720) % 1; mobs.update(1 / 60, ctx); alive.update(1 / 60); };
  const best = new Map(groups.map(g => [g, 0]));
  for (let s = 0; s < 60 * 60; s++) {
    step();
    for (const g of groups) { const herd = mobs.groups.get(g).mobs; best.set(g, Math.max(best.get(g), herd.filter(m => waterGap(m.body) <= 2).length / herd.length)); }
  }
  check("from 0.40, within 60 s half of each herd stands within 2 blocks of water", [...best.values()].every(v => v >= 0.5), [...best.values()].map(v => v.toFixed(2)).join(", "));
  while (game.timeOfDay < 0.62) step();
  const herds = groups.map(g => mobs.groups.get(g).mobs);
  const homeGap = herds.map(h => Math.max(...h.map(m => Math.hypot(m.body.x - m.home[0], m.body.z - m.home[1]))));
  check("at night the herds lie at home", herds.every(h => h.every(m => m.goal === GOAL.bed)) && homeGap.every(d => d < 5), homeGap.map(d => d.toFixed(1)).join(", "));
  while (game.timeOfDay > 0.5 || game.timeOfDay < 0.05) step();
  check("at dawn they are free again", herds.every(h => h.every(m => m.spots.bed === null)));
}

/* ---------- B2: the lamp clock, farmers in the rain ---------- */
{
  const DAY_S = 720;
  check("lamp clock: out by day, lit along the evening round, all night, out walking back at dawn",
    litUpTo(100, 0.25, DAY_S, 2, 10) === -1 && Math.round(litUpTo(100, 0.47 + 10 / DAY_S, DAY_S, 2, 10)) === 20 && litUpTo(100, 0.75, DAY_S, 2, 10) === 100 && Math.round(litUpTo(100, 0.95 + 10 / DAY_S, DAY_S, 2, 10)) === 80);
  const world = {getLight: () => ({sky: 15, block: 0}), topY: () => 4, minY: 0, getBlock: (x, y) => y <= 4 ? ID.grass : 0, /* flat grass up to y 4: lamps stand on the ground (footing.js groundTopY) */ setBlock: () => {}};
  const people = new People(new THREE.Scene(), world);
  people.addRoute({id: "r", pts: [[0, 0], [100, 0]], from: "a", to: "b"});
  const lamps = people.walkers.find(w => w.kind === "lamplighter").lamps, litAt = new Map();
  for (let t = 0.40; t < 0.60; t += 0.5 / DAY_S) {
    people.update(0.5, (5 + t) * DAY_S, {x: 50, z: 0}, 1, DAY_S);
    for (const l of lamps) if (l.lit && !litAt.has(l)) litAt.set(l, t);
  }
  const order = lamps.map(l => litAt.get(l));
  check("road lamps light one by one in road order, between 0.47 and 0.58 (he stops at each)", order.every((t, i) => t !== undefined && t >= 0.47 && t <= 0.58 && (i === 0 || t >= order[i - 1])), order.map(t => t?.toFixed(3)).join(" "));
  const lighter = people.walkers.find(w => w.kind === "lamplighter");
  people.update(0, (5 + 0.47) * DAY_S + 5.5, {x: 50, z: 0}, 1, DAY_S);
  check("at the first lamp he stands still, abeam of it, and the lamp is not lit before his pole touches it", !lighter.pos.moving && Math.abs(lighter.pos.x - lamps[0].x) < 0.01 && !lamps[0].lit);
  people.update(0, (5 + 0.47) * DAY_S + 7.4, {x: 50, z: 0}, 1, DAY_S);
  check("and lit once it has", lamps[0].lit && !lighter.pos.moving);
  check("a lit lamp is a light", people.lights([50, 5, 0]).length > 0);
  people.addFarmer({x: 0, y: 5, z: 0, home: [0, 0], stack: [9, 0], crops: [[3, 5, 0, 7], [4, 5, 0, 7]]}, "0,0");
  people.update(0.05, (11 + 0.1) * DAY_S, {x: 0, z: 0}, 0, DAY_S);
  const out = people.stats.drawn;
  for (let i = 0; i < 400; i++) people.update(0.05, (11 + 0.1) * DAY_S + i * 0.05, {x: 0, z: 0}, 0, DAY_S, true);
  check("forced rain: the farmer walks home and goes in", out > 0 && [...people.farmers.values()].every(f => !f.live), `${out} out before the rain`);
}

/* ---------- C1: dense and quiet country ---------- */
{
  check("density: the Old Lands are settled; roads are never thinned", densityClass(1234, 0, 0) === "settled" && keepsPlan(1234, "road", [9000, 9000, 9100, 9100], 30, 30));
  check("density: the doc example", [0, 1, 2, 3, 4, 5].map(i => densityClass(1234, 4096 + i * DENSITY_CELL, 4096)).join(" ") === "wild country country settled country country");
  // Wild land is never far from busy land: wild cells within 2 cells (1024 blocks) of country or settled land, over a 200 x 200 cell sample.
  const N = 200, cls = (i, j) => densityClass(4242, 20000 + i * DENSITY_CELL, 20000 + j * DENSITY_CELL);
  let wild = 0, near = 0;
  for (let i = 2; i < N - 2; i++) for (let j = 2; j < N - 2; j++) {
    if (cls(i, j) !== "wild") continue;
    wild++;
    let hit = false;
    for (let a = -2; a <= 2 && !hit; a++) for (let b = -2; b <= 2 && !hit; b++) hit = cls(i + a, j + b) !== "wild";
    if (hit) near++;
  }
  check("density: 99% of wild land lies within 1024 blocks of country or a town", near / wild >= 0.99, `${(100 * near / wild).toFixed(1)}% of ${wild} wild cells`);
  // Places per 256-block window in three 2 km squares (routes and the atlas's region shrines are not places; neither are the wild places: small marks that the quiet land holds on purpose, owner msg 293, so the crowding rule is about structures).
  const gen = createTerrain("penguin"), SIZE = 2048, WIN = 256, W = SIZE / WIN, ROUTES = ["road", "lshrine", "railline", "deepline", "wild"];
  const all = [], byClass = {settled: [], country: [], wild: []};
  for (const x0 of [3072, -7168, 20480]) {
    const windows = new Array(W * W).fill(0);
    for (const kind of NATURAL) {
      if (ROUTES.includes(kind.name)) continue;
      const seen = new Set();
      for (const p of plansOverlapping(gen, kind.name, [x0, x0, x0 + SIZE - 1, x0 + SIZE - 1])) {
        const key = p.rect.join(","), cx = (p.rect[0] + p.rect[2]) / 2 - x0, cz = (p.rect[1] + p.rect[3]) / 2 - x0;
        if (seen.has(key) || cx < 0 || cz < 0 || cx >= SIZE || cz >= SIZE) continue;
        seen.add(key);
        windows[Math.floor(cz / WIN) * W + Math.floor(cx / WIN)]++;
      }
    }
    windows.forEach((n, i) => { all.push(n); byClass[densityClass(gen.seed, x0 + (i % W + 0.5) * WIN, x0 + (Math.floor(i / W) + 0.5) * WIN)].push(n); });
  }
  const share = f => all.filter(f).length / all.length, mean = a => a.reduce((s, n) => s + n, 0) / a.length;
  check("density: at least a quarter of the land holds at most 1 place per 256 blocks", share(n => n <= 1) >= 0.25, `${(100 * share(n => n <= 1)).toFixed(0)}%`);
  check("density: busy land stays: some windows hold 8 or more places", share(n => n >= 8) >= 0.05, `${(100 * share(n => n >= 8)).toFixed(0)}%`);
  check("density: settled land holds at least 4x the places of wild land", mean(byClass.settled) >= 4 * mean(byClass.wild),
    Object.entries(byClass).map(([k, a]) => `${k} ${mean(a).toFixed(1)} (${a.length})`).join(", "));
}

/* ---------- C3: fog by place, thin over the peaks ---------- */
{
  check("place fog: full in the valley, gone on the peak", placeScaleAt(0.35, 60, 50) === 0.35 && placeScaleAt(0.35, 60, 80).toFixed(2) === "0.68" && placeScaleAt(0.35, 60, 120) === 1);
  const gen = createTerrain("penguin"), bog = placeFogAround(gen, 418, -1378), wood = placeFogAround(gen, -282, 680), flats = placeFogAround(gen, -239, 160);
  check("place fog: a bog closes in to under half, a wood to about two thirds, the flats stay open", bog.scale < 0.5 && wood.scale > 0.6 && wood.scale < 0.8 && flats.scale > 0.9,
    `bog ${bog.scale.toFixed(2)}, wood ${wood.scale.toFixed(2)}, flats ${flats.scale.toFixed(2)}`);
  check("place fog: the floor is the bog's own ground", Math.abs(bog.floor - gen.profile(418, -1378).h) < 4, `floor ${bog.floor.toFixed(1)}`);
  const pf = new PlaceFog();
  for (let i = 0; i < 400; i++) pf.update(0.05, gen, 418, -1378, true);
  const inBog = pf.renderArgs().placeFog?.scale;
  for (let i = 0; i < 800; i++) pf.update(0.05, gen, 418, -1378, false);
  check("place fog: eases in within 20 s, and the switch clears it", Math.abs(inBog - bog.scale) < 0.02 && !pf.renderArgs().placeFog, `${inBog?.toFixed(2)} in the bog`);
}

/* ---------- E2: villages remember ---------- */
{
  check("gnome names: the same after a reload, new for a newcomer", gnomeName("gnome:10,64,-3", 0) === gnomeName("gnome:10,64,-3", 0) && gnomeName("gnome:10,64,-3", 0) !== gnomeName("gnome:10,64,-3", 1), gnomeName("gnome:10,64,-3", 0));
  check("village fear: fades over the days, stays in its village", fearAt([{at: [0, 64, 0], day: 2}], [10, 0], 3.5) === 0.5 && fearAt([{at: [0, 64, 0], day: 2}], [100, 0], 2) === 0);
  const edits = new Map(), world = {...flat, topY: () => 0, getBlock: (x, y, z) => edits.get(`${x},${y},${z}`) ?? (y < 1 ? ID.stone : 0), setBlock: (x, y, z, id) => edits.set(`${x},${y},${z}`, id)};
  const g = {...fakeGame(5, 0.4), ...aliveParts(world)};
  g.finds.people = {lightAt: () => 1}; g.player.body = {x: 0, y: 1, z: 0}; // the player in the village
  g.alive = new Alive(g, null);
  g.mobs.addSpawnPoints([{kind: "gnome", x: 4, y: 1, z: 4}, {kind: "gnome", x: 14, y: 1, z: 4}]);
  const ctx = {player: {x: 0, y: 1, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.4, day: 1, lamp: 0, heldKey: null, spawning: false};
  const said = [];
  g.mobs.hooks.say = text => said.push(text);
  const tend = () => tendVillages(g, g.alive.memory, g.alive.worldDay());
  g.mobs.spawnPointsNear(ctx);
  tend();
  const [victim, other] = g.mobs.list;
  const firstName = victim.gnomeName;
  for (let s = 0; s < 30; s++) g.mobs.update(1 / 60, {...ctx, player: {...ctx.player, x: 4.5, z: 2.5}}); // step up to the first gnome
  check("village gnomes have names and say them with their hello", !!firstName && said.some(t => t.startsWith(firstName) || t.startsWith(other.gnomeName)), said.join("; "));
  g.mobs.kill(victim);
  tend();
  check("its neighbour is wary of you now", other.wary === true);
  g.finds.day = 5 + GRAVE_DAYS;
  tend();
  const grave = g.alive.memory.deedsOf("grave")[0], post = grave && grave.place.split(",").map(Number);
  check("a day later a stone post stands where it fell, remembered with its name", !!grave && edits.get(grave.place) === ID.stone_wall && grave.name === firstName && Math.abs(post[0] - Math.floor(victim.body.x)) <= 1, grave?.place);
  g.alive.graves.update(g.alive.memory, world, {x: 0, z: 0}, () => 1);
  check("the grave has a hat", g.alive.graves.hats.size === 1);
  g.mobs.spawnPointsNear(ctx);
  check("before the village heals, the spawn point stays empty", g.mobs.list.filter(m => m.spawnKey === victim.spawnKey && !m.removed).length === 0);
  g.finds.day = 5 + HEAL_DAYS;
  tend();
  check("the fear has faded", other.wary === false);
  g.mobs.spawnPointsNear(ctx);
  tend();
  const newcomer = g.mobs.list.find(m => m.spawnKey === victim.spawnKey && !m.removed);
  check("days later a newcomer with a new name moves in", !!newcomer && newcomer.gnomeName !== firstName, newcomer?.gnomeName);
  const file = JSON.parse(JSON.stringify(toSaveObject({name: "t", seed: "penguin", edits: new Map(), memory: g.alive.toJSON()})));
  const g2 = {...fakeGame(5 + HEAL_DAYS, 0.4), ...aliveParts(world)};
  g2.alive = new Alive(g2, fromSaveObject(file).memory);
  check("after a reload the healed spawn point is open and the grave is remembered", !g2.mobs.deadSpawnKeys.has(victim.spawnKey) && g2.alive.memory.deedsOf("grave").length === 1);
  g.alive.dispose();
}

/* ---------- A5: birds that land, peck, lift as a wave and roost ---------- */
{
  check("perches: leaves, fences, thatch, crops; not stone", isPerch(ID.oak_leaves) && isPerch(ID.crop_wheat) && !isPerch(ID.stone));
  const TREE = [8, 14, 8, 14], CANOPY = 6, inTree = (x, z) => x >= TREE[0] && x <= TREE[1] && z >= TREE[2] && z <= TREE[3];
  const world = {...flat, topY: (x, z) => (inTree(x, z) ? CANOPY : 0), getBlock: (x, y, z) => (y <= 0 ? ID.stone : inTree(x, z) && y === CANOPY ? ID.oak_leaves : 0)};
  check("perch spots: on the canopy top, nearest first", JSON.stringify(perchSpots(world.topY, world.getBlock, 10, 10, 14, 2, 2)) === "[[10.5,7,10.5,null,0],[10.5,7,8.5,null,0]]", JSON.stringify(perchSpots(world.topY, world.getBlock, 10, 10, 14, 2, 2)));
  let calls = 0;
  const mobs = new Mobs(new THREE.Scene(), world, {...hooks(), sound: () => { calls++; }}), group = mobs.nextGroup++;
  for (let i = 0; i < 5; i++) mobs.spawn("finch", 2 + i, 8, 2, {group, home: [4, 4]});
  const ctx = {player: {x: -40, y: 0, z: 4, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.2, day: 1, lamp: 0, heldKey: null, spawning: false};
  const birds = () => mobs.list.filter(m => m.kind === "finch" && !m.removed);
  let perched = 0, samples = 0;
  for (let s = 0; s < 60 * 180; s++) { mobs.update(1 / 60, ctx); if (s % 30 === 0) for (const m of birds()) { samples++; if (m.perched) perched++; } }
  check("over 3 daytime minutes finches sit at least 40% of the time", perched / samples >= 0.4, `${(100 * perched / samples).toFixed(0)}% of ${samples} samples, ${birds().length} birds`);
  ctx.player = {...ctx.player, x: birds()[0].body.x + 2, z: birds()[0].body.z + 2, y: birds()[0].body.y - 1.6}; // walk up to them
  for (let s = 0; s < 30; s++) mobs.update(1 / 60, ctx);
  check("someone coming near lifts the whole flock", birds().every(m => !m.perched), birds().map(m => m.perched).join(" "));
  ctx.player = {...ctx.player, x: -40, z: 4, y: 0};
  ctx.timeOfDay = 0.44; calls = 0;
  for (let s = 0; s < 60 * 60; s++) { ctx.timeOfDay += 0.06 / (60 * 60); mobs.update(1 / 60, ctx); }
  const roosting = birds().filter(m => m.perched && inTree(Math.floor(m.body.x), Math.floor(m.body.z)));
  check("by 0.50 the flock roosts in the tree, with a chorus", roosting.length >= 0.8 * birds().length && birds().length === 5 && calls >= 10, `${roosting.length} of ${birds().length} roost, ${calls} calls`);
  ctx.timeOfDay = 0.75;
  for (let s = 0; s < 60 * 30; s++) mobs.update(1 / 60, ctx);
  check("they stay the night", birds().length === 5 && birds().every(m => m.perched), `${birds().length} birds`);
  ctx.timeOfDay = 0.97;
  for (let s = 0; s < 60 * 10; s++) mobs.update(1 / 60, ctx);
  check("a dawn chorus lifts them", birds().every(m => !m.perched));
  const lone = mobs.spawn("finch", 4, 8, 4, {home: [4, 4]}); // landmarks/houseplan.js spawns finches with no group: they get the frozen NO_GROUP
  let threw = null;
  ctx.timeOfDay = 0.2;
  try { for (let s = 0; s < 60 * 120; s++) mobs.update(1 / 60, ctx); } catch (e) { threw = e; }
  check("a finch with no group (a frozen group record) flies and lands as a flock of one", !threw && lone.group === undefined, threw?.message ?? "");
  const frozen = Object.freeze({mobs: Object.freeze([]), bodies: Object.freeze([])});
  check("perchTarget never writes to the group record it is given", (perchTarget(mobs, lone, frozen, 0.2, false), Object.keys(frozen).join()) === "mobs,bodies");
}

/* ---------- A4: hunts ---------- */
{
  Math.random = seeded(4);
  check("hunger and the ring around a kill", !hungry(100, 250) && hungry(300, 250) && JSON.stringify(eatSpot(0, 0, 0, 2).map(v => +v.toFixed(2))) === "[1.2,0]");
  /** Command. A dog pack and a deer herd on flat land, the pack hungry; returns what happened over `seconds` (or until it is fed and full, with `untilFed`, then `after` seconds more). */
  const dogTrial = (seconds, untilFed = false, after = 0) => {
    const drops = [], mobs = new Mobs(new THREE.Scene(), flat, {...hooks(), drop: key => drops.push(key)});
    let kills = 0, ate = false, rested = false, killAt = -1;
    const kill = mobs.kill.bind(mobs);
    mobs.kill = (m, eaten) => { if (m.kind === "deer" && eaten) { kills++; if (killAt < 0) killAt = mobs.time; } kill(m, eaten); };
    const pack = mobs.nextGroup++, herd = mobs.nextGroup++;
    for (let i = 0; i < 3; i++) mobs.spawn("dog", i * 1.2, 0, 0, {group: pack, home: [0, 0]});
    for (let i = 0; i < 3; i++) mobs.spawn("deer", 18 + i * 1.3, 0, 2, {group: herd, home: [18, 2]});
    mobs.groups.get(pack).hunt = newHunt(0);
    const ctx = {player: {x: 0, y: 0, z: -25, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.2, day: 1, lamp: 0, heldKey: null, spawning: false};
    let fedPhase = null, stalkedAfter = false;
    const lead = mobs.list.find(m => m.kind === "dog");
    for (let s = 0, end = 60 * seconds; s < end; s++) {
      if (!lead.removed) { ctx.player.x = lead.body.x; ctx.player.z = lead.body.z - 25; } // the player watches from 25 blocks off, so a long chase does not run out of the creature range
      mobs.update(1 / 60, ctx);
      const phase = mobs.groups.get(pack)?.hunt.phase;
      if (untilFed && !fedPhase && rested && phase === "full") { fedPhase = phase; end = s + 60 * after; }
      if (fedPhase && phase !== "full") stalkedAfter = true;
      const dogs = mobs.list.filter(m => m.kind === "dog");
      if (dogs.some(m => m.eating)) ate = true;
      if (dogs.some(m => m.sitting) && drops.includes("bone")) rested = true;
    }
    return {kills, killAt, ate, rested, drops, fedPhase, stalkedAfter};
  };
  const trials = Array.from({length: 8}, () => dogTrial(90)); // a rush sometimes fails (the deer is about as fast): about 9 in 10 packs eat within 90 s
  check("a hungry pack catches a deer within 90 s (at least 5 of 8 tries)", trials.filter(t => t.kills > 0).length >= 5, trials.map(t => t.killAt.toFixed(0)).join(", "));
  const fed = dogTrial(300, true, 60);
  check("one deer, then the pack eats, leaves one bone, rests, and a minute later still does not hunt", fed.kills === 1 && fed.ate && fed.rested && fed.drops.join() === "bone" && fed.fedPhase && !fed.stalkedAfter, JSON.stringify(fed));

  Math.random = seeded(5); // the cat trial gets its own stream: it does not move when an earlier section draws more random numbers
  const FIELD = [4, 12, -4, 4], inField = (x, z) => x >= FIELD[0] && x <= FIELD[1] && z >= FIELD[2] && z <= FIELD[3];
  const field = {...flat, topY: (x, z) => (inField(x, z) ? 0 : -1), getBlock: (x, y, z) => (y < 0 ? ID.stone : y === 0 && inField(x, z) ? ID.crop_wheat : 0)};
  const mobs = new Mobs(new THREE.Scene(), field, hooks()), flock = mobs.nextGroup++;
  for (let i = 0; i < 6; i++) mobs.spawn("finch", 6 + i, 6, 0, {group: flock, home: [8, 0]});
  const cat = mobs.spawn("cat", 0, 0, 0, {home: [2, 0]});
  Math.random = seeded(11); // its own seed: the pounce count must not depend on how many numbers the packs above drew
  let caught = 0, pounces = 0, was = "full";
  const kill = mobs.kill.bind(mobs);
  mobs.kill = (m, eaten) => { if (m.kind === "finch" && eaten) caught++; kill(m, eaten); };
  const ctx = {player: {x: 4, y: 0, z: -24, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.2, day: 1, lamp: 0, heldKey: null, spawning: false};
  for (let s = 0; s < 60 * 900 && pounces < 10; s++) {
    if (!cat.ownHunt || cat.ownHunt.phase === "full" && cat.ownHunt.until > mobs.time) cat.ownHunt = {mobs: [cat], hunt: newHunt(mobs.time)}; // hungry again at once
    mobs.update(1 / 60, ctx);
    const now = cat.ownHunt.hunt.phase;
    if (was === "rush" && now !== "rush") pounces++;
    was = now;
  }
  check("a cat stalks perched finches and sometimes catches one", pounces >= 4 && caught > 0 && caught < pounces, `${caught} caught of ${pounces} pounces`);
  Math.random = realRandom;
}

/* ---------- D4+D5: far sounds from real things, town bells ---------- */
{
  check("road towns, the bell clock, the nearest towns",
    JSON.stringify(roadTowns([{pts: [[0, 0], [100, 20]], from: "a", to: "b"}, {pts: [[100, 20], [100, 200]], from: "b", to: "c"}]).map(t => t.key)) === '["a","b","c"]' &&
    clockPassed(0.48, 0.495, BELL_TIMES) === BELL_TIMES[1] && clockPassed(0.995, 0.004, BELL_TIMES) === BELL_TIMES[0] && clockPassed(0.2, 0.3, BELL_TIMES) === -1 &&
    JSON.stringify(nearestTowns([{key: "a", x: 0, z: 0}, {key: "b", x: 300, z: 0}, {key: "c", x: 900, z: 0}], 280, 0, 2, 600).map(t => t.key)) === '["b","a"]');
  /** Command. Runs the far sounds over `days` world days (1 s steps) and returns what was played. */
  const listen = (people, player, days, rand = Math.random) => {
    const far = new FarSounds(), played = [], DAY_S = 1200;
    for (let s = 0; s < days * DAY_S; s++) far.update(1, (0.2 + s / DAY_S) % 1, people, player, (name, o) => played.push({name, ...o}), rand);
    return played;
  };
  const player = {x: 0, y: 64, z: 0};
  check("no far sound without a source: a whole day with no roads is silent", listen({routes: new Map(), walkers: []}, player, 1).length === 0);
  const route = (id, from, to, pts) => [id, {id, from, to, pts}];
  const routes = new Map([route("r1", "near", "mid", [[100, 0], [400, 0]]), route("r2", "mid", "far", [[400, 0], [900, 0]])]);
  const bells = listen({routes, walkers: []}, player, 1).filter(p => p.name === "town_bell");
  const byTown = {};
  for (const b of bells) byTown[`${b.x},${b.z}`] = (byTown[`${b.x},${b.z}`] ?? 0) + 1;
  check("at dawn and at dusk the two nearest towns ring, each its strokes; the town past the bell's reach is silent",
    JSON.stringify(byTown) === JSON.stringify({"100,0": 2 * BELL_STROKES, "400,0": 2 * BELL_STROKES}) && TOWN_BELL_RANGE < 900, JSON.stringify(byTown));
  const van = (x, moving) => ({kind: "caravan", pos: {x, z: 0, moving}, y: 64});
  const vans = listen({routes: new Map(), walkers: [van(150, true), van(CARAVAN_BELL_RANGE + 50, true), van(60, false), {kind: "lamplighter", pos: {x: 10, z: 0, moving: true}}]}, player, 0.5);
  check("a moving caravan in reach shakes its bell from where it is; a far one, a resting one and a lamplighter do not",
    vans.length > 10 && vans.every(p => p.name === "caravan_bell" && p.x === 150), `${vans.length} bells, at ${[...new Set(vans.map(p => p.x))]}`);
}

/* ---------- D2+D3: own voices, birds hush after a loud sound ---------- */
{
  check("each animal its own pitch, within the kind's", voicePitch(7) === voicePitch(7) && voicePitch(1) !== voicePitch(2) && [1, 2, 3, 40, 41].every(id => Math.abs(voicePitch(id) - 1) <= 0.08));
  check("a resting animal calls a third as often", callSpacing(GOAL.wander) === 1 && callSpacing(GOAL.bed) === 3 && callSpacing(GOAL.flee) === 1);
  const played = [], mobs = new Mobs(new THREE.Scene(), flat, {...hooks(), sound: (name, x, y, z, o) => played.push({name, pitch: o?.pitch})});
  for (const [i, x] of [[0, 0], [1, 1.2]]) mobs.spawn("sheep", x, 0, 0, {home: [0, 0]});
  const ctx = {player: {x: 0, y: 0, z: 12, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.2, day: 1, lamp: 0, heldKey: null, spawning: false};
  for (let s = 0; s < 60 * 120 && new Set(played.map(p => p.pitch)).size < 2; s++) mobs.update(1 / 60, ctx);
  check("two sheep side by side call at different pitches", new Set(played.filter(p => p.name === "mob_sheep_baa").map(p => p.pitch)).size === 2, played.map(p => p.pitch?.toFixed(3)).join(" "));
  check("bird share: silent, then back one call at a time", birdShare(0) === 0 && birdShare(HUSH_SECONDS - 0.1) === 0 && birdShare(HUSH_SECONDS + RETURN_SECONDS / 2) === 0.25 && birdShare(HUSH_SECONDS + RETURN_SECONDS) === 1 && birdShare(Infinity) === 1);
  const g = fakeGame(3, 0.3), alive = new Alive(g, null);
  g.player.body = {x: 0, y: 0, z: 0};
  const stepFor = s => { for (let i = 0; i < 60 * s; i++) { g.mobs.update(1 / 60, ctx); alive.update(1 / 60); } };
  stepFor(1);
  const before = alive.birdShare;
  g.mobs.hearSound("mil_rifle", 20, 0, 0);
  stepFor(0.1);
  const hushed = alive.birdShare;
  stepFor(10);
  const still = alive.birdShare;
  stepFor(HUSH_SECONDS + RETURN_SECONDS);
  check("a rifle shot near the player hushes the birds for at least 10 s, and they come back within 40 s", before === 1 && hushed === 0 && still === 0 && alive.birdShare === 1, `${before} ${hushed} ${still} ${alive.birdShare}`);
  g.mobs.hearSound("mil_rifle", 5000, 0, 0);
  stepFor(0.1);
  check("a shot far out of hearing does not", alive.birdShare === 1);
}

/* ---------- E3: herds that stay, numbers that dip and recover ---------- */
{
  check("hunt counts: regions, fading, the spawn share", cullKey("deer", 130, -5) === "cull:deer:1,-1" && cullLeft({n: 10, day: 2}, 3.5) === 5 && cullLeft(undefined, 3) === 0 && spawnShare(0) === 1 && spawnShare(HUNTED_OUT) === 0);
  const ground = {...flat, topY: () => 4, getBlock: (x, y) => (y <= 4 ? ID.grass : 0)};
  const g = {...fakeGame(3, 0.3), ...aliveParts(ground)};
  g.mobs = new Mobs(new THREE.Scene(), ground, hooks());
  const alive = new Alive(g, null);
  const group = g.mobs.nextGroup++, looks = ["doe", "stag", "doe"];
  for (const [i, look] of looks.entries()) g.mobs.spawn("deer", 10 + i * 1.3, 5, 10, {group, home: [10, 10], variant: {look}});
  const ctx = {player: {x: 10, y: 5, z: -10, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.3, day: 3, lamp: 0, heldKey: null, spawning: false};
  const step = s => { for (let i = 0; i < 60 * s; i++) { g.player.body = ctx.player; g.mobs.update(1 / 60, ctx); alive.update(1 / 60); } };
  step(1);
  ctx.player = {...ctx.player, z: -200}; step(2);
  const gone = g.mobs.list.length, claimed = !alive.herds.allow("deer", 20, 15, alive.memory.regions, 3) && alive.herds.allow("sheep", 20, 15, alive.memory.regions, 3);
  ctx.player = {...ctx.player, z: -20}; step(3);
  const back = g.mobs.list.filter(m => m.kind === "deer");
  check("a herd left behind comes back the same: size, looks and place", gone === 0 && back.length === 3 && back.map(m => m.variant.look).sort().join() === "doe,doe,stag" && back.every(m => Math.hypot(m.body.x - 10, m.body.z - 10) < 30),
    `gone ${gone}, back ${back.map(m => `${m.variant.look}@${m.body.x.toFixed(0)},${m.body.z.toFixed(0)}`).join(" ")}`);
  check("while it is away no new herd of its kind is rolled there (other kinds are)", claimed);
  for (let i = 0; i < 10; i++) g.mobs.kill(g.mobs.spawn("deer", 300 + i, 5, 300, {home: [300, 300]}));
  const share = day => { let ok = 0; for (let i = 0; i < 1000; i++) if (alive.herds.allow("deer", 305, 300, alive.memory.regions, day)) ok++; return ok / 1000; };
  const sameDay = share(alive.worldDay()), later = share(alive.worldDay() + RECOVER_DAYS / 2), recovered = share(alive.worldDay() + RECOVER_DAYS + 0.1);
  check("ten deer killed in a region: deer spawn there under 40% the same day, half way back in a day and a half, all back after three", sameDay < 0.4 && Math.abs(later - 0.5) < 0.08 && recovered === 1 && alive.herds.allow("sheep", 305, 300, alive.memory.regions, alive.worldDay()),
    `${sameDay} ${later} ${recovered}`);
  const saved = JSON.parse(JSON.stringify(alive.toJSON())), again = new Alive({...fakeGame(3, 0.3), ...aliveParts(ground)}, saved);
  check("the hunt count is saved", cullLeft(again.memory.regions.get(cullKey("deer", 305, 300)), alive.worldDay()) > 9);
}

/* ---------- D7: call and answer ---------- */
{
  const at = (x, z) => ({body: {x, z}}), a = at(0, 0), b = at(3, 0), c = at(20, 0);
  check("the nearest mate answers; alone or out of earshot, nobody", answererOf(a, [a, c, b]) === b && answererOf(a, [a]) === null && answererOf(a, [a, at(500, 0)]) === null);
  Math.random = seeded(7);
  const g = fakeGame(3, 0.3), alive = new Alive(g, null), calls = [];
  g.mobs.hooks.sound = (name, x, y, z, o) => { if (name === "mob_sheep_baa") calls.push({t: g.mobs.time, who: o.pitch}); };
  const group = g.mobs.nextGroup++;
  for (let i = 0; i < 4; i++) g.mobs.spawn("sheep", i * 1.5, 0, 0, {group, home: [0, 0]});
  const ctx = {player: {x: 0, y: 0, z: 14, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.3, day: 3, lamp: 0, heldKey: null, spawning: false};
  g.player.body = ctx.player;
  for (let i = 0; i < 60 * 180; i++) { g.mobs.update(1 / 60, ctx); alive.update(1 / 60); }
  const answered = calls.filter((c, i) => calls.slice(i + 1).some(n => n.t - c.t <= 2 && n.who !== c.who)).length;
  check("over 3 minutes near a herd, at least 60% of sheep calls are answered by another sheep", calls.length >= 10 && answered / calls.length >= 0.6, `${answered}/${calls.length}`);
  const solo = fakeGame(3, 0.3), soloAlive = new Alive(solo, null), soloCalls = [];
  solo.mobs.hooks.sound = (name, x, y, z, o) => { if (name === "mob_sheep_baa") soloCalls.push(o.pitch); };
  solo.mobs.spawn("sheep", 0, 0, 0, {group: solo.mobs.nextGroup++, home: [0, 0]});
  for (let i = 0; i < 60 * 120; i++) { solo.mobs.update(1 / 60, ctx); soloAlive.update(1 / 60); }
  check("a sheep alone gets no answer (one voice only)", soloCalls.length > 0 && new Set(soloCalls).size === 1, `${soloCalls.length} calls`);
  Math.random = realRandom;
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
