/**
 * Tile painters of the Moon Meadow blocks (moon_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * Nothing here is a white speck (owner msg 295): the turf is calm cool green, the grass a short tuft, the Moon a soft pale disc with dim seas and craters, and every light mark
 * is a line or a whole shape. `moonTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, OCT_SOFT, ri, surface, tones, lighten} from "../../textures/core.js";
import {cappedSide} from "../../textures/ground.js";

/** Turf: grass marks per tile and the shade steps of a mark (dark root, body, lit tip). Side: the fringe's depth and drip. */
const TURF_MARKS = 14, TURF_D = [-0.38, -0.1, 0.22], FRINGE = {depth: 3, drip: 2};
/** The grass tuft: blades per tile, the least and most rows of a blade, and how far the tip is lifted (shade step). */
const TUFT_BLADES = 6, TUFT_ROWS = [5, 9], TUFT_TIP = 0.18;
/** The flower: petal radius (texels), the middle of the head (column, row), the stem's column, and the shade steps of a petal (shadow, body, lit) . */
const PETAL_R = 4.5, HEAD = [8, 5], STEM_X = 7, PETAL_D = [-0.3, 0, 0.18];
/** The yellow of the flower's heart and the green of its stem, as colours. */
const HEART = [230, 200, 120], STEM = [70, 110, 96];
/** The Moon: dim seas (count, radius range in texels), craters (count, radius) and the share of lightness a sea takes off. */
const SEAS = {count: 3, radius: [2.5, 5]}, CRATERS = {count: 4, radius: 2}, SEA_D = -0.22, CRATER_D = [-0.18, 0.1];
/** The moonbeam: the three alpha steps (a blend tile keeps at most three), and which step a column of the tile takes by its distance from the middle. */
const BEAM_ALPHA = [16, 34, 56];
/** The hamper: the weave's pitch (texels), the cloth's check size (texels), and the colours of the cloth (red and cream). */
const WEAVE = 2, CHECK = 4, CLOTH_RED = [196, 78, 62], CLOTH_CREAM = [232, 220, 196];
/** The moon lamp: rings of its glass (texels apart) and how far the middle leans toward white. */
const LAMP_RING = 3, LAMP_GLOW = 0.45;

/**
 * Command. Meadow turf top: calm cool green with short grass marks (two to three rows tall), never a white speck.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function turfTop(t, c, r) {
  surface(t, r, c, {oct: OCT_SOFT, amp: 0.45});
  const tn = tones(c, TURF_D);
  for (let i = 0; i < TURF_MARKS; i++) { const x = ri(r, N), y = ri(r, N), tall = 2 + ri(r, 2); for (let k = 0; k < tall; k++) t.set(x, y - k, tn[k === tall - 1 ? 2 : k === 0 ? 0 : 1]); }
}

/**
 * Command. Meadow turf side: dirt under a cool green fringe.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function turfSide(t, c, r) { cappedSide(t, r, c, FRINGE); }

/**
 * Command. Silver grass (a plant, cutout): a short tuft of thin pale blades of different heights standing on the bottom of the tile, each with a slightly lighter tip. At most
 * TUFT_ROWS[1] rows tall, so a block of it is under two thirds of a block: tall slanted planes were what smeared the meadow.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
export function tuft(t, c, r) {
  const body = tones(c, [-0.4, -0.05]), tip = tones(c, [TUFT_TIP])[0];
  for (let b = 0; b < TUFT_BLADES; b++) {
    const x0 = 1 + Math.floor(b * (N - 2) / TUFT_BLADES) + ri(r, 2), rows = TUFT_ROWS[0] + ri(r, TUFT_ROWS[1] - TUFT_ROWS[0] + 1), lean = ri(r, 3) - 1;
    for (let k = 0; k < rows; k++) t.set(x0 + Math.round(lean * k / rows), N - 1 - k, k === rows - 1 ? tip : k < 2 ? body[0] : body[1]);
  }
}

/**
 * Command. Moonflower (open, a cutout): a stem with two leaves and a round head of PETAL_R petals round a warm heart.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function bloom(t, c) {
  for (let y = HEAD[1] + 3; y < N; y++) t.set(STEM_X, y, STEM);
  for (const [dx, dy] of [[-1, 11], [-2, 10], [1, 9], [2, 8]]) t.set(STEM_X + dx, dy, STEM);
  const [shadow, body, lit] = tones(c, PETAL_D);
  t.ellipse(HEAD[0], HEAD[1], PETAL_R, PETAL_R, (nd, dx, dy) => nd < 0.12 ? HEART : (dy > 1.5 ? shadow : dy < -2 ? lit : body));
}

/**
 * Command. Moonbud (a cutout): the shut flower, a dark teardrop on a short stem, folded petals marked by one line.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function bud(t, c) {
  for (let y = 9; y < N; y++) t.set(STEM_X, y, STEM);
  const [shadow, body] = tones(c, [-0.3, 0]);
  t.ellipse(STEM_X + 0.5, 6.5, 2.2, 3.6, (nd, dx) => dx > 0.8 ? shadow : body);
  for (let y = 5; y < 9; y++) t.set(STEM_X, y, shadow);
}

/**
 * Command. Moonstone: a pale disc, calm, with a few dim seas and small craters (a ring of shadow and a lit lip). No bright pixel: the block gives light, the tile does not sparkle.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function moonstone(t, c, r) {
  surface(t, r, c, {oct: OCT_SOFT, amp: 0.25});
  const [sea] = tones(c, [SEA_D]), [rim, lip] = tones(c, CRATER_D);
  for (let i = 0; i < SEAS.count; i++) t.ellipse(ri(r, N), ri(r, N), SEAS.radius[0] + r() * (SEAS.radius[1] - SEAS.radius[0]), SEAS.radius[0] + r() * (SEAS.radius[1] - SEAS.radius[0]), () => sea);
  for (let i = 0; i < CRATERS.count; i++) t.ellipse(ri(r, N), ri(r, N), CRATERS.radius, CRATERS.radius, (nd, dx, dy) => nd > 0.55 ? (dx + dy > 0 ? lip : rim) : null);
}

/**
 * Command. Moonbeam (alpha-blended): a column of pale light, clearest in the middle, in three alpha steps.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function moonbeam(t, c) {
  t.each(x => { const centre = 1 - Math.abs(x - (N - 1) / 2) / (N / 2); return [...c, BEAM_ALPHA[Math.min(BEAM_ALPHA.length - 1, Math.floor(centre * BEAM_ALPHA.length))]]; });
}

/**
 * Command. Hamper side: a basket weave of diagonal strands in two tones.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function hamperSide(t, c) {
  const [dark, body] = tones(c, [-0.35, 0]);
  t.each((x, y) => ((Math.floor(x / WEAVE) + Math.floor(y / WEAVE)) % 2 ? dark : body));
}

/**
 * Command. Hamper top: a red and cream checked cloth over the lid.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function hamperTop(t) {
  t.each((x, y) => ((Math.floor(x / CHECK) + Math.floor(y / CHECK)) % 2 ? CLOTH_RED : CLOTH_CREAM));
}

/**
 * Command. Moon lamp: pale blue frosted glass in square rings round a lighter middle.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function moonLamp(t, c) {
  const mid = (N - 1) / 2, core = lighten(c, LAMP_GLOW), [ring] = tones(c, [-0.22]);
  t.each((x, y) => { const q = Math.round(Math.max(Math.abs(x - mid), Math.abs(y - mid))); return q % LAMP_RING === 0 ? ring : q < LAMP_RING ? core : c; });
}

/** Query. Tile name to painter for the Moon Meadow blocks (the silver grass tile is deep/tiles.js's, painted by `tuft`). */
export const moonTileRecipes = () => ({meadow_turf_top: turfTop, meadow_turf_side: turfSide, moonflower: bloom, moonbud: bud, moonstone, moonbeam, picnic_hamper_side: hamperSide, picnic_hamper_top: hamperTop, moon_lamp: moonLamp});
/** The Moon Meadow tiles that are cutouts (plants) and alpha-blended (the beam). */
export const MOON_CUTOUT = ["moonflower", "moonbud"], MOON_BLEND = ["moonbeam"];
