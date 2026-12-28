/**
 * Item icons of the throwables (16 x 16 pixel art), plugged into icons.js PAINTERS by icon kind.
 * The snowball is a packed clump of snow: a stepped, lumpy block shape (no round things), lit from the top left, with a few blue-grey
 * dents where the hands pressed it.
 */
import {hex, lighten, darken} from "../textures/color.js";

/** Rows of the clump (y 3..13) as [first x, width]: a stepped, slightly lopsided lump. */
const CLUMP_ROWS = [[6, 4], [4, 8], [3, 10], [3, 11], [2, 12], [2, 12], [2, 12], [3, 11], [3, 10], [4, 8], [6, 5]];
const TOP_Y = 3;
/** Pressed dents (darker pixels) and loose crumbs on the rim. */
const DENTS = [[9, 7], [10, 8], [6, 10], [11, 11], [5, 6]];
const CRUMBS = [[1, 9], [14, 6], [13, 13]];

/** Command. Paints the snowball: c1 is the snow, c2 the shade colour of its lower right. */
function snowball(p, ic) {
  const snow = hex(ic.c1), shade = hex(ic.c2);
  CLUMP_ROWS.forEach(([x0, w], i) => {
    const y = TOP_Y + i;
    for (let x = x0; x < x0 + w; x++) {
      const lowerRight = (x - x0) / w + i / CLUMP_ROWS.length; // 0 at the top left, 2 at the bottom right
      p.set(x, y, lowerRight > 1.35 ? shade : lowerRight > 1.0 ? darken(snow, 0.08) : snow);
    }
    p.set(x0, y, darken(snow, 0.12)); p.set(x0 + w - 1, y, darken(shade, 0.2)); // rim shade
  });
  p.rect(5, 5, 3, 2, lighten(snow, 0.6)); p.set(4, 7, lighten(snow, 0.6)); // the lit top left
  for (const [x, y] of DENTS) p.set(x, y, darken(shade, 0.1));
  for (const [x, y] of CRUMBS) p.set(x, y, snow);
}

/** Painters by icon kind. */
export const THROWABLE_ICON_PAINTERS = {snowball};
