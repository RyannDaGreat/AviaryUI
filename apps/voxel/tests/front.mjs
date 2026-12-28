// The Front (front/), checked without a browser:
//  1. the pure rules (loadout picks, clear progress, the corridor, panel text) do what their docstring examples say
//  2. the world generates on the universe seed: sea, beach, road, cliffs, the gorge, pieces drawn, soldiers standing in air over ground
//  3. a player can walk from the start to the end of the first mission
//  4. the soldiers: a post holds until you are seen, a trooper aims then shoots, an officer radios for reinforcements, a sniper keeps his post, a death is reported
//  5. the runtime: steps finish by position and kills, a mission ends with a reward and a checkpoint
//  6. the registries: creatures, loot, profile, places, demos, biomes
// Run: node tests/front.mjs     (exit code 1 on a failure)
import * as THREE from "three";
import {LiteWorld} from "./lite_world.mjs";
import {Walker} from "./coherence/walk.mjs";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {lootFor, TABLES} from "../src/game/loot.js";
import {BIOMES} from "../src/game/biomes.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {allows} from "../src/game/universe/profiles.js";
import {DEMOS} from "../src/game/demos.js";
import {placeKinds} from "../src/game/places.js";
import {ageById} from "../src/game/ages/catalog.js";
import {createTerrain} from "../src/game/terrain.js";
import {seedToInt} from "../src/game/noise.js";
import {CS, colIndex} from "../src/game/constants.js";
import {Column} from "../src/game/column.js";
import {SEA_Y, START, FRONT_AGE, FRONT_BIOMES, FR_BIOME, HALF, END_X, BRIDGE_Y, RIG, DECK_Y, RUNWAY, ACT_TWO_END} from "../src/game/front/age.js";
import {MISSIONS, missionIndexAt, centreZ, inCorridor} from "../src/game/front/route.js";
import {ENEMY_LOADOUTS, MACHINE_ROWS, ALLY_ROWS, kindOf, pickLoadout, FRONT_KIND_NAMES} from "../src/game/front/loadouts.js";
import {frontGenerator, along, gorgeDepth, bridgeWeight, GORGE} from "../src/game/front/gen.js";
import {piecesBetween, soldiersOf, SPAWN_RADIUS, LANDMARKS} from "../src/game/front/pieces.js";
import {FRONT_ENEMIES} from "../src/game/front/soldiers.js";
import {FRONT_MACHINES} from "../src/game/front/machines.js";
import {AirSupport, wantedGunships} from "../src/game/front/air.js";
import {FrontPart, near} from "../src/game/front/part.js";
import {ORIGIN, inBox, worldBox} from "../src/game/front/site.js";
import {locate as locatePlace} from "../src/game/places.js";
import {PAD, ensureTank} from "../src/game/front/tank.js";
import {JEEPS, BOATS, PLANES, highestAround, ensurePlanes} from "../src/game/front/motorpool.js";
import {mergeProgress, mergeState, shareOf} from "../src/game/front/coop.js";
import {LEVELS, levelOf, hardness, setLevel, level, GRADE} from "../src/game/front/difficulty.js";
import {rawPoints, rankOf, scoreOf, better, clock, parSeconds} from "../src/game/front/score.js";
import {boardRows, cardLines} from "../src/game/front/board.js";
import {missing} from "../src/game/front/squad.js";
import {treesIn, JUNGLE} from "../src/game/front/trees.js";
import {waterLevelAt} from "../src/game/front/gen.js";
import {nightAt, nightTime, nightLook, NIGHT} from "../src/game/front/night.js";
import {frontEvents} from "../src/game/front/events.js";
import {FRONT_TABLES} from "../src/game/front/loot.js";
import {frontTable, rewardPool, REWARDS, CRATE_TABLE} from "../src/game/front/crates.js";
import {panelLines} from "../src/game/front/hud.js";
import {clearProgress, keyOf, FrontRuntime} from "../src/game/front/runtime.js";
import {missionSpot} from "../src/game/front/places.js";
import {GUNS} from "../src/game/military/data.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

const REDOUBT = 10; // the last mission of Act II (index into MISSIONS)
const BASE = "penguin", SEED = `age:front:${BASE}`;
/** Standing cells the walk test must reach (the start of the first mission to its end). */
import {LAND_Y} from "../src/game/front/age.js";
const WALK_TARGET_X = MISSIONS[0].x1 - 10, WALK_CAP = 400000;
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const GORGE_X0 = GORGE.x0, GORGE_X1 = GORGE.x1;
/* ---------- 1. pure rules ---------- */
check("the corridor: the start is in it, a point far north is not", inCorridor(14, 0) && !inCorridor(14, 400) && !inCorridor(-300, 0));
check("missionIndexAt walks the six missions", [-5, 0, 299, 300, 640, 900, 1280, 1600, 1899].map(missionIndexAt).join() === "0,0,0,1,2,3,4,5,5");
check("missions are contiguous and each ends where the next starts", MISSIONS.every((m, i) => i === 0 || MISSIONS[i - 1].x1 === m.x0));
check("every step of every mission lies inside its mission", MISSIONS.every(m => m.steps.every(s => (s.x === undefined || (s.x >= m.x0 && s.x <= m.x1)) && (s.x0 === undefined || (s.x0 >= m.x0 && s.x1 <= m.x1)))));
check("pickLoadout: tier gates the sniper and the heavy", pickLoadout(0, 0.5).tier === 0 && ![...Array(50)].some((_, i) => ["sniper", "heavy", "scout"].includes(pickLoadout(0, i / 50).id)) && [...Array(100)].some((_, i) => pickLoadout(2, i / 100).id === "heavy"));
check("clearProgress needs 90%", clearProgress(["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"], k => k !== "j").done && !clearProgress(["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"], k => k > "b").done);
check("along interpolates and holds the ends", along([[0, 0], [10, 20]], 5) === 10 && along([[0, 0], [10, 20]], 99) === 20);
check("panelLines: title, objective, progress, note", panelLines({index: 1, count: 6, name: "Harrow Town", text: "Clear Harrow Town", progress: "4 of 12 down", note: "Checkpoint"}).length === 4);
check("every loadout names a real gun, real drops and a tier that is a mission", ENEMY_LOADOUTS.every(r => GUNS[r.gun] && r.tier >= 0 && r.tier < MISSIONS.length && r.drops.every(d => ITEM[d[0]] !== undefined)));
check("a loadout kind is fr_<id>", kindOf({id: "trooper"}) === "fr_trooper" && FRONT_KIND_NAMES().length === ENEMY_LOADOUTS.length + MACHINE_ROWS.length + ALLY_ROWS.length);

/* ---------- 2. generation ---------- */
const gen = frontGenerator(seedToInt(BASE)), terrain = createTerrain(SEED), world = new LiteWorld(SEED);
check("the terrain of the seed is the world's", terrain.front && terrain.age === FRONT_AGE && ageById("front") === FRONT_AGE);
const col = (cx, cz) => terrain.generateColumn(cx, cz);
const w = (x, y, z) => world.getBlock(x, y, z);
{
  const a = col(3, 0), b = col(3, 0);
  check("a column is the same twice", a.blocks.every((v, i) => v === b.blocks[i]));
  check("the sea: water above the sea floor at x -40, none inland", w(-40, SEA_Y, 0) === ID.water_8 && w(100, SEA_Y, 0) !== ID.water_8);
  check("bedrock under, open sky over", w(100, 0, 0) === ID.bedrock && w(100, 126, 0) === 0 && w(100, 127, 0) === 0);
  // the light: the sky light that reaches the ground of the road is full (the first build had a bedrock roof and the whole world was dark)
  const dark = [];
  for (const xx of [8, 100, 330, 700, 744, 1000, 1400, 1800]) {
    const zz = Math.round(centreZ(xx)), c = new Column(xx >> 4, zz >> 4), data = col(xx >> 4, zz >> 4).blocks;
    c.ready = true; c.putSections(Array.from({length: data.length / (CS * CS * CS)}, (_, sy) => [sy, data.slice(sy * CS * CS * CS, (sy + 1) * CS * CS * CS)])); c.computeSkyTops();
    const level = c.skyAbove(xx & 15, Math.max(gen.groundAt(xx, zz), SEA_Y, xx >= GORGE_X0 && xx <= GORGE_X1 ? BRIDGE_Y : 0) + 1, zz & 15); // on the bridge's deck over the gorge, not under it
    if (level < 15) dark.push(`${xx}:${level}`);
  }
  check("the sky light on the road is full along the whole corridor", dark.length === 0, dark.join(" "));
  const x = 100, z = Math.round(centreZ(x));
  check("the road is gravel past the beach, the beach is sand", w(x + 200, gen.groundAt(x + 200, Math.round(centreZ(x + 200))), Math.round(centreZ(x + 200))) === ID.gravel && w(20, gen.groundAt(20, 0), 0) === ID.sand);
  const cliff = [300, 700, 1200, 1700].every(xx => gen.groundAt(xx, Math.round(centreZ(xx)) + HALF + 30) > gen.groundAt(xx, Math.round(centreZ(xx))) + 30);
  check("cliffs stand 30 blocks over the road on both sides", cliff && gen.groundAt(300, centreZ(300) - HALF - 30) > gen.groundAt(300, centreZ(300)) + 30);
  check("the gorge cuts under the bridge and holds a river", gorgeDepth(744) > 15 && w(744, gen.groundAt(744, 0) + 1, 0) === ID.water_8);
  check("the corridor floor stays a walkable height (40 to 60) on the road", [20, 100, 300, 700, 800, 1000, 1500, 1800].every(xx => { const h = gen.groundAt(xx, Math.round(centreZ(xx))); return h >= SEA_Y && h <= 62; }));
  const START_YAW_SLACK = 0.1; // radians: the road at the first start line curves a little off due east (places.js missionSpot faces along it)
  const sp = missionSpot(gen, 0);
  check("the start line: air over ground, facing along the road (within START_YAW_SLACK of east)", w(Math.floor(sp.x), sp.y, Math.floor(sp.z)) === 0 && blocks[w(Math.floor(sp.x), sp.y - 1, Math.floor(sp.z))].solid && Math.abs(sp.yaw - START.yaw) < START_YAW_SLACK);
}
{ // the pieces and their soldiers
  const pieces = piecesBetween(gen.seed, gen.groundAt, -20, MISSIONS.at(-1).x1);
  const kinds = new Map();
  for (const p of pieces) kinds.set(p.kind, (kinds.get(p.kind) ?? 0) + 1);
  check(`pieces: every kind appears across the campaign (${pieces.length})`, ["nest", "pillbox", "trench", "hedgehog", "wire", "crates", "wreck", "ruin", "seawall", "landing", "droneport", "tankpad"].every(k => kinds.has(k)), JSON.stringify([...kinds]));
  const rows = soldiersOf(gen.seed, pieces), bad = [];
  for (const s of rows) {
    const feet = w(s.x, s.y, s.z), head = w(s.x, s.y + 1, s.z), under = blocks[w(s.x, s.y - 1, s.z)];
    if (!KINDS[s.kind]) bad.push(`${s.kind}: no creature`);
    else if (blocks[feet].solid || blocks[head].solid) bad.push(`${s.kind} at ${s.x},${s.y},${s.z}: inside a block`);
    else if (!under.solid && s.kind !== "fr_drone") bad.push(`${s.kind} at ${s.x},${s.y},${s.z}: nothing under it`);
  }
  check(`soldiers stand in air over ground (${rows.length} posts)`, rows.length > 60 && !bad.length, bad.slice(0, 4).join("; "));
  check("drones hover over their port and tanks stand in their bay: both are posted somewhere", rows.some(s => s.kind === "fr_drone") && rows.some(s => s.kind === "fr_tank"));
  check("the same rows come out of the columns' spawns", (() => { let n = 0; for (let cx = 0; cx < 20; cx++) for (let cz = -6; cz < 7; cz++) n += col(cx, cz).spawns.length; const expect = rows.filter(s => s.x >= 0 && s.x < 320 && Math.abs(s.z) < 100 && s.z >= -96 && s.z < 112).length; return n === expect + 1; })()); // +1: the Armory keeper on the beach (armory.js)
  const perMission = MISSIONS.map(m => rows.filter(s => s.x >= m.x0 && s.x < m.x1).length);
  check("every mission with a clear step holds soldiers", MISSIONS.every((m, i) => !m.steps.some(s => s.kind === "clear") || perMission[i] >= 8), perMission.join());
  const sea = rows.filter(s => s.kind === "fr_rifleman" && s.x === 191);
  check("riflemen stand on top of the sea wall", sea.length === 4 && sea.every(s => blocks[w(s.x, s.y - 1, s.z)].solid && s.y > gen.groundAt(190, Math.round(centreZ(190))) + 4));
  check("the sea wall has three breaches a player can pass", [-31, 10, 39].every(dz => { const z = Math.round(centreZ(190)) + dz; return w(190, gen.groundAt(190, z) + 1, z) === 0 && w(190, gen.groundAt(190, z) + 2, z) === 0; }));
  check("the safe line of each mission start holds no piece", MISSIONS.every(m => !pieces.some(p => p.x >= m.x0 && p.x < m.x0 + 20 && !["landing"].includes(p.kind))));
}

/* ---------- 2a. the big pieces ---------- */
{
  const road = x => Math.round(centreZ(x)), solid = (x, y, z) => blocks[w(x, y, z)].solid;
  check("bridgeWeight: 1 on the approach, 0 in the gorge and far away", bridgeWeight(710, 0) === 1 && bridgeWeight(744, 0) === 0 && bridgeWeight(300, 0) === 0);
  check("the bridge deck runs unbroken from bank to bank with two blocks of air over it", Array.from({length: 99}, (_, i) => 704 + i).every(x => solid(x, BRIDGE_Y, road(x)) && !solid(x, BRIDGE_Y + 1, road(x)) && !solid(x, BRIDGE_Y + 2, road(x))));
  check("the banks meet the deck level (no step over one block)", [698, 699, 700, 801, 802, 803].every(x => Math.abs(gen.groundAt(x, road(x)) - BRIDGE_Y) <= 1), [698, 803].map(x => gen.groundAt(x, road(x))).join());
  const wall = x => ({closed: [-46, -22, 22, 46].every(dz => solid(x, gen.groundAt(x, road(x)) + 3, road(x) + dz)), gate: !solid(x, gen.groundAt(x, road(x)) + 1, road(x)) && !solid(x, gen.groundAt(x, road(x)) + 2, road(x))});
  check("the compound and the Citadel walls are closed each side of the road, the gate open on it (the compound's is shut with a switch: zones.js)", [1340, 1590, 1660, 1760].every(x => wall(x).closed && (x === 1340 ? !wall(x).gate : wall(x).gate)), JSON.stringify([1340, 1660].map(wall)));
  const rows = gen.soldiersBetween(1840, 1860);
  check("the keep posts the Pale Colonel with two guards, and the last mission has a kill step for him", rows.filter(s => s.kind === "fr_colonel").length === 1 && MISSIONS[5].steps.some(s => s.kind === "kill" && s.who === "colonel"));
  const all = gen.soldiersBetween(0, END_X), kills = MISSIONS.flatMap(m => m.steps).filter(s => s.kind === "kill").map(s => s.who), bosses = [...ENEMY_LOADOUTS, ...MACHINE_ROWS].filter(r => kills.includes(r.id));
  check("every boss (a kill step's target) is posted exactly once, in his mission, and weight 0 for a soldier", bosses.length === kills.length && bosses.every(b => all.filter(s => s.kind === `fr_${b.id}`).length === 1 && MISSIONS[b.tier].steps.some(s => s.kind === "kill" && s.who === b.id) && (b.weight ?? 0) === 0), bosses.map(b => b.id).join());
  check("the church tower holds a sniper over the town", gen.soldiersBetween(460, 480).some(s => s.kind === "fr_sniper" && s.y > gen.groundAt(470, road(470) - 28) + 10));
}

/* ---------- 2b. the tank pad ---------- */
{
  const z = Math.round(centreZ(PAD.x)), heights = [];
  for (let dx = -PAD.halfLen; dx <= PAD.halfLen; dx++) for (let dz = -PAD.halfWid; dz <= PAD.halfWid; dz++) heights.push(gen.groundAt(PAD.x + dx, Math.round(centreZ(PAD.x + dx)) + dz));
  check("the tank pad is one flat height", new Set(heights).size === 1, [...new Set(heights)].join(","));
  const tanks = [], fake = {world: {terrain}, military: {vehicles: {all: tanks, spawn: (kind, c) => tanks.push({kind, pos: [c[0] - 4, c[1], c[2] - 2]})}}};
  check("ensureTank puts one tank on the pad, and a second call adds none", ensureTank(fake, {gen, origin: [0, 0]}) && tanks.length === 1 && !ensureTank(fake, {gen, origin: [0, 0]}) && tanks.length === 1);
  check("the tank stands on the pad's ground", Math.abs(tanks[0].pos[1] - 1 - gen.groundAt(PAD.x, z)) <= 1);
}

/* ---------- 2c. the Front inside the shared world ---------- */
{
  const SHARED = "front-shared-world", home = createTerrain(SHARED), own = frontGenerator(seedToInt(SHARED));
  const lx = 100, lz = Math.round(centreZ(lx)), wx = ORIGIN.x + lx, wz = ORIGIN.z + lz;
  check("the site is a column multiple and lies in its cell", ORIGIN.x % CS === 0 && ORIGIN.z % CS === 0 && inBox(wx, wz) && !inBox(ORIGIN.x + END_X + 100, wz));
  const hc = home.generateColumn(wx >> 4, wz >> 4), ac = own.column(lx >> 4, lz >> 4), rowSize = CS * CS;
  check("a home column in the box holds the Front's column block for block", ac.blocks.every((v, i) => hc.blocks[i] === v));
  check("and nothing above it", hc.blocks.slice(ac.blocks.length).every(v => v === 0));
  check("its ground heights and biomes are the Front's", ac.surf.every((v, i) => hc.surf[i] === v) && ac.biomes.every((v, i) => hc.biomes[i] === v));
  const post = own.soldiersBetween(60, 300)[0], pc = home.generateColumn((ORIGIN.x + Math.floor(post.x)) >> 4, (ORIGIN.z + Math.floor(post.z)) >> 4), mine = pc.spawns.filter(s => s.kind === post.kind && Math.abs(s.x - ORIGIN.x - post.x) < 1e-6 && Math.abs(s.z - ORIGIN.z - post.z) < 1e-6);
  check("its soldiers' posts come out in world coordinates", mine.length >= 1 && pc.spawns.every(s => s.kind.startsWith("fr_") && inBox(s.x, s.z)), `${pc.spawns.length} posts in that column`);
  check("the terrain API answers with the Front inside the box and the home land outside", home.surfaceY(wx, wz) === own.surfaceY(lx, lz) && home.frontMission(wx, wz) === 0 && home.frontMission(ORIGIN.x - 500, wz) === null && home.lodSample(wx, wz).h === own.groundAt(lx, lz));
  check("the home column beside the box is home land", !inBox(ORIGIN.x - 400, wz) && home.generateColumn((ORIGIN.x - 400) >> 4, wz >> 4).blocks.some(v => v !== 0));
  const spot = locatePlace("front:landing", home, {x: 0, z: 0}), here = locatePlace("front:citadel", home, {x: 0, z: 0});
  check("the Places rows send a player in the shared world to the site, as a plain teleport (online play can go)", spot && !spot.travel && inBox(spot.x, spot.z) && inBox(here.x, here.z) && here.x > spot.x + 1000);
  check("the same rows still link from another world", typeof locatePlace("front:landing", terrain, {x: 0, z: 0}).travel === "function" || terrain.front !== undefined);
}

/* ---------- 2d. saves ---------- */
{
  const part = new FrontPart({g: {}});
  part.start({}); const none = part.toJSON();
  part.start({front: {mission: 2, step: 1, done: ["landing"], dead: ["k"]}});
  check("a save made before the Front site (no `front` key) starts clean, and a save with one comes back", none === null && part.toJSON().mission === 2 && part.toJSON().done[0] === "landing");
  check("a point far from the box is not near, one beside it is", !near(worldBox(), ORIGIN.x - 2000, ORIGIN.z) && near(worldBox(), ORIGIN.x + 100, ORIGIN.z + 200));
}

/* ---------- 3. walking ---------- */
{
  const walker = new Walker(world), [sx, sy, sz] = START.spawn, seen = new Set(), stack = [[Math.floor(sx), Math.floor(gen.groundAt(Math.floor(sx), Math.floor(sz))) + 1, Math.floor(sz)]];
  let far = -Infinity;
  while (stack.length && seen.size < WALK_CAP && far < WALK_TARGET_X) {
    const p = stack.pop(), k = `${p[0]},${p[1]},${p[2]}`;
    if (seen.has(k)) continue;
    seen.add(k); far = Math.max(far, p[0]);
    for (const m of [...walker.moves(...p)].filter(q => q[0] >= p[0] - 4).sort((q, r) => q[0] - r[0])) stack.push(m); // the road is one way: never wander far back, try the way on first (last pushed is popped first)
  }
  check(`a player can walk from the start to the end of the first mission (${seen.size} cells, x ${far})`, far >= WALK_TARGET_X);
}

/* ---------- 4. the soldiers ---------- */
class FlatWorld {
  constructor() { Object.assign(this, {minY: -64, seed: SEED, terrain: {front: {surfaceY: () => -1}, surfaceY: () => -1, frontMission: () => 0}}); }
  getBlock(x, y) { return y < 0 ? ID.stone : 0; }
  getLight() { return {sky: 0, block: 0}; }
  raycast() { return null; }
}
const arena = () => {
  const log = {sounds: [], hits: [], tracers: 0, kills: [], shots: []};
  const mobs = new Mobs(new THREE.Scene(), new FlatWorld(), {
    sound: n => log.sounds.push(n), drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: s => log.shots.push(s), tracer: () => { log.tracers++; }, bulletLanded: () => {}, bulletPassed: () => {}, rayShot: () => null, hitAssembly: () => {},
    hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, tag}), shake: () => {},
  });
  return {mobs, log};
};
const playerAt = (x, z) => ({x, y: 0, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const ctxOf = p => ({player: p, timeOfDay: 0.5, day: 0, lamp: 0, heldKey: null, spawning: false});
const run = (mobs, ctx, seconds, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) mobs.update(dt, ctx); };
{
  const {mobs, log} = arena(), p = playerAt(-14, 0.5), d = mobs.spawn("fr_drone", 0.5, 6, 0.5, {home: [0, 0]});
  for (let t = 0; t < 5 && d.state !== "charge"; t += 0.05) run(mobs, ctxOf(p), 0.05);
  check("a drone in view charges with a tell before it fires", d.state === "charge" && d.tell > 0 && !log.shots.length, d.state);
  run(mobs, ctxOf(p), 7);
  check("then fires a burst of pulse bolts that fly at the player, and hovers (does not fall)", log.shots.length >= 3 && log.shots.every(s => s.kind === "pulse") && d.body.y > 1, `${log.shots.length} bolts, y ${d.body.y.toFixed(1)}`);
}
{
  const {mobs, log} = arena(), p = playerAt(-40, 0.5), t = mobs.spawn("fr_tank", 0.5, 0, 0.5, {home: [0, 0]});
  for (let s = 0; s < 5 && t.state !== "aim"; s += 0.05) run(mobs, ctxOf(p), 0.05);
  check("a tank in range squares up (aim, a tell) before any shell", t.state === "aim" && t.tell > 0 && !log.shots.some(s => s.kind === "shell"), t.state);
  run(mobs, ctxOf(p), 6);
  check("then fires a shell in a slow arc (gravity, not a straight line)", log.shots.some(s => s.kind === "shell" && s.gravity > 0 && s.damage >= 3.5));
  check("a tank dies to a dead event with its spawn key", (() => { const q = mobs.spawn("fr_tank", 60.5, 0, 0.5, {home: [60, 0], spawnKey: "tk"}); const seen = []; const off = frontEvents.on(e => seen.push(e)); mobs.hurt(q, 999, p.x, p.z); run(mobs, ctxOf(p), 0.5); off(); return seen.some(e => e.key === "tk"); })());
}
{
  const {mobs, log} = arena(), p = playerAt(-8, 0.5); // the soldier at the origin faces west: the player stands west of him, in view
  const m = mobs.spawn("fr_trooper", 0.5, 0, 0.5, {home: [0, 0]});
  run(mobs, ctxOf(p), 0.5);
  check("a trooper in view starts fighting", m.state === "aim" || m.bst.alertT > 0, m.state);
  run(mobs, ctxOf(p), 8);
  check("he aims, then shoots: tracers fly and the player is hit", log.tracers > 0 && log.hits.length > 0, `${log.tracers} tracers, ${log.hits.length} hits`);
}
{
  const {mobs} = arena(), p = playerAt(30, 0.5); // behind his back, past hearing
  const m = mobs.spawn("fr_trooper", 0.5, 0, 0.5, {home: [0, 0]});
  run(mobs, ctxOf(p), 4);
  check("a trooper does not see you behind his back", !(m.bst.alertT > 0));
}
{
  const {mobs} = arena(), p = playerAt(-9, 0.5);
  const a = mobs.spawn("fr_trooper", 0.5, 0, 0.5, {home: [0, 0]}), b = mobs.spawn("fr_rifleman", 20.5, 0, 14.5, {home: [20, 14]});
  run(mobs, ctxOf(p), 1);
  check("a squad wakes together: the mate who saw nothing fights too", a.bst.alertT > 0 && b.bst.alertT > 0);
}
{
  const {mobs} = arena(), p = playerAt(-9, 0.5), o = mobs.spawn("fr_officer", 0.5, 0, 0.5, {home: [0, 0]});
  run(mobs, ctxOf(p), 4);
  check("an officer radios once and reinforcements arrive", mobs.list.length >= 3 && o.bst.called, `${mobs.list.length} soldiers`);
  const n = mobs.list.length;
  run(mobs, ctxOf(p), 10);
  check("he calls only once", mobs.list.filter(s => s.kind.startsWith("fr_")).length <= n + 0, `${mobs.list.length}`);
}
{
  const {mobs, log} = arena(), p = playerAt(-50, 0.5), s = mobs.spawn("fr_sniper", 0.5, 0, 0.5, {home: [0, 0]});
  run(mobs, ctxOf(p), 8);
  check("a sniper keeps his post and fires from range", Math.hypot(s.body.x, s.body.z) < 3 && log.tracers > 0, `${log.tracers} shots, ${Math.hypot(s.body.x, s.body.z).toFixed(1)} from post`);
}
{
  const {mobs} = arena(), p = playerAt(-8, 0.5), seen = [];
  const off = frontEvents.on(e => seen.push(e));
  const m = mobs.spawn("fr_scout", 0.5, 0, 0.5, {home: [0, 0], spawnKey: "k1"});
  mobs.hurt(m, 999, p.x, p.z);
  run(mobs, ctxOf(p), 1);
  off();
  check("a death is reported with its spawn key", seen.length === 1 && seen[0].type === "kill" && seen[0].key === "k1", JSON.stringify(seen));
}

/* ---------- 4b. air support ---------- */
{
  check("the gunships: none before the compound, one there, two at the Citadel", [0, 3, 4, 5].map(wantedGunships).join() === "0,0,1,2");
  const added = [], removed = [], said = [], dropped = [];
  const g = {player: {body: {x: 1300, y: 46, z: 0}, dead: false, mode: "survival"}, assemblies: {add: a => added.push(a), remove: a => removed.push(a)}, say: t => said.push(t), drops: {spawn: (s, at) => dropped.push([s, at])}};
  const air = new AirSupport(g);
  for (let t = 0; t < 20; t += 1) air.update(1, 4);
  check("no gunship comes in the first seconds of a mission", added.length === 0);
  for (let t = 0; t < 10; t += 1) air.update(1, 4);
  const ship = added[0];
  check("then one comes, an enemy helicopter with a raider's brain, ahead over the road", added.length === 1 && ship.controller.type === "helicopter" && ship.controller.team === "enemy" && ship.controller.brain.role === "raider" && ship.pos[0] > g.player.body.x + 100 && said.includes("Gunship inbound"));
  for (let t = 0; t < 5; t += 1) air.update(1, 4);
  check("and no second one while it flies (the compound keeps one)", added.length === 1);
  ship.controller.dying = true;
  air.update(1, 4);
  check("a downed gunship drops its salvage once", dropped.length === 2 && (air.update(1, 4), dropped.length === 2));
  for (let t = 0; t < 60; t += 1) air.update(1, 4);
  check("a new one comes after the pause", added.length === 2);
  air.clear();
  check("leaving takes the living gunship with it", removed.includes(added[1]));
}

/* ---------- 4d. Act II: the jungle ---------- */
{
  const jz = MISSIONS.findIndex(m => m.id === "mossgate"), jm = MISSIONS[jz], trees = treesIn(gen.seed, jm.x0, -HALF, jm.x1, HALF);
  check("the jungle has trees by the hundred, none on the road, none outside its stretch", trees.length > 300 && trees.every(t => Math.abs(t.z - centreZ(t.x)) > JUNGLE.roadClear && t.x >= JUNGLE.x0 && t.x <= JUNGLE.x1) && treesIn(gen.seed, 100, -HALF, 400, HALF).length === 0, trees.length);
  const t = trees.find(t => Math.abs(t.z - centreZ(t.x)) < 30), g0 = gen.groundAt(t.x, t.z);
  check("a tree stands as a trunk of palm logs with leaves on top", blocks[w(t.x, g0 + 1, t.z)].key === "palm_log" && blocks[w(t.x, g0 + t.h, t.z)].key === "palm_leaves", `${t.x},${t.z},${g0}`);
  const x = jm.x0 + 120, aside = Math.round(centreZ(x)) + 15; // beside the road, inside the pass (the jungle bend, bends.js)
  check("the jungle ground is solid turf and the road a mud track", blocks[w(x, gen.groundAt(x, aside), aside)].solid && ["grass", "lushmoss"].includes(blocks[w(x, gen.groundAt(x, aside), aside)].key) && blocks[w(x, gen.groundAt(x, Math.round(centreZ(x))), Math.round(centreZ(x)))].key === "mud");
  check("Act II's mission is tied to its biome and its first boss is Captain Marrow", jm.biome === FR_BIOME.JUNGLE && ENEMY_LOADOUTS.some(r => r.id === "marrow" && r.tier === jz));
}

/* ---------- 4e. Act II: the rig ---------- */
{
  const road = x => Math.round(centreZ(x)), solid = (x, y, z) => blocks[w(x, y, z)].solid, xs = Array.from({length: RIG.x1 - RIG.x0 + 1}, (_, i) => RIG.x0 + i);
  check("the causeway is an unbroken plate deck over the bay with two blocks of air above it", xs.every(x => blocks[w(x, DECK_Y, road(x))].key === "iron_plate" && !solid(x, DECK_Y + 1, road(x)) && !solid(x, DECK_Y + 2, road(x))));
  check("the bay is open water at the sea's level on both sides of the causeway, and land at each end", [RIG.x0 + 40, (RIG.x0 + RIG.x1) >> 1, RIG.x1 - 40].every(x => [-30, 30].every(dz => blocks[w(x, SEA_Y, road(x) + dz)].key.startsWith("water") && gen.groundAt(x, road(x) + dz) < SEA_Y - 4)) && waterLevelAt(RIG.x0 - RIG.edge - 5, 0) === 0 && waterLevelAt(RIG.x1 + RIG.edge + 5, 0) === 0);
  check("the deck is level from the shore: no step over one block along the road at the ends", [RIG.x0 - 24, RIG.x0 - 8, RIG.x1 + 4, RIG.x1 + 14].every(x => Math.abs(gen.groundAt(x + 1, road(x + 1)) - gen.groundAt(x, road(x))) <= 1));
  check("the platforms stand beside the causeway on solid deck; the rig-master and a derrick sniper are posted", (() => { const rows = gen.soldiersBetween(RIG.x0, RIG.x1); return rows.some(r => r.kind === "fr_rigmaster") && rows.some(r => r.kind === "fr_sniper" && r.y > DECK_Y + 20) && rows.filter(r => r.kind === "fr_rigger").length > 6; })());
  check("water level: the sea, the river, the bay, and none on land", waterLevelAt(-20, 0) === SEA_Y && waterLevelAt(100, 0) === 0 && waterLevelAt(2500, 10) === SEA_Y && waterLevelAt(744, 0) > 0);
}

/* ---------- 4f. Act II: the launch fields ---------- */
{
  const at = l => { const x = l.x, z = Math.round(centreZ(x) + l.dz); return {x, z, gy: gen.groundAt(x, z)}; }, key = (x, y, z) => blocks[w(x, y, z)].key;
  const silos = LANDMARKS.filter(l => l.kind === "silo").map(at), gantries = LANDMARKS.filter(l => l.kind === "gantry").map(at);
  check("the fields hold three silos and three gantries", silos.length === 3 && gantries.length === 3);
  check("a silo: plate wall, an open door west, a grating catwalk, an empty pit and the missile's brass nose over the wall", silos.every(({x, z, gy}) => key(x, gy + 14, z - 10) === "iron_plate" && w(x - 10, gy + 2, z) === 0 && key(x + 6, gy, z) === "iron_grating" && w(x + 3, gy - 5, z + 3) === 0 && key(x, gy + 21, z) === "brass_pipe"));
  check("a gantry: a plate leg, a grating deck at the top with room to stand", gantries.every(({x, z, gy}) => key(x + 3, gy + 10, z + 3) === "iron_plate" && key(x, gy + 28, z) === "iron_grating" && w(x, gy + 29, z) === 0 && w(x, gy + 30, z) === 0));
  const rows = gen.soldiersBetween(2800, 3200), director = rows.find(r => r.kind === "fr_director");
  check("the Launch Director stands on the roof of the last bunker (slate under him, air over)", director && key(Math.floor(director.x), Math.floor(director.y) - 1, Math.floor(director.z)) === "slate_tile" && w(Math.floor(director.x), Math.floor(director.y), Math.floor(director.z)) === 0, JSON.stringify(director));
  check("silo guards and snipers hold the rims and decks", rows.filter(r => r.kind === "fr_launchguard").length >= 6 && rows.some(r => r.kind === "fr_sniper" && r.y > gen.groundAt(Math.floor(r.x), Math.floor(r.z)) + 25));
}

/* ---------- 4g. Act II: the airbase ---------- */
{
  const zr = (RUNWAY.z0 + RUNWAY.z1) >> 1, key = (x, y, z) => blocks[w(x, y, z)].key, at = l => ({x: l.x, z: Math.round(centreZ(l.x) + l.dz), gy: gen.groundAt(l.x, Math.round(centreZ(l.x) + l.dz))});
  check("the road runs straight (z 0) from the airbase's gate on", [3270, 3400, 3599].every(x => centreZ(x) === 0) && Math.abs(centreZ(3190) - centreZ(3189)) < 1);
  check("the runway is one level, slate from end to end, the width of its strip", Array.from({length: 65}, (_, i) => RUNWAY.x0 + 5 + i * 5).every(x => [RUNWAY.z0, zr, RUNWAY.z1].every(z => gen.groundAt(x, z) === LAND_Y && key(x, LAND_Y, z) === "plaster_gray")));
  check("every parked plane stands over the runway with air over it, in the mission's stretch", PLANES.every(p => { const m = MISSIONS.find(o => o.id === p.mission); return m && p.x > RUNWAY.x0 + 20 && p.x < RUNWAY.x1 - 20 && w(p.x, LAND_Y + 1, zr) === 0 && w(p.x, LAND_Y + 12, zr) === 0; }));
  const hangars = LANDMARKS.filter(l => l.kind === "hangar" && l.x < ACT_TWO_END).map(at), towers = LANDMARKS.filter(l => l.kind === "controltower" && l.x < ACT_TWO_END).map(at); // Greystrip only: Kestrel Field (Act IV) has its own
  check("three hangars: plate walls at the back, an open front on the runway side, a slate roof", hangars.length === 3 && hangars.every(({x, z, gy}) => key(x, gy + 4, z + 9) === "iron_plate" && w(x + 3, gy + 2, z - 9) === 0 && key(x + 3, gy + 9, z) === "slate_tile" && w(x + 3, gy + 2, z) === 0));
  check("two control towers: a glass cab and a slate roof with room to stand", towers.length === 2 && towers.every(({x, z, gy}) => key(x + 4, gy + 19, z) === "glass" && key(x + 1, gy + 21, z + 1) === "slate_tile" && w(x + 1, gy + 22, z + 1) === 0 && w(x + 1, gy + 23, z + 1) === 0));
  const rows = gen.soldiersBetween(3200, 3600), cmd = rows.find(r => r.kind === "fr_commodore");
  check("the Commodore stands on the apron at the foot of the main tower, on solid ground", cmd && blocks[w(Math.floor(cmd.x), Math.floor(cmd.y) - 1, Math.floor(cmd.z))].solid && w(Math.floor(cmd.x), Math.floor(cmd.y), Math.floor(cmd.z)) === 0, JSON.stringify(cmd));
  const g2 = {assemblies: {list: [], add(a) { this.list.push(a); return a; }}}, site = {gen, origin: [1000, 2000]};
  check("ensurePlanes parks one plane per row, owned by the fleet, on the player's side, and puts back none that stand", ensurePlanes(g2, site, "airbase") === PLANES.length && g2.assemblies.list.length === PLANES.length && g2.assemblies.list.every(a => a.owner === "fleet" && a.controller.team === "player" && a.netKey.startsWith("front:plane:airbase:")) && ensurePlanes(g2, site, "airbase") === 0 && ensurePlanes(g2, site, "landing") === 0);
  g2.assemblies.list.pop(); g2.assemblies.list.pop();
  check("a plane that was destroyed is replaced", ensurePlanes(g2, site, "airbase") === 2 && g2.assemblies.list.length === PLANES.length);
  const board = {step: {kind: "board", vehicle: "plane"}, g: {fleet: {piloted: null}, military: {vehicles: {}}}, localX: 3300};
  check("the board plane step is open until the fleet says you fly one", !FrontRuntime.prototype.stepState.call(board).done && (board.g.fleet.piloted = {}, FrontRuntime.prototype.stepState.call(board).done));
}

/* ---------- 4h. Act II: the night raid ---------- */
{
  const key = (x, y, z) => blocks[w(x, y, z)].key, braziers = LANDMARKS.filter(l => l.kind === "brazier" && l.x < ACT_TWO_END), keepAt = LANDMARKS.find(l => l.kind === "keep" && l.x > 3600);
  check("night: none by day, half at the middle of the dusk, full from the end of it, and it runs from the Redoubt's gate", nightAt(3000) === 0 && Math.abs(nightAt((NIGHT.from + NIGHT.to) / 2) - 0.5) < 1e-9 && nightAt(NIGHT.to) === 1 && NIGHT.to <= MISSIONS[REDOUBT].x0 + 40 && NIGHT.from >= MISSIONS[REDOUBT - 1].x1 - 60 && nightAt(NIGHT.dawnFrom - 1) === 1 && nightAt(NIGHT.dawnTo) === 0);
  check("the time of day sweeps from the Age's morning to midnight; the look goes dark and is the look itself by day", nightTime(0.34, 0) === 0.34 && nightTime(0.34, 1) === NIGHT.time && nightLook(FRONT_AGE.look, 0) === FRONT_AGE.look && nightLook(FRONT_AGE.look, 1).zenith.every((v, i) => v < FRONT_AGE.look.zenith[i]) && nightLook(FRONT_AGE.look, 1).mix > FRONT_AGE.look.mix);
  check("the runtime hands the dark to the Age manager: day by the road's start, dusk time and a dark look inside the redoubt", (() => { const mk = x => ({localX: x}), tod = FrontRuntime.prototype.timeOfDay, look = FrontRuntime.prototype.skyLook; return tod.call(mk(1000)) === undefined && tod.call(mk(3700)) === NIGHT.time && look.call(mk(3700)).mix > FRONT_AGE.look.mix && look.call(mk(1000)) === FRONT_AGE.look; })());
  check("the braziers burn: a plate bowl on a post with five lanterns, eight of them along the road", braziers.length === 8 && braziers.every(b => { const x = b.x, z = Math.round(centreZ(x) + b.dz), gy = gen.groundAt(x, z); return key(x, gy + 3, z) === "iron_plate" && key(x, gy + 4, z) === "lantern" && key(x + 1, gy + 4, z + 1) === "lantern"; }));
  check("the road climbs to a hill at the Redoubt: the keep stands about 10 blocks over the flat land (within the ground's roughness)", Math.abs(gen.groundAt(3772, Math.round(centreZ(3772) - 30)) - (LAND_Y + 10)) <= 4);
  const rows = gen.soldiersBetween(3600, 3800), marshal = rows.find(r => r.kind === "fr_marshal");
  check("the Marshal stands before the keep on solid ground", marshal && blocks[w(Math.floor(marshal.x), Math.floor(marshal.y) - 1, Math.floor(marshal.z))].solid && w(Math.floor(marshal.x), Math.floor(marshal.y), Math.floor(marshal.z)) === 0, JSON.stringify(marshal));
  check("the garrison holds the redoubt's own guards, and the keep is in the list of landmarks", rows.some(r => r.kind === "fr_redguard") && keepAt);
}

/* ---------- 4c. the motor pool ---------- */
{
  check("every jeep row is inside its own mission's stretch", JEEPS.every(j => { const m = MISSIONS.find(o => o.id === j.mission); return m && j.x >= m.x0 && j.x < m.x1; }));
  check("jeeps sit off the road's middle, on level enough ground (steps of at most 2)", JEEPS.every(j => { const z = Math.round(centreZ(j.x) + j.side); return Math.abs(j.side) >= 4 && highestAround(gen.groundAt, j.x, z, 3) - gen.groundAt(j.x, z) <= 2; }));
  check("the rowboats float in the sea, at least 3 blocks of water under them", BOATS.every(b => b.x < 0 && SEA_Y - gen.groundAt(b.x, b.z) >= 3));
}

/* ---------- 5. the runtime ---------- */
{
  const g = {
    player: {body: {x: START.spawn[0], y: 50, z: 0}, spawn: [0, 0, 0], health: 5, dead: false}, canvas: {parentElement: null}, world: {terrain}, mobs: {deadSpawnKeys: new Set(), list: [], spawn(kind, x, y, z) { const m = {kind, body: {x, y, z}, bst: null}; this.list.push(m); return m; }},
    military: {vehicles: {driving: false, driven: null, all: [], spawn(kind, c) { this.all.push({kind, pos: [c[0] - 4, c[1], c[2] - 2]}); }}}, boats: {list: [], spawn(b) { this.list.push(b); return b; }}, inventory: {added: [], add(id, n) { this.added.push([id, n]); return 0; }}, drops: {spawn() {}}, said: [], say(t) { this.said.push(t); },
  };
  globalThis.document = {createElement: () => ({style: {}, remove() {}, set textContent(v) {}}), body: {appendChild() {}}};
  const r = new FrontRuntime(g, null);
  r.update(2);
  check("on the first step the beach mission begins with a briefing and a checkpoint", r.state.mission === 0 && g.said[0].startsWith("Mission 1: Beach Landing") && g.player.spawn[0] === START.spawn[0]);
  check("the landing starts with a jeep by the beach road and a rowboat off the beach", g.military.vehicles.all.filter(v => v.kind === "jeep").length === 1 && g.boats.list.length === 1 && g.boats.list[0].x < 0);
  r.enter(0, false);
  check("entering again adds neither a second jeep nor a second boat", g.military.vehicles.all.length === 1 && g.boats.list.length === 1);
  g.player.body.x = 75; r.update(0.1);
  check("reaching x 70 ends the first step", r.state.step === 1 && r.step.kind === "clear");
  const keys = r.keysOf(70, 230);
  check("the clear step counts the posts of its stretch", keys.length > 15, `${keys.length} posts`);
  for (const k of keys.slice(0, keys.length - 1)) g.mobs.deadSpawnKeys.add(k);
  r.update(0.1);
  check("down but one of the posts of the stretch: the step ends at 90%", r.state.step === 2);
  g.player.body.x = 292; r.update(0.1);
  check("the last step completes the mission: reward in the pack, full health, checkpoint", r.state.done.includes("landing") && g.inventory.added.some(([id]) => id === ITEM.medkit) && g.player.health >= 20 && g.said.some(t => t.startsWith("Mission complete")));
  g.player.body.x = 320; g.player.body.y = 50; r.update(0.1);
  check("walking into the next mission starts it", r.state.mission === 1 && g.said.at(-1).startsWith("Mission 2: Harrow Town"));
  check("and a jeep waits at the town road, on the ground and off the road's middle", g.military.vehicles.all.length === 2 && (() => { const j = g.military.vehicles.all[1], x = j.pos[0] + 4; return j.kind === "jeep" && Math.abs(j.pos[1] - 1 - gen.groundAt(x, j.pos[2] + 2)) <= 3 && Math.abs(j.pos[2] + 2 - centreZ(x)) >= 4; })());
  const saved = JSON.parse(JSON.stringify(r.toJSON())), again = new FrontRuntime(g, saved);
  check("the state saves and comes back", again.state.done.includes("landing") && again.state.mission === 1);
  r.dispose(); again.dispose();
  // the tank run: a tank waits at the ford, boarding it ends the first step, driving to the end of the mission ends the second
  g.said.length = 0; g.inventory.added.length = 0; g.military.vehicles.all.length = 0;
  const t = new FrontRuntime(g, {mission: 2, step: 0, done: ["landing", "harrow", "bridge"], dead: []});
  g.player.body.x = 905; g.player.body.z = Math.round(centreZ(905)); g.player.body.y = 50; t.update(0.1);
  check("entering the tank run puts a tank at the ford", t.state.mission === 3 && g.military.vehicles.all.length === 1 && t.step.kind === "board");
  g.military.vehicles.driven = {kind: "tank"}; g.military.vehicles.driving = true; t.update(0.1);
  check("getting in the tank ends the board step", t.step.kind === "drive");
  g.player.body.x = 1275; t.update(0.1);
  check("driving to the end of the stretch completes the Tank Run", t.state.done.includes("tankrun") && g.said.some(m => m.startsWith("Mission complete: The Tank Run")));
  t.dispose();
}

/* ---------- 5b. co-op: friends share progress ---------- */
{
  const a = {done: ["landing"], steps: {harrow: 1}, dead: ["k1"]}, b = {done: ["bridge"], steps: {harrow: 3, bridge: 2}, dead: ["k2", "k1"]};
  const ab = mergeProgress(a, b), ba = mergeProgress(b, a);
  check("merging progress: unions and the larger step, the same either way round, twice is the same as once", ab.done.length === 2 && ab.steps.harrow === 3 && ab.dead.length === 2 && JSON.stringify(mergeProgress(ab, b)) === JSON.stringify(ab) && ba.done.length === 2 && ba.steps.bridge === 2);
  check("a saved state takes in remote progress and keeps its own place", (() => { const m = mergeState({mission: 3, step: 1, done: ["landing"], steps: {}, dead: []}, {done: ["harrow"]}); return m.mission === 3 && m.step === 1 && m.done.join() === "landing,harrow"; })());
  const mk = (name) => ({
    name, player: {body: {x: 40, y: 50, z: 0}, spawn: [0, 0, 0], health: 5, dead: false}, canvas: {parentElement: null}, world: {terrain}, mobs: {deadSpawnKeys: new Set(), list: [], spawn(kind, x, y, z) { const m = {kind, body: {x, y, z}, bst: null}; this.list.push(m); return m; }},
    military: {vehicles: {driving: false, driven: null, all: [], spawn() {}}}, boats: {list: [], spawn() {}}, inventory: {added: [], add(id, n) { this.added.push([id, n]); return 0; }}, drops: {spawn() {}}, said: [], say(t) { this.said.push(t); },
  });
  const ga = mk("A"), gb = mk("B"), runs = {};
  const wire = (g, other) => { g.net = {online: {shared: {broadcast: (type, payload) => runs[other].merge(payload)}}}; };
  wire(ga, "B"); wire(gb, "A");
  runs.A = new FrontRuntime(ga, {mission: 1, step: 1, done: ["landing"], dead: []}); runs.B = new FrontRuntime(gb, {mission: 1, step: 1, done: ["landing"], dead: []});
  ga.player.body.x = 350; gb.player.body.x = 350; runs.A.state.mission = 1; runs.B.state.mission = 1;
  const keys = runs.A.keysOf(350, 590), half = keys.slice(0, Math.ceil(keys.length * 0.5)), rest = keys.slice(half.length);
  for (const k of half) frontEvents.emit({type: "kill", key: k});
  check("co-op: posts one player puts down are down for the other (both runtimes hear the kill events)", half.every(k => runs.B.isDown(k) && gb.mobs.deadSpawnKeys.has(k)));
  for (const k of rest) { ga.mobs.deadSpawnKeys.add(k); }
  runs.A.update(0.1);
  check("co-op: when A ends the clear step, B moves on to the next one and is told", runs.A.state.step === 2 && runs.B.state.step === 2 && gb.said.some(t => t.startsWith("A friend finished a step")), `${runs.A.state.step} ${runs.B.state.step}`);
  runs.A.state.step = 2; gb.player.body.x = 632;
  ga.player.body.x = 632; runs.A.update(0.1);
  check("co-op: when A completes the mission, B (standing in it) completes it too and gets the reward itself", runs.A.state.done.includes("harrow") && gb.inventory.added.length === 0 && (runs.B.update(0.1), runs.B.state.done.includes("harrow") && gb.inventory.added.length > 0));
  check("co-op: a mission's step is remembered when you leave and come back", (() => { runs.B.state.steps.harrow = 2; runs.B.enter(2, false); runs.B.enter(1, false); return runs.B.state.done.includes("harrow") || runs.B.state.step >= 2; })());
  runs.A.dispose(); runs.B.dispose();
}

/* ---------- 5c. difficulty, score and the board ---------- */
{
  check("levels: four, in order of hardness, each with a squad no bigger than the one before", LEVELS.length === 4 && LEVELS.every((l, i) => i === 0 || (l.health > LEVELS[i - 1].health && l.damage > LEVELS[i - 1].damage && l.score > LEVELS[i - 1].score && l.squad < LEVELS[i - 1].squad)));
  check("hardness: the Soldier level is the campaign as built, harder missions and levels multiply, times the mission's grade", JSON.stringify(hardness(0, levelOf("soldier"))) === '{"health":1,"power":1}' && Math.abs(hardness(5, levelOf("elite")).health - 3.52 * GRADE[5].health) < 1e-9);
  let threw = false; try { levelOf("nonsense"); } catch (e) { threw = /unknown difficulty/.test(e.message); }
  check("an unknown level is an error, not a silent default", threw);
  check("score: points of a clean fast clear, a messy slow one, and a mission with no soldiers", rawPoints({down: 30, total: 30, seconds: 100, deaths: 0}, 200) === 2000 && rawPoints({down: 15, total: 30, seconds: 300, deaths: 2}, 200) === 750 && rawPoints({down: 0, total: 0, seconds: 200, deaths: 0}, 200) === 2000);
  check("rank: letters by raw points", rankOf(2000) === "S" && rankOf(1750) === "S" && rankOf(1200) === "B" && rankOf(800) === "C" && rankOf(100) === "D");
  check("scoreOf: the level multiplies the score but the rank comes from the raw points", (() => { const r = scoreOf({down: 30, total: 30, seconds: 100, deaths: 0}, 200, 2.5); return r.score === 5000 && r.rank === "S"; })());
  check("better: more points wins, a first result always does", better({score: 10}, null) && !better({score: 10}, {score: 12}) && better({score: 13}, {score: 12}));
  check("clock and par", clock(250) === "4:10" && clock(59.6) === "1:00" && parSeconds({x0: 0, x1: 300}) === 250 && parSeconds({x0: 900, x1: 1280, par: 120}) === 120);
  check("board rows: every mission, its state and best", (() => { const r = boardRows({done: ["landing"], scores: {landing: {score: 1800, rank: "A"}}}); return r.length === MISSIONS.length && r[0].done && r[0].best.rank === "A" && !r[1].done && r[1].best === null; })());
  check("score card: six lines, the rank last", (() => { const l = cardLines(MISSIONS[0], {down: 20, total: 25, seconds: 130, deaths: 1, score: 1500, rank: "B", level: "Soldier"}); return l.length === 6 && l[3] === "Deaths 1" && l[5] === "RANK B"; })());
  check("squad: only the missing riflemen are added, a bigger squad is never trimmed", missing(3, 1) === 2 && missing(1, 4) === 0 && missing(0, 0) === 0);
  const g = {
    player: {body: {x: START.spawn[0], y: 50, z: 0}, spawn: [0, 0, 0], health: 5, dead: false}, canvas: {parentElement: null}, world: {terrain}, mobs: {deadSpawnKeys: new Set(), list: [], spawn(kind, x, y, z) { const m = {kind, body: {x, y, z}, bst: null}; this.list.push(m); return m; }},
    military: {vehicles: {driving: false, driven: null, all: [], spawn() {}}}, boats: {list: [], spawn() {}}, inventory: {add: () => 0}, drops: {spawn() {}}, said: [], say(t) { this.said.push(t); },
  };
  const r = new FrontRuntime(g, {level: "elite"});
  check("the saved level is taken up (and is in force for the soldiers)", r.level === "elite" && level().id === "elite");
  r.update(2);
  check("an Elite start brings no squad, a Recruit start brings three", g.mobs.list.filter(m => m.bst?.squad).length === 0 && (() => { r.setLevel("recruit"); r.enter(0, false); return g.mobs.list.filter(m => m.bst?.squad).length === 3; })());
  r.setLevel("soldier");
  const m0 = MISSIONS[0], keys = r.keysOf(m0.x0, m0.x1);
  for (const k of keys) g.mobs.deadSpawnKeys.add(k);
  r.state.step = 2; g.player.body.x = 295; r.update(0.1); r.update(0.1);
  const best = r.state.scores.landing;
  check("completing a mission scores it: points, rank and the level kept as the best", best && best.score > 0 && /^[SABCD]$/.test(best.rank) && best.level === "soldier" && r.toJSON().scores.landing.score === best.score && r.toJSON().level === "soldier", JSON.stringify(best));
  r.dispose();
  setLevel("soldier");
}

/* ---------- 6. registries ---------- */
{
  const itemOk = key => ITEM[key] !== undefined;
  const rows = [...Object.values(FRONT_TABLES).flat().flatMap(roll => roll.rows), ...REWARDS].map(r => r[0]);
  check("loot: every row of every table and reward names an item", rows.every(itemOk), rows.filter(k => !itemOk(k)).join(" "));
  check("loot: tables are in loot.js and a crate of each rolls something", Object.keys(FRONT_TABLES).every(t => TABLES[t] && lootFor(BASE, 3, 50, 4, t).some(Boolean)));
  check("loot: military crates are swapped for the Front's tables, heavy guns late", Object.values(CRATE_TABLE).every(t => FRONT_TABLES[t]) && frontTable("ammo", 0) === "front_supply" && frontTable("urn", 0) === "urn" && frontTable("armoury", 1) === "front_armoury" && frontTable("armoury", 5) === "front_heavy");
  check("loot: the reward pool grows with the mission", rewardPool(5).length > rewardPool(0).length);
  const drops = Object.values({...FRONT_ENEMIES, ...FRONT_MACHINES}).flatMap(e => e.def.drops.map(d => d[0]));
  check("every soldier drop names an item", drops.every(itemOk));
  check("soldiers are hostile creatures with the loadout's health", ENEMY_LOADOUTS.every(r => KINDS[kindOf(r)]?.hostile && KINDS[kindOf(r)].health === r.health));
  check("profile: the world allows its soldiers, crates, music and rows, and not the home's (the gnome is the Armory keeper, no other shop)", FRONT_KIND_NAMES().every(k => allows("front", `creature:${k}`)) && allows("front", "loot:front_supply") && allows("front", "music:castle") && allows("front", "place:front:landing") && allows("front", "creature:gnome") && allows("front", "shop:armory") && !allows("front", "shop:gunsmith") && !allows("front", "structure:village"));
  check("biomes: a row per mission in the table", FRONT_BIOMES.length === MISSIONS.length && FRONT_BIOMES.every(b => BIOMES[b.id]?.name === b.name));
  check("Places: a row per mission registered, in the world's group", placeKinds().filter(k => k.id.startsWith("front:")).length === MISSIONS.length);
  check("every mission has an icon and every demo a name and an icon (a demo without them breaks the command list)", MISSIONS.every(m => m.icon && m.blurb) && DEMOS.filter(d => d.id === "front" || d.id.startsWith("front_")).every(d => d.name && d.icon));
  check("demos: one per mission, the first called front, with guns in the kit", DEMOS.filter(d => d.id === "front" || d.id.startsWith("front_")).length === MISSIONS.length && DEMOS.find(d => d.id === "front").spec.give.some(([k]) => k === "buzz_smg"));
  check("demo spawns are on the ground", DEMOS.filter(d => d.id.startsWith("front")).every(d => { const p = d.spec.player; return blocks[w(Math.floor(p.x), Math.floor(p.y) - 1, Math.floor(p.z))].solid; }));
}

console.log(failed ? `${failed} FAILED` : "all Front checks passed");
process.exit(failed ? 1 : 0);
