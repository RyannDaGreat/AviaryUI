/**
 * Tile art of the signal blocks. Parts are small steel-and-brass plates with one square glyph that says what they do, and one amber
 * accent (the colour of light). Everything is made of straight edges: no round shapes. Scaffolding is a wooden lattice, concrete and its powder
 * use the plaster hues of the region palettes, the flower pot is terracotta.
 * `signalTileRecipes()` plugs into textures/recipes.js; `SIGNAL_CUTOUT` into the cutout set of textures.js.
 * Tile names: `<block>_side` and `<block>_top` for every part block (e.g. `sig_lever_side`), plus the plain tiles in signalTileRecipes.
 */
import {PARTS} from "../light/parts.js";
import {N, grain, noise, rankLevels, tones} from "../textures/core.js";
import {shade} from "../textures/color.js";
import {CONCRETE_COLORS} from "./constants.js";
import "./parts.js"; // registers the part kinds (side effect)

/** Tone steps of a plate: dark edge, shadow, base, light, highlight. */
const FIVE = [-0.65, -0.3, 0, 0.3, 0.55];
/** The accent colour of every glyph: the amber of light. */
const AMBER = [236, 170, 52];
/** Size of a glyph bitmap, and where it starts on the 16 x 16 tile so it sits in the middle. */
const GLYPH = 8, GLYPH_AT = 4;
/** How far the glyph ink is darker and the glyph light is lighter than the plate (shade steps). */
const INK = -0.8, LIGHT = 0.5;
/** Clay colour of the pot's soil. */
const SOIL = [96, 70, 48];
/** Fully clear pixel of a cutout tile. */
const CLEAR = [0, 0, 0, 0];

/**
 * Glyph bitmaps, 8 x 8: `#` ink, `o` light tone of the plate, `a` amber, `.` the plate shows through.
 * Every glyph is a straight-edged shape, no circles.
 */
const GLYPHS = {
  lever: ["......aa", ".....aa.", "....#a..", "...#....", "..#.....", ".##.....", "####....", "########"],
  button_stone: ["########", "#......#", "#.oooo.#", "#.o##o.#", "#.o##o.#", "#.oooo.#", "#......#", "########"],
  button_wood: ["########", "#......#", "#.oooo.#", "#.oooo.#", "#.oooo.#", "#.oooo.#", "#......#", "########"],
  plate_wood: ["........", "........", "########", "#oooooo#", "#oooooo#", "#oooooo#", "########", "........"],
  plate_stone: ["........", "........", "########", "#o#oo#o#", "#oooooo#", "#o#oo#o#", "########", "........"],
  plate_weighted: ["........", "########", "#oooooo#", "#o#aa#o#", "#o#aa#o#", "#oooooo#", "########", "........"],
  daylight: ["...a....", ".a.a.a..", "..aaa...", "aaaaaaa.", "..aaa...", ".a.a.a..", "...a....", "........"],
  tripwire: ["#######.", "#ooooo#.", "#oo#oo#.", "#o#a#o#.", "#oo#oo#.", "#ooooo#.", "#######.", "aaaaaaaa"],
  rail_eye: ["..####..", ".#oooo#.", ".#o##o#.", "..####..", "........", "#.#.#.#.", "########", "#.#.#.#."],
  observer: ["########", "#oooooo#", "#oa##ao#", "#oooooo#", "#o####o#", "#oooooo#", "########", "........"],
  reader: ["......##", "......##", "....####", "....####", "..######", "..######", "########", "########"],
  relay: ["#######.", "#ooooo#.", "#oo#oo#.", "#oo#oo#.", "#oo#aa#.", "#ooooo#.", "#######.", "........"],
  inverter: ["#.......", "###.....", "#####...", "######..", "#####.aa", "###...aa", "#.......", "........"],
  conduit: ["....#...", "....##..", "########", "....##..", "....#...", "........", "........", "........"],
  lamp_block: ["aaaaaaaa", "a######a", "a#oooo#a", "a#oooo#a", "a#oooo#a", "a#oooo#a", "a######a", "aaaaaaaa"],
  block_piston: ["...##...", "..####..", ".######.", "...##...", "...##...", "...##...", "########", "########"],
  block_piston_sticky: ["...aa...", "..aaaa..", ".aaaaaa.", "...##...", "...##...", "...##...", "########", "########"],
  servo: ["######..", "#oooo#..", "#oooo#..", "#ooao#..", "#oooo#..", "#oooo#..", "######..", "........"],
  note: ["...###..", "...#.##.", "...#..#.", "...#....", "..##....", ".###....", ".##.....", "........"],
  dropper: ["########", "#oooooo#", "#o####o#", "#o#aa#o#", "#o####o#", "#oooooo#", "########", "...##..."],
  dispenser: ["########", "#oooooo#", "#o####o#", "#o#aa#o#", "#o####o#", "#oooooo#", "########", "#.#..#.#"],
  hopper_sig: ["########", "#oooooo#", ".#oooo#.", "..#oo#..", "...##...", "...##...", "...##...", "........"],
  sorter: ["...##...", "...##...", "..####..", ".##..##.", "##....##", "a......a", "a......a", "........"],
};

/** Command. Paints a bevelled plate of the block colour: light edge top and left, dark bottom and right, a sparse stipple, four corner rivets. */
function plate(t, c) {
  const sh = tones(c, FIVE);
  t.each((x, y) => {
    if (x === 0 || y === 0) return sh[4];
    if (x === N - 1 || y === N - 1) return sh[0];
    return ((x + y) & 7) === 0 ? sh[1] : sh[2];
  });
  for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) t.set(x, y, sh[4]);
}

/** Command. Draws a glyph bitmap in the middle of the tile. */
function drawGlyph(t, c, rows) {
  const ink = shade(c, INK), light = shade(c, LIGHT);
  rows.forEach((row, y) => {
    for (let x = 0; x < GLYPH; x++) {
      const colour = {"#": ink, o: light, a: AMBER}[row[x]];
      if (colour) t.set(GLYPH_AT + x, GLYPH_AT + y, colour);
    }
  });
}

/** Command. A cutout lattice of wooden bars: posts at the sides, rails at the top, middle and bottom, a diagonal brace; the rest is clear. */
function scaffoldSide(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => {
    const post = x < 2 || x > N - 3, rail = y < 2 || y > N - 3 || (y > 6 && y < 9), brace = Math.abs(x - y) < 1 && x > 1 && x < N - 2;
    if (!post && !rail && !brace) return CLEAR;
    const edge = x === 0 || y === 0 || x === 2 || y === 7;
    return sh[edge ? 3 : g[y * N + x] > 0.6 ? 1 : 2];
  });
}

/** Command. Top of the scaffolding: a square grid of bars, clear in the squares. */
function scaffoldTop(t, c) {
  const sh = tones(c, FIVE), bar = v => v < 2 || v > N - 3 || (v > 6 && v < 9);
  t.each((x, y) => (bar(x) || bar(y) ? sh[(x + y) & 1 ? 2 : 3] : CLEAR));
}

/** Command. Concrete: very fine, calm grain in the colour of the block. */
function concrete(t, c, r) { grain(t, r, c, {bands: [0.05, 0.2, 0.75], std: 3.2}); }

/** Command. Concrete powder: coarser sand-like grain with a few lighter and darker flecks. */
function powder(t, c, r) {
  const s = grain(t, r, c, {bands: [0.04, 0.2, 0.76], std: 6}), fleck = rankLevels(noise(r, 16), [0.06, 0.88, 0.06]);
  t.each((x, y) => (fleck[y * N + x] === 1 ? null : s.sh[fleck[y * N + x] === 0 ? 1 : 5]));
}

/** Command. Terracotta pot side: bands of clay with a lighter rim at the top. */
function potSide(t, c) {
  const sh = tones(c, FIVE);
  t.each((x, y) => (y < 3 ? sh[(x & 3) === 0 ? 3 : 4] : y > N - 3 ? sh[0] : x === 0 ? sh[3] : x === N - 1 ? sh[1] : sh[(y + (x >> 2)) % 5 === 0 ? 1 : 2]));
}

/** Command. Pot top: soil inside a clay rim. */
function potTop(t, c, r) {
  const sh = tones(c, FIVE), soil = tones(SOIL, FIVE), g = noise(r, 8);
  t.each((x, y) => (x < 2 || y < 2 || x > N - 3 || y > N - 3 ? sh[3] : soil[g[y * N + x] > 0.7 ? 3 : g[y * N + x] < 0.3 ? 1 : 2]));
}

/** Tiles of the plain signal blocks that are cutouts (alpha 0 or 255), for textures.js. */
export const SIGNAL_CUTOUT = ["scaffold_side", "scaffold_top"];

/**
 * Query. Painters for every tile of the signal blocks: tile name -> (tile, colour, rng, name) painter.
 *
 * @returns {Record<string, Function>}
 */
export function signalTileRecipes() {
  const out = {};
  for (const spec of PARTS.values()) {
    if (!spec.own) continue;
    const rows = GLYPHS[spec.kind];
    if (!rows) throw new Error(`signals/tiles.js: no glyph for part kind ${spec.kind}`);
    out[`${spec.block}_side`] = (t, c) => { plate(t, c); drawGlyph(t, c, rows); };
    out[`${spec.block}_top`] = (t, c) => { plate(t, c); t.rect(4, 4, 8, 8, shade(c, -0.25)); t.rect(5, 5, 6, 6, shade(c, 0.1)); };
  }
  out.sig_lamp_on_side = (t, c) => { plate(t, c); drawGlyph(t, c, GLYPHS.lamp_block); t.rect(6, 6, 4, 4, [255, 244, 200]); };
  out.sig_lamp_on_top = out.sig_lamp_top;
  out.scaffold_side = scaffoldSide; out.scaffold_top = scaffoldTop;
  for (const [key] of CONCRETE_COLORS) { out[`concrete_${key}`] = concrete; out[`concrete_powder_${key}`] = powder; }
  out.flower_pot_side = potSide; out.flower_pot_top = potTop;
  return out;
}
