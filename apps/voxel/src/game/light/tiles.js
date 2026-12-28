/**
 * Tile art and item icons for the light parts (16 x 16 pixel painters in the style of textures/: a metal plate, a one pixel
 * bevel and one glyph that says what the part does). `lightTileRecipes()` plugs into textures/recipes.js; `LIGHT_ICON_PAINTERS`
 * plugs into icons.js. Part tiles are named `beam_<kind>_side` and `beam_<kind>_top`.
 */
import {BIN_RGB} from "./constants.js";
import {PARTS} from "./parts.js";
import {STEAM_GLYPHS, STEAM_ICON_PAINTERS} from "./steam-tiles.js";
import {POWER_GLYPHS} from "./power-tiles.js";
import {hex, mix, lighten, darken, shade} from "../textures/color.js";

const STEEL = [[58, 64, 80], [96, 104, 122], [138, 148, 168], [182, 192, 210], [222, 230, 242]];
const SIZE = 16;
const LAST = SIZE - 1;

/** Command. Paints a bevelled metal plate in the given tone (0..4 index into STEEL for the face). */
function plate(t, tone = 1) {
  t.each((x, y) => {
    if (x === 0 || y === 0) return STEEL[Math.min(4, tone + 1)];
    if (x === LAST || y === LAST) return STEEL[Math.max(0, tone - 1)];
    return ((x + y) & 7) === 0 ? STEEL[Math.max(0, tone - 1)] : STEEL[tone];
  });
  for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) t.set(x, y, STEEL[4]);
}

/** Command. A filled disc. */
function disc(t, cx, cy, r, colour) { t.ellipse(cx, cy, r, r, () => colour); }

const GLYPHS = {
  lantern(t, c) {
    plate(t, 1);
    disc(t, 8, 8, 5.6, shade(c, -0.3)); disc(t, 8, 8, 4.2, c); disc(t, 8, 8, 2.4, lighten(c, 0.7));
    for (const [x, y] of [[8, 1], [8, 14], [1, 8], [14, 8]]) t.set(x, y, lighten(c, 0.5));
  },
  mirror(t) {
    plate(t, 0);
    t.rect(3, 3, 10, 10, STEEL[1]);
    for (let i = 0; i < 10; i++) { t.set(3 + i, 12 - i, STEEL[4]); t.set(4 + i, 12 - i, STEEL[3]); if (i < 9) t.set(2 + i, 12 - i, STEEL[2]); }
    t.rect(3, 3, 10, 1, STEEL[2]); t.rect(3, 12, 10, 1, STEEL[0]);
  },
  splitter(t) {
    plate(t, 0);
    t.rect(3, 3, 10, 10, STEEL[1]);
    for (let i = 0; i < 10; i++) { t.set(3 + i, 12 - i, STEEL[4]); if (i > 1) t.set(3 + i, 11 - i, [150, 190, 230]); }
    t.rect(3, 3, 5, 5, [120, 160, 205]); t.rect(8, 8, 5, 5, [120, 160, 205]);
  },
  shutter(t) {
    plate(t, 1);
    for (let y = 3; y < 13; y += 3) { t.rect(3, y, 10, 2, STEEL[2]); t.rect(3, y + 2, 10, 1, STEEL[0]); }
  },
  lamp(t, c) {
    plate(t, 1);
    disc(t, 8, 8, 6, shade(c, -0.55)); disc(t, 8, 8, 4.6, shade(c, -0.1)); disc(t, 8, 8, 3, c); disc(t, 7, 7, 1.4, lighten(c, 0.75));
  },
  rotor(t, c) {
    plate(t, 1);
    disc(t, 8, 8, 5.5, STEEL[0]);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.5;
      for (let k = 2; k < 6; k++) t.set(Math.round(8 + Math.cos(a) * k), Math.round(8 + Math.sin(a) * k), i & 1 ? STEEL[3] : lighten(c, 0.3));
    }
    disc(t, 8, 8, 1.6, STEEL[4]);
  },
  piston(t, c) {
    plate(t, 1);
    t.rect(3, 6, 10, 5, STEEL[0]); t.rect(3, 6, 10, 1, STEEL[2]); t.rect(11, 4, 2, 9, STEEL[3]);
    t.rect(4, 8, 6, 1, lighten(c, 0.4));
  },
  lift(t, c) {
    plate(t, 1);
    for (const y of [3, 7, 11]) for (let i = 0; i < 4; i++) { t.set(8 - i, y + i, lighten(c, 0.3)); t.set(8 + i, y + i, lighten(c, 0.3)); }
  },
  filter(t, c, bin) {
    plate(t, 1);
    t.rect(3, 3, 10, 10, STEEL[0]);
    const tint = BIN_RGB[bin];
    t.rect(4, 4, 8, 8, tint); t.rect(4, 4, 8, 1, lighten(tint, 0.35)); t.rect(4, 11, 8, 1, darken(tint, 0.3));
    t.set(5, 5, [255, 255, 255]);
  },
};

/**
 * Query. Painters for every part tile: tile name -> (tile, colour, rng, name) painter.
 *
 * @returns {Record<string, Function>}
 */
export function lightTileRecipes() {
  const out = {};
  for (const spec of PARTS.values()) {
    if (spec.own) continue; // parts of signals/ paint their own tiles (signals/tiles.js)
    const glyph = GLYPHS[spec.view] ?? STEAM_GLYPHS[spec.view] ?? POWER_GLYPHS[spec.view];
    if (!glyph) throw new Error(`light/tiles.js: no glyph for view ${spec.view}`);
    out[`beam_${spec.kind}_side`] = (t, c) => glyph(t, c, spec.bin);
    out[`beam_${spec.kind}_top`] = (t, c) => { plate(t, 2); disc(t, 8, 8, 4, mix(c, STEEL[0], 0.5)); disc(t, 8, 8, 2, c); };
  }
  return out;
}

/** Icon painters: icon kind -> (pixmap, icon hint). The Lumen Ledger: a brass meter with a glass dial and a needle. */
export const LIGHT_ICON_PAINTERS = {
  ...STEAM_ICON_PAINTERS,
  lumen_ledger(p, ic) {
    const brass = hex(ic.c1), glass = hex(ic.c2);
    p.rect(3, 2, 10, 12, darken(brass, 0.3)); p.rect(3, 2, 10, 1, lighten(brass, 0.4)); p.rect(3, 13, 10, 1, darken(brass, 0.6));
    p.rect(4, 3, 8, 7, [34, 36, 46]); p.rect(5, 4, 6, 5, glass);
    p.line(8, 8, 10, 5, [255, 88, 64]); p.set(8, 8, [255, 255, 255]);
    for (let i = 0; i < 4; i++) p.set(5 + i * 2, 11, BIN_RGB[i]);
  },
};
