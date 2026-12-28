/**
 * Food icons of the Ember Orchard (16 x 16 pixel art), joining the `food()` table of icons.js by item key;
 * icons.js adds the outline.
 */
import {hex, lighten, darken} from "../../textures/color.js";

/** Burnt-wood brown of the fruit stalk. */
const STALK = [86, 52, 36];
/** Bright core of a hot fruit. */
const CORE = [255, 226, 140];
/** Glass of the jam jar. */
const GLASS = [190, 205, 215];
/** Wooden lid of the jam jar. */
const LID = [120, 80, 52];

/** Command. Ember fruit: a round coal-bright fruit with a hot core, a dark stalk and a small flame leaf. */
function emberFruit(p, ic) {
  const c = hex(ic.c1);
  p.line(8, 5, 8, 2, STALK);
  p.set(9, 2, [255, 200, 70]); p.set(10, 3, [255, 140, 40]); p.set(9, 3, [255, 220, 110]);
  p.ellipse(8, 10, 5.5, 5, (nd, dx, dy) => nd > 0.75 ? darken(c, 0.45) : nd < 0.3 ? CORE : dx < 0 && dy < 0 ? lighten(c, 0.35) : c);
}

/** Command. Ember jam: a glass jar of thick red jam with a wooden lid and a warm glow near the top. */
function emberJam(p, ic) {
  const c = hex(ic.c1);
  for (let y = 5; y <= 14; y++) for (let x = 4; x <= 11; x++) {
    const rim = x === 4 || x === 11 || y === 14;
    p.set(x, y, rim ? GLASS : y < 7 ? lighten(c, 0.5) : x < 7 ? lighten(c, 0.2) : c);
  }
  for (let x = 4; x <= 11; x++) { p.set(x, 3, LID); p.set(x, 4, darken(LID, 0.25)); }
}

/** Food icon painters by item key (icons.js `food` table). */
export const ORCHARD_FOOD = {ember_fruit: emberFruit, ember_jam: emberJam};
