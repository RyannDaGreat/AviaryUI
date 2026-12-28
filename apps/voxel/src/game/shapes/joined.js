/**
 * Joined blocks: the one class for blocks whose shape depends on the blocks around them in all six directions (pipes, channels, cacti, and the machine
 * pieces that sit on them: lamps, hand wheels, levers, flat lights). A joined block stores nothing about its neighbours: the arms it has are read from the
 * six blocks around it whenever it is meshed, collided with or aimed at, the same way connect.js does it for fences, but in all three axes, so a pipe can
 * turn up a wall as well as run along a floor.
 *
 * A new kind of block is data only: a block definition names a `style` (a row of JOIN_STYLES below: how thick its arms are, what its middle looks like, whether
 * a straight run is one bar, whether it clips to a wall, floor or ceiling) plus a `group` and the list of groups it `links` to. The model for every pattern of
 * joined neighbours is derived from the style, and cached per block by the pattern (shapes/runtime.js), so nothing is built per cell while meshing.
 *
 * Boxes are [x0, y0, z0, x1, y1, z1, part] in 16ths of a block. `part` names the material: "p" the body (pipe, cactus), "f" a fitting (coupling, collar,
 * strap), "g" glass, "m" a moving part (the pointer of a wheel, the knob of a lever). The block definition maps each part to six tile layers.
 */

import {columnModel} from "./columns.js";

/** Cell edge in 16ths. */
const CELL = 16;
/** Arm directions in the mesher's face order: +x -x +y -y +z -z. */
export const JOIN_DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** The floor side: -y. */
const FLOOR = 3;
/** Orders in which a piece looks for a solid block to lie against (indices into JOIN_DIRS): a pipe is clipped to a wall before the floor; a lamp or lever stands on the floor before it hangs on a wall; a flat light lies on the ceiling first; a plant roots in the ground only. */
const WALL_FIRST = [0, 1, 4, 5, 3, 2], FLOOR_FIRST = [3, 0, 1, 4, 5, 2], CEILING_FIRST = [2, 0, 1, 4, 5, 3], GROUND_ONLY = [FLOOR];

/**
 * A lamp that has this many lamps of its group touching it is part of a lit mass (a ceiling, a block, a wall of lamps that was a cube of light) and fills its cell
 * (the block's own tile on a cube, as before the lamps became lamp models); one neighbour is a pair of lamps, which stay lamps.
 */
const MASS_ARMS = 2;

/** The cube of a coupling: one voxel bigger on each side than the pipe it joins. */
const COUPLING = [[4, 4, 4, 12, 12, 12, "f"]];

/**
 * Pure function. A lamp drawn with its base on the floor: base plate and neck, a glass bulb in a cage of four posts, a cap and a finial.
 * @example lampBoxes().length // 9
 */
const lampBoxes = () => [
  [3, 0, 3, 13, 2, 13, "f"], [6, 2, 6, 10, 3, 10, "f"], [5, 3, 5, 11, 13, 11, "g"],
  [4, 3, 4, 5, 13, 5, "f"], [11, 3, 4, 12, 13, 5, "f"], [4, 3, 11, 5, 13, 12, "f"], [11, 3, 11, 12, 13, 12, "f"],
  [4, 13, 4, 12, 14, 12, "f"], [6, 14, 6, 10, 15, 10, "f"],
];
/** Pure function. A valve body with a stem and a flat hand wheel (two crossed bars read as a round rim from above), a hub and a pointer one voxel proud toward +x (state 0) or +z (state 1). */
const wheelBoxes = state => [
  [4, 4, 4, 12, 12, 12, "f"], [7, 12, 7, 9, 13, 9, "f"], [2, 13, 5, 14, 15, 11, "p"], [5, 13, 2, 11, 15, 14, "p"], [7, 15, 7, 9, 16, 9, "f"],
  state === 0 ? [8, 15, 7, 14, 16, 9, "m"] : [7, 15, 8, 9, 16, 14, "m"],
];
/** Pure function. A lever drawn on the floor: base plate, pivot, a handle stepping out to -x (state 0) or +x (state 1) and a knob. */
const leverBoxes = state => {
  const off = [[3, 0, 3, 13, 2, 13, "f"], [6, 2, 6, 10, 4, 10, "f"], [6, 4, 7, 9, 6, 9, "p"], [5, 6, 7, 8, 9, 9, "p"], [4, 9, 7, 7, 12, 9, "p"], [2, 11, 6, 6, 14, 10, "m"]];
  return state === 0 ? off : off.map(([x0, y0, z0, x1, y1, z1, part]) => [CELL - x1, y0, z0, CELL - x0, y1, z1, part]);
};
/** Pure function. A flat light: a frame on its support and a glass plate in it. */
const panelBoxes = () => [[0, 0, 0, CELL, 2, CELL, "f"], [2, 2, 2, 14, 3, 14, "g"]];

/**
 * The styles. Fields:
 *   arm     [lo, hi]: thickness of an arm on both cross axes
 *   node    state => boxes: the middle, drawn unless a straight run is drawn as one bar
 *   bar     a straight run (two opposite arms) is one bar through the cell instead of the middle and two arms
 *   collar  {along, size}: a ring in the middle of a straight bar (position along the pipe, and across it)
 *   strap   {thick, order, maxArms, part}: a stub from the middle to a solid neighbour (clip, root), looked for in `order`, drawn when there are at most `maxArms` arms
 *   custom  (arms, state) => boxes: the whole model, for a style that is not a node with arms (shapes/columns.js)
 *   turned  order: the middle is drawn with its base on the floor and turned to lie on the first solid neighbour of this order (the floor when there is none)
 */
export const JOIN_STYLES = {
  pipe: {arm: [5, 11], node: () => COUPLING, bar: true, collar: {along: [7, 9], size: [4, 12]}, strap: {thick: [6, 10], order: WALL_FIRST, maxArms: 2, part: "f"}},
  cactus: {arm: [3, 13], node: () => [[3, 3, 3, 13, 13, 13, "p"]], bar: true, strap: {thick: [3, 13], order: GROUND_ONLY, maxArms: 6, part: "p"}},
  lamp: {arm: [5, 11], node: lampBoxes, turned: FLOOR_FIRST},
  glow: {arm: [5, 11], node: lampBoxes, turned: FLOOR_FIRST, mass: MASS_ARMS},
  wheel: {arm: [5, 11], node: wheelBoxes},
  lever: {arm: [5, 11], node: leverBoxes, turned: FLOOR_FIRST},
  panel: {arm: [5, 11], node: panelBoxes, turned: CEILING_FIRST},
  column: {arm: [2, 14], custom: columnModel},
};

/**
 * Pure function. A box that spans [lo, hi] on the axis `axis` and [c0, c1] on both other axes.
 *
 * @example slab(0, 0, 16, 5, 11, "p") // [0, 5, 5, 16, 11, 11, "p"]
 * @example slab(1, 12, 16, 4, 12, "f") // [4, 12, 4, 12, 16, 12, "f"]
 */
export function slab(axis, lo, hi, c0, c1, part) {
  const a = [c0, c0, c0], b = [c1, c1, c1];
  a[axis] = lo; b[axis] = hi;
  return [...a, ...b, part];
}

/**
 * Pure function. The arm in one direction: from the middle of the cell out to its edge. It starts at the middle, not at the edge of the coupling, so an arm is
 * always longer than it is thick; the mesher relies on that to run the stripe of a tile along the pipe (mesher.js grainTurns).
 *
 * @param {{arm: number[]}} style
 * @param {number} dir - index into JOIN_DIRS
 * @example armBox(JOIN_STYLES.pipe, 0) // [8, 5, 5, 16, 11, 11, "p"]
 * @example armBox(JOIN_STYLES.pipe, 1) // [0, 5, 5, 8, 11, 11, "p"]
 */
export function armBox(style, dir) {
  const axis = dir >> 1, [lo, hi] = style.arm;
  return (dir & 1) === 0 ? slab(axis, CELL / 2, CELL, lo, hi, "p") : slab(axis, 0, CELL / 2, lo, hi, "p");
}

/**
 * Pure function. A box list turned so that its floor (-y) lies against the side `support` of the cell.
 *
 * @param {number[][]} boxes - boxes drawn with the base on -y
 * @param {number} support - JOIN_DIRS index of the side the base lies against (3 is the floor: no change)
 * @returns {number[][]} (extra elements of a box, its part name, are kept)
 *
 * @example orient([[3, 0, 3, 13, 2, 13, "f"]], 3) // [[3, 0, 3, 13, 2, 13, "f"]]
 * @example orient([[3, 0, 3, 13, 2, 13, "f"]], 2) // [[3, 14, 3, 13, 16, 13, "f"]] (hung from the ceiling)
 * @example orient([[3, 0, 3, 13, 2, 13, "f"]], 1) // [[0, 3, 3, 2, 13, 13, "f"]] (on the wall at -x)
 * @example orient([[3, 0, 3, 13, 2, 13, "f"]], 0) // [[14, 3, 3, 16, 13, 13, "f"]] (on the wall at +x)
 */
export function orient(boxes, support) {
  const turn = [
    ([x0, y0, z0, x1, y1, z1, ...r]) => [CELL - y1, x0, z0, CELL - y0, x1, z1, ...r],
    ([x0, y0, z0, x1, y1, z1, ...r]) => [y0, x0, z0, y1, x1, z1, ...r],
    ([x0, y0, z0, x1, y1, z1, ...r]) => [x0, CELL - y1, z0, x1, CELL - y0, z1, ...r],
    box => box,
    ([x0, y0, z0, x1, y1, z1, ...r]) => [x0, z0, CELL - y1, x1, z1, CELL - y0, ...r],
    ([x0, y0, z0, x1, y1, z1, ...r]) => [x0, z0, y0, x1, z1, y1, ...r],
  ][support];
  return boxes.map(turn);
}

/**
 * Pure function. Visual boxes of a joined block.
 *
 * Shapes by arm count: no arm is the bare middle; two opposite arms of a `bar` style are one straight bar (with a collar ring in the middle for a pipe); anything
 * else (an end, an elbow, a tee, a cross) is the middle with an arm to each joined side. A `turned` style keeps its middle on every pattern and is turned to lie
 * on its support; a `strap` style grows a stub to its support when it has at most `maxArms` arms.
 *
 * @param {string} styleName - key of JOIN_STYLES
 * @param {boolean[]} arms - joined neighbour per JOIN_DIRS entry
 * @param {{state?: number, support?: number}} [o] - the wheel or lever setting, and the JOIN_DIRS index of the side the piece lies against (see supportSide; -1 for none)
 * @returns {number[][]} boxes with a part name as the 7th element
 *
 * @example joinedBoxes("pipe", [true, true, false, false, false, false]) // [[0, 5, 5, 16, 11, 11, "p"], [7, 4, 4, 9, 12, 12, "f"]]
 * @example joinedBoxes("pipe", [true, false, false, false, true, false]).length // 3 (an elbow: coupling and two arms)
 * @example joinedBoxes("pipe", [false, false, false, false, false, false], {support: 1}).at(-1) // [0, 6, 6, 5, 10, 10, "f"] (a lone coupling with a strap to the wall on -x)
 * @example joinedBoxes("lamp", [false, false, false, false, false, false], {support: 2})[0] // [3, 14, 3, 13, 16, 13, "f"] (a lamp hung from the ceiling)
 * @example joinedBoxes("cactus", [false, false, true, true, false, false]) // [[3, 0, 3, 13, 16, 13, "p"]] (a trunk: one bar through the cell)
 * @example joinedBoxes("cactus", [false, true, true, false, false, false]).length // 3 (the elbow where an arm turns up)
 */
export function joinedBoxes(styleName, arms, {state = 0, support = -1} = {}) {
  const style = JOIN_STYLES[styleName], [lo, hi] = style.arm;
  if (style.custom) return style.custom(arms, state);
  const joined = [0, 1, 2, 3, 4, 5].filter(d => arms[d]);
  if (style.mass && joined.length >= style.mass) return [[0, 0, 0, CELL, CELL, CELL, "g"]];
  const straight = style.bar && joined.length === 2 && (joined[0] >> 1) === (joined[1] >> 1);
  const out = [];
  if (straight) {
    const axis = joined[0] >> 1, {collar} = style;
    out.push(slab(axis, 0, CELL, lo, hi, "p"));
    if (collar) out.push(slab(axis, collar.along[0], collar.along[1], collar.size[0], collar.size[1], "f"));
  } else {
    const middle = style.node(state);
    out.push(...(style.turned ? orient(middle, support < 0 ? FLOOR : support) : middle));
    if (!style.mass) for (const d of joined) out.push(armBox(style, d)); // lamps of a mass do not reach for each other
  }
  const strap = style.strap;
  if (strap && support >= 0 && joined.length <= strap.maxArms && !arms[support]) {
    const axis = support >> 1, positive = (support & 1) === 0, [t0, t1] = strap.thick;
    out.push(slab(axis, positive ? hi : 0, positive ? CELL : lo, t0, t1, strap.part));
  }
  return out;
}

/**
 * Pure function. The side a piece lies against: the first solid full neighbour in the order of its style that is not one of its arms. A turned piece falls back
 * to the floor; any other piece has none (-1).
 *
 * @param {string} styleName
 * @param {boolean[]} arms - joined neighbour per direction
 * @param {boolean[]} solid - whether each neighbour is a solid full block
 * @returns {number} index into JOIN_DIRS, or -1
 *
 * @example supportSide("pipe", [false, false, false, false, false, false], [false, true, false, true, false, false]) // 1 (the wall on -x before the floor)
 * @example supportSide("lamp", [false, false, false, false, false, false], [false, true, false, true, false, false]) // 3 (the floor before the wall)
 * @example supportSide("pipe", [false, true, false, false, false, false], [false, true, false, false, false, false]) // -1 (that side is an arm)
 * @example supportSide("panel", [false, false, false, false, false, false], [false, false, true, false, false, false]) // 2 (the ceiling)
 * @example supportSide("lever", [false, false, false, false, false, false], [false, false, false, false, false, false]) // 3 (nothing: the floor)
 * @example supportSide("cactus", [false, false, true, false, false, false], [true, false, false, true, false, false]) // 3 (rooted in the ground, not clipped to a wall)
 */
export function supportSide(styleName, arms, solid) {
  const style = JOIN_STYLES[styleName], order = style.turned ?? style.strap?.order ?? [];
  const found = order.find(d => solid[d] && !arms[d]) ?? -1;
  return found < 0 && style.turned ? FLOOR : found;
}

/**
 * Pure function. Whether a joined block joins the block next to it.
 *
 * @param {{joined: {links: string[]}}} d - the block's definition
 * @param {{joined?: {group: string}}|null} nd - the neighbour's definition (null for air or an unloaded cell)
 * @returns {boolean}
 *
 * @example joinsGroup({joined: {links: ["sap"]}}, {joined: {group: "sap"}}) // true
 * @example joinsGroup({joined: {links: ["sap"]}}, {joined: {group: "brine"}}) // false
 * @example joinsGroup({joined: {links: ["sap"]}}, null) // false
 */
export const joinsGroup = (d, nd) => !!nd?.joined && d.joined.links.includes(nd.joined.group);
