/**
 * Tile art of Amateria: 16 x 16 painters in the style of textures/ (a calm base, soft clumps, one bold detail) in the Age's palette: dark
 * lacquered wood, red lacquer, old gold, teal glass-light and slate. `amateriaTileRecipes()` plugs into textures/recipes.js; painters
 * receive (tile, baseColour, rng). Square shapes only.
 */
import {hex, mix, lighten, darken, shade} from "../../textures/color.js";
import {AMATERIA_AGE} from "./age.js";

const WOOD = [74, 52, 42], LACQUER = [150, 40, 36], GOLD = [222, 172, 72], TEAL = [96, 232, 204], SLATE = [58, 62, 78], BRONZE = [176, 120, 64], LEAD = [118, 122, 140];
const PALEWOOD = [204, 168, 108], BLUE = [110, 170, 255], DARK = [26, 26, 38], SEAL = [96, 84, 120];

/** Command. A base colour with soft clumps of a darker and a lighter shade. */
function ground(t, r, c, amp = 0.25) {
  const dark = shade(c, -amp), light = shade(c, amp * 0.8);
  t.each(() => { const v = r(); return v < 0.14 ? dark : v > 0.88 ? light : c; });
}

/** Command. A one pixel frame in colour c. */
function frame(t, c) { for (let i = 0; i < 16; i++) { t.set(i, 0, c); t.set(0, i, c); t.set(i, 15, c); t.set(15, i, c); } }

/** Command. An arrow in a 16 x 16 tile: `dir` 0 up, 1 right, 2 down, 3 left (flat shaft and a head). */
function arrow(t, dir, c) {
  const cells = [];
  for (let k = -5; k <= 3; k++) cells.push([0, k], [1, k]);
  for (let k = 0; k < 4; k++) cells.push([-k - 1, -5 + k + 1], [k + 2, -5 + k + 1]);
  cells.push([0, -6], [1, -6]);
  for (const [x, y] of cells) { const [rx, ry] = [[x, y], [-y - 1, x], [-x - 1, -y - 1], [y, -x - 1]][dir]; t.set(8 + rx, 8 + ry, c); }
}

/** Command. A round weight on a slot: colour c, or an empty ring (null). */
function slot(t, r, c) {
  ground(t, r, WOOD, 0.2); frame(t, darken(WOOD, 0.5));
  t.ellipse(8, 8, 5.5, 5.5, () => darken(WOOD, 0.45));
  if (c) { t.ellipse(8, 8, 5, 5, nd => nd > 0.75 ? darken(c, 0.35) : c); t.ellipse(6.5, 6.5, 1.6, 1.6, () => lighten(c, 0.45)); }
}

/** Command. A hook wheel: brass round with `n` notches round it and a pointer. */
function hook(t, r, n) {
  ground(t, r, WOOD, 0.2); frame(t, darken(WOOD, 0.5));
  t.ellipse(8, 8, 6, 6, nd => nd > 0.8 ? darken(GOLD, 0.3) : GOLD);
  for (let i = 0; i < n; i++) t.rect(3 + i * 4, 12, 2, 2, DARK);
  t.rect(7, 3, 2, 6, DARK);
}

/** Command. A tuning peg: a slot with a bar at `level` (0 low, 1 middle, 2 high) in the colour of that pitch. */
function peg(t, r, level) {
  ground(t, r, WOOD, 0.2); frame(t, darken(WOOD, 0.5));
  t.rect(7, 2, 2, 12, DARK);
  const c = [[92, 140, 230], [236, 214, 120], [236, 110, 100]][level];
  t.rect(4, 11 - level * 4, 8, 3, c); t.rect(4, 11 - level * 4, 8, 1, lighten(c, 0.4));
}

/** Command. A flipper: a dark board with a slanted paddle (`right`: leaning toward the right) and a pivot. */
function flipper(t, r, right) {
  ground(t, r, SLATE, 0.2); frame(t, darken(SLATE, 0.4));
  for (let i = 0; i < 10; i++) { const x = right ? 3 + i : 12 - i, y = 3 + i; t.rect(x, y, 2, 2, i % 2 ? GOLD : lighten(GOLD, 0.2)); }
  t.ellipse(8, 8, 1.6, 1.6, () => LACQUER);
}

/** Command. A glyph tile: a hexagon-dark board with a glowing arrow (`dir`), or only the board. */
function glyph(t, r, dir, lit) {
  ground(t, r, DARK, 0.3); frame(t, lit ? TEAL : darken(SLATE, 0.2));
  t.ellipse(8, 8, 7, 7, nd => nd > 0.9 ? (lit ? darken(TEAL, 0.3) : SLATE) : DARK);
  if (dir !== null) arrow(t, dir, lit ? TEAL : darken(SLATE, 0.1));
}

const painters = {
  amt_rail_top: (t, c, r) => { ground(t, r, WOOD, 0.22); t.rect(0, 0, 16, 3, darken(WOOD, 0.35)); t.rect(0, 13, 16, 3, darken(WOOD, 0.35)); t.rect(3, 3, 10, 10, darken(WOOD, 0.55)); for (let y = 3; y < 13; y += 3) t.rect(3, y, 10, 1, darken(WOOD, 0.7)); t.rect(3, 3, 10, 1, lighten(WOOD, 0.1)); },
  amt_rail_side: (t, c, r) => { ground(t, r, WOOD, 0.25); t.rect(0, 0, 16, 2, lighten(WOOD, 0.12)); for (const x of [4, 11]) t.rect(x, 2, 1, 14, darken(WOOD, 0.4)); t.set(2, 8, GOLD); t.set(13, 8, GOLD); },
  amt_seal: (t, c, r) => { ground(t, r, SEAL, 0.2); frame(t, darken(SEAL, 0.4)); t.ellipse(8, 8, 5, 5, nd => nd > 0.7 ? GOLD : darken(SEAL, 0.3)); t.rect(7, 4, 2, 8, GOLD); t.rect(4, 7, 8, 2, GOLD); },
  amt_book_top: (t, c, r) => {
    const cover = mix(hex(AMATERIA_AGE.cover), [0, 0, 0], 0.1), trim = hex(AMATERIA_AGE.trim);
    ground(t, r, [112, 82, 52], 0.25); t.rect(1, 1, 14, 14, darken(cover, 0.45)); t.rect(2, 2, 12, 12, cover);
    t.rect(3, 3, 10, 1, trim); t.rect(3, 12, 10, 1, trim); t.rect(3, 3, 1, 10, trim); t.rect(12, 3, 1, 10, trim);
    t.rect(6, 5, 4, 1, trim); t.rect(5, 6, 1, 4, trim); t.rect(10, 6, 1, 4, trim); t.rect(6, 10, 4, 1, trim); t.rect(7, 7, 2, 2, lighten(trim, 0.5));
  },
  amt_glyph_off: (t, c, r) => glyph(t, r, null, false),
  amt_glyph_l: (t, c, r) => glyph(t, r, 3, true), amt_glyph_s: (t, c, r) => glyph(t, r, 0, true), amt_glyph_r: (t, c, r) => glyph(t, r, 1, true),
  amt_dial_l: (t, c, r) => { ground(t, r, GOLD, 0.15); frame(t, darken(GOLD, 0.4)); arrow(t, 3, DARK); }, amt_dial_s: (t, c, r) => { ground(t, r, GOLD, 0.15); frame(t, darken(GOLD, 0.4)); arrow(t, 0, DARK); },
  amt_dial_r: (t, c, r) => { ground(t, r, GOLD, 0.15); frame(t, darken(GOLD, 0.4)); arrow(t, 1, DARK); },
  amt_dial_top: (t, c, r) => { ground(t, r, WOOD, 0.2); t.ellipse(8, 8, 6, 6, nd => nd > 0.8 ? darken(GOLD, 0.3) : GOLD); t.rect(7, 3, 2, 5, DARK); },
  amt_ride_lamp: (t, c, r) => { ground(t, r, DARK, 0.2); frame(t, darken(BLUE, 0.4)); t.ellipse(8, 8, 6, 6, nd => nd > 0.8 ? BLUE : lighten(BLUE, 0.4 * (1 - nd))); t.ellipse(6.5, 6.5, 1.5, 1.5, () => [236, 246, 255]); },
  amt_cradle: (t, c, r) => { ground(t, r, SLATE, 0.18); frame(t, GOLD); t.ellipse(8, 8, 5, 5, nd => nd > 0.75 ? TEAL : darken(SLATE, 0.3)); t.ellipse(8, 8, 2, 2, () => lighten(TEAL, 0.4)); },
  amt_slot_0: (t, c, r) => slot(t, r, null), amt_slot_1: (t, c, r) => slot(t, r, PALEWOOD), amt_slot_2: (t, c, r) => slot(t, r, BRONZE), amt_slot_3: (t, c, r) => slot(t, r, LEAD),
  amt_hook_1: (t, c, r) => hook(t, r, 1), amt_hook_2: (t, c, r) => hook(t, r, 2), amt_hook_3: (t, c, r) => hook(t, r, 3),
  amt_pan: (t, c, r) => { ground(t, r, BRONZE, 0.2); frame(t, darken(BRONZE, 0.4)); t.rect(2, 2, 12, 12, darken(BRONZE, 0.15)); t.rect(4, 4, 8, 8, lighten(BRONZE, 0.1)); },
  amt_peg_0: (t, c, r) => peg(t, r, 0), amt_peg_1: (t, c, r) => peg(t, r, 1), amt_peg_2: (t, c, r) => peg(t, r, 2),
  amt_hoop: (t, c, r) => { ground(t, r, LACQUER, 0.2); t.rect(0, 0, 16, 2, GOLD); t.rect(0, 14, 16, 2, GOLD); t.rect(7, 2, 2, 12, darken(LACQUER, 0.3)); },
  amt_hoop_lit: (t, c, r) => { ground(t, r, GOLD, 0.15); t.rect(0, 0, 16, 2, lighten(GOLD, 0.4)); t.rect(0, 14, 16, 2, lighten(GOLD, 0.4)); t.rect(6, 2, 4, 12, lighten(GOLD, 0.3)); },
  amt_hoop_bad: (t, c, r) => { ground(t, r, [200, 50, 44], 0.15); t.rect(0, 0, 16, 2, lighten([200, 50, 44], 0.4)); t.rect(0, 14, 16, 2, lighten([200, 50, 44], 0.4)); },
  amt_drum_top: (t, c, r) => { ground(t, r, PALEWOOD, 0.15); t.ellipse(8, 8, 7, 7, nd => nd > 0.85 ? LACQUER : [226, 206, 160]); for (const x of [4, 7, 10]) t.rect(x, 4, 1, 8, darken(GOLD, 0.3)); t.rect(11, 6, 2, 1, GOLD); },
  amt_drum_side: (t, c, r) => { ground(t, r, LACQUER, 0.2); t.rect(0, 0, 16, 2, GOLD); t.rect(0, 14, 16, 2, GOLD); for (let x = 1; x < 16; x += 4) t.rect(x, 2, 1, 12, darken(LACQUER, 0.35)); },
  amt_flip_l: (t, c, r) => flipper(t, r, false), amt_flip_r: (t, c, r) => flipper(t, r, true),
  amt_board: (t, c, r) => { ground(t, r, SLATE, 0.16); frame(t, darken(SLATE, 0.45)); t.set(4, 4, GOLD); t.set(11, 4, GOLD); t.set(4, 11, GOLD); t.set(11, 11, GOLD); },
  amt_lacquer: (t, c, r) => { ground(t, r, LACQUER, 0.12); t.rect(0, 0, 16, 1, lighten(LACQUER, 0.25)); t.rect(0, 15, 16, 1, darken(LACQUER, 0.35)); },
  amt_gold: (t, c, r) => { ground(t, r, GOLD, 0.15); frame(t, darken(GOLD, 0.3)); t.rect(7, 7, 2, 2, lighten(GOLD, 0.5)); },
  amt_orb_glass: (t, c, r) => { t.each((x, y) => [...mix([90, 230, 210], [200, 255, 250], Math.max(0, 1 - Math.hypot(x - 7.5, y - 7.5) / 9)), x === 0 || y === 0 || x === 15 || y === 15 ? 235 : 150]); t.rect(3, 3, 3, 1, [240, 255, 252], 235); t.rect(3, 4, 1, 3, [240, 255, 252], 235); },
};

/** Tiles that are partly clear (alpha-blended): the glass. */
export const AMATERIA_BLEND = new Set(["amt_orb_glass"]);
/** Tiles with fully clear pixels (alpha-tested): none. */
export const AMATERIA_CUTOUT = new Set();

/** Pure function (builds painters). Every tile painter of the Age. @example Object.keys(amateriaTileRecipes()).includes("amt_book_top") // true */
export const amateriaTileRecipes = () => ({...painters});
