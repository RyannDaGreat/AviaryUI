// Ring gates: the pure shape rules (gates/frame.js), the address glyphs (gates/address.js), and the registered blocks and items.
// Run: node tests/gates.mjs
import assert from "node:assert/strict";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {
  RING_CELLS, INSIDE_CELLS, FLOOR_CELLS, cellOf, gateStatus, gateCentre, gateNormal, gateSide, matchGate, findGate, stampCells, dialerCell, arrivalGate,
} from "../src/game/gates/frame.js";
import {destinations} from "../src/game/gates/book.js";
import {BODIES} from "../src/game/space/belt.js";
import {GLYPH_COUNT, ADDRESS_LENGTH, glyphBitmap, addressOf, sameAddress, assignAddresses} from "../src/game/gates/address.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** A fake world: a Map of cells ("ring" | "solid"), "open" everywhere else, with solid ground at y = 64 and below (the floor row of a gate at origin y 64). */
function makeWorld() {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  return {cells, set: (x, y, z, k) => cells.set(key(x, y, z), k), kindAt: (x, y, z) => cells.get(key(x, y, z)) ?? (y <= 64 ? "solid" : "open")};
}
const build = (w, gate, skip = []) => stampCells(gate).forEach(([x, y, z], i) => { if (!skip.includes(i)) w.set(x, y, z, "ring"); });

test("the ring has 13 cells, the inside 15, the floor 3, and they do not overlap", () => {
  assert.equal(RING_CELLS.length, 13); assert.equal(INSIDE_CELLS.length, 15); assert.equal(FLOOR_CELLS.length, 3);
  const all = new Set([...RING_CELLS, ...INSIDE_CELLS, ...FLOOR_CELLS].map(c => c.join(",")));
  assert.equal(all.size, 31);
});

test("a built gate is complete in both orientations and is found from every one of its ring blocks", () => {
  for (const axis of ["x", "z"]) {
    const w = makeWorld(), gate = {axis, origin: [100, 64, -40]};
    build(w, gate);
    for (const [a, row] of RING_CELLS) {
      const m = matchGate(w.kindAt, ...cellOf(gate, a, row));
      assert.ok(m?.status.complete, `${axis} ${a},${row}`);
      assert.deepEqual(m.origin, gate.origin); assert.equal(m.axis, axis);
    }
  }
});

test("a missing ring block is reported, not hidden", () => {
  const w = makeWorld(), gate = {axis: "x", origin: [0, 64, 0]};
  build(w, gate, [3]); // one upright block missing
  const m = findGate(w.kindAt, [3, 63, 0]);
  assert.equal(m.status.complete, false); assert.equal(m.status.ring, 12);
});

test("a solid block inside the ring, or no floor under it, is not a gate", () => {
  const w = makeWorld(), gate = {axis: "x", origin: [0, 64, 0]};
  build(w, gate); w.set(0, 66, 0, "solid");
  const blocked = matchGate(w.kindAt, 2, 65, 0);
  assert.deepEqual([blocked.status.complete, blocked.status.inside], [false, 1]);
  const v = makeWorld(); build(v, gate); v.set(0, 64, 0, "open");
  const floorless = matchGate(v.kindAt, 2, 65, 0);
  assert.deepEqual([floorless.status.complete, floorless.status.floor], [false, 1]);
});

test("a gate built on a raised floor row of ring blocks still counts (floor cells may be ring)", () => {
  const w = makeWorld(), gate = {axis: "z", origin: [5, 64, 5]};
  build(w, gate); for (const [a] of FLOOR_CELLS) w.set(...cellOf(gate, a, 0), "ring");
  assert.ok(matchGate(w.kindAt, ...cellOf(gate, 0, 6)).status.complete);
});

test("the horizon is centred, two-sided, and a point's side follows the normal", () => {
  const gate = {axis: "x", origin: [10, 64, 20]};
  assert.deepEqual(gateCentre(gate), [10.5, 67.5, 20.5]);
  assert.deepEqual(gateNormal("x", 1), [0, 0, 1]); assert.deepEqual(gateNormal("z", -1), [-1, 0, 0]);
  assert.equal(gateSide(gate, [10.5, 65, 24]), 1); assert.equal(gateSide(gate, [10.5, 65, 18]), -1);
});

test("arrivalGate puts the horizon's normal along the heading", () => {
  assert.deepEqual(arrivalGate(10, 20, 65, 0), {axis: "x", origin: [10, 64, 20], side: -1});
  assert.equal(arrivalGate(10, 20, 65, Math.PI).side, 1);
  const east = arrivalGate(10, 20, 65, -Math.PI / 2); // yaw -90 degrees looks toward +x
  assert.deepEqual([east.axis, east.side], ["z", 1]);
});

test("the dialer stands beside the gate on the ground, never inside its ring or inside", () => {
  const gate = {axis: "x", origin: [10, 64, 20]}, d = dialerCell(gate).join(",");
  assert.deepEqual(dialerCell(gate), [13, 63, 20]);
  for (const c of [...stampCells(gate), ...INSIDE_CELLS.map(([a, r]) => cellOf(gate, a, r))]) assert.notEqual(c.join(","), d);
});

test("glyphs are mirrored, balanced and all different", () => {
  const seen = new Set();
  for (let i = 0; i < GLYPH_COUNT; i++) {
    const g = glyphBitmap(i), lit = g.join("").split("#").length - 1;
    assert.ok(g.every(row => row.length === 5 && row === [...row].reverse().join("")));
    assert.ok(lit >= 8 && lit <= 15, `glyph ${i} lights ${lit}`);
    seen.add(g.join("/"));
  }
  assert.equal(seen.size, GLYPH_COUNT);
});

test("addresses are stable, have three different glyphs, and never collide inside one list", () => {
  assert.deepEqual(addressOf("world:moon"), addressOf("world:moon"));
  const names = ["world:moon", "world:garden", "world:tide", "world:ember", "world:frost", ...Array.from({length: 300}, (_, i) => `gate:home:${i * 7},64,${i * 3}`)];
  const book = assignAddresses(names), list = [...book.values()];
  assert.equal(list.length, names.length);
  for (const a of list) { assert.equal(a.length, ADDRESS_LENGTH); assert.equal(new Set(a).size, ADDRESS_LENGTH); assert.ok(a.every(g => g >= 0 && g < GLYPH_COUNT)); }
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) assert.ok(!sameAddress(list[i], list[j]));
});

test("the two blocks and their items are registered last, with recipes and short plain descriptions", () => {
  for (const key of ["gate_ring", "gate_dialer"]) {
    assert.ok(ID[key] > 0 && ITEM[key] > 0, key);
    assert.equal(blocks[ID[key]].gateItem, true);
    const words = items[ITEM[key]].desc.split(/\s+/).length;
    assert.ok(words <= 12, `${key} description has ${words} words`);
  }
  assert.ok(blocks[ID.gate_ring].solid && blocks[ID.gate_ring].opaque);
  assert.equal(blocks[ID.gate_dialer].shape, "box");
  assert.ok(ID.gate_dialer > ID.gate_ring);
});

test("a dialer shows every other belt world, the Dust, Glow and Titan Cubes among them, each with its own address", () => {
  const rows = destinations(BODIES, [], "moon").filter(d => d.kind === "world");
  assert.equal(rows.length, BODIES.length - 2, "every body but the Moon and home");
  for (const id of ["dust", "glow", "titan"]) assert.ok(rows.some(d => d.world === id), `${id} is on the dialer`);
  assert.equal(new Set(rows.map(d => d.address.join())).size, rows.length, "no two worlds share an address");
});

console.log(`${passed} gate tests passed`);
