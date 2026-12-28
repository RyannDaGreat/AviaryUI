// The pilot's pin and the pilot's view (assembly/pilot.js), no browser.
// - seatPose is the world pose of a seat from the craft's position, rotation and seat offset; it agrees with Assembly.toWorld at any pose
// - a pilot pinned to a craft (pinToHelm + followSeat) stays at the SAME seat offset in the craft's frame through any motion: climbs, dives, turns, hard stops
// - every craft with a helm has a seat: feet and head cells are free, a floor is under the feet, the eye is not against a block
// - every craft shows the world from the seat: the share of sight rays that leave the hull without meeting an opaque block, forward, to the sides and down
// Run: node tests/pilot_pin.mjs [--report]     (exit code 1 on a failure; --report prints the view shares of every craft)
import assert from "node:assert/strict";
import {ID, OPAQUE, SOLID} from "../src/game/blocks.js";
import {seatPose, pilotSeat, viewDirs, clearShare, eyeInOpen} from "../src/game/assembly/pilot.js";
import {followSeat, pinToHelm, eyeDropOf} from "../src/game/furniture/sit.js";
import {PLANES, buildPlane, planeType} from "../src/game/fleet/plane.js";
import {SHIPS} from "../src/game/fleet/ship.js";
import {shuttleBlocks, SHIP_TYPES} from "../src/game/space/ship.js";
import {airshipBlocks, HELM_SEAT as AIRSHIP_SEAT} from "../src/game/assembly/airship.js";
import {balloonBlocks, HELM_SEAT as BALLOON_SEAT} from "../src/game/assembly/balloon.js";
import {quatFromYaw, quatFromAxisAngle, quatMul} from "../src/game/assembly/math.js";

const REPORT = process.argv.includes("--report");
const EYE_HEIGHT = 1.62; // PLAYER.eye (player.js)
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

/** Every craft with a seat: [name, cells as [x, y, z, id], seat (feet point)]. */
function crafts() {
  const list = [];
  for (const [name, type] of Object.entries(PLANES)) list.push([`plane ${name}`, type.blocks("player"), type.stand]);
  for (const [name, type] of Object.entries(SHIPS)) list.push([`ship ${name}`, type.blocks("player"), type.stand]);
  list.push(["shuttle", shuttleBlocks().map(([x, y, z, key]) => [x, y, z, ID[key]]), SHIP_TYPES.shuttle.stand]);
  list.push(["airship", airshipBlocks(), AIRSHIP_SEAT], ["balloon", balloonBlocks(), BALLOON_SEAT]);
  return list;
}
const cellTester = cells => { const m = new Map(cells.map(c => [`${c[0]},${c[1]},${c[2]}`, c[3]])); return (x, y, z) => m.get(`${x},${y},${z}`) ?? 0; };

test("seatPose and the helpers: the doctest examples", () => {
  assert.deepEqual(seatPose({pos: [10, 40, 5], quat: [0, 0, 0, 1]}, [0.5, 1, -1.5]), {x: 10.5, y: 41, z: 3.5, yaw: 0});
  assert.ok(near(seatPose({pos: [0, 0, 0], quat: [0, Math.SQRT1_2, 0, Math.SQRT1_2]}, [0, 0, -2]).x, -2));
  assert.equal(seatPose({pos: [0, 0, 0], quat: [0, 0, 0, 1]}, [0, 0, 0], {yaw: 1, yawDelta: 0.25}).yaw, 1.25);
  assert.equal(seatPose({pos: [0, 0, 0], quat: [0, 0, 0, 1]}, [0, 0, 0], {yaw: 1, yawDelta: 0.25, steered: true}).yaw, 1);
  assert.deepEqual(pilotSeat({seat: [0.5, 1, -1.5]}, [3, 1, 2]), [0.5, 1, -1.5]);
  assert.deepEqual(pilotSeat({}, [3, 1, 2]), [3, 1, 2]);
  assert.equal(eyeDropOf(null), 0); assert.equal(eyeDropOf({}), 0.6); assert.equal(eyeDropOf({eyeDrop: 0}), 0);
  assert.equal(viewDirs([-1, 1], [0, 0], 3).length, 9);
  assert.equal(viewDirs([0, 0], [0, 0], 1)[0][2], -1);
  assert.equal(clearShare(() => false, [0, 0, 0], [[0, 0, -1]]), 1);
  assert.equal(clearShare((x, y, z) => z === -3, [0.5, 0.5, 0.5], [[0, 0, -1], [0, 0, 1]]), 0.5);
  assert.ok(eyeInOpen((x, y, z) => y < 0, [0.5, 1.5, 0.5]));
  assert.ok(!eyeInOpen((x, y, z) => y >= 1, [0.5, 1.5, 0.5]));
});

/** A turned, tilted, moved pose to put a craft in. @param {number} i - the step of a made-up flight */
const pose = i => ({pos: [100 + i * 3.7, 60 - i * 0.9, -40 + i * 1.3], quat: quatMul(quatFromYaw(i * 0.37), quatMul(quatFromAxisAngle([1, 0, 0], 0.05 * Math.sin(i)), quatFromAxisAngle([0, 0, 1], 0.04 * Math.cos(i))))});

test("seatPose agrees with Assembly.toWorld at any pose (a real built plane)", () => {
  const asm = buildPlane({x: 0, y: 0, z: 0, yaw: 0, state: {type: "fighter"}}), seat = planeType("fighter").stand;
  for (let i = 0; i < 50; i++) {
    const p = pose(i); asm.setPose(p.pos, p.quat);
    const a = asm.toWorld(seat), b = seatPose(asm, seat);
    assert.ok(near(a[0], b.x) && near(a[1], b.y) && near(a[2], b.z), `pose ${i}`);
  }
});

/** A player stand-in with what the pin touches. Like Player.step for a seated body, `settle` writes the body from the seat and nothing else. */
const player = () => {
  const body = {x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ride: {mover: "old"}};
  return {body, yaw: 0, seat: null, teleport(x, y, z) { Object.assign(body, {x, y, z, vx: 0, vy: 0, vz: 0}); }, settle() { Object.assign(body, {x: this.seat.x, y: this.seat.y, z: this.seat.z, vx: 0, vy: 0, vz: 0}); }};
};

test("a pinned pilot stays at the seat offset of the craft's frame through climbs, dives, turns and hard stops (every plane type)", () => {
  for (const type of Object.keys(PLANES)) {
    const asm = buildPlane({x: 0, y: 0, z: 0, yaw: 0, state: {type}}), p = player(), seat = pilotSeat(asm.controller, [0, 0, 0]);
    assert.deepEqual(seat, planeType(type).stand, `${type}: the controller names the seat`);
    pinToHelm(p, asm, seat);
    assert.equal(p.body.ride, null);
    let worst = 0;
    for (let i = 0; i < 300; i++) {
      const before = asm.yaw, q = pose(i);
      asm.pos = [...q.pos]; asm.quat = q.quat; asm.updateTransform();
      asm.yawDelta = asm.yaw - before; asm.controller.aim = null;
      followSeat(p); p.settle();
      const l = asm.toLocal([p.body.x, p.body.y, p.body.z]);
      worst = Math.max(worst, Math.hypot(l[0] - seat[0], l[1] - seat[1], l[2] - seat[2]));
    }
    assert.ok(worst < 1e-9, `${type}: the pilot strayed ${worst} from the seat`);
  }
});

test("the view turns with an unsteered craft and stays put for a craft the mouse steers", () => {
  const asm = buildPlane({x: 0, y: 0, z: 0, yaw: 0, state: {type: "fighter"}}), p = player();
  pinToHelm(p, asm, planeType("fighter").stand); p.yaw = 1;
  asm.yawDelta = 0.3; asm.controller.aim = null; followSeat(p);
  assert.ok(near(p.yaw, 1.3), "unsteered: the view turns by the craft's turn");
  asm.controller.aim = {yaw: 1.3, pitch: 0}; followSeat(p);
  assert.ok(near(p.yaw, 1.3), "steered: the look stays");
});

test("a craft that is gone stands the pilot up", () => {
  const asm = buildPlane({x: 0, y: 0, z: 0, yaw: 0, state: {type: "fighter"}}), p = player();
  pinToHelm(p, asm, planeType("fighter").stand); p.body.y = 5; asm.dead = true; followSeat(p);
  assert.equal(p.seat, null);
});

test("every craft: the seat has free feet and head cells, a floor under it, and an eye that is not against a block", () => {
  const failures = [];
  for (const [name, cells, seat] of crafts()) {
    const at = cellTester(cells), opaqueAt = (x, y, z) => OPAQUE[at(x, y, z)] === 1;
    const fx = Math.floor(seat[0]), fy = Math.floor(seat[1] + 1e-6), fz = Math.floor(seat[2]);
    if (SOLID[at(fx, fy, fz)]) failures.push(`${name}: the feet cell (${fx} ${fy} ${fz}) is solid`);
    if (SOLID[at(fx, fy + 1, fz)]) failures.push(`${name}: the head cell is solid`);
    if (!SOLID[at(fx, fy - 1, fz)]) failures.push(`${name}: nothing to stand on`);
    const eye = [seat[0], seat[1] + EYE_HEIGHT, seat[2]];
    if (!eyeInOpen(opaqueAt, eye)) failures.push(`${name}: the eye ${eye} is inside or against a block`);
  }
  assert.deepEqual(failures, [], "bad seats:\n" + failures.join("\n"));
});

/**
 * The views a pilot needs: [name, yaw range, pitch range, least clear share]. Yaw is positive to the left, pitch positive up (radians). "down" is the ground ahead below the nose
 * (a steeper look meets the floor under the seat, which is a floor, not a window). The roof is a roof: there is no "up" view.
 */
const VIEWS = [
  ["ahead", [-0.3, 0.3], [-0.2, 0.15], 0.5],
  ["left", [0.9, 1.6], [-0.2, 0.2], 0.2],
  ["right", [-1.6, -0.9], [-0.2, 0.2], 0.2],
];

test("every craft shows the world from the pilot's eye: ahead and to both sides", () => {
  const failures = [];
  for (const [name, cells, seat] of crafts()) {
    const at = cellTester(cells), opaqueAt = (x, y, z) => OPAQUE[at(x, y, z)] === 1, eye = [seat[0], seat[1] + EYE_HEIGHT, seat[2]];
    const shares = VIEWS.map(([view, yaws, pitches, least]) => { const s = clearShare(opaqueAt, eye, viewDirs(yaws, pitches, 9)); if (s < least) failures.push(`${name} ${view} ${s.toFixed(2)} < ${least}`); return `${view} ${s.toFixed(2)}`; });
    if (REPORT) console.log(name.padEnd(24), shares.join("  "));
  }
  assert.deepEqual(failures, [], "views too blocked:\n" + failures.join("\n"));
});

console.log(`${passed} tests passed`);
