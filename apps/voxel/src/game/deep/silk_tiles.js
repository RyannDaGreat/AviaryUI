/**
 * Tile painters of the Silk Warren blocks (deep/biomes/silk/blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps,
 * tiles wrap at 16 px. `silkTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, BANDS_FINE, grain, tones} from "../textures/core.js";

/** The silk sheet: threads per tile, the range of their length in texels, and the shade steps of a thread (dim to bright). */
const SHEET_THREADS = 11, SHEET_LENGTH = [9, 24], SHEET_TONES = [-0.1, 0.25, 0.55];
/** Share of threads drawn in the brightest tone. */
const SHEET_BRIGHT = 0.3;
/** The cable: the pitch of its twist (rows per turn) and the shade steps of the two strands. */
const CABLE_PITCH = 6, CABLE_TONES = [-0.55, -0.2, 0.15, 0.4];
/** The cocoon: rows between two wraps, and the shade steps of wrap and gap. */
const COCOON_WRAP = 3, COCOON_TONES = [-0.8, -0.3, 0.1, 0.5];
/** The egg sac: eggs per tile side, the egg's rim and body shade, and the dark speck. */
const EGG_GRID = 3, EGG_TONES = [-0.55, -0.05, 0.3, 0.7];
/** The boot that sticks out of a victim's cocoon: its colour, and its rows from the bottom edge. */
const BOOT = [92, 62, 40], BOOT_ROWS = 4;

/**
 * Command. Silk sheet (a thin cutout pane): a mesh of straight threads at all angles, each running on past the tile edge (the tile wraps, so a sheet of them has no seams), brighter where two cross.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - the thread colour @param {() => number} r
 */
function silkSheet(t, c, r) {
  const tn = tones(c, SHEET_TONES);
  for (let s = 0; s < SHEET_THREADS; s++) {
    const x0 = r() * N, y0 = r() * N, a = r() * Math.PI, len = SHEET_LENGTH[0] + r() * (SHEET_LENGTH[1] - SHEET_LENGTH[0]), shade = tn[r() < SHEET_BRIGHT ? 2 : r() < 0.5 ? 1 : 0];
    for (let k = 0; k < len; k++) {
      const x = Math.floor(x0 + Math.cos(a) * k), y = Math.floor(y0 + Math.sin(a) * k), cross = t.get(x, y)?.[3] > 0;
      t.set(x, y, cross ? tn[2] : shade);
    }
  }
}

/**
 * Command. Silk cable (a solid thick strand): two silk strands twisted round each other, no gaps, so a line of these reads as one rope.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function silkCable(t, c, r) {
  const tn = tones(c, CABLE_TONES);
  t.each((x, y) => {
    const phase = ((x + y * 2) % CABLE_PITCH) / CABLE_PITCH;
    return tn[Math.min(3, Math.floor(phase * 4 + r() * 0.6))];
  });
}

/**
 * Command. Cocoon side: a bundle wrapped in criss-cross silk, paler on the wraps, with grain in between.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function cocoonSide(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: 4});
  const tn = tones(c, COCOON_TONES);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const wrapA = (x + y) % COCOON_WRAP === 0, wrapB = (x - y + N) % (COCOON_WRAP * 2) === 0;
    if (wrapB) t.set(x, y, tn[0]); else if (wrapA) t.set(x, y, tn[3]);
  }
}

/**
 * Command. Cocoon top and bottom: wraps gathered to a point in the middle, as a bundle is tied off.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function cocoonEnd(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: 4});
  const tn = tones(c, COCOON_TONES), mid = (N - 1) / 2;
  t.each((x, y) => {
    const a = Math.atan2(y - mid, x - mid), d = Math.hypot(x - mid, y - mid);
    return d < 1.6 ? tn[0] : Math.sin(a * 6) > 0.7 ? tn[3] : null;
  });
}

/**
 * Command. The side of a cocoon with a victim in it: the same wraps, and a boot sticking out of the bottom.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function victimSide(t, c, r) {
  cocoonSide(t, c, r);
  for (let y = N - BOOT_ROWS; y < N; y++) for (let x = 5; x < 11; x++) t.set(x, y, y === N - 1 ? tones(BOOT, [-0.4])[0] : BOOT);
}

/**
 * Command. Egg sac (a cutout cluster): rows of round pale eggs with a dark speck inside each, joined by a few threads.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function eggSac(t, c, r) {
  const tn = tones(c, EGG_TONES), size = N / EGG_GRID;
  for (let j = 0; j < EGG_GRID; j++) for (let i = 0; i < EGG_GRID; i++) {
    const cx = (i + 0.5 + (j % 2) * 0.3) * size, cy = (j + 0.5) * size, rad = size * 0.5 + 0.2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > rad) continue;
      t.set(x, y, d > rad - 0.8 ? tn[0] : d < rad * 0.4 && x < cx ? tn[3] : tn[1 + (x + y) % 2]);
    }
    t.set(Math.round(cx + 0.7), Math.round(cy + 0.7), tn[0]);
  }
}

/** Query. Tile name to painter for the Silk Warren blocks. */
export const silkTileRecipes = () => ({silk_sheet: silkSheet, silk_cable: silkCable, cocoon_side: cocoonSide, cocoon_end: cocoonEnd, victim_side: victimSide, egg_sac: eggSac});

/** The Silk Warren tiles that are cutouts (alpha exactly 0 or 255): the sheet and the egg sac. */
export const SILK_CUTOUT = ["silk_sheet", "egg_sac"];
