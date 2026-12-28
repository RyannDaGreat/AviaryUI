// Ring gates at run time on a fake game: the dialer reads its ring, the panel rows and addresses, dialling locks three chevrons then opens the pair (the gate in
// slot 0, a far link in slot 1), refusals say why, a horizon the player left closes, the gate book is kept across a trip, and a horizon is entered from either
// side by the real Portals. No browser.
// Run: node tests/gates_runtime.mjs
import assert from "node:assert/strict";
import {ID} from "../src/game/blocks.js";
import {Portals} from "../src/game/portals.js";
import {Gates, gateProblem} from "../src/game/gates/runtime.js";
import {GateBook, destinations, gateId} from "../src/game/gates/book.js";
import {gatePortal, gateEdits} from "../src/game/gates/portal.js";
import {stampCells, dialerCell, cellOf, arrivalGate} from "../src/game/gates/frame.js";
import {ADDRESS_LENGTH, addressOf} from "../src/game/gates/address.js";
import {BODIES} from "../src/game/space/belt.js";
import {columnKey} from "../src/game/world.js";
import {CS, colIndex} from "../src/game/constants.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

const GROUND = 64, GATE = {axis: "x", origin: [100, GROUND, 100]};
/** A fake game: a block map (ground at y <= GROUND), a gate and its dialer built in it, a player, and recorders for sounds, lines and events. */
function makeGame({id = null, book = null} = {}) {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const g = {
    cells, sounds: [], said: [], events: [], loading: false, ages: {id, switching: false}, gateBook: book,
    world: {getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? (y <= GROUND ? ID.stone : 0)},
    player: {eye: [101.5, 66, 104], body: {x: 101.5, y: 65, z: 104}},
    sound: (name, ...rest) => g.sounds.push(name), say: line => g.said.push(line), emit: (n, d) => g.events.push(n),
    portalGun: {travelling: false}, space: {
      snapToSite: hit => ({...hit, u: 10.5, v: 10.5, site: true}),
      surfaceSpec: hit => ({id: hit.body, x: 500, z: 600, y: 70, edits: new Map(), hit}),
    },
  };
  for (const c of stampCells(GATE)) cells.set(key(...c), ID.gate_ring);
  cells.set(key(...dialerCell(GATE)), ID.gate_dialer);
  g.portals = {list: [null, null], far: [null, null], commit(i, P) { this.list[i] = P; this.far[i] = null; }, setFar(i, l) { this.list[i] = null; this.far[i] = l; }, clear() { this.list = [null, null]; this.far = [null, null]; }};
  return g;
}
const dialerHit = () => { const [x, y, z] = dialerCell(GATE); return {id: ID.gate_dialer, x, y, z}; };
const runFor = (gates, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) gates.update(1 / 60); };

test("gateProblem says what is wrong in plain words", () => {
  assert.match(gateProblem(null), /no ring within 6 blocks/);
  assert.match(gateProblem({status: {ring: 12, inside: 0, floor: 0}}), /missing 1 Gate Ring block\./);
  assert.match(gateProblem({status: {ring: 9, inside: 0, floor: 0}}), /missing 4 Gate Ring blocks\./);
  assert.match(gateProblem({status: {ring: 13, inside: 2, floor: 0}}), /Something is inside/);
  assert.match(gateProblem({status: {ring: 13, inside: 0, floor: 1}}), /solid ground/);
  assert.equal(gateProblem({status: {ring: 13, inside: 0, floor: 0}}), null);
});

test("a right click on the dialer reads the ring and opens the panel; a click elsewhere is not a dialer's", () => {
  const g = makeGame(), gates = new Gates(g, {});
  assert.equal(gates.use({id: ID.stone, x: 0, y: 0, z: 0}, null, false), false);
  assert.equal(gates.use(dialerHit(), null, true), true, "sneaking with nothing in hand is a use");
  assert.equal(gates.use(dialerHit(), {key: "stone"}, true), false, "sneaking with a block in hand places it instead");
  assert.equal(gates.use(dialerHit(), null, false), true);
  assert.deepEqual(g.events.filter(e => e === "gatedial").length, 2);
  assert.equal(gates.view().problem, null);
});

test("a broken ring cannot dial and the panel says how many blocks are missing", () => {
  const g = makeGame(); g.cells.delete(`${cellOf(GATE, -2, 3).join(",")}`);
  const gates = new Gates(g, {}); gates.use(dialerHit(), null, false);
  assert.match(gates.view().problem, /missing 1 Gate Ring block/);
  assert.equal(gates.dial(gates.view().rows[0].key), false);
  assert.ok(g.sounds.includes("gate_refuse")); assert.equal(g.portals.list[0], null);
});

test("the rows are every other belt world with three different glyphs each; the current world is left out", () => {
  const rows = new Gates(makeGame({id: "moon"}), {}).destinations();
  assert.ok(!rows.some(r => r.world === "moon") && rows.length === BODIES.length - 2, rows.map(r => r.world).join());
  for (const r of rows) assert.ok(r.kind === "world" && r.address.length === ADDRESS_LENGTH && new Set(r.address).size === ADDRESS_LENGTH);
});

test("dialling locks three chevrons, then opens the gate in slot 0 and a far link in slot 1, facing the walker's way on", () => {
  const g = makeGame(), gates = new Gates(g, {}); gates.use(dialerHit(), null, false);
  const row = gates.view().rows.find(r => r.world === "moon");
  assert.equal(gates.dial(row.key), true);
  runFor(gates, 1.5);
  assert.deepEqual(g.sounds.filter(s => s.startsWith("gate_chevron")), ["gate_chevron_1", "gate_chevron_2"]);
  assert.equal(g.portals.list[0], null, "not open before the third chevron");
  runFor(gates, 2);
  assert.deepEqual(g.sounds.filter(s => s.startsWith("gate_chevron")).length, 3); assert.ok(g.sounds.includes("gate_open"));
  const A = g.portals.list[0], link = g.portals.far[1];
  assert.ok(A.gate && A.w === 3 && A.h === 5 && A.back.n.every((v, i) => v === -A.n[i] || v === 0) && A.n[2] === 1, "the player is on the +z side: the horizon faces them");
  assert.equal(link.world, "moon"); assert.ok(link.P.gate && link.hit.site && link.hit.gate.yaw !== undefined);
  assert.equal(link.P.c[1], 70 - 1 + 1 + 2.5, "centred 2.5 over the pedestal's standing level");
  assert.ok(gates.view().open && gates.view().openTo === "The Moon");
  assert.match(g.said.at(-1), /leads to the Moon/);
});

test("a second dialling, or one with a portal gun portal open, is refused", () => {
  const g = makeGame(), gates = new Gates(g, {}); gates.use(dialerHit(), null, false);
  const key = gates.view().rows[0].key;
  g.portals.commit(0, {c: [0, 0, 0]}); assert.equal(gates.dial(key), false); assert.match(g.said.at(-1), /Close your portals/);
  g.portals.clear(); assert.equal(gates.dial(key), true); assert.equal(gates.dial(key), false); assert.match(g.said.at(-1), /already in use/);
});

test("keying an address dials a known one and refuses an unknown one", () => {
  const g = makeGame(), gates = new Gates(g, {}); gates.use(dialerHit(), null, false);
  assert.equal(gates.dialAddress([0, 1]), false);
  const known = gates.destinations().map(d => d.address.join()), unknown = [[20, 21, 22], [1, 2, 3], [5, 6, 7]].find(a => !known.includes(a.join()));
  assert.equal(gates.dialAddress(unknown), false); assert.match(g.said.at(-1), /No gate answers/);
  assert.equal(gates.dialAddress(gates.destinations()[0].address), true);
});

test("the horizon closes when the player is far from it, or from the panel, and not before", () => {
  const g = makeGame(), gates = new Gates(g, {}); gates.use(dialerHit(), null, false);
  gates.dial(gates.view().rows[0].key); runFor(gates, 4);
  assert.ok(g.portals.list[0]);
  g.player.eye = [101.5, 66, 130]; runFor(gates, 0.1); assert.ok(g.portals.list[0], "30 blocks away: still open");
  g.player.eye = [101.5, 66, 160]; runFor(gates, 0.1); assert.equal(g.portals.list[0], null); assert.ok(g.sounds.includes("gate_close"));
  g.player.eye = [101.5, 66, 104]; gates.dial(gates.view().rows[0].key); runFor(gates, 4); gates.close(); assert.equal(g.portals.list[0], null);
});

test("the gate book keeps gates of the home world only, across a trip between worlds, and saves", () => {
  const g = makeGame(), gates = new Gates(g, {}); gates.use(dialerHit(), null, false);
  gates.dial(gates.view().rows[0].key);
  assert.deepEqual(gates.toJSON().map(e => e.id), [gateId("home", GATE)]);
  const there = makeGame({id: "moon", book: g.gateBook}); there.ages.switching = true;
  const onMoon = new Gates(there, {gates: []});
  assert.equal(onMoon.toJSON().length, 1, "carried to the next world");
  const rows = onMoon.destinations();
  assert.ok(rows.some(r => r.kind === "gate" && r.world === "home") && !rows.some(r => r.world === "moon"));
  const loaded = new Gates(makeGame({book: new GateBook([{id: "home:1,2,3", world: "home", axis: "x", origin: [1, 2, 3], side: 1, name: "old"}])}), {gates: onMoon.toJSON()});
  assert.deepEqual(loaded.toJSON().map(e => e.id), [gateId("home", GATE)], "a loaded world starts from its own save: the game's old book is dropped");
  const fresh = new Gates(makeGame({book: g.gateBook}), {gates: []});
  assert.equal(fresh.toJSON().length, 0, "a new world is not a trip: the old book is dropped");
});

test("a gate of the book dials back to its own horizon on the side it was used from; a world's gate on another world is not kept", () => {
  const book = new GateBook(); book.add("home", GATE, -1); assert.equal(book.add("moon", GATE, 1), false);
  const g = makeGame({id: "moon", book}); g.ages.switching = true; const gates = new Gates(g, {});
  const dest = gates.destinations().find(d => d.kind === "gate"), link = gates.gateLink(dest.gate);
  assert.equal(link.world, "home"); assert.equal(link.hit, null); assert.deepEqual(link.P.n, [0, 0, -1]);
});

test("addresses of worlds do not change when the book grows", () => {
  const worlds = BODIES.map(b => ({id: b.id, name: b.name})), before = destinations(worlds, [], "home"), gate = {id: "home:1,2,3", world: "home", name: "x"};
  const after = destinations(worlds, [gate], "moon");
  for (const d of before.filter(d => d.world !== "moon")) assert.deepEqual(after.find(a => a.key === d.key).address, d.address);
});

test("the arrival gate is stamped into a copy of the edits, with its dialer, and stands on the dais", () => {
  const original = new Map([[columnKey(0, 0), new Map([[7, 3]])]]), gate = arrivalGate(20, 30, 70, 0);
  const ids = {ring: ID.gate_ring, dialer: ID.gate_dialer}, edits = gateEdits(original, gate, ids);
  assert.equal(original.size, 1); assert.equal(original.get(columnKey(0, 0)).size, 1, "the original is untouched");
  const at = ([x, y, z]) => edits.get(columnKey(Math.floor(x / CS), Math.floor(z / CS)))?.get(colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS));
  for (const c of stampCells(gate)) assert.equal(at(c), ID.gate_ring);
  assert.equal(at(dialerCell(gate)), ID.gate_dialer);
  assert.equal(gate.origin[1], 69, "floor row is the dais top, one under the standing level");
});

test("a horizon is entered from behind as well as from the front, by the real Portals", () => {
  const A = gatePortal(GATE, 1), B = gatePortal({axis: "x", origin: [300, GROUND, 100]}, 1);
  const moves = [];
  const player = {body: {x: 100.5, y: 65.4, z: 101, vx: 0, vy: 0, vz: -3}, eye: [100.5, 67, 101.5], dir: [0, 0, -1], yaw: 0, pitch: 0, teleport: (...p) => moves.push(p)};
  const g = {player, world: {getBlock: () => 0}, sound() {}, particles: {add() {}, burst() {}}, kickFov() {}, portalGun: {travelling: false}}; // world: Portals.land looks for room at the exit
  const front = new Portals(g); front.list = [A, B];  // the horizon A is at z 100.5 and faces +z
  front.update(1 / 60);                                // eye 1 block in front
  player.eye = [100.5, 67, 100.8]; front.update(1 / 60);
  assert.equal(moves.length, 0, "in front, not yet through");
  player.eye = [100.5, 67, 100.3]; front.update(1 / 60);
  assert.equal(moves.length, 1, "front to back went through");
  const behind = new Portals(g); behind.list = [A, B]; moves.length = 0;
  player.eye = [100.5, 67, 99.5]; behind.update(1 / 60);
  player.eye = [100.5, 67, 100.7]; behind.update(1 / 60);
  assert.equal(moves.length, 1, "back to front went through");
  const beside = new Portals(g); beside.list = [A, B]; player.eye = [103.5, 67, 99.5]; beside.update(1 / 60); player.eye = [103.5, 67, 100.7]; beside.update(1 / 60);
  assert.equal(moves.length, 1, "beside the opening (outside its 3 blocks) does not");
});

console.log(`${passed} gate runtime tests passed`);
