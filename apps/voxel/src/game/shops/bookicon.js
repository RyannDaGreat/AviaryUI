/**
 * Icon of a plain book (16 x 16 pixel art): the Field Guide, Almanac and Songbook. It is not a linking book: `age_book` (ages/icons.js) paints the cover of an
 * Age and needs the item's `age`, which these books do not have. icons.js adds the outline.
 */
import {hex, lighten, darken} from "../textures/color.js";

const PAGE = [236, 228, 200], PAGE_EDGE = [196, 186, 154];

/** Command. A closed book standing up: a cover in `c1`, a spine in darker `c1`, a band and a label in `c2`, page edges at the bottom. */
function shopBook(p, ic) {
  const cover = hex(ic.c1), band = hex(ic.c2);
  p.rect(3, 1, 10, 13, cover); p.rect(3, 1, 2, 13, darken(cover, 0.3)); p.rect(3, 1, 10, 1, lighten(cover, 0.25)); p.rect(12, 1, 1, 13, darken(cover, 0.15));
  p.rect(3, 3, 10, 1, band); p.rect(3, 12, 10, 1, band);
  p.rect(6, 5, 5, 4, band); p.rect(7, 6, 3, 1, darken(cover, 0.35)); p.rect(7, 8, 3, 1, darken(cover, 0.35));
  p.rect(4, 14, 9, 1, PAGE); p.rect(4, 15, 9, 1, PAGE_EDGE);
}

/** Icon painters by icon kind (icons.js `PAINTERS`). */
export const SHOP_ICON_PAINTERS = {shop_book: shopBook};
