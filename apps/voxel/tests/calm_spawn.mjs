// A hostile creature's spawn must never plan structures on the page's thread. The check "is this spot calm" (enemies/calm.js) used to plan every calm structure kind around the
// spot on the page's thread: in country the page had not planned yet (a coaster ride, 50 blocks a second) one frame took 1 to 6 seconds, and the hang watchdog reported
// "stuck in creatures". Now the planner worker answers per chunk column (planner.js calmColumn) and a spawn waits for the answer.
// Run: node tests/calm_spawn.mjs     Exit code 1 when a check fails. (On the old code this test throws: the page reads `terrain.vast` to decide.)
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {BIOME} from "../src/game/biomes.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {createTerrain} from "../src/game/terrain.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {PlanScout} from "../src/game/planner.js";
import {cardsOf} from "../src/game/structures/cards.js";
import * as calm from "../src/game/enemies/calm.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** Ground height of the test world: random spawning skips spots at y 1 and under. */
const FLOOR = 10;
/** Random spawn attempts per run. */
const TRIES = 600;
const MIDNIGHT = 0.75;
const SPAWN_MAX = 44, CS = 16;

/**
 * Command (makes objects). A planner worker stand-in that keeps the questions it gets until `flush` answers them with the code the real worker runs (planner.worker.js), from `gen`.
 * @param {object} gen - terrain generator
 * @returns {{worker: object, asked: object[], flush: () => number}}
 */
function slowWorker(gen) {
  const asked = [], worker = {postMessage: m => asked.push(m), terminate() {}, onmessage: null};
  const flush = () => {
    const todo = asked.splice(0);
    for (const m of todo) worker.onmessage({data: m.type === "calm" ? {type: "calm", cx: m.cx, cz: m.cz, info: calm.calmColumn(gen, m.extras, m.cx, m.cz)} : {kind: m.kind, results: cardsOf(gen, m.kind, m.cells)}});
    return todo.length;
  };
  return {worker, asked, flush};
}

/** A box world for random spawning: flat ground, full sky light, the real terrain behind a guard that refuses `vast` (the page must not plan big structures to answer a spawn). */
class SpawnWorld {
  constructor(gen, scout, extras) {
    this.terrain = Object.create(gen, {vast: {get() { throw new Error("the page asked terrain.vast: it plans structures on its own thread"); }}, surfaceY: {value: () => FLOOR - 1}});
    Object.assign(this, {scout, extras, minY: -64, seed: gen.seed});
  }
  getBlock(x, y) { return y < FLOOR ? ID.stone : 0; }
  getLight() { return {sky: 15, block: 0}; }
  raycast() { return null; }
  column() { return {ready: true, biomes: new Uint8Array(256).fill(BIOME.FLATS)}; }
  topY() { return FLOOR - 1; }
}

const gen = createTerrain("penguin"), village = {kind: "village", x: 900, z: 900}, extras = [village];
const [vx, vz] = (r => [Math.round((r[0] + r[2]) / 2), Math.round((r[1] + r[3]) / 2)])(forcedPlan(gen, village).rect);
/** A player in open country, far from the village (hostiles spawn round it once the planner has answered). */
const WILD_OFFSET = 3000;
const wild = {x: vx + WILD_OFFSET, y: 50, z: vz, w: 0.6, h: 1.8, yaw: 0, dead: false};
const ctx = {player: wild, timeOfDay: MIDNIGHT, day: 0, lamp: 0, heldKey: null, spawning: true};

/* ---- the spawn does not plan on the page; it waits for the planner worker (first: the old code fails here, reading terrain.vast on the page) ---- */
{
  const slow = slowWorker(gen), scout = new PlanScout(gen.seed, () => slow.worker), world = new SpawnWorld(gen, scout, extras);
  const mobs = new Mobs(new THREE.Scene(), world, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}});
  const hostiles = () => { let n = 0; for (const m of [...mobs.list]) { if (m.def.hostile) n++; mobs.remove(m); } return n; };
  let before = 0;
  for (let i = 0; i < TRIES; i++) { mobs.randomSpawn(ctx); before += hostiles(); }
  check("no answer yet: no hostile spawns, and nothing was planned on the page (a read of terrain.vast would have thrown)", before === 0 && slow.asked.length > 0, `${before} spawned, ${slow.asked.length} columns asked`);
  const keys = slow.asked.map(m => `${m.cx},${m.cz}`);
  check("each column is asked once, not once per attempt", new Set(keys).size === keys.length, `${keys.length} questions`);
  mobs.askSpawnRing(wild);
  const columnsAcross = at => Math.floor((at + SPAWN_MAX) / CS) - Math.floor((at - SPAWN_MAX) / CS) + 1, asked = slow.asked.length;
  check("askSpawnRing asks every column a spawn can pick (all the columns within 44 blocks of the player), once each", asked === columnsAcross(wild.x) * columnsAcross(wild.z), `${asked} asked in all`);
  const answered = slow.flush();
  let after = 0;
  for (let i = 0; i < TRIES; i++) { mobs.randomSpawn(ctx); after += hostiles(); }
  check("answers in: hostiles spawn again on open ground", after > 0, `${after} in ${TRIES} tries (${answered} columns answered)`);
}

/* ---- the column data gives the answer calmPlace gives ---- */
{
  const world = {terrain: gen, extras};
  let same = 0, n = 0, calmCount = 0;
  for (let dx = -60; dx <= 60; dx += 7) for (let dz = -60; dz <= 60; dz += 7) for (const y of [gen.surfaceY(vx + dx, vz + dz) + 1, gen.surfaceY(vx + dx, vz + dz) - 30]) {
    const x = vx + dx, z = vz + dz, info = calm.calmColumn(gen, extras, x >> 4, z >> 4), here = calm.calmPlace(world, x, y, z);
    n++; if (calm.calmByColumn(info, x, y, z, gen.surfaceY(x, z)) === here) same++; if (here) calmCount++;
  }
  check("calmByColumn(calmColumn) gives the answer of calmPlace at every sampled spot", same === n, `${same} of ${n}, ${calmCount} calm`);
  check("the sample reaches calm and wild spots both", calmCount > 0 && calmCount < n, `${calmCount} calm of ${n}`);
}
check("pure helpers: a village rectangle keeps hostiles off its ground, not its caves", calm.keepsCalm("village", [0, 0, 9, 9], 12, 64, 5, 64) && !calm.keepsCalm("village", [0, 0, 9, 9], 5, 40, 5, 64) && !calm.keepsCalm("keep", [0, 0, 9, 9], 5, 64, 5, 64));
check("pure helpers: a box of a big structure holds its volume only", calm.inVastBox({calm: [], vast: [["silo", [0, 0, 9, 9, -50, 40]]]}, 3, -10, 4) && !calm.inVastBox({calm: [], vast: [["silo", [0, 0, 9, 9, -50, 40]]]}, 3, 60, 4));

/* ---- vast.siteAt(kind) asks one kind and agrees with sitesAt (the load of a world asked every kind for every column: the hell coaster's pick planned for seconds each time) ---- */
{
  const vast = gen.vast, STEP = 97, SPAN = 4000;
  let same = 0, n = 0, found = 0;
  for (let x = -SPAN; x <= SPAN; x += STEP) for (let z = -SPAN; z <= SPAN; z += STEP) for (const kind of ["undermere", "silo", "ship"]) {
    const a = vast.sitesAt(x, z).find(([k]) => k === kind)?.[1] ?? null, b = vast.siteAt(kind, x, z);
    n++; if (a === b) same++; if (a) found++;
  }
  check("vast.siteAt(kind, x, z) gives the site sitesAt gives, over a grid of points", same === n, `${same} of ${n}, ${found} inside a site`);
}

if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("all checks ok");
