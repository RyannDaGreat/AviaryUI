// Rails unit tests (node, no browser): geometry, junction choice, cell networks, cart physics, the turtle coaster.
// Run: node tests/rails.mjs
import assert from "node:assert/strict";
import {PIECES, shapeFor, shapeForSwitch, chooseExit, cellPath, neighbourOffsets} from "../src/game/rails/pieces.js";
import {Track} from "../src/game/rails/track.js";
import {RailNet} from "../src/game/rails/net.js";
import {Cart, PHYS} from "../src/game/rails/cart.js";
import {stepTraffic, couple, uncouple, closePairs, collide} from "../src/game/rails/traffic.js";
import {Rails} from "../src/game/rails/runtime.js";
import {lookAlong} from "../src/game/rails/camera.js";
import * as THREE from "three";
import {Turtle} from "../src/game/rails/turtle.js";
import {planProfile, pieceKeys, manhattanPath, cellOk} from "../src/game/rails/route.js";
import {planPlace} from "../src/game/rails/autoconnect.js";
import {bridgeTargets} from "../src/game/rails/lines.js";
import {lapTurtle, coasterTrack, BODY} from "../src/game/themepark/coaster.js";
import {EYE_HEIGHT} from "../src/game/rails/camera.js";
import {FLOOR_TOP, SEAT_HEIGHT, SIZE, FLOOR} from "../src/game/rails/seat.js";
import {trackMesh} from "../src/game/themepark/trackmesh.js";
import {lineCells, ringVertices, wheelBlocks, gondolaBlocks, carBlocks, carouselBlocks, GondolaController, wheelAngle, stepCar, bumpCars, CAR} from "../src/game/themepark/rides.js";
import {prizeFor, ringLanding, ringHit, boardCentre, stepMoles} from "../src/game/themepark/games.js";
import {squareTarget, supportsOf, planThemePark} from "../src/game/themepark/plan.js";
import {blocksInTrack} from "./coherence/coaster.mjs";
import {HALF, BLEND, WHEEL, STALLS} from "../src/game/themepark/layout.js";
import {ID} from "../src/game/blocks.js";
import {createTerrain} from "../src/game/terrain.js";
import {CS} from "../src/game/constants.js";

// The cart's skins are painted on a canvas (ages/cartextures.js); node has none, so a canvas that takes the strokes and keeps nothing stands in. The test is about the rails, not the paint.
globalThis.document = {createElement: () => ({getContext: () => ({fillRect() {}, set fillStyle(_) {}})})};

let passed = 0;
const test =(name, fn) => { fn(); passed++; console.log("ok", name); };

/** A world of rail pieces by key: place(x, y, z, key). Ids are indexes into KEYS. */
const KEYS = ["air", ...Object.keys(PIECES)];
function fakeWorld() {
  const cells = new Map();
  return {
    place: (x, y, z, key) => { assert.ok(KEYS.includes(key), key); cells.set(`${x},${y},${z}`, KEYS.indexOf(key)); },
    getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0,
  };
}
const railOf = id => PIECES[KEYS[id]];
/** Sign of the speed that makes a cart on a cell track travel toward the port in direction `dir` (end 1 is the positive way). */
const toward = (track, dir) => track.flags.b === dir ? 1 : -1;

test("shapeFor picks straights, curves and slopes", () => {
  assert.equal(shapeFor([0, 1]), "track_ne"); assert.equal(shapeFor([1, 2]), "track_es"); assert.equal(shapeFor([3, 0]), "track_wn");
  assert.equal(shapeFor([2]), "track_z"); assert.equal(shapeFor([1, 3]), "track_x"); assert.equal(shapeFor([0, 2], 2), "track_up_s");
  assert.equal(shapeForSwitch([1, 2, 3]), "track_tee_n0"); assert.equal(shapeForSwitch([0, 1, 2, 3]), "track_cross");
});

test("cell paths are 1 block straights and quarter circles", () => {
  const len = pts => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1], p[2] - pts[i][2]), 0);
  assert.ok(Math.abs(len(cellPath(0, 2)) - 1) < 1e-9);
  assert.ok(Math.abs(len(cellPath(0, 1)) - Math.PI / 4) < 0.01);
  assert.ok(Math.abs(len(cellPath(0, 2, 0, 1)) - Math.SQRT2) < 1e-9);
  assert.deepEqual(neighbourOffsets(1, 1).map(o => o.dy), [1, 0]);
});

test("junction choice: wish, state, entering by the stem", () => {
  const tee = state => ({kind: "tee", state});
  assert.equal(chooseExit([1, 2, 3], 3, 0, tee(0)), 1);   // heading east, straight on
  assert.equal(chooseExit([1, 2, 3], 3, 1, tee(0)), 2);   // wish right: south
  assert.equal(chooseExit([1, 2, 3], 3, -1, tee(0)), 1);  // no left arm: straight on
  assert.equal(chooseExit([1, 2, 3], 3, 0, tee(1)), 2);   // thrown: side branch
  assert.equal(chooseExit([1, 2, 3], 2, -1, tee(0)), 3);  // from the stem heading north, left is west
  assert.equal(chooseExit([1, 2, 3], 2, 1, tee(0)), 1);
  assert.equal(chooseExit([1, 2, 3], 2, 0, tee(0)), 1);
  assert.equal(chooseExit([1, 2, 3], 2, 0, tee(1)), 3);
  assert.equal(chooseExit([0, 1, 2, 3], 0, 0, {kind: "cross"}), 2);
});

/** A ring of rails 6 x 6 cells with a slope-free flat circuit. */
function ring(w, key = "track_x") {
  const world = fakeWorld(), n = w;
  for (let i = 1; i < n; i++) { world.place(i, 0, 0, key); world.place(i, 0, n, key); }
  for (let i = 1; i < n; i++) { world.place(0, 0, i, "track_z"); world.place(n, 0, i, "track_z"); }
  world.place(0, 0, 0, "track_es"); world.place(n, 0, 0, "track_sw"); world.place(n, 0, n, "track_wn"); world.place(0, 0, n, "track_ne");
  return world;
}

test("a cart goes round a flat ring and keeps its speed down to friction", () => {
  const net = new RailNet(ring(6), railOf), start = net.boardAt([3, 0, 0], [3.5, 0.2, 0.5]);
  const cart = new Cart({track: start.track, s: start.s, v: 8});
  let laps = 0, last = cart.track;
  for (let i = 0; i < 60 * 20; i++) { cart.step(1 / 60, net); if (cart.derailed) assert.fail("derailed " + cart.events.map(e => e.type)); if (cart.track !== last && cart.track.flags.cell?.join() === "3,0,0") laps++; last = cart.track; }
  assert.ok(laps >= 1, "went round at least once: " + laps);
  assert.ok(cart.v > 0 && cart.v < 8, "slowed by friction only: " + cart.v);
});

test("a cart cannot fall through at top speed: top speed over 1 block pieces, in tiny and in long frames", () => {
  const world = fakeWorld();
  for (let i = 0; i < 300; i++) world.place(i, 0, 0, "track_x");
  const net = new RailNet(world, railOf), start = net.boardAt([1, 0, 0], [1.5, 0.2, 0.5]).track, cart = new Cart({track: start, s: 0.2, v: 50 * toward(start, 1)});
  const seen = new Set();
  for (let i = 0; i < 3000 && !cart.derailed; i++) { cart.step(1 / 200, net); const p = cart.frame.p; assert.ok(Math.abs(p[1] - 0.125) < 1e-6, "stays on the rail: " + p[1]); seen.add(Math.floor(p[0])); }
  for (let x = 2; x < 296; x++) assert.ok(seen.has(x), `visited cell ${x}`);
  const big = new Cart({track: start, s: 0.2, v: 50 * toward(start, 1)}); let moved = 0; // one big frame (a stall of 0.1 s) covers 3 blocks in many sub-steps
  for (let i = 0; i < 20; i++) { const before = big.frame.p[0]; big.step(0.1, net); moved += Math.abs(big.frame.p[0] - before); assert.ok(!big.derailed); }
  assert.ok(Math.abs(moved - 20 * 0.1 * PHYS.maxCell) < 4, "distance covered in long frames: " + moved);
});

test("a downhill stair of slopes gains speed; an uphill one stops a slow cart and rolls it back", () => {
  const world = fakeWorld();
  // heading east: a slope at (1,5,0) is climbing east if 'up_e'. Going down from x=10 to x=0: slopes climb toward the east, high end east.
  for (let i = 0; i < 6; i++) world.place(i, i, 0, "track_up_e");
  world.place(6, 6, 0, "track_x");
  const net = new RailNet(world, railOf);
  const top = net.boardAt([6, 6, 0], [6.5, 6.2, 0.5]);
  const down = new Cart({track: top.track, s: top.s, v: toward(top.track, 3)});
  let fastest = 0;
  for (let i = 0; i < 60 * 4 && !down.derailed; i++) { down.step(1 / 60, net); fastest = Math.max(fastest, Math.abs(down.v)); }
  assert.ok(fastest > 10 || down.derailed, "top speed on the descent " + fastest); // the buffer stop at the bottom then holds it back (next test)
  const low = net.boardAt([1, 1, 0], [1.5, 1.4, 0.5]);
  const up = new Cart({track: low.track, s: low.s, v: 4 * toward(low.track, 1)});
  let maxS = 0;
  for (let i = 0; i < 60 * 3; i++) { up.step(1 / 60, net); maxS = Math.max(maxS, up.frame.p[0]); }
  assert.ok(maxS < 3.5, "a slow cart does not climb far: " + maxS);
  assert.ok(up.v * toward(low.track, 1) < 0 || up.derailed, "it rolls back");
});

test("a switch sends the cart the way the rider wishes", () => {
  const world = fakeWorld();
  for (let x = 0; x < 3; x++) world.place(x, 0, 0, "track_x");
  world.place(3, 0, 0, "track_tee_n0");                 // ports east, south, west
  for (let x = 4; x < 8; x++) world.place(x, 0, 0, "track_x");
  world.place(3, 0, 1, "track_z"); world.place(3, 0, 2, "track_z"); world.place(3, 0, 3, "track_z");
  const net = new RailNet(world, railOf);
  const run = wish => {
    const b = net.boardAt([0, 0, 0], [0.5, 0.2, 0.5]), cart = new Cart({track: b.track, s: b.s, v: 6 * toward(b.track, 1)}); const wishes = {wish};
    for (let i = 0; i < 60; i++) cart.step(1 / 60, net, wishes);
    return cart.frame.p;
  };
  const straight = run(0), right = run(1);
  assert.ok(straight[0] > 6 && Math.abs(straight[2] - 0.5) < 0.2, "straight on " + straight);
  assert.ok(right[2] > 2 && Math.abs(right[0] - 3.5) < 0.2, "right branch " + right);
});

test("a dead end is a bumper at low speed and a derailment at high speed", () => {
  const world = fakeWorld();
  for (let x = 0; x < 5; x++) world.place(x, 0, 0, "track_x");
  const net = new RailNet(world, railOf), at = () => net.boardAt([2, 0, 0], [2.5, 0.2, 0.5]);
  const slow = new Cart({track: at().track, s: 0.3, v: 6 * toward(at().track, 1)}); let bumped = false;
  for (let i = 0; i < 300; i++) { slow.step(1 / 60, net); if (slow.events.some(e => e.type === "bump")) bumped = true; }
  assert.ok(bumped && !slow.derailed, "bumped");
  const fast = new Cart({track: at().track, s: 0.3, v: 25 * toward(at().track, 1)});
  for (let i = 0; i < 300 && !fast.derailed; i++) fast.step(1 / 60, net);
  assert.ok(fast.derailed, "derailed at the end of the line");
});

test("a buffer stop: a fast cart is braked before a dead end and arrives slowly, without leaving the rails", () => {
  const world = fakeWorld();
  for (let x = 0; x < 60; x++) world.place(x, 0, 0, "track_x");
  const net = new RailNet(world, railOf), start = net.boardAt([5, 0, 0], [5.5, 0.2, 0.5]);
  const cart = new Cart({track: start.track, s: start.s, v: PHYS.maxCell * toward(start.track, 1)});
  let bumpSpeed = null, peak = 0;
  for (let i = 0; i < 60 * 12 && !cart.derailed; i++) {
    const before = Math.abs(cart.v);
    cart.step(1 / 60, net);
    if (bumpSpeed === null && cart.events.some(e => e.type === "bump")) bumpSpeed = before;
    peak = Math.max(peak, Math.abs(cart.v));
  }
  assert.ok(!cart.derailed, "stayed on the rails");
  assert.ok(bumpSpeed !== null && bumpSpeed <= PHYS.bumpLimit, "bumped at " + bumpSpeed);
  assert.ok(peak <= PHYS.maxCell + 1e-6, "never faster than the cap " + peak);
  // far from both ends the look-ahead sees nothing, so nothing slows the cart
  const mid = net.boardAt([30, 0, 0], [30.5, 0.2, 0.5]), free = new Cart({track: mid.track, s: mid.s, v: 20 * toward(mid.track, 1)});
  free.step(1 / 60, net);
  assert.equal(free.endAhead, Infinity);
});

test("a booster adds speed once, a curve over the limit scrubs and then derails", () => {
  const world = fakeWorld();
  world.place(0, 0, 0, "track_x"); world.place(1, 0, 0, "track_boost_e"); for (let x = 2; x < 45; x++) world.place(x, 0, 0, "track_x"); // long, so the buffer stop at its end does not brake the cart inside this test
  const net = new RailNet(world, railOf), b = net.boardAt([0, 0, 0], [0.5, 0.2, 0.5]);
  const cart = new Cart({track: b.track, s: 0.5, v: 5 * toward(b.track, 1)});
  for (let i = 0; i < 30; i++) cart.step(1 / 60, net);
  assert.ok(Math.abs(cart.v) > 15 && Math.abs(cart.v) < 18, "boosted once: " + cart.v);
  const w2 = fakeWorld(); w2.place(0, 0, 0, "track_x"); w2.place(1, 0, 0, "track_sw"); w2.place(1, 0, 1, "track_z");
  const n2 = new RailNet(w2, railOf), c2 = new Cart({track: n2.boardAt([0, 0, 0], [0.5, 0.2, 0.5]).track, s: 0.5, v: 28 * toward(n2.boardAt([0, 0, 0], [0.5, 0.2, 0.5]).track, 1)});
  for (let i = 0; i < 60 && !c2.derailed; i++) c2.step(1 / 60, n2);
  assert.ok(c2.derailed, "too fast for the curve");
  const c3 = new Cart({track: n2.boardAt([0, 0, 0], [0.5, 0.2, 0.5]).track, s: 0.5, v: 15 * toward(n2.boardAt([0, 0, 0], [0.5, 0.2, 0.5]).track, 1)}); let scrubbed = false;
  for (let i = 0; i < 60 && !c3.derailed; i++) { c3.step(1 / 60, n2); scrubbed ||= c3.events.some(e => e.type === "scrub"); }
  assert.ok(scrubbed && !c3.derailed, "scrubbed, kept the rails");
});

test("a station holds a cart, then sends it on", () => {
  const world = fakeWorld();
  for (let x = 0; x < 8; x++) world.place(x, 0, 0, x === 3 ? "track_station_x" : "track_x");
  const net = new RailNet(world, railOf), b = net.boardAt([0, 0, 0], [0.5, 0.2, 0.5]);
  const cart = new Cart({track: b.track, s: 0.2, v: 9 * toward(b.track, 1)}); let stopped = -1, went = -1, far = 0;
  for (let i = 0; i < 60 * 12; i++) { cart.step(1 / 60, net); far = Math.max(far, cart.frame.p[0]); for (const e of cart.events) { if (e.type === "stop" && stopped < 0) stopped = i; if (e.type === "go" && went < 0) went = i; } }
  assert.ok(stopped > 0 && went > stopped + 60 * 3.5, `stopped at ${stopped}, went at ${went}`);
  assert.ok(far > 6, "left the station eastward: " + far);
});

test("turtle: a loop closes on itself, forces are right, and a train with enough speed completes it", () => {
  const t = new Turtle([0, 10, 0]);
  t.straight(10).loop(6.5, 0).straight(10);
  const tr = new Track({pts: t.pts, ups: t.ups, flags: {coaster: true}});
  const end = tr.P[tr.n - 1];
  assert.ok(Math.abs(end[2] - -20) < 1.0, "forward progress along -z: " + end[2]);
  assert.ok(Math.abs(end[1] - 10) < 0.2, "back at the same height " + end[1]);
  const f = tr.forces(10 + 6.5 * Math.PI, 18, PHYS.gravity); // top of the loop
  assert.ok(f.vertical > 0 && f.vertical < 3, "G at the top " + f.vertical);
  assert.ok(Math.abs(tr.forces(2, 10, PHYS.gravity).vertical - 1) < 0.01, "1 G on the flat");
  const up = tr.sample(10 + 6.5 * Math.PI).u; assert.ok(up[1] < -0.95, "upside down at the top " + up);
  assert.ok(tr.forces(10 + 6.5 * Math.PI, 8, PHYS.gravity).vertical < 0, "too slow: the rider would leave the seat");
});

test("turtle: a corkscrew starts and ends on the line with the same up", () => {
  const t = new Turtle([0, 5, 0]).straight(4).corkscrew(24, 3, 1).straight(4);
  const tr = new Track({pts: t.pts, ups: t.ups});
  assert.ok(Math.abs(tr.P[tr.n - 1][0]) < 0.1 && Math.abs(tr.P[tr.n - 1][2] + 32) < 0.2, "ends on the line: " + tr.P[tr.n - 1]);
  const mid = tr.sample(4 + 12).u, end = tr.sample(tr.length - 1).u;
  assert.ok(end[1] > 0.95, "upright at the end"); assert.ok(Math.abs(mid[1]) < 0.3 || Math.abs(mid[0]) > 0.5 || mid[1] < 0.5, "rolled in the middle " + mid);
});

test("the physics: a train released from a 24 block lift crest completes a 6.5 block loop", () => {
  const t = new Turtle([0, 30, 0]);
  t.straight(6).pitchBy(8, -Math.PI * 0.42).straight(26).pitchBy(10, Math.PI * 0.42).straight(4).loop(6.5, 0).straight(30);
  const tr = new Track({pts: t.pts, ups: t.ups, flags: {coaster: true}});
  const net = new RailNet({getBlock: () => 0}, () => undefined);
  const cart = new Cart({track: tr, s: 0.5, v: PHYS.dispatch});
  let minUp = 9, topS = 0;
  for (let i = 0; i < 60 * 30 && !cart.derailed; i++) { cart.step(1 / 60, net); if (cart.s > 0.5) minUp = Math.min(minUp, cart.frame.u[1]); topS = Math.max(topS, cart.s); if (cart.events.some(e => e.type === "bump")) break; }
  assert.ok(minUp < -0.9, "went upside down in the loop (min up y " + minUp + ")");
  assert.ok(topS > tr.length - 3, "reached the end: " + topS + " of " + tr.length);
});

/** Puts a routed track into a fake world at the heights it chose. */
const lay = (world, path, heights, keys) => path.forEach(([x, z], i) => world.place(x, heights[i], z, keys[i]));

test("route: climbs at most one block per cell, slopes only on straights, no valley", () => {
  const path = manhattanPath([[0, 0], [20, 0], [20, 12]]), n = path.length;
  const target = path.map((_, i) => i < 8 ? 0 : i < 14 ? 6 : 3);
  const h = planProfile(path, {target});
  for (let i = 0; i < n; i++) assert.ok(cellOk(h[i], h[i - 1], h[i + 1], path.length > 2 && (i === 0 || i === n - 1 || path[i + 1][0] - path[i][0] === path[i][0] - path[i - 1][0] && path[i + 1][1] - path[i][1] === path[i][1] - path[i - 1][1]), false), "cell " + i + " heights " + h.slice(Math.max(0, i - 1), i + 2));
  assert.throws(() => planProfile(path.slice(0, 4), {target: [0, 0, 0, 0], fixed: new Map([[0, 0], [3, 9]])}), /no legal/);
});

test("route: a routed hill is one connected line with no step (every neighbour links)", () => {
  const path = manhattanPath([[0, 0], [30, 0], [30, 9], [44, 9]]), w = fakeWorld();
  const target = path.map(([x, z]) => 4 + Math.round(5 * Math.sin(x / 7) + z / 3));
  const h = planProfile(path, {target}), keys = pieceKeys(path, h);
  lay(w, path, h, keys);
  const net = new RailNet(w, railOf);
  path.forEach(([x, z], i) => {
    const cell = net.pieceAt(x, h[i], z);
    for (const port of cell.piece.ports) {
      const edge = i > 0 && path[i - 1][0] === x + [0, 1, 0, -1][port] && path[i - 1][1] === z + [-1, 0, 1, 0][port] || i < path.length - 1 && path[i + 1][0] === x + [0, 1, 0, -1][port] && path[i + 1][1] === z + [-1, 0, 1, 0][port];
      if (edge) assert.ok(net.link(cell, port), `cell ${i} [${x},${z}] y${h[i]} ${keys[i]} port ${port} has no neighbour (${h[i - 1]},${h[i + 1]})`);
    }
  });
  const rise = h.reduce((m, y, i) => Math.max(m, i ? Math.abs(y - h[i - 1]) : 0), 0);
  assert.ok(rise <= 1, "max step " + rise);
  assert.ok(keys.some(k => k.startsWith("track_up_")), "uses slope pieces");
});

test("route: a cart rides a routed hill from end to end", () => {
  const path = manhattanPath([[0, 0], [40, 0]]), w = fakeWorld();
  const h = planProfile(path, {target: path.map(([x]) => x < 15 ? 3 : x < 25 ? 3 + (x - 14) : 13), fixed: new Map([[0, 3]])}), keys = pieceKeys(path, h);
  lay(w, path, h, keys);
  const net = new RailNet(w, railOf), start = net.pieceAt(1, h[1], 0), enter = net.enter(start, 3, 0);
  const cart = new Cart({track: enter.track, s: 0.2, v: toward(enter.track, 1) * 28});
  let x = 0;
  for (let i = 0; i < 60 * 8 && !cart.derailed && x < 35; i++) { cart.step(1 / 60, net); x = Math.max(x, cart.frame.p[0]); } // stop before the dead end
  assert.ok(!cart.derailed, "stayed on the track");
  assert.ok(x > 35, "climbed the hill: reached x " + x);
});

test("autoconnect: a rail next to a rail one block up becomes the slope toward it", () => {
  const w = fakeWorld(); w.place(5, 1, 0, "track_x");
  const net = new RailNet(w, railOf), r = planPlace(net, 4, 0, 0, "track_x", 1);
  assert.equal(r.key, "track_up_e"); assert.deepEqual(r.edits, []); // the high neighbour already has a flat port toward us
});

test("autoconnect: a lone neighbour bends toward the new rail, and a slope end one block below joins", () => {
  const w = fakeWorld(); w.place(5, 0, 0, "track_x"); const net = new RailNet(w, railOf);
  const r = planPlace(net, 5, 0, 1, "track_x", 1);
  assert.equal(r.key, "track_z"); assert.deepEqual(r.edits, [{x: 5, y: 0, z: 0, key: "track_z"}]);
  const w2 = fakeWorld(); w2.place(5, 0, 0, "track_x"); const low = planPlace(new RailNet(w2, railOf), 6, 1, 0, "track_x", 1); // one block up, east of a flat rail
  assert.equal(low.key, "track_x"); assert.deepEqual(low.edits, [{x: 5, y: 0, z: 0, key: "track_up_e"}]);
});

test("autoconnect: a switch item takes every neighbour", () => {
  const w = fakeWorld(); w.place(4, 0, 0, "track_x"); w.place(6, 0, 0, "track_x"); w.place(5, 0, 1, "track_z"); const net = new RailNet(w, railOf);
  assert.equal(planPlace(net, 5, 0, 0, "track_cross", 0).key, "track_tee_n0");
});

test("bridge targets: a ravine is crossed on a line between the rims", () => {
  const t = bridgeTargets([10, 10, 3, 3, 12], [false, false, true, true, false]);
  assert.deepEqual(t.map(v => Math.round(v * 10) / 10), [11, 11, 11.7, 12.3, 13]);
});

test("park coaster: the lap closes, zones lie on the track, and a loaded train runs laps without leaving it", () => {
  const t = lapTurtle(), gap = Math.hypot(...[0, 1, 2].map(a => t.pts[0][a] - t.pos[a]));
  assert.ok(gap < 1.5, `gap ${gap}`); // the closing blend spreads this over the last blocks
  const track = coasterTrack([0, 0, 0]);
  assert.ok(Math.abs(track.length - t.dist) < 1, "turtle distance equals the track length"); // zones are in turtle distance
  const net = new RailNet({getBlock: () => 0}, () => undefined); net.addSpline(track);
  const cart = new Cart({track, s: 6, v: 0}); cart.rider = {};
  let laps = 0, last = 0, maxG = 0;
  for (let i = 0; i < 60 * 120 && !cart.derailed; i++) {
    cart.step(1 / 60, net, {go: true});
    if (cart.s < last - 50) laps++;
    last = cart.s; maxG = Math.max(maxG, Math.abs(cart.gForce.vertical));
  }
  assert.ok(!cart.derailed && laps >= 2, `laps ${laps} derailed ${cart.derailed}`);
  assert.ok(maxG < 12, `G ${maxG}`);
});

test("park coaster: a rider boarding in the station is held, then dispatched without any key", () => {
  const track = coasterTrack([0, 0, 0]), net = new RailNet({getBlock: () => 0}, () => undefined); net.addSpline(track);
  const cart = new Cart({track, s: 5, v: 0}); cart.rider = true; cart.holdAt(track.zoneAt(5, "station"), track);
  cart.step(1, net, {});
  assert.equal(cart.v, 0, "held during the dwell");
  for (let i = 0; i < 60 * 6; i++) cart.step(1 / 60, net, {});
  assert.ok(cart.v > 1 && cart.s > 8, `v ${cart.v} s ${cart.s}`);
});

test("park rides: cells of a line, ring corners, wheel and gondola blocks", () => {
  assert.deepEqual(lineCells([0.5, 0.5], [3.5, 0.5]), [[0, 0], [1, 0], [2, 0], [3, 0]]);
  assert.deepEqual(ringVertices(10, 4).map(v => v.map(c => Math.round(c))), [[0, -10], [10, 0], [0, 10], [-10, 0]]);
  const wheel = wheelBlocks(WHEEL.radius);
  assert.ok(wheel.some(b => b[3] === ID.fairy_warm) && wheel.some(b => b[3] === ID.fairy_red), "lit rim");
  assert.ok(wheel.every(b => b[2] >= -3 && b[2] <= 3), "axle runs z -3..3");
  assert.ok(Math.max(...wheel.map(b => b[1])) >= WHEEL.radius - 1, "rim reaches the top");
  assert.ok(gondolaBlocks("red").some(b => b[1] === 5) && carBlocks("teal").some(b => b[3] === ID.driver_console), "hanger and console");
  assert.ok(carouselBlocks().filter(b => b[1] === 0).length > 100, "turning floor");
});

test("park rides: a gondola hangs level under its corner of the wheel, bottom floor level with the platform", () => {
  const hub = {x: 100, y: WHEEL.y, z: 50, radius: WHEEL.radius}, wheel = {quat: [0, 0, 0, 1]}, g = new GondolaController(wheel, 0, 8, hub);
  const at0 = g.pivot(0);
  assert.ok(Math.abs(at0[1] - 1) < 1e-9 && Math.abs(at0[0] - 99.5) < 1e-9, `bottom gondola ${at0}`); // floor layer y = 1, the same as the platform
  const q = [0, 0, Math.sin(Math.PI / 4), Math.cos(Math.PI / 4)]; // the wheel turned a quarter turn
  assert.ok(Math.abs(wheelAngle(q) - Math.PI / 2) < 1e-9);
  const at90 = g.pivot(wheelAngle(q));
  assert.ok(Math.abs(at90[0] - (100 + WHEEL.radius - 0.5)) < 1e-9, "the bottom corner is now on the right");
});

test("bumper cars: drive, bounce off walls and each other", () => {
  const box = {x0: 0, x1: 20, z0: 0, z1: 20};
  let s = {x: 10, z: 10, vx: 0, vz: 0, yaw: 0};
  for (let i = 0; i < 30; i++) s = stepCar(s, {fwd: 1, turn: 0}, 1 / 60, box);
  assert.ok(s.vz < 0 && s.z < 10 && Math.hypot(s.vx, s.vz) <= CAR.top + 1e-9, "drives north within the top speed");
  for (let i = 0; i < 600; i++) s = stepCar(s, {fwd: 1, turn: 0}, 1 / 60, box);
  assert.ok(s.z >= CAR.radius - 1e-9 && s.z <= 20, "stays inside the wall");
  const a = {x: 0, z: 0, vx: 4, vz: 0}, b = {x: 3, z: 0, vx: 0, vz: 0};
  assert.ok(bumpCars(a, b) > 0 && b.vx > a.vx && Math.hypot(a.x - b.x, a.z - b.z) >= CAR.radius * 2 - 1e-9, "a bump pushes them apart and hands on the speed");
  assert.equal(bumpCars({x: 0, z: 0, vx: 0, vz: 0}, {x: 20, z: 0, vx: 0, vz: 0}), 0);
});

test("fairground games: rings, boards, moles and prizes", () => {
  assert.deepEqual(prizeFor("rings", 4), ["toy_blocks", 1]); assert.equal(prizeFor("mole", 2), null); assert.deepEqual(prizeFor("gallery", 11), ["toy_bear", 1]);
  assert.deepEqual(ringLanding([0, 2, 0], [0, -0.5, -1], 1), [0, -2]); assert.equal(ringLanding([0, 2, 0], [0, 0.5, -1], 1), null);
  assert.equal(ringHit([5.1, 2.0], [[5.5, 1], [5.5, 2], [5.5, 3]]), 1); assert.equal(ringHit([8, 2], [[5.5, 1]]), -1);
  assert.equal(boardCentre(0, 2, 0, 8), 0); assert.equal(boardCentre(5, 2, 0, 8), 6); assert.equal(boardCentre(0, 2, 0.25, 8), 4); assert.equal(boardCentre(0, 2, 0.5, 8), 8);
  for (let t = 0; t < 100; t += 0.37) { const c = boardCentre(t, 3.1, 0.3, 7); assert.ok(c >= 0 && c <= 7); }
  assert.equal(stepMoles([{until: 0}, {until: 0}, {until: 0}], 5, 4.9, 0.5), 1); assert.equal(stepMoles([{until: 9}], 5, 4, 0.5), -1); assert.equal(stepMoles([{until: 0}], 1, 2, 0.5), -1);
});

test("park plan: the ground blends back, posts stand under the track and never under a lower part of it", () => {
  assert.equal(squareTarget(0, 0, 50)(10, 10, 60), 50); assert.equal(squareTarget(0, 0, 50)(HALF + BLEND, 0, 60), null);
  const track = coasterTrack([0, 0, 0]), posts = supportsOf(track, 0);
  assert.ok(posts.length > 15, `${posts.length} posts`);
  for (const [x, z, top] of posts) {
    assert.ok(top >= 2);
    const lower = track.P.some(q => Math.hypot(q[0] - (x + 0.5), q[2] - (z + 0.5)) < 0.6 && q[1] < top - 0.5);
    assert.ok(!lower, `post ${x},${z} would pierce a lower part of the track`);
  }
  const postWorld = {getBlock: (x, y, z) => { const q = posts.find(p => p[0] === x && p[1] === z); return !q || y < 1 || y > q[2] + 1 ? 0 : y <= q[2] ? ID.oak_log : q[3] ? ID.oak_planks_slab : 0; }};
  assert.equal(blocksInTrack(postWorld, track).size, 0, "no post, cap or footing stands inside the rails, ties or the cart's room");
  assert.ok(posts.some(p => p[3]) && posts.some(p => !p[3]), "some posts end in a half block cap and some in a full block");
  const plan = planThemePark({}, {x: 0, z: 0, L: 40});
  assert.ok(plan.parts.length > 8 && plan.park.origin[1] === 40 && STALLS.length === 3);
});

test("park generation: a forced park draws its gate, fence, walks and wheel legs into the columns", () => {
  const terrain = createTerrain("penguin"), extras = [{kind: "themepark", x: 0, z: 0}], L = Math.max(0, terrain.surfaceY(0, 0));
  const cols = new Map(), col = (cx, cz) => { const k = `${cx},${cz}`; if (!cols.has(k)) cols.set(k, terrain.generateColumn(cx, cz, extras)); return cols.get(k); };
  const at = (x, y, z) => { const c = col(Math.floor(x / CS), Math.floor(z / CS)), b = c.blocks ?? c; return b[(y * CS + (((z % CS) + CS) % CS)) * CS + (((x % CS) + CS) % CS)]; };
  assert.equal(at(1, L, 0), ID.chalk_brick, "the plaza is a chequer of chalk and pavers"); // (x + z) odd is chalk
  assert.equal(at(0, L, 0), ID.pavers);
  assert.equal(at(-1, L, 20), ID.pavers, "the main walk");
  assert.equal(at(HALF, L + 1, 0), ID.fence, "the fence on the east side");
  assert.equal(at(0, L + 1, HALF), 0, "the gate is open");
  assert.equal(at(-6, L + 1, HALF), ID.plaster_white, "a gate tower, white at its foot"); assert.equal(at(-6, L + 3, HALF), ID.plaster_red, "and striped red");
});

/** A real Rails (runtime.js) on a fake game: a straight east-west line of `n` track cells, a rider who can look any way. */
function fakeRide(n = 14) {
  const cells = new Map();
  for (let x = 0; x < n; x++) cells.set(`${x},0,0`, ID.track_x);
  const world = {getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0, getLight: () => ({sky: 15, block: 0}),
    // the land streaming of a ride (rails/stream.js): the whole route is loaded in this fake
    lookAheadFor: () => null, setAhead() {}, routeReadyUntil: () => Infinity};
  const player = {body: {x: 5.5, y: 0.2, z: 0.5}, eye: [5.5, 1.6, 0.5], dir: [1, 0, 0], yaw: -Math.PI / 2, pitch: 0, locked: null, dead: false, sneaking: false, teleport() {}, push() {}};
  const g = {world, player, renderer: {scene: new THREE.Scene()}, sound() {}, audio: {internals: null}, say() {}, playTime: 0, timeOfDay: 0.5, sim: {set() {}}};
  const rails = new Rails(g), down = new Set(), input = {isDown: k => down.has(k), wasPressed: () => false};
  const board = x => { const at = rails.net.boardAt([x, 0, 0], [x + 0.5, 0.2, 0.5]); rails.board(at.track, at.s, player); rails.ride.cart.v = 0; return rails.ride; };
  return {rails, input, down, board, g};
}

test("riding: W pushes toward the end the view faces, so turning round turns the push round", () => {
  for (const [yaw, way] of [[0, 1], [Math.PI / 2, 1], [Math.PI, -1], [-Math.PI / 2, 1], [-Math.PI, -1]]) {
    const {rails, input, down, board} = fakeRide(), r = board(5), fwd = r.frame.t.slice(); // fwd: the way the rider boarded (east)
    r.look.yaw = yaw; down.add("forward");
    for (let i = 0; i < 30; i++) rails.update(1 / 60, {yaw: 0, pitch: 0}, input);
    const along = rails.ride.cart.heading().reduce((s, c, k) => s + c * fwd[k], 0), moved = rails.ride.cart.v;
    assert.ok(Math.abs(moved) > 1, "yaw " + yaw + " pushes: v " + moved);
    assert.equal(Math.sign(along), way, "yaw " + yaw + " should push " + (way > 0 ? "ahead" : "backward") + ", heading " + along);
  }
  const {rails, input, down, board} = fakeRide(); board(5); // looking ahead, S brakes the way it rolls
  rails.ride.cart.v = 4 * rails.ride.cart.frame.t.reduce((s, c, k) => s + c * rails.ride.frame.t[k], 0); down.add("back");
  for (let i = 0; i < 60; i++) rails.update(1 / 60, {yaw: 0, pitch: 0}, input);
  assert.ok(Math.abs(rails.ride.cart.v) < 0.01, "the hand brake stops the cart");
});

test("lookAlong: the end of the track the view faces", () => {
  assert.equal(lookAlong(0, [0, 0, -1], [0, 0, -1]), 1); assert.equal(lookAlong(Math.PI, [0, 0, -1], [0, 0, -1]), -1);
  assert.equal(lookAlong(Math.PI / 2, [0, 0, -1], [0, 0, -1]), 1); assert.equal(lookAlong(-Math.PI / 2, [0, 0, -1], [0, 0, -1]), 1);
  assert.equal(lookAlong(0.3, [0, 0, 1], [0, 0, -1]), -1); assert.equal(lookAlong(2.9, [0, 0, 1], [0, 0, -1]), 1);
});

/** A line of `n` straight cells with carts placed at x = list of [x, speed east]; stepped together with traffic. */
function trafficLine(placed, n = 24) {
  const world = fakeWorld();
  for (let x = 0; x < n; x++) world.place(x, 0, 0, "track_x");
  const net = new RailNet(world, railOf);
  const carts = placed.map(([x, v]) => { const b = net.boardAt([Math.floor(x), 0, 0], [x, 0.2, 0.5]); return new Cart({track: b.track, s: b.s, v: v * toward(b.track, 1)}); });
  const east_x = c => c.frame.p[0], speed = c => c.v * (c.frame.t[0] < 0 ? -1 : 1);
  const run = (seconds, events = []) => { for (let i = 0; i < seconds * 60; i++) { for (const c of carts) c.step(1 / 60, net); events.push(...stepTraffic(carts)); } return events; };
  return {carts, run, x: east_x, speed, net};
}

test("traffic: a cart that catches a slower one hands it speed, with a clunk, and they never overlap", () => {
  const {carts, run, x, speed} = trafficLine([[3.5, 8], [9.5, 2]]), [rear, front] = carts;
  const before = speed(rear) + speed(front), events = [];
  let minGap = Infinity, after = null;
  for (let i = 0; i < 6 * 60; i++) { run(1 / 60, events); minGap = Math.min(minGap, x(front) - x(rear)); if (events.length && !after) after = [speed(rear), speed(front)]; } // speeds right after the first impact
  assert.ok(events.length >= 1 && events.every(e => e.type === "clunk" && e.speed > 0), "an impact event: " + events.length);
  assert.ok(minGap > PHYS.cartLength - 0.05, "no overlap, closest " + minGap.toFixed(3));
  assert.ok(x(front) > x(rear), "the order of the carts is kept");
  assert.ok(after[1] > 5 && after[1] > after[0], "the front cart speeds up, the rear slows: " + after.map(v => v.toFixed(2)));
  assert.ok(after[0] + after[1] <= before && after[0] + after[1] > before - 1, "momentum is kept (rolling friction took a little on the way): " + (after[0] + after[1]).toFixed(2) + " vs " + before.toFixed(2));
});

test("traffic: carts meeting head on bounce, a cart on its own is left alone, parallel and far carts do not touch", () => {
  const {carts, run, speed} = trafficLine([[4.5, 5], [12.5, -5]]), events = []; let after = null;
  for (let i = 0; i < 6 * 60 && !after; i++) { run(1 / 60, events); if (events.length) after = [speed(carts[0]), speed(carts[1])]; }
  assert.ok(after, "a clunk");
  assert.ok(after[0] < 0 && after[1] > 0, "both turn back: " + after.map(v => v.toFixed(2)));
  const alone = trafficLine([[4.5, 5]]); assert.deepEqual(alone.run(1), []);
  const far = trafficLine([[2.5, 5], [20.5, 0]]); assert.deepEqual(far.run(0.5), [], "carts 18 blocks apart do not meet");
  const a = {frame: {p: [0, 0, 0], t: [1, 0, 0]}, track: {flags: {coaster: true}}, v: 5}, b = {frame: {p: [1, 0, 0], t: [1, 0, 0]}, track: {flags: {coaster: true}}, v: 0};
  assert.deepEqual(stepTraffic([a, b]), [], "coaster trains are left alone"); assert.equal(a.v, 5);
  const side = {frame: {p: [1, 0, 1], t: [1, 0, 0]}, track: {flags: {}, length: 1}, v: 0, refresh() {}};
  assert.deepEqual(stepTraffic([{...side, frame: {p: [0, 0, 0], t: [1, 0, 0]}, v: 5}, side]), [], "a cart on the next rail over is not hit");
});

test("traffic: coupled carts run as one train, and the coupling lets go when they come apart", () => {
  const {carts, run, speed, x} = trafficLine([[3.5, 6], [5.0, 0]]), [rear, front] = carts;
  couple(rear, front); run(3);
  assert.ok(Math.abs(speed(rear) - speed(front)) < 0.2, "same speed: " + speed(rear).toFixed(2) + " " + speed(front).toFixed(2));
  assert.ok(x(front) - x(rear) > PHYS.cartLength - 0.05 && x(front) - x(rear) < PHYS.couplerReach + 0.01, "kept within the coupler");
  uncouple(rear); assert.equal(front.coupled, null);
  const gone = trafficLine([[3.5, 0], [5.0, 0]]); couple(...gone.carts); gone.carts[1].derailed = true; stepTraffic(gone.carts);
  assert.equal(gone.carts[0].coupled, null, "a derailed partner is let go");
});

test("traffic: only carts near each other are looked at (a hash grid, not all pairs)", () => {
  assert.deepEqual(closePairs([[0, 0, 0], [1, 0, 0], [9, 0, 0]], 1.4), [[0, 1]]);
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pts = Array.from({length: 400}, () => [rnd() * 40, rnd() * 5, rnd() * 40]), brute = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (Math.hypot(...pts[i].map((v, k) => v - pts[j][k])) < 1.4) brute.push([i, j]);
  const key = p => p.join(), fast = closePairs(pts, 1.4);
  assert.deepEqual(fast.map(key).sort(), brute.map(key).sort(), "the same pairs as testing every pair");
  const big = Array.from({length: 20000}, () => [rnd() * 3000, 0, rnd() * 3000]), t0 = performance.now(); closePairs(big, 1.4);
  assert.ok(performance.now() - t0 < 500, "20000 carts in " + (performance.now() - t0).toFixed(0) + " ms");
  assert.deepEqual(collide(6, 2, 0.5), [3, 5]); assert.deepEqual(collide(4, -4, 1), [-4, 4]);
});

test("riding: a hopped-out cart stays on the rails and is boarded again, and the rider's cart is bumped by another", () => {
  const {rails, input, board, g} = fakeRide(), r = board(8), parkedCart = r.cart;
  rails.dismount();
  assert.equal(rails.parked.length, 1, "the cart stays"); assert.equal(rails.riding, false);
  const again = board(8); assert.equal(rails.parked.length, 0, "boarding takes the same cart, not a second"); assert.equal(again.cart, parkedCart);
  rails.dismount(); const x0 = parkedCart.frame.p[0];
  const mover = board(3); mover.cart.v = 8 * Math.sign(mover.cart.frame.t[0]); // east
  const heard = []; g.sound = name => heard.push(name);
  for (let i = 0; i < 6 * 60; i++) rails.update(1 / 60, {yaw: 0, pitch: 0}, input);
  assert.ok(heard.includes("rail_clunk"), "the bump is heard: " + [...new Set(heard)]);
  assert.ok(parkedCart.frame.p[0] > x0 + 0.1, "the empty cart was knocked east: " + x0 + " -> " + parkedCart.frame.p[0]);
  rails.dismount(false, true); rails.dispose();
});

test("the rider's eyes: over the cart's rim and the seat, inside the room the track keeps clear (BODY.over)", () => {
  assert.ok(EYE_HEIGHT > FLOOR + SIZE[1], `the eyes (${EYE_HEIGHT}) are over the rim (${FLOOR + SIZE[1]})`);
  assert.ok(SEAT_HEIGHT > FLOOR_TOP, "the seat is over the floor");
  assert.ok(EYE_HEIGHT <= BODY.over, `the eyes (${EYE_HEIGHT}) stay under the clearance of the track (${BODY.over}): tunnels and posts keep that room clear`);
});

test("the coaster's track mesh: steel and painted parts, finite, with normals, and the rails keep their top level with the track point", () => {
  const track = coasterTrack([0, 0, 0]), made = trackMesh(track);
  assert.ok(made.mesh.children.length >= 2, "a steel mesh and a painted one");
  for (const m of made.mesh.children) {
    const pos = m.geometry.attributes.position.array, nor = m.geometry.attributes.normal.array;
    assert.equal(pos.length, nor.length);
    assert.ok(pos.every(Number.isFinite) && nor.every(Number.isFinite), "no NaN in the geometry");
    assert.ok(m.material.userData.metal, "metalized material");
  }
  made.setBright(0.5); made.dispose();
});

console.log(`${passed} rails tests passed`);
