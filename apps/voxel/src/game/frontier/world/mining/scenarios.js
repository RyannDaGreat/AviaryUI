/**
 * Scripted mines for the miner's tests (node and browser): a block of stone with carved galleries, torches, ore and hazards. Each returns {world, door, known?, ore}.
 * `door` is the node the miner starts and ends at; `ore` the cells of ore placed; `known` ore the town knows of though the miner cannot see it yet.
 */
import {ID} from "../../../blocks.js";
import {GridWorld} from "./standin.js";

/** The y of the galleries' floor level in every scripted mine (the rock stands on bedrock at y 0, so the mine can go 20 blocks down). */
export const FLOOR = 20;

/** Pure function. Whether (x, y, z) is in the box [x0, y0, z0, x1, y1, z1] (inclusive). @example inBox(1, 1, 1, [0, 0, 0, 2, 2, 2]) // true */
const inBox = (x, y, z, [x0, y0, z0, x1, y1, z1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1;

/**
 * Pure function (builds a world). Rock everywhere (stone; bedrock at y <= 0) with `air` boxes carved out and `fill` ([box, blockId] pairs, later ones win) and single `cells` ([x, y, z, id]) set.
 * @example rockWith({air: [[0, 10, 0, 5, 11, 0]]}).getBlock(3, 10, 0) // 0 (air)
 */
export function rockWith({air = [], fill = [], cells = []}) {
  const single = new Map(cells.map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
  return new GridWorld((x, y, z) => {
    const one = single.get(`${x},${y},${z}`); if (one !== undefined) return one;
    let id = y <= 0 ? ID.bedrock : ID.stone;
    if (air.some(b => inBox(x, y, z, b))) id = 0;
    for (const [b, bid] of fill) if (inBox(x, y, z, b)) id = bid;
    return id;
  });
}

/** Pure function. Torches along a gallery at the floor level: cells [x, FLOOR, z, torch] for each x in the list. */
const torchesAt = (xs, z = 0, y = FLOOR) => xs.map(x => [x, y, z, ID.torch]);

/** A straight gallery (1 wide, 2 high) along +x from the door at x = 0 with torches every 6, to `len`, and its end wall carrying ore. */
function gallery(len) { return {air: [[-1, FLOOR, 0, len, FLOOR + 1, 0]], cells: [...torchesAt(Array.from({length: Math.floor(len / 6) + 1}, (_, i) => i * 6)), [len + 1, FLOOR, 0, ID.copper_ore]]}; }

/** (a) A gallery with a chasm `width` blocks wide across it (floor gone to the bedrock), ore beyond. Torches on both sides. */
export function chasm(width) {
  const g = gallery(40), x0 = 12;
  return {world: rockWith({air: [...g.air, [x0, 1, 0, x0 + width - 1, FLOOR - 1, 0]], cells: g.cells.filter(c => !(c[0] >= x0 && c[0] < x0 + width)).concat(torchesAt([x0 + width + 1, x0 + width + 7]))}), door: {x: 0, y: FLOOR, z: 0}, ore: [[41, FLOOR, 0]]};
}

/** (b) A gallery to a shaft `depth` blocks deep (two cells wide, so torches have room). A block of gold ore stands on the shaft's floor: its top face shows from the lip (gold gleams, so it is seen by its own light). */
export function drop(depth) {
  const bottom = FLOOR - depth, sx = 6;
  return {world: rockWith({air: [[-1, FLOOR, 0, sx + 1, FLOOR + 1, 0], [sx, bottom, 0, sx + 1, FLOOR, 0]], cells: [...torchesAt([0, 4]), [sx + 1, bottom, 0, ID.gold_ore]]}), door: {x: 0, y: FLOOR, z: 0}, ore: [[sx + 1, bottom, 0]], oreItem: "gold_nugget"};
}

/** (c) A gallery that ends in a pocket of `liquid` (a block id, lava or water) filling it, a cavity beyond with ore on its far wall. The ore shows across the liquid (lava glows, water is clear). */
export function pocket(liquid) {
  const g = gallery(14);
  return {world: rockWith({air: [...g.air, [15, FLOOR, 0, 17, FLOOR + 1, 0], [18, FLOOR, 0, 20, FLOOR + 1, 0]], fill: [[[15, FLOOR, 0, 17, FLOOR + 1, 0], liquid]], cells: [...g.cells.filter(c => c[0] < 15), [21, FLOOR, 0, ID.copper_ore], [19, FLOOR + 1, 0, ID.torch]]}), door: {x: 0, y: FLOOR, z: 0}, ore: [[21, FLOOR, 0]]};
}

/** (d) A gallery whose last stretch lies under a roof of gravel, the ore in its end wall under gravel. The ore is seen from the gallery. */
export function gravelRoof() {
  return {world: rockWith({air: [[-1, FLOOR, 0, 7, FLOOR + 1, 0]], fill: [[[8, FLOOR + 1, -2, 14, FLOOR + 6, 2], ID.gravel]], cells: [...torchesAt([0, 5]), [8, FLOOR, 0, ID.copper_ore]]}), door: {x: 0, y: FLOOR, z: 0}, ore: [[8, FLOOR, 0]]};
}

/** (e) A gallery that is a dead end (nothing in it), ore in the rock off to one side that only a side gallery exposes. */
export function deadEnd() {
  const g = gallery(10);
  return {world: rockWith({air: g.air, cells: [...g.cells.filter(c => c[3] === ID.torch), [14, FLOOR, 6, ID.copper_ore]]}), door: {x: 0, y: FLOOR, z: 0}, ore: [[14, FLOOR, 6]]};
}

/** The dark test: a long lit gallery with ore at the end. */
export function longGallery() { const g = gallery(30); return {world: rockWith(g), door: {x: 0, y: FLOOR, z: 0}, ore: [[31, FLOOR, 0]]}; }
