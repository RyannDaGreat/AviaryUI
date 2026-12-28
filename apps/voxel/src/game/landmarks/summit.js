/**
 * The launch ramp on the summit of the giant mountain: a plank deck that leaves the summit dais on the steepest side and steps down
 * half a block at a time to a lip over the drop, with fence rails, lanterns at the top, trestle posts down to the rock, a Glider Rack
 * (a crate that holds Hang Gliders, see glide.js and gliderrack.js) and a sign. The rack is the way a player gets a hang glider before they can make one.
 *
 * `launchPlan` works out every block as data (pure); `drawLaunchRamp` puts them in a column.
 */
import {ID} from "../blocks.js";
import {FACE_STEP, drawSignPost} from "./common.js";

/**
 * The ramp in cells. `start`: distance of the first deck cell from the summit middle (the dais edge). `flat`: deck cells level with the dais.
 * `stepCells`: after that the deck steps down half a block every this many cells. `clearance`: the deck runs on until the rock is this many blocks below it,
 * so a glider leaves over a drop and not over the slope. `minCells`: the shortest deck (a run even over a cliff). `maxCells`: the longest deck (a real limit: the plan names a finite rectangle that every column near
 * it draws; a summit with no drop within this reach gets the longest deck and the glider just flies off its end). `halfWidth`: the deck is 2 * halfWidth + 1
 * wide. `headroom`: rows cleared above the deck. `flyway`, `flywayHalf`: beyond the end of the deck, a lane this many cells long and 2 * flywayHalf + 1 wide is cleared of
 * everything standing above the rock (trail signs, flags, icicles), so nothing is in the way of the take-off.
 */
export const RAMP = {start: 3, flat: 3, stepCells: 3, clearance: 6, minCells: 9, maxCells: 64, halfWidth: 2, headroom: 5, flyway: 24, flywayHalf: 4};
/** A trestle post stands under the deck every this many cells (and under the last one). */
const POST_EVERY = 3;
/** Rack and sign stand beside the first deck cells: cell distance along the ramp and sideways from its middle (the sign is on the other side). */
const BESIDE = {along: 2, across: 3};
/** Where the ground is sampled (blocks from the summit middle) to find the steepest way down. */
const SAMPLE_DISTANCES = [8, 12, 16, 20, 24];

/**
 * Pure function. The facing (index into FACE_STEP: north, east, south, west) whose ground is lowest on average at several distances from a point.
 *
 * @param {(x: number, z: number) => number} heightAt - ground height
 * @param {number} x @param {number} z - the point
 * @param {number[]} [avoid] - facings that must not be chosen (where the trail comes up)
 * @returns {number}
 *
 * @example steepestFace((x, z) => -x, 0, 0) // 1: the ground falls toward +x, which is east
 * @example steepestFace((x, z) => -x, 0, 0, [1]) // 0: east is avoided, and north is the first of the three equal ones
 */
export function steepestFace(heightAt, x, z, avoid = []) {
  const mean = ([dx, dz]) => SAMPLE_DISTANCES.reduce((sum, d) => sum + heightAt(x + dx * d, z + dz * d), 0) / SAMPLE_DISTANCES.length;
  let best = -1, bestMean = Infinity;
  FACE_STEP.forEach((step, face) => { const m = avoid.includes(face) ? Infinity : mean(step); if (m < bestMean) { best = face; bestMean = m; } });
  if (best < 0) throw new Error("steepestFace: every facing is avoided");
  return best;
}

/**
 * Pure function. The height of deck cell `i` of the ramp: how many whole blocks below the dais row its block stands, and whether it is a slab (a bottom
 * slab is half a block lower than a full block in the same row). After the level part the surface drops half a block every `stepCells` cells.
 *
 * @example rampStep(0) // {drop: 0, slab: false}: level with the dais
 * @example rampStep(3) // {drop: 0, slab: true}: the first step down, a slab in the dais row
 * @example rampStep(6) // {drop: 1, slab: false}: a full block one row down
 * @example rampStep(9) // {drop: 1, slab: true}
 */
export function rampStep(i) {
  if (i < RAMP.flat) return {drop: 0, slab: false};
  const halves = 1 + Math.floor((i - RAMP.flat) / RAMP.stepCells); // half blocks below the dais surface
  return {drop: Math.floor(halves / 2), slab: halves % 2 === 1};
}

/**
 * Pure function. Every block of the launch ramp, from the summit middle and the facing it runs along.
 *
 * @param {number} x @param {number} z @param {number} y - summit middle and the dais row (the dais blocks are at y, people stand on y + 1)
 * @param {number} face - index into FACE_STEP
 * @param {(x: number, z: number) => number} heightAt - height of the top rock block; the deck runs on until it is RAMP.clearance above it
 * @returns {{deck: Array<[number, number, number, string]>, rails: Array<[number, number, number, string]>, clear: Array<[number, number, number]>, flyway: Array<[number, number, number, number]>, posts: Array<[number, number, number]>,
 *   rack: number[], sign: number[], signFace: number, rect: number[]}}
 *   deck/rails: [x, y, z, block key]; clear: columns [x, y, z] whose cells above y are cleared; flyway: columns [x, z, lowest y, highest y] cleared of everything past the end; posts: [x, top y, z] columns to fill down to the ground;
 *   rack and sign: [x, y, z] of the Glider Rack and the sign post; signFace: facing of the sign's front; rect: [x0, z0, x1, z1] it all lies in
 *
 * @example launchPlan(0, 0, 100, 1, () => 80).deck.length // 45: over ground 20 below, the deck is the shortest one: 9 cells long and 5 across (3 level, then 0.5 down every 3 cells)
 * @example launchPlan(0, 0, 100, 1, () => 100).deck.length // 320: on level ground nothing is ever 6 below, so it is as long as it may be: 64 cells
 * @example launchPlan(0, 0, 100, 1, () => 80).deck[0] // [3, 100, -2, "oak_planks"]: the first cell on the dais edge, one side of the deck
 */
export function launchPlan(x, z, y, face, heightAt) {
  const [ux, uz] = FACE_STEP[face], [px, pz] = [-uz, ux], hw = RAMP.halfWidth;
  const at = (s, t) => [x + s * ux + t * px, z + s * uz + t * pz];
  const deck = [], rails = [], clear = [], posts = [];
  let cells = 0;
  while (cells < RAMP.maxCells) { // one more cell until the rock under the middle of the deck is clearance below it
    const {drop} = rampStep(cells), [mx, mz] = at(RAMP.start + cells, 0);
    cells++;
    if (cells >= RAMP.minCells && y - drop - heightAt(mx, mz) >= RAMP.clearance) break;
  }
  for (let i = 0; i < cells; i++) {
    const {drop, slab} = rampStep(i), row = y - drop, s = RAMP.start + i;
    for (let t = -hw; t <= hw; t++) {
      const [cx, cz] = at(s, t), edge = Math.abs(t) === hw;
      clear.push([cx, row, cz]);
      deck.push([cx, row, cz, slab && !edge ? "oak_planks_slab" : "oak_planks"]);
      if (edge) rails.push([cx, row + 1, cz, "fence"]);
      if (edge && i === RAMP.flat - 1) rails.push([cx, row + 2, cz, "lantern"]);
      if ((i % POST_EVERY === 0 || i === cells - 1) && (edge || t === 0)) posts.push([cx, row - 1, cz]);
    }
  }
  const flyway = [], endRow = y - rampStep(cells - 1).drop;
  for (let s = RAMP.start + cells; s < RAMP.start + cells + RAMP.flyway; s++) {
    for (let t = -RAMP.flywayHalf; t <= RAMP.flywayHalf; t++) { const [cx, cz] = at(s, t); flyway.push([cx, cz, Math.floor(heightAt(cx, cz)) + 1, endRow + RAMP.headroom]); }
  }
  const [rx, rz] = at(RAMP.start + BESIDE.along, -BESIDE.across), [sx, sz] = at(RAMP.start + BESIDE.along, BESIDE.across);
  const xs = deck.map(c => c[0]).concat(flyway.map(c => c[0]), rx, sx), zs = deck.map(c => c[2]).concat(flyway.map(c => c[1]), rz, sz);
  return {deck, rails, clear, flyway, posts, rack: [rx, y + 1, rz], sign: [sx, y + 1, sz], signFace: (face + 2) % 4,
    rect: [Math.min(...xs) - 1, Math.min(...zs) - 1, Math.max(...xs) + 1, Math.max(...zs) + 1]};
}

/**
 * Command. Draws the launch ramp into a column: clears the way, lays the deck, rails and lanterns, stands trestle posts from under the deck down to the
 * rock, and sets the Glider Rack and the sign on summit stone.
 *
 * @param {object} b - column builder (structures/kit.js)
 * @param {ReturnType<typeof launchPlan>} plan
 * @param {number} y - the dais row
 */
export function drawLaunchRamp(b, plan, y) {
  b.groundAt(b.x0, b.z0); // read the rock height of the whole column before anything is built on it
  for (const [x, row, z] of plan.clear) b.fill(x, row + 1, z, x, row + RAMP.headroom, z, 0, id => id !== 0);
  for (const [x, z, low, high] of plan.flyway) if (low <= high) b.fill(x, low, z, x, high, z, 0, id => id !== 0); // b.fill takes its corners in any order: only a real range
  for (const [x, row, z, key] of plan.deck) b.set(x, row, z, ID[key]);
  for (const [x, row, z, key] of plan.rails) b.set(x, row, z, ID[key]);
  for (const [x, top, z] of plan.posts) { // b.fill takes its corners in any order, so a post is only filled when the rock is below it
    if (b.inside(x, z) && b.groundAt(x, z) < top) b.fill(x, b.groundAt(x, z) + 1, z, x, top, z, ID.pine_log);
  }
  for (const [x, , z] of [plan.rack, plan.sign]) { b.set(x, y, z, ID.polished); b.fill(x, y + 1, z, x, y + RAMP.headroom, z, 0, id => id !== 0); }
  const [rx, ry, rz] = plan.rack, [sx, sy, sz] = plan.sign;
  b.set(rx, ry, rz, ID.glider_rack);
  drawSignPost(b, sx, sy, sz, plan.signFace, "LAUNCH RAMP\nRIGHT CLICK WITH A\nHANG GLIDER, THEN RUN", "sign", 6.2, 2.5);
}
