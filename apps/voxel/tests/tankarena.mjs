// The Tank Arena (tankarena/), checked without a browser on generated worlds of the universe seed:
// - the pure helpers do what their docstring examples say
// - the arena site is generated: a flat-ish field between two high mountains, every start spot on dry open ground
// - every weapon, fired by a bot's aim at an enemy, changes something (damage, ground, a ward, a tank moved) and ends its turn
// - bot-only matches run to a winner, the same seed plays the same match, and the bots hit what they aim at often enough
// - the planning cost of a bot turn
// Run: node tests/tankarena.mjs     (exit code 1 on a failure)
import {LiteWorld} from "./lite_world.mjs";
import {ARENA, arenaShape, fieldHeight, mountainHeight, startSpots, maxTanks, smooth, insideArena, topBlock} from "../src/game/tankarena/site.js";
import {aimDir, launchVelocity, trace, insideHull, hullDistance, muzzleOf} from "../src/game/tankarena/ballistics.js";
import {turned, flatDir, steer} from "../src/game/tankarena/shots.js";
import {ArenaMatch, HULL, probes, RULES} from "../src/game/tankarena/match.js";
import {WEAPONS, WEAPON_INDEX, startAmmo} from "../src/game/tankarena/weapons.js";
import {planShot, yawToward, solveAim} from "../src/game/tankarena/bot.js";
import {surfaceAt, isSolid} from "../src/game/tankarena/terraform.js";
import {ID} from "../src/game/blocks.js";

const SEED = "penguin";
let failures = 0;
const check = (ok, what) => { if (!ok) { failures++; console.log(`FAIL ${what}`); } else console.log(`ok   ${what}`); };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// ---------- pure helpers ----------
check(smooth(0.5) === 0.5 && smooth(2) === 1, "smooth");
check(fieldHeight(0, 0) > 5 && Math.abs(fieldHeight(40, 20)) < 4, "fieldHeight");
check(mountainHeight(0, 0.5) === ARENA.peak && mountainHeight(31, 0.5) === 0, "mountainHeight");
check(arenaShape(0, 0, 0.5).keep === 0 && arenaShape(0, 80, 0.5) === null && arenaShape(-70, 0, 0.5).mountain, "arenaShape");
check(topBlock(40, true, 0.1) === ID.snow && topBlock(2, false, 0.99) === ID.sand, "topBlock");
check(JSON.stringify(startSpots(2).map(s => Math.round(s.x - ARENA.x))) === "[-34,34]" && near(startSpots(2)[0].yaw, -Math.PI / 2), "startSpots");
console.log(`     maxTanks ${maxTanks()}`);
check(maxTanks() >= 8, "room for at least 8 tanks");
check(insideArena(ARENA.x, ARENA.z) && !insideArena(0, 0), "insideArena");
check(JSON.stringify(aimDir(0, 0)) === "[0,0,-1]" || JSON.stringify(aimDir(0, 0).map(v => v + 0)) === "[0,0,-1]", "aimDir");
check(JSON.stringify(launchVelocity(0, Math.PI / 2, 50).map(v => Math.round(v) + 0)) === "[0,30,0]", "launchVelocity");
check(trace([0, 10, 0], [10, 0, 0], {}, [0, 0], (x, y) => y < 0, () => -1).end === "ground", "trace hits the ground");
check(insideHull([0, 1, 0], [0, 0, 0], 0, HULL) && !insideHull([3, 1, 0], [0, 0, 0], 0, HULL), "insideHull");
check(near(hullDistance([0, 1, 10], [0, 0, 0], 0, HULL), 5.5), "hullDistance");
check(JSON.stringify(muzzleOf({pos: [0, 0, 0], yaw: 0, turretYaw: 0, pitch: 0}).map(v => Math.round(v * 10) / 10 + 0)) === "[0,2.6,-7.2]", "muzzleOf");
check(JSON.stringify(turned([1, 2, 0], Math.PI).map(v => Math.round(v) + 0)) === "[-1,2,0]", "turned");
check(JSON.stringify(flatDir([3, 9, 4])) === "[0.6,0.8]", "flatDir");
check(JSON.stringify(steer([1, 0, 0], [0, 1, 0], Math.PI).map(v => Math.round(v * 100) / 100 + 0)) === "[0,1,0]", "steer");
console.log(`     probes ${probes().length}`);
check(near(yawToward([0, 0, 0], [10, 0, 0]), -Math.PI / 2), "yawToward");
check(startAmmo("open").every(n => n === Infinity) && startAmmo("limited")[WEAPON_INDEX.ward] === 1, "startAmmo");
check(WEAPONS.length >= 12 && new Set(WEAPONS.map(w => w.group)).size >= 8, `${WEAPONS.length} weapons in ${new Set(WEAPONS.map(w => w.group)).size} groups`);

// ---------- the generated site ----------
const extras = [{kind: "tank_arena", x: ARENA.x, z: ARENA.z, reach: ARENA.reach}];
const freshWorld = () => new LiteWorld(SEED, extras);
const world = freshWorld();
const top = (x, z) => surfaceAt(world, x, z, 127, 127);
const floorH = top(ARENA.x, ARENA.z + 25), peakW = top(ARENA.x - ARENA.mountU, ARENA.z), peakE = top(ARENA.x + ARENA.mountU, ARENA.z);
console.log(`     field ${floorH}, west peak ${peakW}, east peak ${peakE}`);
check(Math.abs(floorH - ARENA.floor - 1) <= 4, "the field lies near the floor level");
check(peakW > ARENA.floor + 30 && peakE > ARENA.floor + 30, "two mountains stand at the ends");
for (const [i, s] of startSpots(4).entries()) {
  const hs = probes().map(([b, a]) => top(s.x + b, s.z + a));
  check(Math.max(...hs) - Math.min(...hs) <= 3, `start spot ${i} of 4 is fairly level (${Math.min(...hs)}..${Math.max(...hs)})`);
}

// ---------- matches ----------
/** An env over a generated world with an edit layer; counts edits and events. */
function envOf(w) {
  const edits = new Map(), events = [];
  return {edits, events, getBlock: (x, y, z) => edits.get(`${x},${y},${z}`) ?? w.getBlock(x, y, z), setBlock: (x, y, z, id) => { edits.set(`${x},${y},${z}`, id); }, emit: (type, data) => events.push(type)};
}
const BOUNDS = {x: ARENA.x, z: ARENA.z, r: 260, floorY: ARENA.floor - 60};
function rosterOf(n, w) {
  return startSpots(n).map((s, i) => ({id: i, name: `Bot ${i + 1}`, color: i, bot: true, skill: "gunner", x: s.x, z: s.z, yaw: s.yaw, y: surfaceAt(w, s.x, s.z, 127, 127)}));
}
/** Runs a match until it is over or `maxTurns` turns passed; returns it. */
function play(m, maxTurns = 120, dt = 1 / 30) {
  m.start();
  let guard = 0;
  while (m.phase !== "over" && m.turns <= maxTurns && guard++ < maxTurns * 2000) m.step(dt);
  return m;
}

// each weapon from a bot's aim: something changes and the turn ends
for (const [wi, w] of WEAPONS.entries()) {
  const lw = freshWorld(), env = envOf(lw), m = new ArenaMatch(env, rosterOf(2, lw), {seed: 7 + wi, bounds: BOUNDS});
  m.tanks[1].bot = false; // a still target
  m.start();
  const t = m.tanks[0], before = {health: m.tanks[1].health + t.health, pos: JSON.stringify(t.pos)};
  const goal = w.shot === "blink" ? [(t.pos[0] + m.tanks[1].pos[0]) / 2, t.pos[1] + 1, (t.pos[2] + m.tanks[1].pos[2]) / 2] : [m.tanks[1].pos[0], m.tanks[1].pos[1] + 1.5, m.tanks[1].pos[2]];
  const aim = solveAim(m, t, w, goal, w.shot === "blink" ? null : m.tanks[1]);
  Object.assign(t, {turretYaw: aim.yaw, pitch: aim.pitch, power: aim.power, weapon: wi, plan: {weapon: wi, ...aim}, from: {yaw: aim.yaw, pitch: aim.pitch, power: aim.power}, aimClock: RULES.botAim});
  m.fire(t);
  let steps = 0;
  while (m.turn === 0 && m.phase !== "over" && steps++ < 30 * 40) m.step(1 / 30);
  const changed = env.edits.size > 0 || m.tanks[1].health + t.health < before.health || t.ward > 0 || JSON.stringify(t.pos) !== before.pos;
  check(changed && (m.turn === 1 || m.phase === "over"), `${w.name}: ${env.edits.size} cells changed, damage ${before.health - m.tanks[1].health - t.health}, aim miss ${aim.miss.toFixed(1)}, turn ended`);
}

// bot matches to the end, and the same seed twice
const results = [];
for (const [n, seed] of [[2, 11], [3, 12], [4, 13], [3, 12]]) {
  const lw = freshWorld(), env = envOf(lw), m = play(new ArenaMatch(env, rosterOf(n, lw), {seed, bounds: BOUNDS}));
  const hits = env.events.filter(e => e === "hurt").length, fires = env.events.filter(e => e === "fire").length;
  results.push({n, seed, over: m.phase === "over", turns: m.turns, winner: m.winner?.name ?? "nobody", hits, fires, edits: env.edits.size, health: m.tanks.map(t => t.health).join(",")});
  console.log(`     match ${n} bots seed ${seed}: ${JSON.stringify(results.at(-1))}`);
  check(m.phase === "over", `a ${n}-bot match ends (${m.turns} turns, winner ${m.winner?.name ?? "nobody"})`);
  check(hits >= fires * 0.4, `bots hit often enough (${hits} hurts from ${fires} shots)`);
}
check(JSON.stringify(results[1]) === JSON.stringify(results[3]), "the same seed plays the same match");

// planning cost
{
  const lw = freshWorld(), env = envOf(lw), m = new ArenaMatch(env, rosterOf(3, lw), {seed: 3, bounds: BOUNDS});
  m.start();
  planShot(m, m.tanks[0]); // the first plan also generates the columns it reads
  const t0 = performance.now(), N = 5;
  for (let i = 0; i < N; i++) planShot(m, m.tanks[0]);
  const ms = (performance.now() - t0) / N;
  console.log(`     a bot plans a shot in ${ms.toFixed(1)} ms of search (the match spreads it over frames, 4 ms each)`);
  check(ms < 2000, "a bot's whole search stays under 2 s on this machine");
}

console.log(failures ? `${failures} FAILED` : "all passed");
process.exit(failures ? 1 : 0);
