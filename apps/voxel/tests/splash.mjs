// Splashes without a browser: the player reports entering and leaving water ("splash", "leave_water"), the strength and the sound tier scale with the
// speed of the entry, the drips of a wet body, and no splash for a teleport, a spectator or the flicker of a waterline.
// Run: node tests/splash.mjs
import assert from "node:assert/strict";
import {Player} from "../src/game/player.js";
import {Splashes, splashStrength, splashPlan, dripRates} from "../src/game/effects/splashes.js";
import {ID} from "../src/game/blocks.js";

const DT = 1 / 60;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** A world of cells: a function (x, y, z) -> id. */
const worldOf = cell => ({getBlock: (x, y, z) => cell(x, y, z), minY: -64});
/** A pool: stone below y 40 everywhere, water from 40 to 44 (surface at 44) for z < 0, a bank (stone to y 44, top at 44) for z >= 0. */
const pool = worldOf((x, y, z) => (y < 40 ? ID.stone : z >= 0 ? (y < 44 ? ID.stone : 0) : y < 44 ? ID.water_8 : 0));
const keys = () => ({isDown: () => false, wasPressed: () => false});
/** A player placed at `at` (a teleport: the first frame adopts the surroundings), run for `seconds`, with its events. */
function run(at, seconds, {mode = "survival", vy = 0, vz = 0, keysDown = []} = {}) {
  const p = new Player(), events = [], input = {isDown: a => keysDown.includes(a), wasPressed: () => false};
  p.mode = mode; p.teleport(...at); p.body.vy = vy; p.body.vz = vz;
  const ctx = {glider: false, emit: (type, data) => events.push({type, data})};
  p.update(DT, pool, input, ctx); p.body.vy = vy; p.body.vz = vz; // the first frame adopts the start; the push starts after it
  for (let i = 0; i < Math.round(seconds / DT); i++) p.update(DT, pool, input, ctx);
  return {p, events};
}
const splashes = events => events.filter(e => e.type === "splash").map(e => e.data);

test("pure parts: strength by speed, the sound tier, the drip rates", () => {
  assert.ok(Math.abs(splashStrength(-1, 4.4) - 0.19) < 0.01);
  assert.equal(splashStrength(-40, 0), 1);
  assert.equal(splashStrength(5, 0), 0, "rising is no splash");
  assert.equal(splashPlan(0.1).sound, "splash_plop");
  assert.equal(splashPlan(0.4).sound, "splash");
  assert.equal(splashPlan(1).sound, "splash_big");
  const vol = [0, 0.1, 0.3, 0.32, 0.5, 0.6, 0.8, 1].map(s => splashPlan(s).volume);
  assert.ok(vol.every(v => v > 0.4 && v < 1.2), `volumes ${vol}`);
  assert.ok(dripRates(3, 3).drops > dripRates(0.5, 3).drops, "fewer drips as it dries");
});

test("a fall into the pool: one splash, and the harder the fall the bigger the strength", () => {
  const strengths = [2, 5, 20].map(h => {
    const {events} = run([0.5, 44 + h, -5.5], 6);
    const s = splashes(events);
    assert.equal(s.length, 1, `${h} blocks: ${s.length} splashes`);
    return splashStrength(s[0].vy, s[0].speed);
  });
  assert.ok(strengths[0] < strengths[1] && strengths[1] < strengths[2], `strengths ${strengths}`);
  assert.equal(splashPlan(strengths[0]).sound, "splash", "2 blocks: a splash");
  assert.equal(splashPlan(strengths[1]).sound, "splash_big", "5 blocks: a big one");
  assert.equal(splashPlan(strengths[2]).sound, "splash_big", "20 blocks: a big one");
});

test("walking in makes a plop, sprinting in a splash", () => {
  const walk = run([0.5, 44, 1.5], 3, {keysDown: ["forward"]});
  const w = splashes(walk.events);
  assert.equal(w.length, 1, "one splash walking in");
  assert.equal(splashPlan(splashStrength(w[0].vy, w[0].speed)).sound, "splash_plop", `walking in: vy ${w[0].vy.toFixed(1)}, speed ${w[0].speed.toFixed(1)}`);
  const sprint = run([0.5, 44, 1.5], 3, {keysDown: ["forward", "sprint"]});
  const s = splashes(sprint.events);
  assert.equal(s.length, 1, "one splash sprinting in");
  assert.ok(splashStrength(s[0].vy, s[0].speed) > splashStrength(w[0].vy, w[0].speed), "sprinting in is stronger than walking in");
});

test("no splash for a spawn in the water, or in spectator mode", () => {
  assert.equal(splashes(run([0.5, 41, -5.5], 1).events).length, 0, "a teleport into water");
  assert.equal(splashes(run([0.5, 60, -5.5], 3, {mode: "spectator"}).events).length, 0, "spectator");
});

test("leaving the water after a swim reports it and starts the drips; the dripping runs out", () => {
  const {p, events} = run([0.5, 41, -1.5], 1.5); // in the water, treading
  assert.equal(p.inWater, true);
  const out = [];
  const ctx = {glider: false, emit: (type, data) => out.push({type, data})};
  const input = {isDown: a => a === "forward" || a === "jump", wasPressed: () => false};
  p.yaw = Math.PI; // toward +z, the bank
  for (let i = 0; i < 360 && !out.some(e => e.type === "leave_water"); i++) p.update(DT, pool, input, ctx);
  const leave = out.find(e => e.type === "leave_water");
  assert.ok(leave, "leave_water reported");
  assert.ok(leave.data.wet > 1, `wet for ${leave.data.wet.toFixed(2)} s`);
  assert.ok(p.dripTime > 1 && p.dripTime <= 4, `drips for ${p.dripTime.toFixed(2)} s`);
  const before = p.dripTime;
  for (let i = 0; i < 60; i++) p.update(DT, pool, keys(), {glider: false, emit() {}});
  assert.ok(p.dripTime < before - 0.5, "the dripping runs out");
});

/** A game with only what Splashes touches: sounds, the water (a pool of cells y < 44 for z < 0), settings, a player, creatures and drops. */
function stubGame() {
  const sounds = [], looks = [], bubbles = [], sprites = [], rings = [];
  const world = {getBlock: pool.getBlock};
  const water = {isWater: id => id === ID.water_8, surfaceAbove: (x, y, z) => (pool.getBlock(x, y, z) === ID.water_8 ? 43.9 : null),
    ripples: {ring: (at, o) => rings.push({at, ...o})}, splash: (x, y, z, s) => looks.push({x, y, z, s}), entryBubbles: (x, y, z, s) => bubbles.push(s)};
  const g = {world, settings: {fxSplash: true, fxBubbles: true}, weather: {puddleLevel: 0}, mobs: {list: []}, drops: {list: []}, audio: {context: null}, fx: {tint: () => 1},
    player: new Player(), sound: (name, x, y, z, o) => sounds.push({name, x, y, z, volume: o?.volume, pitch: o?.pitch})};
  return {g, sounds, looks, bubbles, sprites, rings, splashes: new Splashes(g, water, {add: s => sprites.push(s)})};
}

test("the splash of the player: sound by tier at the water surface, a picture, bubbles; no picture when the setting is off", () => {
  const {g, sounds, looks, bubbles, splashes} = stubGame();
  splashes.playerEnters({vy: -2, speed: 4.4, x: 0.5, y: 43.8, z: -0.5});
  splashes.playerEnters({vy: -25, speed: 0, x: 0.5, y: 43.8, z: -0.5});
  assert.deepEqual(sounds.map(s => s.name), ["splash_plop", "splash_big"]);
  assert.ok(sounds.every(s => s.y === 43.9 && s.volume > 0.5), "at the surface, audible");
  assert.equal(looks.length, 2); assert.ok(looks[1].s > looks[0].s);
  assert.equal(bubbles.length, 2);
  g.settings.fxSplash = false; g.settings.fxBubbles = false;
  splashes.playerEnters({vy: -25, speed: 0, x: 0.5, y: 43.8, z: -0.5});
  assert.equal(sounds.length, 3, "the sound stays on"); assert.equal(looks.length, 2); assert.equal(bubbles.length, 2);
  splashes.playerEnters({vy: -25, speed: 0, x: 0.5, y: 60, z: 5.5}); // dry land: nothing
  assert.equal(sounds.length, 3);
});

test("creatures and items splash once when they go into water, smaller than the player", () => {
  const {g, sounds, looks, splashes} = stubGame();
  g.player.body.x = 0; g.player.body.y = 44; g.player.body.z = 0;
  const cow = {body: {x: 0.5, y: 46, z: -2.5, w: 0.9, h: 1.4, vx: 1, vy: 0, vz: 0}}, stone = {body: {x: 1.5, y: 46, z: -3.5, w: 0.25, h: 0.25, vx: 0, vy: 0, vz: 0}};
  g.mobs.list.push(cow); g.drops.list.push(stone);
  splashes.watch(); // first look: both in the air
  assert.equal(sounds.length, 0);
  for (const e of [cow, stone]) { e.body.y = 43.5; e.body.vy = -16; }
  splashes.watch();
  assert.equal(sounds.length, 2, "one each");
  assert.ok(sounds.every(s => /^splash/.test(s.name)));
  const strongest = splashStrength(-16, 1) ;
  assert.ok(looks[0].s <= strongest && looks[1].s < looks[0].s, `cow ${looks[0].s} stone ${looks[1].s}`);
  splashes.watch(); assert.equal(sounds.length, 2, "no second splash while they stay in the water");
  cow.body.y = 46; splashes.watch(); cow.body.y = 43.5; cow.body.vy = -10; splashes.watch();
  assert.equal(sounds.length, 2, "the cooldown holds back a creature that bobs at the waterline");
});

test("a creature wading through water pushes rings out on the surface: not too often, not far away, not with the effects off", () => {
  const {g, rings, splashes} = stubGame();
  g.player.body.x = 0; g.player.body.y = 44; g.player.body.z = 0;
  const cow = {body: {x: 0.5, y: 43.5, z: -2.5, w: 0.9, h: 1.4, vx: 1, vy: 0, vz: 0}}, far = {body: {x: 0.5, y: 43.5, z: -20.5, w: 0.9, h: 1.4, vx: 1, vy: 0, vz: 0}}, still = {body: {x: 3.5, y: 43.5, z: -2.5, w: 0.9, h: 1.4, vx: 0, vy: 0, vz: 0}};
  g.mobs.list.push(cow, far, still);
  splashes.watch(); splashes.watch();
  assert.equal(rings.length, 1, "one ring from the creature that moves near the player; the far one and the still one make none");
  assert.deepEqual(rings[0].at, [0.5, 43.9, -2.5]);
  assert.ok(rings[0].strength > 0 && rings[0].radius > 0 && rings[0].life > 0);
  g.settings.fxSplash = false; cow.fxWade = 0; splashes.watch();
  assert.equal(rings.length, 1, "no ring with the splash effects off");
});

test("a wet player drips: drops and drip sounds while dripTime runs, none when dry", () => {
  const {g, sounds, sprites, splashes} = stubGame();
  splashes.drip(1 / 60); assert.equal(sounds.length + sprites.length, 0, "dry");
  g.player.dripTime = g.player.dripMax = 3;
  for (let i = 0; i < 180; i++) splashes.drip(1 / 60);
  assert.ok(sprites.length > 5, `${sprites.length} drops`);
  assert.ok(sounds.length > 1 && sounds.every(s => s.name === "water_drip"), `${sounds.length} drips`);
});

console.log(`${passed} tests passed`);
