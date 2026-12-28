// At any gravity the player can still navigate: a standing jump clears 1.25 blocks, and a running jump crosses a 2 block gap.
// The extra pull still shows: the jump is shorter in the air and the fall is faster than at normal gravity.
// Run: node tests/jump_clearance.mjs
import assert from "node:assert/strict";
import {Player, PLAYER} from "../src/game/player.js";
import {ID} from "../src/game/blocks.js";
import {CUBE_WORLDS} from "../src/game/space/worlds.js";

const DT = 1 / 60;
const FLOOR_Y = 40;
const CLEAR_HEIGHT = 1.25; // the brief: a full block plus a margin
const CLEAR_GAP = 2;
/** Gravity scales to test: every world's own, the normal one, and extreme ones that no world makes yet (no upper limit may trap the player). */
const SCALES = [...new Set([1, ...CUBE_WORLDS.map(w => w.gravity ?? 1), 2, 3, 5, 10, 50])].sort((a, b) => a - b);
const NATURAL = new Set(CUBE_WORLDS.map(w => w.gravity ?? 1).concat(1));

/** Query. A flat stone world at y 40 whose cells for which `solid(x, y, z)` is true are stone too. Forward is -z. */
const makeWorld = (scale, solid = () => false) => ({getBlock: (x, y, z) => (y < FLOOR_Y || solid(x, y, z) ? ID.stone : 0), minY: -64, terrain: {gravityScale: scale}});
const makeInput = down => ({isDown: a => down().includes(a), wasPressed: () => false});
const ctx = {glider: false, emit: () => {}};

/** Command (allocates). Runs a player at (0.5, 41, z0) until `done`; `keys(p)` gives the keys held; returns the player and the highest y reached. */
function run(world, z0, keys, seconds) {
  const p = new Player(); p.mode = "creative"; p.teleport(0.5, FLOOR_Y, z0);
  const input = makeInput(() => keys(p));
  let top = p.body.y;
  for (let i = 0; i < Math.round(seconds / DT); i++) { p.update(DT, world, input, ctx); top = Math.max(top, p.body.y); }
  return {p, top};
}

/** Command. Standing jump height in blocks (jump held for one frame's worth of take-off, nothing else). */
const standingHeight = scale => { const {top} = run(makeWorld(scale), 0.5, () => ["jump"], 1.5); return top - FLOOR_Y; };

/** Command. Whether a sprinting jump (jump pressed at the last moment, center `EDGE_GRACE` past the lip) lands on the far side of a gap of `gap` blocks. Runs along -z. */
const EDGE_GRACE = 0.25; // the body stays supported until its center is 0.3 past the lip; jump a little before that
function crossesGap(scale, gap) {
  const lipZ = -10, far = lipZ - gap;
  const world = makeWorld(scale, () => false);
  world.getBlock = (x, y, z) => (y < FLOOR_Y && (z >= lipZ || z < far) ? ID.stone : 0); // floor with a hole between lipZ and far
  const {p} = run(world, 0.5, p => ["forward", "sprint", ...(p.body.z <= lipZ + EDGE_GRACE ? ["jump"] : [])], 6);
  return p.body.z < far && p.body.y >= FLOOR_Y - 0.01;
}
/** Command. The widest gap in whole tenths of a block a sprinting jump crosses. */
function maxGap(scale) { let g = 0; while (g < 12 && crossesGap(scale, g + 0.1)) g += 0.1; return +g.toFixed(1); }

/** Command. Whether a standing jump (forward held) gets the player up onto a one block step directly ahead. */
function climbsStep(scale) {
  const world = makeWorld(scale, (x, y, z) => y === FLOOR_Y && z <= -1);
  const {p} = run(world, 0.5, () => ["forward", "jump"], 2);
  return p.body.y >= FLOOR_Y + 1 - 0.01;
}

/** Command. Speed (blocks/s) a fall of 10 blocks lands with. */
function landingSpeed(scale) {
  const world = makeWorld(scale), p = new Player(); p.mode = "creative"; p.teleport(0.5, FLOOR_Y + 10, 0.5);
  const input = makeInput(() => []); let vy = 0;
  for (let i = 0; i < 600 && !p.body.onGround; i++) { vy = p.body.vy; p.update(DT, world, input, ctx); }
  return -vy;
}

let failures = 0;
const rows = [];
for (const s of SCALES) {
  const h = standingHeight(s), gap = maxGap(s), step = climbsStep(s), v = landingSpeed(s);
  rows.push({s, h, gap, step, v});
  const problems = [];
  if (h < CLEAR_HEIGHT - 0.02) problems.push(`height ${h.toFixed(2)} < ${CLEAR_HEIGHT}`);
  if (gap < CLEAR_GAP) problems.push(`gap ${gap} < ${CLEAR_GAP}`);
  if (!step) problems.push("cannot climb a one block step");
  console.log(`${problems.length ? "FAIL" : "ok  "} gravity x${s}${NATURAL.has(s) ? "" : " (probe)"}: standing jump ${h.toFixed(2)} blocks, widest sprint gap ${gap}, one block step ${step ? "yes" : "NO"}, 10 block fall lands at ${v.toFixed(1)} b/s${problems.length ? "  <- " + problems.join("; ") : ""}`);
  failures += problems.length ? 1 : 0;
}
// the feel: more gravity never makes the landing slower, and a world with less gravity is unchanged (jump height at x1 and below follows v^2 / 2g)
const at = s => rows.find(r => r.s === s);
for (const r of rows) {
  if (r.s <= 1) assert.ok(Math.abs(r.h - PLAYER.jump ** 2 / (2 * PLAYER.gravity * r.s)) < 0.05, `x${r.s}: jump height unchanged at or under normal gravity, got ${r.h}`);
  else { assert.ok(r.v > at(1).v, `x${r.s}: faster fall than at normal gravity`); if (NATURAL.has(r.s)) assert.ok(r.h <= at(1).h + 0.02, `x${r.s}: not higher than the normal jump`); }
}
if (failures) { console.log(`FAILED: ${failures} of ${rows.length} gravities`); process.exit(1); }
console.log("ok jump clearance at every gravity");
