// The two-rider Toboggan (sleds/model.js SHAPES, sled.js, passenger.js, index.js): the shapes, seats, slower steering, saving, the item, picking a friend to ride along, and a ride
// with a dog through the manager with a stub game (boarding, riding behind, getting off, a removed dog, a sled that carries nobody).
// Run: node tests/toboggan.mjs
import assert from "node:assert/strict";
import {ID} from "../src/game/blocks.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {SHAPES, SLED, TOBOGGAN} from "../src/game/sleds/model.js";
import {Sled, seatOffset} from "../src/game/sleds/sled.js";
import {Sleds, exitSpots} from "../src/game/sleds/index.js";
import {canRide, pickPassenger, JOIN_RANGE} from "../src/game/sleds/passenger.js";
import {groundAt} from "../src/game/sleds/ground.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // the real models need the renderer's shared uniforms

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const DT = 1 / 20;

/** Ground falling one block every four blocks toward +z from 80 at z = 0, snow on top, nothing past `edge`. */
const world = {minY: 0, getBlock: (x, y, z) => { const h = 80 - Math.floor(z / 4); return y < h - 1 ? ID.stone : y === h - 1 ? ID.snow : 0; }};
const stubPart = () => ({group: {position: {set() {}}, rotation: {}, traverse() {}}, body: {rotation: {}}, lit: {uniforms: {uCell: {value: {set() {}}}}}});
const tobogganAt = (x, z, extra = {}) => new Sled({x, z, y: groundAt(world, x, z, 10000).top, kind: "toboggan", ...extra}, stubPart());
const dog = (x, z, extra = {}) => ({kind: "dog", friend: true, name: "Biscuit", body: {x, y: 70, z, vx: 3, vy: 0, vz: 3}, yaw: 0, ...extra});

test("shapes: the toboggan is longer and wider, has two seats (player first, the second behind), and steers slower than the sled", () => {
  assert.deepEqual(Object.keys(SHAPES), ["sled", "toboggan"]);
  assert.ok(TOBOGGAN.length > SLED.length && TOBOGGAN.width > SLED.width);
  assert.deepEqual(SHAPES.sled.seats, [0]);
  const [front, back] = SHAPES.toboggan.seats;
  assert.ok(front < 0 && back > 0 && back > front && Math.abs(back) < TOBOGGAN.length / 2, "both seats are on the deck, the player in front");
  assert.ok(SHAPES.toboggan.steer < SHAPES.sled.steer);
  assert.equal(SHAPES.toboggan.item, "toboggan");
});

test("seats: the second seat is toward the tail on the heading, on the ground plane", () => {
  const t = tobogganAt(10, 20, {yaw: 0});
  const [x0, y0, z0] = t.seatPosition(0), [x1, y1, z1] = t.seatPosition(1);
  assert.ok(z1 > z0 && Math.abs(x1 - x0) < 1e-9, "facing north the tail is toward +z");
  assert.equal(y0, y1);
  const east = tobogganAt(10, 20, {yaw: -Math.PI / 2}); // faces +x: the tail is toward -x
  assert.ok(east.seatPosition(1)[0] < east.seatPosition(0)[0]);
  assert.deepEqual(seatOffset({x: 1, z: 2, yaw: 0.7}, 0), [1, 2]);
  assert.equal(new Sled({x: 0, z: 0, y: 5}, stubPart()).seatPosition(0)[0], 0, "the sled's one seat is the middle");
});

test("saving: the kind is saved and restored; an old save without a kind is a sled; a bad kind throws", () => {
  const t = tobogganAt(5, 6, {yaw: 1});
  const json = JSON.parse(JSON.stringify(t.toJSON()));
  assert.equal(json.kind, "toboggan");
  assert.equal(new Sled(json, stubPart()).kind, "toboggan");
  const {kind, ...old} = json;
  assert.equal(new Sled(old, stubPart()).kind, "sled");
  assert.throws(() => new Sled({x: 0, z: 0, y: 0, kind: "canoe"}, stubPart()), /unknown kind canoe/);
});

test("steering: the same lean turns a toboggan less than a sled", () => {
  const turned = kind => {
    const s = new Sled({x: 0.5, z: 4.5, y: groundAt(world, 0.5, 4.5, 10000).top, vz: -4, kind}, stubPart());
    for (let i = 0; i < 20; i++) s.step(DT, world, {forward: 0, turn: 1});
    return Math.abs(s.state.yaw);
  };
  const sled = turned("sled"), toboggan = turned("toboggan");
  assert.ok(toboggan > 0 && toboggan < sled * 0.9, `yaw turned: sled ${sled.toFixed(2)}, toboggan ${toboggan.toFixed(2)}`);
});

test("exit spots: beside the sled, further out for a toboggan; there are always more than two so the rider and the passenger do not share one", () => {
  assert.deepEqual(exitSpots(SLED)[0].map(v => Math.round(v * 100) / 100), [0, 1.15]);
  assert.ok(exitSpots(TOBOGGAN)[2][0] < exitSpots(SLED)[2][0], "the toboggan's end spot is further out");
  assert.ok(exitSpots(TOBOGGAN).length >= 4);
});

test("who rides along: the nearest following friend dog or wolf in range, never a wild or sitting one", () => {
  assert.ok(canRide(dog(0, 0)) && canRide(dog(0, 0, {kind: "wolf"})));
  for (const bad of [{friend: false}, {sit: true}, {removed: true}, {held: true}, {ridden: true}, {puppet: true}, {kind: "deer"}]) assert.ok(!canRide(dog(0, 0, bad)), JSON.stringify(bad));
  const near = dog(2, 0), far = dog(6, 0);
  assert.equal(pickPassenger([far, near], {x: 0, z: 0}), near);
  assert.equal(pickPassenger([dog(JOIN_RANGE + 1, 0)], {x: 0, z: 0}), null);
  assert.equal(pickPassenger([dog(1, 0, {sit: true}), far], {x: 0, z: 0}), far, "the one told to stay is skipped");
});

test("the item: a gadget with a bench recipe of planks, sticks and rope, registered after the sled and the hang glider; the sled keeps its recipe", () => {
  const item = items[ITEM.toboggan];
  assert.equal(item.kind, "gadget"); assert.equal(item.name, "Toboggan");
  assert.ok(item.desc.length > 10 && !/\b(seamless|robust|leverage|elevate)\b/i.test(item.desc));
  assert.ok(ITEM.toboggan > ITEM.hang_glider && ITEM.toboggan > ITEM.sled);
  const rs = recipes.filter(r => r.out === "toboggan");
  assert.equal(rs.length, 1); assert.equal(rs[0].station, "bench");
  assert.ok(recipes.some(r => r.out === "sled"));
  assert.ok(!(items[ITEM.sled].aliases ?? []).includes("toboggan"), "the word belongs to the Toboggan now");
});

/** A stub game with a player, a mob list with an `animate` that records, and the sounds and messages. */
function stubGame(mobs) {
  const said = [], drops = [], poses = [];
  const body = {x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0};
  const player = {body, locked: null, seat: null, mode: "survival", yaw: 0, eye: [0, 0, 0], dir: [0, 0, -1], dead: false, teleport(x, y, z) { Object.assign(body, {x, y, z}); }, push() {}};
  const keys = new Set(), pressed = new Set();
  const g = {world: {...world, getLight: () => ({sky: 15, block: 0}), firstSolidT: () => Infinity}, player, mobs: {list: mobs, animate: (m, dt) => poses.push([m.name, m.sitting])}, say: t => said.push(t), sound() {}, drop: (...a) => drops.push(a),
    renderer: {scene: {add() {}, remove() {}}}, input: {isDown: k => keys.has(k), wasPressed: k => pressed.delete(k) || false}, particles: {burst() {}}, interact: {target: null}, inventory: {takeOne() {}, selected: 0}};
  return {g, said, drops, poses, keys, press: k => pressed.add(k)};
}
/** A Sleds manager whose models are stubs (no GPU): spawn builds the real model, which works in node. */
const manager = g => new Sleds(g, null);

test("a ride with a dog: it hops on behind, sits on the second seat facing forward, and hops off beside the toboggan when the player does", () => {
  const friend = dog(3, 4.5), s = stubGame([friend]), sleds = manager(s.g);
  const t = sleds.spawn({x: 0.5, z: 4.5, y: groundAt(world, 0.5, 4.5, 10000).top, yaw: Math.PI, kind: "toboggan"});
  sleds.board(t);
  assert.equal(sleds.passenger, friend); assert.ok(friend.ridden); assert.ok(s.said.some(m => m.includes("Biscuit")));
  for (let i = 0; i < 40; i++) sleds.update(DT);
  const seat = t.seatPosition(1);
  assert.deepEqual([friend.body.x, friend.body.y, friend.body.z].map(v => Math.round(v * 1e6) / 1e6), seat.map(v => Math.round(v * 1e6) / 1e6), "the dog rides the second seat");
  assert.equal(friend.yaw, t.state.yaw); assert.ok(friend.sitting); assert.ok(s.poses.length >= 40, "its sitting pose is drawn every frame");
  assert.ok(t.speed > 1, "the toboggan slid down the slope with both aboard");
  const front = t.seatPosition(0);
  assert.ok(Math.hypot(front[0] - seat[0], front[2] - seat[2]) > 0.8, "the two seats are apart");
  sleds.exit();
  assert.equal(sleds.passenger, null); assert.ok(!friend.ridden); assert.ok(!friend.sitting);
  const p = s.g.player.body;
  assert.ok(Math.hypot(friend.body.x - p.x, friend.body.z - p.z) > 0.5, "the dog and the player got off at different spots");
  assert.ok(Math.hypot(friend.body.x - t.state.x, friend.body.z - t.state.z) < 4, "beside the toboggan");
});

test("a ride without a friend, with a sitting friend, and on a plain sled: nobody rides along", () => {
  const sitting = dog(2, 4.5, {sit: true});
  for (const [kind, mobs] of [["toboggan", []], ["toboggan", [sitting]], ["sled", [dog(2, 4.5)]]]) {
    const s = stubGame(mobs), sleds = manager(s.g), t = sleds.spawn({x: 0.5, z: 4.5, y: groundAt(world, 0.5, 4.5, 10000).top, kind});
    sleds.board(t);
    assert.equal(sleds.passenger, null, kind); assert.ok(mobs.every(m => !m.ridden));
    sleds.update(DT); sleds.exit();
  }
});

test("a dog that is removed while riding is forgotten, not dragged along; the world stopping lets it go", () => {
  const friend = dog(2, 4.5), s = stubGame([friend]), sleds = manager(s.g), t = sleds.spawn({x: 0.5, z: 4.5, y: groundAt(world, 0.5, 4.5, 10000).top, kind: "toboggan"});
  sleds.board(t); sleds.update(DT);
  friend.removed = true; sleds.update(DT);
  assert.equal(sleds.passenger, null);
  sleds.exit();
  const other = dog(2, 4.5), s2 = stubGame([other]), sleds2 = manager(s2.g), t2 = sleds2.spawn({x: 0.5, z: 4.5, y: groundAt(world, 0.5, 4.5, 10000).top, kind: "toboggan"});
  sleds2.board(t2);
  sleds2.stop();
  assert.ok(!other.ridden, "stop() frees the passenger");
});

test("placing and taking back: the Toboggan item puts down a toboggan, the Sled item a sled, and a hit gives each back as its own item", () => {
  const s = stubGame([]), sleds = manager(s.g), norm = v => { const l = Math.hypot(...v); return v.map(c => c / l); };
  const eye = [0.5, 80, 9], dir = [0, 0, -1], target = {x: 0, y: 78, z: 4, ny: 1, t: 5};
  assert.ok(sleds.use(target, eye, dir, {key: "toboggan"}));
  assert.equal(sleds.list.length, 1); assert.equal(sleds.list[0].kind, "toboggan");
  assert.ok(sleds.use({...target, z: 20, t: 5}, [0.5, 80, 25], dir, {key: "sled"}));
  assert.deepEqual(sleds.list.map(t => t.kind), ["toboggan", "sled"]);
  const t = sleds.list[0], aim = norm([0, -0.3, -1]);
  assert.ok(sleds.attack([t.state.x, t.y + 1.2, t.state.z + 3.5], aim), "a hit on the long side takes it back");
  assert.deepEqual(s.drops[0].slice(0, 2), ["toboggan", 1]);
  assert.equal(sleds.list.length, 1);
  const q = sleds.list[0];
  assert.ok(sleds.attack([q.state.x, q.y + 1.2, q.state.z + 3.5], aim));
  assert.deepEqual(s.drops[1].slice(0, 2), ["sled", 1]);
  assert.ok(sleds.hint() === "", "nothing aimed, nothing riding: no hint");
});

console.log(`${passed} tests passed`);
