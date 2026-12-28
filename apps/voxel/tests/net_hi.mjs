// Meeting a player again (game/net/online.js): when one side drops the other (the local transport does after a few silent seconds) and finds it again, it starts from nothing
// and ignores every message until it hears hi; the side that still held the record must say hi again (once: an answer is never answered) and send what a new player gets.
// Found by the two-window boat check (coaster291): one window saw the other, the other never did. Run: node tests/net_hi.mjs
import assert from "node:assert/strict";
import {Online} from "../src/game/net/online.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok ${name}`); };

/** An Online with just what hi handling touches: the messages it sends and the calls it makes. */
function online(name) {
  const o = Object.create(Online.prototype), sent = [], calls = [];
  Object.assign(o, {peers: new Map(), net: {me: {name, color: "blue", display: name}, send: (type, payload, to) => sent.push([type, payload, to]), say() {}, refresh() {}, report: e => { throw e; }, ensureAvatars: () => ({add() {}})}, log: {author: name}, g: {}, synced: new Set(),
    shared: {peerReady: p => calls.push(["ready", p.id])}});
  o.sendSummary = async p => { calls.push(["summary", p.id]); };
  return Object.assign(o, {sent, calls});
}
const hi = (from, again = false) => ({v: 1, name: from, color: "blue", author: from, ext: 1, ...(again ? {re: 1} : {})});
const PROTOCOL = (() => { const o = online("x"); o.sendHi(o.peer("y")); return o.sent[0][1].v; })();
const say = (to, from, extra = {}) => to.onHi(to.peer(from), {...hi(from), v: PROTOCOL, ...extra});

test("a first hi is answered once and the player is set up", () => {
  const A = online("A"); say(A, "B");
  assert.equal(A.peers.get("B").hi, true);
  assert.deepEqual(A.sent.map(m => m[0]), ["hi"]);
  assert.deepEqual(A.calls, [["summary", "B"], ["ready", "B"]]);
});
test("a hi from a player we already know (they lost us) is answered with a hi marked as an answer, and they get the summary and the things again", () => {
  const A = online("A"); say(A, "B"); A.sent.length = 0; A.calls.length = 0;
  say(A, "B");
  assert.equal(A.sent.length, 1); assert.equal(A.sent[0][1].re, 1);
  assert.deepEqual(A.calls, [["summary", "B"], ["ready", "B"]]);
});
test("an answer is never answered (no ping-pong)", () => {
  const A = online("A"); say(A, "B"); A.sent.length = 0; A.calls.length = 0;
  say(A, "B", {re: 1});
  assert.equal(A.sent.length, 0); assert.equal(A.calls.length, 0);
});
test("the player who lost us takes the answer as a first hi and does not answer again", () => {
  const B = online("B"); B.sendHi(B.peer("A")); B.sent.length = 0; // B said hi when it found A again; A is a stranger to it
  say(B, "A", {re: 1});
  assert.equal(B.peers.get("A").hi, true);
  assert.equal(B.sent.length, 0, "it had already said hi");
  assert.deepEqual(B.calls, [["summary", "A"], ["ready", "A"]]);
});
console.log(`${passed} net hi tests passed`);
