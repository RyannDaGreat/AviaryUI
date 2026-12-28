// Water wheels and windmill sails as kinetic sources: still water holds a wheel, falling water turns it, its speed follows the water, it drives a
// millstone through shafts and cogs, two wheels against each other jam, sails turn with the wind and stop when boxed in, rotors keep working.
// Run: node tests/power_unit.mjs   (no browser)
import assert from "node:assert/strict";
import {LightNet} from "../src/game/light/net.js";
import {PARTS} from "../src/game/light/parts.js";
import {SOURCE_SPEED, RPM_TO_RAD, driveBy} from "../src/game/light/kinetics.js";
import {waterVelocity, wheelDrive, ringCells, sailDrive, turnAxis, sailSign, FALL_SPEED} from "../src/game/light/power.js";
import {powerPieces} from "../src/game/light/power-views.js";
import {ID} from "../src/game/blocks.js";

const FLOOR = 40, EAST = 2, NORTH = 0, SAMPLE = 10;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
/** A world: stone below FLOOR, air above, plus blocks {"x,y,z": id}. */
const makeWorld = (extra = {}) => ({getBlock: (x, y, z) => extra[`${x},${y},${z}`] ?? (y < FLOOR ? ID.stone : 0), minY: 0});
const ticks = (net, n) => { for (let i = 0; i < n; i++) net.tick(); };
const speed = (net, x, y, z) => net.speedOf(net.partAt(x, y, z));

/** Blocks of a water column falling past the north side (z - 2) of a great wheel at (0, y, 0) with an x axle, and still water under it. */
function fallNorth(y, withStill = true) {
  const w = {};
  for (let dy = -2; dy <= 1; dy++) w[`0,${y + dy},-2`] = dy === 1 ? ID.water_3 : ID.water_7; // a spill cell at the top, falling cells under it
  if (withStill) for (let dz = -1; dz <= 1; dz++) w[`0,${y - 2},${dz}`] = ID.water_8;
  return w;
}

test("water velocity: still, falling, running", () => {
  assert.deepEqual(waterVelocity(() => 8, 0, 0, 0), [0, 0, 0]);
  assert.deepEqual(waterVelocity((x, y) => (y <= 1 ? 7 : 0), 0, 0, 0), [0, -FALL_SPEED, 0]);
  assert.deepEqual(waterVelocity((x, y) => (y === 0 ? 7 - x : 0), 0, 0, 0), [1, 0, 0]);
  assert.equal(waterVelocity(() => 0, 0, 0, 0), null);
});

test("wheel drive: one side turns it, both sides or still water do not", () => {
  const a = [1, 0, 0];
  assert.ok(wheelDrive([{r: [0, 0, -2], v: [0, -5, 0]}], a).omega < 0); // the north side goes down: a turn against +x
  assert.equal(wheelDrive([{r: [0, 0, -2], v: [0, -5, 0]}, {r: [0, 0, 2], v: [0, -5, 0]}], a).omega, 0);
  assert.equal(wheelDrive([{r: [0, -2, 0], v: [0, 0, 0]}], a).omega, 0);
  assert.equal(ringCells(0, 1, 1.5).length, 8);
});

test("drive rule: rotors as before, signed sources set the direction, opposite ones jam", () => {
  const d = {scale: 0, sign: 0};
  assert.ok(driveBy(d, null, SOURCE_SPEED)); assert.deepEqual(d, {scale: SOURCE_SPEED, sign: 0});
  assert.ok(driveBy(d, -8, SOURCE_SPEED)); assert.equal(d.sign, -1);
  assert.equal(driveBy(d, 8, SOURCE_SPEED), false);
});

test("a great wheel in still water does not turn", () => {
  const w = {};
  for (let dz = -2; dz <= 2; dz++) for (let dy = -2; dy <= -1; dy++) w[`0,${FLOOR + 3 + dy},${dz}`] = ID.water_8;
  const net = new LightNet(makeWorld(w));
  net.addPart("great_water_wheel", 0, FLOOR + 3, 0, EAST);
  net.addPart("shaft", 1, FLOOR + 3, 0, EAST);
  ticks(net, SAMPLE * 2);
  assert.equal(speed(net, 0, FLOOR + 3, 0), 0);
  assert.equal(speed(net, 1, FLOOR + 3, 0), 0);
});

test("falling water turns a great wheel and its shaft, at the water's pace, the way the water goes", () => {
  const y = FLOOR + 3, net = new LightNet(makeWorld(fallNorth(y, false)));
  const wheel = net.addPart("great_water_wheel", 0, y, 0, EAST);
  net.addPart("shaft", 1, y, 0, EAST);
  ticks(net, SAMPLE * 2);
  const s = speed(net, 0, y, 0);
  assert.notEqual(s, 0, "turning");
  assert.equal(speed(net, 1, y, 0), s, "the shaft turns with it");
  // water falling down the north side (-z): the north side moves down, so the wheel turns about +x the right-hand way, i.e. against turnAxis(2) = -x
  assert.ok(s * turnAxis(EAST)[0] < 0, "turns the way the water falls");
  assert.ok(Math.abs(wheel.rpm * RPM_TO_RAD * 2.4) <= FALL_SPEED, "its rim never outruns the water");
});

test("more still water under the wheel slows it (it drags), and the water's speed sets the wheel's", () => {
  const y = FLOOR + 3;
  const run = extra => { const net = new LightNet(makeWorld(extra)); net.addPart("great_water_wheel", 0, y, 0, EAST); ticks(net, SAMPLE * 2); return Math.abs(net.partAt(0, y, 0).rpm); };
  const free = run(fallNorth(y, false)), dragged = run(fallNorth(y, true));
  assert.ok(dragged < free, `${dragged} < ${free}`);
});

test("a wheel drives a millstone through a 1:2 cog pair, which turns it twice as fast", () => {
  const y = FLOOR + 3, net = new LightNet(makeWorld(fallNorth(y, false)));
  net.addPart("great_water_wheel", 0, y, 0, EAST);
  net.addPart("shaft", 1, y, 0, EAST);
  net.addPart("big_cog", 2, y, 0, EAST);
  net.addPart("cog", 2, y + 1, 0, EAST);
  net.addPart("shaft", 3, y + 1, 0, EAST);
  const mill = net.addPart("millstone", 4, y + 1, 0, NORTH);
  mill.inv = {in: [{key: "grain", n: 4}], out: []};
  ticks(net, SAMPLE * 2);
  const s = speed(net, 0, y, 0);
  assert.equal(speed(net, 2, y + 1, 0), -2 * s, "small cog: twice as fast, reversed");
  assert.equal(speed(net, 4, y + 1, 0), -2 * s, "the millstone turns");
  const before = mill.work ?? 0;
  ticks(net, 40);
  assert.ok((mill.work ?? 0) > before || mill.inv.out.length > 0, "it grinds");
});

test("two wheels turning against each other on one shaft jam", () => {
  const y = FLOOR + 3, w = fallNorth(y, false);
  for (let dy = -2; dy <= 1; dy++) w[`6,${y + dy},2`] = dy === 1 ? ID.water_3 : ID.water_7; // the second wheel's water falls down its south side
  const net = new LightNet(makeWorld(w));
  net.addPart("great_water_wheel", 0, y, 0, EAST);
  for (let x = 1; x <= 5; x++) net.addPart("shaft", x, y, 0, EAST);
  net.addPart("great_water_wheel", 6, y, 0, EAST);
  ticks(net, SAMPLE * 2);
  assert.equal(speed(net, 3, y, 0), 0);
  assert.equal(net.kinetic.get(net.partAt(3, y, 0).key).jam, true);
});

test("a small water wheel turns in water falling beside it", () => {
  const y = FLOOR + 3, w = {[`0,${y},-1`]: ID.water_7, [`0,${y + 1},-1`]: ID.water_7, [`0,${y - 1},-1`]: ID.water_7};
  const net = new LightNet(makeWorld(w));
  net.addPart("water_wheel", 0, y, 0, EAST);
  ticks(net, SAMPLE * 2);
  assert.notEqual(speed(net, 0, y, 0), 0);
});

test("sails turn with the wind square on, not side on, and not boxed in", () => {
  assert.equal(sailDrive({x: 1, z: 0, strength: 0.5}, 0, 1).omega, 0);
  assert.equal(sailSign(2), -sailSign(6));
  const y = FLOOR + 5, wind = {x: 1, z: 0, strength: 0.6};
  const net = new LightNet(makeWorld());
  net.hooks.wind = () => wind;
  net.addPart("windmill_sails", 0, y, 0, EAST);
  net.addPart("shaft", -1, y, 0, EAST);
  ticks(net, SAMPLE * 2);
  assert.notEqual(speed(net, -1, y, 0), 0, "the wind turns the shaft");
  const boxed = {};
  for (let dz = -3; dz <= 3; dz++) for (let dy = -3; dy <= 3; dy++) if (dz || dy) boxed[`0,${y + dy},${dz}`] = ID.stone;
  const net2 = new LightNet(makeWorld(boxed));
  net2.hooks.wind = () => wind;
  net2.addPart("windmill_sails", 0, y, 0, EAST);
  ticks(net2, SAMPLE * 2);
  assert.equal(speed(net2, 0, y, 0), 0, "sails in a wall do not turn");
});

test("a beam rotor still drives at SOURCE_SPEED", () => {
  const net = new LightNet(makeWorld());
  net.addPart("lantern", -5, FLOOR + 1, 0, EAST);
  net.addPart("rotor", 0, FLOOR + 1, 0, 0);
  net.addPart("shaft", 1, FLOOR + 1, 0, EAST);
  ticks(net, 3);
  assert.equal(speed(net, 1, FLOOR + 1, 0), SOURCE_SPEED);
});

test("adopt: a generated part takes its facing and contents once, folded onto its axle facings", () => {
  const net = new LightNet(makeWorld());
  const p = net.addPart("shaft", 0, FLOOR, 0); p.fresh = true;
  net.adopt("shaft", 0, FLOOR, 0, 6);
  assert.equal(p.facing, 2);
  net.adopt("shaft", 0, FLOOR, 0, 0);
  assert.equal(p.facing, 2, "only once");
  const h = net.addPart("hopper", 1, FLOOR, 0); h.fresh = true;
  const extra = {inv: {in: [{key: "grain", n: 3}], out: []}};
  net.adopt("hopper", 1, FLOOR, 0, 0, extra);
  assert.equal(h.inv.in[0].n, 3);
  assert.notEqual(h.inv, extra.inv, "a copy, not the record's object");
});

test("every power part has a model within the per-part piece budget", () => {
  for (const kind of ["water_wheel", "great_water_wheel", "windmill_sails"]) {
    assert.ok(PARTS.has(kind), kind);
    assert.ok(powerPieces({kind, facing: PARTS.get(kind).faces[0]}, {angle: 0.3}).length <= 32, kind);
  }
});

console.log(`${passed} power tests passed`);
