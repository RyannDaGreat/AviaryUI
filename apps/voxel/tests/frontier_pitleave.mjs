// A miner whose climb out of the gallery failed does not start the next climb in the very next frame: pitdig.js tick() waits for `retryAt` (set by finish) before leave() again.
// Before: with the work off, tick() called leave() every frame; each call was a new errand that failed at "walk back along the heading" (acts21 rig, town 9, 3 days: 13034 failed errands, 5 done).
// L1 the climb is not started again while retryAt lies ahead. L2 it is started once retryAt has passed.
// Run: node tests/frontier_pitleave.mjs   (seconds; a stub desk, no sim)
import assert from "node:assert/strict";
import {PitErrands, inGallery} from "../src/game/frontier/world/pitdig.js";
import {GROUND_Y} from "../src/game/frontier/world/paint.js";

const person = {id: 7, job: "miner", name: "Test Miner"}, e = {person};
const rt = {clock: 10, timeOfDay: () => 0.9, avatars: {entries: new Map([[7, e]])}};
const desk = Object.create(PitErrands.prototype);
let leaves = 0;
Object.assign(desk, {work: {rt, converted: () => true, guard: (name, run) => run(), releaseFormer: () => {}, fault: error => { throw error; }}, states: new Map(), mayBegin: () => false, leave: () => { leaves++; }});

desk.states.set(7, {errand: null, deliver: true, hung: new Map(), retryAt: 12});
for (let frame = 0; frame < 100; frame++) desk.tick();
assert.equal(leaves, 0, "L1 no climb is started while retryAt lies ahead");
rt.clock = 12.5;
desk.tick();
assert.equal(leaves, 1, "L2 the climb is started again once retryAt has passed");

// L3 a miner wading in a lake far from his pit (below GROUND_Y, open sky over him) is not in the gallery: no climb is started for him (town 2: 47 failed climbs from 33 to 51 blocks off). L4 a body in his heading and one at the shaft's foot are.
const ORIGIN = [61, 20], ROCK = (x, y, z) => (y >= 36 && y < GROUND_Y ? 1 : 0), SKY = () => 0;
assert.equal(inGallery({x: 120.5, y: 39.4, z: 90.5}, ORIGIN, SKY), false, "L3 wading, open sky: not in the gallery");
assert.equal(inGallery({x: 63.5, y: 34, z: 20.5}, ORIGIN, ROCK), true, "L4 in a heading, rock overhead: in the gallery");
assert.equal(inGallery({x: 61.5, y: 36, z: 20.5}, ORIGIN, SKY), true, "L4 at the shaft's foot: in the gallery");
assert.equal(inGallery({x: 63.5, y: 41, z: 20.5}, ORIGIN, ROCK), false, "L3 on the ground: not in the gallery");
const WATER = 42; // water_8 (tests/fixtures/registry_ids.json): a swimmer with water over his head is not under a roof
assert.equal(inGallery({x: 120.5, y: 36.4, z: 90.5}, ORIGIN, (x, y) => (y >= 35 && y < GROUND_Y ? WATER : 0)), false, "L3 swimming under a lake's surface: not in the gallery");
const started = [], waded = {id: 7, body: {x: 120.5, y: 39.4, z: 90.5}};
const leaver = Object.create(PitErrands.prototype);
Object.assign(leaver, {work: {rt: {g: {world: {getBlock: () => 0}}}, byPerson: new Map([[7, waded]]), start: (...args) => { started.push(args); return {}; }}});
leaver.leave({person, places: {workLot: {x0: 58, z0: 380, x1: 64, z1: 386}}}, {});
assert.equal(started.length, 0, "L3 leave() starts no climb for a body wading outside the pit");
console.log("pitleave ok");
