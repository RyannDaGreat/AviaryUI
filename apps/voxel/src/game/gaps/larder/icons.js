/**
 * Item icons of the larder (16 x 16 pixel art), plugged into icons.js PAINTERS by icon kind: Wheat Seeds, Carrot, Potato, Baked Potato, Cookie,
 * Fertilizer, Watering Can and the Gilded Apple. Lit from the top left and drawn inside columns and rows 1 to 14, so icons.js has room for its
 * outline. The icon is also the held model: the item model system pushes each opaque pixel out into a voxel (itemmesh.js).
 */
import {hex, lighten, darken} from "../../textures/color.js";

const SIZE = 16;

/** Command. Draws ASCII art with its top left pixel at (ox, oy): "." is clear, the other characters look up their colour in `pal`. */
function art(p, rows, pal, ox = 0, oy = 0) {
  rows.forEach((row, y) => {
    if (row.length > SIZE) throw new Error(`larder/icons.js: art row ${y} has ${row.length} characters`);
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      if (!pal[ch]) throw new Error(`larder/icons.js: art has no colour for "${ch}"`);
      p.set(ox + x, oy + y, pal[ch]);
    });
  });
}

/**
 * Command. Paints a tapering bar from (x0, y0) to (x1, y1): half width `w0` at the start and `w1` at the end; fn(along, across) gives each
 * pixel's colour (along 0 to 1, across in pixels, negative toward the upper left) or null.
 */
function bar(p, [x0, y0], [x1, y1], w0, w1, fn) {
  const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy, len = Math.sqrt(len2);
  p.each((x, y) => {
    const px = x + 0.5 - x0, py = y + 0.5 - y0, along = (px * dx + py * dy) / len2, across = (px * dy - py * dx) / len;
    if (along < 0 || along > 1) return null;
    return Math.abs(across) <= w0 + (w1 - w0) * along ? fn(along, across) : null;
  });
}

/** Command. Wheat Seeds: a paper packet with a notched top, a golden sprout on the front, and three loose grains below. c1 is the paper, c2 the grain. */
function seeds(p, ic) {
  const paper = hex(ic.c1), grain = hex(ic.c2), leaf = [96, 158, 66];
  art(p, [
    "..abababab.",
    "..bbbbbbbb.",
    "..bbbbbbbc.",
    "..bbbgbbbc.",
    "..bbggggbc.",
    "..bbbggbbc.",
    "..bbbgbbbc.",
    "..bbbbbbbc.",
    "..bbbbbbbc.",
    "..ccccccc..",
  ], {a: lighten(paper, 0.4), b: paper, c: darken(paper, 0.3), g: leaf}, 2, 1);
  for (const [x, y] of [[11, 9], [12, 11], [10, 12]]) { p.set(x, y, grain); p.set(x + 1, y, darken(grain, 0.3)); }
}

/** Command. Carrot: an orange root tapering to a tip at the lower left, a ring or two across it, and three green leaves at the top right. c1 is the root. */
function carrot(p, ic) {
  const root = hex(ic.c1), leaf = [96, 158, 66];
  bar(p, [2, 14], [11, 5], 0.4, 2.8, (along, across) => {
    if (Math.abs(along - 0.45) < 0.05 || Math.abs(along - 0.72) < 0.04) return darken(root, 0.35);
    return across < -1.1 ? lighten(root, 0.4) : across > 1.4 ? darken(root, 0.25) : root;
  });
  for (const [x0, y0, x1, y1] of [[11, 4, 10, 1], [11, 4, 13, 2], [12, 5, 14, 5]]) {
    p.line(x0, y0, x1, y1, leaf); p.set(x1, y1, lighten(leaf, 0.4));
  }
  p.set(11, 4, darken(leaf, 0.3));
}

/** Command. Potato: a lumpy tan tuber with a light top left, a shaded underside and a few dark eyes. c1 is the skin. */
function potato(p, ic) {
  const skin = hex(ic.c1), eye = darken(skin, 0.5);
  p.ellipse(8, 9, 6.6, 4.8, (nd, dx, dy) => dx + dy < -4 ? lighten(skin, 0.4) : nd > 0.72 && dy > 0 ? darken(skin, 0.3) : nd > 0.85 ? darken(skin, 0.15) : skin);
  p.ellipse(11.5, 6.8, 2.8, 2.2, (nd, dx, dy) => dy < 0 ? lighten(skin, 0.15) : skin); // a lump on the upper right
  for (const [x, y] of [[5, 8], [9, 10], [11, 8], [7, 7]]) p.set(x, y, eye);
}

/** Command. Baked Potato: a browned skin split open along the top, fluffy cream flesh inside, and a pat of butter. c1 is the skin. */
function bakedPotato(p, ic) {
  const skin = hex(ic.c1), flesh = [248, 232, 178], butter = [252, 214, 84];
  p.ellipse(8, 9.5, 7, 4.6, (nd, dx, dy) => dx + dy < -4 ? lighten(skin, 0.3) : nd > 0.72 && dy > 0 ? darken(skin, 0.35) : skin);
  p.ellipse(8, 7.6, 4.8, 2.4, (nd, dx, dy) => dx + dy < -2 ? lighten(flesh, 0.35) : nd > 0.7 ? darken(flesh, 0.12) : flesh);
  p.rect(7, 6, 3, 2, butter); p.set(7, 6, lighten(butter, 0.5)); p.set(9, 7, darken(butter, 0.2));
  for (const [x, y] of [[5, 6], [11, 6]]) p.set(x, y, lighten(flesh, 0.5));
  for (const x of [5, 8, 11]) p.set(x, 3 - (x === 8 ? 1 : 0), [214, 218, 224]); // steam
}

/** Command. Cookie: a round golden biscuit with dark chips, a lighter top left, a browned rim, and a bite out of the upper right. c1 is the dough. */
function cookie(p, ic) {
  const dough = hex(ic.c1), chip = [92, 58, 42];
  p.ellipse(8, 8.5, 6.4, 6.2, (nd, dx, dy) => dx > 3.2 && dy < -2.6 ? null : nd > 0.78 ? darken(dough, 0.3) : dx + dy < -3 ? lighten(dough, 0.35) : dough);
  for (const [x, y] of [[5, 6], [8, 5], [10, 9], [6, 10], [9, 12], [4, 9], [8, 8]]) { p.set(x, y, chip); p.set(x + 1, y, darken(chip, 0.2)); }
}

/** Command. Fertilizer: a fat burlap sack, tied at the neck, with dark crumbs spilling out below and a green sprout on its front. c1 is the sack. */
function fertilizer(p, ic) {
  const sack = hex(ic.c1), leaf = [96, 168, 70], dirt = [84, 60, 42];
  art(p, [
    "...ab..ab...",
    "....abba....",
    "...aabbbc...",
    "..aabbbbbc..",
    ".aabbbbbbbc.",
    ".abbbblbbbbc",
    ".abbbllLbbbc",
    ".abbbblbbbbc",
    ".abbbbbbbbbc",
    "..cbbbbbbcc.",
    "...cccccc...",
  ], {a: lighten(sack, 0.35), b: sack, c: darken(sack, 0.35), l: leaf, L: lighten(leaf, 0.4)}, 2, 1);
  p.rect(4, 3, 8, 1, darken(sack, 0.5)); // the cord round the neck
  for (const [x, y] of [[3, 13], [5, 14], [10, 14], [12, 13], [8, 14]]) p.set(x, y, dirt);
}

/** Command. Watering Can: an upright can with a handle arching over the top, a long spout up to the right ending in a rose, and drops falling from it. c1 is the metal, c2 the water. */
function wateringCan(p, ic) {
  const metal = hex(ic.c1), water = hex(ic.c2);
  p.rect(3, 7, 8, 7, metal); p.rect(3, 7, 2, 7, lighten(metal, 0.35)); p.rect(9, 7, 2, 7, darken(metal, 0.3)); // the body, lit from the left
  p.rect(3, 7, 8, 1, lighten(metal, 0.55)); p.rect(3, 13, 8, 1, darken(metal, 0.4));                           // the rim and the base
  p.rect(3, 10, 8, 1, darken(metal, 0.2));                                                                    // a band round the middle
  p.line(5, 7, 5, 5, darken(metal, 0.15)); p.line(5, 4, 8, 2, darken(metal, 0.15)); p.line(9, 2, 9, 3, darken(metal, 0.15)); p.line(8, 2, 9, 2, lighten(metal, 0.2));  // the arching handle
  p.line(5, 5, 5, 4, lighten(metal, 0.2)); p.line(9, 3, 9, 6, darken(metal, 0.25));
  bar(p, [11, 11], [14, 5], 0.9, 0.9, (along, across) => across < 0 ? lighten(metal, 0.25) : darken(metal, 0.15)); // the spout
  p.rect(12, 3, 3, 2, darken(metal, 0.3)); p.rect(12, 3, 3, 1, lighten(metal, 0.4));                         // the rose
  for (const [x, y] of [[13, 6], [14, 8], [12, 9]]) p.set(x, y, water);
}

/** Command. Gilded Apple: a round apple of beaten gold, a bright cheek top left, a dark rim below, a dimple and a brown stem, a green leaf, and a sparkle. c1 is the gold. */
function gildedApple(p, ic) {
  const gold = hex(ic.c1), leaf = [96, 168, 70];
  p.ellipse(8, 9.4, 6.4, 5.6, (nd, dx, dy) => dx + dy < -4.2 ? lighten(gold, 0.7) : dx + dy < -2 ? lighten(gold, 0.35) : nd > 0.8 && dx + dy > 1 ? darken(gold, 0.45) : nd > 0.62 && dx + dy > 0 ? darken(gold, 0.2) : gold);
  for (const [x, y] of [[7, 4], [8, 4], [8, 5]]) p.set(x, y, darken(gold, 0.45)); // the dimple the stem sits in
  p.line(8, 4, 8, 2, [120, 82, 50]);
  p.rect(9, 2, 3, 2, leaf); p.set(11, 2, lighten(leaf, 0.4)); p.set(9, 3, darken(leaf, 0.3));
  for (const [x, y] of [[13, 4], [13, 6], [12, 5], [14, 5]]) p.set(x, y, [255, 250, 220]);
}

/** Painters by icon kind. */
export const LARDER_ICON_PAINTERS = {seeds, carrot, potato, baked_potato: bakedPotato, cookie, fertilizer, watering_can: wateringCan, gilded_apple: gildedApple};
