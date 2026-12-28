/**
 * Item icon of the rowboat (16 x 16 pixel art), plugged into icons.js PAINTERS by icon kind: a side view of the hull with an oar across it,
 * lit from the top left, drawn inside columns and rows 1 to 14 so icons.js has room for its outline.
 */
import {hex, lighten, darken} from "../textures/color.js";

/** Command. Rowboat: a curved hull with a lit gunwale, a plank line, a thwart and one oar laid across. c1 is the hull wood, c2 the oar. */
function rowboat(p, ic) {
  const wood = hex(ic.c1), oar = hex(ic.c2);
  p.rect(2, 8, 12, 2, wood); p.rect(3, 10, 10, 2, darken(wood, 0.1)); p.rect(5, 12, 6, 1, darken(wood, 0.3)); // the hull, narrowing to the keel
  p.rect(1, 7, 2, 1, wood); p.rect(13, 7, 2, 1, darken(wood, 0.1));                                         // the raised bow and stern
  p.rect(2, 8, 12, 1, lighten(wood, 0.3)); p.set(1, 7, lighten(wood, 0.45));                                // the lit gunwale
  p.rect(3, 10, 10, 1, darken(wood, 0.35));                                                                  // the plank line
  p.rect(6, 7, 4, 1, darken(wood, 0.2));                                                                     // a thwart
  p.line(3, 3, 11, 7, oar); p.line(4, 3, 12, 7, lighten(oar, 0.3));                                          // the oar laid across
  p.rect(2, 2, 2, 2, lighten(oar, 0.15)); p.set(2, 2, lighten(oar, 0.5));                                    // its blade
}

export const BOAT_ICON_PAINTERS = {rowboat};
