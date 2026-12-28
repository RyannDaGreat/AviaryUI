/**
 * Item icons of the farm items (16 x 16 pixel art), plugged into icons.js PAINTERS by icon kind. Each is a small side view, lit from the top left,
 * drawn inside columns and rows 1 to 14 so icons.js has room for its outline.
 */
import {hex, lighten, darken} from "../textures/color.js";

/** Command. Saddle: a seat with a raised front and back over a hanging flap, a girth strap and a steel stirrup. c1 is the leather, c2 the steel. */
function saddle(p, ic) {
  const leather = hex(ic.c1), steel = hex(ic.c2);
  p.rect(2, 4, 3, 3, lighten(leather, 0.15)); p.rect(11, 4, 3, 3, leather);               // the raised front and back of the seat
  p.rect(2, 6, 12, 3, leather); p.rect(3, 6, 10, 1, lighten(leather, 0.3));               // the seat, with a lit top edge
  p.rect(2, 4, 3, 1, lighten(leather, 0.45)); p.rect(11, 4, 3, 1, lighten(leather, 0.3)); // lit tops of the raised ends
  p.rect(4, 9, 8, 4, darken(leather, 0.18)); p.rect(4, 9, 8, 1, darken(leather, 0.35));   // the flap that hangs down the horse's side
  p.rect(4, 12, 8, 1, darken(leather, 0.4));
  p.rect(7, 9, 2, 5, lighten(leather, 0.1));                                               // the girth strap
  p.rect(6, 13, 4, 1, steel); p.rect(6, 14, 1, 1, steel); p.rect(9, 14, 1, 1, steel);      // the stirrup
  p.set(7, 13, lighten(steel, 0.5)); p.set(8, 5, lighten(leather, 0.5));
  for (const x of [5, 7, 9, 11]) p.set(x, 8, darken(leather, 0.45));                       // stitching under the seat
}

/** Command. Shears: two crossed blades with loop handles. c1 is the steel, c2 the handle colour. */
function shears(p, ic) {
  const steel = hex(ic.c1), grip = hex(ic.c2);
  p.line(3, 2, 10, 9, steel); p.line(12, 2, 5, 9, darken(steel, 0.2));                      // the blades cross at the pivot
  p.line(4, 2, 11, 9, lighten(steel, 0.3)); p.set(3, 2, lighten(steel, 0.6)); p.set(12, 2, lighten(steel, 0.5));
  p.rect(7, 6, 2, 2, darken(steel, 0.5));                                                    // the pivot screw
  p.rect(3, 10, 3, 3, grip); p.rect(10, 10, 3, 3, darken(grip, 0.15));                       // the two handle loops
  p.rect(4, 11, 1, 1, [0, 0, 0], 0); p.rect(11, 11, 1, 1, [0, 0, 0], 0);                     // the holes in the loops stay empty
  p.line(5, 9, 6, 10, steel); p.line(10, 9, 9, 10, steel);
  p.set(3, 10, lighten(grip, 0.4)); p.set(10, 10, lighten(grip, 0.3));
}

/** Command. Lead: a coil of rope with a clip at one end. c1 is the rope, c2 the steel clip. */
function lead(p, ic) {
  const rope = hex(ic.c1), steel = hex(ic.c2);
  p.ellipse(8, 8, 5.6, 5.2, (nd, dx, dy) => nd > 0.72 ? darken(rope, 0.35) : nd < 0.34 ? null : dx + dy < 0 ? lighten(rope, 0.3) : rope); // the coil
  p.ellipse(8, 8, 3.2, 2.8, (nd, dx, dy) => nd > 0.62 ? darken(rope, 0.2) : null);                                                        // a second turn inside
  for (const [x, y] of [[4, 6], [6, 3], [10, 3], [12, 5], [11, 11], [5, 11]]) p.set(x, y, darken(rope, 0.5));                             // the twist of the strands
  p.rect(11, 2, 3, 3, steel); p.rect(12, 3, 1, 1, [0, 0, 0], 0); p.set(11, 2, lighten(steel, 0.6));                                        // the clip
  p.line(10, 4, 11, 5, rope);
}

/** Command. Name tag: a small card on a string with a line of writing. c1 is the card, c2 the string. */
function nameTag(p, ic) {
  const card = hex(ic.c1), string = hex(ic.c2);
  p.rect(3, 5, 10, 9, card); p.rect(3, 5, 10, 1, lighten(card, 0.45)); p.rect(3, 13, 10, 1, darken(card, 0.3)); p.rect(12, 5, 1, 9, darken(card, 0.2));
  p.rect(2, 7, 1, 5, card); p.rect(13, 7, 1, 5, darken(card, 0.2));                         // the notched ends
  p.set(4, 5, [0, 0, 0], 0);
  p.rect(5, 8, 6, 1, darken(card, 0.6)); p.rect(5, 10, 4, 1, darken(card, 0.6)); p.rect(5, 12, 5, 1, darken(card, 0.45));
  p.line(5, 4, 8, 1, string); p.line(11, 4, 8, 1, string);                                   // the string loops up from the card
  p.set(8, 1, lighten(string, 0.4)); p.set(4, 4, string); p.set(12, 4, string);
}

/** Command. Wheat: three stalks with grain ears and a tie. c1 is the grain, c2 the stalk. */
function wheat(p, ic) {
  const grain = hex(ic.c1), stalk = hex(ic.c2);
  for (const [x, lean] of [[5, -1], [8, 0], [11, 1]]) {
    p.line(x, 14, x + lean, 6, stalk);                                                       // the stalk
    for (let k = 0; k < 4; k++) { const y = 2 + k * 2; p.rect(x + lean - 1, y, 1, 2, k % 2 ? darken(grain, 0.15) : grain); p.rect(x + lean + 1, y + 1, 1, 2, k % 2 ? grain : lighten(grain, 0.25)); } // the ear: grains in pairs
    p.set(x + lean, 1, lighten(grain, 0.3));
  }
  p.rect(4, 11, 9, 1, darken(stalk, 0.4));                                                   // the tie
}

/** Command. A bundle of wool: a lumpy fleece with a curl of strands. c1 is the colour. */
function wool(p, ic) {
  const c = hex(ic.c1);
  p.ellipse(8, 8, 6.4, 5.6, (nd, dx, dy) => nd > 0.78 ? darken(c, 0.3) : dx + dy < -1.5 ? lighten(c, 0.5) : dx + dy > 2 ? darken(c, 0.15) : c);
  for (const [x, y, w] of [[3, 5, 3], [10, 4, 3], [2, 9, 3], [11, 10, 3], [6, 12, 4]]) { p.rect(x, y, w, 1, darken(c, 0.2)); p.set(x + w, y - 1, lighten(c, 0.3)); } // curls on the fleece
  p.set(6, 6, lighten(c, 0.7)); p.set(7, 5, lighten(c, 0.7));
}

/** Command. Egg: an oval, lit from the top left. c1 is the shell. */
function egg(p, ic) {
  const shell = hex(ic.c1);
  p.ellipse(8, 8.5, 4.4, 5.8, (nd, dx, dy) => nd > 0.8 ? darken(shell, 0.32) : dx + dy < -2 ? lighten(shell, 0.45) : dx + dy > 2.5 ? darken(shell, 0.18) : shell);
  p.set(6, 5, lighten(shell, 0.8)); p.set(6, 6, lighten(shell, 0.6)); p.set(7, 4, lighten(shell, 0.6));
  p.set(10, 10, darken(shell, 0.28)); p.set(9, 11, darken(shell, 0.28));                      // two speckles
}

/** Command. Fried egg: a ragged white with a bright yolk in it, lit from the top left. c1 is the yolk. */
function friedEgg(p, ic) {
  const yolk = hex(ic.c1), white = [246, 244, 236];
  p.ellipse(8, 9, 6.6, 4.8, (nd, dx, dy) => nd > 0.86 ? darken(white, 0.2) : dx + dy > 4 ? darken(white, 0.1) : white);
  p.rect(2, 8, 2, 3, white); p.rect(12, 10, 2, 2, white); p.rect(6, 4, 3, 1, white);               // the ragged edge of the white
  p.ellipse(7.5, 8.5, 2.6, 2.4, (nd, dx, dy) => dx + dy < -1.2 ? lighten(yolk, 0.35) : nd > 0.75 ? darken(yolk, 0.2) : yolk);
  p.set(6, 7, [255, 255, 255]);
}

/** Painters by icon kind. */
export const FARM_ICON_PAINTERS = {saddle, shears, lead, name_tag: nameTag, wheat, wool, egg, fried_egg: friedEgg};
