/**
 * Tile painters of the Fossil Gallery's dig site (fossil_blocks.js): the dust a fossil lies in, amber with things trapped in it, the tools on the ground, and the field crate.
 * Same house rules as deep/tiles.js: one base colour per tile (the block's `color`), OKLab ramps, calm grain, 16 px tiles.
 */
import {N, BANDS_FINE, BANDS_ROCK, grain, tones, ri} from "../../textures/core.js";
import {darken, lighten, mix} from "../../textures/color.js";
import {crate} from "../../textures/built.js";

const BONE = [232, 224, 204], BONE_SHADE = [168, 156, 130], CLAW = [60, 52, 44];
const AMBER_GRAIN_STD = 4, AMBER_DEEP = [150, 70, 14], AMBER_GLOW = [255, 214, 120];
const DUST_STD = 5;

/**
 * Command. Dusty ground with a bone end showing: fine pale grain, and a rounded bone knob and a short shaft coming out of it, so a player knows to brush here.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - base colour (dust) @param {() => number} r
 */
function buriedBone(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: DUST_STD});
  const x = 3 + ri(r, 4), y = 4 + ri(r, 4);
  t.rect(x, y, 8, 3, BONE_SHADE); t.rect(x, y, 8, 2, BONE); // the shaft
  t.ellipse(x + 8, y + 1.5, 2.6, 2.6, nd => nd > 0.6 ? BONE_SHADE : BONE); // the knob at its end
  t.ellipse(x - 0.5, y + 1.5, 2.2, 2.2, nd => nd > 0.6 ? BONE_SHADE : BONE);
  for (let i = 0; i < 6; i++) t.set(ri(r, N), ri(r, N), lighten(c, 0.25)); // dust drifted over the bone
}

/**
 * Command. Dusty ground with the print of a coiled shell showing: rings of pale shell round a dark middle, half covered by dust.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function buriedShell(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: DUST_STD});
  const shell = tones(BONE, [-0.5, -0.2, 0.15]), x = 6 + ri(r, 4), y = 6 + ri(r, 4);
  t.ellipse(x, y, 5.4, 5.4, nd => nd > 0.85 ? shell[0] : nd > 0.68 ? shell[2] : nd > 0.54 ? shell[1] : nd > 0.4 ? shell[2] : nd > 0.26 ? shell[1] : shell[0]);
  for (let i = 0; i < 10; i++) t.set(x - 5 + ri(r, 11), y - 5 + ri(r, 6), lighten(c, 0.1)); // dust over the upper half
}

/** Command. The amber body: a deep gold with a bright pool at one corner and fine streaks, the same under every inclusion. */
function amberBody(t, c, r) {
  grain(t, r, c, {bands: BANDS_ROCK, std: AMBER_GRAIN_STD});
  const hot = tones(c, [0.15, 0.35]);
  t.each((x, y) => { const d = Math.hypot(x - 4, y - 4); return d < 5 ? mix(hot[0], AMBER_GLOW, 1 - d / 5) : null; });
  for (let i = 0; i < 4; i++) { const x = ri(r, N), y = ri(r, N - 4); t.rect(x, y, 1, 3 + ri(r, 2), darken(c, 0.12)); }
  t.rect(0, 0, N, 1, mix(c, AMBER_DEEP, 0.5)); t.rect(0, N - 1, N, 1, mix(c, AMBER_DEEP, 0.5)); t.rect(0, 0, 1, N, mix(c, AMBER_DEEP, 0.5)); t.rect(N - 1, 0, 1, N, mix(c, AMBER_DEEP, 0.5)); // a darker rim, as a gem has
}

/**
 * Command. Amber: clear gold, a bright pool at one corner, nothing in it.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - base colour (gold) @param {() => number} r
 */
function amberClear(t, c, r) { amberBody(t, c, r); }

/** Command. Amber with a beetle in it: a dark oval body with a seam down its back, six legs and two feelers. */
function amberBeetle(t, c, r) {
  amberBody(t, c, r);
  const shell = [58, 36, 16], seam = [30, 18, 8];
  t.ellipse(8, 8.5, 3, 4, nd => nd > 0.7 ? seam : shell);
  t.rect(8, 5, 1, 7, seam); t.ellipse(8, 4, 1.6, 1.4, () => seam);
  for (const dy of [-1, 1, 3]) { t.line(5, 8 + dy, 3, 9 + dy, seam); t.line(11, 8 + dy, 13, 9 + dy, seam); }
  t.line(7, 3, 5, 1, seam); t.line(9, 3, 11, 1, seam);
  t.set(6, 7, lighten(shell, 0.5));
}

/** Command. Amber with a fern leaf in it: a curved stem with paired leaflets, dark green gone brown in the gold. */
function amberFern(t, c, r) {
  amberBody(t, c, r);
  const leaf = [60, 70, 20], rib = [36, 40, 12];
  t.line(3, 13, 12, 3, rib);
  for (let k = 0; k < 6; k++) {
    const x = 3 + k * 1.5, y = 13 - k * 1.7, len = 3 - k * 0.3;
    t.line(Math.round(x), Math.round(y), Math.round(x - len), Math.round(y - len * 0.7), leaf); t.line(Math.round(x), Math.round(y), Math.round(x + len * 0.7), Math.round(y + len * 0.5), leaf);
  }
}

/** Command. Amber with a feather in it: a long pale quill with a dark vane on both sides, slightly bent. */
function amberFeather(t, c, r) {
  amberBody(t, c, r);
  const quill = [236, 226, 196], vane = [92, 64, 40];
  for (let k = 0; k < 11; k++) {
    const x = 4 + k * 0.75, y = 13 - k;
    t.line(Math.round(x - 2 + k * 0.1), Math.round(y), Math.round(x), Math.round(y), vane); t.line(Math.round(x), Math.round(y), Math.round(x + 2 - k * 0.1), Math.round(y - 1), vane);
    t.set(Math.round(x), Math.round(y), quill);
  }
}

/**
 * Command. Dig tools leaning on a stake, as a cutout sprite: a pick, a brush and a trowel.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - base colour (wood) @param {() => number} r
 */
function digTools(t, c, r) {
  const wood = tones(c, [-0.35, 0, 0.3]), iron = [160, 164, 170], iron_dark = [90, 94, 100], bristle = [216, 190, 120], bristle_dark = [150, 122, 70];
  t.rect(7, 4, 2, 12, wood[1]); t.rect(7, 4, 1, 12, wood[2]); t.rect(8, 4, 1, 12, wood[0]); // the stake
  t.line(4, 15, 6, 5, wood[1]); t.line(3, 15, 5, 5, wood[0]); // the pick's handle
  t.rect(2, 3, 7, 2, iron); t.rect(2, 4, 7, 1, iron_dark); t.set(1, 4, iron); t.set(9, 3, iron); // its head
  t.line(11, 15, 9, 6, wood[1]); t.rect(9, 3, 3, 3, bristle); t.rect(9, 5, 3, 1, bristle_dark); // the brush: handle and bristles up
  t.line(13, 15, 13, 9, wood[0]); t.rect(12, 6, 3, 3, iron); t.rect(12, 8, 3, 1, iron_dark); // the trowel
  for (let i = 0; i < 3; i++) t.set(1 + ri(r, 14), 15, mix(c, CLAW, 0.5)); // soil at the feet
}

/** Command. The field crate's side: a braced crate with a pale label and a bone drawn on it. */
function fieldCrateSide(t, c, r) {
  crate(t, c, r, true);
  t.rect(4, 5, 8, 6, [226, 214, 186]); t.rect(4, 5, 8, 1, [250, 242, 220]);
  t.rect(5, 8, 6, 1, [150, 130, 100]); t.set(5, 7, [150, 130, 100]); t.set(5, 9, [150, 130, 100]); t.set(10, 7, [150, 130, 100]); t.set(10, 9, [150, 130, 100]); // a bone
}

/** Command. The field crate's top: the plain lid. */
function fieldCrateTop(t, c, r) { crate(t, c, r, false); }

/** The dig site tiles that are cutouts (alpha exactly 0 or 255; textures.js adds them to its CUTOUT set). */
export const FOSSIL_CUTOUT = ["fo_tools"];

/** Query. Tile name to painter for every tile of the dig site blocks (textures/recipes.js adds them). */
export const fossilSiteTileRecipes = () => ({
  fo_buried: buriedBone, fo_buried_shell: buriedShell, fo_amber_clear: amberClear, fo_amber_beetle: amberBeetle, fo_amber_fern: amberFern, fo_amber_feather: amberFeather,
  fo_tools: digTools, fo_crate_side: fieldCrateSide, fo_crate_top: fieldCrateTop,
});
