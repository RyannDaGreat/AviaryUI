// Sleds without a browser (sleds/slide.js, ground.js, sled.js): the slope pull, friction by surface, steering, brake, walls, water, ledges, saving, the item, and what a step costs.
// Run: node tests/sleds.mjs
import assert from "node:assert/strict";
import {ID} from "../src/game/blocks.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {slopeAccel, slideStep, frictionOf, gripOf, turnRate, FRICTION, SLIDE_GRAVITY} from "../src/game/sleds/slide.js";
import {groundAt, slopeAt} from "../src/game/sleds/ground.js";
import {Sled} from "../src/game/sleds/sled.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const DT = 1 / 20;

/**
 * A hillside: the ground height is the integer H(x, z) (cells below it are stone, the top cell is `surface`), water fills `pond` up to the ground, nothing is loaded past `edge`.
 * @param {(x: number, z: number) => number} H - top of the ground (a cell index + 1)
 */
function hill(H, surface = ID.snow, {pond = () => false, wall = () => false, edge = 1e9} = {}) {
  const getBlock = (x, y, z) => {
    if (Math.abs(x) > edge || Math.abs(z) > edge) return -1;
    if (wall(x, y, z)) return ID.stone;
    const h = H(x, z);
    if (y < h - 1) return ID.stone;
    if (y === h - 1) return pond(x, z) ? ID.water_8 : surface;
    return 0;
  };
  return {getBlock, minY: 0};
}
/** Ground falling one block every four blocks toward +z, from 80 at z = 0. */
const SLOPE = (x, z) => 80 - Math.floor(z / 4);
const FLAT = () => 60;
const run = (sled, world, seconds, cmd = {forward: 0, turn: 0}) => {
  const log = {knock: 0, landed: 0, steps: 0};
  for (let t = 0; t < seconds; t += DT) { const out = sled.step(DT, world, cmd); log.knock = Math.max(log.knock, out.knock); log.landed = Math.max(log.landed, out.landed); log.steps++; }
  return log;
};
/** A sled standing on the ground at (x, z) of a world. */
const sledOn = (world, x, z, extra = {}) => new Sled({x, z, y: groundAt(world, x, z, 10000).top, ...extra}, {group: {position: {set() {}}}});
/** Yaw that faces +z (down the SLOPE): heading is (-sin yaw, -cos yaw). */
const FACE_DOWNHILL = Math.PI;

test("slope pull: flat is none, steeper pulls harder, a 45 degree slope gives half of gravity, always downhill", () => {
  assert.deepEqual(slopeAccel(0, 0), [0, 0]);
  const [ax] = slopeAccel(0.5, 0);
  assert.equal(ax, -12);
  assert.equal(slopeAccel(0, -1)[1], SLIDE_GRAVITY / 2);
  assert.ok(Math.hypot(...slopeAccel(5, 0)) < SLIDE_GRAVITY, "a cliff is no more than gravity");
});

test("surfaces: ice slickest, then snow, grass drags, dirt more, sand and mud stop it", () => {
  const order = ["ice", "snow", "grass", "dirt", "sand", "mud"].map(frictionOf);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.ok(gripOf("ice") < gripOf("snow") && gripOf("snow") < gripOf("dirt"));
  assert.equal(frictionOf("unheard_of"), 0.3);
  assert.ok(Object.values(FRICTION).every(f => f > 0), "no surface is frictionless: a sled always stops in the end");
});

test("slideStep: still on grippy ground below the friction, slides on a slick slope, never reverses", () => {
  const still = {yaw: 0, vx: 0, vz: 0}, none = {forward: 0, turn: 0};
  assert.equal(slideStep(still, none, {gx: 0, gz: 0.3, friction: 0.35, grip: 7}, DT).vz, 0);
  assert.ok(slideStep(still, none, {gx: 0, gz: 0.3, friction: 0.045, grip: 2.5}, DT).vz < 0);
  let s = {yaw: 0, vx: 0, vz: -6};
  for (let i = 0; i < 200; i++) s = slideStep(s, none, {gx: 0, gz: 0, friction: 0.35, grip: 7}, DT);
  assert.deepEqual([s.vx, s.vz], [0, 0]);
});

test("slideStep: D turns right and A left, slower at speed; the brake stops it; the kick works only while slow", () => {
  const ice = {gx: 0, gz: 0, friction: 0.012, grip: 0.8};
  assert.ok(slideStep({yaw: 0, vx: 0, vz: -5}, {forward: 0, turn: 1}, ice, DT).yaw < 0);
  assert.ok(slideStep({yaw: 0, vx: 0, vz: -5}, {forward: 0, turn: -1}, ice, DT).yaw > 0);
  assert.ok(turnRate(20) < turnRate(0) / 2);
  assert.equal(slideStep({yaw: 0, vx: 0, vz: -8}, {forward: -1, turn: 0}, ice, 1).vz, 0);
  assert.ok(slideStep({yaw: 0, vx: 0, vz: 0}, {forward: 1, turn: 0}, ice, DT).vz < 0, "a kick from rest goes along the heading");
  assert.ok(slideStep({yaw: 0, vx: 0, vz: -12}, {forward: 1, turn: 0}, ice, DT).vz > -12, "no kick at speed");
});

test("on ice a turn drifts (sideways speed lives), on dirt the runners bite", () => {
  const drift = grip => { let s = {yaw: 0.5, vx: 0, vz: -10}; for (let i = 0; i < 10; i++) s = slideStep(s, {forward: 0, turn: 0}, {gx: 0, gz: 0, friction: 0.012, grip}, DT); return Math.abs(s.vx * Math.cos(s.yaw) - s.vz * Math.sin(s.yaw)); };
  assert.ok(drift(gripOf("ice")) > 3 * drift(gripOf("dirt")), `ice drift ${drift(gripOf("ice"))} dirt ${drift(gripOf("dirt"))}`);
});

test("the ground reader: height, surface material (snow lying on dirt is snow), slope, water, unloaded columns", () => {
  const world = hill(SLOPE);
  assert.deepEqual(groundAt(world, 0.5, 0.5, 80), {top: 80, material: "snow", wet: false, unloaded: false});
  assert.equal(groundAt(hill(FLAT, ID.grass), 0.5, 0.5, 60).material, "grass");
  assert.equal(groundAt(hill(FLAT, ID.ice), 0.5, 0.5, 60).material, "ice");
  const {gx, gz} = slopeAt(world, 0.5, 20.5, 75, 75);
  assert.ok(Math.abs(gx) < 1e-9 && gz < -0.2 && gz > -0.3, `slope ${gx} ${gz}`);
  assert.equal(groundAt(hill(FLAT, ID.snow, {pond: () => true}), 0.5, 0.5, 60).wet, true);
  assert.equal(groundAt(hill(FLAT, ID.snow, {edge: 3}), 9.5, 0.5, 60).unloaded, true);
  assert.equal(groundAt({getBlock: () => 0, minY: 0}, 0.5, 0.5, 60), null);
});

test("a sled on a snow slope slides downhill and speeds up; ice is faster than snow; grass holds a gentle slope", () => {
  const world = hill(SLOPE), start = () => sledOn(world, 0.5, 4.5, {yaw: FACE_DOWNHILL});
  const sled = start(); run(sled, world, 3);
  assert.ok(sled.state.z > 4.5 + 5 && sled.speed > 4, `snow: z ${sled.state.z} speed ${sled.speed}`);
  assert.ok(Math.abs(sled.y - groundAt(world, sled.state.x, sled.state.z, sled.y).top) < 1.2, "it rides the ground");
  const fast = (surface) => { const w = hill(SLOPE, surface), s = sledOn(w, 0.5, 4.5, {yaw: FACE_DOWNHILL}); run(s, w, 3); return s.state.z; };
  assert.ok(fast(ID.ice) > fast(ID.snow), "ice beats snow");
  assert.ok(fast(ID.snow) > fast(ID.grass), "snow beats grass");
  assert.ok(fast(ID.grass) > fast(ID.sand) - 0.01);
  const still = sledOn(hill(SLOPE, ID.sand), 0.5, 4.5); run(still, hill(SLOPE, ID.sand), 3);
  assert.ok(still.speed === 0 && Math.abs(still.state.z - 4.5) < 0.01, "sand holds it");
});

test("a long steep run tops out (drag), and a flat grass run-out brings it to a stop", () => {
  const steep = hill((x, z) => 3000 - Math.floor(z / 2), ID.ice), s = sledOn(steep, 0.5, 4.5, {yaw: FACE_DOWNHILL});
  run(s, steep, 20);
  const top = s.speed; run(s, steep, 2);
  assert.ok(top > 15 && s.speed < top * 1.1, `top speed ${top} then ${s.speed}`);
  const world = hill((x, z) => z < 30 ? 80 - Math.floor(z / 4) : 73, ID.snow);
  const run2 = sledOn(world, 0.5, 4.5, {yaw: FACE_DOWNHILL}); run(run2, world, 40);
  assert.ok(run2.speed < 5, "on flat snow it slows");
  const grass = hill((x, z) => z < 30 ? 80 - Math.floor(z / 4) : 73, ID.grass), g2 = sledOn(grass, 0.5, 4.5, {yaw: FACE_DOWNHILL}); run(g2, grass, 40);
  assert.ok(g2.speed === 0, `grass stops it: ${g2.speed}`);
});

test("steering: D turns the heading right, A left; a sled steered across the slope leaves the line", () => {
  const world = hill(SLOPE), a = sledOn(world, 0.5, 4.5, {yaw: FACE_DOWNHILL}), b = sledOn(world, 0.5, 4.5, {yaw: FACE_DOWNHILL});
  run(a, world, 2, {forward: 0, turn: 1}); run(b, world, 2, {forward: 0, turn: -1});
  assert.ok(a.state.yaw < FACE_DOWNHILL && b.state.yaw > FACE_DOWNHILL);
  assert.ok(a.state.x * b.state.x < 0 || a.state.x !== b.state.x, "they went different ways");
});

test("a wall stops it with a knock; it never ends inside the wall", () => {
  const world = hill(SLOPE, ID.ice, {wall: (x, y, z) => z >= 24 && y >= 80 - 6 && y < 90}), s = sledOn(world, 0.5, 8.5, {yaw: FACE_DOWNHILL});
  const log = run(s, world, 8);
  assert.ok(log.knock > 2, `knock ${log.knock}`);
  assert.ok(s.state.z < 24, `z ${s.state.z}`);
});

test("a one-block kerb beside a steep run holds a sled steered into it, though the sled rides above the ground on the way down", () => {
  const H = (x, z) => 400 - Math.floor(z / 2), world = hill(H, ID.ice, {wall: (x, y, z) => x <= -2 && y === H(x, z)}), s = sledOn(world, 0.5, 4.5, {yaw: FACE_DOWNHILL});
  let leftmost = s.state.x;
  for (let t = 0; t < 12; t += DT) { s.step(DT, world, {forward: 0, turn: 1}); leftmost = Math.min(leftmost, s.state.x); }
  assert.ok(leftmost > -2.2 && s.state.z > 100, `leftmost ${leftmost} z ${s.state.z}`);
});

test("water is a wall: the sled stops at the pond's edge", () => {
  const world = hill((x, z) => z < 16 ? 80 - Math.floor(z / 4) : 76, ID.ice, {pond: (x, z) => z >= 24}), s = sledOn(world, 0.5, 4.5, {yaw: FACE_DOWNHILL});
  run(s, world, 10);
  assert.ok(s.state.z < 24, `z ${s.state.z}`);
});

test("a ledge: the sled flies off, lands on the lower ground and is on it", () => {
  const world = hill((x, z) => z < 20 ? 80 : 70, ID.ice), s = sledOn(world, 0.5, 4.5, {yaw: FACE_DOWNHILL, vz: 8});
  let flew = false, landed = 0;
  for (let t = 0; t < 6; t += DT) { const out = s.step(DT, world, {forward: 0, turn: 0}); flew ||= s.airborne; landed = Math.max(landed, out.landed); }
  assert.ok(flew && landed > 5, `flew ${flew} landed ${landed}`);
  assert.ok(!s.airborne && Math.abs(s.y - 70) < 0.2, `y ${s.y}`);
});

test("a one-block stair is ridden down, not flown off", () => {
  const world = hill((x, z) => 80 - Math.floor(z / 3), ID.ice), s = sledOn(world, 0.5, 4.5, {yaw: FACE_DOWNHILL, vz: 6});
  for (let t = 0; t < 3; t += DT) { s.step(DT, world, {forward: 0, turn: 0}); assert.ok(!s.airborne, `airborne at z ${s.state.z}`); }
});

test("a column that is not loaded holds the sled; a placed sled on flat ground stays and sleeps", () => {
  const world = hill(SLOPE, ID.ice, {edge: 6}), s = sledOn(world, 0.5, 4.5, {yaw: FACE_DOWNHILL});
  run(s, world, 5);
  assert.ok(s.state.z < 7, `z ${s.state.z}`); // cells up to 6 are loaded
  const flat = hill(FLAT, ID.snow), f = sledOn(flat, 0.5, 0.5);
  run(f, flat, 1);
  assert.ok(!f.awake() && f.rest > 0, "a still sled sleeps");
});

test("the model tilts with the slope: nose down when facing downhill, nose up facing uphill", () => {
  const world = hill(SLOPE, ID.grass), down = sledOn(world, 0.5, 20.5, {yaw: FACE_DOWNHILL}), up = sledOn(world, 0.5, 20.5, {yaw: 0});
  for (const s of [down, up]) run(s, world, 1);
  assert.ok(down.pitch < -0.1 && up.pitch > 0.1, `down ${down.pitch} up ${up.pitch}`);
});

test("saving: position, heading and speed come back; ids are kept", () => {
  const world = hill(SLOPE), s = sledOn(world, 0.5, 4.5, {yaw: FACE_DOWNHILL}); run(s, world, 2);
  const back = new Sled(JSON.parse(JSON.stringify(s.toJSON())), {group: {position: {set() {}}}});
  assert.deepEqual(back.toJSON(), s.toJSON());
  assert.equal(back.id, s.id);
});

test("the item: a Sled gadget with a bench recipe of planks, sticks and a rope; Ice Skates are still movement gear", () => {
  const sled = items[ITEM.sled];
  assert.equal(sled.kind, "gadget"); assert.equal(sled.name, "Sled");
  assert.ok(sled.desc.length > 10 && !/\b(seamless|robust|leverage|elevate)\b/i.test(sled.desc));
  assert.ok(recipes.some(r => r.out === "sled" || items[r.out]?.key === "sled" || r.id === ITEM.sled));
  assert.ok(ITEM.ice_skates > 0 && items[ITEM.ice_skates].skate > 0);
});

test("cost: one step of a ridden sled on stepped terrain, over many frames", () => {
  const world = hill((x, z) => 600 - Math.floor(z / 4) - Math.floor(x / 9), ID.snow), s = sledOn(world, 0.5, 4.5, {yaw: FACE_DOWNHILL});
  const N = 20000, begin = process.hrtime.bigint();
  for (let i = 0; i < N; i++) { s.step(DT, world, {forward: 0, turn: (i >> 6) % 2 ? 1 : -1}); if (s.state.z > 1000 || s.state.x > 1000) { s.state.z = 4.5; s.state.x = 0.5; s.y = 600; } }
  const micros = Number(process.hrtime.bigint() - begin) / 1000 / N;
  console.log(`cost: ${micros.toFixed(1)} microseconds per sled step (stub world, moving down a stepped slope)`);
  assert.ok(micros < 500, `${micros} us per step`);
});

console.log(`${passed} tests passed`);
