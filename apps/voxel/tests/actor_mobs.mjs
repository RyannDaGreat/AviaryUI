// The actor layer on creatures: a villager feeds a bird (the farm's own right click, spending the VILLAGER's wheat, not the player's), strikes it with the player's swing
// (mobs.hurt, the player's damage, time and wear), gathers what it drops by standing on it, and no item is made or lost on the way. Real Mobs and a real Farm on a flat block
// world (the pattern of tests/husbandry.mjs); no browser. Run: node tests/actor_mobs.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import "../src/game/summon/register.js"; // the items of keeping birds are registered last, here
import {ITEM, items} from "../src/game/items.js";
import {Inventory, newStack} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {Farm} from "../src/game/farm/runtime.js";
import {Actor, mobName} from "../src/game/actor/actor.js";
import {asHolder} from "../src/game/actor/holder.js";
import {nearestPointOnBody} from "../src/game/actor/reach.js";
import {FIST_DAMAGE, mobReachOf, swingDamage, swingCooldown, wearsOnStrike, sparedReason} from "../src/game/mobwork.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
/** Seconds the drops lie before they can be picked up: longer than the pickup delay. */
const SETTLE = 1;

/** A flat world: grass at y = -1, air above; a Frontier one, so the birds keep the real rules. */
class FlatWorld {
  constructor() { Object.assign(this, {minY: -64, seed: "penguin", terrain: {age: {id: "frontier"}}}); }
  getBlock(x, y, z) { return y < -1 ? ID.stone : y === -1 ? ID.grass : 0; }
  getLight() { return {sky: 15, block: 0}; }
  raycast() { return null; }
  topY() { return -1; }
}

/** A barn: a game with real creatures, drops and farm, an actor with a pack, and the log of what the PLAYER's side saw (it must stay empty). */
function barn({pack = [], feet = [0.5, 0, 0.5]} = {}) {
  const log = {sounds: [], dropped: [], says: [], playerSpent: 0}, world = new FlatWorld(), drops = new DropList();
  const mobs = new Mobs(new THREE.Scene(), world, {
    sound: n => log.sounds.push(n), drop: (key, n, x, y, z) => { log.dropped.push([key, n]); drops.spawn(newStack(ITEM[key], n), [x, y, z], [0, 0, 0]); }, particles: {add: () => {}, burst: () => {}}, shoot: () => {},
    say: t => log.says.push(t), shake: () => {}, hurtPlayer: () => {}, consumeHeld: () => { log.playerSpent++; }, drops,
  });
  const g = {world, mobs, drops, log, drop: (key, n, x, y, z) => { log.dropped.push([key, n]); drops.spawn(newStack(ITEM[key], n), [x, y, z], [0, 0, 0]); }, sound: n => log.sounds.push(n), say: t => log.says.push(t),
    particles: {burst: () => {}}, ages: {run: {clock: 0}}, seasons: {phase: 0.3}, sundries: {days: 0}, timeOfDay: 0};
  g.farm = new Farm(g);
  const inv = new Inventory(), body = {x: feet[0], y: feet[1], z: feet[2], w: 0.6, h: 1.25};
  pack.forEach(([key, n = 1], i) => { inv.slots[i] = newStack(ITEM[key], n); });
  const realm = {world, drops, containers: new Map(), bodies: () => [body, ...mobs.list.map(m => m.body)], rng: Math.random, mobs, farm: g.farm, asHolder: (a, fn) => asHolder(g, a, fn)};
  const actor = new Actor({realm, body, inventory: inv, name: "Mara"});
  const hen = (x, z, sex = "hen") => mobs.spawn("chicken", x, 0, z, {variant: {hue: "w", sex}});
  return {g, log, mobs, drops, inv, body, actor, hen};
}
/** Total of an item key in a pack plus on the ground: where it can be (an item is in a pack, a container or lying as a drop). */
const total = (r, key) => r.inv.count(key) + r.drops.list.filter(d => d.stack.id === ITEM[key]).reduce((s, d) => s + d.stack.n, 0);

test("the pure rules of a blow: reach, damage, cooldown, wear (shared with the player's click)", () => {
  assert.equal(mobReachOf(5, null), 3); assert.equal(mobReachOf(5, {reach: 4.5}), 4.5); assert.equal(mobReachOf(5, {reach: 7}), 5);
  assert.equal(swingDamage(null), FIST_DAMAGE); assert.equal(swingDamage({kind: "tool"}), 2.5); assert.equal(swingDamage({kind: "weapon", damage: 6}, true), 9);
  assert.equal(swingCooldown(null), 0.4); assert.equal(swingCooldown({cooldown: 0.9}), 0.9);
  assert.equal(wearsOnStrike({kind: "weapon"}), true); assert.equal(wearsOnStrike(null), false);
  assert.deepEqual(nearestPointOnBody({x: 0, y: 0, z: 0, w: 1, h: 2}, [3, 1, 0]), [0.5, 1, 0]);
  assert.equal(mobName({name: "Dolly", def: {name: "Sheep"}}), "Dolly"); assert.equal(mobName({}), "the creature");
});

test("asHolder points the farm's spend and say at the actor for one call, then puts them back, also after an error", () => {
  const r = barn({pack: [["wheat", 2]]}), before = r.mobs.hooks.consumeHeld, sayBefore = r.g.say;
  r.actor.hold("wheat");
  const out = asHolder(r.g, r.actor, () => { r.mobs.hooks.consumeHeld(); r.g.say("hello"); return 7; });
  assert.deepEqual(out, {result: 7, said: ["hello"]});
  assert.equal(r.inv.count("wheat"), 1, "spent from the actor's hand"); assert.equal(r.log.playerSpent, 0); assert.deepEqual(r.log.says, []);
  assert.throws(() => asHolder(r.g, r.actor, () => { throw new Error("boom"); }), /boom/);
  assert.equal(r.mobs.hooks.consumeHeld, before); assert.equal(r.g.say, sayBefore, "both seams are back");
});

test("feeding: the farm's right click spends the villager's wheat, never the player's; a full bird refuses in words; a far bird refuses", () => {
  const r = barn({pack: [["wheat", 6]]}), hen = r.hen(1.5, 0.5);
  const fed = r.actor.useOnMob(hen, "wheat");
  assert.equal(fed.ok, true, JSON.stringify(fed));
  assert.deepEqual([fed.consumed, fed.seconds], [{wheat: 1}, 0.4]);
  assert.ok(hen.needs.hunger > 0, "she ate"); assert.equal(r.log.playerSpent, 0, "the player's hand is untouched"); assert.deepEqual(r.log.says, [], "nothing was said on the player's screen");
  let eaten = 1, last;
  for (let i = 0; i < 6; i++) { last = r.actor.useOnMob(hen, "wheat"); if (!last.ok) break; eaten++; }
  assert.equal(last.ok, false); assert.match(last.why, /full/);
  assert.equal(r.inv.count("wheat"), 6 - eaten, "every wheat that left the pack was eaten, the refusal took none");
  assert.equal(r.actor.useOnMob(hen, "stone").ok, false, "no stone in the pack");
  const far = r.hen(20, 0.5); assert.match(r.actor.useOnMob(far, "wheat").why, /out of reach/);
  assert.equal(r.actor.useOnMob({}, "wheat").ok, false, "not a creature");
});

test("striking: one swing at the player's time with the player's damage through mobs.hurt; the tool wears; a kill leaves REAL drops that standing on them picks up; no item appears or vanishes", () => {
  const r = barn({pack: [["copper_sword"]]}), hen = r.hen(1.5, 0.5), sword = items[ITEM.copper_sword], full = r.inv.slots[0].dur ?? sword.dur;
  const seen = []; const hurt = r.mobs.hurt.bind(r.mobs); r.mobs.hurt = (m, ...a) => { seen.push([m, ...a]); return hurt(m, ...a); };
  const first = r.actor.attack(hen, "copper_sword");
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.equal(first.seconds, sword.cooldown, "the sword's own cooldown");
  assert.deepEqual(seen[0], [hen, sword.damage, 0.5, 0.5], "the same hurt call as interact.js: the item's damage from the attacker's x and z");
  assert.equal(r.inv.slots[0].dur, full - 1, "the sword wore by one");
  let swings = 1; while (hen.health > 0 && swings < 40) { assert.equal(r.actor.attack(hen).ok, true); swings++; }
  assert.ok(hen.health <= 0 && hen.removed !== false, "she died");
  assert.ok(r.log.dropped.length > 0, "she left goods");
  const dropped = {}; for (const [key, n] of r.log.dropped) dropped[key] = (dropped[key] ?? 0) + n;
  assert.equal(r.actor.attack(hen).ok, false, "a dead creature is not struck");
  for (const key of Object.keys(dropped)) assert.equal(total(r, key), dropped[key], `${key}: what she dropped lies on the ground`);
  r.drops.age(SETTLE);
  const gone = r.actor.pickUp();
  assert.equal(gone.ok, true, JSON.stringify(gone));
  for (const [key, n] of Object.entries(dropped)) assert.equal(r.inv.count(key), n, `${key}: all of it is in the pack`);
  assert.equal(r.drops.list.length, 0, "nothing is left lying");
});

test("a bare fist strikes too (the fist's damage, no wear); the far and the spared refuse", () => {
  const r = barn(), hen = r.hen(1.5, 0.5), seen = [];
  const hurt = r.mobs.hurt.bind(r.mobs); r.mobs.hurt = (m, amount) => { seen.push(amount); return hurt(m, amount); };
  assert.equal(r.actor.attack(hen).ok, true); assert.deepEqual(seen, [FIST_DAMAGE]);
  const far = r.hen(3.9, 0.5); assert.match(r.actor.attack(far).why, /out of reach/, "a bare hand reaches 3 blocks, not the 5 of a block");
  r.actor.realm.spares = m => m === hen ? "Mara does not strike a friend" : null;
  assert.equal(r.actor.attack(hen).why, "Mara does not strike a friend");
});

test("eggs: a body that stands on an egg lying under a hen picks it up as the player does (after the settle time), the count is kept", () => {
  const r = barn(), hen = r.hen(1.5, 0.5);
  r.g.drop("fertile_egg", 1, hen.body.x, hen.body.y + 0.3, hen.body.z); r.g.drop("egg", 2, hen.body.x + 0.2, hen.body.y + 0.3, hen.body.z);
  assert.match(r.actor.pickUp().why, /nothing to pick up/, "out of reach of the pickup radius and too fresh");
  r.drops.age(SETTLE); r.body.x = 1.5; r.body.z = 0.5; // the body walked there
  const got = r.actor.pickUp();
  assert.equal(got.ok, true, JSON.stringify(got));
  assert.deepEqual([r.inv.count("fertile_egg"), r.inv.count("egg")], [1, 2]); assert.equal(r.drops.list.length, 0);
});

test("a resident of the Frontier is neither struck nor shot (the player's click only shows a card); an animal still is", () => {
  assert.equal(sparedReason({def: {name: "Chicken"}}), null);
  const r = barn({pack: [["hunting_bow"], ["rnd_arrow", 2]]}), hen = r.hen(1.5, 0.5), person = r.hen(2.5, 0.5);
  person.frontier = {town: 1}; person.gnomeName = "Mara"; r.actor.realm.spares = sparedReason;
  const struck = r.actor.attack(person); assert.equal(struck.ok, false); assert.equal(struck.why, "Mara is a person of the town: nobody strikes them");
  assert.equal(person.health, r.mobs.list.find(m => m === person).health, "untouched");
  r.actor.realm.arrows = {launch() { throw new Error("must not fly"); }};
  const shot = r.actor.shoot(person, "hunting_bow"); assert.equal(shot.ok, false); assert.match(shot.why, /nobody strikes/); assert.equal(r.inv.count("rnd_arrow"), 2, "the arrows stay");
  assert.equal(r.actor.attack(hen).ok, true, "a hen is struck as before");
});

test("a strike and a feeding hold their item by KEY: the pack is reordered while the swing is in the air and the swing lands with the sword (its damage, its wear), the wheat is the one fed; an item gone is a named refusal", () => {
  const reorder = inv => inv.slots.unshift(inv.slots.pop());
  const r = barn({pack: [["copper_sword"]]}), hen = r.hen(1.5, 0.5), sword = items[ITEM.copper_sword], seen = [];
  const hurt = r.mobs.hurt.bind(r.mobs); r.mobs.hurt = (m, ...a) => { seen.push(a[0]); return hurt(m, ...a); };
  const swing = r.actor.attackJob(hen, "copper_sword");
  reorder(r.inv); r.actor.runNow(swing);
  assert.deepEqual(seen, [sword.damage], "the sword's blow, not a fist's");
  assert.equal(r.inv.slots.find(s => s && s.id === ITEM.copper_sword).dur, sword.dur - 1, "the sword wore");
  const g = barn({pack: [["copper_sword"]]}), lost = g.actor.attackJob(g.hen(1.5, 0.5), "copper_sword"); g.inv.slots.fill(null);
  assert.throws(() => g.actor.runNow(lost), e => e.constructor.name === "ActorRefusal" && /has no/.test(e.message));
  const f = barn({pack: [["wheat", 6]]}), bird = f.hen(1.5, 0.5), feed = f.actor.useOnMobJob(bird, "wheat");
  reorder(f.inv); f.actor.runNow(feed);
  assert.equal(f.inv.count("wheat"), 5, "one wheat was fed");
});

console.log(`${passed} tests passed`);
