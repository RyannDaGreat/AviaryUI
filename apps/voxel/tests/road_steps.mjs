// Roads can be walked without jumping: along every generated road between towns, two paved cells that touch never differ by more than the walking step-up
// (physics.js STEP_UP) at the edge they share. A slab is half a block high, a stair is half a block at its low end and a full block at its high end.
// The grade reaches GRADE_REACH cells, so a rise steeper than that is left a cliff. A step is counted apart (and not failed) when the grade with a much longer reach
// (IDEAL_REACH) differs from the real one at either cell: the reach cut a ramp short there. Every other step must be 0: it would be the road not built as graded.
// Run: node apps/voxel/tests/road_steps.mjs [seeds]   Exit code 1 when a check fails.
import {blocks} from "../src/game/blocks.js";
import {createTerrain} from "../src/game/terrain.js";
import {planAt, plansOverlapping, NATURAL} from "../src/game/structures.js";
import {GenWorld} from "../src/game/genworld.js";
import {isSeeThroughId} from "../src/game/footing.js";
import {segmentDistance, ROAD_HALF, gradeAround} from "../src/game/structures/roads.js";
import {gradeLevels, NO_ROAD, GRADE_REACH} from "../src/game/structures/roadgrade.js";
import {STEP_UP} from "../src/game/physics.js";

const SEEDS = process.argv[2] ? process.argv[2].split(",") : ["penguin", "meadow", "fjord"];
/** Town cells scanned around the origin. */
const CELL_RADIUS = 5;
/** How far above the natural ground the scan for the road surface starts: a road raised by its grade (two half blocks a cell, GRADE_REACH cells, so up to GRADE_REACH blocks) and the slab and plants over it; it keeps out of the sky islands above. */
const SCAN_ABOVE = GRADE_REACH + 4;
/** The blocks a road is paved with (structures/roads.js): a cell of the strip that holds anything else (a bridge, a mine yard, a pond) is not walked as road. */
const ROAD_BLOCK = /^(rubble_brick|gravel|stone_brick)(_slab|_stair_[nesw])?$/;
/**
 * The share of touching road pairs that may still need a jump off the cliffs. Not zero: a few places are not graded as drawn (a shore cell that is dry but
 * lower than the grade's land line, a ravine floor), about 0.2% of the pairs. Before the grade, 36% of the pairs needed a jump.
 */
const MAX_STRAY_SHARE = 0.005;
/** The reach of the grade the real one is compared with: far enough that it is the grade of an unlimited reach for every ramp the planner leaves. */
const IDEAL_REACH = 64;
/** Sides of a block (the stair `_n` has its high back to the north). */
const SIDE_E = 1, SIDE_S = 2, SIDE_W = 3, SIDE_N = 0;

/**
 * Pure function. Height of a block's top at one side (SIDE_*), in blocks above the block's own y. A stair is its low half at the back and the sides.
 *
 * @example sideHeight("rubble_brick_slab", SIDE_N) // 0.5
 * @example sideHeight("rubble_brick_stair_n", SIDE_N) // 1 (the high back of the stair faces north)
 * @example sideHeight("rubble_brick_stair_n", SIDE_S) // 0.5
 * @example sideHeight("gravel", SIDE_E) // 1
 */
function sideHeight(key, side) {
  if (/_slab$/.test(key)) return 0.5;
  const stair = key.match(/_stair_([nesw])$/);
  return stair ? (side === "nesw".indexOf(stair[1]) ? 1 : 0.5) : 1;
}

/** Pure function. Height of the top of a block at y, in blocks (a slab or a stair counts its low half). @example topOf("gravel", 40) // 41 @example topOf("rubble_brick_slab", 40) // 40.5 */
const topOf = (key, y) => y + (/_(slab|stair_[nesw])$/.test(key) ? 0.5 : 1);

/** Query. [y, key] of the ground a walker stands on in a column, scanning down from `from`: the highest block that is not air, a plant, leaves, a trunk or a railing. */
function standing(world, x, z, from) {
  for (let y = from; y >= 0; y--) { const key = blocks[world.getBlock(x, y, z)]?.key ?? ""; if (!isSeeThroughId(world.getBlock(x, y, z)) && key !== "fence") return [y, key]; }
  return [-1, ""];
}

/** Query. Whether every block from the natural ground up to y is solid: a road laid on a natural overhang (rock hanging over a gap) stands apart from the ground the grade is worked out on. */
function solidBetween(world, x, z, natural, y) {
  for (let h = natural; h < y; h++) if (world.getBlock(x, h, z) === 0) return false;
  return true;
}

/** Query. Whether a plan of another kind than the road covers a cell: that structure draws after the road and may cut it (a shrine over a road), which is not the grade's doing. */
const sharedWithStructure = (gen, x, z) => NATURAL.some(kind => kind.name !== "road" && plansOverlapping(gen, kind.name, [x, z, x, z]).length > 0);

/* the grade of a grid of levels: touching cells differ by one or less where the ground allows it */
{
  const levels = Int16Array.from({length: 64 * 64}, (_, i) => i % 97 === 5 ? 2 * ((i * 31) % 7) : (i * 13) % 5), graded = gradeLevels(levels, 64, 64, 16);
  let bigger = 0, lower = 0;
  for (let z = 0; z < 64; z++) for (let x = 0; x < 63; x++) if (Math.abs(graded[z * 64 + x] - graded[z * 64 + x + 1]) > Math.abs(levels[z * 64 + x] - levels[z * 64 + x + 1]) && Math.abs(graded[z * 64 + x] - graded[z * 64 + x + 1]) > 2) bigger++;
  for (let i = 0; i < levels.length; i++) if (graded[i] < levels[i] || (levels[i] === NO_ROAD) !== (graded[i] === NO_ROAD)) lower++;
  console.log(bigger === 0 && lower === 0 ? "ok  " : "FAIL", "gradeLevels never digs below the ground and never makes a step bigger than two levels or than it was", `${bigger} bigger, ${lower} lowered`);
  if (bigger || lower) process.exit(1);
}

/** Query. The cells [x0, z0, x1, z1] of a whole road line, grown by its half width. */
const lineRect = line => [Math.min(...line.map(p => p[0])), Math.min(...line.map(p => p[1])), Math.max(...line.map(p => p[0])), Math.max(...line.map(p => p[1]))];

let checked = 0, steps = 0, failed = 0, cliffs = 0;
const bad = [], histogram = {};
for (const seed of SEEDS) {
  const gen = createTerrain(seed), world = new GenWorld(gen), seen = new Set();
  for (let iz = -CELL_RADIUS; iz <= CELL_RADIUS; iz++) for (let ix = -CELL_RADIUS; ix <= CELL_RADIUS; ix++) {
    const plan = planAt(gen, "road", ix, iz);
    for (const [li, line] of (plan?.lines ?? []).entries()) {
      const cells = new Map(), real = new Map(), ideal = gradeAround(gen, plan.towns, line, plan.drawnLines[li], lineRect(line), IDEAL_REACH);
      for (let i = 0; i + 1 < line.length; i++) {
        if (!plan.drawnLines[li][i]) continue; // next to a village or inside a town: no road is drawn there
        const [ax, az] = line[i], [bx, bz] = line[i + 1];
        for (let z = Math.floor(Math.min(az, bz) - ROAD_HALF); z <= Math.ceil(Math.max(az, bz) + ROAD_HALF); z++) for (let x = Math.floor(Math.min(ax, bx) - ROAD_HALF); x <= Math.ceil(Math.max(ax, bx) + ROAD_HALF); x++) {
          if (segmentDistance(x, z, ax, az, bx, bz).d > ROAD_HALF) continue;
          const natural = gen.surfaceY(x, z), [y, key] = standing(world, x, z, natural + SCAN_ABOVE);
          if (y >= 0 && ROAD_BLOCK.test(key) && solidBetween(world, x, z, natural, y) && !sharedWithStructure(gen, x, z)) { cells.set(`${x},${z}`, [x, z, y, key, natural]); real.set(`${x},${z}`, i); }
        }
      }
      const segmentGrades = new Map(), grade = (x, z) => { const i = real.get(`${x},${z}`); if (!segmentGrades.has(i)) segmentGrades.set(i, gradeAround(gen, plan.towns, line, plan.drawnLines[li], lineRect(line.slice(i, i + 2)))); return segmentGrades.get(i).at(x, z); };
      const cutShort = (x, z) => grade(x, z) !== ideal.at(x, z);
      for (const [x, z, y, key, natural] of cells.values()) for (const [dx, dz, side, back] of [[1, 0, SIDE_E, SIDE_W], [0, 1, SIDE_S, SIDE_N]]) {
        const other = cells.get(`${x + dx},${z + dz}`);
        if (!other) continue;
        const id = `${x},${z},${dx}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const [, , oy, okey] = other, rise = Math.abs(oy + sideHeight(okey, back) - (y + sideHeight(key, side)));
        checked++;
        if (rise > 0) steps++;
        histogram[Math.min(rise, 4)] = (histogram[Math.min(rise, 4)] ?? 0) + 1;
        if (rise <= STEP_UP + 1e-9) continue;
        if (cutShort(x, z) || cutShort(x + dx, z + dz)) cliffs++;
        else bad.push(`${seed} ${x},${z} ${key}@${y} -> ${x + dx},${z + dz} ${okey}@${oy}: ${rise}`);
      }
    }
  }
}
console.log(`${checked} touching road cell pairs, ${steps} with a step, in ${SEEDS.length} seeds`);
console.log("pairs by rise in blocks (4 = four or more):", JSON.stringify(histogram));
console.log(`${cliffs} pairs with a step lie where the reach of the grade cuts a ramp short (a cliff)`);
for (const b of bad.slice(0, 40)) console.log("  needs a jump:", b);
const ok = bad.length <= MAX_STRAY_SHARE * checked && checked > 0;
if (!ok) failed++;
console.log(ok ? "ok  " : "FAIL", `touching road cells that need a jump, off the cliffs: ${bad.length} of ${checked} (at most ${MAX_STRAY_SHARE * 100}%)`, checked ? "" : "(no road cells found: the scan is broken)");
process.exit(failed ? 1 : 0);
