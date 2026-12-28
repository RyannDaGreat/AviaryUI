// Walkers walk around each other (alive/crowd.js): gnomes no longer pass through one another.
// Scene 1: two gnomes walk toward each other on a 3 wide path between walls (head-on, exactly in line), they must pass with little overlap, never leave the path.
// Scene 2: 40 gnomes cross a plaza in two opposing streams; overlapping pairs are counted every step.
// Scene 3: a gnome walks past one that stands and talks (an obstacle): it goes round and does not touch it.
// Scene 4: a path along a drop: nobody is pushed off the ledge.
// Scene 5 (--bench): 500 walkers wandering in a plaza, ms per creature step (the budget clock is switched off so every creature thinks every step).
// The same file runs on the old code (no alive/crowd.js) to count the "before": the overlap numbers are printed, the pass/fail limits only apply when the module exists.
// Usage: node apps/voxel/tests/crowd.mjs [--bench [--spread=BLOCKS]] [--before]   (exit code 1 when a check fails)
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const bench = process.argv.includes("--bench"), before = process.argv.includes("--before");
/** Near-pure function (advances its own state). A seeded uniform [0, 1) source (mulberry32), so every run plays the same. */
const seeded = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Step of the simulation (s): the game's frame at 60 fps. */
const STEP = 1 / 60;
/** A gnome's body width (blocks): the game's own (mobs.js KINDS.gnome.size). */
const GNOME_W = 0.6;
/** Two gnomes count as overlapping when their middles are closer than the contact distance by more than this (blocks): feet that brush while passing are fine. */
const TOLERANCE = 0.1;
/** Arrival distance (blocks) at which a gnome of the scenes stops and stands. */
const ARRIVED = 0.5;

/** A world from a function: stone under y = 0, `wall(x, z)` stone from y = 0 to 2 on top, `hole(x, z)` no floor. Full sky light. */
const worldOf = ({wall = () => false, hole = () => false} = {}) => ({
  minY: -64, seed: "penguin", terrain: {}, getLight: () => ({sky: 15, block: 0}), topY: () => -1, column: () => null, raycast: () => null,
  getBlock: (x, y, z) => (y < 0 ? (hole(x, z) ? 0 : ID.stone) : y <= 2 && wall(x, z) ? ID.stone : 0),
});
const hooks = () => ({sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, say: () => {}, pushPlayer: () => {}, job: (m) => {
  const goal = m.goal2; // a scene's own destination for the gnome: {x, z}; walks there, then stands and works
  if (!goal) return {face: m.dir};
  const dx = goal.x - m.body.x, dz = goal.z - m.body.z;
  return Math.hypot(dx, dz) < ARRIVED ? {face: m.dir} : {yaw: Math.atan2(-dx, -dz), speed: m.def.speed * (goal.pace ?? 1)};
}});
const far = {x: 0, y: 0, z: 40, w: 0.6, h: 1.8, yaw: 0, dead: false}; // a player in range (creatures farther than 72 blocks go away; greeting starts under 6) but far from the scene
const ctx = () => ({player: far, players: [far], timeOfDay: 0.4, day: 1, lamp: 0, heldKey: null, spawning: false});
const spawn = (mobs, x, z, goal) => { const m = mobs.spawn("gnome", x, 0, z, {}); m.job = {tag: "test"}; m.goal2 = goal; m.timer = 99; return m; };

/** Query. The overlapping pairs among gnomes now: [count, deepest overlap (blocks)]. O(n^2) is fine here: a checker of 40 gnomes. */
function overlaps(list) {
  let n = 0, deep = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i].body, b = list[j].body, depth = GNOME_W - Math.hypot(a.x - b.x, a.z - b.z);
    if (depth > TOLERANCE) { n++; deep = Math.max(deep, depth); }
  }
  return [n, deep];
}

/** Command. Runs a scene for `seconds` and returns the worst overlap seen and the step-summed count of overlapping pairs. */
function run(mobs, gnomes, seconds, onStep = () => {}) {
  const c = ctx();
  let pairSteps = 0, worst = 0, peakPairs = 0;
  for (let t = 0; t < seconds; t += STEP) {
    mobs.update(STEP, c);
    const [n, deep] = overlaps(gnomes);
    pairSteps += n; worst = Math.max(worst, deep); peakPairs = Math.max(peakPairs, n);
    onStep(t);
  }
  return {pairSteps, worst, peakPairs};
}

if (!bench) {
  const real = Math.random;
  /* ---------- 1: head-on on a 3 wide path ---------- */
  {
    Math.random = seeded(1);
    const world = worldOf({wall: (x, z) => z < -1 || z > 1});
    const mobs = new Mobs(new THREE.Scene(), world, hooks());
    const a = spawn(mobs, -12, 0.5, {x: 12, z: 0.5}), b = spawn(mobs, 12, 0.5, {x: -12, z: 0.5});
    let offPath = 0;
    const r = run(mobs, [a, b], 30, () => { for (const m of [a, b]) if (m.body.z < -1 + GNOME_W / 2 - 0.05 || m.body.z > 2 - GNOME_W / 2 + 0.05) offPath++; });
    console.log(`  head-on 3 wide path: overlapping pair-steps ${r.pairSteps}, deepest ${r.worst.toFixed(2)} blocks, a ends x=${a.body.x.toFixed(1)}, b ends x=${b.body.x.toFixed(1)}`);
    check("head-on: both reach the other end", a.body.x > 10 && b.body.x < -10, `${a.body.x.toFixed(1)} / ${b.body.x.toFixed(1)}`);
    if (!before) {
      check("head-on: they pass without overlapping more than the tolerance", r.pairSteps === 0, `${r.pairSteps} overlapping pair-steps`);
      check("head-on: nobody leaves the path", offPath === 0, `${offPath} steps off the path`);
    }
  }
  /* ---------- 2: 40 gnomes cross a plaza ---------- */
  {
    Math.random = seeded(2);
    const mobs = new Mobs(new THREE.Scene(), worldOf(), hooks()), rnd = seeded(3), gnomes = [];
    const PER_STREAM = 20, LANE_SPACING = 1, PLAZA = 12; // each stream starts in a row of one block spacing (wider than a gnome, so nobody starts inside another) PLAZA blocks from the middle and ends on the mirrored row, in shuffled order
    const rows = Array.from({length: PER_STREAM}, (_, i) => (i - (PER_STREAM - 1) / 2) * LANE_SPACING);
    const shuffled = () => rows.map(z => [rnd(), z]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
    for (const x of [-PLAZA, PLAZA]) { const ends = shuffled(); rows.forEach((z, i) => gnomes.push(spawn(mobs, x, z, {x: -x, z: ends[i]}))); }
    const r = run(mobs, gnomes, 40);
    const arrived = gnomes.filter(g => Math.hypot(g.body.x - g.goal2.x, g.body.z - g.goal2.z) < 2).length;
    console.log(`  40 gnomes crossing: overlapping pair-steps ${r.pairSteps} (${(r.pairSteps / (40 / STEP)).toFixed(3)} pairs per step), peak ${r.peakPairs} pairs, deepest ${r.worst.toFixed(2)} blocks, ${arrived}/40 arrived within 2 blocks`);
    if (!before) {
      check("plaza: far fewer overlaps than the old walk (see the --before run)", r.peakPairs <= 4, `peak ${r.peakPairs}`);
      check("plaza: they still get across", arrived >= 36, `${arrived}/40`);
    }
  }
  /* ---------- 3: a standing gnome is walked around ---------- */
  {
    Math.random = seeded(4);
    const mobs = new Mobs(new THREE.Scene(), worldOf(), hooks());
    const talker = spawn(mobs, 0, 0.5, null), walker = spawn(mobs, -10, 0.5, {x: 10, z: 0.5});
    const r = run(mobs, [talker, walker], 15);
    console.log(`  walker past a talker: overlapping pair-steps ${r.pairSteps}, deepest ${r.worst.toFixed(2)}, ends x=${walker.body.x.toFixed(1)}, talker moved ${Math.hypot(talker.body.x, talker.body.z - 0.5).toFixed(2)}`);
    check("talker: the walker gets past", walker.body.x > 8, `${walker.body.x.toFixed(1)}`);
    check("talker: nobody pushes the one who stands", Math.hypot(talker.body.x, talker.body.z - 0.5) < 0.05, `moved ${Math.hypot(talker.body.x, talker.body.z - 0.5).toFixed(3)}`);
    if (!before) check("talker: no overlap", r.pairSteps === 0, `${r.pairSteps}`);
  }
  /* ---------- 4: a ledge: a pair meeting on a 1 wide bridge over a drop; nobody falls ---------- */
  {
    Math.random = seeded(5);
    const mobs = new Mobs(new THREE.Scene(), worldOf({hole: (x, z) => z !== 0}), hooks()); // floor only on the row z in [0, 1)
    const a = spawn(mobs, -8, 0.5, {x: 8, z: 0.5}), b = spawn(mobs, 8, 0.5, {x: -8, z: 0.5});
    let fell = 0;
    run(mobs, [a, b], 20, () => { for (const m of [a, b]) if (m.body.y < -0.5) fell++; });
    console.log(`  bridge: a ends x=${a.body.x.toFixed(1)} y=${a.body.y.toFixed(1)}, b ends x=${b.body.x.toFixed(1)} y=${b.body.y.toFixed(1)}`);
    check("bridge: nobody is pushed off the ledge", fell === 0, `${fell} steps below the bridge`);
  }
  Math.random = real;
} else {
  /* ---------- 5: 500 walkers wandering ---------- */
  Math.random = seeded(6);
  const realNow = performance.now.bind(performance);
  performance.now = () => 0; // the creature budget (mobs.js MOB_BUDGET_MS) never runs out: every creature thinks every step
  const mobs = new Mobs(new THREE.Scene(), worldOf(), hooks()), SPREAD = Number((process.argv.find(a => a.startsWith("--spread=")) ?? "--spread=50").slice(9)), rnd = seeded(7), kinds = ["gnome", "sheep", "fluffback"], list = [];
  const player = {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false}, c = {player, players: [player], timeOfDay: 0.4, day: 1, lamp: 0, heldKey: null, spawning: false};
  for (let i = 0; i < 500; i++) { const x = (rnd() * 2 - 1) * SPREAD, z = (rnd() * 2 - 1) * SPREAD; if (Math.hypot(x, z) < 3) { i--; continue; } list.push(mobs.spawn(kinds[i % 3], x, 0, z, {})); }
  const WARM = 120, STEPS = 600;
  for (let i = 0; i < WARM; i++) mobs.update(STEP, c);
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < STEPS; i++) mobs.update(STEP, c);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / STEPS;
  performance.now = realNow;
  const [n, deep] = overlaps(list);
  console.log(`  500 walkers: ${ms.toFixed(3)} ms per tick (${(ms / 500 * 1000).toFixed(2)} us per creature), ${n} overlapping pairs now, deepest ${deep.toFixed(2)}`);
}
if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("all checks passed");
