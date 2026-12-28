/**
 * Item icons of fishing (16 x 16 pixel art), plugged into icons.js PAINTERS by icon kind. Lit from the top left and drawn inside columns and rows
 * 1 to 14, so icons.js has room for its outline. The icon is also the held model: the item model system pushes each opaque pixel out into a voxel
 * (itemmesh.js).
 */
import {hex, lighten, darken} from "../../textures/color.js";

/** Metal of the reel, and the red and white of the bobber. */
const REEL = [150, 156, 170], BOBBER_RED = [206, 60, 52], BOBBER_WHITE = [244, 240, 230];
/** Eye and gill ink, and the steel blue of a salmon's back. */
const INK = [40, 34, 38], SALMON_BACK = [112, 124, 146];

/** Command. Fishing Rod: a wooden rod from the lower left to the upper right, a reel at the grip, and the line dropping to a red and white bobber. c1 is the wood, c2 the line. */
function fishingRod(p, ic) {
  const wood = hex(ic.c1), line = hex(ic.c2);
  p.line(1, 13, 12, 2, darken(wood, 0.15)); p.line(1, 12, 11, 2, wood); p.line(2, 12, 11, 3, lighten(wood, 0.4));  // the rod: shaded under side, body and a lit top edge
  p.rect(1, 12, 2, 2, darken(wood, 0.3)); p.set(1, 12, wood);                                                       // the thick grip
  p.rect(4, 8, 3, 3, REEL); p.set(4, 8, lighten(REEL, 0.5)); p.set(6, 10, darken(REEL, 0.4)); p.set(5, 9, darken(REEL, 0.25)); // the reel
  p.line(13, 2, 13, 10, line);                                                                                     // the line
  p.ellipse(13, 12, 1.7, 1.7, (nd, dx, dy) => dy < 0 ? (dx < 0 ? lighten(BOBBER_RED, 0.3) : BOBBER_RED) : BOBBER_WHITE);  // the bobber, red above and white below
  p.set(13, 11, darken(BOBBER_RED, 0.25));
}

/** Command. String: a small ball of cream thread, wound in crossing turns, lit from the top left, with a loose end trailing out. c1 is the thread. */
function string(p, ic) {
  const thread = hex(ic.c1), shade = darken(thread, 0.28);
  p.ellipse(7, 7, 5.4, 5.2, (nd, dx, dy) => nd > 0.82 ? darken(thread, 0.2) : dx + dy < -3 ? lighten(thread, 0.3) : thread);
  for (const [x0, y0, x1, y1] of [[3, 9, 10, 3], [3, 11, 12, 4], [5, 12, 12, 8]]) p.line(x0, y0, x1, y1, shade);       // turns of thread across the ball
  for (const [x0, y0, x1, y1] of [[3, 5, 10, 12], [5, 3, 12, 10]]) p.line(x0, y0, x1, y1, lighten(thread, 0.18));      // turns the other way, lit
  p.line(10, 11, 12, 13, thread); p.line(12, 13, 14, 12, thread); p.set(14, 12, lighten(thread, 0.3)); p.set(11, 12, shade); // the loose end
}

/** Command. Bait: a curled pink worm with ring segments, a lighter band, and a dark eye. c1 is the worm. */
function bait(p, ic) {
  const worm = hex(ic.c1);
  const body = [[3, 11], [4, 12], [5, 12], [7, 11], [8, 10], [8, 8], [7, 6], [8, 5], [10, 5], [11, 6]];
  body.forEach(([x, y], i) => {
    const ring = i % 2 ? darken(worm, 0.18) : worm;
    p.rect(x, y, 2, 2, ring); p.set(x, y, lighten(ring, 0.35));
  });
  p.rect(9, 3, 3, 2, lighten(worm, 0.12)); p.set(9, 3, lighten(worm, 0.5)); p.set(11, 3, INK);                     // the head and its eye
  p.rect(2, 12, 2, 1, darken(worm, 0.3));                                                                          // the tail tip
}

/**
 * Command. The body of a fish facing left: a back, a flank, a pale belly, a tail fan, a dorsal fin, a gill and an eye.
 * c1 is the flank, c2 the belly. Salmon (style "salmon") gets dark speckles on the back.
 */
function fishBody(p, ic, tone) {
  const salmon = ic.style === "salmon", flank = tone.flank, belly = tone.belly, back = salmon && !tone.cooked ? SALMON_BACK : darken(flank, 0.18), fin = darken(flank, 0.3);
  for (let x = 12; x <= 14; x++) for (let y = 8 - (x - 10); y < 8 + (x - 10); y++) if (x < 14 || Math.abs(y - 7.5) > 1) p.set(x, y, x === 14 ? lighten(fin, 0.15) : fin); // the tail fan, widening outward, forked at its edge
  p.ellipse(6.5, 8, 5.6, 3.6, (nd, dx, dy) => dy < -1.7 ? (dy < -2.4 && dx < 0 ? lighten(back, 0.25) : back) : dy > 1.5 ? belly : dx < -1 && dy < -0.6 ? lighten(flank, 0.2) : flank);
  p.rect(6, 4, 3, 1, fin); p.set(7, 3, fin);                                                                        // the dorsal fin
  p.rect(7, 11, 2, 1, fin);                                                                                          // the belly fin
  p.line(4, 6, 4, 9, darken(flank, 0.35));                                                                           // the gill
  p.set(2, 7, tone.eye); p.set(1, 8, darken(flank, 0.3));                                                             // the eye and the mouth
  if (salmon) for (const [x, y] of [[6, 5], [8, 6], [10, 6], [5, 6], [9, 5]]) p.set(x, y, darken(back, 0.3));        // speckles on the back
}

/** Command. Raw fish: a cool, shiny body with a pale belly. c1 is the flank, c2 the belly; style "salmon" for a salmon. */
function fish(p, ic) { fishBody(p, ic, {flank: hex(ic.c1), belly: hex(ic.c2), eye: INK}); }

/** Command. Cooked fish: the same shape browned, with dark grill marks across the flank and a white cooked eye. c1 is the flesh, c2 the grill marks. */
function cookedFish(p, ic) {
  fishBody(p, ic, {flank: hex(ic.c1), belly: lighten(hex(ic.c1), 0.25), eye: [250, 244, 230], cooked: true});
  const mark = hex(ic.c2);
  for (const x of [5, 8]) { p.set(x + 1, 5, mark); p.set(x, 6, mark); p.set(x, 7, mark); p.set(x - 1, 8, darken(mark, 0.15)); p.set(x - 1, 9, darken(mark, 0.15)); }      // two grill marks, slanted
  p.set(7, 2, [236, 236, 236]); p.set(9, 1, [226, 226, 226]);                                                        // a wisp of steam
}

/** Painters by icon kind. */
export const FISHING_ICON_PAINTERS = {fishing_rod: fishingRod, string, bait, fish, cooked_fish: cookedFish};
