// The network readout (net/stats.js) and pings (online.js ping, pong) without a browser.
// Run: node tests/net_stats.mjs     (exit code 1 on a failure)
import assert from "node:assert/strict";
import {NetStats, summarize, formatRate, messageBytes, WINDOW_S} from "../src/game/net/stats.js";
import {Online} from "../src/game/net/online.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok ${name}`); };

test("rates are per second over the window, by type, the busiest first", () => {
  const s = new NetStats();
  for (let t = 0; t < WINDOW_S; t++) { s.add("up", "sim", 1000, t); s.add("up", "pose", 10, t); s.add("down", "sim", 500, t); }
  const r = s.rates(WINDOW_S - 0.5);
  assert.deepEqual(r.up.byType.map(x => [x.type, x.bytes, x.count]), [["sim", 1000, 1], ["pose", 10, 1]]);
  assert.equal(r.up.bytes, 1010); assert.equal(r.down.bytes, 500);
});

test("old events leave the window; clear forgets all", () => {
  const s = new NetStats(); s.add("up", "sim", 5000, 0); s.add("up", "sim", 100, 10);
  assert.equal(s.events.length, 1); assert.equal(s.rates(10).up.bytes, 20);
  s.clear(); assert.deepEqual(s.rates(10).up, {bytes: 0, byType: []});
});

test("a rate reads as bytes or kilobytes; a message counts its type and its JSON", () => {
  assert.equal(formatRate(850), "850 B/s"); assert.equal(formatRate(12345), "12.3 KB/s");
  assert.equal(messageBytes("pose", {x: 1}), 4 + 7); assert.equal(messageBytes("snd"), 3 + 4);
  assert.equal(summarize([], 0, "up").bytes, 0);
});

/** An Online with just what ping and pong use; time is `clock.t` seconds. */
function pinger(ext) {
  const sent = [], clock = {t: 0}, peers = [{id: "B", ext, hi: true}];
  const self = {pingAcc: 0, poseAcc: -1e9, simAcc: -1e9, handAcc: -1e9, sincePose: 0, outEdits: [], sent, clock,
    hiPeers: () => peers, moveMobs() {}, shared: null, peers: new Map(),
    net: {statsOn: () => self.on, clock: () => clock.t, send: (type, payload, to) => sent.push([type, payload, to]), refresh() {}}};
  self.on = true;
  return self;
}

test("a player is pinged every two seconds while the readout is on, and only if they answer", () => {
  const s = pinger(2); s.clock.t = 5;
  Online.prototype.update.call(s, 0.1); assert.equal(s.sent.length, 0, "too soon");
  Online.prototype.update.call(s, 2); assert.deepEqual(s.sent, [["ping", {t: 5}, "B"]]);
  const old = pinger(1); Online.prototype.update.call(old, 3); assert.equal(old.sent.length, 0, "a level 1 player does not know ping");
  const off = pinger(2); off.on = false; Online.prototype.update.call(off, 3); assert.equal(off.sent.length, 0, "readout off, nothing is sent");
});

test("a pong gives the round trip in ms, smoothed over the next ones", () => {
  const s = pinger(2), p = {id: "B"};
  s.clock.t = 1.05; Online.prototype.onPong.call(s, p, {t: 1}); assert.equal(p.ping, 50);
  s.clock.t = 2.15; Online.prototype.onPong.call(s, p, {t: 2}); assert.equal(p.ping, 80, "50 + 0.3 * (150 - 50)");
  assert.throws(() => Online.prototype.onPong.call(s, p, {}), /bad pong/);
});

console.log(`${passed} network readout tests passed`);
