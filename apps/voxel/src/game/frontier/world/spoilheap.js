/**
 * The spoil heap of a pit (main's ruling, not approved by the owner): the rubble a miner cannot store in his crate is set as real blocks on a heap on his pit lot's heap ground (layout.js PIT_HEAP, lot.heap), so a full
 * crate never idles him. The heap is a stepped pyramid that grows forever: step R puts one block on every column within R of the centre, at level R minus the column's distance, so each block rests on the one set in
 * the step before (or on the ground). The blocks belong to the one who set them (the sim's placed blocks, packdesk.js block_place); selling from the heap is the market's.
 * Glossary: step = one growth of the pyramid (R = 0, 1, 2 ...); distance = Chebyshev distance of a column from the centre (the larger of |dx| and |dz|); level = blocks already standing in the column below this one.
 */

/**
 * Pure function. Blocks in the first R steps of the pyramid (step r adds (2r+1)^2).
 * @param {number} R @returns {number}
 * @example stepStart(0) // 0
 * @example stepStart(2) // 10 (1 + 9)
 * @example stepStart(3) // 35 (1 + 9 + 25)
 */
export const stepStart = R => (4 * R ** 3 - R) / 3;

/**
 * Pure function. The cell of a ring of the square round the centre, in order along its perimeter (8d cells at distance d, starting at the corner (-d, -d) and going clockwise seen from above with z down).
 * @param {number} d - distance, 1 or more @param {number} j - 0 to 8d - 1 @returns {{dx: number, dz: number}}
 * @example ringCell(1, 0) // {dx: -1, dz: -1}
 * @example ringCell(1, 2) // {dx: 1, dz: -1}
 * @example ringCell(2, 15) // {dx: -2, dz: -1}
 */
export const ringCell = (d, j) => {
  if (j < 2 * d) return {dx: -d + j, dz: -d};
  if (j < 4 * d) return {dx: d, dz: -d + (j - 2 * d)};
  if (j < 6 * d) return {dx: d - (j - 4 * d), dz: d};
  return {dx: -d, dz: d - (j - 6 * d)};
};

/**
 * Pure function. Where the n-th block of the heap goes: the column (dx, dz from the centre), and the level it has in the pyramid (its distance from the centre taken from the step: 0 is the first block of a column).
 * Within a step the centre comes first, then each ring outwards.
 * @param {number} n - 0 for the first block ever set @returns {{dx: number, dz: number, step: number, level: number}}
 * @example heapCell(0) // {dx: 0, dz: 0, step: 0, level: 0}
 * @example heapCell(1) // {dx: 0, dz: 0, step: 1, level: 1} (step 1 puts a second block on the centre ...)
 * @example heapCell(2) // {dx: -1, dz: -1, step: 1, level: 0} (... and a ring of eight round it)
 * @example heapCell(10) // {dx: 0, dz: 0, step: 2, level: 2}
 */
export const heapCell = n => {
  let step = 0;
  while (stepStart(step + 1) <= n) step++;
  const i = n - stepStart(step), d = Math.ceil((Math.sqrt(i + 1) - 1) / 2);
  return {...(d === 0 ? {dx: 0, dz: 0} : ringCell(d, i - (2 * d - 1) ** 2)), step, level: step - d};
};

/**
 * Pure function. The middle column of a lot's heap ground.
 * @param {number[]} heap - [x0, z0, x1, z1] (lot.heap) @returns {{x: number, z: number}}
 * @example heapCentre([10, 20, 26, 36]) // {x: 18, z: 28}
 */
export const heapCentre = ([x0, z0, x1, z1]) => ({x: Math.floor((x0 + x1) / 2), z: Math.floor((z0 + z1) / 2)});

/**
 * Pure function. Whether a block can carry a heap column: solid, not a liquid, not a tree or a plant. (The column the heap grows on is judged by its top block.)
 * @param {{solid: boolean, liquid: *, cat?: string}|undefined} def - blocks[id] @returns {boolean}
 * @example canCarryHeap({solid: true, liquid: null, cat: "stone"}) // true
 * @example canCarryHeap({solid: true, liquid: null, cat: "wood"}) // false (a tree)
 * @example canCarryHeap({solid: false, liquid: "water", cat: "liquid"}) // false
 */
export const canCarryHeap = def => !!def && def.solid && !def.liquid && def.cat !== "wood" && def.cat !== "plants";

/** Columns rejected in a row (water, trees, lots, lanes) before the search gives up and throws: one search that never ends would freeze the frame loop. A technical limit, not a rule. */
const MAX_REJECTED = 10000;

/**
 * Command. Where the next rubble block of a heap goes: the next column in the pyramid's order that is free ground (`free`) and can carry a block, on top of what stands there now. Advances `heap.n` past every column it
 * passes over (a column skipped for water or a tree is skipped for good, the pyramid goes on round it). Mutates `heap`. Throws when MAX_REJECTED columns in a row are refused.
 * @param {{n: number}} heap - the heap's count of columns looked at @param {{x: number, z: number}} centre
 * @param {{topY: (x: number, z: number) => number, getBlock: Function}} world @param {(x: number, z: number) => boolean} free @param {Function} carries - block id -> whether it can carry a heap column
 * @returns {{x: number, y: number, z: number}} the cell to set the block in
 * @example nextSpoilBlock({n: 0}, {x: 10, z: 10}, {topY: () => 40, getBlock: () => 1}, () => true, () => true) // {x: 10, y: 41, z: 10}
 */
export function nextSpoilBlock(heap, centre, world, free, carries) {
  for (let rejected = 0; rejected < MAX_REJECTED; rejected++) {
    const {dx, dz} = heapCell(heap.n++), x = centre.x + dx, z = centre.z + dz, top = world.topY(x, z);
    if (top >= 0 && free(x, z) && carries(world.getBlock(x, top, z))) return {x, y: top + 1, z};
  }
  throw new Error(`spoil heap: ${MAX_REJECTED} columns in a row cannot carry a block (water, trees, lots or lanes round the heap ground)`);
}
