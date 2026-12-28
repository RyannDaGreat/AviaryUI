/**
 * Tile painters of the show cave's blocks (deep/biomes/blocks.js batch drip294), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps,
 * calm grain, tiles wrap at 16 px, nothing brighter than the base (plain rock does not sparkle: owner msg 295). `dripTileRecipes()` returns tile name -> painter (tile, colour, rng);
 * deep/tiles.js adds them to its own list. Flowstone is the Glowworm Cave's block and tile (deep/tiles.js); the show cave's giants wear it, and the stalactite pieces beside them keep their own banded tile.
 */
import {N, BANDS_FINE, grain, noise, tones} from "../textures/core.js";
import {mix} from "../textures/color.js";

/** Travertine: the grain contrast, the rows of the sedimentary lines (every LINE_EVERY rows, give or take LINE_WIGGLE), the shade steps of a line (dim to dimmer), and the share of a line that is broken. */
const TRAVERTINE_STD = 3.5, LINE_EVERY = 4, LINE_WIGGLE = 1, LINE_TONES = [-0.14, -0.26], LINE_BREAK = 0.3;
/** The cave pearl: its colour at the lit and shaded edge, and the shade steps from the shaded edge to the lit one; the light comes from the upper left. */
const PEARL_TONES = [-0.45, -0.18, 0.05, 0.3], PEARL_PINK = [236, 214, 226], PEARL_PINK_MIX = 0.25, PEARL_LIGHT = [-0.45, -0.35];

/**
 * Command. Travertine: pale calm grain crossed by thin horizontal lines of darker sediment, a little broken, each row bent a pixel by a slow noise so the lines wave.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function travertine(t, c, r) {
  const s = grain(t, r, c, {bands: BANDS_FINE, std: TRAVERTINE_STD, dir: 0.05}), line = tones(c, LINE_TONES), wave = noise(r, 2, 2), broken = noise(r, 4, 4);
  for (let y0 = Math.floor(r() * LINE_EVERY); y0 < N; y0 += LINE_EVERY + Math.round((r() - 0.5) * 2 * LINE_WIGGLE)) {
    for (let x = 0; x < N; x++) {
      if (broken[y0 * N + x] < LINE_BREAK) continue;
      t.set(x, (y0 + Math.round(wave[y0 * N + x])) % N, line[x & 1 ? 0 : 1] ?? s.sh[0]);
    }
  }
}

/**
 * Command. Cave pearl (a small round box, so the whole tile is the ball): soft shaded white with a pink cast, the shade stepping from the lit upper left to the dark lower right. No highlight pixel.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function cavePearl(t, c, r) {
  const tn = tones(mix(c, PEARL_PINK, PEARL_PINK_MIX), PEARL_TONES), mid = (N - 1) / 2;
  t.each((x, y) => {
    const d = Math.hypot(x - mid, y - mid) / mid, lit = ((mid - x) * -PEARL_LIGHT[0] + (mid - y) * -PEARL_LIGHT[1]) / (mid * 2);
    return tn[Math.max(0, Math.min(tn.length - 1, Math.floor((1 - d) * 2 + lit * 2 + 1.2)))];
  });
}

/**
 * Query. Tile name to painter for the show cave's blocks.
 *
 * @returns {Record<string, Function>}
 */
export const dripTileRecipes = () => ({travertine, cave_pearl: cavePearl});
