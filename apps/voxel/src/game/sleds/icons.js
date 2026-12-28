/**
 * Item icon of the sled (16 x 16 pixel art), plugged into icons.js PAINTERS by icon kind: a side view, the nose curled up on the left, a plank deck on
 * two iron runners, a rope trailing from the nose. Lit from the top left, drawn inside columns and rows 1 to 14 so icons.js has room for its outline.
 */
import {hex, lighten, darken} from "../textures/color.js";

/** Command. Sled: c1 is the deck wood, c2 the runners and bearers' iron. */
function sled(p, ic) {
  const wood = hex(ic.c1), iron = hex(ic.c2);
  p.rect(3, 6, 11, 2, wood); p.rect(3, 6, 11, 1, lighten(wood, 0.3));            // the deck, lit along its top
  for (const x of [5, 8, 11]) p.rect(x, 6, 1, 2, darken(wood, 0.35));             // the gaps between slats
  p.rect(4, 8, 2, 2, darken(wood, 0.45)); p.rect(11, 8, 2, 2, darken(wood, 0.45)); // two posts under the deck
  p.rect(2, 10, 13, 1, iron); p.rect(2, 11, 13, 1, darken(iron, 0.3));            // the runners
  p.set(1, 9, iron); p.set(1, 8, iron); p.set(1, 7, lighten(iron, 0.3));          // the curled nose
  p.line(1, 7, 4, 4, hex("#c8b080")); p.set(4, 3, lighten(hex("#c8b080"), 0.4));   // the pull rope
}

/** Command. Toboggan: a side view, two flat boards curled up at the nose on the left, crosspieces, a low rail, a rope. c1 is the board wood, c2 the crosspieces. */
function toboggan(p, ic) {
  const board = hex(ic.c1), cross = hex(ic.c2), rope = hex("#c8b080");
  p.rect(3, 10, 11, 2, board); p.rect(3, 10, 11, 1, lighten(board, 0.3));          // the bed, lit along its top
  p.rect(2, 9, 1, 2, board); p.rect(1, 8, 1, 2, board); p.set(1, 7, lighten(board, 0.3)); // the curled nose
  p.rect(3, 8, 11, 1, darken(board, 0.35));                                       // the low side rail
  for (const x of [5, 8, 11, 13]) p.rect(x, 8, 1, 4, cross);                      // the crosspieces
  p.line(1, 7, 4, 4, rope); p.set(4, 3, lighten(rope, 0.4));                       // the pull rope
}

export const SLED_ICON_PAINTERS = {sled, toboggan};
