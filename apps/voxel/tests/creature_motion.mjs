// Smooth creature motion (src/game/motion.js): turning at a stated rate, a visual height that eases after a step, a hop, a landing squash, legs driven by the distance moved.
// Walks creatures over stairs, half-block stairs, a ledge and turn-arounds, then lets 200 AI creatures roam the same ground. Everything is measured on the model each frame.
// Usage: node apps/voxel/tests/creature_motion.mjs [--baseline out.json]   Exit code 1 when a check fails.
//   --baseline writes the physics hashes and the raw visual numbers and checks nothing about the smoothing: run it on code from before motion.js to get "before" numbers.
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";

/* Math.random is replaced BEFORE the game modules load: some of them keep a reference to it, and only a wrapper that stays in place can be switched to a seeded stream later. */
const realRandom = Math.random, realNow = performance.now.bind(performance);
let stream = realRandom;
Math.random = () => stream();
const THREE = await import("three");
const {Mobs, KINDS, angleDiff} = await import("../src/game/mobs.js");
const {ID} = await import("../src/game/blocks.js");
const {moveBody} = await import("../src/game/physics.js");
const {installMobShading} = await import("../src/game/shaders/mob.js");

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
const CROWD_RUN = process.argv.includes("--crowd-run") ? process.argv[process.argv.indexOf("--crowd-run") + 1] : null; // child mode: one crowd run, one JSON line (each run needs a fresh process: modules keep state between runs, and ids feed behaviours)
const BASELINE = process.argv.includes("--baseline") ? process.argv[process.argv.indexOf("--baseline") + 1] : null;
const motion = BASELINE ? null : await import("../src/game/motion.js");
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const DT = 1 / 60;
const GRAVITY = 26, JUMP_SPEED = 7.4, ACCEL_GROUND = 22; // the walking rules of Mobs.think (mobs.js), repeated here for the scripted walker
const LEG_PHASE_PER_BLOCK = 4.2; // Mobs.animate: leg phase radians per block walked
const CROWD = 200, CROWD_SECONDS = 20;
const SEED = 20261226;

/** Near-pure function (a seeded random stream, installed over Math.random): mulberry32. @example seeded(1)() // 0.627... */
const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---------- the ground: whole stairs, half-block stairs, a ledge ---------- */
/** Pure function. Height of the ground at column x, in half blocks: whole stairs 6..17 (one block per 3 columns), then a 3-block ledge at 18, half-block stairs 22..29. @example halves(7) // 2 */
const halves = x => x < 6 ? 0 : x < 18 ? 2 * (1 + Math.floor((x - 6) / 3)) : x < 22 ? 0 : x < 30 ? Math.min(6, x - 21) : 0;
class StairWorld {
  constructor() { this.minY = -64; this.seed = "penguin"; }
  getBlock(x, y, z) {
    if (y < 0) return ID.stone;
    const h = halves(x);
    if (y < Math.floor(h / 2)) return ID.stone;
    return h % 2 === 1 && y === Math.floor(h / 2) ? ID.stone_slab : 0;
  }
  getLight() { return {sky: 15, block: 0}; }
  raycast() { return null; }
}
const FEET = x => halves(Math.floor(x)) / 2;
const arena = () => new Mobs(new THREE.Scene(), new StairWorld(), {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}});
const NIGHT = {player: {x: 15, y: 0, z: 36, w: 0.6, h: 1.8, yaw: 0, dead: false}, timeOfDay: 0.75, day: 0, lamp: 0, heldKey: null, spawning: false};
const hash = values => createHash("sha1").update(values.join(",")).digest("hex").slice(0, 16);

/* ---------- measuring ---------- */
/** Command. Per-frame readings of a creature's model: reads it after every animate and keeps the largest changes. */
class Meter {
  constructor(m) { this.m = m; this.last = null; this.maxYaw = 0; this.maxYaw_over = 0; this.maxOffsetStep = 0; this.maxOffsetOver = 0; this.maxVis = 0; this.frames = 0; this.maxPhaseErr = 0; this.lastRate = 0; this.events = 0; this.squashFrames = 0; this.maxVisJump = 0; this.hash = []; this.worstDt = DT; this.maxLegGap = 0; }
  read(dt) {
    const m = this.m, g = m.model.group, b = m.body;
    const now = {phase: m.phase, yaw: g.rotation.y, vy: g.position.y, by: b.y, off: m.motion?.offset ?? g.position.y - b.y, x: b.x, z: b.z};
    if (this.last) {
      this.maxPhaseErr = Math.max(this.maxPhaseErr, Math.abs(now.phase - this.last.phase - Math.hypot(now.x - this.last.x, now.z - this.last.z) * LEG_PHASE_PER_BLOCK)); // legs by distance walked
      const turn = Math.abs(angleDiff(now.yaw, this.last.yaw)), rate = motion ? motion.turnRateFor(b.h) : Infinity;
      this.maxYaw = Math.max(this.maxYaw, turn);
      this.maxYaw_over = Math.max(this.maxYaw_over, turn / (rate * dt));
      const vis = Math.abs(now.vy - this.last.vy);
      this.maxVis = Math.max(this.maxVis, vis);
      if (m.motion?.stepped) this.maxVisJump = Math.max(this.maxVisJump, vis); // the visual change on the very frame the body's feet jumped
      const step = Math.abs(now.off - this.last.off + (m.motion?.stepped ?? 0)); // the offset moves by -dy on the frame the feet jump (the model stays where it was): that part is the step, not the easing
      if (m.motion?.stepped) this.events++;
      if (m.model.group.scale.y !== 1) this.squashFrames++;
      this.maxOffsetStep = Math.max(this.maxOffsetStep, step);
      if (motion && m.motion) this.maxOffsetOver = Math.max(this.maxOffsetOver, step / Math.max(1e-9, Math.max(this.lastRate, motion.offsetRate(m.motion)) * dt)); // the bound of the step in progress now or of the one that just ended
    }
    this.lastRate = motion && m.motion ? motion.offsetRate(m.motion) : 0;
    this.last = now; this.frames++;
    this.hash.push(b.x, b.y, b.z);
  }
}

/* ---------- A: a scripted walker (the walking rules of think, a route over everything, turn-arounds) ---------- */
/** Command. Walks a creature from x=`from` to x=`to` and back, `legs` one-way legs in all, with the AI's own steering rules, animating after each step. Returns its meter. */
function walkRoute(kind, from, to, legs) {
  const mobs = arena(), m = mobs.spawn(kind, from, FEET(from), 1.5, {}), b = m.body, meter = new Meter(m), speed = m.def.speed * 1.4;
  m.state = "walk";
  let dir = -Math.PI / 2; // heading +x (yaw 0 faces -z)
  m.yaw = m.dir = dir; mobs.animate(m, DT); meter.read(DT);
  for (let leg = 0, frames = 0; leg < legs; frames++) {
    const outbound = leg % 2 === 0;
    if (outbound ? b.x >= to : b.x <= from) { leg++; dir += Math.PI; m.dir = dir; m.yaw = dir; continue; } // turn-around: the heading flips by 180 degrees at once, as a script, a teleport or a bad assignment would do
    if (frames > 60 * 120) throw new Error(`walkRoute: ${kind} did not finish its route (stuck at x=${b.x.toFixed(2)})`);
    const wantX = -Math.sin(dir) * speed, wantZ = 0, accel = (b.onGround ? ACCEL_GROUND : 5) * DT;
    b.vx += Math.max(-accel, Math.min(accel, wantX - b.vx)); b.vz += Math.max(-accel, Math.min(accel, wantZ - b.vz));
    b.vy = Math.max(b.vy - GRAVITY * DT, -45);
    if (b.hitWall && b.onGround && speed > 0.2) { b.vy = m.def.jump ?? JUMP_SPEED; b.onGround = false; }
    moveBody(mobs.world, b, b.vx * DT, b.vy * DT, b.vz * DT, {step: m.def.step ?? 0.6});
    if (b.hitWall) { b.vx *= 0.5; b.vz *= 0.5; }
    m.speedNow = Math.hypot(b.vx, b.vz);
    mobs.animate(m, DT); meter.read(DT);
  }
  for (let i = 0; i < 40; i++) { mobs.animate(m, DT); meter.read(DT); } // settle: squash and steps run out
  meter.finalX = b.x; meter.endScale = m.model.group.scale.y;
  return meter;
}

/** Command. Stands a creature still and flips its heading by 180 degrees every half second, six times. Returns its meter. */
function flipInPlace(kind) {
  const mobs = arena(), m = mobs.spawn(kind, 3.5, 0, 1.5, {}), meter = new Meter(m);
  m.state = "idle"; m.speedNow = 0;
  mobs.animate(m, DT); meter.read(DT);
  for (let flip = 0; flip < 6; flip++) {
    m.yaw += Math.PI; m.dir = m.yaw;
    for (let f = 0; f < 30; f++) { mobs.animate(m, DT); meter.read(DT); }
  }
  return meter;
}

/* ---------- B: the crowd (the real AI, 200 creatures on the same ground) ---------- */
const CROWD_KINDS = ["gnome", "gnome", "gnome", "sheep", "horse", "goat", "fluffback", "puddlehop", "waddler", "zombie"].filter(k => KINDS[k]);
/** Command. Runs `CROWD` creatures through Mobs.update for CROWD_SECONDS. Returns the physics hash, meters and milliseconds spent in update. `render:false` replaces Mobs.animate by nothing (the physics alone). */
function crowd({render = true} = {}) {
  stream = seeded(SEED);
  const mobs = arena();
  if (!render) mobs.animate = () => {};
  const meters = [];
  for (let i = 0; i < CROWD; i++) {
    const x = 1 + Math.random() * 40, z = -8 + Math.random() * 16, kind = CROWD_KINDS[i % CROWD_KINDS.length];
    const m = mobs.spawn(kind, x, FEET(x), z, {});
    meters.push(new Meter(m));
  }
  let fakeClock = 0; performance.now = () => fakeClock; // Mobs.update stops thinking when its 3 ms budget is spent: a fixed clock keeps the run the same every time
  const t0 = realNow(), n = Math.round(CROWD_SECONDS / DT);
  for (let f = 0; f < n; f++) {
    fakeClock += DT * 1000; mobs.update(DT, NIGHT);
    if (render) for (const me of meters) if (!me.m.removed) me.read(DT);
  }
  const ms = realNow() - t0; performance.now = realNow;
  const bodies = mobs.list.map(m => [m.kind, m.body.x, m.body.y, m.body.z, m.yaw, m.state]);
  stream = realRandom;
  return {hash: hash(bodies.flat()), meters, ms, alive: mobs.list.length, n};
}

/* ---------- run ---------- */
if (CROWD_RUN) {
  const r = crowd({render: CROWD_RUN === "render"});
  const worst = key => r.meters.reduce((a, me) => Math.max(a, me[key]), 0);
  console.log("RESULT " + JSON.stringify({hash: r.hash, alive: r.alive, n: r.n, ms: r.ms, maxYaw: worst("maxYaw"), yawOver: worst("maxYaw_over"), offOver: worst("maxOffsetOver")}));
  process.exit(0);
}
/** Command. Runs one crowd run in a fresh node process. Returns its result object. */
const crowdInChild = mode => JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), ...(BASELINE ? ["--baseline", "/dev/null"] : []), "--crowd-run", mode], {encoding: "utf8", maxBuffer: 1 << 26}).split("\n").find(l => l.startsWith("RESULT ")).slice(7));
const KINDS_WALKED = ["gnome", "sheep", "horse", "goat", "zombie", "fluffback"].filter(k => KINDS[k]);
const results = {walk: {}, flip: {}};
stream = seeded(SEED);
for (const kind of KINDS_WALKED) {
  const w = walkRoute(kind, 1.5, 17, 4), f = flipInPlace(kind), drop = walkRoute(kind, 15.5, 21, 1), halfStairs = walkRoute(kind, 21, 29, 3);
  results.walk[kind] = {events: w.events, maxVisJump: w.maxVisJump, frames: w.frames, hash: hash(w.hash), maxYawStep: w.maxYaw, maxVisDy: w.maxVis, maxOffsetStep: w.maxOffsetStep, finalX: w.finalX};
  results.flip[kind] = {maxYawStep: f.maxYaw};
  results.walk[kind].maxPhaseErr = Math.max(w.maxPhaseErr, drop.maxPhaseErr, halfStairs.maxPhaseErr);
  results.walk[kind].drop = hash(drop.hash); results.walk[kind].halfStairs = hash(halfStairs.hash);
  if (!BASELINE) {
    const rate = motion.turnRateFor(KINDS[kind].size[1]);
    check(`${kind}: walking the route, no yaw change per frame above rate*dt (${rate} rad/s)`, Math.max(w.maxYaw_over, drop.maxYaw_over, halfStairs.maxYaw_over) <= 1 + 1e-9, `max ${(w.maxYaw / DT).toFixed(2)} rad/s = ${Math.max(w.maxYaw_over, drop.maxYaw_over, halfStairs.maxYaw_over).toFixed(3)} x the rate`);
    check(`${kind}: six instant 180 degree flips take several frames each`, f.maxYaw_over <= 1 + 1e-9 && f.maxYaw < Math.PI / 2, `max step ${f.maxYaw.toFixed(3)} rad (${(f.maxYaw / DT).toFixed(1)} rad/s)`);
    check(`${kind}: the stairs made height steps, and the model did not jump with them`, w.events + halfStairs.events >= 3 && Math.max(w.maxVisJump, halfStairs.maxVisJump) < 0.1, `${w.events + halfStairs.events} steps, visual change on a step frame at most ${Math.max(w.maxVisJump, halfStairs.maxVisJump).toFixed(3)} blocks (before: the whole step, up to ${(0.5).toFixed(1)}-1.05)`);
    check(`${kind}: visual height change per frame stays within the easing bound`, Math.max(w.maxOffsetOver, drop.maxOffsetOver, halfStairs.maxOffsetOver) <= 1 + 1e-9, `offset step max ${w.maxOffsetStep.toFixed(4)} blocks/frame, ${Math.max(w.maxOffsetOver, drop.maxOffsetOver, halfStairs.maxOffsetOver).toFixed(3)} x the bound`);
    if (kind === "gnome" || kind === "sheep") check(`${kind}: leg phase advances by distance walked (no treading against a wall, no sliding)`, results.walk[kind].maxPhaseErr < 1e-9, `largest error ${results.walk[kind].maxPhaseErr.toExponential(2)} rad per frame`);
    if (kind === "gnome") check("gnome: a drop lands with a squash, and the model is back to its own scale afterwards", drop.squashFrames > 0 && drop.endScale === 1, `${drop.squashFrames} squashed frames, end scale ${drop.endScale}`);
  } else console.log(kind, `before: leg phase error up to ${results.walk[kind].maxPhaseErr.toFixed(3)} rad/frame; max yaw step ${w.maxYaw.toFixed(3)} rad/frame (flip: ${f.maxYaw.toFixed(3)}), max visual dy ${w.maxVis.toFixed(3)} blocks/frame`);
}
stream = realRandom;

const withRender = crowdInChild("render"), physicsOnly = crowdInChild("stub");
check("200 creatures: same positions, headings and states with and without the render layer", withRender.hash === physicsOnly.hash, `${withRender.hash} vs ${physicsOnly.hash}`);
results.crowd = {hash: withRender.hash, alive: withRender.alive, msPerFrame: withRender.ms / withRender.n, msPerFramePhysicsOnly: physicsOnly.ms / physicsOnly.n};
console.log(`crowd: ${withRender.alive} creatures alive, update ${(withRender.ms / withRender.n).toFixed(3)} ms/frame with the render layer, ${(physicsOnly.ms / physicsOnly.n).toFixed(3)} ms/frame without (${CROWD} creatures)`);
if (!BASELINE) {
  const worst = withRender.yawOver, worstOff = withRender.offOver;
  check("200 creatures: no yaw change per frame above rate*dt", worst <= 1 + 1e-9, `${worst.toFixed(3)} x the rate`);
  check("200 creatures: visual height change per frame within the easing bound", worstOff <= 1 + 1e-9, `${worstOff.toFixed(3)} x the bound`);
  const cost = (withRender.ms - physicsOnly.ms) / withRender.n / CROWD * 1000;
  console.log(`render layer cost: ${cost.toFixed(2)} microseconds per creature per frame (animate incl. models and lighting)`);
} else {
  console.log(`before: crowd max yaw step ${withRender.maxYaw.toFixed(3)} rad/frame`);
  writeFileSync(BASELINE, JSON.stringify(results, null, 1));
  console.log("wrote", BASELINE);
}
process.exit(failed ? 1 : 0);
