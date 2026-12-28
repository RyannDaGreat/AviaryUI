// Delta creature snapshots (net/online.js broadcastSim / onSim) without a browser: what is sent, to whom, and what the other side does with it.
// Run: node tests/net_sim.mjs     (exit code 1 on a failure)
import assert from "node:assert/strict";
import {Online} from "../src/game/net/online.js";
import {SIM_RATE} from "../src/game/net/codec.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok ${name}`); };
const mob = (id, x) => ({id, kind: "cat", body: {x, y: 5, z: 0, vy: 0, onGround: true}, yaw: 0, state: "idle", health: 10, puff: 0, def: {}, variant: {c: 1}, shop: null, name: null, spawnKey: null});

/** A sending Online with a list of creatures and peers; `sent` collects [peer, payload]. */
function sender(mobs, peers) {
  const sent = [], self = {g: {mobs: {list: mobs}}, hiPeers: () => peers, net: {send: (type, payload, to) => sent.push([to, payload])}, log: {author: "A"}, nid: Online.prototype.nid, rowsFor: Online.prototype.rowsFor, sent};
  self.nid = function (m) { return m.nid ??= `A:${m.id}`; };
  self.tick = n => { for (let i = 0; i < n; i++) Online.prototype.broadcastSim.call(self); };
  return self;
}

test("a delta player gets everything first, then only what changed, and the whole list once a second", () => {
  const mobs = [mob(1, 0), mob(2, 10), mob(3, 20)], peer = {id: "B", ext: 2}, s = sender(mobs, [peer]);
  s.tick(1);
  assert.equal(s.sent[0][1].m.length, 3); assert.equal(s.sent[0][1].d, undefined, "the first message is a whole list");
  assert.ok(s.sent[0][1].m.every(r => r.length === 12), "with every description");
  s.sent.length = 0; s.tick(3);
  assert.equal(s.sent.length, 0, "nothing changed, nothing sent");
  mobs[1].body.x = 11; s.tick(1);
  assert.equal(s.sent.length, 1);
  assert.deepEqual(s.sent[0][1], {m: [["A:2", "cat", 11, 5, 0, 0, "idle", s.sent[0][1].m[0][7], 10, 0, 0]], d: 1});
  s.sent.length = 0; s.tick(SIM_RATE);
  const whole = s.sent.filter(([, p]) => !p.d);
  assert.equal(whole.length, 1, "one whole list in a second"); assert.equal(whole[0][1].m.length, 3);
});

test("a player without delta snapshots is sent the whole list every time", () => {
  const mobs = [mob(1, 0), mob(2, 10)], s = sender(mobs, [{id: "O", ext: 1}]);
  s.tick(4);
  assert.equal(s.sent.length, 4); assert.ok(s.sent.every(([, p]) => !p.d && p.m.length === 2));
});

test("a creature that is gone is left out of the next whole list, and a new player is sent everything", () => {
  const mobs = [mob(1, 0), mob(2, 10)], peers = [{id: "B", ext: 2}], s = sender(mobs, peers);
  s.tick(SIM_RATE);
  mobs.pop(); s.sent.length = 0; s.tick(SIM_RATE);
  assert.deepEqual(s.sent.filter(([, p]) => !p.d).at(-1)[1].m.map(r => r[0]), ["A:1"]);
  peers.push({id: "C", ext: 2}); s.sent.length = 0; s.tick(1);
  const toC = s.sent.filter(([to]) => to === "C");
  assert.equal(toC.length, 1); assert.equal(toC[0][1].m.length, 1);
});

/** A receiving Online with a puppet table; `spawn` makes a creature record. */
function receiver() {
  const list = [], spawned = [];
  const self = {puppets: new Map(), g: {player: {body: {x: 0, z: 0}}, world: {viewDistance: 8}, mobs: {list, spawn: (kind, x, y, z) => { const m = {kind, body: {x, y, z}, removed: false}; list.push(m); spawned.push(m); return m; }, remove: m => { m.removed = true; list.splice(list.indexOf(m), 1); }}},
    twinOf: () => null, owns: () => false};
  self.dropPuppet = Online.prototype.dropPuppet.bind(self);
  return {self, spawned, list, onSim: (records, delta) => Online.prototype.onSim.call(self, {id: "A"}, records, delta)};
}
const row = (nid, x, info = true) => [nid, "cat", x, 5, 0, 0, "idle", 32, 10, 0, 0, ...(info ? [{v: null, s: null, n: null, k: null}] : [])];

test("a delta snapshot never removes a puppet, a whole one does", () => {
  const r = receiver();
  r.onSim([row("A:1", 0), row("A:2", 5)], false);
  assert.equal(r.self.puppets.size, 2);
  r.onSim([row("A:1", 1, false)], true);
  assert.equal(r.self.puppets.size, 2, "the delta left A:2 alone");
  r.onSim([row("A:1", 2, false)], false);
  assert.equal(r.self.puppets.size, 1, "the whole list did not have A:2");
  assert.equal(r.list.length, 1);
});

test("a creature that stood still does not glide from its old place when it starts again", () => {
  const r = receiver();
  r.onSim([row("A:1", 0)], false);
  const pm = r.self.puppets.get("A:1"), t0 = pm.track.samples[0].time;
  // pretend the next record comes a second later: shift the first sample into the past
  pm.track.samples[0].time = t0 - 1;
  r.onSim([row("A:1", 3, false)], true);
  const [a, b, c] = pm.track.samples;
  assert.ok(c && b.values[0] === 0 && c.values[0] === 3, "a held sample of the old place sits just before the new one");
  assert.ok(c.time - b.time <= 1 / SIM_RATE + 1e-6);
});

console.log(`${passed} creature snapshot tests passed`);

/* ---------- creatures beyond a player's view are not sent to them (net/online.js rowsFor) ---------- */
const RANGE_BLOCKS = (8 + 2) * 16 + 16; // view 8 columns + the puppet margin of 2 columns, in blocks, + the margin of one column

test("a player who has said how far they see is sent only the creatures they would draw", () => {
  const mobs = [mob(1, 10), mob(2, RANGE_BLOCKS - 1), mob(3, RANGE_BLOCKS + 5), mob(4, 500)], peer = {id: "B", ext: 3, view: 8, pose: {x: 0, z: 0}}, s = sender(mobs, [peer]);
  s.tick(1);
  assert.deepEqual(s.sent[0][1].m.map(r => r[0]), ["A:1", "A:2"], "the far ones are not sent");
  assert.ok(s.sent[0][1].m.every(r => r.length === 12), "the near ones come with their description");
});
test("a creature that comes into range is sent as new (with its description), and one that leaves is dropped from the whole list", () => {
  const mobs = [mob(1, 10), mob(2, 500)], peer = {id: "B", ext: 3, view: 8, pose: {x: 0, z: 0}}, s = sender(mobs, [peer]);
  s.tick(1); s.sent.length = 0;
  mobs[1].body.x = 20; s.tick(1); // walked into range
  assert.equal(s.sent.length, 1); assert.deepEqual(s.sent[0][1].m.map(r => [r[0], r.length]), [["A:2", 12]]); assert.equal(s.sent[0][1].d, 1);
  s.sent.length = 0; mobs[0].body.x = 900; s.tick(SIM_RATE); // walked away: the next whole list leaves it out
  assert.deepEqual(s.sent.filter(([, p]) => !p.d).at(-1)[1].m.map(r => r[0]), ["A:2"]);
});
test("a player who has not said how far they see, or whose position is not known, is sent everything (as before)", () => {
  const mobs = [mob(1, 10), mob(2, 5000)], s = sender(mobs, [{id: "B", ext: 3, pose: {x: 0, z: 0}}, {id: "C", ext: 3, view: 8}, {id: "D", ext: 2}]);
  s.tick(1);
  assert.deepEqual(s.sent.map(([to, p]) => [to, p.m.length]), [["B", 2], ["C", 2], ["D", 2]]);
});
test("the view message: stored for a player, refused when damaged, and sent only to players that understand it", () => {
  const sent = [], o = Object.assign(Object.create(Online.prototype), {g: {world: {viewDistance: 12}}, net: {send: (...a) => sent.push(a)}});
  const p = {id: "B", ext: 3}, old = {id: "O", ext: 2};
  o.sendView(p); o.sendView(old);
  assert.deepEqual(sent, [["view", {c: 12}, "B"]]);
  o.onView(p, {c: 6}); assert.equal(p.view, 6);
  assert.throws(() => o.onView(p, {c: -1}), /bad view/); assert.throws(() => o.onView(p, {}), /bad view/);
});
console.log(`${passed} creature snapshot and view tests passed`);
