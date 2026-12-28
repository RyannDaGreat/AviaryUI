// Walking through the Lantern City revolving door without a browser: the real MultiBlocks (multiblock/manager.js, spinning wings and push-out) and the real
// physics (physics.js moveBody) on a small world: a floor, a wall with the door in it. A body holds W (walks straight) from 3.5 blocks outside, or inside,
// and must come out the other side. Cases: both directions, start offsets across the door (0 to 0.5 blocks off centre), wing angle at the start (a quarter
// turn in steps), walking and sprinting, all four facings, three frame rates. The door starts at its idle spin and speeds up when the body comes near, as in the game.
// Run (from apps/voxel): node tests/revolving_door.mjs      Add -v to print every case.
import assert from "node:assert/strict";
import {ID} from "../src/game/blocks.js";
import {moveBody} from "../src/game/physics.js";
import {PLAYER} from "../src/game/player.js";
import {MultiBlocks} from "../src/game/multiblock/manager.js";
import {KINDS, partsOf, multiblockInfo} from "../src/game/multiblock/define.js";
import {anchorOfPart, cellOfPart} from "../src/game/multiblock/geometry.js";

const VERBOSE = process.argv.includes("-v"), TRACE = process.argv.includes("--trace"); // --trace: print the body and the wing angle every 0.1 s
const FLOOR = 40;            // the floor's top face (stone fills y < FLOOR)
const REACH = 6;             // the world spans this many cells around the door centre, each way
const WALL_TOP = 6;          // the wall is this many cells tall
const START_DIST = 3.5;      // blocks from the door centre where the body starts
const DONE_DIST = 2.2;       // the body counts as through when its centre is this far past the centre on the other side (door half depth 1.5 + body half width 0.3 + margin)
const MAX_TIME = 6;          // seconds; slower is a fail
const STALL_SPEED = 0.3;     // blocks per second under which the body counts as standing still
const MAX_STALL = 2.5;       // seconds of standing still that fail a case (the player would call it stuck)
const SETTLE_TIME = 0.5;     // seconds the body stands before it walks (it lands on the floor)
const FLOOR_SLACK = 0.5;     // a body this far under or over the floor level (a step is 0.6 high, the door has none) left the floor
const LANE = 1.5;            // half width (blocks) of the lane the body must end in
const QUARTER = Math.PI / 2;
const ANGLE_STEPS = 8;       // wing angles tried over one quarter turn
const OFFSETS = [0, 0.25, 0.5, -0.5]; // blocks off the door's centre line (across)
const FPS = [60, 30, 20];
/** World direction (x, z) of local +across and of local +deep (toward the inside) for each facing. */
const ACROSS = [[1, 0], [0, 1], [-1, 0], [0, -1]], DEEP = [[0, 1], [-1, 0], [0, -1], [1, 0]];

/** Pure function (builds fresh objects). A flat floor with a wall across it and the door's cells in the middle row; the door's local frame is (a across, b deep) cells from its centre cell. */
function makeWorld(facing) {
  const kind = KINDS.get("door_revolving"), cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const centre = [100, FLOOR, 100];
  const anchor = anchorOfPart(centre, facing, [1, 0, 1]);
  const cell = (a, b, y) => { const [x, , z] = cellOfPart(anchor, facing, [1 + a, 0, 1 + b]); return [x, FLOOR + y, z]; };
  for (let a = -REACH; a <= REACH; a++) for (let b = -REACH; b <= REACH; b++) {
    const [fx, , fz] = cell(a, b, 0);
    for (let y = FLOOR - 3; y < FLOOR; y++) cells.set(key(fx, y, fz), ID.stone);
    if (b === 0 && Math.abs(a) >= 2) for (let y = 0; y < WALL_TOP; y++) cells.set(key(...cell(a, b, y)), ID.stone);
    if (b === 0 && Math.abs(a) <= 1) for (let y = 3; y < WALL_TOP; y++) cells.set(key(...cell(a, b, y)), ID.stone); // the wall above the door
  }
  for (const [x, y, z, id] of partsOf(kind, anchor[0], anchor[1], anchor[2], facing)) cells.set(key(x, y, z), id);
  const world = {getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? 0, on() {}, columns: new Map()};
  return {world, kind, anchor, centre: cell(0, 0, 0)};
}

/** Command. A MultiBlocks over a stub game with no renderer, holding the door as a revolving special. */
function makeDoor(facing) {
  const w = makeWorld(facing), body = {x: 0, y: FLOOR, z: 0, w: PLAYER.width, h: PLAYER.height, vx: 0, vy: 0, vz: 0, onGround: false};
  const renderer = {scene: {add() {}}, blendMeshes: new Set(), opaqueMaterial: null, blendMaterial: null};
  const mb = new MultiBlocks({world: w.world, renderer, player: {body}, mobs: {list: []}, net: {isClient: false}});
  const first = w.kind.parts.findIndex(p => p.i === 0 && p.j === 0 && p.m === 0);
  mb.addSpecial(w.kind, w.anchor, multiblockInfo(w.kind.ids[0][facing][first]));
  return {...w, mb, body, special: mb.specials.values().next().value, facing};
}

/** Pure function. World (x, z) of local (a across, b deep) in blocks from the door's centre. @example toWorld({centre: [10, 0, 20], facing: 0}, 1, 2) // [11.5, 22.5] */
const toWorld = (d, a, b) => [d.centre[0] + 0.5 + ACROSS[d.facing][0] * a + DEEP[d.facing][0] * b, d.centre[2] + 0.5 + ACROSS[d.facing][1] * a + DEEP[d.facing][1] * b];

/** Pure function. Local (a, b) of a world (x, z): the inverse of toWorld. @example toLocal({centre: [10, 0, 20], facing: 0}, 11.5, 22.5) // [1, 2] */
const toLocal = (d, x, z) => {
  const dx = x - d.centre[0] - 0.5, dz = z - d.centre[2] - 0.5;
  return [dx * ACROSS[d.facing][0] + dz * ACROSS[d.facing][1], dx * DEEP[d.facing][0] + dz * DEEP[d.facing][1]];
};

/**
 * Command. Runs one walk: the body starts START_DIST from the centre at local offset `offset`, waits until it stands, then holds W toward the far side.
 * The step order is the game's: the door manager first (spin, push), then the player's move (acceleration, gravity, moveBody, a blocked axis stops).
 *
 * @param {{facing: number, dir: number, offset: number, angle: number, speed: number, fps: number}} c - dir +1 walks in (outside to inside), -1 walks out
 * @returns {{ok: boolean, time: number, stall: number, why: string, back: number, side: number}} time to pass (s); longest stand-still (s); how far back (blocks)
 *   it was pushed from its farthest point; the largest |a| reached inside the drum
 */
function walk(c) {
  const d = makeDoor(c.facing), {body, mb} = d, dt = 1 / c.fps;
  const [x, z] = toWorld(d, c.offset, -c.dir * START_DIST);
  Object.assign(body, {x, z, y: FLOOR + 0.001});
  d.special.angle = c.angle;
  const wishX = DEEP[c.facing][0] * c.dir * c.speed, wishZ = DEEP[c.facing][1] * c.dir * c.speed;
  let t = 0, stall = 0, longest = 0, best = -Infinity, back = 0, side = 0, prev = [x, z];
  for (let i = 0; i < Math.ceil((MAX_TIME + SETTLE_TIME) / dt); i++, t += dt) {
    mb.update(dt);
    const walking = t >= SETTLE_TIME, step = (body.onGround ? PLAYER.groundAccel : PLAYER.airAccel) * dt;
    const approach = (v, target) => v + Math.max(-step, Math.min(step, target - v));
    body.vx = approach(body.vx, walking ? wishX : 0); body.vz = approach(body.vz, walking ? wishZ : 0);
    body.vy = Math.max(body.vy - PLAYER.gravity * dt, -PLAYER.terminalFall);
    moveBody(d.world, body, body.vx * dt, body.vy * dt, body.vz * dt, {step: PLAYER.stepHeight});
    if (body.hitX) body.vx = 0;
    if (body.hitZ) body.vz = 0;
    if (!walking) { prev = [body.x, body.z]; continue; }
    const [a, b] = toLocal(d, body.x, body.z), along = b * c.dir, time = t - SETTLE_TIME;
    if (Math.abs(b) < 1.5) side = Math.max(side, Math.abs(a));
    best = Math.max(best, along); back = Math.max(back, best - along);
    stall = Math.hypot(body.x - prev[0], body.z - prev[1]) / dt < STALL_SPEED ? stall + dt : 0; longest = Math.max(longest, stall);
    prev = [body.x, body.z];
    if (TRACE && i % Math.round(c.fps / 10) === 0) console.log(`t ${time.toFixed(2)} a ${a.toFixed(2)} b ${b.toFixed(2)} y ${(body.y - FLOOR).toFixed(2)} v ${body.vx.toFixed(1)},${body.vz.toFixed(1)} wing ${(d.special.angle * 180 / Math.PI % 90).toFixed(0)} deg`);
    const out = why => ({ok: false, time, stall: longest, why, back, side});
    if (Math.abs(body.y - FLOOR) > FLOOR_SLACK) return out(`left the floor level (y ${(body.y - FLOOR).toFixed(2)})`);
    if (along >= DONE_DIST) return longest > MAX_STALL ? out(`stood still ${longest.toFixed(1)} s`) : Math.abs(a) > LANE ? out(`ended off the lane (a ${a.toFixed(2)})`) : {ok: true, time, stall: longest, why: "", back, side};
  }
  const [a, b] = toLocal(d, body.x, body.z);
  return {ok: false, time: Infinity, stall: longest, why: `stuck at a ${a.toFixed(2)}, b ${b.toFixed(2)} after ${MAX_TIME} s`, back, side};
}

/** Pure function. `n` angles over one quarter turn (the wings are a cross). @example angles(2) // [0, Math.PI / 4] */
const angles = n => Array.from({length: n}, (_, k) => k * QUARTER / n);
/** Pure function. Every combination of the lists as a case. @example grid([0], [1], [0], [0], [4.4], [60]) // [{facing: 0, dir: 1, offset: 0, angle: 0, speed: 4.4, fps: 60}] */
const grid = (facings, dirs, offsets, angs, speeds, fps) => facings.flatMap(facing => dirs.flatMap(dir => offsets.flatMap(offset => angs.flatMap(angle => speeds.flatMap(speed => fps.map(f => ({facing, dir, offset, angle, speed, fps: f})))))));

const cases = [
  ...grid([0], [1, -1], OFFSETS, angles(ANGLE_STEPS), [PLAYER.walk], FPS),
  ...grid([0], [1, -1], [0, 0.5], angles(4), [PLAYER.sprint], [60]),
  ...grid([1, 2, 3], [1, -1], [0, 0.5], angles(4), [PLAYER.walk], [60]),
];
const LIMIT = Number(process.env.LIMIT ?? Infinity); // dev: LIMIT=3 runs only the first three cases
const results = cases.slice(0, LIMIT).map(c => ({c, r: walk(c)}));
const fails = results.filter(({r}) => !r.ok), passed = results.filter(({r}) => r.ok);
const label = ({c}) => `facing ${c.facing} ${c.dir > 0 ? "in " : "out"} off ${c.offset.toFixed(2).padStart(5)} angle ${(c.angle * 180 / Math.PI).toFixed(0).padStart(2)} ${c.speed === PLAYER.walk ? "walk  " : "sprint"} ${c.fps}fps`;
if (VERBOSE) for (const x of results) console.log(x.r.ok ? "ok  " : "FAIL", label(x), `time ${x.r.time.toFixed(2)} s stall ${x.r.stall.toFixed(2)} s back ${x.r.back.toFixed(2)} side ${x.r.side.toFixed(2)} ${x.r.why}`);
else for (const x of fails) console.log("FAIL", label(x), x.r.why);
const top = (list, f) => Math.max(...list.map(f)).toFixed(2);
for (const dir of [1, -1]) {
  const part = passed.filter(({c}) => c.dir === dir);
  console.log(`${dir > 0 ? "outside to inside" : "inside to outside"}: ${part.length} passed, time min ${Math.min(...part.map(x => x.r.time)).toFixed(2)} max ${top(part, x => x.r.time)} s, longest stand-still ${top(part, x => x.r.stall)} s, pushed back at most ${top(part, x => x.r.back)} blocks`);
}
console.log(`${passed.length} of ${results.length} walks through the revolving door passed`);
assert.equal(fails.length, 0, `${fails.length} walks failed`);
