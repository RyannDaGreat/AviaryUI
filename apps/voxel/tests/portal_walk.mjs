// Walking through a Portal Gun portal pair, without a browser: the real physics (physics.js) and the real teleport (portals.js) on a
// small block world. Checks that the player steps into a wall opening (the cells behind it are open), comes out of the other portal
// with the eye exactly where it maps to (the portal view is drawn from that point, so the picture does not jump), keeps its speed,
// and that a fall onto a floor portal goes in and comes out of a wall portal level. Usage: node apps/voxel/tests/portal_walk.mjs
import assert from "node:assert/strict";
import {ID} from "../src/game/blocks.js";
import {moveBody} from "../src/game/physics.js";
import {Portals, makePortal, mapPoint, toLocal, NEAR_CLEAR} from "../src/game/portals.js";

const STEP = 1 / 120, WALK = 4.3, GRAVITY = 30, EYE = 1.62;

/** Query. A world of stone: a floor at y 0 (top at 1) and two walls, x = 10 (facing -x) and z = -10 (facing +z), all solid below y 6. */
function world() {
  const solid = (x, y, z) => y <= 0 || (x === 10 && y < 6) || (z === -10 && y < 6) || (y === 20 && x >= -3 && x <= 3 && z >= -3 && z <= 3);
  return {getBlock: (x, y, z) => solid(x, y, z) ? ID.stone : 0};
}

/** Query. The least the game needs around a Portals: a player stub with a body, eye, look and teleport; say and sound record. */
function game(w) {
  const body = {x: 5.5, y: 1, z: 0.5, w: 0.6, h: 1.8, vx: 0, vy: 0, vz: 0, onGround: true};
  const player = {body, yaw: 0, pitch: 0, eyeHeight: EYE, flung: false,
    get eye() { return [body.x, body.y + EYE, body.z]; },
    get dir() { return [-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)]; },
    teleport(x, y, z) { Object.assign(body, {x, y, z, vx: 0, vy: 0, vz: 0}); }};
  const said = [], sounds = [];
  return {world: w, player, said, sounds, say: t => said.push(t), sound: n => sounds.push(n), particles: {add() {}, burst() {}}, kickFov() {}}; // particles and the view kick: the cues of walking in and out (portalgun/cues.js)
}

/** Command. Runs frames: velocity set by `drive`, gravity, collisions, then the portals; returns the frame of the first teleport and the eyes around it. */
function run(g, portals, drive, frames) {
  const p = g.player, b = p.body;
  for (let i = 0; i < frames; i++) {
    drive(p);
    b.vy -= GRAVITY * STEP;
    moveBody(g.world, b, b.vx * STEP, b.vy * STEP, b.vz * STEP, {step: 0.6});
    const before = p.eye, sounds = g.sounds.length;
    portals.update(STEP);
    if (g.sounds.length > sounds) return {frame: i, before, after: p.eye};
  }
  return null;
}

// wall to wall: A on the x = 10 wall (open side -x), B on the z = -10 wall (open side +z)
{
  const g = game(world()), portals = new Portals(g);
  const A = makePortal([10, 2, 0.5], [-1, 0, 0], [0, 1, 0]), B = makePortal([2.5, 2, -9], [0, 0, 1], [0, 1, 0]);
  portals.commit(0, A); portals.commit(1, B);
  g.player.yaw = -Math.PI / 2; // looking +x, at A
  const hit = run(g, portals, p => { p.body.vx = WALK; p.body.vz = 0; }, 400);
  assert.ok(hit, "walked through the wall portal (the cells behind the opening let the body in)");
  const want = mapPoint(A, B, hit.before), lz = toLocal(B, hit.after)[2];
  const jump = Math.hypot(...hit.after.map((v, i) => v - want[i]));
  assert.ok(jump <= 2 * NEAR_CLEAR + 1e-9, `the eye comes out where it maps to (jumped ${jump.toFixed(4)} blocks)`);
  assert.ok(lz >= NEAR_CLEAR - 1e-9 && lz < 0.2, `just out of B's plane (${lz.toFixed(4)})`);
  assert.ok(Math.abs(g.player.body.vz - WALK) < 1e-6 && Math.abs(g.player.body.vx) < 1e-6, "the walking speed turns with the portal: now +z");
  assert.ok(Math.abs(g.player.yaw - Math.PI) < 1e-6 || Math.abs(g.player.yaw + Math.PI) < 1e-6, "looking out of B (+z)");
  // keep walking: the body leaves B's opening and no second teleport happens
  const again = run(g, portals, p => { p.body.vz = WALK; p.body.vx = 0; }, 120);
  assert.equal(again, null, "no bounce back");
  assert.ok(toLocal(B, g.player.eye)[2] > 1, "walked out into the room");
  console.log(`wall to wall: teleport at frame ${hit.frame}, eye jump ${jump.toFixed(4)} blocks`);
}

// closing the pair between two updates (a reset field, another player) leaves physics a hole test that answers false, not a crash
{
  const g = game(world()), portals = new Portals(g);
  portals.commit(0, makePortal([10, 2, 0.5], [-1, 0, 0], [0, 1, 0])); portals.commit(1, makePortal([2.5, 2, -9], [0, 0, 1], [0, 1, 0]));
  portals.update(STEP);
  const holes = g.player.body.holes;
  portals.clear();
  assert.equal(holes(10, 1, 0), false, "a closed pair opens no cell");
}

// without the second portal the opening is a wall
{
  const g = game(world()), portals = new Portals(g);
  portals.commit(0, makePortal([10, 2, 0.5], [-1, 0, 0], [0, 1, 0]));
  run(g, portals, p => { p.body.vx = WALK; }, 300);
  assert.ok(g.player.body.x < 10 - 0.3 + 1e-3, "one portal alone does not open the wall");
}

// floor to wall: fall from y 6 onto a floor portal (open side up) a little off its middle; out of the wall portal B, level
{
  const g = game(world()), portals = new Portals(g);
  const F = makePortal([0.5, 1, 1], [0, 1, 0], [0, 0, -1]), B = makePortal([2.5, 2, -9], [0, 0, 1], [0, 1, 0]);
  portals.commit(0, F); portals.commit(1, B);
  Object.assign(g.player.body, {x: 0.75, y: 6, z: 1.2, vx: 0, vz: 0, onGround: false}); // 0.25 off the middle line: the funnel pulls it in
  const hit = run(g, portals, () => {}, 400);
  assert.ok(hit, "fell through the floor portal");
  const b = g.player.body, [lx, ly] = toLocal(B, [b.x, b.y, b.z]);
  assert.ok(Math.abs(lx) <= 0.2 + 1e-9 && ly >= -1 - 1e-9 && ly + 1.8 <= 1 + 1e-9, "the body fits the wall opening");
  assert.ok(b.vz > 5 && Math.abs(b.vy) < 1e-9, `thrown out level with the speed of the fall (vz ${b.vz.toFixed(2)})`);
  console.log(`floor to wall: teleport at frame ${hit.frame}, out at ${b.vz.toFixed(2)} blocks/s`);
}
console.log("portal walk: ok");
