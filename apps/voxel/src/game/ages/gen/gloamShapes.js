/**
 * Shapes of Gloam Orchard shared by its generator and its machine: the sleeping trees, the cells of their caps, how much lantern light
 * each sleeper bud gets, the giant trees the buds become and the ladder stalk. All pure: same input, same cells.
 */
import {hash3} from "../../noise.js";
import {GLOAM, GLOAM_LAMPS, GLOAM_BUDS, GLOAM_REACH, GLOAM_BUD_UP, GLOAM_ORCHARD, GLOAM_STALK, GLOAM_HUT} from "../placeLayouts.js";

/** The orchard's own fixed scatter seed: the trees stand in the same places in every world, so the machine can find their caps. */
const ORCHARD_SEED = 7151;
/** Keep the trees this far from lanterns, buds and the path up the middle (x = 0); the shortest and tallest stalk. */
const CLEAR = 4, PATH_HALF = 3, STALK_MIN = 2, STALK_SPREAD = 3;
/** Radius of a sleeping tree's cap disc. */
const CAP_R = 1.5;
/** A giant tree: stalk height above its bud and the radius of its cap. */
const GIANT_H = 11, GIANT_CAP = 4, SHELL = 1.2;
/** Ladder stalk steps: angle between steps (radians), inner and outer radius of a step; the last step points north (toward the ledge). */
const STEP_ANGLE = 0.45, STEP_IN = 1.6, STEP_OUT = 2.6;

/** Pure function. Cheap stable noise in 0..1. @example cell01(1, 2) < 1 // true */
const cell01 = (x, z) => ((hash3(ORCHARD_SEED, x, 0, z) >>> 0) % 1000) / 1000;
/** Pure function. Horizontal distance between two [x, z] points. @example dist2d([0, 0], [3, 4]) // 5 */
const dist2d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * Pure function. The sleeping trees of the orchard: grid points that are on the flat floor and clear of lanterns, buds, the hut and the path.
 *
 * @returns {{x: number, z: number, h: number}[]} base cell and stalk height of each tree
 *
 * @example orchardTrees().length > 40 // true
 * @example orchardTrees().every(t => Math.abs(t.x) > 3) // true (the path up the middle stays open)
 */
export function orchardTrees() {
  const out = [], o = GLOAM_ORCHARD, keep = [...GLOAM_LAMPS, ...GLOAM_BUDS, [GLOAM_STALK.x, GLOAM_STALK.z]];
  for (let z = o.z0; z <= o.z1; z += o.step) for (let x = o.x0; x <= o.x1; x += o.step) {
    if (Math.abs(x) <= PATH_HALF || Math.hypot(x, z) > GLOAM.flat - CLEAR) continue;
    if (keep.some(p => dist2d(p, [x, z]) < CLEAR + 1)) continue;
    if (x >= GLOAM_HUT.x - 2 && x <= GLOAM_HUT.x + GLOAM_HUT.w + 2 && z >= GLOAM_HUT.z - 2 && z <= GLOAM_HUT.z + GLOAM_HUT.d + 2) continue;
    out.push({x, z, h: STALK_MIN + Math.floor(cell01(x, z) * STALK_SPREAD)});
  }
  return out;
}

/**
 * Pure function. The cap cells of a sleeping tree: a disc on top of its stalk and one cell above the middle.
 *
 * @param {{x: number, z: number, h: number}} t
 * @returns {number[][]} [x, y, z] cells
 *
 * @example capCells({x: 0, z: 0, h: 2}).length // 10
 */
export function capCells(t) {
  const y = GLOAM.floor + t.h + 1, out = [];
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dz * dz <= CAP_R * CAP_R) out.push([t.x + dx, y, t.z + dz]);
  out.push([t.x, y + 1, t.z]);
  return out;
}

/**
 * Pure function. How many lit lanterns reach each bud.
 *
 * @param {boolean[]} lit - one per lantern (GLOAM_LAMPS order)
 * @returns {number[]} one count per bud (GLOAM_BUDS order)
 *
 * @example budCounts([true, true, true, false]) // [2, 2, 2]
 * @example budCounts([false, true, true, true]) // [1, 3, 1]
 */
export function budCounts(lit) {
  return GLOAM_BUDS.map(b => GLOAM_LAMPS.reduce((n, l, i) => n + (lit[i] && dist2d(l, b) <= GLOAM_REACH ? 1 : 0), 0));
}

/**
 * Pure function. A bud's block for a count of lanterns: two is right, fewer leaves it asleep, more scorches it.
 *
 * @example budBlock(2) // "gloam_bud_swell"
 * @example budBlock(3) // "gloam_bud_scorch"
 * @example budBlock(1) // "gloam_bud"
 */
export const budBlock = n => n === 2 ? "gloam_bud_swell" : n > 2 ? "gloam_bud_scorch" : "gloam_bud";

/**
 * Pure function. Every way of lighting the lanterns that swells all three buds at once (the puzzle has exactly one).
 *
 * @returns {boolean[][]}
 *
 * @example solutions() // [[true, true, true, false]]
 */
export function solutions() {
  const out = [];
  for (let m = 0; m < 1 << GLOAM_LAMPS.length; m++) {
    const lit = GLOAM_LAMPS.map((_, i) => (m >> i & 1) === 1);
    if (budCounts(lit).every(n => n === 2)) out.push(lit);
  }
  return out;
}

/**
 * Pure function. The giant tree a bud becomes, in growing order: the stalk from the bud up, then the cap (a dome), as [x, y, z, block].
 *
 * @param {number[]} bud - [x, z]
 * @returns {Array<[number, number, number, string]>}
 *
 * @example giantCells([0, 0])[0] // [0, 42, 0, "cap_stem"]
 */
export function giantCells([bx, bz]) {
  const out = [], base = GLOAM.floor + GLOAM_BUD_UP, top = base + GIANT_H;
  for (let y = base; y <= top; y++) out.push([bx, y, bz, "cap_stem"]);
  for (let dy = 0; dy <= GIANT_CAP; dy++) {
    const r = Math.sqrt(GIANT_CAP * GIANT_CAP - dy * dy);
    for (let dz = -GIANT_CAP; dz <= GIANT_CAP; dz++) for (let dx = -GIANT_CAP; dx <= GIANT_CAP; dx++) {
      const d2 = dx * dx + dz * dz;
      const shell = dy === 0 || dy === GIANT_CAP || d2 >= (r - SHELL) ** 2; // a flat underside and a hollow dome
      if (d2 <= r * r && shell) out.push([bx + dx, top + 1 + dy, bz + dz, "cap_glow"]);
    }
  }
  return out;
}

/**
 * Pure function. The ladder stalk at the north wall in growing order: the stalk, then a spiral of steps round it (one block of rise per
 * step) whose last step points north at the ledge, as [x, y, z, block].
 *
 * @returns {Array<[number, number, number, string]>}
 *
 * @example stalkCells().at(-1)[1] // 62
 */
export function stalkCells() {
  const s = GLOAM_STALK, base = GLOAM.floor + 1, out = [];
  for (let y = base; y <= s.top; y++) out.push([s.x, y, s.z, "cap_stem"]);
  const n = s.top - base + 1;
  for (let k = 0; k < n; k++) {
    const a = -Math.PI / 2 - (n - 1 - k) * STEP_ANGLE, y = base + k;
    for (const r of [STEP_IN, STEP_OUT]) out.push([s.x + Math.round(Math.cos(a) * r), y, s.z + Math.round(Math.sin(a) * r), "cap_glow"]);
  }
  return out;
}
