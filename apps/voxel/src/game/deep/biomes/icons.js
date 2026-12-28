/**
 * Item icons of the underground biomes (16 x 16 pixel art). Plugs into icons.js as painters by icon kind; icons.js adds the outline.
 */
import {hex, mix, lighten, darken} from "../../textures/color.js";

/**
 * Command. A curved horn: a thick base that narrows to a tip, the point turned up; `c2` is the dark band at the base.
 *
 * @param {object} p - 16 x 16 pixmap (icons.js Pixmap)
 * @param {{c1: string, c2?: string}} ic - icon colours
 */
function horn(p, ic) {
  const c = hex(ic.c1), hi = lighten(c, 0.3), lo = darken(c, 0.3);
  const rows = [[2, 11, 4], [3, 10, 4], [4, 9, 3], [5, 8, 3], [6, 7, 3], [8, 6, 2], [10, 5, 2], [11, 4, 2], [12, 3, 1]]; // [x, y, width] steps from the base to the tip
  for (const [x, y, w] of rows) { p.rect(x, y, w, 1, c); p.rect(x, y, 1, 1, hi); p.rect(x + w - 1, y, 1, 1, lo); }
  p.rect(2, 10, 4, 3, ic.c2 ? hex(ic.c2) : lo);
}

/**
 * Command. An eel scale: a rounded plate with a glowing seam down the middle (`c2`) and a pale edge.
 *
 * @param {object} p - 16 x 16 pixmap (icons.js Pixmap)
 * @param {{c1: string, c2?: string}} ic - icon colours
 */
function scale(p, ic) {
  const c = hex(ic.c1), hi = lighten(c, 0.25), lo = darken(c, 0.35), seam = ic.c2 ? hex(ic.c2) : lighten(c, 0.6);
  p.ellipse(8, 8, 5, 6, (nd, dx, dy) => nd > 0.7 ? lo : dy < -0.3 ? hi : c); // a rounded plate, lit from above, dark at its rim
  p.rect(8, 3, 1, 10, seam); p.rect(6, 6, 1, 4, seam); p.rect(10, 6, 1, 4, seam);
}

/**
 * Command. A pearl: a round bead, white with a tint (`c2`) in its lower half, a bright spot top left and a dark rim.
 *
 * @param {object} p - 16 x 16 pixmap (icons.js Pixmap)
 * @param {{c1: string, c2?: string}} ic - icon colours
 */
function pearl(p, ic) {
  const c = hex(ic.c1), tint = ic.c2 ? hex(ic.c2) : darken(c, 0.2), rim = darken(c, 0.4);
  p.ellipse(8, 8.5, 5.4, 5.4, (nd, dx, dy) => nd > 0.78 ? rim : dx < -1.2 && dy < -1.2 ? lighten(c, 0.8) : dy > 1.2 ? mix(c, tint, 0.6) : c);
}

/**
 * Command. An ore pellet: a small round ball of grey rock (`c2`) packed with ore (`c1`), a few ore specks showing, lit from the top left.
 *
 * @param {object} p - 16 x 16 pixmap (icons.js Pixmap)
 * @param {{c1: string, c2?: string}} ic - icon colours
 */
function pellet(p, ic) {
  const ore = hex(ic.c1), rock = ic.c2 ? hex(ic.c2) : darken(ore, 0.4), rim = darken(rock, 0.45);
  p.ellipse(8, 8.5, 5, 4.8, (nd, dx, dy) => nd > 0.75 ? rim : dx < -1.2 && dy < -1 ? lighten(rock, 0.25) : rock);
  for (const [x, y] of [[6, 7], [9, 6], [8, 10], [10, 9], [5, 10]]) p.rect(x, y, 1, 1, ore);
}

/**
 * Command. A chunk of crystalline rock: an angular lump, pale on its lit faces (`c1`) and tinted (`c2`) on its dark ones, with a dark rim.
 *
 * @param {object} p - 16 x 16 pixmap (icons.js Pixmap)
 * @param {{c1: string, c2?: string}} ic - icon colours
 */
function chunk(p, ic) {
  const lit = hex(ic.c1), shade = ic.c2 ? hex(ic.c2) : darken(lit, 0.25), rim = darken(shade, 0.4);
  for (const [x0, x1, y] of [[6, 9, 3], [5, 11, 4], [4, 12, 5], [3, 12, 6], [3, 12, 7], [3, 12, 8], [4, 12, 9], [4, 11, 10], [5, 10, 11], [6, 9, 12]]) {
    p.rect(x0, y, x1 - x0 + 1, 1, y < 7 ? lit : shade);
    p.rect(x0, y, 1, 1, rim); p.rect(x1, y, 1, 1, rim);
  }
  p.rect(6, 3, 4, 1, rim); p.rect(6, 12, 4, 1, rim);
  p.rect(6, 5, 2, 1, lighten(lit, 0.5));
}

/**
 * Command. Salted rations: a slab of cured meat (`c1`, with a dark rim and a lit top edge) with white salt specks on it.
 *
 * @param {object} p - 16 x 16 pixmap (icons.js Pixmap)
 * @param {{c1: string}} ic - icon colours
 */
function ration(p, ic) {
  const c = hex(ic.c1), hi = lighten(c, 0.3), rim = darken(c, 0.45);
  p.rect(3, 5, 10, 7, c); p.rect(3, 5, 10, 1, hi); p.rect(3, 11, 10, 1, rim); p.rect(3, 5, 1, 7, rim); p.rect(12, 5, 1, 7, rim);
  for (const [x, y] of [[5, 7], [8, 8], [10, 7], [6, 10], [9, 10]]) p.rect(x, y, 1, 1, [245, 240, 235]);
}

/**
 * Command. A dig brush: a wooden handle at the lower left, a metal ferrule and a tuft of bristles at the upper right.
 *
 * @param {object} p - 16 x 16 pixmap (icons.js Pixmap) @param {{c1: string, c2?: string}} ic - c1 wood, c2 bristle
 */
function brush(p, ic) {
  const wood = hex(ic.c1), bristle = hex(ic.c2 ?? "#d8be78");
  for (let k = 0; k < 8; k++) { p.rect(2 + k, 13 - k, 2, 1, wood); p.rect(2 + k, 12 - k, 1, 1, lighten(wood, 0.3)); }
  p.rect(9, 5, 3, 3, [150, 154, 160]); p.rect(9, 5, 3, 1, [200, 204, 210]);
  p.rect(10, 2, 4, 4, bristle); p.rect(10, 2, 4, 1, lighten(bristle, 0.3)); p.rect(10, 5, 4, 1, darken(bristle, 0.35)); p.rect(13, 2, 1, 4, darken(bristle, 0.2));
}

/**
 * Command. A fossil tooth: a long pale cone, wide at the root and pointed, with a dark edge and a shine down one side.
 *
 * @param {object} p @param {{c1: string, c2?: string}} ic
 */
function tooth(p, ic) {
  const c = hex(ic.c1), lo = ic.c2 ? hex(ic.c2) : darken(c, 0.3);
  for (let y = 2; y <= 13; y++) { const half = Math.max(0, Math.round(4 - (y - 2) * 0.33)); p.rect(8 - half, y, half * 2 + 1, 1, c); p.rect(8 + half, y, 1, 1, lo); p.rect(8 - half, y, 1, 1, lighten(c, 0.3)); }
  p.rect(4, 2, 9, 2, lo); p.rect(5, 2, 7, 1, c);
}

/**
 * Command. An ammonite: a coiled shell, rings of pale stone round a dark middle, with a rim.
 *
 * @param {object} p @param {{c1: string, c2?: string}} ic
 */
function ammonite(p, ic) {
  const c = hex(ic.c1), lo = ic.c2 ? hex(ic.c2) : darken(c, 0.4);
  p.ellipse(8, 8, 6, 6, nd => nd > 0.88 ? darken(lo, 0.3) : nd > 0.72 ? c : nd > 0.58 ? lo : nd > 0.44 ? lighten(c, 0.1) : nd > 0.3 ? lo : nd > 0.16 ? c : lo);
}

/** Painters by icon kind, merged into icons.js PAINTERS. */
export const UNDERGROUND_ICON_PAINTERS = {horn, scale, pearl, pellet, chunk, ration, brush, tooth, ammonite};
