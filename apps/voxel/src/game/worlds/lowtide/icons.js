/**
 * Food icons of Low Tide (16 x 16 pixel art), joining the `food()` table of icons.js by item key; icons.js adds the outline. Square shapes:
 * the orange is a stepped block of a fruit with a leaf.
 */
import {hex, lighten, darken} from "../../textures/color.js";

/** Leaf green of the orange. */
const LEAF = [70, 130, 54];

/** Command. Orange: a stepped square fruit, lit at the top left, shaded at the bottom right, a stalk and a leaf. */
function orange(p, ic) {
  const c = hex(ic.c1);
  for (let y = 4; y <= 14; y++) for (let x = 3; x <= 13; x++) {
    const corner = (y === 4 || y === 14) && (x < 5 || x > 11) || (x === 3 || x === 13) && (y < 6 || y > 12); // stepped corners
    if (corner) continue;
    p.set(x, y, x + y < 12 ? lighten(c, 0.3) : x + y > 21 ? darken(c, 0.25) : c);
  }
  p.set(8, 3, darken(LEAF, 0.3)); p.set(8, 2, darken(LEAF, 0.3)); p.set(9, 2, LEAF); p.set(10, 2, LEAF); p.set(10, 1, lighten(LEAF, 0.2));
}

/** Food icon painters by item key (icons.js `food` table). */
export const LOWTIDE_FOOD = {lt_orange_fruit: orange};
