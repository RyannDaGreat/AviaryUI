// TK1 (one body, jobs only): the seconds an errand takes do not depend on the length of the frame. A row of breaks (and the jobs of no time between them, a pick-up) is run at frames of 0.016 s to 1 s.
// Before the fix every step cost a whole frame at least (a job of no time too) and the time left over in the frame that ended a job was lost: a miner broke 58, 35 and 21 blocks a day at frames of 0.1, 0.25 and 0.5 s.
// Run: node tests/frontier_errand_tick.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {Actor} from "../src/game/actor/actor.js";
import {Errand} from "../src/game/actor/errands.js";

const FRAMES = [0.016, 0.1, 0.25, 0.5, 1];
const BREAKS = 40, BREAK_SECONDS = 0.7, MAX_GAP = 0.1; // the row's breaks; the time one takes; what the frame length may change the total by (share), the bar TK1 of theory8 is 10 percent (invented, not approved by the owner)
/** An actor with nothing but what a job needs: a body to hold and the job slot (the world is not touched by these jobs). */
const makeActor = () => Object.assign(Object.create(Actor.prototype), {job: null, body: {x: 0, y: 40, z: 0}, lastDomain: null});
/** One break of BREAK_SECONDS, then a pick-up that takes no time. */
const stepsOf = counter => Array.from({length: BREAKS}, (_, i) => [
  {label: `break ${i}`, job: () => ({verb: "break", seconds: BREAK_SECONDS, finish: () => { counter.breaks++; }})},
  {label: `pick up ${i}`, job: () => ({verb: "pickUp", seconds: 0, finish: () => { counter.picks++; }})},
]).flat();

/** Command. Runs the row at one frame length; returns the game seconds until the errand is over (the frame that ends it counted whole). */
function secondsAt(frame) {
  const counter = {breaks: 0, picks: 0}, errand = new Errand(makeActor(), stepsOf(counter));
  let t = 0;
  while (!errand.over) { errand.update(frame); t += frame; assert.equal(errand.failed, null); assert.ok(t < 1e4, "the errand never ended"); }
  assert.deepEqual(counter, {breaks: BREAKS, picks: BREAKS});
  return t;
}

const exact = BREAKS * BREAK_SECONDS;
for (const frame of FRAMES) {
  const t = secondsAt(frame);
  console.log(`frame ${frame} s: ${BREAKS} breaks in ${t.toFixed(2)} s (the jobs' own time ${exact} s)`);
  assert.ok(t >= exact - 1e-6 && t <= exact + frame + 1e-6, `frame ${frame}: ${t} s is not within one frame of ${exact} s`);
  assert.ok(Math.abs(t - exact) / exact <= MAX_GAP, `frame ${frame}: ${t} s is ${(100 * Math.abs(t - exact) / exact).toFixed(1)} percent off`);
}
console.log("ok  the time of a row of breaks is the jobs' own time at every frame length");

// Walks: the same row with a 3 block walk before each break, the real bodyWalker (actorwork.js) over a stand-in body layer that moves the body AFTER the errands in a frame, as runtime.js does (the actors step before the avatars).
import {bodyWalker} from "../src/game/frontier/world/actorwork.js";
const SPEED = 1.7, WITHIN = 0.6, WALKS = 20, WALK_BLOCKS = 3; // blocks per second; the body layer's arrival radius (bodies.js GO_WITHIN); the row; blocks each walk goes
/** Command. One frame of the stand-in body layer: moves the body toward entry.goTo at SPEED and writes entry.goResult with the idle seconds the real one writes (bodies.js step). */
function moveBody(entry, body, dt) {
  const go = entry.goTo; if (!go) return;
  const gap0 = Math.hypot(go.x - body.x, go.z - body.z), step = Math.min(gap0, SPEED * dt), gap = gap0 - step;
  body.x += step * (go.x - body.x) / (gap0 || 1); body.z += step * (go.z - body.z) / (gap0 || 1);
  const idle = Math.max(dt - step / SPEED, gap0 > WITHIN && gap <= WITHIN ? dt * (WITHIN - gap) / (gap0 - gap) : 0);
  entry.goResult = {arrived: gap <= WITHIN, blocked: false, gap, idle};
}
/** Command. Runs WALKS walks of WALK_BLOCKS and a break after each at one frame length; returns the seconds until the errand is over. */
function walkSecondsAt(frame) {
  const entry = {}, actor = makeActor(), steps = [];
  for (let i = 0; i < WALKS; i++) steps.push({label: `walk ${i}`, walk: () => ({x: actor.body.x + WALK_BLOCKS, y: 40, z: 0})}, {label: `break ${i}`, job: () => ({verb: "break", seconds: BREAK_SECONDS, finish: () => {}})});
  const errand = new Errand(actor, steps, bodyWalker(entry));
  let t = 0;
  while (!errand.over) { errand.update(frame); moveBody(entry, actor.body, frame); t += frame; assert.equal(errand.failed, null, errand.failed?.why); assert.ok(t < 1e4, "the errand never ended"); }
  return t;
}
const walkExact = WALKS * ((WALK_BLOCKS - WITHIN) / SPEED + BREAK_SECONDS); // the walk ends WITHIN of its spot
for (const frame of FRAMES) {
  const t = walkSecondsAt(frame);
  console.log(`frame ${frame} s: ${WALKS} walks and breaks in ${t.toFixed(2)} s (ideal ${walkExact.toFixed(2)} s)`);
  assert.ok(Math.abs(t - walkExact) / walkExact <= MAX_GAP, `frame ${frame}: ${t} s is ${(100 * Math.abs(t - walkExact) / walkExact).toFixed(1)} percent off`);
}
console.log("ok  the time of a row of walks and breaks is the walking and working seconds at every frame length");
