// Online sharing of dropped items, boats, sleds and assemblies (game/net/sync.js, things.js, vehicles.js) between two fake players wired in memory.
// The real Drops, Assembly, record parsing and puppet playback run; the world, the transport and the boat and sled managers are small stand-ins.
// Run: node tests/net_things.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import {Shared} from "../src/game/net/sync.js";
import {makeRecord, parseRecord, THING} from "../src/game/net/things.js";
import {dropRecord, parseDrop} from "../src/game/net/sync.js";
import {Drops} from "../src/game/effects.js";
import {Assembly} from "../src/game/assembly/assembly.js";
import {VoxelGrid} from "../src/game/assembly/grid.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {poseFlags} from "../src/game/net/net.js";
import {FLAG} from "../src/game/net/codec.js";
import {Online} from "../src/game/net/online.js";
import {NET_OWNER, keyOfNetId} from "../src/game/net/vehicles.js";
import {WheelController, CarouselController, wheelAngle} from "../src/game/themepark/rides.js";
import {quatYaw} from "../src/game/assembly/math.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok ${name}`); };

/** A boat or sled stand-in with the fields the adapters read. */
const thing = spec => ({state: {x: spec.x, z: spec.z, yaw: spec.yaw ?? 0, vx: 0, vz: 0}, y: spec.y ?? 0, pitch: 0, roll: 0, rider: false, speed: 0, airborne: false, key: spec.key ?? null, kind: spec.kind,
  part: {group: {visible: true}}, placeModel() {}});
const manager = () => ({list: [], keys: new Set(), riding: null, light: {sky: 1, block: 0},
  spawn(spec) { const t = thing(spec); this.list.push(t); return t; }, remove(t) { this.list.splice(this.list.indexOf(t), 1); }});

/** One player's game: real drops and assemblies, fake boats and sleds. */
function player(name) {
  const g = {drops: new Drops(new THREE.Scene(), {terrain: {}, getBlock: () => 0}, new Uint8Array(4), {origin: [0, 0, 0], originListeners: []}), boats: manager(), sleds: manager(), player: {body: {}}, settings: {friendlyFire: false}, hurt: [], hurtPlayer(...a) { this.hurt.push(a); }};
  g.mobs = {list: [], rayHit: () => null, near: () => [], hurt: () => false}; g.tankArena = {};
  g.fired = []; g.tracers = []; g.bursts = 0; g.shake = null;
  Object.assign(g, {vast: {front: {announce() {}, onRemote() {}}}, projectiles: {fire: s => g.fired.push(s)}, military: {fx: {tracer: (a, b, c) => g.tracers.push([a, b, c])}, arena: {peerReady() {}, peerLeft() {}, onMessage() {}, vetoes: () => false, noteHit() {}}}, particles: {burst: () => g.bursts++}, shakeView: v => { g.shake = v; }});
  g.assemblies = {list: [], kinds: new Map(), helm: null, add(asm) { this.list.push(asm); asm.manager = this; return asm; }, remove(asm) { this.list.splice(this.list.indexOf(asm), 1); asm.dead = true; }};
  return {name, g, clock: 0};
}

/** Two players, each with a Shared, messages delivered at once. `extB` is what B said in its hi. */
function pair(extB = 1) {
  const A = player("A"), B = player("B"), sent = [];
  const make = (me, other, id, ext, author) => {
    const rec = {id, ext, hi: true, pose: null}, online = {g: me.g, me: {display: me.name}, log: {author}, hiPeers: () => [rec], net: {me: {display: me.name}, send: (type, payload, to) => { sent.push([me.name, type]); if (!to || to === id) deliver(other, me.name, type, payload); }}};
    me.peerRec = rec; me.shared = new Shared(online);
    me.shared.host.now = () => me.clock;
    return me;
  };
  const deliver = (to, from, type, payload) => { if (!to.shared.handle(to.peerRec, type, structuredClone(payload))) throw new Error(`unhandled ${type}`); };
  make(A, B, "B", extB, "A"); make(B, A, "A", 1, "B");
  return {A, B, sent};
}
const tick = (p, seconds, step = 0.05) => { for (let t = 0; t < seconds; t += step) for (const who of [p.A, p.B]) { who.clock += step; who.shared.update(step); } };

test("records and drop records round-trip, and bad ones throw", () => {
  assert.deepEqual(parseRecord(makeRecord("a:1", THING.rest, [1, 2, 3]), 3), {id: "a:1", flags: 1, pose: [1, 2, 3], info: undefined});
  assert.throws(() => parseRecord(["a:1", 0, 1, 2], 3), /bad thing record/);
  assert.throws(() => parseRecord(["a:1", 0, 1, 2, "x"], 3), /bad thing pose/);
  const stack = {id: ITEM.stone ?? 1, n: 3};
  assert.deepEqual(parseDrop(dropRecord("a:d1", stack, [1, 2, 3], [0, 1, 0])).stack, stack);
  assert.throws(() => parseDrop(["a:d1", 99999, 1, -1, 0, 0, 0, 0, 0, 0]), /bad drop item/);
});

test("a dropped item appears for the other player, a pickup removes it for both, and nothing echoes back", () => {
  const p = pair();
  p.A.g.drops.spawn({id: ITEM.stone, n: 3}, [10, 5, 10], [0, 1, 0]);
  assert.equal(p.B.g.drops.list.length, 1);
  assert.equal(p.B.g.drops.list[0].stack.n, 3);
  p.A.g.drops.spawn({id: ITEM.stone, n: 2}, [10.2, 5, 10], [0, 0, 0]); // merges on A: B hears the new count
  assert.equal(p.A.g.drops.list.length, 1); assert.equal(p.B.g.drops.list[0].stack.n, 5);
  const before = p.sent.length;
  p.B.g.drops.remove(p.B.g.drops.list[0]); // B picks it up
  assert.equal(p.A.g.drops.list.length, 0);
  assert.equal(p.sent.length - before, 1, "one dropx, no echo");
});

test("a player who joins late is told every drop and every thing that stands still", () => {
  const p = pair();
  p.A.g.drops.spawn({id: ITEM.stone, n: 1}, [0, 5, 0]);
  p.A.g.boats.spawn({x: 5, z: 5, y: 62, yaw: 1});
  const net = p.B.g.drops.net; p.B.g.drops.net = null; p.B.g.drops.clear(); p.B.g.drops.net = net; p.B.g.boats.list.length = 0; // B starts empty (nothing is announced)
  p.A.shared.peerReady({id: "B", ext: 1});
  assert.equal(p.B.g.drops.list.length, 1);
  assert.equal(p.B.g.boats.list.length, 1);
  assert.deepEqual([p.B.g.boats.list[0].state.x, p.B.g.boats.list[0].y], [5, 62]);
});

test("a player without the extras is sent none", () => {
  const p = pair(0);
  p.A.g.drops.spawn({id: ITEM.stone, n: 3}, [10, 5, 10]);
  p.A.g.boats.spawn({x: 1, z: 1}).speed = 3;
  tick(p, 1);
  assert.equal(p.sent.filter(([from]) => from === "A").length, 0);
});

test("a boat rowed by A is made on B, follows A, and rests where A stopped", () => {
  const p = pair(), boat = p.A.g.boats.spawn({x: 0, z: 0, y: 62});
  tick(p, 0.2);
  assert.equal(p.B.g.boats.list.length, 1, "the new boat is told once at rest");
  boat.rider = true; boat.speed = 3;
  for (let i = 0; i < 20; i++) { boat.state.x += 0.5; boat.state.yaw += 0.05; tick(p, 0.1); }
  const copy = p.B.g.boats.list[0];
  assert.equal(p.B.g.boats.list.length, 1);
  assert.ok(copy.puppet, "B draws it as a puppet while records arrive");
  assert.ok(copy.netHide, "a ridden boat is drawn by the rider's avatar, not as a second boat");
  assert.ok(Math.abs(copy.state.x - boat.state.x) < 1.5, `follows (a ${copy.state.x} vs ${boat.state.x})`);
  boat.rider = false; boat.speed = 0;
  tick(p, 0.4);
  assert.ok(!copy.puppet && !copy.netHide);
  assert.equal(copy.state.x, boat.state.x);
  assert.ok(Math.abs(copy.state.yaw - boat.state.yaw) < 1e-3);
  boat.speed = 0; const sent = p.sent.length; tick(p, 2);
  assert.equal(p.sent.length, sent, "a boat that stands still costs nothing");
});

test("a rowboat that exists on both machines (a found one with a key) is moved, not copied", () => {
  const p = pair();
  const a = p.A.g.boats.spawn({x: 3, z: 3, key: "reed"}), b = p.B.g.boats.spawn({x: 3, z: 3, key: "reed"});
  tick(p, 0.2);
  a.speed = 2; a.state.x = 9; tick(p, 1);
  assert.equal(p.B.g.boats.list.length, 1);
  assert.ok(Math.abs(b.state.x - 9) < 0.5);
});

test("a found rowboat told to a machine that has not scanned its shore yet keeps its key, so that machine does not put a second one there", () => {
  const p = pair();
  p.A.g.boats.spawn({x: 3, z: 3, key: "reed"});
  tick(p, 0.2);
  const copy = p.B.g.boats.list[0];
  assert.equal(copy.key, "reed");
  assert.ok(p.B.g.boats.keys.has("reed"), "B's shore scan skips a key that is already on the water");
  assert.equal(keyOfNetId("boat", "j9cm14peyq:boat1"), undefined);
  assert.equal(keyOfNetId("boat", "boat/-232,-115#0"), "-232,-115#0");
  p.A.g.boats.list[0].speed = 2; p.A.g.boats.list[0].state.x = 9; tick(p, 1); // later records move that one boat
  assert.equal(p.B.g.boats.list.length, 1);
  assert.ok(Math.abs(copy.state.x - 9) < 0.5);
});

test("a player who drives the boat ignores records for it", () => {
  const p = pair();
  const a = p.A.g.boats.spawn({x: 3, z: 3, key: "reed"}), b = p.B.g.boats.spawn({x: 3, z: 3, key: "reed"});
  tick(p, 0.2);
  p.B.g.boats.riding = b; b.rider = true;
  a.speed = 2; a.state.x = 20; tick(p, 1);
  assert.equal(b.state.x, 3);
});

test("sleds keep their kind, and a removed thing goes from the other screen", () => {
  const p = pair();
  const s = p.A.g.sleds.spawn({x: 1, z: 1, kind: "toboggan"}); s.kind = "toboggan";
  tick(p, 0.2);
  assert.equal(p.B.g.sleds.list.length, 1);
  assert.equal(p.B.g.sleds.list[0].kind, "toboggan");
  p.A.g.sleds.remove(s);
  assert.equal(p.B.g.sleds.list.length, 0);
});

test("a contraption made on A is built from its blocks on B, follows A's moves and rests where A left it", () => {
  const p = pair();
  const grid = new VoxelGrid(); grid.set(0, 0, 0, ID.stone); grid.set(1, 0, 0, ID.stone);
  const asm = p.A.g.assemblies.add(new Assembly({grid, pos: [10, 60, 10], kind: "contraption", name: "Cart"}));
  tick(p, 0.2);
  assert.equal(p.B.g.assemblies.list.length, 1);
  const copy = p.B.g.assemblies.list[0];
  assert.equal(copy.owner, NET_OWNER);
  assert.equal(copy.blockAt(1, 0, 0), ID.stone);
  for (let i = 0; i < 20; i++) { asm.pos[0] += 0.4; asm.updateTransform(); asm.speed = [4, 0, 0]; tick(p, 0.1); copy.step(0.1); }
  assert.ok(copy.puppet);
  assert.ok(Math.abs(copy.pos[0] - asm.pos[0]) < 1.5, `follows (${copy.pos[0]} vs ${asm.pos[0]})`);
  asm.speed = [0, 0, 0]; tick(p, 0.5);
  assert.ok(!copy.puppet);
  assert.ok(Math.abs(copy.pos[0] - asm.pos[0]) < 1e-3);
});

test("a thing that is not here and has no description is asked for", () => {
  const p = pair();
  p.A.g.boats.spawn({x: 1, z: 1}).speed = 1;
  const id = p.A.shared.things.idOf(p.A.shared.things.adapters.get("boat"), p.A.g.boats.list[0]);
  p.B.shared.things.onThings("A", {k: "boat", m: [makeRecord(id, 0, [1, 62, 1, 0, 0, 0])]});
  assert.equal(p.B.g.boats.list.length, 1, "B asked, A answered with the full record");
});

test("explosions, shots and bullet streaks of A are drawn on B as pictures, in one message per frame", () => {
  const p = pair(), fx = p.A.shared.fx;
  fx.blast(10, 5, 10, 3); fx.shot({look: "shell", pos: [1, 2, 3], vel: [0, 0, -20], gravity: 9}); fx.tracer([0, 1, 0], [0, 1, -30], [1, 0.9, 0.5]);
  const before = p.sent.length;
  tick(p, 0.1);
  assert.equal(p.sent.filter(([from, type]) => from === "A" && type === "fxb").length, 1);
  assert.ok(p.sent.length - before >= 1);
  assert.equal(p.B.g.bursts, 2, "fire and smoke");
  assert.ok(p.B.g.flash === 0.35 && p.B.g.shake !== null);
  assert.deepEqual(p.B.g.fired.map(s => [s.owner, s.damage, s.look]), [["ghost", 0, "shell"]], "a ghost shot: it hurts nothing");
  assert.deepEqual(p.B.g.tracers[0].slice(0, 2), [[0, 1, 0], [0, 1, -30]]);
  assert.throws(() => p.B.shared.fx.onBatch({s: [["no_such_look", 1, 2, 3, 0, 0, 0, 0]]}), /bad shot/);
  const quiet = p.sent.length; tick(p, 1);
  assert.equal(p.sent.length, quiet, "nothing seen, nothing sent");
});

test("a creature of a place that both machines made is run by the nearer player and shown once", () => {
  const fake = peerAt => {
    const list = [], g = {mobs: {list, spawn: (kind, x, y, z, extra) => { const m = {kind, body: {x, y, z}, spawnKey: extra.spawnKey}; list.push(m); return m; }, remove() {}}, player: {body: {x: 0, z: 0}}, world: {viewDistance: 8}};
    const online = new Online({g, selfId: "me"}, {author: "me"});
    online.peers.set("p1", {id: "p1", hi: true, pose: {x: peerAt, z: 10}});
    list.push({kind: "gnome", body: {x: 10, y: 5, z: 10}, spawnKey: "village:1"});
    return {online, list};
  };
  const record = ["p1:9", "gnome", 10, 5, 10, 0, "idle", 0, 6, 0, 0, {v: {}, s: null, n: null, k: "village:1"}];
  const near = fake(12); // the other player stands next to it: they run it, this machine shows theirs
  near.online.onSim({id: "p1"}, [record]);
  assert.equal(near.list.length, 1); assert.equal(near.list[0].puppet, true); assert.equal(near.list[0].nid, "p1:9");
  const far = fake(300); // this player is nearer: theirs is not drawn
  far.online.onSim({id: "p1"}, [record]);
  assert.equal(far.list.length, 1); assert.ok(!far.list[0].puppet);
});

test("players hurt players only when the one hit allows it, once, by ray and by blast", () => {
  const p = pair();
  p.A.peerRec.pose = {x: 0, y: 0, z: -5, flags: 0}; // where A sees B standing
  const shoot = () => p.A.g.mobs.rayHit([0, 1, 0], [0, 0, -1], 20);
  tick(p, 0.1);
  assert.equal(shoot(), null, "B has not allowed it: the shot flies through");
  assert.deepEqual(p.A.g.mobs.near([0, 1, -5], 3), []);
  p.B.g.settings.friendlyFire = true; tick(p, 0.1); // B turns it on: A is told
  const hit = shoot();
  assert.ok(hit && hit.mob.player && Math.abs(hit.t - 4.7) < 1e-6, `a target at ${hit?.t}`);
  assert.equal(p.A.g.mobs.near([0, 1, -5], 3).length, 1, "a blast finds B");
  assert.equal(p.A.g.mobs.hurt(hit.mob, 6, 0, 0, 3), false);
  assert.deepEqual(p.B.g.hurt, [[6, 0, 0, 3, "A"]], "B is hurt once, on their own screen, naming A");
  p.B.g.settings.friendlyFire = false; // B switches it off; a hit already on its way is dropped
  p.B.shared.handle(p.B.peerRec, "pvp", {dmg: 6, fx: 0, fz: 0, knock: 3, by: "A"});
  assert.equal(p.B.g.hurt.length, 1);
  tick(p, 0.1);
  assert.equal(shoot(), null, "and A's shots go through B again");
  assert.throws(() => p.B.shared.handle(p.B.peerRec, "pvp", {dmg: "x"}), /bad pvp/);
});

test("block edits on an assembly reach everyone who has it, once, and are not sent back", () => {
  const p = pair();
  const grid = new VoxelGrid(); grid.set(0, 0, 0, ID.stone);
  const asm = p.A.g.assemblies.add(new Assembly({grid, pos: [10, 60, 10], kind: "contraption", name: "Raft"}));
  tick(p, 0.2);
  const copy = p.B.g.assemblies.list[0];
  copy.setBlock(1, 0, 0, ID.stone); // B builds on A's contraption
  tick(p, 0.2);
  assert.equal(asm.blockAt(1, 0, 0), ID.stone);
  const before = p.sent.length;
  asm.setBlock(0, 0, 0, 0); // A mines a block
  tick(p, 0.2);
  assert.equal(copy.blockAt(0, 0, 0), 0);
  assert.equal(p.sent.length - before, 1, "one message, no echo");
  tick(p, 1);
  assert.equal(p.sent.length - before, 1);
});

test("a player on a sled or at a helm sends the seated flag", () => {
  const hand = {swing: 0, eat: 0}, player = {body: {onGround: true}};
  assert.equal(poseFlags(player, hand, false, true) & FLAG.seated, FLAG.seated);
  assert.equal(poseFlags(player, hand) & FLAG.seated, 0);
});

test("a traffic car (owned, marked netShared) is shown to the other player; a plain owned ride is not", () => {
  const p = pair();
  const grid = new VoxelGrid(); grid.set(0, 0, 0, ID.stone);
  const car = p.A.g.assemblies.add(new Assembly({grid, pos: [10, 60, 10], kind: "traffic_car", name: "Taxi"}));
  car.owner = {id: "traffic"}; car.netShared = true;
  const wheel = p.A.g.assemblies.add(new Assembly({grid, pos: [30, 60, 10], kind: "themepark_wheel", name: "Ferris wheel"}));
  wheel.owner = {id: "themepark"};
  tick(p, 0.2);
  assert.equal(p.B.g.assemblies.list.length, 1, "only the car");
  const copy = p.B.g.assemblies.list[0];
  assert.equal(copy.kind, "traffic_car");
  assert.equal(copy.owner, NET_OWNER);
  assert.ok(!copy.netShared, "the copy is not shared on");
  assert.equal(p.A.g.assemblies.list.length, 2, "nothing came back to A");
});

test("rides turn from the world clock: two machines with different start times show the same angle", () => {
  const a = new WheelController(0.12, () => 1.7e12), b = new WheelController(0.12, () => 1.7e12 + 1);
  const qa = [0, 0, 0, 1], qb = [0, 0, 0, 1], asmA = {quat: qa}, asmB = {quat: qb};
  a.update(0.016, asmA); b.update(0.016, asmB);
  assert.ok(Math.abs(wheelAngle(asmA.quat) - wheelAngle(asmB.quat)) < 0.12 * 0.002, "one millisecond apart is the same angle");
  const c = new CarouselController(0.55, () => 12345); c.update(0.016, asmA);
  assert.ok(Math.abs(quatYaw(asmA.quat) - ((0.55 * 12.345 + Math.PI) % (2 * Math.PI) - Math.PI)) < 1e-9);
});

test("a bumper car that both machines build is shared only while a player drives it, and not copied", () => {
  const p = pair(), grid = new VoxelGrid(); grid.set(0, 0, 0, ID.stone);
  const handed = {A: 0, B: 0};
  const car = who => { const asm = p[who].g.assemblies.add(new Assembly({grid, pos: [10, 60, 10], kind: "themepark_car", name: "Bumper car"})); asm.owner = {id: "themepark"}; asm.netKey = "park/1,2,3/car0"; asm.netQuiet = true; asm.controller = {netHanded: () => { handed[who]++; }}; return asm; };
  const a = car("A"), b = car("B");
  const things = () => p.sent.filter(m => m[1] === "things").length;
  tick(p, 0.2); const before = things();
  a.speed = [3, 0, 0]; tick(p, 1);
  assert.equal(things(), before, "an undriven car says nothing, even when it moves");
  p.A.g.assemblies.helm = a; // A gets in
  for (let i = 0; i < 12; i++) { a.pos[0] += 0.3; a.updateTransform(); tick(p, 0.1); b.step(0.1); }
  assert.equal(p.B.g.assemblies.list.length, 1, "B's own car is the one that follows, no second car");
  assert.ok(b.puppet && Math.abs(b.pos[0] - a.pos[0]) < 1.5, "B's car follows A's");
  p.A.g.assemblies.helm = null; a.speed = [0, 0, 0]; tick(p, 0.5);
  assert.ok(!b.puppet && handed.B === 1, "B's car is B's again, told to carry on from there");
  const sent = things();
  p.A.g.assemblies.remove(a); tick(p, 0.3);
  assert.equal(things(), sent, "a park unloading does not remove the car for the other player");
  assert.equal(p.B.g.assemblies.list.length, 1);
});

console.log(`${passed} online sharing tests passed`);
