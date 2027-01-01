// The hunter's walk and work, on real Mobs and real block rays on a flat world (no browser): nearMobStep keeps up with a moving creature; the hunter errand finds game by sight,
// closes in, shoots, follows, finishes, picks up the meat, the hide and the arrows, and carries them to a crate. Items are counted: pack + air + ground + crate stay the same.
// Run: node tests/actor_hunt.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {World} from "../src/game/world.js";
import {ID} from "../src/game/blocks.js";
import "../src/game/summon/register.js";
import {ITEM} from "../src/game/items.js";
import {Inventory, newStack} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {Actor} from "../src/game/actor/actor.js";
import {Errand} from "../src/game/actor/errands.js";
import {Arrows} from "../src/game/actor/arrows.js";
import {nearMobStep, standSpotFor} from "../src/game/frontier/world/actorwork.js";
import {huntTools} from "../src/game/frontier/world/huntwork.js";
import {huntSteps} from "../src/game/actor/hunt.js";
import {items} from "../src/game/items.js";
import {CONTAINER_SLOTS} from "../src/game/blockwork.js";
import {inventoryOver} from "../src/game/inventory.js";
import {mobReachOf, FIST_REACH} from "../src/game/mobwork.js";
import {REACH} from "../src/game/blockwork.js";
import {distance, eyeOf, nearestPointOnBody} from "../src/game/actor/reach.js";
import {fellsCarcass, CARCASS_SECONDS} from "../src/game/carcass.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
/** Seconds of one tick, and the longest a test errand may run (a hard stop so a bug fails instead of hanging). */
const DT = 0.05, MAX_SECONDS = 400;
/** Blocks per second of the stand-in walker (the body layer's own speed is not in this test: no Frontier here). Only the order of magnitude matters: a villager walks slower than a deer runs. */
const WALKER_SPEED = 1.7;
/** The cell of the crate the hunter carries the catch to. */
const CRATE = {x: 2, y: 0, z: 0};

/** The bodies of people the herds run from in a test (the world's `hooks.walkers`); none unless a test names them. */
let walkerBodies = null;

/** A flat world: grass at y = -1, open air above, everything lit. */
class FlatWorld {
  constructor() { Object.assign(this, {minY: -64, seed: "penguin", terrain: {age: {id: "frontier"}}, raycast: World.prototype.raycast, testBoxes: World.prototype.testBoxes}); }
  getBlock(x, y, z) { return x === CRATE.x && y === CRATE.y && z === CRATE.z ? ID.crate : y < -1 ? ID.stone : y === -1 ? ID.grass : 0; }
  getLight() { return {sky: 15, block: 0}; }
  topY() { return -1; }
}

/** A stand-in walker (errands.js walker): moves the body straight toward the spot at WALKER_SPEED and says arrived within 0.3 blocks. */
const straightWalker = body => {
  let spot = null;
  return {step(actor, to, dt) {
    spot = to;
    const dx = to.x - body.x, dz = to.z - body.z, d = Math.hypot(dx, dz);
    if (d < 0.3) return {arrived: true, blocked: false};
    const k = Math.min(1, WALKER_SPEED * dt / d); body.x += dx * k; body.z += dz * k;
    return {arrived: false, blocked: false};
  }, release() { spot = null; }};
};

/** A field with a villager (an actor with a pack) at the origin, real creatures, drops and arrows. */
function field({pack = []} = {}) {
  const world = new FlatWorld(), drops = new DropList();
  const mobs = new Mobs(new THREE.Scene(), world, {
    sound: () => {}, drop: (key, n, x, y, z) => drops.spawn(newStack(ITEM[key], n), [x, y, z], [0, 0, 0]), particles: {add: () => {}, burst: () => {}}, shoot: () => {},
    say: () => {}, shake: () => {}, hurtPlayer: () => {}, consumeHeld: () => {}, drops, walkers: () => (walkerBodies ?? []),
  });
  const inv = new Inventory(), body = {x: 0.5, y: 0, z: 0.5, w: 0.6, h: 1.25};
  pack.forEach(([key, n = 1], i) => { inv.slots[i] = newStack(ITEM[key], n); });
  const realm = {world, drops, containers: new Map(), bodies: () => [body, ...mobs.list.map(m => m.body)], rng: () => 0.5, mobs, rayShot: (o, d, l) => world.raycast(o, d, l), fx: () => {}};
  realm.arrows = new Arrows(realm);
  const actor = new Actor({realm, body, inventory: inv, name: "Bram"});
  return {world, drops, mobs, inv, body, realm, actor};
}

/** Runs an errand with the stand-in walker, `moveMob(t)` called each tick to move creatures, until it is over. Returns the seconds it took. */
function run(f, steps, moveMob = () => {}) {
  const errand = new Errand(f.actor, steps, straightWalker(f.body));
  let t = 0;
  for (; t < MAX_SECONDS && !errand.over; t += DT) { moveMob(t); errand.update(DT); f.realm.arrows.update(DT); }
  return {errand, seconds: t};
}

test("nearMobStep: a walk to a creature that WALKS AWAY ends within its reach, in sight, and the blow lands (real mobs.hurt)", () => {
  const f = field(), sheep = f.mobs.spawn("sheep", 12.5, 0, 0.5), health = sheep.health, drift = 0.4;
  const step = nearMobStep(f.world, sheep, a => mobReachOf(REACH.survival, a.held));
  const {errand} = run(f, [step, {label: "strike", job: a => a.attackJob(sheep)}], t => { sheep.body.x += drift * DT; });
  assert.equal(errand.failed, null, JSON.stringify(errand.failed));
  assert.deepEqual(errand.log.map(l => l.verb), ["walk", "attack"]);
  assert.ok(sheep.health < health, "the swing hurt her");
  assert.ok(distance(eyeOf(f.body), nearestPointOnBody(sheep.body, eyeOf(f.body))) <= FIST_REACH, "within a bare hand's reach");
});

test("nearMobStep: a creature already within reach needs no walk; one that walks up to the body ends the walk where the body stands", () => {
  const f = field(), here = f.mobs.spawn("sheep", 2, 0, 0.5);
  const {errand, seconds} = run(f, [nearMobStep(f.world, here, () => FIST_REACH)]);
  assert.ok(errand.done && seconds < 1, "no walking: " + seconds);
  assert.deepEqual([f.body.x, f.body.z], [0.5, 0.5], "the body did not move");
  const g = field(), coming = g.mobs.spawn("sheep", 20.5, 0, 0.5), rate = 1.5;
  const {errand: e2} = run(g, [nearMobStep(g.world, coming, () => FIST_REACH)], () => { coming.body.x -= rate * DT; });
  assert.ok(e2.done, JSON.stringify(e2.failed));
  assert.ok(g.body.x < 12, "it met her about half way, it did not walk all the way (a still sheep: about 19): " + g.body.x);
});

test("nearMobStep: a creature that outruns the walker is not caught and the errand says so, in words (no teleport)", () => {
  const f = field(), deer = f.mobs.spawn("deer", 10.5, 0, 0.5), flee = 3.4;
  const {errand} = run(f, [nearMobStep(f.world, deer, () => FIST_REACH)], () => { deer.body.x += flee * DT; });
  assert.ok(errand.failed && /did not arrive/.test(errand.failed.why), JSON.stringify(errand.failed));
});

// ---- the hunter ----

/** A world with a stone wall across x = wallX (y 0..4, z -8..8) when wallX is given. */
class WallWorld extends FlatWorld {
  constructor(wallX) { super(); this.wallX = wallX; }
  getBlock(x, y, z) { return this.wallX !== undefined && x === this.wallX && y >= 0 && y <= 4 && z >= -8 && z <= 8 ? ID.stone : super.getBlock(x, y, z); }
}

const ARROWS = 6;

/** A hunter's field: the real Mobs and arrows of `field`, a crate, the real tools of the Frontier on this world; `light` is the light 0..1 everywhere; `dusk(t)` says when the day is over. */
function hunterField({wallX, light = () => 1, arrows = ARROWS, deer = [], dusk = () => false} = {}) {
  const f = field({pack: [["hunting_bow"], ["rnd_arrow", arrows]]});
  if (wallX !== undefined) { const world = new WallWorld(wallX); f.world = world; f.realm.world = world; f.mobs.world = world; f.realm.rayShot = (o, d, l) => world.raycast(o, d, l); }
  f.realm.containers.set(`${CRATE.x},${CRATE.y},${CRATE.z}`, Array(CONTAINER_SLOTS).fill(null));
  const walks = {
    near: cell => [{label: "walk to within reach", walk: a => standSpotFor(f.world, cell, a.feet)}],
    onto: cell => [{label: "walk onto", walk: () => ({x: cell.x + 0.5, y: cell.y, z: cell.z + 0.5})}],
  };
  let now = 0;
  const tools = huntTools({world: f.world, lightAt: light, mobs: f.mobs, walks, crate: CRATE, dusk: () => dusk(now)});
  const animals = deer.map(([x, z]) => f.mobs.spawn("deer", x, 0, z));
  const crateOf = () => inventoryOver(f.realm.containers.get(`${CRATE.x},${CRATE.y},${CRATE.z}`));
  /** Arrows anywhere: pack, air, ground, crate. */
  const arrowsAnywhere = () => f.inv.count("rnd_arrow") + f.realm.arrows.flying.length + f.drops.list.filter(d => d.stack.id === ITEM.rnd_arrow).reduce((s, d) => s + d.stack.n, 0) + crateOf().count("rnd_arrow");
  /** Runs the errand; the drops age with the game clock; stops at MAX_SECONDS. */
  const go = () => {
    const errand = new Errand(f.actor, huntSteps(tools), straightWalker(f.body));
    for (; now < MAX_SECONDS && !errand.over; now += DT) { f.drops.age(DT); errand.update(DT); f.realm.arrows.update(DT); }
    return errand;
  };
  return {...f, animals, tools, crateOf, arrowsAnywhere, go, clock: () => now};
}

test("the hunter: sees a deer 40 blocks off by day, closes in on foot to bow range, shoots, gathers the meat, the hide and the arrows, carries the catch to the crate; every item is counted", () => {
  const h = hunterField({deer: [[40.5, 0.5]]}), [deer] = h.animals;
  const dropsAtKill = {}; const spawnDrop = h.drops.spawn.bind(h.drops);
  h.drops.spawn = (stack, ...rest) => { if (stack.id !== ITEM.rnd_arrow) dropsAtKill[items[stack.id].key] = (dropsAtKill[items[stack.id].key] ?? 0) + stack.n; return spawnDrop(stack, ...rest); };
  const errand = h.go();
  assert.equal(errand.failed, null, JSON.stringify(errand.failed));
  assert.ok(errand.done, "the errand ended");
  assert.ok(deer.health <= 0, "the deer is dead");
  const verbs = errand.log.map(l => l.verb);
  assert.ok(verbs.includes("shoot") && verbs.includes("butcher") && verbs.includes("pickUp") && verbs.includes("put"), verbs.join(","));
  assert.ok(verbs.indexOf("shoot") < verbs.indexOf("butcher") && verbs.indexOf("butcher") < verbs.indexOf("pickUp"), "shot, butchered where it lay, then the goods picked up: " + verbs.join(","));
  assert.ok(deer.removed, "the carcass is gone once butchered");
  assert.ok(h.body.x > 5, "it walked toward the deer: " + h.body.x);
  for (const [key, n] of Object.entries(dropsAtKill)) assert.equal(h.crateOf().count(key), n, `${key}: all of the deer's ${key} is in the crate`);
  assert.ok(Object.keys(dropsAtKill).length > 0, "the deer left goods");
  assert.equal(h.arrowsAnywhere(), ARROWS, "no arrow was made or lost: pack + air + ground + crate");
  const count = errand.log.find(l => l.label === "count the arrows").result;
  assert.equal(count.lost, ARROWS - h.inv.count("rnd_arrow"), "the count says how many are not back in the pack");
});

test("the hunter: in the dark it sees nothing and says so at dusk; through a wall it sees nothing either (the Frontier's sight rule)", () => {
  const night = hunterField({deer: [[20.5, 0.5]], light: () => 0.1, dusk: t => t > 60}), a = night.go();
  assert.ok(a.failed && /saw no game by dusk/.test(a.failed.why), JSON.stringify(a.failed));
  assert.ok(night.animals[0].health > 0, "the deer is alive");
  assert.equal(night.arrowsAnywhere(), ARROWS);
  const open = hunterField({deer: [[20.5, 0.5]]}), walled = hunterField({wallX: 10, deer: [[20.5, 0.5]]}), far = hunterField({deer: [[200.5, 0.5]]});
  assert.equal(open.tools.sees(open.actor, open.animals[0]), true, "open ground by day: seen");
  assert.equal(walled.tools.sees(walled.actor, walled.animals[0]), false, "a stone wall between: not seen");
  assert.equal(far.tools.sees(far.actor, far.animals[0]), false, "far beyond sight range: not seen");
  assert.deepEqual(open.tools.prey(), open.animals, "the prey is the live deer");
});

test("the hunter: a tough deer takes several arrows; the hunter looks again after each, shoots again, and every arrow is accounted for; with two arrows it picks them up and looses them again", () => {
  const TOUGH = 30, h = hunterField({deer: [[35.5, 0.5]]});
  h.animals[0].health = TOUGH;
  const errand = h.go();
  assert.equal(errand.failed, null, JSON.stringify(errand.failed));
  const shots = errand.log.filter(l => l.verb === "shoot").length;
  assert.ok(shots >= 3, "it needed more than one arrow: " + shots);
  assert.equal(h.arrowsAnywhere(), ARROWS);
  const short = hunterField({deer: [[35.5, 0.5]], arrows: 2}); short.animals[0].health = 10 * TOUGH;
  const b = short.go();
  assert.equal(b.failed, null, JSON.stringify(b.failed));
  assert.ok(b.log.filter(l => l.verb === "shoot").length > 2, "with two arrows it shot more than twice: it picks the arrows up and looses them again");
  assert.equal(short.arrowsAnywhere(), 2, "the two arrows are still all somewhere");
});

test("deer fear a person walking up, as they fear the player (one herd rule, mobs.walkers): a deer inside its scare radius runs from them; one outside stays; nobody near: no fright", () => {
  const NEAR = 8, FAR = 40, SCARE = 14, SECONDS = 2;
  const ctx = {day: 1, lamp: 0, timeOfDay: 0.3, season: 0, heldKey: null, spawning: false, player: {x: 0, y: 0, z: 0, yaw: 0, w: 0.6, h: 1.8, dead: true}};
  const f = field(), near = f.mobs.spawn("deer", 0.5 + NEAR, 0, 0.5), far = f.mobs.spawn("deer", 0.5 + FAR, 0, 0.5);
  walkerBodies = [f.body];
  try { for (let t = 0; t < SECONDS; t += DT) f.mobs.update(DT, ctx); } finally { walkerBodies = null; }
  assert.ok(near.fleeTimer > 0 && near.fleeFrom && Math.abs(near.fleeFrom.x - f.body.x) < 1e-9, "the near deer runs from where the person stands");
  assert.ok(near.body.x - 0.5 > NEAR + 1, "and it got away: " + near.body.x);
  assert.ok(far.fleeTimer <= 0, "the far deer is not afraid");
  const calm = field(), quiet = calm.mobs.spawn("deer", 0.5 + NEAR, 0, 0.5);
  for (let t = 0; t < SECONDS; t += DT) calm.mobs.update(DT, ctx);
  assert.ok(!(quiet.fleeTimer > 0 && quiet.fleeFrom), "with nobody walking up it is not afraid of anybody (the dead player frightens nothing)");
  assert.ok(SCARE > NEAR);
});

test("a deer a person kills lies as a carcass with its goods in it, falls to the ground, rots if left; butchering drops the goods; a kill by the player drops at once as before", () => {
  const CARCASS_AT = 5, FALL_SECONDS = 2, ctx = {day: 1, lamp: 0, timeOfDay: 0.3, season: 0, heldKey: null, spawning: false, player: {x: 0, y: 0, z: 0, yaw: 0, w: 0.6, h: 1.8, dead: true}};
  const goodsOf = drops => drops.list.map(x => items[x.stack.id].key).sort().join(",");
  const mine = field(), mind = mine.mobs.spawn("deer", 3.5, CARCASS_AT, 0.5);
  mind.byPerson = true; mine.mobs.hurt(mind, 1e6, 0, 0);
  assert.ok(mind.carcass && !mind.removed && mind.health <= 0 && mine.mobs.list.includes(mind), "a person's kill stays in the world as a carcass");
  assert.equal(mine.drops.list.length, 0, "no goods fell at the kill");
  assert.ok(mind.carcass.drops.length > 0, "the goods are in the carcass: " + JSON.stringify(mind.carcass.drops));
  for (let t = 0; t < FALL_SECONDS; t += DT) mine.mobs.update(DT, ctx);
  assert.ok(mind.body.y < CARCASS_AT - 1, "it fell to the ground: y " + mind.body.y);
  assert.ok(mind.body.vx === 0 && mind.health === 0, "and lies still");
  mine.mobs.butcher(mind);
  assert.ok(mind.removed && goodsOf(mine.drops).length > 0, "butchered: the carcass is gone, the goods lie there: " + goodsOf(mine.drops));
  const left = field(), rots = left.mobs.spawn("deer", 3.5, 0, 0.5);
  rots.byPerson = true; left.mobs.hurt(rots, 1e6, 0, 0);
  left.mobs.time += CARCASS_SECONDS + 1; left.mobs.update(DT, ctx);
  assert.ok(rots.removed && left.drops.list.length === 0, "left alone it rots away with its goods");
  const player = field(), theirs = player.mobs.spawn("deer", 3.5, 0, 0.5);
  player.mobs.hurt(theirs, 1e6, 0, 0);
  assert.ok(theirs.removed && !theirs.carcass && player.drops.list.length > 0, "the player's kill: removed, goods at once");
  assert.equal(fellsCarcass({kind: "deer", byPerson: true}, true), false);
});

test("the hunter's refusals in plain words: no arrows, no bow", () => {
  const none = hunterField({deer: [[20.5, 0.5]], arrows: 0}), a = none.go();
  assert.ok(a.failed && /has no rnd_arrow/.test(a.failed.why), JSON.stringify(a.failed));
  const f = hunterField({deer: [[20.5, 0.5]]}); f.inv.slots[0] = null;
  const b = f.go();
  assert.ok(b.failed && /has no Hunting Bow/.test(b.failed.why), JSON.stringify(b.failed));
});

test("a wounded creature out of sight is looked for at the HEIGHT it was seen at, not at the hunter's own height", () => {
  let visible = true, wentTo = null;
  const deer = {kind: "deer", health: 5, body: {x: 10.5, y: 41, z: 4.5, w: 0.6, h: 1}}, a = {has: () => true, count: () => 1, feet: [0.5, 39, 0.5], body: {x: 0.5, y: 39, z: 0.5, w: 0.6, h: 1.8}, realm: {drops: {list: []}}};
  const steps = huntSteps({crate: {x: 0, y: 39, z: 0}, range: () => 1, prey: () => [deer], sees: () => visible, closeIn: () => ({label: "close in", job: () => null}), searchSpot: () => null, near: () => [], onto: () => [], dusk: () => false,
    goNear: (actor, point) => { wentTo = point; return null; }});
  const hunt = steps.find(s => s.label === "hunt");
  hunt.steps(a); // the hunter sees it, at y 41, while he stands at y 39
  visible = false;
  const back = hunt.steps(a).find(s => s.walk); // out of sight: he goes to where it was last seen
  assert.equal(back.optional, true, "a place no way leads to (a wall top, a roof) ends that walk only: the hunt looks on, the skip is logged");
  back.walk(a);
  assert.deepEqual(wentTo, {x: 10.5, z: 4.5, y: 41}, "the last-seen place has the creature's own height");
});

console.log(`${passed} tests passed`);
