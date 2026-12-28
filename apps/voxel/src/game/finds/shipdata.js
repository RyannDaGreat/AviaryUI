/**
 * Box lists of the flying machines of the world: a brass-and-canvas airship and a sleek starship. Plain data (no three.js), so the structure
 * generator can put a moored airship in a record while the sky traffic (skyships.js) builds the same models for flyovers.
 * A box is [x, y, z, width, height, depth, "#colour", glows?] around the model's middle; the nose points toward -z.
 */

/** Colours of the airship: canvas, stripe, wood, brass, rope, lamp light. */
const CANVAS = "#d9ccb0", STRIPE = "#a8472f", WOOD = "#6a4a2c", BRASS = "#c8a050", ROPE = "#3a2a1a", LAMP = "#ffd070";
/** Colours of the starship: hull, wing, dark glass, engine glow. */
const HULL = "#d8dde4", WING = "#aab2bd", GLASS = "#8fdcff", ENGINE = "#7fd8ff", NAVY = "#3a4a6a";

/**
 * Pure function. The boxes of the airship: a canvas envelope with a stripe and tail fins, hung gondola with a brass rail, lamps and a stern prop.
 *
 * @param {number} [scale] - size factor (1 is a 14 block long envelope)
 * @returns {Array<Array<number|string|boolean>>}
 *
 * @example airshipBoxes().length // 22
 * @example airshipBoxes(2)[0][5] // 16
 */
export function airshipBoxes(scale = 1) {
  const boxes = [
    [0, 0, 0, 3.6, 3.2, 8, CANVAS], [0, 0, -5, 2.6, 2.4, 2.6, CANVAS], [0, 0, 5, 2.6, 2.4, 2.6, CANVAS],
    [0, 0.1, -6.8, 1.6, 1.4, 1.2, CANVAS], [0, 0.1, 6.8, 1.6, 1.4, 1.2, CANVAS],
    [0, 1.62, 0, 0.5, 0.1, 9, STRIPE], [0, -1.62, 0, 0.5, 0.1, 9, STRIPE],
    [0, -2.4, 0.5, 1.6, 1.0, 4.6, WOOD], [0, -1.82, 0.5, 1.8, 0.2, 4.8, BRASS],
    [-1.0, -1.4, -1, 0.08, 1.6, 0.08, ROPE], [1.0, -1.4, -1, 0.08, 1.6, 0.08, ROPE], [-1.0, -1.4, 2, 0.08, 1.6, 0.08, ROPE], [1.0, -1.4, 2, 0.08, 1.6, 0.08, ROPE],
    [0, 0.9, 7.4, 0.15, 2.2, 1.6, STRIPE], [0, 0.2, 7.4, 3.0, 0.15, 1.6, STRIPE],
    [0, -2.4, 3.2, 0.3, 0.3, 0.4, BRASS], [0, -2.4, 3.55, 1.6, 0.15, 0.1, WOOD],
    [0, -2.0, -2.0, 0.3, 0.3, 0.3, LAMP, true], [0, 0.4, 8.1, 0.3, 0.3, 0.3, LAMP, true],
    [-0.85, -2.4, 0, 0.05, 0.4, 0.6, LAMP, true], [0.85, -2.4, 0, 0.05, 0.4, 0.6, LAMP, true], [0, -2.9, 0.5, 1.2, 0.12, 3.8, BRASS],
  ];
  return boxes.map(([x, y, z, w, h, d, c, g]) => [x * scale, y * scale, z * scale, w * scale, h * scale, d * scale, c, ...(g ? [true] : [])]);
}

/**
 * Pure function. The boxes of the starship: a long pale hull with a tapering nose, swept wings, a tail fin, a glass canopy and glowing engines.
 *
 * @param {number} [scale] - size factor (1 is a 14 block long hull)
 * @returns {Array<Array<number|string|boolean>>}
 *
 * @example starshipBoxes().length // 14
 */
export function starshipBoxes(scale = 1) {
  const boxes = [
    [0, 0, 0, 1.6, 1.2, 14, HULL], [0, 0, -8, 1.1, 0.9, 3, HULL], [0, 0, -10, 0.6, 0.5, 2, WING],
    [-2.6, -0.2, 2, 3.4, 0.12, 3.2, WING], [2.6, -0.2, 2, 3.4, 0.12, 3.2, WING],
    [0, 1.0, 5, 0.12, 1.4, 2.2, NAVY], [0, 0.5, -4.5, 0.8, 0.4, 2, GLASS, true],
    [-0.7, 0, 7.2, 0.5, 0.5, 0.6, ENGINE, true], [0.7, 0, 7.2, 0.5, 0.5, 0.6, ENGINE, true],
    [-0.7, 0, 7.8, 0.3, 0.3, 0.8, ENGINE, true], [0.7, 0, 7.8, 0.3, 0.3, 0.8, ENGINE, true],
    [0, -0.7, 0, 0.5, 0.2, 8, NAVY], [-4.1, -0.2, 3, 0.3, 0.3, 0.3, ENGINE, true], [4.1, -0.2, 3, 0.3, 0.3, 0.3, STRIPE, true],
  ];
  return boxes.map(([x, y, z, w, h, d, c, g]) => [x * scale, y * scale, z * scale, w * scale, h * scale, d * scale, c, ...(g ? [true] : [])]);
}

/** Colours of the space probe: gold foil, white dish, grey boom, blue solar cell, a small status lamp. */
const FOIL = "#c8a24a", DISH = "#e4e6ea", BOOM = "#8a909a", SOLAR = "#2a3f78", STATUS = "#7fffa0";

/**
 * Pure function. The boxes of the space probe of an airless sky: a foil-wrapped box with a square dish on its nose, two solar wings on booms, a mast and a status lamp.
 * It is a far model (finds/skyships.js, hundreds of blocks up): the same design stands on the ground as blocks in space/moonsites.js.
 *
 * @param {number} [scale] - size factor (1 is a 2 block wide body with a 7 block span)
 * @returns {Array<Array<number|string|boolean>>}
 *
 * @example probeBoxes().length // 11
 * @example probeBoxes(3)[0][3] // 4.8
 */
export function probeBoxes(scale = 1) {
  const boxes = [
    [0, 0, 0, 1.6, 1.4, 1.6, FOIL], [0, 0.72, 0, 1.7, 0.12, 1.7, DISH],
    [0, 0.2, -1.3, 2.4, 2.4, 0.14, DISH], [0, 0.2, -1.9, 0.12, 0.12, 1.2, BOOM],
    [-2.7, 0, 0.2, 3.4, 0.08, 1.5, SOLAR], [2.7, 0, 0.2, 3.4, 0.08, 1.5, SOLAR], [-1.1, 0, 0.2, 0.6, 0.1, 0.1, BOOM], [1.1, 0, 0.2, 0.6, 0.1, 0.1, BOOM],
    [0.4, 1.4, 0.4, 0.08, 1.4, 0.08, BOOM], [0.4, 2.15, 0.4, 0.2, 0.2, 0.2, STATUS, true], [0, 0, 0.95, 0.5, 0.5, 0.3, BOOM],
  ];
  return boxes.map(([x, y, z, w, h, d, c, g]) => [x * scale, y * scale, z * scale, w * scale, h * scale, d * scale, c, ...(g ? [true] : [])]);
}
