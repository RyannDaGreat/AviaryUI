// The unfed look round (world/knownplaces.js blockSightingsOf, unfedforage.js look): one lattice pass for all the wild foods must give each kind EXACTLY what a pass of its own gave (same squares, same order, same hits),
// and the cost: the pass reads each column once, not once per kind. Reference = the old blockSightings, copied here.
// Run: node tests/frontier_unfedlook.mjs   (seconds)
import assert from "node:assert/strict";
import {ID} from "../src/game/blocks.js";
import {lattice, blockSightings, blockSightingsOf, cellKey, PlaceBook, RAYS_PER_CELL} from "../src/game/frontier/world/knownplaces.js";
import {SIGHT_RANGE} from "../src/game/frontier/world/sight.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** Reference: blockSightings as it was before the one-pass version (a pass of its own per kind). Query. */
function oldBlockSightings({getBlock, surfaceAt, visible}, feet, ids, kind) {
  const hits = new Map();
  for (const [x, z] of lattice(feet, SIGHT_RANGE)) {
    const h = surfaceAt(x, z);
    for (let y = h - 1; y <= h + 2; y++) if (ids.has(getBlock(x, y, z))) { const k = cellKey(kind, x, z), at = hits.get(k) ?? []; at.push({x, y, z, d: Math.hypot(x - feet.x, z - feet.z)}); hits.set(k, at); break; }
  }
  const seen = new Map();
  for (const [k, at] of hits) {
    const hit = at.sort((p, q) => p.d - q.d).slice(0, RAYS_PER_CELL).find(c => visible(feet, [c.x, c.y, c.z]));
    if (hit) seen.set(k, {x: hit.x, y: hit.y, z: hit.z, n: at.length});
  }
  return seen;
}

/** Pure function. A small deterministic generator (mulberry32). @example rng(1)() // 0.627... (the same every run) */
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Pure function. A world of hash-random blocks: ground height 30..33 a column; each row is one of the wild kinds (ids 1..3, some rows two stacked), or 0. @returns {{getBlock: Function, surfaceAt: Function}} */
const makeWorld = (seed, density) => {
  const at = (x, y, z) => rng(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ seed)();
  return {surfaceAt: (x, z) => 30 + Math.floor(at(x, 0, z) * 4), getBlock: (x, y, z) => { const r = at(x, y, z); return r < density ? 1 + Math.floor(r / density * 3) : 0; }};
};

const sameSightings = (a, b) => assert.equal(JSON.stringify([...a]), JSON.stringify([...b])); // keys, order and values

test("one pass == a pass per kind: same squares, same order, same hits (6 worlds x 12 positions, two kinds share a row now and then)", () => {
  const kinds = [{ids: new Set([1]), kind: "berry"}, {ids: new Set([2]), kind: "blue"}, {ids: new Set([3, 1]), kind: "fruit"}]; // "fruit" overlaps "berry" on purpose
  let seenTotal = 0;
  for (let w = 0; w < 6; w++) for (let p = 0; p < 12; p++) {
    const world = makeWorld(w, [0.002, 0.01, 0.05][w % 3]), r = rng(w * 100 + p), feet = {x: 1000 * r() - 500, y: 40, z: 1000 * r() - 500};
    const env = {...world, visible: (f, c) => (c[0] * 7 + c[2] * 3 + w) % 5 !== 0}; // some cells hidden
    const together = blockSightingsOf(env, feet, kinds);
    kinds.forEach((k, i) => { const alone = oldBlockSightings(env, feet, k.ids, k.kind); sameSightings(together[i], alone); sameSightings(blockSightings(env, feet, k.ids, k.kind), alone); seenTotal += alone.size; });
  }
  assert.ok(seenTotal > 100, `the fixtures see enough (${seenTotal} squares) to mean something`);
});

test("cost: one pass reads each column's height once and its 4 rows once, whatever the number of kinds", () => {
  const world = makeWorld(9, 0.01), calls = {surface: 0, block: 0}, feet = {x: 3, y: 40, z: 5};
  const env = {surfaceAt: (x, z) => { calls.surface++; return world.surfaceAt(x, z); }, getBlock: (x, y, z) => { calls.block++; return world.getBlock(x, y, z); }, visible: () => true};
  const kinds = ["a", "b", "c", "d"].map((kind, i) => ({ids: new Set([i + 1]), kind})), columns = lattice(feet, SIGHT_RANGE).length;
  blockSightingsOf(env, feet, kinds);
  assert.equal(calls.surface, columns); // before: 4 x columns
  assert.equal(calls.block, columns * 4); // before: up to 4 x 4 x columns (a hit stops that kind's column)
});

test("a round of glances sharing columns leaves each person the very memory his glance alone leaves; each column is read once per round, and the table is dropped after (even on a throw)", () => {
  const world = makeWorld(4, 0.01), reads = {n: 0}, kinds = ["berry_bush", "blueberry_bush", "fruit_apple"], toGame = b => (b === 0 ? 0 : ID[kinds[b - 1]]); // the fixture world's random ids 1..3 are the three wild foods
  const book = reads => new PlaceBook({world: {getBlock: (x, y, z) => toGame(world.getBlock(x, y, z))}, surfaceAt: (x, z) => { if (reads) reads.n++; return world.surfaceAt(x, z); }, lightAt: () => 1, now: () => 0.5, say() {}});
  const alone = book(null), shared = book(reads);
  for (const b of [alone, shared]) for (const key of kinds) b.watch({kind: key, what: key, blocks: [key]});
  const people = [[1, {x: 100.5, y: 41, z: 100.5}], [2, {x: 104.5, y: 41, z: 98.5}], [3, {x: 90.5, y: 41, z: 110.5}], [4, {x: 300.5, y: 41, z: 0.5}]]; // three that see each other's columns, one far away
  for (const [id, feet] of people) alone.glance(id, feet);
  shared.sharingColumns(() => { for (const [id, feet] of people) shared.glance(id, feet); });
  for (const [id] of people) assert.equal(JSON.stringify([...shared.of(id).byKey]), JSON.stringify([...alone.of(id).byKey]), `person ${id}`);
  assert.ok([...shared.of(1).byKey].length > 0, "he remembers something, or the check means nothing");
  const columns = new Set(people.flatMap(([, feet]) => lattice(feet, SIGHT_RANGE).map(c => c.join(",")))).size;
  assert.equal(reads.n, columns); // each distinct column once (4 persons x about 1800 columns would be 7200 reads)
  assert.equal(shared.sharedScan, null);
  assert.throws(() => shared.sharingColumns(() => { throw new Error("boom"); }), /boom/);
  assert.equal(shared.sharedScan, null);
});

console.log(`${passed} tests passed`);
process.exit(0);
