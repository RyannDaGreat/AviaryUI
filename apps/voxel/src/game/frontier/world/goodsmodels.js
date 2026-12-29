/**
 * Frontier goods models: pixel-voxel box models of every good the town sim makes, the dishes the cooks serve, and the props of the
 * workplaces (baskets, sacks, crates). So that nothing a gnome makes is only a number: a stranger names each model at a glance from
 * 3 to 8 blocks away.
 *
 * NOT APPROVED BY OWNER: every colour, size and box in this file is invented (art first draft). The owner has not seen it.
 *
 * Format: the same as occupations/gear.js GOOD_BOXES. A model is an array of boxes `{size: [w, h, d], at: [x, y, z], hex}` in blocks.
 * The model lies on a flat surface: the centre of its footprint is x=0, z=0 and y=0 is the surface (a box of height h at y=h/2 sits on it).
 * Goods and dishes fit 0.44 x 0.44 x 0.5 blocks so four fit on one shelf block (2x2 slots). Props may reach 0.5 wide.
 * The data below is written in PIXELS of 1/32 block (see `box`), so one pixel is the size of the finest detail.
 * Pure data and pure helpers: no three.js import.
 */

/** One pixel of the models, in blocks. */
export const PIXEL = 1 / 32;

/** The goods of the Frontier sim, in sim order. */
export const SIM_GOODS = ["grain", "fish", "bread", "wood", "plank", "stone", "ore", "tools", "paper", "fireworks"];

/**
 * Stock at which a shelf is full (log scale). Chosen to make a big town's stock (about 15000 units) fill a shelf.
 * Not approved by owner.
 */
export const FULL_STOCK = 10000;

/**
 * Pure function. One box, written in pixels: centre x, BOTTOM y, centre z, then width, height, depth.
 *
 * @param {number} x - centre x in pixels
 * @param {number} y - bottom y in pixels (0 = the surface)
 * @param {number} z - centre z in pixels
 * @param {number} w - size along x in pixels
 * @param {number} h - size along y in pixels
 * @param {number} d - size along z in pixels
 * @param {string} hex - "#rrggbb"
 * @returns {{size: number[], at: number[], hex: string}} the box in blocks
 *
 * @example box(0, 0, 0, 8, 4, 8, "#fff") // {size: [0.25, 0.125, 0.25], at: [0, 0.0625, 0], hex: "#fff"}
 */
export const box = (x, y, z, w, h, d, hex) => ({
  size: [w * PIXEL, h * PIXEL, d * PIXEL],
  at: [x * PIXEL, (y + h / 2) * PIXEL, z * PIXEL],
  hex,
});

/**
 * Pure function. Moves boxes (in blocks) by an offset in pixels. Does not change the input.
 *
 * @param {Array<{size: number[], at: number[], hex: string}>} boxes
 * @param {number} dx - pixels
 * @param {number} dy - pixels
 * @param {number} dz - pixels
 * @returns {Array<{size: number[], at: number[], hex: string}>}
 *
 * @example shift([box(0, 0, 0, 2, 2, 2, "#fff")], 4, 0, 0)[0].at // [0.125, 0.03125, 0]
 */
export const shift = (boxes, dx, dy, dz) =>
  boxes.map(b => ({size: b.size, at: [b.at[0] + dx * PIXEL, b.at[1] + dy * PIXEL, b.at[2] + dz * PIXEL], hex: b.hex}));

/**
 * Pure function. The tops of the box list: its highest point in blocks.
 *
 * @param {Array<{size: number[], at: number[]}>} boxes
 * @returns {number}
 *
 * @example heightOf([box(0, 0, 0, 2, 8, 2, "#fff")]) // 0.25
 */
export const heightOf = boxes => Math.max(...boxes.map(b => b.at[1] + b.size[1] / 2));

/**
 * Pure function. Width and depth of the bounding box of the box list, in blocks.
 *
 * @param {Array<{size: number[], at: number[]}>} boxes
 * @returns {{w: number, d: number}}
 *
 * @example footprintOf([box(0, 0, 0, 8, 2, 4, "#fff")]) // {w: 0.25, d: 0.125}
 */
export const footprintOf = boxes => ({w: extent(boxes, 0), d: extent(boxes, 2)});

/**
 * Pure function. Length of the bounding box of the box list along one axis, in blocks.
 *
 * @param {Array<{size: number[], at: number[]}>} boxes
 * @param {number} axis - 0 = x, 1 = y, 2 = z
 * @returns {number}
 *
 * @example extent([box(-4, 0, 0, 2, 2, 2, "#fff"), box(4, 0, 0, 2, 2, 2, "#fff")], 0) // 0.3125
 */
const extent = (boxes, axis) => Math.max(...boxes.map(b => b.at[axis] + b.size[axis] / 2)) - Math.min(...boxes.map(b => b.at[axis] - b.size[axis] / 2));

/**
 * Pure function. Moves a model so the middle of its bounding box (x and z) is at the centre, y untouched. Does not change the input.
 *
 * @param {Array<{size: number[], at: number[], hex: string}>} boxes
 * @returns {Array<{size: number[], at: number[], hex: string}>}
 *
 * @example centred([box(0, 0, 0, 2, 2, 2, "#fff"), box(6, 0, 0, 2, 2, 2, "#fff")])[0].at // [-0.09375, 0.03125, 0]
 */
export const centred = boxes => {
  const mid = axis => Math.max(...boxes.map(b => b.at[axis] + b.size[axis] / 2)) / 2 + Math.min(...boxes.map(b => b.at[axis] - b.size[axis] / 2)) / 2;
  return shift(boxes, -mid(0) / PIXEL, 0, -mid(2) / PIXEL);
};

/**
 * Pure function. Centres every model of a table.
 *
 * @param {Record<string, Array<{size: number[], at: number[], hex: string}>>} table
 * @returns {Record<string, Array<{size: number[], at: number[], hex: string}>>}
 *
 * @example centreAll({a: [box(0, 0, 0, 2, 2, 2, "#fff")]}).a.length // 1
 */
const centreAll = table => Object.fromEntries(Object.entries(table).map(([name, boxes]) => [name, centred(boxes)]));

// ---- palette (invented, not approved by owner): 2-3 shades per object, no gradients ----
const WOOD = "#8a5a30", WOOD_LIGHT = "#c8964e", WOOD_DARK = "#6a4a2a", END_GRAIN = "#d8b878", END_RING = "#a8803f";
const FISH_BLUE = "#7a9ab0", FISH_FIN = "#4a6a82", FISH_BELLY = "#d8e4ea";
const STEEL = "#a0a6ae", STEEL_DARK = "#70767e";
const GOLD = "#e8c040", GOLD_LIGHT = "#f0d058", STRAW = "#d0a838";
const WHITE = "#f4f2e8", WHITE_SHADE = "#d8d6cc", PLATE = "#f0f0e8";
const WICKER = "#a8783a", WICKER_DARK = "#8a5e2a";
const ROCK = "#8a8e94", ROCK_LIGHT = "#aab0b6", ROCK_DARK = "#6e7278";
const DARK_ROCK = "#4a4048", DARK_ROCK_LIGHT = "#5a4e56", FLECK = "#e8901c", FLECK_GOLD = "#f2c230";
const BLACK = "#202024", RED = "#c83a3a", WORM = "#d88a8a";

/**
 * Pure function. A whole fish lying on its belly, nose to -x, tail to +x (`length` pixels of body, 5 wide). Blue back, silver belly,
 * a narrower head with an eye on each side, a dorsal fin, side fins and a tail fin on a thin stem.
 *
 * @param {number} length - body length in pixels (default 7); the whole fish is length + 6.5 long
 * @returns {Array<{size: number[], at: number[], hex: string}>} 11 boxes
 *
 * @example fishBoxes(7).length // 11
 */
export const fishBoxes = (length = 7) => {
  const half = length / 2, head = -half - 1, stem = half + 1, tail = half + 2.75;
  return [
    box(0, 0, 0, length, 2, 5, FISH_BELLY),
    box(0, 2, 0, length, 3, 5, FISH_BLUE),
    box(head, 1, 0, 2, 4, 4, FISH_BLUE),
    box(head - 1.5, 2, 0, 1, 2, 2, FISH_BLUE),
    box(stem, 1, 0, 2, 3, 3, FISH_BLUE),
    box(tail, 0, 0, 1.5, 6, 1, FISH_FIN),
    box(0, 5, 0, 4, 2, 1, FISH_FIN),
    box(head + 1, 1, 3, 2, 1, 1, FISH_FIN), box(head + 1, 1, -3, 2, 1, 1, FISH_FIN),
    box(head, 3, 2.25, 1, 1, 0.5, BLACK), box(head, 3, -2.25, 1, 1, 0.5, BLACK),
  ];
};

/**
 * Pure function. A log lying along x: an octagon from two crossed boxes, bark, pale end caps with a darker ring.
 *
 * @param {number} length - pixels along x including the end caps
 * @param {number} girth - pixels across (width and height)
 * @returns {Array<{size: number[], at: number[], hex: string}>} 9 boxes, rests on y=0, centred
 *
 * @example logBoxes(14, 7).length // 9
 */
export const logBoxes = (length, girth) => {
  const body = length - 2, end = body / 2 + 0.5, inner = girth - 2;
  return [
    box(0, 0, 0, body, girth, inner, WOOD_DARK),
    box(0, 1, 0, body, inner, girth, WOOD_DARK),
    box(0, girth - 1, 0, body - 2, 1, inner - 2, WOOD),
    box(-end, 1, 0, 1, inner, inner, END_GRAIN),
    box(end, 1, 0, 1, inner, inner, END_GRAIN),
    box(-end - 0.25, 2, 0, 0.5, inner - 2, inner - 2, END_RING),
    box(end + 0.25, 2, 0, 0.5, inner - 2, inner - 2, END_RING),
    box(-end, 0, 0, 1, 1, inner, END_GRAIN),
    box(end, 0, 0, 1, 1, inner, END_GRAIN),
  ];
};

/**
 * Pure function. A hollow rectangular rim (four boxes), open in the middle so the contents show.
 *
 * @param {number} w - outer width in pixels
 * @param {number} d - outer depth in pixels
 * @param {number} y - bottom y in pixels
 * @param {string} hex
 * @returns {Array<{size: number[], at: number[], hex: string}>} 4 boxes, 1 pixel thick and high
 *
 * @example rimBoxes(10, 8, 7, "#fff").length // 4
 */
export const rimBoxes = (w, d, y, hex) => [
  box(0, y, -(d - 1) / 2, w, 1, 1, hex), box(0, y, (d - 1) / 2, w, 1, 1, hex),
  box(-(w - 1) / 2, y, 0, 1, 1, d - 2, hex), box((w - 1) / 2, y, 0, 1, 1, d - 2, hex),
];

/**
 * Pure function. A wicker basket (open top, woven bands, a rim ring) of a given size.
 *
 * @param {number} w - pixels along x
 * @param {number} h - pixels high
 * @param {number} d - pixels along z
 * @returns {Array<{size: number[], at: number[], hex: string}>} 8 boxes, centred, base on y=0
 *
 * @example basketBoxes(12, 7, 10).length // 8
 */
export const basketBoxes = (w, h, d) => [
  box(0, 0, 0, w, h, d, WICKER),
  box(0, 2, 0, w + 1, 1, d + 1, WICKER_DARK),
  box(0, h - 3, 0, w + 1, 1, d + 1, WICKER_DARK),
  box(0, 0, 0, w + 1, 1, d + 1, WICKER_DARK),
  ...rimBoxes(w + 1, d + 1, h, WOOD),
];

/**
 * Pure function. A little tied sack: body, a pinched neck, a rope band.
 *
 * @param {number} w - body width and depth in pixels
 * @param {number} h - body height in pixels
 * @param {string} cloth - body colour
 * @param {string} shade - neck and rope colour
 * @returns {Array<{size: number[], at: number[], hex: string}>} 5 boxes, centred, base on y=0
 *
 * @example sackBoxes(10, 9, "#c9a46a", "#a8864e").length // 5
 */
export const sackBoxes = (w, h, cloth, shade) => [
  box(0, 0, 0, w, h, w - 2, cloth),
  box(0, 0, 0, w - 2, h - 1, w, cloth),
  box(0, h, 0, w - 4, 2, w - 5, cloth),
  box(0, h - 1, 0, w - 3, 1, w - 4, shade),
  box(0, h + 2, 0, w - 2, 1, w - 3, shade),
];

/**
 * Goods: the ten sim goods (plus a baguette variant of bread). Each fits 14 x 14 pixels (0.44 blocks) and 16 pixels (0.5 blocks) high.
 * @type {Record<string, Array<{size: number[], at: number[], hex: string}>>}
 */
export const GOOD_MODELS = centreAll({
  // a tied sack with a golden spill and wheat ears standing behind
  grain: [
    ...shift(sackBoxes(9, 9, "#c9a46a", "#a8864e"), -2, 0, 0),
    box(5, 0, 2, 5, 2, 5, GOLD),
    box(5, 2, 2, 3, 2, 3, GOLD_LIGHT),
    box(1, 0, 4, 3, 1, 3, GOLD_LIGHT),
    box(-5, 0, -5, 1, 11, 1, STRAW), box(-5, 11, -5, 2, 4, 2, GOLD),
    box(-2, 0, -5, 1, 13, 1, STRAW), box(-2, 13, -5, 2, 3, 2, GOLD),
    box(2, 0, -5, 1, 10, 1, STRAW), box(2, 10, -5, 2, 4, 2, GOLD),
  ],
  fish: fishBoxes(7),
  // a round loaf: crust base, lighter dome, three dark score cuts
  bread: [
    box(0, 0, 0, 12, 4, 12, "#b87a34"),
    box(0, 4, 0, 10, 3, 10, "#e0a850"),
    box(0, 7, 0, 6, 1, 6, "#e0a850"),
    box(-3, 7, 0, 1, 1, 8, "#8a5522"),
    box(0, 8, 0, 1, 1, 6, "#8a5522"),
    box(3, 7, 0, 1, 1, 8, "#8a5522"),
  ],
  baguette: [
    box(0, 0, 0, 14, 3, 4, "#b87a34"),
    box(0, 3, 0, 12, 2, 4, "#e0a850"),
    box(-4, 5, 0, 1, 1, 3, "#8a5522"),
    box(0, 5, 0, 1, 1, 3, "#8a5522"),
    box(4, 5, 0, 1, 1, 3, "#8a5522"),
  ],
  wood: logBoxes(14, 7),
  // three planks with air between, hand-stacked (offset) on two spacer sticks, the top one two boards
  plank: [
    box(0, 0, 0, 14, 2, 6, WOOD_LIGHT),
    box(-6, 2, 0, 2, 1, 6, WOOD_DARK), box(6, 2, 0, 2, 1, 6, WOOD_DARK),
    box(0.5, 3, 0, 13, 2, 6, "#b88642"),
    box(-5, 5, 0, 2, 1, 6, WOOD_DARK), box(5, 5, 0, 2, 1, 6, WOOD_DARK),
    box(0, 6, -1.5, 14, 2, 3, "#d8a85e"), box(0, 6, 2, 14, 2, 3, "#d8a85e"),
  ],
  // a cut block with a mortar line and a smaller block leaning beside it
  stone: [
    box(-2, 0, -1, 9, 7, 9, ROCK),
    box(-2, 7, -1, 9, 1, 9, ROCK_LIGHT),
    box(-2, 3, 3.75, 9, 1, 0.5, ROCK_DARK),
    box(5, 0, 3, 5, 4, 6, ROCK),
    box(5, 4, 3, 5, 1, 6, ROCK_LIGHT),
    box(-5, 0, 5, 3, 2, 3, ROCK_DARK),
  ],
  // dark rock with orange and gold flecks on top and sides
  ore: [
    box(-1, 0, 0, 11, 7, 10, DARK_ROCK),
    box(-2, 7, 0, 7, 4, 7, DARK_ROCK_LIGHT),
    box(5, 0, 3, 5, 4, 5, DARK_ROCK),
    box(-1, 3, 5.25, 2, 2, 0.5, FLECK), box(3, 1, 5.25, 2, 2, 0.5, FLECK_GOLD),
    box(-2, 9, 3.75, 2, 2, 0.5, FLECK_GOLD), box(1, 11, 0, 2, 1, 2, FLECK),
    box(-6.25, 4, 1, 0.5, 2, 2, FLECK), box(4, 6, 3, 2, 1, 2, FLECK_GOLD),
    box(6, 4, 5.75, 2, 1, 0.5, FLECK),
  ],
  // a hammer along x and a pickaxe along z, handles crossed in the middle: lying flat
  // a hammer and a pickaxe standing side by side, handles up: wide heads read from far away
  tools: [
    box(-4, 0, 0, 2, 13, 2, WOOD), box(-4, 13, 0, 6, 3, 4, STEEL), box(-4, 13, 0, 3, 3, 6, STEEL_DARK),
    box(3.5, 0, 0, 2, 12, 2, "#a06a38"), box(3.5, 12, 0, 7, 2, 3, STEEL), box(3.5, 14, 0, 4, 1, 3, STEEL_DARK),
    box(0.75, 10, 0, 1.5, 2, 3, STEEL_DARK), box(6.25, 10, 0, 1.5, 2, 3, STEEL_DARK),
  ],
  // a stack of white sheets with offset edges (sheet edges alternate shade) and a rolled scroll tied with a red ribbon
  paper: [
    box(-3, 0, 0, 7.5, 2, 12, WHITE_SHADE),
    box(-2.75, 2, 0.5, 7.5, 2, 12, WHITE),
    box(-3.25, 4, -0.5, 7.5, 2, 12, WHITE_SHADE),
    box(-3, 6, 0.5, 7.5, 2, 12, WHITE),
    box(-2.75, 8, 0, 7.5, 2, 12, WHITE_SHADE),
    box(-3, 10, 0, 7.5, 2, 12, WHITE),
    box(-3, 12, -3, 5, 0.5, 1, "#8a8a96"), box(-3, 12, -1, 5, 0.5, 1, "#8a8a96"), box(-3, 12, 1, 5, 0.5, 1, "#8a8a96"), box(-3, 12, 3, 3, 0.5, 1, "#8a8a96"),
    box(4.25, 1, 0, 5, 3, 12, "#f0e6c4"), box(4.25, 0, 0, 3, 5, 12, "#f0e6c4"),
    box(4.25, 1, 6.25, 3, 3, 0.5, "#c8b88a"), box(4.25, 1, -6.25, 3, 3, 0.5, "#c8b88a"),
    box(4.25, 0, 0, 5.5, 5.5, 1.5, RED), box(4.25, 5, 0, 2, 1, 2, RED),
  ],
  // three rockets (red, blue, yellow) with nose cones, fins and fuses, strapped in a bundle
  fireworks: [
    ...rocket(-3, -3, "#d83a3a", "#8a2020", 10, 1, 0),
    ...rocket(3, 0, "#3a6ad8", "#20408a", 7, 1, 0),
    ...rocket(-1, 3.5, "#f2c230", "#b08a10", 5, 0, 1),
    box(0, 2, 0, 11, 1, 11, "#5a4030"),
  ],
});

/**
 * Pure function. One upright firework rocket: tube, nose cone, fuse with a spark, one fin plane.
 *
 * @param {number} x - centre x in pixels
 * @param {number} z - centre z in pixels
 * @param {string} hex - tube colour
 * @param {string} dark - nose and fin colour
 * @param {number} tube - tube height in pixels
 * @param {number} finX - 1 if the fin plane runs along z (a fin at the left/right), else 0
 * @param {number} finZ - 1 if the fin plane runs along x
 * @returns {Array<{size: number[], at: number[], hex: string}>} 6 boxes
 *
 * @example rocket(0, 0, "#f00", "#800", 9, 1, 0).length // 6
 */
function rocket(x, z, hex, dark, tube, finX, finZ) {
  return [
    box(x, 0, z, 4, tube, 4, hex),
    box(x, tube, z, 4, 1, 4, dark),
    box(x, tube + 1, z, 2, 2, 2, dark),
    box(x, tube + 3, z, 1, 2, 1, "#e8e0c8"),
    box(x, tube + 5, z, 1, 1, 1, FLECK_GOLD),
    box(x, 0, z, finZ ? 8 : 1, 3, finX ? 8 : 1, dark),
  ];
}

/**
 * Dishes: what the cooks and the tavern serve. Plates and bowls fit 14 x 14 pixels.
 * @type {Record<string, Array<{size: number[], at: number[], hex: string}>>}
 */
export const DISH_MODELS = centreAll({
  // a wooden bowl of brown stew with veg chunks and two steam puffs
  stew: [
    box(0, 0, 0, 8, 4, 8, "#a06a3a"), box(0, 4, 0, 12, 2, 12, "#a06a3a"),
    box(0, 6, 0, 10, 1, 10, "#c8843a"),
    box(-2, 7, -1, 2, 1, 2, "#5a8a3a"), box(2, 7, 1, 2, 1, 2, "#e8d8a8"), box(1, 7, -2, 2, 1, 2, "#d86a2a"),
    box(-1, 8, 0, 2, 2, 2, "#e8eaea"), box(1, 10, 1, 2, 2, 2, "#e8eaea"),
  ],
  // bun bottom, lettuce, tomato, patty, bun top with sesame
  burger: [
    box(0, 0, 0, 11, 2, 11, "#d8a050"),
    box(0, 2, 0, 12, 1, 12, "#5aa83a"),
    box(0, 3, 0, 10, 1, 10, "#d03a3a"),
    box(0, 4, 0, 11, 2, 11, "#5a3a22"),
    box(0, 6, 0, 11, 3, 11, "#e0a850"), box(0, 9, 0, 8, 1, 8, "#e0a850"),
    box(-2, 10, -1, 1, 1, 1, "#f4e8c0"), box(1, 10, 1, 1, 1, 1, "#f4e8c0"), box(2, 10, -2, 1, 1, 1, "#f4e8c0"),
  ],
  // a plate with a roasted golden fish and a lemon wedge
  roast_fish: [
    box(0, 0, 0, 14, 1, 14, PLATE), box(0, 1, 0, 14, 1, 2, WHITE_SHADE),
    box(0, 1, 0, 14, 1, 14, PLATE),
    ...shift(fishBoxes(5).map(b => ({...b, hex: roast(b.hex)})), -1, 2, -1),
    box(4.5, 2, 4.5, 4, 2, 3, "#f2d84a"),
  ],
  // two slices of bread
  loaf_slice: [
    box(-3, 0, 0, 7, 8, 2, "#d8b070"), box(-3, 8, 0, 5, 1, 2, "#d8b070"), box(-3, 0, 0, 5, 7, 0.5, "#f0dca8"),
    box(3, 0, 1, 7, 8, 2, "#d8b070"), box(3, 8, 1, 5, 1, 2, "#d8b070"), box(3, 0, 2, 5, 7, 0.5, "#f0dca8"),
  ],
  // an amber ale mug: glass body, foam, handle
  mug: [
    box(-1, 0, 0, 8, 9, 8, "#e0a830"), box(-1, 9, 0, 8, 2, 8, "#f6f2e4"), box(-1, 0, 0, 8, 1, 8, "#b07a18"),
    box(4.5, 2, 0, 2, 6, 2, STEEL), box(3.5, 6, 0, 2, 2, 2, STEEL), box(3.5, 2, 0, 2, 2, 2, STEEL),
  ],
  // a plate with a loaf and a knife
  plate_bread: [
    box(0, 0, 0, 14, 1, 14, PLATE), box(0, 1, 0, 14, 1, 2, WHITE_SHADE),
    box(-1, 1, 0, 9, 4, 5, "#b87a34"), box(-1, 5, 0, 7, 2, 5, "#e0a850"),
    box(-1, 7, 0, 1, 1, 4, "#8a5522"), box(2, 7, 0, 1, 1, 4, "#8a5522"),
    box(5, 1, 3, 1, 1, 6, STEEL),
  ],
  // a blue bowl of oats with a spoon and red berries
  porridge: [
    box(0, 0, 0, 8, 4, 8, "#6a8ab0"), box(0, 4, 0, 12, 2, 12, "#6a8ab0"),
    box(0, 6, 0, 10, 1, 10, "#e8dcc0"), box(0, 7, 0, 6, 1, 6, "#e8dcc0"),
    box(-1, 8, 0, 1, 1, 1, "#d03a3a"), box(1, 8, 1, 1, 1, 1, "#d03a3a"), box(1, 8, -1, 1, 1, 1, "#7a3a8a"),
    box(4, 6, -2, 1, 1, 7, STEEL), box(4, 7, -5.5, 2, 1, 3, STEEL),
  ],
  // a white bowl of red tomato soup with a herb leaf and a crouton
  soup: [
    box(0, 0, 0, 8, 4, 8, "#e8e8e0"), box(0, 4, 0, 12, 2, 12, "#e8e8e0"),
    box(0, 6, 0, 10, 1, 10, "#c8502a"),
    box(-2, 7, 1, 3, 1, 3, "#f0d890"), box(2, 7, -1, 2, 1, 2, "#4a9a3a"),
    box(0, 7, -3, 2, 1, 1, "#4a9a3a"),
    box(0, 7, 0, 2, 3, 2, "#f2f2f2"),
  ],
});

/**
 * Pure function. The colour of a fish after roasting: the blue back and silver belly go golden brown, the dark fins go dark brown.
 *
 * @param {string} hex - raw fish colour
 * @returns {string}
 *
 * @example roast("#7a9ab0") // "#c88a3e"
 * @example roast("#202024") // "#202024"
 */
export function roast(hex) {
  return {[FISH_BLUE]: "#c88a3e", [FISH_BELLY]: "#e8c878", [FISH_FIN]: "#8a5a2a"}[hex] ?? hex;
}

/**
 * Props: what workplaces show (baskets, sacks, crates). Footprints up to 16 pixels (0.5 blocks).
 * @type {Record<string, Array<{size: number[], at: number[], hex: string}>>}
 */
export const PROP_MODELS = centreAll({
  // a small dirt-brown cloth bag, tied, with a pink worm out of the neck
  wormbag: [
    box(0, 0, 0, 7, 7, 6, "#6a4a30"), box(0, 0, 0, 6, 6, 7, "#7a5a3a"),
    box(0, 7, 0, 3, 2, 3, "#6a4a30"), box(0, 8, 0, 5, 1, 5, "#3a2a1a"),
    box(1, 9, 0, 1, 2, 1, WORM), box(2, 10, 0, 2, 1, 1, WORM),
  ],
  // a round tin with the lid off: dark soil inside, worms, and a red label
  bait_tin: [
    box(0, 0, 0, 10, 5, 10, STEEL), box(0, 5, 0, 11, 1, 11, "#c0c4cc"),
    box(0, 5.5, 0, 8, 1, 8, "#3a2a1a"),
    box(-2, 6, 1, 3, 1, 1, WORM), box(1, 6, -2, 1, 1, 3, WORM),
    box(0, 1, 5.25, 6, 3, 0.5, RED),
    box(7, 0, 0, 1, 2, 9, STEEL_DARK),
  ],
  // a wicker basket with fish tails (fins up) sticking out of the top
  fish_basket: [
    ...basketBoxes(12, 7, 10),
    box(-3, 7, 1, 4, 2, 4, FISH_BLUE), box(3, 7, -1, 4, 2, 4, FISH_BELLY),
    box(-3, 9, 1, 1, 3, 1, BLACK),
    box(-3, 9, -2, 2, 5, 1, FISH_FIN), box(2, 9, 2, 2, 5, 1, FISH_FIN), box(4, 9, -2, 2, 4, 1, FISH_FIN),
  ],
  // an upright tied bundle of wheat: stalks, a rope band, flared golden heads
  grain_sheaf: [
    box(0, 0, 0, 9, 3, 9, STRAW), box(0, 3, 0, 6, 4, 6, STRAW), box(0, 4, 0, 7, 1, 7, WOOD),
    box(0, 7, 0, 8, 3, 8, GOLD), box(0, 10, 0, 10, 3, 10, GOLD),
    box(-4, 13, -4, 2, 3, 2, GOLD_LIGHT), box(4, 13, 4, 2, 3, 2, GOLD_LIGHT), box(4, 13, -4, 2, 2, 2, GOLD_LIGHT), box(-4, 13, 4, 2, 2, 2, GOLD_LIGHT),
    box(0, 13, 0, 3, 3, 3, GOLD_LIGHT),
  ],
  // three logs strapped, two below, one on top
  log_bundle: [
    ...shift(logBoxes(14, 6), 0, 0, -3),
    ...shift(logBoxes(14, 6), 0, 0, 3),
    ...shift(logBoxes(14, 6), 0, 6, 0),
    box(0, 0, 0, 2, 12, 12, "#5a4030"),
  ],
  // a white flour sack with a blue label
  sack_flour: [
    ...sackBoxes(12, 11, "#f0ece0", "#8a7a60"),
    box(0, 3, 5.25, 6, 4, 0.5, "#4a6a9a"), box(0, 5, 5.5, 2, 1, 0.5, WHITE),
  ],
  // a dark wicker basket heaped with ore lumps
  ore_basket: [
    ...basketBoxes(12, 7, 10),
    box(-2, 7, 0, 6, 4, 6, DARK_ROCK), box(3, 7, 2, 4, 3, 4, DARK_ROCK_LIGHT), box(-2, 11, 0, 3, 2, 3, DARK_ROCK_LIGHT),
    box(1, 9, 3, 2, 2, 0.5, FLECK), box(-4, 9, 3, 2, 1, 0.5, FLECK_GOLD), box(0, 12, 0, 1, 1, 1, FLECK_GOLD),
  ],
  // the same basket heaped with cut grey stones
  stone_basket: [
    ...basketBoxes(12, 7, 10),
    box(-3, 7, 0, 5, 4, 7, ROCK), box(-3, 11, 0, 5, 1, 7, ROCK_LIGHT),
    box(3, 7, 1, 4, 3, 5, ROCK_DARK), box(3, 10, 1, 4, 1, 5, ROCK),
  ],
  // a kraft-board ream box with the white sheets showing and a red band
  paper_ream_box: [
    box(0, 0, 0, 12, 4, 14, "#b8884a"), box(0, 4, 0, 13, 1, 15, "#9a6e36"),
    box(0, 5, 0, 10, 3, 12, WHITE), box(0, 8, 0, 10, 1, 12, WHITE_SHADE),
    box(0, 4, 0, 13.5, 2, 3, RED),
  ],
  // a slatted crate of silver-blue fish
  crate_of_fish: [
    box(0, 0, 0, 14, 7, 12, WICKER), box(0, 2, 0, 15, 1, 13, WOOD_DARK), box(0, 5, 0, 15, 1, 13, WOOD_DARK),
    box(0, 0, 0, 15, 1, 13, WOOD_DARK),
    ...shift(fishBoxes(6), -1, 7, -3), ...shift(fishBoxes(6), 0, 7, 2),
  ],
  // a wooden bucket with iron hoops, a rope-ish handle and blue water
  bucket_of_water: [
    box(0, 0, 0, 9, 9, 9, WOOD), box(0, 2, 0, 10, 1, 10, STEEL_DARK), box(0, 6, 0, 10, 1, 10, STEEL_DARK),
    ...rimBoxes(10, 10, 9, WOOD_DARK),
    box(0, 8.5, 0, 8, 0.5, 8, "#4a8ad8"),
    box(-5, 9, 0, 1, 4, 1, STEEL_DARK), box(5, 9, 0, 1, 4, 1, STEEL_DARK), box(0, 13, 0, 11, 1, 1, STEEL_DARK),
  ],
});

/**
 * Every model by name: goods, dishes and props.
 * @type {Record<string, Array<{size: number[], at: number[], hex: string}>>}
 */
export const ALL_MODELS = {...GOOD_MODELS, ...DISH_MODELS, ...PROP_MODELS};

/**
 * Pure function. The boxes of a model by name. Throws on an unknown name (no silent fallback).
 *
 * @param {string} name - a key of ALL_MODELS
 * @returns {Array<{size: number[], at: number[], hex: string}>}
 *
 * @example modelBoxes("bread").length // 6
 * @example modelBoxes("nope") // throws Error('goodsmodels: no model "nope"')
 */
export function modelBoxes(name) {
  const boxes = ALL_MODELS[name];
  if (!boxes) throw new Error(`goodsmodels: no model "${name}"`);
  return boxes;
}

/**
 * Pure function. True when every sim good has a model.
 *
 * @returns {boolean}
 *
 * @example everyGoodHasModel() // true
 */
export const everyGoodHasModel = () => SIM_GOODS.every(good => good in GOOD_MODELS);

/**
 * Pure function. How many copies of a good's model to show on a shelf for a stock. 0 units show 0; any stock above 0 shows at least 1;
 * then proportional to log(1 + count) up to the shelf: FULL_STOCK units fill it.
 *
 * @param {number} count - units in stock
 * @param {number} slots - model slots on the shelf
 * @returns {number} integer 0..slots
 *
 * @example stackLayout(0, 12) // 0
 * @example stackLayout(10, 12) // 3
 * @example stackLayout(14856, 12) // 12
 */
export function stackLayout(count, slots) {
  if (count <= 0) return 0;
  const shown = Math.round(slots * Math.log1p(count) / Math.log1p(FULL_STOCK));
  // the cap is physical: a shelf has `slots` slots and cannot show more models than that; the floor is the rule "stock above 0 shows at least 1"
  return Math.min(slots, Math.max(1, shown));
}

/**
 * The sim goods and the check that each has a model.
 * @type {{SIM_GOODS: string[], everyGoodHasModel: () => boolean}}
 */
export const GOOD_MODEL_OF_SIM_GOOD = {SIM_GOODS, everyGoodHasModel};
