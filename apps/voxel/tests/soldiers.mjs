// Soldier gnomes (alive/soldiers.js): which gnomes are soldiers, how they look, and small simulations on a flat block world: a soldier fights back when the player
// strikes a gnome of its village (and its peaceful neighbours run), defends the village against a hostile creature, goes after an Unwelcome player on sight,
// never flees, and a peaceful gnome is left alone. No browser.
// Run: node apps/voxel/tests/soldiers.mjs   (exit code 1 on failure)
import assert from "node:assert/strict";
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {isSoldier, unwelcome, culpritOf, soldierTag, SOLDIER_LOOK, SOLDIER_TOUGHNESS, ANGRY, PEACEFUL_FLEE} from "../src/game/alive/soldiers.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** Pure helper: the first n spawn keys (by counting) that are, or are not, a soldier. */
const keysWhere = (want, n) => Array.from({length: 400}, (_, i) => `gnome:${i},64,0`).filter(spawnKey => isSoldier({spawnKey}) === want).slice(0, n);
const [SOLDIER_KEY] = keysWhere(true, 1), [PEACEFUL_KEY, OTHER_PEACEFUL_KEY] = keysWhere(false, 2);

test("soldiers: about one in four village gnomes, never a wanderer or a shopkeeper, the same gnome every time", () => {
  const n = 2000, count = Array.from({length: n}, (_, i) => isSoldier({spawnKey: `gnome:${i},64,7`})).filter(Boolean).length;
  assert.ok(count > n * 0.2 && count < n * 0.3, `${count} of ${n}`);
  assert.equal(isSoldier({spawnKey: null}), false);
  assert.equal(isSoldier({spawnKey: SOLDIER_KEY, shop: "bakery"}), false);
  assert.equal(isSoldier({spawnKey: SOLDIER_KEY}), isSoldier({spawnKey: SOLDIER_KEY}));
});

test("small rules: Unwelcome is below zero, the culprit is a hostile creature near the blow else the player, the tag", () => {
  assert.ok(unwelcome(-30) && !unwelcome(0) && !unwelcome(120));
  assert.equal(culpritOf([], {x: 0, z: 0}), null);
  assert.equal(culpritOf([{body: {x: 9, z: 0}}], {x: 0, z: 0}), null);
  assert.equal(culpritOf([{body: {x: 1, z: 0}, id: 1}, {body: {x: 2.5, z: 0}, id: 2}], {x: 0, z: 0}).id, 1);
  assert.equal(soldierTag("Pell"), "Pell the guard");
});

/** A flat world of stone under y = 0. */
class FlatWorld {
  constructor() { Object.assign(this, {minY: -64, seed: "penguin"}); }
  getBlock(x, y, z) { return y < 0 ? ID.stone : 0; }
  getLight() { return {sky: 15, block: 0}; }
  raycast() { return null; }
}
const player = (x, z) => ({x, y: 0, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const ctxAt = p => ({player: p, timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: false});

/** Command. A manager whose hooks log what the soldiers do to the player; `standing` is the village's points with the player. */
function arena(standing = 0) {
  const log = {hits: [], sounds: []};
  const mobs = new Mobs(new THREE.Scene(), new FlatWorld(), {
    sound: name => log.sounds.push(name), drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, say: () => {}, shake: () => {},
    hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, tag, t: mobs.time}), standing: () => standing,
  });
  return {mobs, log};
}
const run = (mobs, p, seconds, each = () => {}, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) { mobs.update(dt, ctxAt(p)); each(t); } };
const gnome = (mobs, key, x, z) => mobs.spawn("gnome", x, 0, z, {spawnKey: key, home: [x, z]});

test("a soldier wears the soldier look and has more health; a peaceful gnome does not", () => {
  const {mobs} = arena(), s = gnome(mobs, SOLDIER_KEY, 0, 0), g = gnome(mobs, PEACEFUL_KEY, 5, 0);
  assert.ok(s.soldier && !g.soldier);
  assert.equal(s.variant.tunic, SOLDIER_LOOK.tunic); assert.equal(s.variant.soldier, true); assert.ok(["spear", "sword"].includes(s.appearance.look.tool), "a spear or a sword in hand (merged into the arm by people/designer.js)");
  assert.ok(g.appearance.outfit !== "soldier" && !g.variant.soldier); // a peaceful gnome may still carry a tool (a hunter has a spear)
  assert.equal(s.health, s.def.health * SOLDIER_TOUGHNESS); assert.equal(g.health, g.def.health);
});

test("struck by the player, a peaceful gnome runs and never hits back", () => {
  const {mobs, log} = arena(), g = gnome(mobs, PEACEFUL_KEY, 0, 0), p = player(2, 0);
  mobs.hurt(g, 1, p.x, p.z);
  let far = 0;
  run(mobs, p, 4, () => { far = Math.max(far, Math.hypot(g.body.x - p.x, g.body.z - p.z)); });
  assert.ok(far > 5, `ran ${far.toFixed(1)}`); assert.equal(log.hits.length, 0);
});

test("struck by the player, a soldier stands its ground, walks up and strikes back, again and again", () => {
  const {mobs, log} = arena(), s = gnome(mobs, SOLDIER_KEY, 0, 0), p = player(4, 0);
  mobs.hurt(s, 1, p.x, p.z);
  assert.equal(s.fleeTimer, 0, "no fleeing");
  const states = new Set();
  run(mobs, p, 6, () => states.add(s.state));
  assert.ok(states.has("charge") && states.has("strike"), [...states].join());
  assert.ok(log.hits.length >= 3, `${log.hits.length} thrusts`);
  assert.ok(log.hits.every(h => h.tag === "gnome_soldier" && h.amount > 0 && h.amount < 20));
  const gaps = log.hits.slice(1).map((h, i) => h.t - log.hits[i].t);
  assert.ok(gaps.every(d => d >= 1), `thrusts are about a second apart: ${gaps.map(d => d.toFixed(2))}`);
});

test("a blow on a peaceful gnome calls the village's soldiers: they come for the player and the other peaceful gnomes run", () => {
  const {mobs, log} = arena(), victim = gnome(mobs, PEACEFUL_KEY, 0, 0), soldier = gnome(mobs, SOLDIER_KEY, 8, 0), p = player(-3, 0);
  const bystander = gnome(mobs, OTHER_PEACEFUL_KEY, 0, 6);
  mobs.hurt(victim, 1, p.x, p.z);
  assert.equal(soldier.angry, ANGRY);
  assert.ok(bystander.fleeTimer >= PEACEFUL_FLEE - 0.01, "the bystander runs");
  run(mobs, p, 8);
  assert.ok(log.hits.length >= 1, "the soldier reached the player");
  assert.ok(Math.hypot(soldier.body.x - p.x, soldier.body.z - p.z) < 3);
});

test("the soldier calms down ANGRY seconds after the last blow and goes back to its post", () => {
  const {mobs, log} = arena(), s = gnome(mobs, SOLDIER_KEY, 0, 0), p = player(3, 0);
  mobs.hurt(s, 1, p.x, p.z);
  run(mobs, p, ANGRY + 1);
  const before = log.hits.length;
  p.x = 40;
  run(mobs, p, 20);
  assert.equal(log.hits.length, before, "no blows after the player left");
  assert.ok(Math.hypot(s.body.x, s.body.z) < 12, "back near home");
});

test("a hostile creature near the village: the soldier fights and kills it, no word of the player", () => {
  const {mobs, log} = arena(), s = gnome(mobs, SOLDIER_KEY, 0, 0), foe = mobs.spawn("zombie", 8, 0, 0, {});
  foe.health = 12;
  const p = player(40, 40);
  assert.ok(foe.def.hostile, "a zombie is hostile");
  run(mobs, p, 25);
  assert.ok(foe.removed || foe.health <= 0, `the soldier killed it: ${foe.health}`);
  assert.equal(log.hits.length, 0, "it never touched the player");
});

test("an Unwelcome player is attacked on sight by the soldiers, an ordinary one is left alone", () => {
  for (const [standing, expect] of [[-30, true], [0, false], [60, false]]) {
    const {mobs, log} = arena(standing), s = gnome(mobs, SOLDIER_KEY, 0, 0), p = player(6, 0);
    run(mobs, p, 8);
    assert.equal(log.hits.length > 0, expect, `standing ${standing}: ${log.hits.length} blows`);
  }
});

test("an Unwelcome player far away is not chased across the land", () => {
  const {mobs, log} = arena(-30), s = gnome(mobs, SOLDIER_KEY, 0, 0), p = player(40, 0);
  run(mobs, p, 8);
  assert.equal(log.hits.length, 0);
});

test("a gunshot does not stop a soldier at war: it goes on after the player instead of standing to look at the sound (owner playtest, msg 267: the guard does not fight back)", () => {
  const {mobs, log} = arena(), s = gnome(mobs, SOLDIER_KEY, 0, 0), p = player(12, 0);
  const shoot = () => { mobs.hearSound("gun_pebble", p.x, p.y + 1, p.z); mobs.hurt(s, 1, p.x, p.z); }; // the shot is loud (alive/reactions.js LOUD) and it hits
  shoot();
  let looked = 0;
  run(mobs, p, 9, t => { if (Math.round(t * 20) % 20 === 0) shoot(); if (s.look) looked++; }); // one shot a second, as a fast gun
  assert.equal(looked, 0, "it never stopped to look");
  assert.ok(log.hits.length >= 2, `${log.hits.length} blows on the player`);
});

test("a player who keeps hitting a soldier cannot keep it away: it still strikes back about as often as when left alone (the blows pushed it out of reach: 1 thrust in 10 s)", () => {
  const thrusts = hitEvery => {
    const {mobs, log} = arena(), s = gnome(mobs, SOLDIER_KEY, 0, 0), p = player(1.4, 0);
    s.health = 1e6; let next = 0;
    run(mobs, p, 10, t => { if (t >= next) { mobs.hurt(s, 1, p.x, p.z); next += hitEvery; } });
    return log.hits.length;
  };
  const alone = thrusts(1e6), spammed = thrusts(0.25);
  assert.ok(alone >= 8, `${alone} thrusts left alone`);
  assert.ok(spammed >= alone * 0.8, `${spammed} thrusts against a blow every quarter second, ${alone} left alone`);
});

console.log(`${passed} tests passed`);
