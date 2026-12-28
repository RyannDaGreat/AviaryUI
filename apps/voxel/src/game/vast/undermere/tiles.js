/**
 * Tile painters of Undermere's own blocks (blocks.js registerUndermere2Blocks): the script (script.js: numerals, dials, word glyphs), the
 * supper left on the tables, the vote tokens, and the Heart's core cold and lit. All opaque, in the house rules of textures.js (calm base,
 * a few clumps, one bold detail). `undermereTileRecipes()` plugs into textures/recipes.js.
 */
import {lighten, darken, shade} from "../../textures/color.js";
import {scriptTileRecipes} from "./script.js";

/** Colours: the oak of a table, a glazed bowl, the stew in it, a heel of bread; a token of pale fired clay; the Heart's iron and glow. */
const OAK = [150, 112, 72], GLAZE = [92, 120, 128], STEW = [140, 82, 46], BREAD = [196, 150, 88];
const CLAY = [222, 206, 176], IRON = [70, 74, 84], EMBER = [255, 170, 70], COLD = [74, 62, 58];

/** Command. A calm fill: the colour with a few darker and lighter pixels. */
function calm(t, r, c, amp = 0.2) {
  const dark = shade(c, -amp), light = shade(c, amp * 0.8);
  t.each(() => { const v = r(); return v < 0.14 ? dark : v > 0.88 ? light : c; });
}

/** Command. An octagon of colour c with inradius `rad` round (cx, cy) (pixels whose octagon distance is within it). */
function octagon(t, cx, cy, rad, c) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const dx = Math.abs(x + 0.5 - cx), dy = Math.abs(y + 0.5 - cy);
    if (Math.max(dx, dy, (dx + dy) * Math.SQRT1_2) <= rad) t.set(x, y, typeof c === "function" ? c(x, y) : c);
  }
}

/** Pure function. The painters by tile name. @example Object.keys(undermereTileRecipes()).includes("um_supper_top") // true */
export function undermereTileRecipes() {
  return {
    ...scriptTileRecipes(),
    /** A bowl of stew gone cold and a heel of bread, on the oak of the table. */
    um_supper_top: (t, c, r) => {
      calm(t, r, OAK, 0.25);
      octagon(t, 6, 7, 5, darken(GLAZE, 0.25)); octagon(t, 6, 7, 4, GLAZE); octagon(t, 6, 7, 3, STEW);
      t.set(5, 6, lighten(STEW, 0.3)); t.set(7, 8, darken(STEW, 0.3));
      t.rect(11, 9, 4, 3, BREAD); t.rect(11, 9, 4, 1, lighten(BREAD, 0.3)); t.rect(11, 11, 4, 1, darken(BREAD, 0.3));
    },
    /** Vote tokens: small octagons of pale fired clay, each with a thumbprint. */
    um_token: (t, c, r) => {
      calm(t, r, darken(CLAY, 0.3), 0.15);
      for (const [x, y] of [[4, 4], [11, 5], [5, 11], [11, 12]]) { octagon(t, x, y, 3, CLAY); t.set(x - 1, y - 1, darken(CLAY, 0.2)); t.set(x - 2, y - 2, lighten(CLAY, 0.3)); }
    },
    /** The Heart's core, cold: dark iron with a dead ember grate. */
    um_heart_cold: (t, c, r) => {
      calm(t, r, IRON, 0.18);
      for (let i = 2; i < 14; i += 3) t.rect(2, i, 12, 1, darken(IRON, 0.4));
      octagon(t, 8, 8, 3, COLD);
    },
    /** The Heart's core, lit: the same grate with the deep fire showing through it. */
    um_heart_lit: (t, c, r) => {
      calm(t, r, IRON, 0.18);
      for (let i = 2; i < 14; i += 3) t.rect(2, i, 12, 1, darken(EMBER, 0.2));
      octagon(t, 8, 8, 3, (x, y) => ((x + y) % 3 ? EMBER : lighten(EMBER, 0.5)));
    },
  };
}
