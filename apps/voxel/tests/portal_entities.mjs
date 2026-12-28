// Portals and everything that is not the player (portals.js), without a browser: shots, creatures and items go through an open pair with their
// velocity turned, a portal closes when its wall block breaks, a bumped exit nudges the player instead of stopping them, and a player sent
// by another player comes out of the chosen portal. Usage: node apps/voxel/tests/portal_entities.mjs
import assert from "node:assert/strict";
import {ID} from "../src/game/blocks.js";
import {moveBody} from "../src/game/physics.js";
import {Portals, makePortal, wallCells, rayCrossing, freeSpot, nudgeOffsets, emergence, toLocal, NEAR_CLEAR} from "../src/game/portals.js";
import {Track} from "../src/game/net/codec.js";

const STEP = 1 / 120, EYE = 1.62, SPEED = 40;

/** Query. A stone floor (top at y 1), a wall at x = 10 (open side -x) and one at z = -10 (open side +z), both 6 high; `extra` cells can be added or removed. */
function world(extra = new Map()) {
  const solid = (x, y, z) => y <= 0 || (x === 10 && y < 6) || (z === -10 && y < 6);
  return {extra, getBlock: (x, y, z) => extra.has(`${x},${y},${z}`) ? extra.get(`${x},${y},${z}`) : solid(x, y, z) ? ID.stone : 0};
}

/** Query. The least the game needs round a Portals: player stub, creature and drop lists, sound, say and particle records. */
function game(w) {
  const body = {x: 5.5, y: 1, z: 0.5, w: 0.6, h: 1.8, vx: 0, vy: 0, vz: 0, onGround: true};
  const player = {body, yaw: 0, pitch: 0, flung: false,
    get eye() { return [body.x, body.y + EYE, body.z]; },
    get dir() { return [-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)]; },
    teleport(x, y, z) { Object.assign(body, {x, y, z, vx: 0, vy: 0, vz: 0}); }};
  const sounds = [], bursts = [], said = [];
  return {world: w, player, mobs: {list: []}, drops: {list: []}, sounds, bursts, said, say: t => said.push(t), sound: n => sounds.push(n), particles: {burst: (...a) => bursts.push(a), add() {}}, kickFov() {}};
}

const A = () => makePortal([10, 2, 0.5], [-1, 0, 0], [0, 1, 0]), B = () => makePortal([2.5, 2, -9], [0, 0, 1], [0, 1, 0]);
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

// pure helpers
assert.deepEqual(wallCells(A()), [[10, 1, 0], [10, 2, 0]], "the wall cells behind a wall portal");
assert.deepEqual(wallCells(makePortal([0.5, 1, 0.5], [0, 1, 0], [0, 0, -1])).length, 2, "a floor portal has two wall cells too");
near(rayCrossing(A(), [5, 2, 0.5], [1, 0, 0], 20), 5);
assert.equal(rayCrossing(A(), [5, 2, 0.5], [1, 0, 0], 4), null, "stops short");
assert.equal(rayCrossing(A(), [5, 4.5, 0.5], [1, 0, 0], 20), null, "above the opening");
assert.equal(rayCrossing(A(), [15, 2, 0.5], [-1, 0, 0], 20), null, "from behind the wall");
assert.deepEqual(freeSpot([0, 0, 0], nudgeOffsets(B()), p => p[2] < 1), [0, 0, 1], "the nudge goes out of the portal first");
near(emergence(B()).feet[1], 1); assert.deepEqual(emergence(B()).v, [0, 0, 3]);

// a shot through the pair: in at A flying +x, out of B flying +z at the same speed, a little in front of B's plane
{
  const portals = new Portals(game(world())), shot = {pos: [9.8, 2, 0.5], vel: [SPEED, 0, 0]};
  portals.commit(0, A()); portals.commit(1, B());
  const hop = portals.thread([9.8, 2, 0.5], [1, 0, 0], 1);
  assert.ok(hop && Math.abs(hop.t - 0.2) < 1e-9, "thread finds the crossing");
  assert.ok(portals.carryShot(shot, [1, 0, 0], 0.5, 0.2), "a shot that reaches the opening goes through");
  near(shot.vel[2], SPEED); near(shot.vel[0], 0);
  const [lx, ly, lz] = toLocal(B(), shot.pos);
  near(lx, 0, 1e-6); near(ly, 0, 1e-6); assert.ok(lz > 0.2 && lz < 0.4, `it is out in the room (${lz.toFixed(3)} in front of B)`);
  assert.ok(!portals.carryShot({pos: [9.8, 4.5, 0.5], vel: [SPEED, 0, 0]}, [1, 0, 0], 0.5, 0.2), "a shot above the opening hits the wall");
  assert.ok(!portals.carryShot({pos: [9.8, 2, 0.5], vel: [SPEED, 0, 0]}, [1, 0, 0], 0.5, 0.1), "something nearer than the portal gets the shot first");
  const one = new Portals(game(world())); one.commit(0, A());
  assert.ok(!one.carryShot({pos: [9.8, 2, 0.5], vel: [SPEED, 0, 0]}, [1, 0, 0], 0.5, 0.2), "no partner, no passage");
}

// a creature and a dropped item walk and fall into the pair: they come out of the other portal, moving out of it
{
  const g = game(world()), portals = new Portals(g), w = g.world;
  portals.commit(0, A()); portals.commit(1, B());
  const mob = {body: {x: 8.6, y: 1, z: 0.5, w: 0.5, h: 0.8, vx: 4, vy: 0, vz: 0, onGround: true}, yaw: -Math.PI / 2, dir: -Math.PI / 2, kind: "gnome"};
  const drop = {body: {x: 8.6, y: 1.2, z: 0.5, w: 0.25, h: 0.25, vx: 4, vy: 0, vz: 0, onGround: false}};
  g.mobs.list.push(mob); g.drops.list.push(drop);
  for (let i = 0; i < 400; i++) {
    for (const e of [mob, drop]) { const b = e.body; b.vy -= 30 * STEP; moveBody(w, b, b.vx * STEP, b.vy * STEP, b.vz * STEP, {step: 0}); if (b.onGround) b.vy = 0; }
    portals.carry(STEP);
  }
  for (const [name, e] of [["creature", mob], ["item", drop]]) {
    const lz = toLocal(B(), [e.body.x, e.body.y, e.body.z])[2];
    assert.ok(lz > 0.1, `${name} came out into the room by B (${lz.toFixed(2)} in front of it)`);
    assert.ok(e.body.vz > 1, `${name} keeps moving out of B (vz ${e.body.vz.toFixed(2)})`);
  }
  assert.ok(Math.abs(mob.yaw - 0) < 1e-6 || Math.abs(Math.abs(mob.yaw) - Math.PI) < 1e-6, `the creature turns with the pair (yaw ${mob.yaw.toFixed(3)})`);
  assert.ok(Math.abs(mob.dir - mob.yaw) < 1e-6, "its heading turns too");
  assert.ok(g.sounds.includes("pgun_pass"), "a pass sound");
  const still = {body: {x: 5, y: 1, z: 5, w: 0.5, h: 0.8, vx: 0, vy: 0, vz: 0, onGround: true}};
  g.mobs.list.push(still); portals.carry(STEP);
  assert.equal(still.portalLast, null, "a creature far from the portals is not tracked");
  mob.puppet = true; const at = mob.body.x; mob.body.x = 9.99; portals.carry(STEP);
  assert.equal(mob.body.x, 9.99, "another player's creature is not moved here"); mob.body.x = at;
}

// a portal closes when its wall breaks, and only that one
{
  const extra = new Map(), g = game(world(extra)), portals = new Portals(g);
  portals.commit(0, A()); portals.commit(1, B());
  portals.blockChanged(3, 1, 3);
  assert.ok(portals.list[0] && portals.list[1], "a block elsewhere changes nothing");
  extra.set("10,2,0", 0); portals.blockChanged(10, 2, 0);
  assert.equal(portals.list[0], null, "the portal whose wall cell broke is closed");
  assert.ok(portals.list[1], "the other stays open");
  assert.ok(g.sounds.includes("pgun_close") && g.bursts.length === 1, "close sound and sparks");
  assert.ok(!portals.wallIntact(A()), "a pair message for the broken portal is refused");
  extra.set("10,2,0", ID.glass);
  assert.ok(!portals.wallIntact(A()), "glass is no wall either");
  extra.set("10,2,0", -1);
  assert.ok(portals.wallIntact(A()), "a column that is not loaded counts as intact");
}

// a bumped exit: a block in front of B (and a remote player standing there) nudges the player, the speed stays
{
  const extra = new Map([["2,1,-9", ID.stone], ["2,2,-9", ID.stone]]), g = game(world(extra)), portals = new Portals(g);
  portals.commit(0, A()); portals.commit(1, B());
  g.net = {online: {hiPeers: () => [{pose: {x: 2.5, y: 1, z: -8}}]}};
  const b = g.player.body; Object.assign(b, {x: 9.2, y: 1, z: 0.5, vx: 50, vy: 0, vz: 0});
  g.player.yaw = -Math.PI / 2;
  portals.enter(portals.list[0], portals.list[1], g.player.eye.map((v, i) => i === 0 ? 10 - NEAR_CLEAR / 2 : v)); // the pair the player walks through is the open one (its colour comes from its slot)
  const speed = Math.hypot(b.vx, b.vy, b.vz);
  near(speed, 50, 1e-6);
  assert.ok(!portals.blockedAt([b.x, b.y, b.z]), "the player stands in free space, not in the block or on the other player");
  assert.ok(g.player.flung, "flung: the fall speed is kept");
}

// a player sent through the blue portal by another player stands out of it, looking out
{
  const g = game(world()), portals = new Portals(g);
  portals.commit(0, A()); portals.commit(1, B());
  portals.emerge(1);
  const b = g.player.body;
  near(b.x, 2.5); near(b.z, -8.4); near(b.y, 1); near(b.vz, 3);
  assert.ok(Math.abs(Math.abs(g.player.yaw) - Math.PI) < 1e-6, "looking out of B (+z)");
  portals.list[1] = null; portals.emerge(1);
  assert.ok(g.said.at(-1).includes("closed"), "a closed portal says so");
}

// a teleporting puppet or avatar does not slide across the world
{
  const t = new Track([3]);
  t.pushOrJump(0, [0, 1, 0, 0]); t.pushOrJump(0.1, [1, 1, 0, 0]);
  assert.equal(t.samples.length, 2, "a normal step keeps the track");
  t.pushOrJump(0.2, [100, 1, 40, 0]);
  assert.equal(t.samples.length, 1, "a jump of 100 blocks clears the track");
  t.pushOrJump(0.3, [100, 7.5, 40, 0]);
  assert.equal(t.samples.length, 2, "a terminal-speed fall (6.5 blocks per message) is not a jump");
}
console.log("portal_entities: ok");
