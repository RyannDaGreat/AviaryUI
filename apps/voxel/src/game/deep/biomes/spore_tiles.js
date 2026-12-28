/**
 * Tile painters of the Spore Maze blocks (deep/biomes/spore_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * `sporeTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list. No tile here has a white or near white texel: the owner dislikes speckle.
 */
import {N, OCT_FINE, OCT_SOFT, fbm, surface, tones, ri} from "../../textures/core.js";

/** The hedge: shade steps of its leafy clumps (dark gap to lit leaf), their shares, how many bud clusters a tile has and the bud's shade step (a lighter teal, never white). */
const HEDGE_STEPS = [-0.6, -0.25, 0.1, 0.4], HEDGE_SHARES = [0.22, 0.38, 0.28, 0.12], HEDGE_BUDS = 5, HEDGE_BUD = 0.62;
/** The haze: the least and most opaque a texel is (0..255) and how much lighter the thick parts are. */
const HAZE_ALPHA = [26, 96], HAZE_LIGHT = 0.3;
/** The cache's weave: rows per strand, the shade steps of the strands (dark, body, lit), and the width (texels) of the strap down the side. */
const WEAVE_ROWS = 2, WEAVE_STEPS = [-0.5, -0.05, 0.3], STRAP = 2;

/**
 * Command. Spore hedge: dense leafy clumps in four greens with a few brighter bud clusters (two texel dots), like a hedge clipped square.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - base colour @param {() => number} r
 */
function sporeHedge(t, c, r) {
  const {sh} = surface(t, r, c, {oct: OCT_FINE, ds: HEDGE_STEPS, shares: HEDGE_SHARES}), [bud] = tones(c, [HEDGE_BUD]);
  for (let i = 0; i < HEDGE_BUDS; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, bud); t.set(x + 1, y, sh[3]); t.set(x, y + 1, sh[3]); }
}

/**
 * Command. Spore haze (alpha-blended): soft blobs, more opaque and lighter where the noise is high.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function sporeHaze(t, c, r) {
  const f = fbm(r, OCT_SOFT), [light] = tones(c, [HAZE_LIGHT]);
  t.each((x, y) => {
    const thick = f[y * N + x] > 0.5; // two alphas, not a ramp: a blend tile keeps few alpha values (tests/transparency.mjs), a ramp shimmers
    return [...(thick ? light : c), HAZE_ALPHA[thick ? 1 : 0]];
  });
}

/**
 * Command. Cache side: woven strands in rows, a dark strap down the middle.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function cacheSide(t, c, r) {
  const tn = tones(c, WEAVE_STEPS), mid = N / 2;
  t.each((x, y) => Math.abs(x - mid + 0.5) < STRAP / 2 ? tn[0] : tn[1 + ((Math.floor(y / WEAVE_ROWS) + Math.floor(x / WEAVE_ROWS)) % 2)]);
}

/**
 * Command. Cache top: the weave seen from above, with the strap across.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function cacheTop(t, c, r) {
  const tn = tones(c, WEAVE_STEPS), mid = N / 2;
  t.each((x, y) => Math.abs(y - mid + 0.5) < STRAP / 2 ? tn[0] : tn[1 + ((Math.floor(y / WEAVE_ROWS) + Math.floor(x / WEAVE_ROWS)) % 2)]);
}

/** Query. Tile name to painter for the Spore Maze blocks. */
export const sporeTileRecipes = () => ({spore_hedge: sporeHedge, spore_haze: sporeHaze, spore_cache_side: cacheSide, spore_cache_top: cacheTop});

/** The Spore Maze tiles that are alpha-blended (deep/tiles.js DEEP_BLEND): the haze. */
export const SPORE_BLEND = ["spore_haze"];
