/**
 * Tile painters of the Glowcap Forest blocks (deep/biomes/glowcap_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps,
 * tiles wrap at 16 px. `glowcapTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, BANDS_FINE, OCT_SOFT, fbm, grain, tones} from "../textures/core.js";

/** The shelf: rows per growth ring, how far the rings wobble (rows), and the shade steps of a ring (dark rim, body, lit ridge, body). */
const SHELF_ROWS = 2, SHELF_WOBBLE = 3, SHELF_TONES = [-0.5, -0.1, 0.3, -0.1];
/** The cloud: the least and most opaque a texel is (0..255), and how much lighter the thick parts are. */
const CLOUD_ALPHA = [20, 80], CLOUD_LIGHT = 0.3;
/** The silt: grain contrast, glowing patches per tile, and the patch's bright shade step. Teal, never white. */
const SILT_STD = 4, SILT_PATCHES = 5, SILT_GLOW = 0.55;
/** The spring cap: rows per ring on top, shade steps of the rings, and the gill stripe width on the side. */
const SPRING_RING = 1.7, SPRING_TONES = [-0.45, -0.1, 0.25], SPRING_GILL = 2;

/**
 * Command. Shelf fungus: growth rings in rows, wobbling a little, a lit ridge on each ring and a dark rim between them.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - base colour @param {() => number} r
 */
function capShelf(t, c, r) {
  const tn = tones(c, SHELF_TONES), f = fbm(r, OCT_SOFT);
  t.each((x, y) => tn[Math.floor((y + f[y * N + x] * SHELF_WOBBLE) / SHELF_ROWS) % tn.length]);
}

/**
 * Command. Spore cloud (alpha-blended): soft blobs, more opaque and lighter where the noise is high (two alpha values).
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function sporeCloud(t, c, r) {
  const f = fbm(r, OCT_SOFT), [light] = tones(c, [CLOUD_LIGHT]);
  t.each((x, y) => {
    const thick = f[y * N + x] > 0.5; // two alphas, not a ramp: a blend tile keeps few alpha values (tests/transparency.mjs), a ramp shimmers
    return [...(thick ? light : c), CLOUD_ALPHA[thick ? 1 : 0]];
  });
}

/**
 * Command. Glow silt: dark teal grain with small patches of glowing algae (a lit centre in a ring of the base colour).
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function glowSilt(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: SILT_STD});
  const [glow] = tones(c, [SILT_GLOW]);
  for (let i = 0; i < SILT_PATCHES; i++) {
    const x = Math.floor(r() * N), y = Math.floor(r() * N);
    t.set(x, y, glow); t.set(x + 1, y, glow); t.set(x, y + 1, glow);
  }
}

/**
 * Command. Spring cap top: rings round the middle, lit at the middle.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function springTop(t, c, r) {
  const tn = tones(c, SPRING_TONES), mid = (N - 1) / 2;
  t.each((x, y) => tn[Math.floor(Math.hypot(x - mid, y - mid) / SPRING_RING) % tn.length]);
}

/**
 * Command. Spring cap side: gill stripes running down from a darker rim.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function springSide(t, c, r) {
  const tn = tones(c, SPRING_TONES);
  t.each((x, y) => y < SPRING_GILL ? tn[0] : tn[1 + Math.floor(x / SPRING_GILL) % 2]);
}

/** Query. Tile name to painter for the Glowcap Forest blocks. */
export const glowcapTileRecipes = () => ({cap_shelf: capShelf, spore_cloud: sporeCloud, glow_silt: glowSilt, spring_cap_top: springTop, spring_cap_side: springSide});

/** The Glowcap Forest tiles that are alpha-blended (deep/tiles.js DEEP_BLEND): the spore cloud. */
export const GLOWCAP_BLEND = ["spore_cloud"];
