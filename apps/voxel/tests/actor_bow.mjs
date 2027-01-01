// The actor's bow: a villager draws a hunting bow and looses an arrow with the player's own flight, aim and blow (military/arrowflight.js, shared with military/guns.js).
// The arrow is a real item all the way: it leaves the pack when loosed, flies, and lands as a drop to be picked up again; the count of arrows (pack + air + ground) stays
// the same. Real Mobs and real block rays on a flat world with a wall. No browser. Run: node tests/actor_bow.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {World} from "../src/game/world.js";
import {ID} from "../src/game/blocks.js";
import "../src/game/summon/register.js";
import {ITEM, items} from "../src/game/items.js";
import {Inventory, newStack} from "../src/game/inventory.js";
import {DropList} from "../src/game/droplist.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {GUNS, AMMO, pelletDamage} from "../src/game/military/data.js";
import {knockOf, blowDamage, viewOf, shotDirection, flyFrame, STAGGER, HEAD_BONUS} from "../src/game/military/arrowflight.js";
import {Actor} from "../src/game/actor/actor.js";
import {Arrows, landingPoint} from "../src/game/actor/arrows.js";
import {aimPointOf} from "../src/game/actor/reach.js";
import {Guns} from "../src/game/military/guns.js";
import {spentRound} from "../src/game/weapons/pouch.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
/** Seconds of one step of the flight in the test, and the most seconds an arrow may stay in the air (its own life is 25). */
const DT = 0.05, MAX_AIR = 30;
/** Seconds the drops lie before they can be picked up. */
const SETTLE = 1;
/** The shooter's distance to the wall and to the target creature, blocks. */
const WALL_X = 30, TARGET_X = 20;

/** A flat world (grass at y = -1) with the real block ray, and a stone wall across x = WALL_X (y 0..4, z -4..4). */
class BowWorld {
  constructor() { Object.assign(this, {minY: -64, seed: "penguin", terrain: {age: {id: "frontier"}}, raycast: World.prototype.raycast, testBoxes: World.prototype.testBoxes}); }
  getBlock(x, y, z) { return x === WALL_X && y >= 0 && y <= 4 && z >= -4 && z <= 4 ? ID.stone : y < -1 ? ID.stone : y === -1 ? ID.grass : 0; }
  getLight() { return {sky: 15, block: 0}; }
  topY() { return -1; }
}

/** A field: real creatures and drops, an actor with a pack at the origin and the flight of arrows. `roll` is the rng the shooter's spread uses (0.5: no spread). */
function field({pack = [["hunting_bow"], ["rnd_arrow", 5]], roll = 0.5} = {}) {
  const log = {dropped: [], fx: []}, world = new BowWorld(), drops = new DropList();
  const mobs = new Mobs(new THREE.Scene(), world, {
    sound: () => {}, drop: (key, n, x, y, z) => { log.dropped.push([key, n]); drops.spawn(newStack(ITEM[key], n), [x, y, z], [0, 0, 0]); }, particles: {add: () => {}, burst: () => {}}, shoot: () => {},
    say: () => {}, shake: () => {}, hurtPlayer: () => {}, consumeHeld: () => {}, drops,
  });
  const inv = new Inventory(), body = {x: 0.5, y: 0, z: 0.5, w: 0.6, h: 1.25};
  pack.forEach(([key, n = 1], i) => { inv.slots[i] = newStack(ITEM[key], n); });
  const realm = {world, drops, containers: new Map(), bodies: () => [body, ...mobs.list.map(m => m.body)], rng: () => roll, mobs, rayShot: (o, d, l) => world.raycast(o, d, l), fx: e => log.fx.push(e)};
  realm.arrows = new Arrows(realm);
  const actor = new Actor({realm, body, inventory: inv, name: "Bram"});
  const sheep = x => mobs.spawn("sheep", x, 0, 0.5);
  /** Flies every arrow in the air until none is left. */
  const fly = () => { let t = 0; while (realm.arrows.flying.length && t < MAX_AIR) { realm.arrows.update(DT); t += DT; } return t; };
  /** Arrows anywhere: in the pack, in the air, lying on the ground. */
  const arrows = () => inv.count("rnd_arrow") + realm.arrows.flying.length + drops.list.filter(d => d.stack.id === ITEM.rnd_arrow).reduce((s, d) => s + d.stack.n, 0);
  return {log, world, drops, mobs, inv, body, realm, actor, sheep, fly, arrows};
}

test("the pure rules of flight and blow: knockback, damage by distance and headshot, direction to a view, the aim falls onto the target", () => {
  assert.equal(knockOf(10), 1.5 + 10 * 0.12);
  const bow = GUNS.hunting_bow, arrow = AMMO.rnd_arrow;
  for (const [y, head] of [[0.5, false], [0.95, true]]) {
    const hit = blowDamage(bow, arrow, 12, [0, y, 0], {y: 0, h: 1});
    assert.deepEqual(hit, {damage: pelletDamage(bow, arrow, 12) * (head ? HEAD_BONUS : 1), head}, "the formula guns.js had inline");
  }
  assert.deepEqual(viewOf([0, 0, -1]), {yaw: 0, pitch: 0}); assert.ok(Math.abs(viewOf([-1, 0, 0]).yaw - Math.PI / 2) < 1e-9);
  assert.deepEqual(shotDirection({spread: 0, proj: {speed: 60, gravity: 0}}, {}, [0, 0, 0], [0, 0, -10], 0, 0), [0, 0, -1]);
  const arc = shotDirection({...bow, spread: 0}, arrow, [0, 0, 0], [0, 0, -30], 0, 0);
  assert.ok(arc[1] > 0, "aimed a little up to fall onto a target at the same height");
  const p = {pos: [0, 0, 0], vel: [10, 0, 0], spec: {gravity: 10}};
  assert.equal(flyFrame(p, 0.1, {rayShot: () => null, rayHit: () => null}, {}), false);
  assert.ok(p.vel[1] < 0 && p.pos[0] > 0.9, "it flew on and began to fall");
  assert.deepEqual(landingPoint([1, 2, 3], {nx: -1, ny: 0, nz: 0}), [0.85, 2, 3]);
  assert.deepEqual(aimPointOf({body: {x: 1, y: 0, z: 2, h: 1}}), [1, 0.5, 2]);
});

test("a shot at a wall: the arrow leaves the pack, falls onto the aim, sticks, lies as a drop, and picking it up gives the same count back", () => {
  const f = field(), aim = [WALL_X + 0.5, 1.5, 0.5];
  const out = f.actor.shoot(aim, "hunting_bow");
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.deepEqual([out.consumed, out.seconds], [{rnd_arrow: 1}, Math.max(0.6, GUNS.hunting_bow.cooldown)], "one arrow left the pack; the draw takes the bow's nock time");
  assert.equal(f.inv.count("rnd_arrow"), 4); assert.equal(f.realm.arrows.flying.length, 1); assert.equal(f.arrows(), 5, "in the air it is still counted");
  const full = items[ITEM.hunting_bow].dur, bow = f.inv.slots[0];
  assert.equal(bow.dur, full - 1, "the bow wore by one shot");
  f.fly();
  assert.equal(f.arrows(), 5, "nothing made, nothing lost");
  const lying = f.drops.list.find(d => d.stack.id === ITEM.rnd_arrow);
  assert.ok(lying, "it lies as a drop");
  assert.ok(Math.abs(lying.body.x - (WALL_X - 0.15)) < 1e-6, `it stuck in the wall's face and lies in front of it (${lying.body.x})`);
  assert.ok(Math.hypot(lying.body.y - aim[1], lying.body.z - aim[2]) < 0.5, `it fell onto the aim: ${lying.body.y}, ${lying.body.z}`);
  f.drops.age(SETTLE); f.body.x = lying.body.x; f.body.y = 0; f.body.z = lying.body.z; // the body walked to it
  const got = f.actor.pickUp();
  assert.equal(got.ok, true, JSON.stringify(got));
  assert.equal(f.inv.count("rnd_arrow"), 5, "all five again"); assert.equal(f.drops.list.length, 0);
});

test("a shot at a creature: the player's blow through mobs.hurt, the stagger, the arrow falls at its feet to be picked up; the count holds", () => {
  const f = field(), sheep = f.sheep(TARGET_X), seen = [];
  const hurt = f.mobs.hurt.bind(f.mobs); f.mobs.hurt = (m, ...a) => { seen.push([m, ...a]); return hurt(m, ...a); };
  const out = f.actor.shoot(sheep, "hunting_bow");
  assert.equal(out.ok, true, JSON.stringify(out));
  f.fly();
  assert.equal(seen.length, 1, "one hit");
  const [mob, damage, , , knock] = seen[0];
  assert.equal(mob, sheep); assert.ok([13, 26].includes(damage), `the bow's damage, doubled for a head (${damage})`); assert.equal(knock, knockOf(damage), "the player's knockback");
  assert.equal(f.log.fx.filter(e => e.name === "arrow_hit").length, 1);
  assert.ok(sheep.cooldown >= STAGGER, "it staggers");
  assert.ok(sheep.health <= 0, "a sheep of 8 health does not survive 13");
  assert.equal(f.arrows(), 5);
  const lying = f.drops.list.find(d => d.stack.id === ITEM.rnd_arrow);
  assert.ok(Math.abs(lying.body.x - TARGET_X) < 1, "the arrow lies where the creature stood");
  f.drops.age(SETTLE); f.body.x = lying.body.x; f.body.z = lying.body.z;
  assert.equal(f.actor.pickUp().ok, true); assert.equal(f.inv.count("rnd_arrow"), 5);
});

test("a spread shot still keeps the count; a repeated shot spends one arrow each; the bow turns the shooter toward the target", () => {
  const f = field({roll: 0.9}), aim = [WALL_X + 0.5, 1.5, 12.5];
  assert.equal(f.actor.shoot(aim).ok, true); assert.ok(Math.abs(f.actor.yaw) > 0.1 && f.actor.yaw < 0, `it faced +z: yaw ${f.actor.yaw}`);
  f.fly(); assert.equal(f.arrows(), 5);
  for (let i = 0; i < 3; i++) { assert.equal(f.actor.shoot([WALL_X + 0.5, 2.5, 0.5]).ok, true); f.fly(); }
  assert.equal(f.inv.count("rnd_arrow"), 1); assert.equal(f.arrows(), 5);
});

test("what cannot be done is refused in words and costs nothing: no bow, no arrow, too far, a magazine crossbow, a fire arrow", () => {
  const none = field({pack: [["wheat", 2]]});
  assert.match(none.actor.shoot([5, 1, 0]).why, /not a bow/);
  const dry = field({pack: [["hunting_bow"]]});
  assert.match(dry.actor.shoot([5, 1, 0], "hunting_bow").why, /no arrow/);
  const far = field(); assert.match(far.actor.shoot([500, 1, 0], "hunting_bow").why, /out of range/);
  const rep = field({pack: [["repeater_crossbow"], ["rnd_arrow", 3]]}); assert.match(rep.actor.shoot([5, 1, 0], "repeater_crossbow").why, /magazine/);
  const fire = field({pack: [["hunting_bow"], ["rnd_fire_arrow", 3]]}); assert.match(fire.actor.shoot([5, 1, 0], "hunting_bow").why, /plain arrows/);
  for (const f of [none, dry, far, rep, fire]) assert.equal(f.realm.arrows.flying.length, 0, "nothing flew");
  assert.equal(far.inv.count("rnd_arrow"), 5, "the refusal kept every arrow");
});

test("the PLAYER's spent arrow is a real drop too (military/guns.js landArrow): at the wall face on a miss, at the creature's feet on a hit; none in creative or when a blast arrow bursts", () => {
  const make = mode => { const drops = []; const self = {g: {sound() {}, explode() {}, drop: (...a) => drops.push(a), player: {mode}}, hitMob() {}, landArrow: Guns.prototype.landArrow}; return {drops, strike: (p, block, mob) => Guns.prototype.arrowStrike.call(self, p, block, mob)}; };
  const arrow = (ammo = {}) => ({key: "rnd_arrow", pos: [1, 2, 3], age: 0.1, spec: {speed: 60}, sweepFrom: [0, 2, 3], gun: {}, ammo});
  const s = make("survival");
  assert.equal(s.strike(arrow(), {nx: -1, ny: 0, nz: 0}, null), true, "finished: no stuck arrow flies on"); assert.deepEqual(s.drops, [["rnd_arrow", 1, 0.85, 2, 3]]);
  const h = make("survival"); h.strike(arrow(), null, {body: {x: 5, y: 1, z: 6}}); assert.deepEqual(h.drops, [["rnd_arrow", 1, 5, 1.4, 6]]);
  const c = make("creative"); c.strike(arrow(), {nx: 0, ny: 1, nz: 0}, null); assert.deepEqual(c.drops, []);
  const b = make("survival"); b.strike(arrow({blast: 1.6}), {nx: 0, ny: 1, nz: 0}, null); b.strike(arrow({blast: 1.6}), null, {body: {x: 0, y: 0, z: 0}}); assert.deepEqual(b.drops, [], "a burst arrow is gone in its burst");
});

test("no arrow from nowhere: a pouch's free rounds (magazine and shell by shell) and a thrifty free shot leave no arrow item; pack + ground arrows are conserved", () => {
  const POUCH_ARROWS = 8, SHELLS = 4, THRIFTY = 3, SHOTS = 12;
  const load = (gunKey, packArrows, perk = null) => {
    const inv = new Inventory(); inv.slots[0] = newStack(ITEM.rnd_arrow, packArrows); inv.slots[1] = newStack(ITEM.ammo_pouch, 1);
    const self = {g: {inventory: inv, player: {mode: "survival"}, sound() {}}, mags: {}, mag: Guns.prototype.mag, reload: null};
    const gun = {...GUNS[gunKey], perk};
    const mag = self.mag(gunKey), n = gun.mag;
    self.reload = {gunKey, kind: "rnd_arrow", left: 0, total: 1, n, shells: gun.shell ? n : 0, shellAt: 0};
    Guns.prototype.updateReload.call(self, gun.shell ? 1 : 0.1, gun);
    return {inv, mag, gun};
  };
  // a magazine reload with a pouch (repeater: 8 rounds cost 6 arrows), then every round fired: the paid ones may land, the free ones not
  const a = load("repeater_crossbow", POUCH_ARROWS);
  assert.equal(a.inv.count("rnd_arrow"), 2, "8 rounds cost 6 arrows from 8");
  const landed = Array.from({length: a.gun.mag}, () => spentRound(a.mag, false)).filter(Boolean).length;
  assert.equal(landed, 6, "only the 6 paid rounds come down as arrows");
  assert.equal(a.inv.count("rnd_arrow") + landed, POUCH_ARROWS, "pack + ground = what it was");
  // a thrifty gun's free shots keep their round in the magazine and land nothing; the paid ones that follow do
  const t = load("hunting_bow", SHELLS); t.mag.free = 0; t.mag.n = 1;
  let ground = 0, rounds = 1;
  for (let shot = 1; shot <= SHOTS; shot++) { if (t.mag.n === 0) { t.mag.n = 1; rounds++; } if (spentRound(t.mag, shot % THRIFTY === 0)) ground++; }
  assert.equal(ground, SHOTS - Math.floor(SHOTS / THRIFTY), "free shots land no arrow");
  // a bow loaded shell by shell with a pouch: the free shell lands nothing
  const paid = load("hunting_bow", SHELLS);
  assert.deepEqual([paid.mag.n, paid.mag.free, paid.inv.count("rnd_arrow")], [1, 0, SHELLS - 1], "the first shell is paid");
  assert.equal(spentRound(paid.mag, false), true);
  const inv = new Inventory(); inv.slots[0] = newStack(ITEM.rnd_arrow, SHELLS); inv.slots[1] = newStack(ITEM.ammo_pouch, 1);
  const self = {g: {inventory: inv, player: {mode: "survival"}, sound() {}}, mags: {}, mag: Guns.prototype.mag, reload: null};
  self.reload = {gunKey: "hunting_bow", kind: "rnd_arrow", left: 0, total: 1, n: 1, shells: 1, shellAt: 0, fed: SHELLS - 1}; // the fourth shell of a reload
  Guns.prototype.updateReload.call(self, 1, GUNS.hunting_bow);
  const free = self.mag("hunting_bow");
  assert.deepEqual([free.n, free.free, inv.count("rnd_arrow")], [1, 1, SHELLS], "the fourth shell cost nothing");
  assert.equal(spentRound(free, false), false, "so no arrow comes down for it");
});

test("a shot holds its bow by KEY: the pack is reordered while the bow is drawn and the arrow still leaves from the bow (it wears), none from a fist; a bow gone is a named refusal", () => {
  const f = field(), aim = [WALL_X + 0.5, 1.5, 0.5], draw = f.actor.shootJob(aim, "hunting_bow");
  f.inv.slots.unshift(f.inv.slots.pop()); // a stall's hand-over moved every stack one slot on
  f.actor.runNow(draw);
  assert.equal(f.inv.count("rnd_arrow"), 4, "the arrow left the pack");
  assert.equal(f.inv.slots.find(s => s && s.id === ITEM.hunting_bow).dur, items[ITEM.hunting_bow].dur - 1, "the bow wore");
  const g = field(), lost = g.actor.shootJob(aim, "hunting_bow"); g.inv.slots[0] = null;
  assert.throws(() => g.actor.runNow(lost), e => e.constructor.name === "ActorRefusal" && /has no/.test(e.message));
});

console.log(`${passed} tests passed`);
