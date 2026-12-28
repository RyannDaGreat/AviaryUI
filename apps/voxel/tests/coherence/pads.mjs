// Coherence checker, part 8: leveled pads (owner msg R218: a field of tanks stood on a flat slab that hovered, cut off from the land).
// A site that levels ground must (1) stand on solid ground: no air under the pad, and (2) join the land round it by ground a walker can climb.
// Rules, with their reasons:
//   pads.hovering    the pad's top ground block has air (3 blocks or more) under it, over ground the land did not have (the same world without any fixed site is the baseline).
//   pads.cliff_skirt a walk out from the plan's edge meets a step of more than CLIFF_STEP blocks between neighbouring columns that the land did not have: a player steps 1 block and jumps 1.25,
//                    so 3 is a wall for sure (this is the survey's own maxStep, structures/grounding.js), and a boulder or stump by the edge adds a couple.
// Judged for every FIXED site (forced plan) that carries a level `L` (the pad's top block): the baseline (the land without the fixed sites) is only the land for those; a natural plan is also in the bare world, so it cannot be told from the land (natural footprints: structures.hanging in plans.mjs). Both survey functions are structures/grounding.js groundingReport (one survey, one definition of a wall).
import {groundingReport} from "../../src/game/structures/grounding.js";
import {CohWorld} from "./world.mjs";

/** Blocks outside the plan's rectangle that a walk looks for a wall, and the sampling stride along the edge and over the pad. */
const MARGIN = 10, STRIDE = 4;
/** Bare worlds (no fixed sites) by seed and era: the land the pad is judged against. Cache of generated columns, kept for the process. */
const BARE = new Map();
const bareWorld = (seed, era) => { const k = `${seed}:${era}`; if (!BARE.has(k)) BARE.set(k, new CohWorld(seed, [], era)); return BARE.get(k); };

/**
 * Query (generates columns). Surveys every leveled plan of a list and pushes one violation per plan and kind.
 *
 * @param {CohWorld} world - the finished world @param {Array<{name: string, plan: object}>} plans @param {function(object): void} push
 */
export function checkPads(world, plans, push) {
  const bare = bareWorld(world.seed, world.terrain.era);
  for (const p of plans) {
    const {rect, L} = p.plan;
    if (!p.forced || !Number.isInteger(L) || !rect) continue;
    const r = groundingReport(world, {rect, floorY: L, margin: MARGIN, stride: STRIDE, baseline: bare}), tag = `${p.name}@${rect[0]},${rect[1]}`;
    if (r.floating.length) push({kind: "pads.hovering", x: r.floating[0].x, y: L, z: r.floating[0].z, note: `${tag}: ${r.floating.length} of ${r.columns} sampled pad columns have air under them (gap up to ${Math.max(...r.floating.map(f => f.gap))})`});
    if (r.cliffs.length) push({kind: "pads.cliff_skirt", x: r.cliffs[0].x, y: L, z: r.cliffs[0].z, note: `${tag}: ${r.cliffs.length} of ${r.walks} walks out of the pad meet a wall (up to ${Math.max(...r.cliffs.map(c => c.step))} blocks)`});
  }
}
