// Tank Arena matches shared online (net/arena.js) without a browser: a host runs a real bot match on a generated world, a guest mirrors it from
// snapshots, takes a bot's seat, drives and fires from its own side, and both see the same match. Messages go through an in-memory wire.
// Run: node tests/net_arena.mjs     (exit code 1 on a failure)
import assert from "node:assert/strict";
import {LiteWorld} from "./lite_world.mjs";
import {ArenaSync, MirrorMatch, encode, decode, tankRow, shotRow, ammoRows, r2} from "../src/game/net/arena.js";
import {ArenaMatch} from "../src/game/tankarena/match.js";
import {ARENA, startSpots} from "../src/game/tankarena/site.js";
import {WEAPONS} from "../src/game/tankarena/weapons.js";
import {surfaceAt} from "../src/game/tankarena/terraform.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok ${name}`); };
const SEED = "penguin", FRAME = 1 / 30, BOUNDS = {x: ARENA.x, z: ARENA.z, r: 260, floorY: ARENA.floor - 60};
const world = new LiteWorld(SEED, [{kind: "tank_arena", x: ARENA.x, z: ARENA.z, reach: ARENA.reach}]);
const rosterOf = (n, hostBot = false) => startSpots(n).map((s, i) => ({id: i, name: i === 0 ? "Host" : `Bot ${i}`, color: i, bot: hostBot || i > 0, skill: "gunner", x: s.x, z: s.z, yaw: s.yaw, y: surfaceAt(world, s.x, s.z, 127, 127)}));
const envOf = (events, edits = new Map()) => ({getBlock: (x, y, z) => edits.get(`${x},${y},${z}`) ?? world.getBlock(x, y, z), setBlock: (x, y, z, id) => edits.set(`${x},${y},${z}`, id), emit: (type, data) => events.push([type, data])});

/** A machine: a fake arena runtime (the parts net/arena.js touches) and an ArenaSync, on a wire to the other. */
function machine(name) {
  const m = {name, events: [], said: [], peers: new Map(), outbox: [], bytes: {}};
  m.arena = {match: null, mirror: false, matchId: 0, me: null, net: null, say: t => m.said.push(t), endMatch(text) { this.match = null; this.me = null; this.mirror = false; this.matchId = 0; if (this.net && this.hostedEnd) this.net.hostEnd(); }};
  m.online = {g: {tankArena: m.arena}, net: {selfId: name, me: {display: name}, send: (type, payload, to) => { const json = JSON.stringify(payload); m.bytes[type] = (m.bytes[type] ?? 0) + json.length; m.outbox.push({type, payload: JSON.parse(json), to}); }}, peers: m.peers, hiPeers: () => [...m.peers.values()]};
  m.shared = {broadcast: (type, payload) => { for (const p of m.peers.values()) m.online.net.send(type, payload, p.id); }};
  m.sync = new ArenaSync(m.online, m.shared);
  return m;
}
function pair() {
  const host = machine("H"), guest = machine("G");
  const near = {x: ARENA.x, z: ARENA.z};
  host.peers.set("G", {id: "G", hi: true, ext: 1, display: "Guest", pose: near}); guest.peers.set("H", {id: "H", hi: true, ext: 1, display: "Host", pose: near});
  const wire = () => { while (host.outbox.length || guest.outbox.length) for (const [from, to] of [[host, guest], [guest, host]]) for (const msg of from.outbox.splice(0)) to.sync.handle(to.peers.get(from.name), msg.type, msg.payload); };
  return {host, guest, wire};
}
/** The host's runtime for a match: tanks with a controller each, hosting. */
function startHost(h, n = 3, seed = 5, hostBot = false) {
  const events = h.events, m = new ArenaMatch({...envOf(events), emit: (t, d) => { events.push([t, d]); h.sync.event(t, d); }}, rosterOf(n, hostBot), {seed, bounds: BOUNDS, fallGap: 5});
  m.tanks.forEach(t => { t.asm = {controller: {centre: [...t.pos], yaw: t.yaw}}; });
  h.arena.match = m; h.arena.me = m.tanks[0]; h.arena.hostedEnd = true;
  h.sync.hostStart(); h.arena.matchId = h.sync.id;
  m.start();
  return m;
}
/** The guest's runtime for a mirrored match (what TankArena.startMirror does). */
function startGuest(g) {
  const msg = g.sync.remote, roster = msg.tanks.map((r, i) => ({id: i, name: r.name, color: r.color, bot: r.bot, skill: r.skill, x: r.x, y: r.y, z: r.z, yaw: r.yaw}));
  const m = new MirrorMatch({...envOf(g.events), emit: (t, d) => g.events.push([t, d])}, roster, {arsenal: msg.arsenal, fallGap: msg.fallGap, bounds: msg.bounds}, {fire: t => g.sync.fire(t)});
  m.tanks.forEach((t, i) => { t.asm = {controller: {centre: [...t.pos], yaw: t.yaw}}; t.remote = msg.tanks[i].human; });
  g.arena.match = m; g.arena.mirror = true; g.arena.matchId = msg.id; g.arena.me = m.tanks.find(t => t.remote === g.sync.self) ?? null; m.mine = g.arena.me;
  return m;
}
/** Frames of both machines with messages passing. */
function run(p, hm, gm, seconds, each = () => {}) {
  for (let t = 0; t < seconds; t += FRAME) {
    p.host.sync.applyReports(); hm.step(FRAME); p.host.sync.update(FRAME); p.wire(); // the runtime applies the reports before the match steps
    gm.step(FRAME); p.guest.sync.update(FRAME); p.wire();
    each();
  }
}

test("rows and events round-trip: tanks, weapons and shots keep their identity", () => {
  const m = new ArenaMatch(envOf([]), rosterOf(2), {seed: 1, bounds: BOUNDS});
  assert.equal(tankRow(m.tanks[0]).length, 14);
  assert.equal(r2(1.23456), 1.23);
  assert.deepEqual(ammoRows([{ammo: [Infinity, 2]}]), [[-1, 2]]);
  const shot = {id: 4, w: WEAPONS[0], pos: [1, 2, 3], vel: [4, 5, 6], alive: true};
  assert.deepEqual(shotRow(shot), [4, 0, 1, 2, 3, 4, 5, 6, "", 1]);
  const wire = JSON.parse(JSON.stringify(encode({tank: m.tanks[1], weapon: WEAPONS[2], shot, pos: [1, 2, 3], hit: null}, m.tanks)));
  assert.deepEqual(wire.tank, {$t: 1}); assert.deepEqual(wire.weapon, {$w: 2});
  const mirror = new MirrorMatch(envOf([]), rosterOf(2), {bounds: BOUNDS}, {fire() {}});
  const back = decode(wire, mirror);
  assert.equal(back.tank, mirror.tanks[1]); assert.equal(back.weapon, WEAPONS[2]);
  assert.equal(back.shot, decode(wire, mirror).shot, "one shot id is one object");
  assert.equal(back.hit, null);
});

test("a guest mirrors a bot match: the same turns, shells, blasts and damage", () => {
  const p = pair(), hm = startHost(p.host, 3, 5, true);
  p.wire();
  assert.ok(p.guest.sync.remote, "the guest was told");
  const gm = startGuest(p.guest);
  run(p, hm, gm, 60);
  const kinds = events => events.map(e => e[0]);
  const count = (events, type) => events.filter(e => e[0] === type).length;
  assert.ok(count(p.host.events, "fire") >= 2, "the match played");
  for (const type of ["turn", "fire", "impact", "blast", "hurt"]) assert.equal(count(p.guest.events, type), count(p.host.events, type), `${type} events match (${count(p.host.events, type)})`);
  assert.deepEqual(gm.tanks.map(t => t.health), hm.tanks.map(t => t.health));
  assert.equal(gm.phase, hm.phase); assert.equal(gm.turn, hm.turn);
  assert.ok(gm.tanks.every((t, i) => Math.hypot(t.pos[0] - hm.tanks[i].pos[0], t.pos[2] - hm.tanks[i].pos[2]) < 0.5));
  assert.ok(!kinds(p.guest.events).includes("plan"), "bot plans stay on the host");
  const snaps = Math.round(p.host.bytes.arenasnap / 60);
  console.log(`   host to one guest over 60 s of a 3 tank bot match: ${snaps} B/s of snapshots (${Object.entries(p.host.bytes).map(([k, v]) => `${k} ${v} B`).join(", ")})`);
});

test("a guest takes a bot's seat, drives, aims and fires; the host plays it as a human", () => {
  const p = pair(), hm = startHost(p.host, 3, 9);
  p.wire();
  const gm = startGuest(p.guest);
  p.guest.sync.join(1); p.wire();
  assert.equal(gm.tanks[1].remote, "G"); assert.equal(gm.mine, gm.tanks[1]); assert.equal(p.guest.arena.me, gm.tanks[1]);
  assert.equal(hm.tanks[1].bot, false); assert.equal(hm.tanks[1].name, "Guest");
  // the host's own tank (0) is human too, so nothing fires until the guest's turn: skip the host's turn, then let the guest act
  run(p, hm, gm, 50, () => { if (hm.current === hm.tanks[0] && hm.phase === "aim") hm.endTurn(); });
  let acted = false;
  for (let i = 0; i < 4000 && !acted; i++) {
    run(p, hm, gm, FRAME * 2, () => { if (hm.current === hm.tanks[0] && hm.phase === "aim") hm.endTurn(); });
    if (gm.current === gm.tanks[1] && gm.phase === "aim") {
      const me = gm.tanks[1], c = me.asm.controller;
      c.centre = [c.centre[0] + 3, c.centre[1], c.centre[2]]; me.pos = [...c.centre]; me.turretYaw = 1.2; me.pitch = 0.9; me.power = 70;
      run(p, hm, gm, 0.5); // the reports reach the host
      assert.ok(Math.abs(hm.tanks[1].turretYaw - 1.2) < 0.02 && Math.abs(hm.tanks[1].asm.controller.centre[0] - c.centre[0]) < 0.02, "the host has the guest's aim and place");
      assert.equal(gm.fire(me), true);
      p.wire();
      assert.equal(hm.phase, "fire", "the host fired the guest's shot");
      acted = true;
    }
  }
  assert.ok(acted, "the guest got a turn");
  run(p, hm, gm, 8);
  const firedBy = (events, m) => events.filter(e => e[0] === "fire" && e[1].tank === m.tanks[1]).length;
  assert.equal(firedBy(p.host.events, hm), 1, "the host fired the guest's tank once");
  assert.equal(firedBy(p.guest.events, gm), 1, "and the guest saw it fired");
  assert.ok(hm.tanks[1].turretYaw === 1.2 || hm.phase !== "aim", "the shot left with the aim the guest set");
});

test("a seat that is taken is refused; getting up gives the seat back to a bot; a rematch keeps the guest seated", () => {
  const p = pair(), hm = startHost(p.host, 3, 2);
  p.wire();
  let gm = startGuest(p.guest);
  p.guest.sync.join(0); p.wire(); // the host's own tank
  assert.equal(p.guest.arena.me, null);
  assert.ok(p.guest.said.includes("That seat is taken"));
  p.guest.sync.joining = null; p.guest.sync.join(2); p.wire();
  assert.equal(hm.tanks[2].bot, false);
  p.guest.sync.leave(); p.wire();
  assert.equal(hm.tanks[2].bot, true); assert.equal(hm.tanks[2].name, "Bot 2");
  p.guest.sync.join(2); p.wire();
  p.host.arena.endMatch(); p.wire();
  assert.equal(p.guest.sync.remote, null, "the end reached the guest");
  startHost(p.host, 3, 3); p.wire(); // a rematch
  gm = startGuest(p.guest);
  assert.equal(gm.mine, gm.tanks[2], "still seated after the rematch");
});

test("a seat of a player who dropped is kept for them: another player is refused, the same player (new connection) gets it back", () => {
  const p = pair(), hm = startHost(p.host, 3, 2);
  p.wire(); startGuest(p.guest);
  p.host.peers.get("G").author = "guest-1";
  p.guest.sync.join(2); p.wire();
  assert.equal(hm.tanks[2].bot, false);
  p.host.sync.peerLeft("G", "guest-1"); // the guest dropped out of the room
  assert.equal(hm.tanks[2].bot, true, "a bot plays meanwhile");
  const other = {id: "X", hi: true, ext: 1, display: "Other", author: "other-9", pose: {x: ARENA.x, z: ARENA.z}};
  p.host.sync.onJoin(other, {id: p.host.sync.id, seat: 2});
  assert.equal(hm.tanks[2].bot, true, "kept for the one who dropped"); assert.equal(p.host.outbox.at(-1).payload.refused, "X");
  const back = {id: "G2", hi: true, ext: 1, display: "Guest", author: "guest-1", pose: {x: ARENA.x, z: ARENA.z}};
  p.host.sync.onJoin(back, {id: p.host.sync.id, seat: 2});
  assert.equal(hm.tanks[2].bot, false); assert.equal(hm.tanks[2].remote, "G2");
  p.host.sync.peerLeft("G2", "guest-1"); p.host.sync.now = () => performance.now() / 1000 + 31; // a minute later nobody keeps it
  p.host.sync.onJoin(other, {id: p.host.sync.id, seat: 2}); assert.equal(hm.tanks[2].remote, "X");
});

test("snapshots go only to players at the arena, and a late joiner is told about the match", () => {
  const p = pair(), hm = startHost(p.host, 3);
  p.host.peers.get("G").pose = {x: 0, z: 0}; // far away
  p.host.outbox.length = 0;
  hm.step(1); p.host.sync.update(1);
  assert.equal(p.host.outbox.filter(m => m.type === "arenasnap").length, 0);
  p.host.peers.get("G").pose = {x: ARENA.x, z: ARENA.z};
  p.host.sync.peerReady({id: "G", ext: 1});
  assert.equal(p.host.outbox.at(-1).type, "arenastart");
});

console.log(`${passed} arena sync tests passed`);
