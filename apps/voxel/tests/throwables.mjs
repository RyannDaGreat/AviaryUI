// Snowballs: the item, its recipes, what snow drops and scoops, the throw, the hit rules and the online message. No browser.
// Run: node tests/throwables.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import {items, ITEM, recipes} from "../src/game/items.js";
import {blocks, ID} from "../src/game/blocks.js";
import {KINDS} from "../src/game/mobs.js";
import {itemDesc} from "../src/game/describe.js";
import {MAX_DESC_WORDS} from "../src/game/descriptions.js";
import {iconPixels} from "../src/game/icons.js";
import {categoryOf} from "../src/game/hand.js";
import {Projectiles} from "../src/game/combat.js";
import {registerThrowableSfx} from "../src/game/throwables/sounds.js";
import {BALLS_PER_BLOCK, FULL_SNOW, snowLayerDrop, scoopSnow, hatesSnow, snowballDamage, SNOW_HATER_DAMAGE} from "../src/game/throwables/snowball.js";
import {Throwables, snowEighths, snowKeyOf} from "../src/game/throwables/runtime.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const snowball = items[ITEM.snowball];

test("the snowball is an item with a description, an icon and the throw pose", () => {
  assert.ok(snowball, "snowball registered");
  const text = itemDesc(snowball.id);
  assert.ok(text && text.split(/\s+/).length <= MAX_DESC_WORDS, text);
  const px = iconPixels(snowball, 16);
  let opaque = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] > 100) opaque++;
  assert.ok(opaque > 60, `${opaque} icon pixels`);
  assert.equal(categoryOf(snowball), "arsenal_throw");
});

test("four snowballs make a snow block and a snow block makes four snowballs", () => {
  const to = recipes.find(r => r.out === "snow" && r.in.length === 1 && r.in[0][0] === "snowball");
  const from = recipes.find(r => r.out === "snowball" && r.in[0][0] === "snow");
  assert.deepEqual([to.n, to.in[0][1], to.station], [1, BALLS_PER_BLOCK, "hand"]);
  assert.deepEqual([from.n, from.in[0][1], from.station], [BALLS_PER_BLOCK, 1, "hand"]);
});

test("digging snow gives snowballs: a block four, a layer half a snowball per eighth on average", () => {
  const snow = blocks[ID.snow];
  assert.deepEqual([snow.drop, snow.dropMin], ["snowball", BALLS_PER_BLOCK]);
  for (let k = 1; k <= 7; k++) {
    const def = blocks[ID[`snow_layer_${k}`]], mean = (def.dropMin + def.dropMax) / 2 * (def.dropChance ?? 1);
    assert.equal(def.drop, "snowball", `layer ${k}`);
    assert.equal(mean, k / 2, `layer ${k} gives ${mean} snowballs on average`);
    assert.ok(def.dropMin >= 1, "never an empty drop");
  }
  assert.deepEqual(snowLayerDrop(1), {drop: "snowball", dropMin: 1, dropMax: 1, dropChance: 0.5});
});

test("scooping takes two eighths per snowball and never makes snow", () => {
  for (let level = 1; level <= FULL_SNOW; level++) {
    const {left, chance} = scoopSnow(level);
    assert.ok(left >= 0 && left < level);
    assert.equal((level - left) / 2, chance, `level ${level}: snow taken matches the snowball`);
  }
  assert.equal(snowKeyOf(scoopSnow(FULL_SNOW).left), "snow_layer_6");
  assert.equal(snowEighths(blocks[ID.snow]), FULL_SNOW);
  assert.equal(snowEighths(blocks[ID.snow_layer_3]), 3);
  assert.equal(snowEighths(blocks[ID.stone]), 0);
});

test("fire creatures hate snow; others only get pushed", () => {
  assert.ok(hatesSnow(KINDS.magmaleaper), "the lava leaper");
  assert.equal(snowballDamage(KINDS.magmaleaper), SNOW_HATER_DAMAGE);
  assert.ok(hatesSnow(KINDS.wickimp, "wickimp"), "the candle imp");
  const calm = Object.entries(KINDS).filter(([k, d]) => !d.fireproof && k !== "wickimp");
  assert.ok(calm.length > 10);
  for (const [k, d] of calm) assert.equal(snowballDamage(d, k), 0, k);
  console.log("   kinds that hate snow:", Object.keys(KINDS).filter(k => hatesSnow(KINDS[k], k)).join(" "));
});

test("the three sounds register", () => {
  const names = [];
  registerThrowableSfx((n, run) => { names.push(n); assert.equal(typeof run, "function"); }, {tone() {}, noise() {}});
  assert.deepEqual(names, ["snowball_throw", "snowball_hit", "snowball_scoop"]);
});

/** A small stand-in game: one block row, a player, a pack, recorded sounds, edits and messages. */
function fakeGame({mode = "survival", online = false} = {}) {
  const log = {sounds: [], sets: [], sent: [], hurt: [], pushed: []};
  const slots = [{id: ITEM.snowball, n: 3}];
  const g = {
    log,
    player: {mode, eye: [0, 10, 0], dir: [1, 0, 0], body: {x: 0, y: 8, z: 0, w: 0.6, h: 1.8}, dead: false, push: (...v) => log.pushed.push(v)},
    inventory: {selected: 0, slots, takeOne(i) { slots[i].n--; }, add(id, n) { slots.push({id, n}); return 0; }},
    sim: {set: (x, y, z, id) => log.sets.push([x, y, z, id])},
    world: {raycast: () => null, getBlock: () => 0},
    portals: {carryShot: () => false}, // no portals open (portals.js)
    settings: {fxStreaks: false}, // projectile meshes are drawn without motion streaks
    mobs: {rayHit: () => null},
    particles: {burst() {}, chips() {}, add() {}},
    hand: {swingNow() {}},
    sound: n => log.sounds.push(n),
    drop() {},
    damageMob: (m, dmg, from, knock) => log.hurt.push([m.def.name, dmg, knock]),
    weather: {fires: {map: new Map(), putOut(f, key) { this.map.delete(key); log.sounds.push("out"); }}},
    net: online ? {online: {broadcast: (type, payload) => log.sent.push([type, payload])}, transport: {}} : null,
  };
  g.rayShot = (o, d, len) => g.world.raycast(o, d, len); // the game's shot ray: world blocks and assembly blocks (no assemblies here)
  g.projectiles = new Projectiles(new THREE.Scene(), g);
  return g;
}

test("throwing uses one snowball in survival, none in creative, and tells the other players", () => {
  const g = fakeGame({online: true}), t = new Throwables(g);
  assert.equal(t.use(null, snowball, false, false), true);
  assert.equal(g.inventory.slots[0].n, 2);
  assert.equal(g.projectiles.list.length, 1);
  assert.deepEqual(g.log.sent[0][0], "throw");
  assert.ok(g.log.sounds.includes("snowball_throw"));
  const c = fakeGame({mode: "creative"}), tc = new Throwables(c);
  tc.use(null, snowball, false, false);
  assert.equal(c.inventory.slots[0].n, 3, "creative keeps it");
});

test("scooping: an empty hand on snow takes a snowball and lowers the snow; sneaking with a snowball scoops too", () => {
  const g = fakeGame(), t = new Throwables(g), target = {x: 4, y: 7, z: 2, id: ID.snow};
  assert.equal(t.use(target, null, false, false), true);
  assert.deepEqual(g.log.sets[0], [4, 7, 2, ID.snow_layer_6]);
  assert.ok(g.inventory.slots.some(s => s.id === ITEM.snowball && s.n === 1));
  assert.equal(t.use({...target, id: ID.snow_layer_2}, snowball, true, false), true);
  assert.deepEqual(g.log.sets[1], [4, 7, 2, 0], "two eighths taken leave nothing");
  assert.equal(t.use({...target, id: ID.stone}, null, false, false), false, "not snow: not handled");
  assert.equal(t.use(target, null, false, true), false, "a creature in the way: the empty hand talks to it");
});

test("a snowball in flight pushes a creature, hurts a fire creature, and puts out a fire where it lands", () => {
  const g = fakeGame(), t = new Throwables(g);
  const deer = {id: 1, def: {name: "Deer"}, body: {x: 3, y: 9, z: 0, h: 1}}, leaper = {id: 2, def: KINDS.magmaleaper, body: {x: 3, y: 9, z: 0, h: 1}};
  for (const m of [deer, leaper]) {
    g.mobs.rayHit = () => ({mob: m, t: 0.1});
    t.launch([0, 10, 0], [20, 0, 0], "player");
    g.projectiles.update(0.05);
  }
  assert.deepEqual(g.log.hurt.map(h => h.slice(0, 2)), [["Deer", 0], ["Magmaleaper", SNOW_HATER_DAMAGE]]);
  assert.equal(g.projectiles.list.length, 0);
  g.mobs.rayHit = () => null;
  g.weather.fires.map.set("5,9,0", {});
  g.world.raycast = () => ({t: 0.1, x: 5, y: 9, z: 0, nx: -1, ny: 0, nz: 0, id: ID.oak_planks});
  t.launch([0, 10, 0], [20, 0, 0], "player");
  g.projectiles.update(0.05);
  assert.equal(g.weather.fires.map.size, 0, "the fire went out");
});

test("another player's snowball flies here and pushes you; a bad message throws", () => {
  const g = fakeGame(), t = new Throwables(g);
  t.onRemote({k: "snowball", p: [-2, 9, 0], v: [20, 0, 0]});
  for (let i = 0; i < 10 && g.projectiles.list.length; i++) g.projectiles.update(0.02);
  assert.equal(g.log.pushed.length, 1, "pushed once");
  assert.ok(g.log.pushed[0][0] > 0, "away from the thrower");
  assert.throws(() => t.onRemote({k: "rock", p: [0, 0, 0], v: [0, 0, 0]}));
  assert.throws(() => t.onRemote({k: "snowball", p: [0, 0], v: [0, 0, 0]}));
});

console.log(`${passed} throwables tests passed`);
