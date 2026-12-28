/**
 * The beanstalk: its shape, one layer at a time. A layer is the ring of blocks at one height: a 2 x 2 stem, four vines to climb on, and every
 * so often a wing of leaves to rest on. The generated stalk of the Land of Giants (kind.js) and the stalk that grows from a planted Magic Bean
 * (growth.js) both read it, so a player can build the same stalk by hand from Beanstalk, Bean Vine and Bean Leaf blocks.
 *
 * Cells are offsets (dx, dz) from the bean: the stem fills (0..1, 0..1). Block keys: bean_stem (solid), bean_vine (climbable, not solid),
 * bean_leaf (solid, soft landing), cloud_block (the perch at the top of a planted stalk).
 */

/**
 * The numbers of a planted stalk. `height`: layers of stem. `stepSeconds`: [least, spread] seconds a layer takes to grow (the whole stalk
 * takes about a minute: 190 layers at 0.3 to 0.4 s). `sproutSeconds`: [least, spread] before the planted bean shoots.
 */
export const STALK = {height: 190, stepSeconds: [0.3, 0.1], sproutSeconds: [5, 3], wingEvery: 9, wingLength: 6, rootLayers: 3};

/** The stem cells (a 2 x 2 column) and the vines round it: one on each side, so a climber can start from any side. */
const STEM_CELLS = [[0, 0], [1, 0], [0, 1], [1, 1]];
const VINE_CELLS = [[-1, 0], [0, -1], [2, 1], [1, 2]];
/** Corner buttresses that widen the foot of a generated stalk. */
const ROOT_CELLS = [[-1, -1], [2, -1], [-1, 2], [2, 2]];
/** Wings leave the stem in this order: +x, +z, -x, -z. */
const WING_DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** A wing is this many cells wide for its first WING_BROAD cells, then narrows to the two cells either side of the stem's middle. */
const WING_BROAD = 3, WING_WIDE = [-1, 0, 1, 2], WING_NARROW = [0, 1];

/**
 * Pure function. Whether layer i carries a wing, and its direction index (0..3) or -1.
 *
 * @example wingOf(8) // 0
 * @example wingOf(17) // 1
 * @example wingOf(3) // -1
 */
export const wingOf = i => (i + 1) % STALK.wingEvery === 0 ? (((i + 1) / STALK.wingEvery) - 1) % WING_DIRS.length : -1;

/**
 * Pure function. The cells of the wing in direction d: [dx, dz] offsets from the bean.
 *
 * @example wingCells(0).length // 18
 * @example wingCells(0)[0] // [2, -1]
 */
export function wingCells(d) {
  const [ax, az] = WING_DIRS[d], cells = [];
  for (let k = 0; k < STALK.wingLength; k++) {
    for (const s of k < WING_BROAD ? WING_WIDE : WING_NARROW) {
      const along = ax !== 0 ? (ax > 0 ? 2 + k : -1 - k) : (az > 0 ? 2 + k : -1 - k);
      cells.push(ax !== 0 ? [along, s] : [s, along]);
    }
  }
  return cells;
}

/**
 * Pure function. Every block of layer i of a stalk: [dx, dz, key]. A wing leaves the vines alone (the leaf of a wing skips a vine's cell, so a climber
 * is never shut under a leaf); `roots` adds the foot buttresses on the lowest layers (the generated stalk has them; a planted one starts as a plain stem).
 *
 * @param {number} i - layer, 0 at the bean
 * @param {boolean} [roots]
 * @returns {Array<[number, number, string]>}
 * @example stalkLayer(0).map(c => c[2]).filter(k => k === "bean_stem").length // 4
 * @example stalkLayer(8).some(c => c[2] === "bean_leaf") // true
 * @example stalkLayer(8).filter(c => c[2] === "bean_vine").length // 4: the wing in layer 8 covers one vine's cell, and the vine stays
 * @example stalkLayer(0, true).length - stalkLayer(0).length // 4
 */
export function stalkLayer(i, roots = false) {
  const wing = wingOf(i), isVine = (x, z) => VINE_CELLS.some(([a, b]) => a === x && b === z), leaves = (wing >= 0 ? wingCells(wing) : []).filter(([x, z]) => !isVine(x, z));
  const out = STEM_CELLS.map(([x, z]) => [x, z, "bean_stem"]);
  if (roots && i < STALK.rootLayers) for (const [x, z] of ROOT_CELLS) out.push([x, z, "bean_stem"]);
  for (const [x, z] of VINE_CELLS) out.push([x, z, "bean_vine"]);
  for (const [x, z] of leaves) out.push([x, z, "bean_leaf"]);
  return out;
}

/** The perch on top of a planted stalk: a disc of cloud this wide (cells either side of the stem's middle) and the leaf cap above it. */
const PERCH = {radius: 4.2, middle: 0.5, capHeight: 3};

/**
 * Pure function. The crown of a planted stalk, laid over the layers from `height` up: [dx, dy, dz, key] with dy counted from the first
 * layer above the stem. A disc of cloud (the stem and the vines go through it) and the stem and vines carried up a little, capped with leaves.
 *
 * @example stalkCrown().filter(c => c[3] === "cloud_block").length > 30 // true
 * @example stalkCrown().some(c => c[3] === "bean_leaf") // true
 */
export function stalkCrown() {
  const out = [], reach = Math.ceil(PERCH.radius);
  for (let x = -reach; x <= reach + 1; x++) for (let z = -reach; z <= reach + 1; z++) {
    const onStem = STEM_CELLS.some(([a, b]) => a === x && b === z), onVine = VINE_CELLS.some(([a, b]) => a === x && b === z);
    if (Math.hypot(x - PERCH.middle, z - PERCH.middle) > PERCH.radius) continue;
    if (!onStem && !onVine) out.push([x, 0, z, "cloud_block"]);
  }
  for (let dy = 0; dy < PERCH.capHeight; dy++) {
    for (const [x, z] of STEM_CELLS) out.push([x, dy, z, "bean_stem"]);
    for (const [x, z] of VINE_CELLS) out.push([x, dy, z, "bean_vine"]);
  }
  for (const [x, z] of STEM_CELLS) out.push([x, PERCH.capHeight, z, "bean_leaf"]);
  return out;
}
