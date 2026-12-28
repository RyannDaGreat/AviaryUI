// The shepherd herds, never kills (owner, online in the Land of Giants: "a giant shepherd is killing all the sheep with a big stick").
// Runs the real Land of Giants spawn points (giants/plan.js: the shepherd on its day plan, the six sheep of the pasture) on a block world, with a player
// standing near, through whole days, with the shepherd left alone and with the shepherd angry (hit by the player), and checks that no creature but the
// player is ever hurt by the giant: no mobs.hurt or mobs.kill the test did not make itself, no sheep lost, none runs from it. Also checks that the code
// of the giants has no way to damage a creature at all.
// Usage: node apps/voxel/tests/giants_herd.mjs   (exit code 1 when a check fails)
import fs from "node:fs";
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {giantlandOps} from "../src/game/giants/plan.js";
import {strayed, STRAY_AT} from "../src/game/giants/creatures.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** Seconds of one day in the sim, the step, and the days run. */
const DAY_SECONDS = 240, STEP = 0.1, DAYS = 2;
/** Ground height of the sample land, and the distance (blocks) the player stands from the shepherd. */
const GROUND = 64, PLAYER_GAP = 14, ANGRY_GAP = 3;
/** Seconds between two hits of the player on the shepherd in the angry run. */
const HIT_EVERY = 45;
/** Where the player stands in the herding run (blocks from the shepherd): close enough that no sheep passes the despawn distance (72) while it wanders. */
const STRAY_PLAYER_Z = 30;

/* ---------- the code of the giants has no path that damages a creature ---------- */
{
  const dir = new URL("../src/game/giants/", import.meta.url), calls = [];
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith(".js"))) {
    fs.readFileSync(new URL(file, dir), "utf8").split("\n").forEach((line, i) => { if (/\.(hurt|kill|damageMob)\(|\.health\s*(-=|=[^=])/.test(line)) calls.push(`${file}:${i + 1}`); });
  }
  check("giants/*.js never hurts, kills or sets the health of a creature (its only blow is hurtPlayer)", calls.length === 0, calls.join(" "));
}

/* ---------- the real land on a block world ---------- */
const ops = giantlandOps({x: 0, z: 0, L: GROUND, rot: 0, seed: 12345});
const cells = new Map();
const keyOf = (x, y, z) => `${x},${y},${z}`;
for (const [x0, y0, z0, x1, y1, z1, id] of ops.list) for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) cells.set(keyOf(x, y, z), typeof id === "function" ? id(x, y, z) : id);
/** Stone up to GROUND, the land's own blocks over it. */
class LandWorld {
  constructor() { Object.assign(this, {minY: 0, seed: "penguin"}); }
  getBlock(x, y, z) { return cells.get(keyOf(x, y, z)) ?? (y <= GROUND ? ID.stone : 0); }
  getLight() { return {sky: 15, block: 0}; }
  raycast() { return null; }
  topY() { return GROUND; }
}

/**
 * Command. Runs the land for DAYS days with the player standing PLAYER_GAP blocks from the shepherd. With `angry` the player hits the shepherd every
 * HIT_EVERY seconds. @returns what happened to the creatures: damage calls the test did not make, hits on the player, sheep seen running, the sheep left.
 */
function runLand(angry) {
  const log = {hurts: [], kills: [], playerHits: 0, fled: 0, minSheep: Infinity, shepherdSeen: false};
  let own = false; // true while the test itself hurts the shepherd
  const mobs = new Mobs(new THREE.Scene(), new LandWorld(), {
    sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, shake: () => {},
    hurtPlayer: () => { log.playerHits++; },
  });
  const hurt = mobs.hurt.bind(mobs), kill = mobs.kill.bind(mobs);
  mobs.hurt = (m, ...rest) => { if (!own) log.hurts.push(`${m.kind}#${m.id}`); return hurt(m, ...rest); };
  mobs.kill = (m, ...rest) => { log.kills.push(`${m.kind}#${m.id} t=${mobs.time.toFixed(0)}`); return kill(m, ...rest); };
  mobs.addSpawnPoints(ops.spawns);
  const start = ops.spawns.find(s => s.kind === "giant_shepherd"), player = {x: start.x + PLAYER_GAP, y: GROUND + 1, z: start.z, w: 0.6, h: 1.8, yaw: 0, dead: false};
  const ctx = {player, timeOfDay: 0, day: 1, lamp: 0, heldKey: null, spawning: false};
  for (let t = 0; t < DAYS * DAY_SECONDS; t += STEP) {
    ctx.timeOfDay = (t / DAY_SECONDS) % 1; ctx.day = ctx.timeOfDay < 0.5 ? 1 : 0; // the sun is up for the first half of the day
    const shepherd = mobs.list.find(m => m.kind === "giant_shepherd"), sheep = mobs.list.filter(m => m.kind === "sheep");
    if (shepherd) { // the player keeps its distance, in front of the shepherd when it is angry (so a blow can reach)
      log.shepherdSeen = true;
      const gap = angry ? ANGRY_GAP : PLAYER_GAP, yaw = angry ? shepherd.yaw : 0;
      player.x = shepherd.body.x - Math.sin(yaw) * gap; player.z = shepherd.body.z - Math.cos(yaw) * gap;
    }
    if (angry && shepherd && t > 0 && t % HIT_EVERY < STEP) { own = true; mobs.hurt(shepherd, 1, player.x, player.z); own = false; }
    mobs.update(STEP, ctx);
    if (shepherd) { log.minSheep = Math.min(log.minSheep, sheep.length); log.fled += sheep.filter(s => s.fleeTimer > 0).length; }
  }
  log.sheepLeft = mobs.list.filter(m => m.kind === "sheep").map(m => m.health);
  return log;
}

for (const angry of [false, true]) {
  const what = angry ? "the shepherd hit every 45 s" : "the shepherd left alone", log = runLand(angry);
  check(`${what}: the shepherd and its six sheep stand in the land`, log.shepherdSeen && log.minSheep === 6, `${log.minSheep} sheep at the least`);
  check(`${what}: nothing is hurt or killed that the test did not hurt itself`, log.hurts.length === 0 && log.kills.length === 0, `${log.hurts.join(",")} ${log.kills.join(",")}`);
  check(`${what}: all six sheep live on, unhurt`, log.sheepLeft.length === 6 && log.sheepLeft.every(h => h === 8), log.sheepLeft.join(","));
  check(`${what}: no sheep ever runs`, log.fled === 0, `${log.fled} steps`);
  check(`${what}: the giant hits only the player`, angry ? log.playerHits >= 1 : log.playerHits === 0, `${log.playerHits} blows`);
}

/* ---------- the shepherd herds: a sheep that strayed is turned home, one in the pasture is left alone ---------- */
check("strayed: far from the pasture and wandering round a far spot", strayed([40, 0], [40, 0], [0, 0]) && !strayed([5, 0], [5, 0], [0, 0]) && !strayed([40, 0], [0, 0], [0, 0]));
{
  class Flat { constructor() { Object.assign(this, {minY: -64, seed: "penguin"}); } getBlock(x, y) { return y < 0 ? ID.stone : 0; } getLight() { return {sky: 15, block: 0}; } raycast() { return null; } }
  const mobs = new Mobs(new THREE.Scene(), new Flat(), {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, shake: () => {}, hurtPlayer: () => {}});
  const shepherd = mobs.spawn("giant_shepherd", 0.5, 0, 0.5), stray = mobs.spawn("sheep", 34, 0, 0, {home: [34, 0]}), inside = mobs.spawn("sheep", 5, 0, 5, {home: [5, 5]});
  const player = {x: 0, y: 0, z: STRAY_PLAYER_Z, w: 0.6, h: 1.8, yaw: 0, dead: false}, ctx = {player, timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: false};
  const start = Math.hypot(stray.body.x, stray.body.z);
  let insideStrayed = false; // the sheep wanders at random: if it ever passes STRAY_AT the shepherd rightly takes it home
  for (let t = 0; t < 240; t += STEP) {
    mobs.update(STEP, ctx);
    insideStrayed ||= Math.hypot(inside.body.x - shepherd.home[0], inside.body.z - shepherd.home[1]) > STRAY_AT;
  }
  check("the shepherd turns a strayed sheep home", stray.home[0] === shepherd.home[0] && stray.home[1] === shepherd.home[1]);
  check("the strayed sheep walks back toward the pasture", Math.hypot(stray.body.x, stray.body.z) < start - 10, `${start.toFixed(0)} -> ${Math.hypot(stray.body.x, stray.body.z).toFixed(0)} blocks`);
  check("a sheep in the pasture keeps its own home", insideStrayed || inside.home[0] === 5 && inside.home[1] === 5);
  check("herding hurts nothing", stray.health === 8 && inside.health === 8 && !stray.removed && !inside.removed);
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
