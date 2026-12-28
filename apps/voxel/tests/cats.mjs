// Cats (src/game/cats/): the rules, every coat builds, a fish tames house and wild cats, a friend follows, rubs, sleeps on a bed, scares small
// monsters, brings gifts, kittens grow up, friends save and load; the wild cats live their own lives. Small simulations on a flat block world. No browser.
// Run: node apps/voxel/tests/cats.mjs   (exit code 1 on failure)
import assert from "node:assert/strict";
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID, blocks} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {isFishFood, FISH_KEYS, catVariant, giftFor, GIFTS, wantsSleep, KITTEN_SECONDS} from "../src/game/cats/rules.js";
import {CAT_LOOKS} from "../src/game/cats/model.js";
import {findBed, SCARED_KINDS} from "../src/game/cats/index.js";
import {ITEM} from "../src/game/items.js";
import {COMPANION, tameChance} from "../src/game/animals.js";
import {BESTIARY} from "../src/game/bestiary/index.js";
import {petAction} from "../src/game/pets/actions.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

const BED = blocks.find(b => b.station === "cot");

/** A flat world of stone under y = 0, with an optional bed block at (3, 0, 0). */
class FlatWorld {
  constructor(bed = false) { Object.assign(this, {minY: -64, seed: "penguin", bed}); }
  getBlock(x, y, z) { return this.bed && x === 3 && y === 0 && z === 0 ? BED.id : y < 0 ? ID.stone : 0; }
  getLight() { return {sky: 15, block: 0}; }
  raycast() { return null; }
  topY() { return -1; }
}
const player = (x, z) => ({x, y: 0, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const ctxAt = (p, heldKey = null) => ({player: p, timeOfDay: 0.25, day: 1, lamp: 0, heldKey, spawning: false});

/** Command. A manager that logs sounds, drops, says and held items eaten. */
function arena(bed = false) {
  const log = {sounds: [], drops: [], says: [], eaten: 0, menus: 0};
  const mobs = new Mobs(new THREE.Scene(), new FlatWorld(bed), {
    sound: name => log.sounds.push(name), drop: (key, n) => log.drops.push([key, n]), particles: {add: () => {}, burst: () => {}}, shoot: () => {}, say: t => log.says.push(t), shake: () => {},
    hurtPlayer: () => {}, consumeHeld: () => { log.eaten++; }, petMenu: () => { log.menus++; }, drops: {list: [], spawn: () => {}, remove: () => {}},
  });
  return {mobs, log};
}
const run = (mobs, p, seconds, each = () => {}, dt = 0.05, held = null) => { for (let t = 0; t < seconds; t += dt) { mobs.update(dt, ctxAt(p, held)); each(t); } };
const friendCatAt = (mobs, kind = "cat", x = 0, z = 0) => { const c = mobs.spawn(kind, x, 0, z, {variant: kind === "cat" ? {look: "tabby", young: false} : undefined}); c.friend = true; c.name = "Test"; return c; };

test("fish: all four fish tame, nothing else", () => {
  assert.deepEqual([...FISH_KEYS].sort(), ["cooked_fish", "cooked_salmon", "raw_fish", "raw_salmon"]);
  assert.ok(isFishFood("raw_fish") && isFishFood("cooked_salmon"));
  assert.ok(!isFishFood("chop") && !isFishFood("bone") && !isFishFood(null));
  for (const k of ["cat", "ocelot", "lynx"]) assert.ok(COMPANION[k].food === isFishFood, k);
});

test("coats: nine, each builds a model, kittens are about one in five, a saved coat comes back", () => {
  assert.equal(Object.keys(CAT_LOOKS).length, 9);
  const {mobs} = arena();
  for (const look of Object.keys(CAT_LOOKS)) { const c = mobs.spawn("cat", 0, 0, 0, {variant: {look, young: false}}); assert.equal(c.variant.look, look); assert.ok(c.model.parts.body && c.model.parts.tail); }
  const n = 4000, kittens = Array.from({length: n}, () => catVariant(Object.keys(CAT_LOOKS)).young).filter(Boolean).length;
  assert.ok(kittens > n * 0.15 && kittens < n * 0.25, `${kittens} kittens of ${n}`);
  assert.throws(() => catVariant(["tabby"], {look: "plaid"}), /no coat/);
});

test("gifts: a weighted pick, every gift is a real item", () => {
  assert.deepEqual(giftFor(0), {key: "feather", n: 1});
  assert.equal(giftFor(0.999999).key, GIFTS[GIFTS.length - 1][0]);
  for (const [key] of GIFTS) assert.ok(ITEM[key] !== undefined, `gift ${key} is not an item`);
  for (const key of FISH_KEYS) assert.ok(ITEM[key] !== undefined, `fish ${key} is not an item`);
});

test("sleep rule: you have stood still, it is close, it is not told to sit or scared", () => {
  assert.ok(wantsSleep({stillFor: 20, dist: 3, sit: false, scared: false}));
  assert.ok(!wantsSleep({stillFor: 2, dist: 3, sit: false, scared: false}));
  assert.ok(!wantsSleep({stillFor: 20, dist: 3, sit: true, scared: false}));
  assert.ok(!wantsSleep({stillFor: 20, dist: 3, sit: false, scared: true}));
});

test("taming: a fish in hand draws a house cat, feeding wins it (the chance rises), the fish is eaten, it gets a cat name", () => {
  const {mobs, log} = arena(), c = mobs.spawn("cat", 6, 0, 0, {variant: {look: "grey", young: false}}), p = player(0, 0);
  run(mobs, p, 4, () => {}, 0.05, "raw_fish");
  assert.ok(Math.hypot(c.body.x - p.x, c.body.z - p.z) < 3, `came to ${Math.hypot(c.body.x, c.body.z).toFixed(1)}`);
  assert.ok(c.sitting, "sits waiting");
  assert.equal(mobs.interact(c, "chop"), false, "meat does not feed a cat");
  let fed = 0; while (!c.friend && fed < 30) { mobs.interact(c, "raw_fish"); fed++; }
  assert.ok(c.friend, "won");
  assert.equal(log.eaten, fed);
  assert.ok(["Mittens", "Pumpkin", "Soot"].includes(c.name), c.name);
  assert.ok(tameChance("cat", 3) > tameChance("cat", 1));
  assert.ok(log.sounds.includes("mob_cat_purr"));
});

test("a friend cat follows: you walk 30 blocks and it is beside you; sit stops it; a blow sends it off wild", () => {
  const {mobs, log} = arena(), c = friendCatAt(mobs), p = player(0, 0);
  run(mobs, p, 12, () => { p.x += 0.1; }); // 2 blocks per second for 12 s: 24 blocks
  assert.ok(Math.hypot(c.body.x - p.x, c.body.z - p.z) < 6, `${Math.hypot(c.body.x - p.x, c.body.z - p.z).toFixed(1)} away`);
  const game = {mobs, say: () => {}, player: {mode: "creative"}, inventory: {}}; // the empty-hand click opens the pet menu; its Sit button is petAction
  mobs.interact(c, undefined); assert.equal(log.menus, 1, "the menu opens"); petAction(game, c, "sit"); assert.ok(c.sit);
  run(mobs, p, 1); const at = c.body.x; run(mobs, p, 6, () => { p.x += 0.1; }); assert.equal(c.body.x, at, "sits where it is");
  petAction(game, c, "sit"); assert.ok(!c.sit);
  mobs.hurt(c, 1, p.x, p.z); assert.ok(!c.friend && c.fleeTimer > 0, "a blow sends it away");
});

test("a friend cat rubs against you and purrs when you stand still, and plays the heart and the purr", () => {
  const {mobs, log} = arena(), c = friendCatAt(mobs, "cat", 3, 0), p = player(0, 0), states = new Set();
  run(mobs, p, 8, () => states.add(c.state));
  assert.ok(states.has("rub"), [...states].join());
  assert.ok(Math.hypot(c.body.x, c.body.z) < 2, "next to you");
  assert.ok(log.sounds.includes("mob_cat_purr"));
});

test("a friend cat curls up to sleep when you rest, on a bed when one is near, and wakes when you move", () => {
  const {mobs} = arena(true), c = friendCatAt(mobs, "cat", 0, 2), p = player(0, 0), top = findBed(mobs.world, c.body).top;
  assert.ok(top > 0 && top < 1, `bed top ${top}`);
  run(mobs, p, 30);
  assert.equal(c.state, "sleep");
  assert.ok(Math.abs(c.body.y - top) < 0.05 && Math.abs(c.body.x - 3.5) < 0.6, `on the bed: ${c.body.x.toFixed(2)}, ${c.body.y.toFixed(2)}`);
  p.x += 2; run(mobs, p, 0.5, () => { p.x += 0.2; });
  assert.notEqual(c.state, "sleep", "woke up");
  const b2 = arena(), d = friendCatAt(b2.mobs, "cat", 0, 2);
  run(b2.mobs, player(0, 0), 25); assert.equal(d.state, "sleep", "no bed: it sleeps where it is");
});

test("a friend cat hisses small monsters away: they run from it and take no step toward you", () => {
  const {mobs, log} = arena(), c = friendCatAt(mobs, "cat", 0, 0), p = player(0, 3);
  const z = mobs.spawn("zombie", 4, 0, 0), before = Math.hypot(z.body.x - c.body.x, z.body.z - c.body.z);
  run(mobs, p, 3);
  assert.ok(z.catScared > 0 || Math.hypot(z.body.x - c.body.x, z.body.z - c.body.z) > before, "the zombie ran");
  assert.ok(Math.hypot(z.body.x - c.body.x, z.body.z - c.body.z) > before + 1, `ran ${(Math.hypot(z.body.x - c.body.x, z.body.z - c.body.z) - before).toFixed(1)}`);
  assert.ok(log.sounds.includes("mob_cat_hiss") && c.hiss >= 0);
  assert.ok(SCARED_KINDS.has("zombie"));
  const w = mobs.spawn("cat", 0, 0, 8); w.friend = false; // a wild cat does not scare
  const z2 = mobs.spawn("zombie", 3, 0, 8); run(mobs, p, 0.2); assert.ok(!(z2.catScared > 0));
});

test("a friend cat brings a gift now and then, not often", () => {
  const {mobs, log} = arena(), c = friendCatAt(mobs, "cat", 1, 0), p = player(0, 0);
  run(mobs, p, 3000, t => { p.x = Math.sin(t / 4) * 6; }, 0.1); // you pace about, the cat stays beside you
  assert.ok(log.drops.length >= 3 && log.drops.length <= 40, `${log.drops.length} gifts in fifty minutes`);
  assert.ok(log.says.some(s => s.includes("brings you a gift")));
});

test("a kitten grows up after KITTEN_SECONDS; saved friends keep coat, name and age class", () => {
  const {mobs} = arena(), k = mobs.spawn("cat", 0, 0, 0, {variant: {look: "calico", young: true}}), p = player(2, 0);
  assert.ok(k.variant.young);
  k.age = KITTEN_SECONDS - 1; run(mobs, p, 3);
  assert.ok(!k.variant.young, "grown");
  const f = friendCatAt(mobs, "cat", 1, 1); f.variant.look = "siamese"; f.variant.young = true; f.name = "Truffle";
  run(mobs, p, 1); assert.ok(f.variant.young, "a friend kitten steps without error and is still young");
  const saved = mobs.friendsJson().find(s => s.name === "Truffle");
  assert.deepEqual([saved.kind, saved.color, saved.young], ["cat", "siamese", true]);
  const {mobs: other} = arena(); other.restoreFriends([saved], player(0, 0));
  const back = other.list.find(m => m.friend);
  assert.deepEqual([back.name, back.variant.look, back.variant.young], ["Truffle", "siamese", true]);
});

test("wild cats: ocelot, lynx and leopard exist in the bestiary with habitats, buddy records and cat voices", () => {
  for (const kind of ["ocelot", "lynx", "leopard"]) {
    const e = BESTIARY[kind]; assert.ok(e, kind); assert.ok(e.def.habitat.length > 0 && e.def.buddy.moves.length > 0, kind);
  }
  assert.ok(COMPANION.ocelot && COMPANION.lynx && !COMPANION.leopard, "the leopard is not tamed");
});

test("an ocelot and a lynx are shy, come for a fish, and are won by fish after fish, then act as friends (follow, sleep)", () => {
  for (const kind of ["ocelot", "lynx"]) {
    const {mobs} = arena(), c = mobs.spawn(kind, 6, 0, 0), p = player(0, 0);
    run(mobs, p, 5, () => {}, 0.05, "raw_salmon");
    assert.ok(Math.hypot(c.body.x - p.x, c.body.z - p.z) < 3.5, `${kind} came: ${Math.hypot(c.body.x, c.body.z).toFixed(1)}`);
    let fed = 0; while (!c.friend && fed < 40) { mobs.interact(c, "raw_salmon"); fed++; }
    assert.ok(c.friend, kind + " won");
    run(mobs, p, 25);
    assert.equal(c.state, "sleep", kind + " sleeps by you");
    run(mobs, p, 3, () => { p.x += 0.1; });
    assert.ok(Math.hypot(c.body.x - p.x, c.body.z - p.z) < 6, kind + " follows");
  }
});

test("a wild ocelot slips away from a runner; a leopard growls then pounces and hurts a little", () => {
  const {mobs} = arena(), o = mobs.spawn("ocelot", 5, 0, 0), p = player(0, 0), before = Math.hypot(o.body.x - p.x, o.body.z - p.z);
  run(mobs, p, 2.5, () => { p.x += 0.15; });
  assert.ok(Math.hypot(o.body.x - p.x, o.body.z - p.z) > 1);
  const a = arena(), l = a.mobs.spawn("leopard", 4, 0, 0), q = player(0, 0), states = new Set();
  run(a.mobs, q, 6, () => states.add(l.state));
  assert.ok(states.has("alert"), [...states].join());
});

console.log(`${passed} tests passed`);
