/**
 * Tile painters of the Salt Bed blocks (salt_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * Nothing here has a bright speck: salt reads as noise when it glitters (owner msg 295), so every light mark is a line or a whole facet, and every tile is matt.
 * `saltTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, surface, tones, OCT_SOFT} from "../../textures/core.js";
import {lighten} from "../../textures/color.js";

/** Grey salt: the rows between two strata, the wobble of a stratum along x (texels), and the tones of the strata (dark seam, body, pale band). */
const STRATUM = 5, STRATUM_WOBBLE = 1.4, STRATA_D = [-0.42, 0, 0.2];
/** Carved salt: the tones of the panel edge (shadow, lit). */
const PANEL_D = [-0.3, 0.16];
/** One alpha for halite (a blend tile keeps at most 3 alpha values) and for the lamp; the lamp's rings (texels apart) and how far its middle leans toward white. */
const HALITE_ALPHA = 150, LAMP_ALPHA = 200, LAMP_RING = 3, LAMP_GLOW = 0.5;
/** Halite's facet: the diagonal lines' pitch (texels) and the shade steps (body, lit edge, shadow edge, line). */
const FACET_PITCH = 8, HALITE_D = [-0.2, 0.22, -0.5, 0.06];

/**
 * Command. Grey salt: a calm grey body crossed by thin strata that wave a little, dark seams and pale bands.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function greySalt(t, c, r) {
  surface(t, r, c, {oct: OCT_SOFT, amp: 0.45});
  const tn = tones(c, STRATA_D), phase = r() * Math.PI * 2;
  t.each((x, y) => {
    const band = (((y + Math.sin(x * Math.PI / (N / 2) + phase) * STRATUM_WOBBLE) % STRATUM) + STRATUM) % STRATUM;
    return band < 1 ? tn[0] : band > STRATUM - 1.5 ? tn[2] : null;
  });
}

/**
 * Command. Carved salt: a smooth cream panel with a lit top-left edge and a shadowed bottom-right edge, like a cut block.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function carvedSalt(t, c, r) {
  surface(t, r, c, {oct: OCT_SOFT, amp: 0.25});
  const [shadow, lit] = tones(c, PANEL_D);
  t.each((x, y) => x === N - 1 || y === N - 1 ? shadow : x === 0 || y === 0 ? lit : null);
}

/**
 * Command. Halite: a clear cube. Diagonal facet lines, a lit and a shadowed edge, one alpha everywhere.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function halite(t, c) {
  const [body, edge, shadow, line] = tones(c, HALITE_D);
  t.each((x, y) => {
    if (x === N - 1 || y === N - 1) return [...shadow, HALITE_ALPHA];
    if (x === 0 || y === 0) return [...edge, HALITE_ALPHA];
    return [...((x + y) % FACET_PITCH === 0 ? line : body), HALITE_ALPHA];
  });
  t.materialAll(0, 0);
}

/**
 * Command. A salt crystal lamp: warm rings round a pale middle, one alpha.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function crystalLamp(t, c) {
  const mid = (N - 1) / 2, core = lighten(c, LAMP_GLOW), [ring] = tones(c, [-0.25]);
  t.each((x, y) => { const q = Math.round(Math.hypot(x - mid, y - mid)); return [...(q % LAMP_RING === 0 ? ring : q < LAMP_RING ? core : c), LAMP_ALPHA]; });
  t.materialAll(0, 0);
}

/** Query. Tile name to painter for the blocks of the Salt Bed. */
export const saltTileRecipes = () => ({grey_salt: greySalt, carved_salt: carvedSalt, halite_crystal: halite, salt_crystal_lamp: crystalLamp});
/** The Salt Bed tiles that are alpha-blended (textures.js adds them to its BLEND set). */
export const SALT_BLEND = ["halite_crystal", "salt_crystal_lamp"];
