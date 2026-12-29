// Hosted worlds, the parts that need no browser (game/net/invite.js, sky.js, joiner.js, and the host side of online.js): the link and the world id,
// the room name, the version check, the welcome message, how a guest's clock follows the host's, the env message, the joiner, and the host answering a guest.
// Run: node tests/net_invite.mjs
import assert from "node:assert/strict";
import {
  INVITE_BASE, toBase64Url, newWorldId, isWorldId, inviteLink, parseInvite, hostRoomName, versionParts, isOlderVersion, buildWelcome, checkWelcome,
  dayDifference, followDay, dayJumped, buildEnv, checkEnv,
} from "../src/game/net/invite.js";
import {Joiner} from "../src/game/net/joiner.js";
import {SharedSky} from "../src/game/net/sky.js";
import {Online} from "../src/game/net/online.js";
import {PROTOCOL} from "../src/game/net/codec.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok ${name}`); };
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not near ${b}`);
const ID = "AAAAAAAAAAAAAAAAAAAAAA";
const WELCOME = {name: "Home", seed: "s", era: 8, extras: [], mode: "survival", host: "Ada", version: "2.3.27", tod: 0.5, days: 3};

test("base64url: no padding, url-safe characters", () => {
  assert.equal(toBase64Url(Uint8Array.of(251, 255, 190)), "-_--");
  assert.equal(toBase64Url(Uint8Array.of(0, 0, 0, 0)), "AAAAAA");
});
test("a world id is 22 url-safe characters and 128 random bits", () => {
  assert.equal(newWorldId(b => b.fill(0)), ID);
  const a = newWorldId(), b = newWorldId();
  assert.ok(isWorldId(a) && isWorldId(b)); assert.notEqual(a, b);
  assert.equal(isWorldId("short"), false); assert.equal(isWorldId(ID + "A"), false); assert.equal(isWorldId(ID.replace("A", "+")), false); assert.equal(isWorldId(undefined), false);
});
test("the link opens the public page with the id in the hash; parsing gives the id back", () => {
  assert.equal(inviteLink(ID), `${INVITE_BASE}#join=${ID}`);
  assert.equal(INVITE_BASE, "https://ryanndagreat.github.io/AviaryUI/voxel/");
  assert.equal(parseInvite(inviteLink(ID)), ID);
  assert.equal(parseInvite(`#join=${ID}`), ID);
  assert.equal(parseInvite(`?demo=x&join=${ID}`), ID);
  assert.equal(parseInvite("https://example.com/voxel/"), null);
  assert.equal(parseInvite(""), null);
  assert.equal(parseInvite("#other=1"), null);
});
test("a damaged link and a bad id fail loudly", () => {
  assert.throws(() => parseInvite("#join=tooshort"), /damaged/);
  assert.throws(() => parseInvite(`#join=${ID}A`), /damaged/);
  assert.throws(() => inviteLink("nope"), /not a world id/);
});
test("the room of a hosted world is its own name, never a region room", () => {
  assert.equal(hostRoomName(ID), `host-v${PROTOCOL}-${ID}`);
  assert.equal(hostRoomName(ID, "t1"), `host-v${PROTOCOL}-t1-${ID}`);
  assert.ok(!hostRoomName(ID).startsWith("online-"));
});
test("versions compare by number, not by text", () => {
  assert.deepEqual(versionParts("2.3.27"), [2, 3, 27]);
  assert.equal(isOlderVersion("2.3.26", "2.3.27"), true);
  assert.equal(isOlderVersion("2.3.27", "2.3.27"), false);
  assert.equal(isOlderVersion("2.10.0", "2.9.9"), false);
  assert.equal(isOlderVersion("2.3", "2.3.1"), true);
  assert.throws(() => versionParts("dev"), /not a version/);
});
test("welcome: built from the world, checked on arrival", () => {
  const w = buildWelcome(WELCOME);
  assert.equal(w.v, PROTOCOL);
  assert.equal(checkWelcome(w, "2.3.27"), w);
  assert.equal(checkWelcome(w, "2.4.0"), w, "a newer guest can join an older host");
});
test("welcome: a newer host, another protocol and damaged worlds are refused with a plain sentence", () => {
  assert.match((() => { try { checkWelcome(buildWelcome({...WELCOME, version: "2.4.0"}), "2.3.27"); } catch (e) { return e.message; } })(), /newer version \(2\.4\.0, you have 2\.3\.27\)\. Reload this page/);
  assert.throws(() => checkWelcome({...buildWelcome(WELCOME), v: PROTOCOL + 1}, "2.3.27"), /another version of the online protocol/);
  assert.throws(() => checkWelcome(null, "2.3.27"), /cannot be read/);
  assert.throws(() => checkWelcome({...buildWelcome(WELCOME), seed: ""}, "2.3.27"), /without a seed/);
  assert.throws(() => checkWelcome({...buildWelcome(WELCOME), extras: null}, "2.3.27"), /list of places/);
  assert.throws(() => checkWelcome({...buildWelcome(WELCOME), tod: NaN}, "2.3.27"), /damaged clock/);
});
test("the shortest way round the day", () => {
  near(dayDifference(0.9, 0.1), 0.2); near(dayDifference(0.1, 0.9), -0.2); near(dayDifference(0.3, 0.3), 0);
});
test("a guest's clock: small differences ease, large ones jump, midnight is crossed the short way", () => {
  near(followDay(0.5, 0.5001, 720, 1, 0.5), 0.50005);
  near(followDay(0.5, 0.9, 720, 1, 0.5), 0.9);
  near(followDay(0.99, 0.01, 720, 1, 1), 0.01);
  near(followDay(0.001, 0.999, 720, 1, 1), 0.999);
  for (const [m, t] of [[0.2, 0.7], [0.99, 0.0], [0.0, 0.99]]) { const r = followDay(m, t, 720, 1, 0.3); assert.ok(r >= 0 && r < 1); }
});
test("a jump of the host's clock (sleep, /time) is told from the clock running on", () => {
  assert.equal(dayJumped(0.5, 0.5 + 1 / 720, 1, 720, 2), false);
  assert.equal(dayJumped(0.6, 0.02, 0.016, 720, 2), true);
  assert.equal(dayJumped(0.999, 0.0005, 0.5, 720, 2), false, "running across midnight is not a jump");
});
test("env: built and checked", () => {
  const e = buildEnv({tod: 0.25, days: 2, weather: {t: 10, forced: null, fronts: [], calm: 0, run: true}, at: 1000});
  assert.equal(checkEnv(e), e);
  assert.equal(checkEnv(buildEnv({tod: 0.25, days: 2, weather: null, at: 1})).w, null);
  assert.throws(() => checkEnv({tod: "x", days: 0, w: null, at: 0}), /bad env/);
  assert.throws(() => checkEnv(null), /bad env/);
  assert.throws(() => checkEnv({tod: 0, days: 0, at: 0, w: {t: "x"}}), /bad weather/);
});

/* ---------- the joiner ---------- */

function joiner(version = "2.3.27") {
  const sent = [], net = {appVersion: version, send: (type, payload, to) => sent.push([type, payload, to]), set: patch => sent.push(["set", patch])};
  return {j: new Joiner(net), sent};
}
test("the joiner asks the host that says hi as host, and ignores a guest's hi (but keeps it)", async () => {
  const {j, sent} = joiner();
  j.message("g1", "hi", {v: PROTOCOL, name: "Bo"});
  assert.deepEqual(sent, []);
  j.message("h", "hi", {v: PROTOCOL, name: "Ada", host: 1});
  assert.deepEqual(sent, [["want", {v: PROTOCOL, version: "2.3.27"}, "h"]]);
  assert.equal(j.hostId, "h");
  assert.equal(j.hellos.size, 2);
});
test("the joiner takes a welcome from the host only", async () => {
  const {j} = joiner();
  j.message("h", "hi", {host: 1});
  j.message("x", "welcome", buildWelcome(WELCOME)); // not the host: ignored (reported as a warning)
  assert.equal(j.finished, false);
  j.message("h", "welcome", buildWelcome(WELCOME));
  const {welcome, hostId} = await j.done;
  assert.equal(welcome.seed, "s"); assert.equal(hostId, "h");
});
test("the joiner refuses a world from a newer host with the plain reason", async () => {
  const {j} = joiner("2.3.27");
  j.message("h", "hi", {host: 1});
  j.message("h", "welcome", buildWelcome({...WELCOME, version: "2.9.0"}));
  await assert.rejects(j.done, /newer version/);
});
test("when the host goes the joiner waits again; the heard hi messages are replayed to the real handler", () => {
  const {j, sent} = joiner();
  j.message("h", "hi", {host: 1}); j.message("g1", "hi", {name: "Bo"});
  j.peerLeave("h");
  assert.equal(j.hostId, null); assert.deepEqual(sent.at(-1), ["set", {phase: "joining"}]);
  const got = []; j.replay({message: (id, type, payload) => got.push([id, type, payload.name ?? null])});
  assert.deepEqual(got, [["g1", "hi", "Bo"]]);
});

/* ---------- the host answers a guest ---------- */

/** An Online with just what the host side of hello touches. */
function hostOnline() {
  const sent = [], g = {name: "Home", seed: "s", world: {era: 8}, spec: {extras: [{kind: "ruin", x: 1, z: 1}]}, player: {mode: "survival"}, timeOfDay: 0.4, sundries: {days: 5}};
  const o = Object.create(Online.prototype);
  Object.assign(o, {peers: new Map(), g, synced: new Set(), net: {hosting: true, guest: false, appVersion: "2.3.27", me: {name: "Ada", display: "Ada", color: "#e8504a"}, send: (type, payload, to) => sent.push([type, payload, to]), say() {}, refresh() {}, report: e => { throw e; }}, log: {author: "A"}});
  return Object.assign(o, {sent});
}
test("the host answers want with the welcome of its own world, before the guest has said hi", async () => {
  const o = hostOnline();
  await o.handle(o.peer("g"), "want", {v: PROTOCOL, version: "2.3.27"});
  assert.equal(o.sent.length, 1);
  const [type, w, to] = o.sent[0];
  assert.equal(type, "welcome"); assert.equal(to, "g");
  assert.deepEqual([w.name, w.seed, w.era, w.mode, w.host, w.version, w.tod, w.days, w.v], ["Home", "s", 8, "survival", "Ada", "2.3.27", 0.4, 5, PROTOCOL]);
  assert.deepEqual(w.extras, [{kind: "ruin", x: 1, z: 1}]);
});
test("a guest or a Commons player that is asked want throws: only a host answers it", async () => {
  const o = hostOnline(); o.net.hosting = false;
  await assert.rejects(o.handle(o.peer("g"), "want", {}), /not hosting/);
});
test("the host's hi says it is the host", () => {
  const o = hostOnline(); o.sendHi(o.peer("g"));
  assert.equal(o.sent[0][1].host, 1);
  const g = hostOnline(); g.net.hosting = false; g.sendHi(g.peer("h"));
  assert.equal(g.sent[0][1].host, undefined);
});

/* ---------- the shared sky ---------- */

function skyOf({hosting, tod = 0.5, weather = null}) {
  const sent = [], applied = [];
  const g = {timeOfDay: tod, sundries: {days: 0, lastTod: tod}, weather: {netState: () => weather, applyNet: w => applied.push(w)}};
  const net = {hosting, guest: !hosting, dayLength: 720, send: (type, payload, to) => sent.push([type, payload, to])};
  const online = {g, net, broadcast: (type, payload) => sent.push([type, payload, "all"])};
  return {sky: new SharedSky(online), g, sent, applied};
}
const W = {t: 100, forced: null, fronts: [], calm: 0, run: true};
test("host: a guest that said hi gets the sky at once; then it is sent every few seconds, and at once when time jumps or weather is forced", () => {
  const {sky, g, sent} = skyOf({hosting: true, weather: {...W}});
  sky.peerReady({id: "g"});
  assert.equal(sent.length, 1); assert.deepEqual([sent[0][0], sent[0][2]], ["env", "g"]); assert.equal(sent[0][1].tod, 0.5); assert.deepEqual(sent[0][1].w, W);
  sent.length = 0;
  for (let i = 0; i < 30; i++) { g.timeOfDay += 0.1 / 720; sky.update(0.1); } // 3 seconds of ordinary play
  assert.equal(sent.length, 1, "one periodic env in 3 s");
  sent.length = 0;
  g.timeOfDay = 0.02; sky.update(0.016); // slept
  assert.equal(sent.length, 1); assert.equal(sent[0][1].tod, 0.02);
  sent.length = 0;
  sky.update(0.016); assert.equal(sent.length, 0);
  sky.online.g.weather.netState = () => ({...W, forced: "storm"}); // /weather storm
  sky.update(0.016);
  assert.equal(sent.length, 1); assert.equal(sent[0][1].w.forced, "storm");
});
test("host: the weather clock running on is not a change (it would flood the guests)", () => {
  let t = 100;
  const {sky, sent, g} = skyOf({hosting: true, weather: {...W}});
  sky.online.g.weather.netState = () => ({...W, t});
  for (let i = 0; i < 10; i++) { t += 0.1; g.timeOfDay += 0.1 / 720; sky.update(0.1); }
  assert.equal(sent.length, 0);
});
test("guest: the host's time and day count are taken, and the weather is handed to the weather module", () => {
  const {sky, g, applied} = skyOf({hosting: false, tod: 0.1});
  sky.receive({host: true, display: "Ada"}, buildEnv({tod: 0.8, days: 7, weather: W, at: 1}));
  near(g.timeOfDay, 0.8); assert.equal(g.sundries.days, 7); near(g.sundries.lastTod, 0.8);
  assert.deepEqual(applied, [W]);
});
test("guest: a message from someone who is not the host throws; a damaged one throws", () => {
  const {sky} = skyOf({hosting: false});
  assert.throws(() => sky.receive({host: false, display: "Bo"}, buildEnv({tod: 0.8, days: 7, weather: null, at: 1})), /not the host/);
  assert.throws(() => sky.receive({host: true}, {tod: "x"}), /bad env/);
});
test("host: its own sky is never changed by an env message", () => {
  const {sky, g} = skyOf({hosting: true, tod: 0.3});
  sky.receive({host: false}, buildEnv({tod: 0.8, days: 7, weather: null, at: 1}));
  near(g.timeOfDay, 0.3);
});
console.log(`${passed} net invite tests passed`);

/* ---------- the roles of Net, and the log a host starts with ---------- */

import {Net, seedLog, guestDatabase} from "../src/game/net/net.js";

/** A Net with just the role and the peers the role getters read. */
const netWith = (role, peers = 0) => Object.assign(Object.create(Net.prototype), {role, worldId: ID, online: {hiPeers: () => new Array(peers)}});
test("roles: the time belongs to the wall clock in Commons, to the host for a guest, and to the host's own game when hosting", () => {
  assert.deepEqual(["solo", "online", "host", "guest"].map(r => netWith(r).timeLocked), [false, true, false, true]);
  assert.deepEqual(["solo", "online", "host", "guest"].map(r => netWith(r).active), [false, true, true, true]);
  assert.deepEqual(["solo", "online", "host", "guest"].map(r => netWith(r).commons), [false, true, false, false]);
});
test("roles: sleeping skips the night alone and for a host without guests; with guests, as a guest and in Commons it does not", () => {
  assert.equal(netWith("solo").sleepSkips, true);
  assert.equal(netWith("host", 0).sleepSkips, true);
  assert.equal(netWith("host", 2).sleepSkips, false);
  assert.equal(netWith("guest", 1).sleepSkips, false);
  assert.equal(netWith("online", 0).sleepSkips, false);
});
test("the link exists only while hosting", () => {
  assert.equal(netWith("host").link, inviteLink(ID));
  assert.equal(netWith("guest").link, ""); assert.equal(netWith("solo").link, "");
});
test("the log of a world opened to friends holds its edits and chests at clock 0, and nothing is marked for saving", () => {
  const log = seedLog(new Map([[5, new Map([[10, 3], [11, 4]])], [6, new Map([[1, 9]])]]), new Map([["1,2,3", [{id: 1, n: 2}]]]));
  assert.equal(log.cellCount, 3); assert.equal(log.clock, 0); assert.equal(log.crates.size, 1);
  assert.equal(log.dirty.size, 0); assert.equal(log.dirtyCrates.size, 0);
  assert.deepEqual([...log.toEdits().get(5)], [[10, 3], [11, 4]]);
  assert.deepEqual(log.toContainers(), [["1,2,3", [{id: 1, n: 2}]]]);
  const mine = log.local(5, 10, 7); // a guest's later edit beats the seed
  assert.ok(mine.clock > 0); assert.equal(log.toEdits().get(5).get(10), 7);
});
test("a guest keeps one database per hosted world", () => {
  assert.equal(guestDatabase(ID), `penguin-voxel-guest-${ID}`);
  assert.notEqual(guestDatabase(ID), guestDatabase(ID.replace("A", "B")));
});
test("hosting takes the link id the world kept (so the same link opens it again), tells the store about it, refuses a damaged id, and New link tells the store the new one", () => {
  const seen = [], host = id => {
    const net = Object.assign(Object.create(Net.prototype), {role: "solo", pending: false, g: {world: {edits: new Map(), terrain: {}}, containers: new Map(), backdrop: false}, me: {}, onInvite: x => seen.push(x), say() {}, beginSession() {}, connectRoom() {}, rejoin() {}});
    net.startHosting({name: "Ada", color: "#fff", inviteId: id});
    return net;
  };
  const kept = host(ID);
  assert.equal(kept.worldId, ID); assert.equal(kept.link, inviteLink(ID)); assert.deepEqual(seen, [ID]);
  const fresh = host(undefined);
  assert.ok(isWorldId(fresh.worldId)); assert.equal(seen.at(-1), fresh.worldId);
  assert.throws(() => host("short"), /link id is damaged/);
  fresh.newLink();
  assert.ok(isWorldId(fresh.worldId)); assert.equal(seen.at(-1), fresh.worldId); assert.equal(seen.length, 3);
});
test("welcome without an era is refused", () => {
  assert.throws(() => checkWelcome({...buildWelcome(WELCOME), era: undefined}, "2.3.27"), /era/);
});
console.log(`${passed} net invite tests passed (with roles)`);
