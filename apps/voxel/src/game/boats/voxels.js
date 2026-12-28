/**
 * Voxel models as boxes: a set of labelled cells (a small grid of cubes) is covered by as few axis-aligned boxes as possible, and no two boxes overlap.
 * A box model made of disjoint boxes has no two faces in one plane facing the same way over the same area, so nothing in it can z-fight: where boxes touch,
 * the faces are shared and hidden inside, where they meet at an edge the faces are in different planes.
 */

/** The order the greedy cover grows a box: along z first (long boards), then x, then y. */
const GROW_AXES = [2, 0, 1];

/**
 * Pure function. Covers labelled cells by disjoint boxes (greedy: from the first free cell in x, y, z order, grow a run along z, then a row along x, then a stack along y,
 * while every cell added is free and has the same label). Every cell is in exactly one box.
 *
 * @param {Array<{at: number[], label: string}>} cells - [i, j, k] integer coordinates (x, y, z) and a name for what the cell is made of; no cell twice
 * @returns {Array<{lo: number[], hi: number[], label: string}>} boxes: `lo` the first cell and `hi` one past the last, per axis [x, y, z]
 *
 * @example greedyBoxes([{at: [0, 0, 0], label: "a"}, {at: [0, 0, 1], label: "a"}, {at: [0, 0, 2], label: "b"}]) // [{lo: [0, 0, 0], hi: [1, 1, 2], label: "a"}, {lo: [0, 0, 2], hi: [1, 1, 3], label: "b"}]
 * @example greedyBoxes([0, 1].flatMap(x => [0, 1].map(z => ({at: [x, 0, z], label: "a"})))).length // 1: a 2 x 2 floor is one box
 * @example greedyBoxes([{at: [0, 0, 0], label: "a"}, {at: [1, 0, 0], label: "a"}, {at: [0, 0, 1], label: "a"}]).length // 2: an L is two boxes
 */
export function greedyBoxes(cells) {
  const key = at => at.join(",");
  const byKey = new Map();
  for (const c of cells) {
    if (byKey.has(key(c.at))) throw new Error(`greedyBoxes: cell ${key(c.at)} given twice`);
    byKey.set(key(c.at), c.label);
  }
  const taken = new Set(), boxes = [];
  const free = (at, label) => byKey.get(key(at)) === label && !taken.has(key(at));
  const sorted = [...cells].sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1] || a.at[2] - b.at[2]);
  for (const {at, label} of sorted) {
    if (taken.has(key(at))) continue;
    const hi = at.map(v => v + 1);
    for (const axis of GROW_AXES) {
      // the slab of cells just past the box on this axis must be free, with the box's extent on the other two axes
      for (;;) {
        const slab = cellsOf(at, hi, axis, hi[axis]);
        if (!slab.every(p => free(p, label))) break;
        hi[axis]++;
      }
    }
    for (let x = at[0]; x < hi[0]; x++) for (let y = at[1]; y < hi[1]; y++) for (let z = at[2]; z < hi[2]; z++) taken.add(key([x, y, z]));
    boxes.push({lo: [...at], hi, label});
  }
  return boxes;
}

/**
 * Pure function. The cells of the slab of a box [lo, hi) at coordinate `at` on `axis` (the box's extent on the other two axes).
 * @example cellsOf([0, 0, 0], [2, 1, 1], 2, 1) // [[0, 0, 1], [1, 0, 1]]
 */
function cellsOf(lo, hi, axis, at) {
  const [a, b] = [0, 1, 2].filter(k => k !== axis), out = [];
  for (let i = lo[a]; i < hi[a]; i++) for (let j = lo[b]; j < hi[b]; j++) { const p = [0, 0, 0]; p[axis] = at; p[a] = i; p[b] = j; out.push(p); }
  return out;
}

/**
 * Pure function. Whether any two boxes of a list share volume.
 *
 * @param {Array<{lo: number[], hi: number[]}>} boxes
 * @returns {boolean}
 *
 * @example anyOverlap([{lo: [0, 0, 0], hi: [2, 1, 1]}, {lo: [1, 0, 0], hi: [3, 1, 1]}]) // true
 * @example anyOverlap([{lo: [0, 0, 0], hi: [1, 1, 1]}, {lo: [1, 0, 0], hi: [2, 1, 1]}]) // false: they touch at a face
 */
export function anyOverlap(boxes) {
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    if ([0, 1, 2].every(k => boxes[i].lo[k] < boxes[j].hi[k] && boxes[j].lo[k] < boxes[i].hi[k])) return true;
  }
  return false;
}
