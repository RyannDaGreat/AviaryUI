/**
 * Item icons of the armour module (16 x 16 pixel art): leg pieces. Plugs into icons.js as a painter by icon kind (`legs`); icons.js adds the
 * outline. The other slots use icons.js's helmet, vest and boots painters (a second colour `c2` adds an accent there).
 */
import {hex, lighten, darken} from "../textures/color.js";

/**
 * Command. Leg pieces: a belt across the top, two legs with knee plates, a darker band at each ankle; `c2` colours the belt buckle.
 *
 * @param {object} p - 16 x 16 pixmap (icons.js Pixmap)
 * @param {{c1: string, c2?: string}} ic - icon colours
 */
function legs(p, ic) {
  const c = hex(ic.c1), hi = lighten(c, 0.3), lo = darken(c, 0.3), dark = darken(c, 0.5);
  p.rect(3, 2, 10, 3, c); p.rect(3, 2, 10, 1, hi); p.rect(3, 4, 10, 1, lo);
  p.rect(7, 2, 2, 3, ic.c2 ? hex(ic.c2) : lighten(c, 0.5));
  for (const x0 of [3, 9]) {
    p.rect(x0, 5, 4, 9, c); p.rect(x0, 5, 1, 9, hi); p.rect(x0 + 3, 5, 1, 9, lo);
    p.rect(x0, 8, 4, 2, hi); p.rect(x0, 9, 4, 1, c);
    p.rect(x0, 13, 4, 1, dark);
  }
}

/** Painters by icon kind, merged into icons.js PAINTERS. */
export const ARMOR_ICON_PAINTERS = {legs};
