/**
 * Tile painters of the Sinter Terraces blocks (sinter_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * Nothing here is brighter than its base (a wet mat does not sparkle: owner msg 295). `sinterTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them.
 */
import {N, surface, tones, fbm, OCT_SOFT} from "../../textures/core.js";
import {MAT_KEYS} from "./sinter_blocks.js";

/** The mat: how calm its grain is, the shade step of a contour line, how many contour bands the noise is cut into and how thin a line is (share of a band). */
const MAT_AMP = 0.55, LINE_D = -0.4, MAT_BANDS = 5, LINE_SHARE = 0.16;
/** The geyser mouth: radius (texels) of the dark hole and of the ring round it, and the shade steps of the hole and the ring. */
const MOUTH = {hole: 3.4, ring: 5.2, holeD: -1.1, ringD: -0.32};
/** The cone's side: how calm, and the shade step of a mineral streak with the share of columns that have one. */
const SIDE_AMP = 0.3, STREAK_D = -0.3, STREAK_SHARE = 0.2;

/**
 * Command. A mineral mat: calm grain crossed by thin dark contour lines, like the growth rings of a spring's crust.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function sinterMat(t, c, r) {
  surface(t, r, c, {oct: OCT_SOFT, amp: MAT_AMP});
  const [line] = tones(c, [LINE_D]), f = fbm(r, OCT_SOFT);
  t.each((x, y) => (f[y * N + x] * MAT_BANDS) % 1 < LINE_SHARE ? line : null);
}

/**
 * Command. The top of a geyser vent: pale sinter with a dark round hole in the middle and a shaded ring round it.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function geyserTop(t, c, r) {
  surface(t, r, c, {oct: OCT_SOFT, amp: SIDE_AMP});
  const [hole, ring] = tones(c, [MOUTH.holeD, MOUTH.ringD]), mid = (N - 1) / 2;
  t.each((x, y) => { const d = Math.hypot(x - mid, y - mid); return d < MOUTH.hole ? hole : d < MOUTH.ring ? ring : null; });
}

/**
 * Command. The side of a geyser vent: pale sinter with a few vertical streaks of mineral.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function geyserSide(t, c, r) {
  surface(t, r, c, {oct: OCT_SOFT, amp: SIDE_AMP});
  const [streak] = tones(c, [STREAK_D]), has = Array.from({length: N}, () => r() < STREAK_SHARE);
  t.each((x, y) => has[x] && (y + x) % 5 !== 0 ? streak : null);
}

/** Query. Tile name to painter for the blocks of the Sinter Terraces. */
export const sinterTileRecipes = () => ({...Object.fromEntries(MAT_KEYS.map(key => [key, sinterMat])), geyser_vent_top: geyserTop, geyser_vent_side: geyserSide});
