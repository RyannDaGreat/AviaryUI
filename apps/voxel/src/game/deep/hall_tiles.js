/**
 * Tile painters of the Column Hall blocks (deep/biomes/hall_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * `hallTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, BANDS_FINE, BANDS_ROCK, ROWS_BLOCK, grain, brickWall, tones, ri} from "../textures/core.js";

/** Contrast (luma) of the grain of the stone tiles. */
const STONE_STD = 7;
/** Temple stone: tone steps of the mortar joint and the spread of one block's tone from the next. */
const MORTAR_TONE = -0.8, BLOCK_TONE_SPREAD = 0.22;
/** The hieroglyph frieze: the rows of its recessed band [first, last], the width of one sign (texels) and the tone steps of the recess and of the carved line. */
const FRIEZE_ROWS = [4, 11], SIGN_WIDTH = 4, RECESS_TONE = -0.45, CARVED_TONE = -0.85;
/** Signs of the frieze: lit texels of a 3 x 6 grid, [column, row] each (a bird, an eye, a water zigzag, a sun, an ankh). */
const SIGNS = [
  [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 3], [0, 4], [2, 4]],
  [[0, 2], [1, 1], [2, 2], [1, 3], [1, 2]],
  [[0, 0], [1, 1], [2, 2], [1, 3], [0, 4], [1, 5]],
  [[1, 0], [0, 1], [2, 1], [1, 2], [0, 3], [2, 3], [1, 4]],
  [[1, 0], [0, 1], [2, 1], [1, 2], [0, 3], [1, 3], [2, 3], [1, 4], [1, 5]],
];
/** Flutes: the width of one groove with its lit edge (texels), and the tone steps of the groove, the shaft and the lit edge. */
const FLUTE_PERIOD = 4, FLUTE_TONES = [-0.5, 0, 0.3];
/** Papyrus capital: the row where the petals begin, the width of one petal (texels) and the tone steps of a petal's rim and of the shadow band over the neck. */
const PETAL_TOP = 5, PETAL_WIDTH = 4, PETAL_TONES = [-0.55, 0.35], NECK_ROW = 4;
/** Guardian stone: how many carved lines cross the tile, and their tone step. */
const KILT_LINES = 3, KILT_TONE = -0.5;
/** Guardian eye: the eye's rows [first, last] and columns [first, last], and its glow colour (a dim ember). */
const EYE_ROWS = [6, 9], EYE_COLUMNS = [2, 13], EYE_GLOW = [255, 154, 58];
/** Fire bowl: the bronze of the stand, the tones of the fire from the rim of the bowl to its middle. */
const BRONZE = [150, 98, 44], FIRE = [255, 150, 40], FIRE_TONES = [-0.55, -0.2, 0.15, 0.55];
/** Sarcophagus: the lapis of its bands and border, the gold's tone steps, the rows between two bands, and the face on the lid (centre row, radii). */
const LAPIS = [38, 66, 150], BAND_EVERY = 4, FACE = {row: 4, rx: 2.6, ry: 3};
/** Glyph plinths: the stone they are cut in, the recess of the carving (texels from the edge), and the tone steps of the lit carving. */
const PLINTH_STONE = [96, 84, 70], RECESS = 3, CARVING_TONES = [-0.4, 0.2, 0.7];

/**
 * Command. Temple stone: dressed blocks in two courses, each block with its own tone, a joint between them.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - stone colour @param {() => number} r
 */
function templeStone(t, c, r) {
  brickWall(t, r, c, {rows: ROWS_BLOCK, mortar: tones(c, [MORTAR_TONE])[0], amp: 0.4, rough: 0.5, tone: BLOCK_TONE_SPREAD});
}

/**
 * Command. Hieroglyph stone: temple stone with a recessed band across the middle, carved with small signs, one every SIGN_WIDTH + 1 texels.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function glyphStone(t, c, r) {
  templeStone(t, c, r);
  const [recess, carved] = tones(c, [RECESS_TONE, CARVED_TONE]);
  for (let y = FRIEZE_ROWS[0]; y <= FRIEZE_ROWS[1]; y++) for (let x = 0; x < N; x++) t.set(x, y, recess);
  for (let x = 0; x < N; x += SIGN_WIDTH) for (const [sx, sy] of SIGNS[ri(r, SIGNS.length)]) t.set(x + sx, FRIEZE_ROWS[0] + 1 + sy, carved);
}

/**
 * Command. The top and bottom of a column: smooth pale stone, grained.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function columnTop(t, c, r) { grain(t, r, c, {bands: BANDS_FINE, std: STONE_STD}); }

/**
 * Command. A fluted column's side: long grooves, each with a lit edge, down the whole tile (so they join up the shaft).
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function flutedColumn(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: STONE_STD, dir: 1});
  const [groove, , edge] = tones(c, FLUTE_TONES);
  for (let y = 0; y < N; y++) { t.set(0, y, groove); t.set(1, y, edge); t.set(FLUTE_PERIOD, y, groove); t.set(FLUTE_PERIOD + 1, y, edge); t.set(2 * FLUTE_PERIOD, y, groove); t.set(2 * FLUTE_PERIOD + 1, y, edge); t.set(3 * FLUTE_PERIOD, y, groove); t.set(3 * FLUTE_PERIOD + 1, y, edge); }
}

/**
 * Command. A papyrus capital's side: the neck (shadow band) on top, then rounded petals, each outlined, flaring out.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function papyrusCapital(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: STONE_STD, dir: 1});
  const [rim, lit] = tones(c, PETAL_TONES);
  for (let x = 0; x < N; x++) t.set(x, NECK_ROW, rim);
  for (let x = 0; x < N; x += PETAL_WIDTH) for (let y = PETAL_TOP; y < N; y++) {
    t.set(x, y, rim); t.set(x + 1, y, lit);
    if (y === PETAL_TOP) { t.set(x + 1, y, rim); t.set(x + 2, y, rim); t.set(x + 2, y + 1, lit); }
  }
}

/**
 * Command. Guardian stone: dark granite with a few carved lines across it (the folds of a kilt, the bands of a collar).
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function guardianStone(t, c, r) {
  grain(t, r, c, {bands: BANDS_ROCK, std: STONE_STD});
  const line = tones(c, [KILT_TONE])[0];
  for (let i = 0; i < KILT_LINES; i++) { const y = 2 + i * 5 + ri(r, 2); for (let x = 0; x < N; x++) t.set(x, y, line); }
}

/**
 * Command. Guardian eye: the dark granite with an almond of ember light across it, brightest in the middle.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function guardianEye(t, c, r) {
  guardianStone(t, c, r);
  const glow = tones(EYE_GLOW, [-0.4, 0, 0.5]), mid = (EYE_COLUMNS[0] + EYE_COLUMNS[1]) / 2, half = (EYE_COLUMNS[1] - EYE_COLUMNS[0]) / 2, middleRow = (EYE_ROWS[0] + EYE_ROWS[1]) / 2;
  for (let x = EYE_COLUMNS[0]; x <= EYE_COLUMNS[1]; x++) for (let y = EYE_ROWS[0]; y <= EYE_ROWS[1]; y++) {
    const edge = Math.abs(x - mid) / half + Math.abs(y - middleRow) / ((EYE_ROWS[1] - EYE_ROWS[0]) / 2 + 0.5);
    if (edge < 1.3) t.set(x, y, glow[edge < 0.45 ? 2 : edge < 0.9 ? 1 : 0]);
  }
}

/**
 * Command. Fire bowl, side: bronze with a few rivets.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function fireBowlSide(t, c, r) {
  grain(t, r, BRONZE, {bands: BANDS_FINE, std: STONE_STD});
  const hi = tones(BRONZE, [0.5])[0];
  for (let x = 1; x < N; x += 4) t.set(x, 2, hi);
}

/**
 * Command. Fire bowl, top: orange fire, brighter in the middle, with flicker in the rim.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function fireBowlTop(t, c, r) {
  const ramp = tones(FIRE, FIRE_TONES);
  t.each((x, y) => ramp[Math.max(0, Math.min(3, Math.floor((1 - Math.hypot(x - (N - 1) / 2, y - (N - 1) / 2) / (N / 2)) * 3 + r() * 1.4)))]);
}

/**
 * Command. The top of a sarcophagus: gold, a lapis border, crossbands of lapis down the lid and a pale face at one end.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - gold @param {() => number} r
 */
function sarcophagusTop(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: STONE_STD});
  const face = tones(c, [0.7])[0];
  for (let i = 0; i < N; i++) { t.set(i, 0, LAPIS); t.set(i, N - 1, LAPIS); t.set(0, i, LAPIS); t.set(N - 1, i, LAPIS); }
  for (let y = FACE.row + FACE.ry + 2; y < N - 1; y += BAND_EVERY) for (let x = 1; x < N - 1; x++) t.set(x, y, LAPIS);
  t.each((x, y) => Math.hypot((x - (N - 1) / 2) / FACE.rx, (y - FACE.row) / FACE.ry) < 1 ? face : null);
}

/** Rim width (texels) of the open sarcophagus, and the tone offsets (shade() steps, dark) of its inside. */
const OPEN_RIM = 2, OPEN_INSIDE = [-0.85, -0.7, -0.55];

/**
 * Command. The top of an open sarcophagus (its lid slid aside): a gold rim round a dark hollow.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - gold @param {() => number} r
 */
function sarcophagusOpenTop(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: STONE_STD});
  const inside = tones(c, OPEN_INSIDE);
  for (let y = OPEN_RIM; y < N - OPEN_RIM; y++) for (let x = OPEN_RIM; x < N - OPEN_RIM; x++) t.set(x, y, inside[Math.floor(r() * inside.length)]);
}

/**
 * Command. The side of a sarcophagus: gold with two lapis bands.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function sarcophagusSide(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: STONE_STD});
  for (const y of [2, N - 3]) for (let x = 0; x < N; x++) { t.set(x, y, LAPIS); t.set(x, y + 1, LAPIS); }
}

/** Glyph shapes on a 10 x 10 grid inside the recess: each a function (x, y) -> whether the texel is carved, x and y in -1..1. */
const GLYPH_SHAPES = [
  (x, y) => { const d = Math.hypot(x, y); return (d > 0.35 && d < 0.55) || d < 0.15 || (d > 0.7 && (Math.abs(Math.atan2(y, x) * 4 / Math.PI - Math.round(Math.atan2(y, x) * 4 / Math.PI)) < 0.12)); }, // sun
  (x, y) => { const lid = 0.45 * (1 - x * x) ; return (Math.abs(Math.abs(y) - lid) < 0.14 && Math.abs(x) < 0.95) || Math.hypot(x, y) < 0.22; }, // eye
  (x, y) => Math.abs(x - 0.55 * Math.sin(y * 3.4)) < 0.17 && Math.abs(y) < 0.95, // snake
  (x, y) => (Math.abs(x) < 0.09 && Math.abs(y) < 0.95) || (Math.abs(Math.abs(x) - (0.9 - Math.abs(y - 0.1)) * 0.75) < 0.12 && y > -0.75 && y < 0.8 && Math.abs(x) > 0.1), // feather
];

/**
 * Command. A glyph plinth: dark stone with a recess holding a glowing carving (the shape of `glyph`); the glow colour is the block's colour.
 *
 * @param {number} glyph - 0 sun, 1 eye, 2 snake, 3 feather
 * @returns {(t: import("../textures/core.js").Pixmap, c: number[], r: () => number) => void}
 */
const glyphPlinth = glyph => (t, c, r) => {
  grain(t, r, PLINTH_STONE, {bands: BANDS_ROCK, std: STONE_STD});
  const [dim, mid, bright] = tones(c, CARVING_TONES), recessTone = tones(PLINTH_STONE, [-0.5])[0], size = N - 2 * RECESS;
  for (let y = RECESS; y < N - RECESS; y++) for (let x = RECESS; x < N - RECESS; x++) {
    const u = (x - RECESS + 0.5) / size * 2 - 1, v = (y - RECESS + 0.5) / size * 2 - 1;
    t.set(x, y, GLYPH_SHAPES[glyph](u, v) ? (Math.hypot(u, v) < 0.5 ? bright : mid) : recessTone);
  }
  for (let i = RECESS - 1; i < N - RECESS + 1; i++) { t.set(i, RECESS - 1, dim); t.set(i, N - RECESS, dim); t.set(RECESS - 1, i, dim); t.set(N - RECESS, i, dim); }
};

/** Query. Tile name to painter for every tile of the Column Hall blocks. */
export const hallTileRecipes = () => ({
  temple_stone: templeStone, glyph_stone: glyphStone, column_top: columnTop, fluted_column: flutedColumn, papyrus_capital: papyrusCapital, guardian_stone: guardianStone, guardian_eye: guardianEye,
  fire_bowl_side: fireBowlSide, fire_bowl_top: fireBowlTop, sarcophagus_top: sarcophagusTop, sarcophagus_open_top: sarcophagusOpenTop, sarcophagus_side: sarcophagusSide, glyph_0: glyphPlinth(0), glyph_1: glyphPlinth(1), glyph_2: glyphPlinth(2), glyph_3: glyphPlinth(3),
});
