// Unit checks for the online helpers that need no browser: the change log (last-writer-wins, convergence, sync by hashes), regions, poses,
// batches, tracks, packing, status text, command text.
// Usage (from apps/voxel):  node tests/net_unit.mjs
import assert from "node:assert/strict";
import {
  cleanName, uniqueName, encodePose, decodePose, hasFlag, FLAG, batchEdits, cellOf, positionOf, lerpAngle, Track, connectionText, syncText, agoText,
  regionOf, nextRegion, columnInRegion, roomName, clockTimeOfDay, REGION_BLOCKS,
} from "../src/game/net/codec.js";
import {ChangeLog, isNewer, textHash, cellHash} from "../src/game/net/log.js";
import {newAuthor} from "../src/game/net/store.js";
import {packJson, unpackJson} from "../src/game/net/pack.js";
import {playerList, splitMessage} from "../src/game/net/commands.js";

let count = 0;
/** Command. Runs one named assertion block and prints it. */
const test = (name, fn) => { fn(); count++; console.log("ok  ", name); };
const testAsync = async (name, fn) => { await fn(); count++; console.log("ok  ", name); };

/** Query. A small deterministic random generator (mulberry32), so a failing run can be repeated. */
const seeded = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Query. The whole content of a log as one comparable string. */
const dump = log => JSON.stringify([...log.columns].sort(([a], [b]) => a - b).map(([key, column]) => [key, [...column].sort(([a], [b]) => a - b)]));

test("records: newer wins, ties go to the author", () => {
  assert.ok(isNewer({clock: 5, author: "a"}, {clock: 4, author: "z"}));
  assert.ok(!isNewer({clock: 5, author: "a"}, {clock: 5, author: "b"}));
  assert.ok(isNewer({clock: 5, author: "b"}, {clock: 5, author: "a"}));
  assert.ok(!isNewer({clock: 5, author: "a"}, {clock: 5, author: "a"}));
  assert.notEqual(textHash("a"), textHash("b"));
  assert.equal(cellHash(5, {id: 3, clock: 7, author: "a"}), cellHash(5, {id: 3, clock: 7, author: "a"}));
  assert.notEqual(cellHash(5, {id: 3, clock: 7, author: "a"}), cellHash(5, {id: 4, clock: 7, author: "a"}));
});

test("log: a local change beats an older one, loses to a newer one", () => {
  const log = new ChangeLog({author: "me"});
  assert.equal(log.merge(1, 10, 5, 3, "you"), true);
  assert.equal(log.merge(1, 10, 6, 2, "you"), false, "older record");
  assert.equal(log.columns.get(1).get(10).id, 5);
  const rec = log.local(1, 10, 9);
  assert.ok(rec.clock > 3, "the clock moved past every record seen");
  assert.equal(log.columns.get(1).get(10).id, 9);
  assert.equal(log.merge(1, 10, 7, rec.clock, "zzz"), true, "same clock, larger author wins");
  assert.equal(log.columns.get(1).get(10).id, 7);
});

test("log: concurrent edits of one block converge whatever the delivery order", () => {
  const random = seeded(1);
  const authors = ["alpha", "bravo", "charlie"], logs = authors.map(author => new ChangeLog({author}));
  const records = [];
  for (let i = 0; i < 300; i++) {
    const who = Math.floor(random() * logs.length), key = Math.floor(random() * 3), index = Math.floor(random() * 6), id = 1 + Math.floor(random() * 9);
    records.push({...logs[who].local(key, index, id), from: who}); // each author edits its own copy; clocks collide on purpose (few cells, no delivery in between)
  }
  const deliver = order => {
    const target = new ChangeLog({author: "reader"});
    for (const i of order) { const r = records[i]; target.merge(r.key, r.index, r.id, r.clock, r.author); }
    return target;
  };
  const forward = records.map((_, i) => i), shuffled = [...forward].sort(() => random() - 0.5), backward = [...forward].reverse();
  assert.equal(dump(deliver(forward)), dump(deliver(shuffled)));
  assert.equal(dump(deliver(forward)), dump(deliver(backward)));
  const a = deliver(forward), b = deliver(shuffled);
  assert.deepEqual(a.summary().sort(([x], [y]) => x - y), b.summary().sort(([x], [y]) => x - y), "the column hashes agree too");
});

test("log: two copies that met different players sync by hashes and end up equal", () => {
  const a = new ChangeLog({author: "aaa"}), b = new ChangeLog({author: "bbb"}), c = new ChangeLog({author: "ccc"});
  for (let i = 0; i < 50; i++) a.local(i % 4, i, 1 + (i % 7));
  for (let i = 0; i < 50; i++) c.local(2 + (i % 4), i + 25, 2 + (i % 5)); // overlaps a on columns 2 and 3
  const swap = (x, y) => {
    const forX = y.differing(x.summary()), forY = x.differing(y.summary());
    for (const key of forX) x.mergeFlat(key, y.flat(key));
    for (const key of forY) y.mergeFlat(key, x.flat(key));
    return forX.length + forY.length;
  };
  assert.ok(swap(a, b) > 0, "b lacked a's columns");
  assert.equal(dump(a), dump(b));
  assert.ok(swap(b, c) > 0);
  assert.equal(dump(b), dump(c), "b and c are equal after they met");
  assert.ok(swap(a, c) > 0, "a never met c");
  assert.equal(dump(a), dump(c), "a got c's changes, and c got a's");
  assert.equal(dump(a), dump(b), "b had both a's and c's already: three copies, one world");
  assert.equal(swap(a, b), 0, "nothing left to send once equal");
});

test("log: crates keep the newest contents", () => {
  const a = new ChangeLog({author: "a"}), b = new ChangeLog({author: "b"});
  const first = a.localCrate("1,2,3", ["x"]);
  assert.ok(b.mergeCrate(first.name, first.slots, first.clock, first.author));
  const second = b.localCrate("1,2,3", ["y"]);
  assert.ok(!a.mergeCrate("1,2,3", ["old"], first.clock, first.author), "the same record is not taken twice");
  assert.ok(a.mergeCrate(second.name, second.slots, second.clock, second.author));
  assert.deepEqual(a.crates.get("1,2,3").slots, ["y"]);
  assert.deepEqual(a.crateDiffering(b.crateSummary()), []);
  assert.deepEqual(b.crateDiffering([]), ["1,2,3"]);
});

test("log: toEdits gives the game's edit maps", () => {
  const log = new ChangeLog({author: "a"});
  log.local(7, 100, 5); log.local(7, 101, 6); log.local(8, 1, 9);
  const edits = log.toEdits();
  assert.equal(edits.get(7).get(101), 6);
  assert.equal(log.cellCount, 3);
  assert.deepEqual(log.differing([]).sort(), [7, 8]);
});

test("regions and rooms", () => {
  assert.equal(regionOf(10, -5), "0_0", "the origin is the middle of 0_0");
  assert.equal(regionOf(REGION_BLOCKS / 2, 3 * REGION_BLOCKS / 2 - 1), "1_1");
  assert.equal(regionOf(-REGION_BLOCKS / 2 - 1, 0), "-1_0");
  assert.equal(nextRegion(null, 10, 10), "0_0");
  assert.equal(nextRegion("0_0", REGION_BLOCKS / 2 + 5, 10), "0_0", "just over the edge: stay");
  assert.equal(nextRegion("0_0", REGION_BLOCKS / 2 + 100, 10), "1_0");
  assert.ok(columnInRegion(0, "0_0"));
  assert.ok(columnInRegion(-65536, "0_0"), "just past the edge: still exchanged");
  assert.ok(!columnInRegion(200 * 65536, "0_0"));
  assert.equal(roomName("0_0"), "online-v1-0_0");
  assert.equal(roomName("0_0", "t7"), "online-v1-t7-0_0");
});

test("clock time of day", () => {
  assert.equal(clockTimeOfDay(0, 720), 0);
  assert.equal(clockTimeOfDay(180000, 720), 0.25);
  assert.equal(clockTimeOfDay(720000 * 3 + 360000, 720), 0.5);
});

test("names", () => {
  assert.equal(cleanName("  Pip\n  the  Penguin "), "Pip the Penguin");
  assert.equal(cleanName("x".repeat(100)).length, 100);  // no length limit
  assert.equal(uniqueName("Pip", ["Moss"]), "Pip");
  assert.equal(uniqueName("Pip", ["pip", "Pip 2"]), "Pip 3");
  assert.equal(uniqueName("x".repeat(40), ["x".repeat(40)]), `${"x".repeat(40)} 2`);
  assert.match(newAuthor(), /^[0-9a-z]{10}$/);
  assert.equal(newAuthor(() => 0), "0000000000");
});

test("poses", () => {
  const pose = {x: 1.234, y: 70, z: -3.5, yaw: 1.5708, pitch: 0, flags: FLAG.ground, item: 12};
  const back = decodePose(JSON.parse(JSON.stringify(encodePose(pose))));
  assert.equal(back.item, 12);
  assert.ok(Math.abs(back.x - 1.234) < 0.01 && Math.abs(back.yaw - 1.5708) < 0.001);
  assert.equal(back.boatYaw, 0);
  const rower = decodePose(JSON.parse(JSON.stringify(encodePose({...pose, flags: FLAG.boat, boatYaw: 1.5}))));
  assert.ok(hasFlag(rower.flags, FLAG.boat) && rower.boatYaw === 1.5);
  const cart = [0, 0.6, -0.8, 0, 0.8, 0.6], rider = decodePose(JSON.parse(JSON.stringify(encodePose({...pose, flags: FLAG.cart, cart}))));
  assert.ok(hasFlag(rider.flags, FLAG.cart) && rider.cart.every((v, i) => Math.abs(v - cart[i]) < 0.001) && rider.boatYaw === 0, "a cart rider's pose carries the cart frame");
  assert.deepEqual(back.cart, [0, 0, -1, 0, 1, 0], "a pose without a cart decodes to the default frame");
  assert.throws(() => decodePose([1, 2, 3]), /bad pose/);
  assert.throws(() => decodePose([1, 2, 3, 4, 5, 6, NaN]), /bad pose/);
  assert.ok(hasFlag(FLAG.ground | FLAG.sneak, FLAG.sneak));
  assert.ok(!hasFlag(FLAG.ground, FLAG.swim));
});

test("column batches", () => {
  assert.deepEqual(batchEdits([[1, [0, 5, 1, 5]], [2, [0, 6]], [3, [0, 7]]], 3), [[[1, [0, 5, 1, 5]], [2, [0, 6]]], [[3, [0, 7]]]]);
  assert.deepEqual(batchEdits([[1, [0, 5, 1, 5, 2, 5]]], 2), [[[1, [0, 5, 1, 5]]], [[1, [2, 5]]]]);
  assert.deepEqual(batchEdits([], 3), []);
  assert.deepEqual(batchEdits([[1, [0, 5, 1, "a", 2, 6, 3, "b"]]], 1, 4), [[[1, [0, 5, 1, "a"]]], [[1, [2, 6, 3, "b"]]]], "four numbers per cell");
  const total = flat => flat.reduce((n, [, cells]) => n + cells.length / 2, 0);
  const parts = batchEdits([[7, Array.from({length: 2 * 1000}, (_, i) => i)]], 64);
  assert.ok(parts.every(b => total(b) <= 64));
  assert.equal(parts.reduce((n, b) => n + total(b), 0), 1000);
});

test("cell addressing", () => {
  assert.deepEqual(cellOf(17, 3, -1), {key: 65535, index: 1009});
  assert.deepEqual(positionOf(65535, 1009), {x: 17, y: 3, z: -1});
  for (const [x, y, z] of [[0, 0, 0], [-1, 5, -1], [-17, 63, 100], [1000, 100, -1000]]) {
    const {key, index} = cellOf(x, y, z);
    assert.deepEqual(positionOf(key, index), {x, y, z});
  }
});

test("angles and tracks", () => {
  assert.ok(Math.abs(lerpAngle(3.1, -3.1, 0.5)) > 3, "the short way round the circle");
  const t = new Track();
  t.push(0, [0]); t.push(1, [10]);
  assert.deepEqual(t.at(0.5), [5]);
  assert.deepEqual(t.at(5), [10]);
  assert.deepEqual(t.at(-1), [0]);
  t.push(0.5, [99]);
  assert.deepEqual(t.at(0.5), [5], "an out-of-order snapshot is dropped");
  assert.equal(new Track().at(0), null);
});

test("status text", () => {
  assert.equal(connectionText({phase: "connecting"}), "Connecting to the public relays");
  assert.equal(connectionText({phase: "live", relays: 4, peers: 0}), "Online. Nobody else is here yet (looking through 4 relays)");
  assert.equal(connectionText({phase: "live", relays: 4, peers: 2}), "Online with 2 other players");
  assert.throws(() => connectionText({phase: "nonsense"}), /unknown connection phase/);
  assert.equal(agoText(4), "just now");
  assert.equal(agoText(95), "1 min ago");
  assert.equal(agoText(7300), "2 h ago");
  assert.match(syncText({peers: 0, synced: 0, lastSync: null, now: 0}), /Nobody else is online/);
  assert.equal(syncText({peers: 2, synced: 0, lastSync: null, now: 0}), "Syncing with 2 players ...");
  assert.equal(syncText({peers: 2, synced: 2, lastSync: 0, now: 95000}), "Synced with 2 players, last sync 1 min ago");
});

test("command text", () => {
  assert.equal(playerList([{name: "Pip", self: true, x: 10, y: 60, z: 5, distance: 0}, {name: "Moss", self: false, x: 130.4, y: 61, z: -40, distance: 120.2}]), "Online (2): Pip (you), Moss 120 blocks away at 130 61 -40");
  assert.equal(playerList([{name: "Pip", self: true, distance: 0}, {name: "Moss", self: false, distance: null}]), "Online (2): Pip (you), Moss (position not known yet)");
  assert.deepEqual(splitMessage(["Moss", "hello", "there"]), {name: "Moss", text: "hello there"});
  assert.deepEqual(splitMessage(["Moss"]), {name: "Moss", text: ""});
});

test("tall world: cells under y = 0 and far above the old top keep one index, one position and one column hash", () => {
  for (const [x, y, z] of [[17, -1, -1], [-33, -1024, 70], [5, -500, 6], [0, 900, 0], [-1, 4000, -17]]) {
    const {key, index} = cellOf(x, y, z);
    assert.deepEqual(positionOf(key, index), {x, y, z}, `round trip at ${x},${y},${z}`);
    assert.equal(index, (y * 16 + (z & 15)) * 16 + (x & 15), "the same index as World.setBlock records (colIndex)");
  }
  // two peers that get the same deep and high edits in different orders agree on every column hash
  const cells = [[5, -500, 6, 4], [5, -500, 6, 9], [3, 900, 2, 1], [-20, -1023, 40, 7], [33, -64, -3, 2]];
  const records = cells.map(([x, y, z, id], i) => ({...cellOf(x, y, z), id, clock: i + 1, author: "pip"}));
  const a = new ChangeLog({author: "a"}), b = new ChangeLog({author: "b"});
  for (const r of records) a.merge(r.key, r.index, r.id, r.clock, r.author);
  for (const r of [...records].reverse()) b.merge(r.key, r.index, r.id, r.clock, r.author);
  assert.deepEqual(a.summary().sort(([x], [y]) => x - y), b.summary().sort(([x], [y]) => x - y));
  assert.deepEqual(a.differing(b.summary()), []);
  assert.notEqual(cellHash(cellOf(5, -500, 6).index, {id: 4, clock: 1, author: "pip"}), cellHash(cellOf(5, 500, 6).index, {id: 4, clock: 1, author: "pip"}), "a deep cell and its mirror above hash apart");
});

await testAsync("pack round trip", async () => {
  const value = {edits: Array.from({length: 5000}, (_, i) => [i, i * 3 % 251]), text: "penguin ".repeat(100)};
  const packed = await packJson(value);
  assert.equal(typeof packed, "string");
  assert.deepEqual(await unpackJson(packed), value);
  assert.ok(packed.length < JSON.stringify(value).length, "packing shrinks repetitive data");
  await assert.rejects(() => unpackJson("not base64 gzip!"));
});

console.log(`${count} groups passed`);
