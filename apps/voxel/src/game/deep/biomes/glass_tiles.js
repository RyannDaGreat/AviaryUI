/**
 * Tile painters of the Glass Hollows and Glass Spires blocks (glass_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * Nothing here has a bright speck: every highlight is a straight line or a whole band, and every glass tile is matt (no highlight in the shader), because specks read as noise (owner msg 295).
 * `glassTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, tones, grain, BANDS_ROCK, ri} from "../../textures/core.js";
import {PRISM_COLORS} from "./glass_blocks.js";

/** Fused sand: rows in one ripple, the shade steps (dark trough, body, lit crest), and how far a ripple bends sideways (texels). */
const RIPPLE_ROWS = 8, RIPPLE_TONES = [-0.28, 0, 0.16], RIPPLE_BEND = 1.6;
/** Glass: the alpha of the body and of the one-texel frame (a blend tile keeps at most 3 alpha values: tests/transparency.mjs), and the width of the light band across the pane. */
const PANE_ALPHA = 150, FRAME_ALPHA = 205, SHEEN_PERIOD = 16, SHEEN_WIDTH = 3;
/** Shade of the sheen band and of the frame against the body. */
const SHEEN_SHADE = 0.14, FRAME_SHADE = -0.2;
/** Fulgurite: contrast of the grain, and the dark pits per tile (texels each side) with their count. */
const FULG_STD = 7, PIT_COUNT = 3, PIT_SIZE = 2, PIT_SHADE = -0.7;
/** Storm glass: how far the bolt wanders from the middle of the tile (texels), the shade of the bolt, and the alpha of the body and of the bolt. */
const BOLT_WANDER = 3, BOLT_SHADE = 0.7, STORM_ALPHA = [150, 215];

/**
 * Command. Fused sand: long soft ripples across the tile, bent a little sideways so they wrap at the tile edge, in three shades. No specks.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - the sand colour @param {() => number} r
 */
function fusedSand(t, c) {
  const tn = tones(c, RIPPLE_TONES);
  t.each((x, y) => {
    const bent = (y + Math.round(Math.sin(x * 2 * Math.PI / N) * RIPPLE_BEND) + N) % RIPPLE_ROWS;
    return tn[bent < 2 ? 0 : bent < 5 ? 1 : 2];
  });
}

/**
 * Pure function (builds a painter). A pane of glass: one colour, one alpha, a pale band across it on the diagonal and a darker frame round the edge.
 *
 * @returns {Function} painter (tile, colour, rng)
 */
const pane = () => (t, c) => {
  const [body, sheen, frame] = tones(c, [0, SHEEN_SHADE, FRAME_SHADE]);
  t.each((x, y) => {
    if (x === 0 || y === 0 || x === N - 1 || y === N - 1) return [...frame, FRAME_ALPHA];
    return [...((x + y) % SHEEN_PERIOD < SHEEN_WIDTH ? sheen : body), PANE_ALPHA];
  });
  t.materialAll(0, 0);
};

/**
 * Command. Fulgurite: rough grey-brown glass with a few dark pits where the tube's hollow shows.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function fulgurite(t, c, r) {
  grain(t, r, c, {bands: BANDS_ROCK, std: FULG_STD});
  const pit = tones(c, [PIT_SHADE])[0];
  for (let i = 0; i < PIT_COUNT; i++) {
    const x = ri(r, N - PIT_SIZE), y = ri(r, N - PIT_SIZE);
    for (let dy = 0; dy < PIT_SIZE; dy++) for (let dx = 0; dx < PIT_SIZE; dx++) t.set(x + dx, y + dy, pit);
  }
}

/**
 * Command. Storm glass: pale violet glass with one bright jagged line down it, the bolt, wandering a few texels either side of the middle.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function stormGlass(t, c, r) {
  const [body, bolt] = tones(c, [0, BOLT_SHADE]);
  const offset = Array.from({length: N}, () => ri(r, BOLT_WANDER * 2 + 1) - BOLT_WANDER);
  t.each((x, y) => x === (N >> 1) + offset[y] ? [...bolt, STORM_ALPHA[1]] : [...body, STORM_ALPHA[0]]);
  t.materialAll(0, 0);
}

/** Query. Tile name to painter for the blocks of the Glass Hollows and Glass Spires. */
export function glassTileRecipes() {
  const R = {fused_sand: fusedSand, desert_glass: pane(), fulgurite, storm_glass: stormGlass};
  for (const [name] of PRISM_COLORS) R[`prism_glass_${name}`] = pane();
  return R;
}

/** The glass tiles that are alpha-blended (textures.js adds them to its BLEND set). */
export const GLASS_BLEND = ["desert_glass", "storm_glass", ...PRISM_COLORS.map(([name]) => `prism_glass_${name}`)];
