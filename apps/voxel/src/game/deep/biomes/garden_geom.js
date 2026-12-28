/**
 * Geometry of the Crystal Garden (crystal_garden.js): a flat hall laid out as a garden. The floor is cut into square plots 22 blocks across on a grid; each plot is one bed with a path round it,
 * an edging of brick, and its own planting: a clipped crystal tree, rows of crystal flowers, a pond with a causeway, a lawn of crystal buds or bare soil waiting to be planted. One plot in a big
 * square of plots is the Orangery, a crystal-and-glass house. Every function here is a pure function of the seed and the position, so each slab of the world draws its own part and the parts meet,
 * and the gardener (bestiary/underground/gardener.js) can ask what a bed should hold and plant what is missing.
 *
 * Local coordinates inside a plot: lx, lz in 0..21. Paths are lx or lz in 0..2 (three wide, shared with the next plot's own path on its far side: each plot owns its west and north path);
 * the brick edging is lx or lz equal to 3 or 21; the bed is 4..20 (17 across, the middle is 12). In the bed, (u, v) = (lx - 4, lz - 4) in 0..16.
 */
import {hash3, rand01} from "../../noise.js";
import {zoneHues, HUES} from "../../biomes2/xtalmodels.js";

/** The plot grid: size, the width of a path, the edging lines, the first and last bed cell, and the middle of a bed (all in local blocks). */
export const PLOT = 22, PATH = 3, EDGE = [3, 21], BED = [4, 20], MIDDLE = 12;
/** The floor of the garden: blocks over the lens middle. The roof: [lowest, highest] gap over the floor at full ease, the scale (blocks) of its noise, and the blocks over which it eases down at the lens rim. */
export const FLOOR_REL = -9, GAP = [34, 44], GAP_SCALE = 120, RIM_EDGE = 70;
/** A pond is this many blocks under the bed floor, with its surface this many under the walking floor. */
export const POND_DROP = 3, POND_TOP = 1;
/** Shares (cumulative, in this order) of the plots that are a tree, rows, a pond, a lawn; the rest is bare soil. */
const KIND_SHARE = [0.28, 0.52, 0.64, 0.80];
export const KINDS = ["tree", "rows", "pond", "lawn", "fallow"];
/** The Orangery: one in each square of ORANGERY_EVERY x ORANGERY_EVERY plots. Its half width (blocks), wall height, and the height of its roof's cap over the floor. */
export const ORANGERY_EVERY = 16, HOUSE = {half: 7, wall: 6, cap: 13, spire: 5, door: 1};
/** The tree: the shortest trunk (blocks) and how many different lengths, and the radius of its crown. */
const TREE = {trunk: 5, spread: 5, crown: 3};
/** Rows: the bed cells (u or v) a plant stands on are those with `u % 3 === ROW_PHASE`; the heights of the five rows. Hash salts. */
const ROW_PHASE = 2, ROW_HEIGHTS = [1, 2, 3, 2, 1];
const SALT = {kind: 9301, hue: 9302, tree: 9303, house: 9304, tools: 9305};

/** Pure function. Floor division, so negative coordinates fall in the right plot. @example plotIndex(-1) // -1 @example plotIndex(22) // 1 @example plotIndex(21) // 0 */
export const plotIndex = x => Math.floor(x / PLOT);
/** Pure function. A coordinate's place inside its plot, 0..21. @example local(-1) // 21 @example local(23) // 1 */
export const local = x => x - plotIndex(x) * PLOT;

/**
 * Pure function of the seed. The Orangery plot of a square of plots, [px, pz].
 *
 * @example orangeryPlot(1, 0, 0).every(v => v >= 0 && v < ORANGERY_EVERY) // true
 */
export const orangeryPlot = (seed, sx, sz) => { const h = hash3(seed + SALT.house, sx, 0, sz); return [sx * ORANGERY_EVERY + h % ORANGERY_EVERY, sz * ORANGERY_EVERY + (h >>> 8) % ORANGERY_EVERY]; };

/** Pure function of the seed. Whether a plot is an Orangery plot. */
export const isOrangery = (seed, px, pz) => { const [ox, oz] = orangeryPlot(seed, Math.floor(px / ORANGERY_EVERY), Math.floor(pz / ORANGERY_EVERY)); return ox === px && oz === pz; };

/** Pure function. The middle of a plot's bed, as world cell [x, z]. @example plotMiddle(1, 0) // [34, 12] */
export const plotMiddle = (px, pz) => [px * PLOT + MIDDLE, pz * PLOT + MIDDLE];

/**
 * Pure function of the seed. What a plot is: "tree", "rows", "pond", "lawn", "fallow" or "orangery".
 *
 * @example KINDS.includes(plotKind(1, 3, 4)) // true
 */
export function plotKind(seed, px, pz) {
  if (isOrangery(seed, px, pz)) return "orangery";
  const r = rand01(hash3(seed + SALT.kind, px, 0, pz)), i = KIND_SHARE.findIndex(s => r < s);
  return KINDS[i < 0 ? KINDS.length - 1 : i];
}

/** Pure function of the seed. The hue pair (indices into HUES) of a plot: its main colour and its accent. */
export const plotHues = (seed, px, pz) => zoneHues(hash3(seed + SALT.hue, px, 0, pz));

/**
 * Pure function of the seed. The ground of a column: "path", "edge", "loam" (a bed), "causeway" (a path across a pond), "pondbed" or "floor" (the Orangery's).
 *
 * @example groundAt(1, 0, 0) // "path"
 * @example groundAt(1, 3, 3) // "edge"
 */
export function groundAt(seed, x, z) {
  const px = plotIndex(x), pz = plotIndex(z), lx = x - px * PLOT, lz = z - pz * PLOT;
  if (lx < PATH || lz < PATH) return "path";
  if (lx === EDGE[0] || lx === EDGE[1] || lz === EDGE[0] || lz === EDGE[1]) return "edge";
  const kind = plotKind(seed, px, pz);
  if (kind === "orangery") return Math.max(Math.abs(lx - MIDDLE), Math.abs(lz - MIDDLE)) <= HOUSE.half ? "floor" : "loam";
  if (kind !== "pond") return "loam";
  return pondCell(lx - BED[0], lz - BED[0]) ? "pondbed" : "causeway";
}

/** Pure function. Whether a bed cell (u, v) of a pond plot is water: the bed minus a cross of causeways three wide through the middle. @example pondCell(0, 0) // true @example pondCell(8, 0) // false */
export const pondCell = (u, v) => Math.abs(u - (MIDDLE - BED[0])) > 1 && Math.abs(v - (MIDDLE - BED[0])) > 1;

/** Pure function. The block key of a crystal of a hue: its shape is "bud", "shaftM", "tipM" and so on. @example crystalKey(1, "bud") // "xtal_teal_bud" */
export const crystalKey = (hue, shape) => `xtal_${HUES[hue]}_${shape}`;

/**
 * Pure function. The blocks of a small spire of `n` blocks, bottom first: a bud for one, else shafts topped with a point.
 *
 * @param {number} hue @param {number} n
 * @returns {string[]} block keys
 * @example spireKeys(1, 1) // ["xtal_teal_bud"]
 * @example spireKeys(1, 3) // ["xtal_teal_shaftM", "xtal_teal_shaftM", "xtal_teal_tipM"]
 */
export const spireKeys = (hue, n) => n === 1 ? [crystalKey(hue, "bud")] : [...Array(n - 1).fill(crystalKey(hue, "shaftM")), crystalKey(hue, "tipM")];

/**
 * Pure function. Whether a cell of a tree's crown is in it, by the crown's form: a clipped sphere, cone, cube or three tiers of discs. (dx, dz) from the trunk, `h` blocks over the floor,
 * the crown centred at height `top`.
 *
 * @param {number} form - 0 sphere, 1 cone, 2 cube, 3 tiers @param {number} top @param {number} dx @param {number} h @param {number} dz
 * @returns {boolean}
 * @example inCrown(0, 7, 3, 7, 0) // true (the shell of a sphere, three blocks out)
 * @example inCrown(0, 7, 0, 7, 0) // false (the hollow middle)
 */
export function inCrown(form, top, dx, h, dz) {
  const r = Math.hypot(dx, dz), up = h - top, R = TREE.crown;
  switch (form) {
    case 0: { const d = Math.hypot(r, up); return d > R - 1.2 && d <= R + 0.3; }
    case 1: { if (up < -2 || up > R + 1) return false; const rad = Math.max(0, R + 0.2 - (up + 2) * 0.55); return Math.abs(r - rad) < 0.7; }
    case 2: return Math.max(Math.abs(dx), Math.abs(dz), Math.abs(up)) === R - 1;
    default: return (up === -2 && r <= R) || (up === 0 && r <= R - 1) || (up === 2 && r <= R - 2);
  }
}

/**
 * Pure function of the seed. The tree of a "tree" plot: trunk height, crown form, trunk hue and crown hue.
 *
 * @returns {{trunk: number, form: number, hue: number, crown: number}}
 */
export function treeOf(seed, px, pz) {
  const h = hash3(seed + SALT.tree, px, 0, pz), [main, accent] = plotHues(seed, px, pz);
  return {trunk: TREE.trunk + h % TREE.spread, form: (h >>> 6) % 4, hue: main, crown: accent};
}

/**
 * Pure function of the seed. The block key a plot puts at a column, `h` blocks over the floor (1 is the block on the floor), or null. Trees, rows of flowers, the corners of a tree plot, a lawn of buds,
 * a pond's island spire, the lamp posts at the path corners and the gardener's tools on bare soil. (The Orangery is drawn from its own cell list: orangeryCells.)
 *
 * @param {number} seed @param {number} x @param {number} z @param {number} h
 * @returns {string|null}
 * @example plantKey(1, 1, 1, 3) // "stone_brick" (a lamp post at the corner of the paths: 3 of brick, then the lantern)
 * @example plantKey(1, 1, 1, 4) // "lantern"
 */
export function plantKey(seed, x, z, h) {
  const px = plotIndex(x), pz = plotIndex(z), lx = x - px * PLOT, lz = z - pz * PLOT;
  if (lx < PATH || lz < PATH) return lx === 1 && lz === 1 ? (h <= 3 ? "stone_brick" : h === 4 ? "lantern" : null) : null;
  if (lx >= EDGE[1] || lz >= EDGE[1] || lx === EDGE[0] || lz === EDGE[0]) return null;
  const kind = plotKind(seed, px, pz), u = lx - BED[0], v = lz - BED[0], [main, accent] = plotHues(seed, px, pz), mid = MIDDLE - BED[0];
  switch (kind) {
    case "tree": {
      const t = treeOf(seed, px, pz), dx = lx - MIDDLE, dz = lz - MIDDLE;
      if (dx === 0 && dz === 0 && h <= t.trunk) return crystalKey(t.hue, "shaftL");
      if (inCrown(t.form, t.trunk + 1, dx, h, dz)) return `giant_crystal_${HUES[t.crown]}`;
      return Math.abs(dx) === 6 && Math.abs(dz) === 6 && h <= 2 ? spireKeys(main, 2)[h - 1] : null; // two low spires at each corner of the bed
    }
    case "rows": {
      if (u % 3 !== ROW_PHASE || v % 3 !== ROW_PHASE) return null;
      const row = (v - ROW_PHASE) / 3, col = (u - ROW_PHASE) / 3, n = ROW_HEIGHTS[row];
      return h <= n ? spireKeys((col + row) % 2 === 0 ? main : accent, n)[h - 1] : null;
    }
    case "lawn": return h === 1 && u % 2 === 0 && v % 2 === 0 ? crystalKey((u + v) % 4 === 0 ? accent : main, "bud") : null;
    case "pond": return u === mid && v === mid && h <= SLOT_MAX ? spireKeys(main, SLOT_MAX)[h - 1] : null; // the island spire, where the causeways cross
    case "fallow": return h === 1 && u === 1 && v === 1 && rand01(hash3(seed + SALT.tools, px, 0, pz)) < 0.5 ? "fo_tools" : null; // the gardener's tools on a stake, in half of the bare beds
    default: return null;
  }
}

/** The most blocks a single plant of a bed stands (the pond's island spire is the tallest). */
const SLOT_MAX = 5;

/**
 * Pure function of the seed. The planting slots of a plot that a gardener can replant: every bed column that holds a small crystal plant (a bud or a spire), as {x, z, keys}: the world column and the
 * blocks of the grown plant, bottom first. The tree's trunk and crown are not slots.
 *
 * @param {number} seed @param {number} px @param {number} pz
 * @returns {{x: number, z: number, keys: string[]}[]}
 * @example slotsOf(1, 0, 0).every(s => s.keys.length >= 1 && s.keys[0].startsWith("xtal_")) // true
 */
export function slotsOf(seed, px, pz) {
  const out = [];
  for (let z = pz * PLOT + BED[0]; z <= pz * PLOT + BED[1]; z++) for (let x = px * PLOT + BED[0]; x <= px * PLOT + BED[1]; x++) {
    const keys = [];
    for (let h = 1; h <= SLOT_MAX; h++) { const k = plantKey(seed, x, z, h); if (!k?.startsWith("xtal_") || k.endsWith("shaftL")) break; keys.push(k); }
    if (keys.length) out.push({x, z, keys});
  }
  return out;
}

/**
 * Pure function. The block a gardener plants first in a slot: a bud of the plant's hue.
 *
 * @example seedKey(["xtal_teal_shaftM", "xtal_teal_tipM"]) // "xtal_teal_bud"
 */
export const seedKey = keys => `xtal_${keys[0].split("_")[1]}_bud`;
