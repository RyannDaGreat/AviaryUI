// Buddies online (net/buddies.js) without a browser: the collar on the other screen, duel offers, who may hurt a Buddy, and how a duel ends.
// Run: node tests/net_buddies.mjs     (exit code 1 on a failure)
import assert from "node:assert/strict";
import {BuddySync} from "../src/game/net/buddies.js";
import {CommandError} from "../src/game/commands.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok ${name}`); };

/** One player: a Buddy runtime that records what it was asked, a chat, and a net that collects messages. */
function player(name) {
  const chat = [], sent = [], log = [], mob = {buddy: {name: "Rex"}, health: 10, def: {name: "Cat"}, nid: `${name}:1`};
  const rt = {active: {mob}, roster: {records: {3: mob.buddy}}, tend: () => {}, faint: m => log.push(["faint", m]), hurtBuddy: (...a) => log.push(["hurt", ...a]), gainXp: (m, foe) => log.push(["xp", m, foe])};
  const online = {g: {buddies: rt, chat: {post: t => chat.push(t)}}, puppets: new Map(), peers: new Map(), net: {me: {display: name}, send: (type, payload, to) => sent.push({type, payload, to})}};
  const originalHurt = rt.hurtBuddy;
  const sync = new BuddySync(online, {});
  sync.dress = (m, n) => { m.dressed = n; };
  let t = 0; sync.now = () => t; sync.advance = s => { t += s; };
  return {originalHurt, name, chat, sent, log, mob, rt, online, sync};
}
/** `a` sees a stand-in of `b`'s Buddy, owned by peer id "B". */
function standIn(a, owner = "B", nid = "B:1") {
  const mob = {nid, puppet: true, removed: false, def: {name: "Cat"}}; a.online.puppets.set(nid, {mob, owner}); a.online.peers.set(owner, {hi: {}}); return mob;
}
/** `p` has met the player with this id (who plays a version with these extras). */
const meets = (p, id, ext = 2) => p.online.peers.set(id, {hi: {}, ext});
const bob = {id: "B", display: "Bob", name: "Bob"}, ann = {id: "A", display: "Ann", name: "Ann"};

test("a Buddy shows on the other screen with its collar and the Buddy mark", () => {
  const a = player("Ann"), mob = {def: {name: "Cat"}};
  a.sync.showPuppet(mob, 3, "Rex");
  assert.equal(mob.dressed, 3); assert.deepEqual([mob.buddy.puppet, mob.buddy.name], [true, "Rex"]);
  assert.equal(a.sync.numberOf(a.mob), 3, "the owner sends the number of its Buddy");
  assert.equal(a.sync.numberOf({}), undefined, "a wild creature has none");
});

test("an offer and an answer start a duel; the offer shows to the other player", () => {
  const a = player("Ann"), b = player("Bob"); meets(a, "B"); meets(b, "A");
  a.sync.command(bob); assert.deepEqual(a.sent.map(s => [s.type, s.to]), [["duelreq", "B"]]);
  b.sync.onReq(ann); assert.match(b.chat.at(-1), /Ann offers a Buddy duel/);
  const line = b.sync.command(ann); assert.match(line, /begins/); assert.equal(b.sync.duel.peer, "A");
  assert.deepEqual(b.sent.map(s => s.type), ["duelok"]);
  a.sync.onOk(bob); assert.equal(a.sync.duel.peer, "B");
});

test("both offered at once: the second offer starts the duel", () => {
  const a = player("Ann"), b = player("Bob"); meets(a, "B"); meets(b, "A");
  a.sync.command(bob); b.sync.command(ann); // b has no invite yet, so it offers too
  a.sync.onReq(bob); assert.equal(a.sync.duel.peer, "B"); assert.deepEqual(a.sent.map(s => s.type), ["duelreq", "duelok"]);
});

test("a duel needs a Buddy out; an offer runs out", () => {
  const a = player("Ann"); a.rt.active = null;
  assert.throws(() => a.sync.command(bob), CommandError);
  const c = player("Cy"); meets(c, "B"); c.sync.onReq(bob); c.sync.advance(31); c.sync.update(0);
  assert.equal(c.sync.invite, null); assert.equal(c.sync.command(bob).startsWith("Asked"), true, "too late: a new offer, not a start");
  assert.equal(c.sync.duel, null);
});

test("a player on an older version cannot be asked", () => {
  const a = player("Ann"); meets(a, "B", 1);
  assert.throws(() => a.sync.command(bob), /older version/); assert.equal(a.sent.length, 0);
});

test("in a duel the Buddy aims at the other one; out of a duel it does not", () => {
  const a = player("Ann"), foe = standIn(a); foe.buddy = {puppet: true};
  a.rt.tend({mob: a.mob}, 0); assert.equal(a.mob.buddyTarget, undefined);
  a.sync.begin("B", "Bob"); a.rt.tend({mob: a.mob}, 0); assert.equal(a.mob.buddyTarget, foe);
});

test("a blow on the stand-in goes to its owner, only in a duel", () => {
  const a = player("Ann"), foe = standIn(a); foe.buddy = {puppet: true};
  a.rt.hurtBuddy(foe, 3, 0, 1, 2, a.mob); assert.equal(a.sent.length, 0, "no duel: nothing sent");
  a.sync.begin("B", "Bob"); a.rt.hurtBuddy(foe, 3, 0, 1, 2, a.mob);
  assert.deepEqual(a.sent.at(-1), {type: "hit", payload: {nid: "B:1", dmg: 3, fx: 0, fz: 1, knock: 2}, to: "B"});
});

test("another player's blow hurts a Buddy only in a duel with that player", () => {
  const a = player("Ann"), hit = {dmg: 4, fx: 1, fz: 0, knock: 1};
  a.sync.onHit(bob, a.mob, hit); assert.equal(a.log.length, 0, "no duel");
  a.sync.begin("B", "Bob"); a.sync.onHit({id: "C"}, a.mob, hit); assert.equal(a.log.length, 0, "someone else");
  a.sync.onHit(bob, a.mob, hit); assert.deepEqual(a.log, [["hurt", a.mob, 4, 1, 0, 1, null]]);
});

test("a fainted Buddy loses; the other side wins and gets experience", () => {
  const a = player("Ann"), b = player("Bob"), foe = standIn(b, "A", "A:1"); foe.buddy = {puppet: true};
  a.sync.begin("B", "Bob"); b.sync.begin("A", "Ann");
  a.rt.faint(a.mob);
  assert.deepEqual(a.sent.at(-1), {type: "duelend", payload: {why: "fainted"}, to: "B"}); assert.equal(a.sync.duel, null);
  assert.match(a.chat.at(-1), /you lost/); assert.equal(a.log[0][0], "faint", "the Buddy's own faint still runs");
  b.sync.onEnd(ann, {why: "fainted"}); assert.equal(b.sync.duel, null);
  assert.deepEqual(b.log, [["xp", b.mob, foe]]); assert.match(b.chat.at(-1), /won/);
});

test("a duel is called off when the player leaves, the Buddy goes back, or the foe stays missing", () => {
  const a = player("Ann"); a.sync.begin("B", "Bob");
  a.sync.update(0.1); assert.equal(a.sync.duel, null, "Bob is not in the room"); assert.match(a.chat.at(-1), /left/);
  const b = player("Bob"); standIn(b, "A", "A:1").buddy = {puppet: true}; b.sync.begin("A", "Ann");
  b.rt.active = null; b.sync.update(0.1); assert.equal(b.sync.duel, null); assert.equal(b.sent.at(-1).payload.why, "quit");
  const c = player("Cy"); c.online.peers.set("B", {hi: {}}); c.sync.begin("B", "Bob");
  for (let i = 0; i < 70; i++) c.sync.update(0.1);
  assert.equal(c.sync.duel, null); assert.match(c.chat.at(-1), /not here/);
});

test("a duel waits for a player who dropped, and goes on when the same player (by author) is back with a new connection", () => {
  const a = player("Ann"); standIn(a).buddy = {puppet: true}; a.online.peers.set("B", {hi: {}, ext: 2, author: "bob-1"});
  a.sync.begin("B", "Bob"); a.online.peers.delete("B");
  for (let i = 0; i < 100; i++) a.sync.update(0.1); // 10 s apart
  assert.ok(a.sync.duel, "still on");
  a.sync.peerReady({id: "C", author: "someone-else"}); assert.equal(a.sync.duel.peer, "B", "another player does not take it over");
  a.online.peers.set("C", {hi: {}, ext: 2, author: "bob-1"}); a.sync.peerReady({id: "C", author: "bob-1"});
  assert.equal(a.sync.duel.peer, "C"); assert.match(a.chat.at(-1), /is back/);
  a.sync.update(0.1); assert.ok(a.sync.duel, "goes on");
  a.online.peers.delete("C"); for (let i = 0; i < 320; i++) a.sync.update(0.1);
  assert.equal(a.sync.duel, null, "after 30 s apart it is over"); assert.match(a.chat.at(-1), /left/);
});

test("/duel stop ends it for both; detach puts the Buddy runtime back", () => {
  const a = player("Ann"), original = a.originalHurt;
  assert.throws(() => a.sync.stop(), CommandError);
  a.sync.begin("B", "Bob"); a.sync.stop();
  assert.deepEqual(a.sent.at(-1), {type: "duelend", payload: {why: "quit"}, to: "B"}); assert.equal(a.sync.duel, null);
  assert.notEqual(a.rt.hurtBuddy, original); a.sync.detach(); assert.equal(a.rt.hurtBuddy, original);
});

console.log(`${passed} Buddy online tests passed`);
