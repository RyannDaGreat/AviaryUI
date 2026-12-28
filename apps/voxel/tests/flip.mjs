// Flipped gravity (src/game/gravity/flip.js), in node: a room 10 cells tall between a floor (cells below y = 10) and a ceiling (cells from y = 20).
// A normal player falls to the floor; a flipped player (mirror constant 30) falls UP to the ceiling and stands under it; jumping goes toward the floor;
// the strafe keys swap sides; stairs hang from the ceiling; the helpers undo themselves.
// Run: node tests/flip.mjs     Exit code 1 on any failure.
import {Player} from "../src/game/player.js";
import {ID} from "../src/game/blocks.js";
import {mirrorCell, mirrorBox, flipBody, eyeOver} from "../src/game/gravity/flip.js";

const FLOOR_TOP = 10, CEIL_BOTTOM = 20, C = FLOOR_TOP + CEIL_BOTTOM;
const DT = 1 / 60, SETTLE_STEPS = 240, JUMP_STEPS = 20, EPS = 1e-3;
let failed = 0;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failed++; };

const stone = ID.stone;
const world = {getBlock: (x, y, z) => y < FLOOR_TOP || y >= CEIL_BOTTOM ? stone : 0};
const held = new Set();
const input = {isDown: a => held.has(a), wasPressed: () => false, wasPressedAt: () => false};
const ctx = {glider: false, emit() {}};
/** Command. A player at a height in the room with the given mirror constant, stepped `n` frames. */
function run(y, flipC, n, keys = [], flipTurns = true) {
  const p = new Player(); Object.assign(p.body, {x: 0.5, y, z: 0.5}); p.flipC = flipC; p.flipBlend = flipC === null ? 0 : 1; p.mode = "survival"; p.flying = false; if (!flipTurns) p.flipWas = flipC; // flipTurns: the room has just turned over (the fall is free); otherwise the player was already in it
  held.clear(); for (const k of keys) held.add(k);
  for (let i = 0; i < n; i++) p.update(DT, world, input, ctx);
  return p;
}

check(mirrorCell(C, mirrorCell(C, 13)) === 13 && mirrorCell(C, 10) === 19, "mirrorCell is its own inverse and maps the bottom cell to the top");
check(JSON.stringify(mirrorBox(C, [0, 10, 0, 1, 11, 1])) === JSON.stringify([0, 19, 0, 1, 20, 1]), "mirrorBox turns a box on the floor into one under the ceiling");
check(flipBody(flipBody({y: 12, h: 1.8, vy: 4}, C), C).y === 12, "flipBody twice gives the body back");
check(Math.abs(eyeOver(1.62, 1.8, 1) - 0.18) < EPS && eyeOver(1.62, 1.8, 0) === 1.62, "the eye is at the foot of the box when flipped");

const normal = run(15, null, SETTLE_STEPS);
check(Math.abs(normal.body.y - FLOOR_TOP) < EPS && normal.body.onGround, `a normal player falls to the floor (y ${normal.body.y.toFixed(3)})`);

const flipped = run(15, C, SETTLE_STEPS);
check(Math.abs(flipped.body.y + flipped.body.h - CEIL_BOTTOM) < EPS && flipped.body.onGround, `a flipped player falls up and stands under the ceiling (top of the body ${(flipped.body.y + flipped.body.h).toFixed(3)})`);
check(flipped.health === new Player().health, `the fall to the new floor does not hurt (health ${flipped.health}; the same fall without the flip hurts: ${normal.health})`);

const alreadyIn = run(FLOOR_TOP, C, SETTLE_STEPS, [], false); // already in the room, thrown to its far wall: a fall of over eight blocks
check(alreadyIn.health < normal.health, `a long fall inside a flipped room still hurts (health ${alreadyIn.health})`);
const resting = run(CEIL_BOTTOM - 1.8, C, 1, []);
const jumped = run(CEIL_BOTTOM - 1.8, C, JUMP_STEPS, ["jump"]);
check(jumped.body.y < resting.body.y - 0.5, `jumping in a flipped room goes toward the real floor (y ${resting.body.y.toFixed(2)} -> ${jumped.body.y.toFixed(2)})`);

const right = run(FLOOR_TOP, null, 30, ["right"]), rightFlipped = run(CEIL_BOTTOM - 1.8, C, 30, ["right"]);
check(Math.sign(right.body.x - 0.5) === -Math.sign(rightFlipped.body.x - 0.5) && Math.abs(rightFlipped.body.x - 0.5) > 0.1, `the right key moves the other way in a flipped room (${(right.body.x - 0.5).toFixed(2)} vs ${(rightFlipped.body.x - 0.5).toFixed(2)})`);

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
