/**
 * Tile art of the belt's blocks: 16 x 16 painters in the style of textures/ (a calm base, darker and lighter clumps, one bold detail).
 * `spaceTileRecipes()` plugs into textures/recipes.js. Painters receive (tile, baseColour, rng, name). Square shapes only.
 */
import {CUBE_WORLDS} from "./worlds.js";
import {hex, mix, lighten, darken, shade} from "../textures/color.js";

/** Command. A base colour with soft clumps of a darker and a lighter shade. */
function ground(t, r, c, amp = 0.3, dark = 0.14, light = 0.88) {
  const d = shade(c, -amp), l = shade(c, amp * 0.8);
  t.each(() => { const v = r(); return v < dark ? d : v > light ? l : c; });
}

/** Grey-brown of lunar dust (dark: the Moon reflects about a tenth of the light), and of the dark plain's basalt dust. */
const REGOLITH = [122, 117, 110], REGOLITH_DARK = [66, 66, 72];
/** Spread of the fine grain of a dust tile (share of its brightness, both ways), and counts of clumps, craterlets and pebbles on a tile. */
const GRAIN = 0.16, CLUMPS = 7, CRATERLETS = 2, PEBBLES = 3;
/** Frost on the ice patches of the dark crater: the dust under it, the frost, and the share of texels that are frosted. */
const FROZEN_DUST = [74, 76, 86], FROST = [214, 228, 238], FROST_SHARE = 0.42;

/** Pure function. A colour at a share of its brightness (no hue shift: dust is neutral). @example tone([100, 50, 0], 0.5) // [50, 25, 0] */
const tone = (c, k) => c.map(v => Math.max(0, Math.min(255, v * k)));

/**
 * Command. Lunar dust: fine grain on every texel, a few soft clumps, craterlets with a bright lip on the sun side and a dark floor, and pebbles with a shadow pixel.
 * Nothing is shiny: no texel is brighter than a pebble's top, and the grain never forms lines.
 */
function dust(t, r, c) {
  t.each(() => tone(c, 1 + (r() - 0.5) * 2 * GRAIN));
  for (let k = 0; k < CLUMPS; k++) { const x = (r() * 14) | 0, y = (r() * 14) | 0, w = 2 + ((r() * 3) | 0), h = 1 + ((r() * 2) | 0), f = r() < 0.5 ? 0.82 : 1.14; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) t.set((x + i) % 16, (y + j) % 16, tone(c, f * (1 + (r() - 0.5) * GRAIN))); }
  for (let k = 0; k < CRATERLETS; k++) { const x = 1 + ((r() * 11) | 0), y = 1 + ((r() * 11) | 0), s = 3 + ((r() * 2) | 0); t.rect(x, y, s, s, tone(c, 0.7)); t.rect(x + 1, y + 1, s - 2, s - 2, tone(c, 0.85)); t.rect(x, y, s, 1, tone(c, 1.25)); t.rect(x, y, 1, s, tone(c, 1.2)); }
  for (let k = 0; k < PEBBLES; k++) { const x = (r() * 13) | 0, y = (r() * 13) | 0; t.rect(x, y, 2, 2, tone(c, 1.3 + r() * 0.2)); t.set(x + 2, y + 1, tone(c, 0.6)); t.set(x + 1, y + 2, tone(c, 0.6)); t.set(x + 2, y + 2, tone(c, 0.6)); }
}

/** Command. Frosted dust: ice that has crept into the dust of a crater floor that never sees the sun. Frost on about two texels in five, in specks and short bars, over dark dust; dull, not a mirror. */
function frostedDust(t, r) {
  t.each(() => tone(FROZEN_DUST, 1 + (r() - 0.5) * 0.3));
  t.each(() => r() < FROST_SHARE ? tone(FROST, 0.72 + r() * 0.28) : null);
  for (let k = 0; k < 3; k++) t.rect((r() * 11) | 0, (r() * 15) | 0, 2 + ((r() * 4) | 0), 1, tone(FROST, 0.95)); // frost bars
  for (let k = 0; k < 2; k++) t.rect((r() * 14) | 0, (r() * 14) | 0, 2, 2, tone(FROZEN_DUST, 0.7)); // a bare dark patch
}

const PEARL = [242, 236, 224], EMBER = [255, 122, 42], BASALT = [52, 54, 61], RIME = [191, 232, 255];
const STAR = [255, 226, 122], HULL = [72, 78, 92], CANOPY = [143, 216, 240];
const CHEESE = [242, 201, 76];

const painters = {
  space_regolith: (t, c, r) => dust(t, r, REGOLITH),
  space_regolith_dark: (t, c, r) => dust(t, r, REGOLITH_DARK),
  space_pearl: (t, c, r) => {
    ground(t, r, PEARL, 0.08);
    for (let k = 0; k < 4; k++) { const x = 1 + k % 2 * 8, y = 1 + (k >> 1) * 8; t.rect(x, y, 6, 6, mix(PEARL, [220, 200, 230], 0.4)); t.rect(x + 1, y + 1, 2, 2, [255, 255, 250]); }
  },
  space_ember_ore: (t, c, r) => {
    ground(t, r, BASALT, 0.25);
    for (let k = 0; k < 3; k++) { let x = (r() * 16) | 0, y = (r() * 16) | 0; for (let s = 0; s < 6; s++) { t.set(x, y, s % 2 ? lighten(EMBER, 0.3) : EMBER); x += r() < 0.5 ? 1 : 0; y += r() < 0.5 ? 1 : -1; } }
  },
  space_lunar_ice: (t, c, r) => frostedDust(t, r),
  space_moon_cheese: (t, c, r) => {
    ground(t, r, CHEESE, 0.1, 0.15, 0.9);
    for (let k = 0; k < 5; k++) { const x = 1 + ((r() * 11) | 0), y = 1 + ((r() * 11) | 0), s = 2 + ((r() * 2) | 0); t.rect(x, y, s, s, darken(CHEESE, 0.5)); t.rect(x, y, s, 1, darken(CHEESE, 0.3)); t.rect(x + 1, y + s, s, 1, lighten(CHEESE, 0.3)); } // square holes
  },
  space_rime: (t, c, r) => {
    t.each((x, y) => [...mix(RIME, [255, 255, 255], ((x + y) % 7 === 0) ? 0.6 : 0.1 * r()), 190]);
    t.rect(3, 3, 10, 1, lighten(RIME, 0.6), 230); t.rect(3, 3, 1, 10, lighten(RIME, 0.6), 230);
  },
  space_starfruit: (t, c, r) => {
    t.each(() => null);
    t.rect(4, 4, 8, 9, STAR); t.rect(5, 5, 2, 7, lighten(STAR, 0.5)); t.rect(9, 5, 1, 7, darken(STAR, 0.2)); t.rect(7, 2, 2, 2, [90, 150, 60]);
  },
  space_thruster: (t, c, r) => {
    t.fill(darken(HULL, 0.3));
    t.rect(2, 2, 12, 12, [60, 40, 30]); t.rect(4, 4, 8, 8, [255, 140, 50]); t.rect(6, 6, 4, 4, [255, 230, 160]);
  },
  space_console_top: (t, c, r) => {
    t.fill(HULL); t.rect(1, 1, 14, 14, darken(HULL, 0.35));
    t.rect(3, 3, 10, 5, [40, 140, 190]); t.rect(4, 4, 3, 1, [170, 240, 255]); t.rect(8, 6, 4, 1, [120, 220, 255]);
    for (let k = 0; k < 4; k++) t.rect(3 + k * 3, 10, 2, 2, [[230, 80, 70], [250, 200, 60], [90, 220, 120], [90, 180, 255]][k]);
  },
  space_canopy: (t, c, r) => {
    t.each((x, y) => [...CANOPY, x === 0 || y === 0 || x === 15 || y === 15 ? 255 : 110]);
    t.rect(0, 0, 16, 1, darken(HULL, 0.2)); t.rect(0, 15, 16, 1, darken(HULL, 0.2)); t.rect(0, 0, 1, 16, darken(HULL, 0.2)); t.rect(15, 0, 1, 16, darken(HULL, 0.2));
    t.rect(3, 3, 4, 1, [235, 250, 255], 200); t.rect(3, 4, 1, 3, [235, 250, 255], 200);
  },
};

/**
 * Command. The top of a linking book on its lectern: an open book with a square picture of the world (a cube face on a dark page).
 *
 * @param {object} t - tile
 * @param {number[]} cover @param {number[]} trim @param {number[]} land - colours
 */
function bookTop(t, cover, trim, land) {
  t.fill(darken(cover, 0.2));
  t.rect(1, 2, 14, 12, cover); t.rect(2, 3, 5, 10, [236, 228, 206]); t.rect(9, 3, 5, 10, [236, 228, 206]); t.rect(7, 2, 2, 12, darken(cover, 0.4));
  t.rect(10, 5, 3, 3, [16, 16, 24]); t.rect(10, 5, 3, 1, land); t.rect(11, 6, 1, 1, lighten(land, 0.3));
  for (let y = 5; y <= 11; y += 2) t.rect(3, y, 3, 1, [150, 140, 120]);
  t.rect(1, 2, 14, 1, trim); t.rect(1, 13, 14, 1, trim);
}

/** Tiles with fully clear pixels (alpha 0 or 255, alpha-tested): the starfruit is a small box on a clear tile. */
export const SPACE_CUTOUT = new Set(["space_starfruit"]);
/** Tiles that are partly clear (alpha-blended): rime crystal and the cockpit glass. */
export const SPACE_BLEND = new Set(["space_rime", "space_canopy"]);

/** Pure function (builds painters). Every tile painter of the belt, book tops included. */
export function spaceTileRecipes() {
  const out = {...painters};
  for (const w of CUBE_WORLDS) out[`space_book_${w.id}`] = t => bookTop(t, hex(w.cover), hex(w.trim), hex(w.colour));
  return out;
}
