// Whether the window is narrow: bars then drop their extra controls into a menu or a second bar. Measured in squares, so it follows the unit token.
const NARROW_SQUARES = 24;  // below this many squares (about 940 px at the usual unit) the full top bar no longer fits

import {stepPx} from "./units.js";

export const viewport = $state({narrow: false});

/** Command. Re-measures the window. */
function measure() { viewport.narrow = innerWidth < NARROW_SQUARES * stepPx(); }

addEventListener("resize", measure);
addEventListener("DOMContentLoaded", measure);  // the body exists, for the probe that measures a square
if (document.body) measure();
