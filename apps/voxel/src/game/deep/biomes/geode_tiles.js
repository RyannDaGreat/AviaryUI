/**
 * Tile painters of the Crystal Geode Hall blocks (geode_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * Nothing here has a bright speck: every glint is a straight line or a whole facet, and every tile is matt (no highlight in the shader), because specks read as noise (owner msg 295).
 * `geodeTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, tones} from "../../textures/core.js";
import {hex, lighten, mix} from "../../textures/color.js";

/** The six crystal hues as colours, in the order of geode_geom.js HUES (the heart crystal splits its light into these). */
const HUE_RGB = ["#ecb24e", "#52cdb9", "#e283ad", "#9a5cf0", "#4a8cff", "#5ae08a"].map(hex);
/** One alpha for every crystal tile (the xtal crystals use the same), and the widths (px) of the facet bands of a great crystal, left to right; they add up to the tile width. */
const CRYSTAL_ALPHA = 176, BANDS = [5, 3, 4, 4];
/** Shade steps of a great crystal: body, second body, lit edge, shadow edge, growth line. */
const CRYSTAL_D = [-0.5, -0.32, 0.12, -0.78, 0.38];
/** The growth line runs diagonally, this many texels between two lines. */
const LINE_PITCH = 16;
/** How far the heart crystal's facets lean toward white (the colour of a band is its hue, this much paler). */
const HEART_PALE = 0.55, HEART_WHITE = [236, 230, 255];
/** Beam: the alpha of its edge and middle, in this many steps (a blend tile keeps at most 3 alpha values: tests/transparency.mjs MAX_BLEND_ALPHAS). */
const BEAM_ALPHA = [30, 92], BEAM_STEPS = 3;
/** Seal: alpha of the plate and of its rings, the texels between two rings, and the tint of the rings (toward white). */
const SEAL_ALPHA = [110, 200], SEAL_RING = 4, SEAL_GLOW = 0.45;

/**
 * Command. A great crystal: tall facet bands (a lit left edge, a dark right edge, two body tones) and one thin growth line running across them at a slant, the colour of the lit edge.
 * No dots, one alpha everywhere, matt.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - the hue @param {() => number} r
 */
function greatCrystal(t, c) {
  const [body, bodyAlt, edge, shadow, line] = tones(c, CRYSTAL_D), starts = BANDS.map((_, i) => BANDS.slice(0, i).reduce((a, w) => a + w, 0));
  t.each((x, y) => {
    const band = starts.findLastIndex(s0 => x >= s0), local = x - starts[band];
    if ((x + 2 * y) % LINE_PITCH === 0) return [...line, CRYSTAL_ALPHA];
    if (local === BANDS[band] - 1) return [...shadow, CRYSTAL_ALPHA];
    if (local === 0) return [...edge, CRYSTAL_ALPHA];
    return [...(band % 2 ? bodyAlt : body), CRYSTAL_ALPHA];
  });
  t.materialAll(0, 0);
}

/**
 * Command. The heart crystal: a pale glass whose tint drifts smoothly through the six crystal hues from one side of the block to the other (a prism's rainbow, kept soft so a whole trunk does not read as stripes).
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - unused (the drift carries its own hues) @param {() => number} r
 */
function heartCrystal(t) {
  t.each(x => {
    const u = x / N * (HUE_RGB.length - 1), i = Math.min(HUE_RGB.length - 2, Math.floor(u)), tint = mix(HUE_RGB[i], HUE_RGB[i + 1], u - i);
    return [...mix(tint, HEART_WHITE, HEART_PALE), CRYSTAL_ALPHA];
  });
  t.materialAll(0, 0);
}

/**
 * Command. A beam of coloured light (a pale column, clearer at the edges, with soft vertical streaks): the colour of its hue.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - the hue @param {() => number} r
 */
function prismBeam(t, c) {
  t.each(x => {
    const centre = 1 - Math.abs(x - (N - 1) / 2) / (N / 2), step = Math.min(BEAM_STEPS - 1, Math.floor(centre * BEAM_STEPS));
    return [...c, Math.round(BEAM_ALPHA[0] + (BEAM_ALPHA[1] - BEAM_ALPHA[0]) * step / (BEAM_STEPS - 1))];
  });
  t.materialAll(0, 0);
}

/**
 * Command. The Resonant Seal: a violet glass plate with rings spreading from its middle, as a struck bell shows its note.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - the plate colour @param {() => number} r
 */
function resonantSeal(t, c) {
  const ring = lighten(c, SEAL_GLOW), mid = (N - 1) / 2;
  t.each((x, y) => Math.round(Math.hypot(x - mid, y - mid)) % SEAL_RING === 0 ? [...ring, SEAL_ALPHA[1]] : [...c, SEAL_ALPHA[0]]);
  t.materialAll(0, 0);
}

/** Query. Tile name to painter for the blocks of the Crystal Geode Hall. */
export function geodeTileRecipes() {
  const R = {heart_crystal: heartCrystal, resonant_seal: resonantSeal};
  for (const k of ["amber", "teal", "rose", "violet", "azure", "jade"]) { R[`giant_crystal_${k}`] = greatCrystal; R[`prism_beam_${k}`] = prismBeam; }
  return R;
}

/** The Geode tiles that are alpha-blended (textures.js adds them to its BLEND set). */
export const GEODE_BLEND = ["heart_crystal", "resonant_seal", ...["amber", "teal", "rose", "violet", "azure", "jade"].flatMap(k => [`giant_crystal_${k}`, `prism_beam_${k}`])];
