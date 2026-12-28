/**
 * Market village: a walled square of flat ground with three gates, a corner bastion at each corner, a flagstone square with a well and
 * market stalls in the middle, and houses along the gate streets and a ring street behind them. The ground inside the wall is levelled
 * and fades into the land outside. Houses face their street, so the fronts turn every which way round the square.
 */
import {hash3} from "../../noise.js";
import {ID} from "../../blocks.js";
import {growRect, median} from "../kit.js";
import {vocabFor} from "./vocab.js";
import {cellSet} from "./grid.js";
import {lotsAlong, MIN_HOME_DEPTH} from "./lots.js";
import {itemSpec, homeItem} from "./items.js";
import {B} from "./homes.js";
import {groundTo, pickWeighted, SURFACES} from "./pads.js";
import {target} from "./tangle.js";
import {lanePart, itemParts, walkersPart, finishPlan} from "./assemble.js";

/** Half size of the walled square (wall cells lie on the ring at this distance, Chebyshev), and the fade of the land outside it. */
const WALL = 25, FADE = 6;
/** Wall rows above the ground; rows of the gate opening; extra rows of a corner bastion. */
const WALL_ROWS = 5, GATE_ROWS = 3, BASTION_EXTRA = 3;
/** Half width of a gate. */
const GATE_HALF = 1;
/** Half size of the flagstone square, and of the ring street's distance from the centre. */
const PLAZA = 6, RING = 16;
/** Plank-and-stone details: share of wall blocks that are mossy. */
const MOSS_SHARE = 0.2;
/** Cells of clear air above the levelled ground. */
const CLEAR = 20;
/** House half widths and depths. */
const HOUSE_HW = [2, 2, 3], HOUSE_D = [4, 5, 5, 6];
/** Stalls: how many on the square. */
const STALLS = 4;

/**
 * Pure function. The cells of a straight street from a to b, one cell steps.
 *
 * @example streetCells([0, 0], [3, 0]) // [[0, 0], [1, 0], [2, 0], [3, 0]]
 */
export function streetCells(a, b) {
  const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])), dx = Math.sign(b[0] - a[0]), dz = Math.sign(b[1] - a[1]);
  return Array.from({length: n + 1}, (_, i) => [a[0] + dx * i, a[1] + dz * i]);
}

/**
 * Pure function. The loop of cells at a Chebyshev distance from a centre, in walking order from its north-west corner.
 *
 * @example ringCells([0, 0], 1).length // 8
 */
export function ringCells([cx, cz], r) {
  return [...streetCells([cx - r, cz - r], [cx + r, cz - r]), ...streetCells([cx + r, cz - r + 1], [cx + r, cz + r]), ...streetCells([cx + r - 1, cz + r], [cx - r, cz + r]), ...streetCells([cx - r, cz + r - 1], [cx - r, cz - r + 1])];
}

/** Command. Draws the wall: stone rows with merlons, a gate arch on each side but one, and a bastion at each corner. */
function drawWall(b, site, level, gates) {
  const {cx, cz, gen} = site, desert = site.palette === "desert", brick = desert ? "sandstone_brick" : "stone_brick";
  for (let z = Math.max(b.z0, cz - WALL); z <= Math.min(b.z1, cz + WALL); z++) for (let x = Math.max(b.x0, cx - WALL); x <= Math.min(b.x1, cx + WALL); x++) {
    const dx = x - cx, dz = z - cz, ring = Math.max(Math.abs(dx), Math.abs(dz));
    if (ring !== WALL && !(Math.abs(dx) >= WALL - 2 && Math.abs(dz) >= WALL - 2)) continue;
    const corner = Math.abs(dx) >= WALL - 2 && Math.abs(dz) >= WALL - 2, side = Math.abs(dx) === WALL ? (dx < 0 ? 3 : 1) : (dz < 0 ? 0 : 2);
    const gate = !corner && gates.includes(side) && (Math.abs(dx) === WALL ? Math.abs(dz) : Math.abs(dx)) <= GATE_HALF;
    const rows = corner ? WALL_ROWS + BASTION_EXTRA : WALL_ROWS;
    for (let y = level + 1; y <= level + rows; y++) {
      if (gate && y <= level + GATE_ROWS) { b.set(x, y, z, 0); continue; }
      b.set(x, y, z, B(!desert && hash3(gen.seed, x, y, z) % 100 < MOSS_SHARE * 100 ? "mossy_brick" : brick));
    }
    if ((x + z) % 2 === 0) b.set(x, level + rows + 1, z, B("stone_wall"));
    if (corner && dx === Math.sign(dx) * (WALL - 1) && dz === Math.sign(dz) * (WALL - 1)) b.set(x, level + rows + 2, z, ID.lantern);
  }
}

/**
 * Query. Plans a market village.
 *
 * @param {object} site - assemble.makeSite result
 * @returns {object} plan record
 */
export function planMarket(site) {
  const {gen, cx, cz, rnd, survey} = site, reach = WALL + 1 + FADE;
  const samples = [];
  for (let z = cz - WALL; z <= cz + WALL; z += 3) for (let x = cx - WALL; x <= cx + WALL; x += 3) samples.push(survey.h(x, z));
  const level = median(samples);
  const v = vocabFor(site.palette, {storeys: [[1, 3], [2, 3], [3, 1]], modes: [["plain", 3], ["jetty", 2]], chimney: 0.6, balcony: 0.25, stairs: 0.15, leanTo: 0.2, flowers: 0.5, spawnChance: 0.6});
  const closedSide = Math.floor(rnd() * 4), gates = [0, 1, 2, 3].filter(s => s !== closedSide);
  const laneSet = cellSet(), taken = [], streets = [];
  const put = (cells, y = level) => cells.forEach(([x, z], i) => { if (!laneSet.has(x, z)) laneSet.set(x, z, {y, stair: -1}); const n = cells[i + 1]; if (n) { const [sx, sz] = n[0] !== x ? [x, z + 1] : [x + 1, z]; if (!laneSet.has(sx, sz)) laneSet.set(sx, sz, {y, stair: -1}); } });
  const inward = [[cx, cz - WALL + 1], [cx + WALL - 1, cz], [cx, cz + WALL - 1], [cx - WALL + 1, cz]];
  const stop = [[cx, cz - PLAZA - 1], [cx + PLAZA + 1, cz], [cx, cz + PLAZA + 1], [cx - PLAZA - 1, cz]];
  for (const s of gates) { const cells = streetCells(inward[s], stop[s]); streets.push(cells); put(cells); }
  const ring = ringCells([cx, cz], RING); streets.push(ring); put(ring);
  const inner = WALL - 2, fits = r => r[0] >= cx - inner && r[2] <= cx + inner && r[1] >= cz - inner && r[3] <= cz + inner && !(r[2] >= cx - PLAZA - 1 && r[0] <= cx + PLAZA + 1 && r[3] >= cz - PLAZA - 1 && r[1] <= cz + PLAZA + 1);
  const size = t => ({hw: HOUSE_HW[Math.floor(rnd() * HOUSE_HW.length)] - (t > 0 ? 1 : 0), d: Math.max(MIN_HOME_DEPTH, HOUSE_D[Math.floor(rnd() * HOUSE_D.length)] - t)});
  const homes = streets.flatMap(cells => lotsAlong({survey, rnd, cells, laneSet, taken, fits, size, spec: sz => homeItem(rnd, sz, v), opt: {gap: 1, yard: [0, 1], maxRange: 99, dry: false, levelOf: () => level, why: site.why}}));
  const placed = (spec, x, z, rot) => ({...spec, ox: x, oz: z, rot, L: level, pad: false, margins: spec.margins ?? {l: 0, r: 0, f: 0, b: 0}});
  const well = placed(itemSpec("well", rnd, v), cx, cz - 1, 0);
  const stalls = Array.from({length: STALLS}, (_, k) => {
    const side = k % 4, rot = [2, 3, 0, 1][side], [sx, sz] = [[cx - 2, cz - PLAZA + 1], [cx + PLAZA - 1, cz - 2], [cx + 2, cz + PLAZA - 1], [cx - PLAZA + 1, cz + 2]][side];
    return placed(itemSpec("stall", rnd, v), sx, sz, rot);
  });
  const ground = {rect: [cx - reach, cz - reach, cx + reach, cz + reach], draw: b => {
    for (let z = Math.max(b.z0, cz - reach); z <= Math.min(b.z1, cz + reach); z++) for (let x = Math.max(b.x0, cx - reach); x <= Math.min(b.x1, cx + reach); x++) {
      const dx = Math.abs(x - cx), dz = Math.abs(z - cz), r = Math.max(dx, dz), plaza = r <= PLAZA;
      const top = r > WALL ? null : pickWeighted(plaza ? SURFACES.cobble : SURFACES.dirt, hash3(gen.seed, x, z, 4));
      groundTo(b, x, z, target(level, b.groundAt(x, z), r, WALL + 1, FADE), {top, clear: CLEAR});
    }
  }};
  const wall = {rect: [cx - WALL, cz - WALL, cx + WALL, cz + WALL], draw: b => drawWall(b, site, level, gates)};
  const lamps = {rect: growRect([cx - PLAZA, cz - PLAZA, cx + PLAZA, cz + PLAZA], 1), draw: b => { for (const [x, z] of [[cx - PLAZA, cz - PLAZA], [cx + PLAZA, cz - PLAZA], [cx - PLAZA, cz + PLAZA], [cx + PLAZA, cz + PLAZA]]) if (b.inside(x, z)) { b.fill(x, level + 1, z, x, level + 2, z, B("fence")); b.set(x, level + 3, z, ID.lantern); } }};
  const parts = [ground, lanePart(laneSet, {surface: "cobble", clear: CLEAR}), ...itemParts([...homes, well, ...stalls]), wall, lamps, walkersPart(ring, laneSet, 3)];
  return finishPlan(site, parts, {rect: ground.rect, houses: homes.length, radius: reach, level, layout: []});
}
