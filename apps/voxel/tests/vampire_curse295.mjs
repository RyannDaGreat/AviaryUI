// The vampire's curse (vampire/curse.js): a bite of a Vampire or the Lord may turn the player; bitten for a time, then a vampire: faster at night, burning in the sun, left alone by the
// castle's vampires; a Plague Cure or death lifts it. Pure rules, the state machine on a stand-in game, and the real vampire creature on a block world (no browser).
// Run: node apps/voxel/tests/vampire_curse295.mjs   (exit code 1 on failure)
import assert from "node:assert/strict";
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {CASTLE} from "../src/game/vampire/place.js";
import {mobPlayerView} from "../src/game/targeting.js";
import {STAGE, TURN_SECONDS, SUN_EVERY, SUN_DAMAGE, NIGHT_SPEED, bitCurses, speedOf, curseClock, Vampirism} from "../src/game/vampire/curse.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** A stand-in game: a survival player, a world with a given sky light, what was said, hurt and consumed. */
function fakeGame({sky = 15, mode = "survival"} = {}) {
  const log = {said: [], hurt: [], consumed: 0};
  const g = {
    player: {mode, dead: false, vampire: false, curseSpeed: 1, body: {x: 0, y: 0, z: 0, h: 1.8}}, inventory: {armor: {head: null}},
    world: {getBlock: () => 0, getLight: () => ({sky, block: 0})}, mobs: {hooks: {consumeHeld: () => { log.consumed++; }}},
    say: t => log.said.push(t), hurtPlayer: (...a) => { log.hurt.push(a); return true; },
  };
  g.vampirism = new Vampirism(g);
  return {g, log, v: g.vampirism};
}
const withRandom = (value, fn) => { const real = Math.random; Math.random = () => value; try { return fn(); } finally { Math.random = real; } };

test("pure rules: who curses, the speed, the clock", () => {
  assert.ok(bitCurses("vampire", 0.1) && !bitCurses("vampire", 0.5) && bitCurses("vampire_lord", 0.5) && !bitCurses("vampire_thrall", 0) && !bitCurses("zombie", 0));
  assert.equal(speedOf("well", 0), 0); assert.ok(speedOf("bitten", 1) < 0); assert.equal(speedOf("vampire", 0), NIGHT_SPEED); assert.equal(speedOf("vampire", 1), 0);
  assert.deepEqual(curseClock({stage: "bitten", left: 10}, 4), {stage: "bitten", left: 6, turned: false});
  assert.deepEqual(curseClock({stage: "bitten", left: 1}, 4), {stage: "vampire", left: 0, turned: true});
  assert.deepEqual(curseClock({stage: "well", left: 0}, 4), {stage: "well", left: 0, turned: false});
});
test("a bite curses, the bitten stage runs out into a vampire, and says so", () => {
  const {g, log, v} = fakeGame();
  withRandom(0.99, () => v.bitten("vampire")); assert.equal(v.stage, STAGE.well, "an unlucky bite leaves nothing");
  withRandom(0.1, () => v.bitten("vampire")); assert.equal(v.stage, STAGE.bitten); assert.equal(log.said.length, 1);
  for (let t = 0; t < TURN_SECONDS - 1; t += 1) v.update(1, 1);
  assert.equal(v.stage, STAGE.bitten); assert.ok(g.player.curseSpeed < 1, "slowed while bitten");
  v.update(2, 1);
  assert.equal(v.stage, STAGE.vampire); assert.equal(g.player.vampire, true); assert.equal(log.said.length, 2);
});
test("a vampire is quicker at night and slows in the day", () => {
  const {g, v} = fakeGame(); v.stage = STAGE.vampire;
  v.update(0.1, 0); assert.equal(g.player.curseSpeed, 1 + NIGHT_SPEED);
  v.update(0.1, 1); assert.equal(g.player.curseSpeed, 1);
});
test("a vampire burns under the open sun every SUN_EVERY seconds, not in shade, not in night", () => {
  const burns = (sky, day, seconds = 6) => { const {log, v} = fakeGame({sky}); v.stage = STAGE.vampire; for (let t = 0; t < seconds; t += 0.1) v.update(0.1, day); return log.hurt; };
  const sun = burns(15, 1);
  assert.ok(sun.length >= Math.floor(6 / SUN_EVERY), `${sun.length} burns`); assert.equal(sun[0][0], SUN_DAMAGE); assert.equal(sun[0][4], "sunlight");
  assert.equal(burns(10, 1).length, 0, "shade"); assert.equal(burns(15, 0).length, 0, "night");
});
test("a Plague Cure lifts either stage; nothing else does; a creative player is never cursed; death ends it", () => {
  for (const stage of [STAGE.bitten, STAGE.vampire]) {
    const {g, log, v} = fakeGame(); v.stage = stage; v.left = 50; g.player.vampire = stage === STAGE.vampire;
    assert.equal(v.cureSelf({key: "bread"}), false); assert.equal(v.stage, stage);
    assert.equal(v.cureSelf({key: "antidote"}), true); assert.equal(v.stage, STAGE.well); assert.equal(g.player.vampire, false); assert.equal(log.consumed, 1);
  }
  const creative = fakeGame({mode: "creative"}); withRandom(0, () => creative.v.bitten("vampire_lord")); assert.equal(creative.v.stage, STAGE.well);
  const dying = fakeGame(); dying.v.stage = STAGE.vampire; dying.g.player.vampire = true; dying.g.player.dead = true; dying.v.update(0.1, 1);
  assert.equal(dying.v.stage, STAGE.well); assert.equal(dying.g.player.vampire, false);
});
test("the creature manager's view of the player says whether they are a vampire", () => {
  const body = {x: 0, y: 0, z: 0, w: 0.6, h: 1.8};
  assert.equal(mobPlayerView({body, yaw: 0, dead: false, mode: "survival", vampire: true}).vampire, true);
  assert.equal(mobPlayerView({body, yaw: 0, dead: false, mode: "survival"}).vampire, false);
});

/* the real vampire creature on a flat world, in the dark, with a player on the castle's grounds */
class Flat { constructor() { Object.assign(this, {minY: -64, seed: "penguin"}); } getBlock(x, y, z) { return y < 0 ? ID.stone : 0; } getLight() { return {sky: 0, block: 0}; } raycast() { return null; } }
function bitesIn(seconds, vampire) {
  const bites = [], mobs = new Mobs(new THREE.Scene(), new Flat(), {sound() {}, drop() {}, particles: {add() {}, burst() {}}, shoot() {}, say() {}, shake() {}, hurtPlayer: (a, fx, fz, k, tag) => bites.push(tag)});
  const x0 = CASTLE.x, z0 = CASTLE.z, p = {x: x0 - 6, y: 0, z: z0, w: 0.6, h: 1.8, yaw: 0, dead: false, vampire};
  mobs.spawn("vampire", x0 + 0.5, 0, z0 + 0.5, {home: [x0, z0]});
  for (let t = 0; t < seconds; t += 0.05) mobs.update(0.05, {player: p, timeOfDay: 0.75, day: 0, lamp: 0, heldKey: null, spawning: false});
  return bites.length;
}
test("a castle vampire bites a player in the dark, and leaves a cursed one alone", () => {
  const plain = bitesIn(12, false), kin = bitesIn(12, true);
  console.log(`     bites in 12 s: ${plain} on a player, ${kin} on a vampire`);
  assert.ok(plain > 0, "it bites a plain player"); assert.equal(kin, 0);
});
console.log(`${passed} tests passed`);
