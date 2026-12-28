/**
 * Item icon of the linking books: the closed book seen from the front and a little to the right, the same one the hand and the dropped item
 * show (bookmodel.js): a stepped leather spine with bands, a cover that overhangs the page block, a lighter page edge, metal corner caps and a
 * clasp, and the Age's emblem on the cover. The cover is copied from the book's atlas (bookart.js), so the icon always matches the model.
 * Plugs into icons.js as a painter by icon kind; icons.js adds the outline.
 */
import {paintBookAtlas, bookPalette, REGIONS, ATLAS_SIZE} from "./bookart.js";
import {bookArt} from "./bookinfo.js";

/** Front cover: left and top pixel (it is 9 x 14, the size of its atlas region). The page block starts one pixel right and one down; the spine is left of the cover. */
const COVER_X = 3, COVER_Y = 1;
/** Page block: left, top, width, height. It shows two pixels right of the cover (the cover overhangs it) and ends one pixel above the cover's bottom. */
const PAGES = {x: COVER_X + 1, y: COVER_Y + 1, w: 10, h: 13};
const PAGE_LIGHT = [244, 236, 212], PAGE_SHADE = [214, 202, 170];

/**
 * Command. Paints a closed linking book: leather from `ic.c1`, metal from `ic.c2`, emblem from the item's Age.
 *
 * @param {object} p - 16 x 16 pixmap (clipped)
 * @param {{c1: string, c2: string}} ic - icon hints from the item
 * @param {Function} rng - unused
 * @param {{age: string}} item - the book item
 */
function bookIcon(p, ic, rng, item) {
  const art = {...bookArt(item.age ?? item.emblem), cover: ic.c1, trim: ic.c2}, pal = bookPalette(art.cover, art.trim), atlas = paintBookAtlas(art);
  const [rx, ry, rw, rh] = REGIONS.cover_front;
  // the page block, its edge lines every second row, and the back board under it
  p.rect(PAGES.x, PAGES.y, PAGES.w, PAGES.h, PAGE_LIGHT);
  for (let y = PAGES.y; y < PAGES.y + PAGES.h; y += 2) p.rect(PAGES.x + 1, y, PAGES.w - 1, 1, PAGE_SHADE);
  p.rect(PAGES.x, PAGES.y + PAGES.h, PAGES.w, 1, pal.dark);
  // the front cover, copied from the atlas
  for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) {
    const o = ((ry + j) * ATLAS_SIZE + rx + i) * 4;
    p.set(COVER_X + i, COVER_Y + j, [atlas[o], atlas[o + 1], atlas[o + 2]]);
  }
  // the stepped spine: dark rounded strip left of the cover with three bands
  p.rect(COVER_X - 2, COVER_Y + 1, 2, rh - 2, pal.leather);
  p.rect(COVER_X - 2, COVER_Y + 1, 1, rh - 2, pal.light);
  p.rect(COVER_X - 1, COVER_Y, 1, rh, pal.dark);
  for (const y of [3, 7, 11]) p.rect(COVER_X - 2, COVER_Y + y, 2, 1, pal.trim);
  // corner caps and the clasp on the fore edge
  for (const y of [COVER_Y, COVER_Y + rh - 2]) { p.rect(COVER_X + rw - 2, y, 2, 2, pal.trim); p.set(COVER_X + rw - 2, y, pal.trimLight); }
  p.rect(COVER_X + rw, COVER_Y + 6, 1, 2, pal.trim); p.set(COVER_X + rw, COVER_Y + 6, pal.trimLight);
}

/** Icon kinds to painters for icons.js. */
export const AGE_ICON_PAINTERS = {age_book: bookIcon};
