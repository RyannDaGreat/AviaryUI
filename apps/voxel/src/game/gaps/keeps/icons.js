/**
 * Item icons of the keeps (16 x 16 pixel art), plugged into icons.js PAINTERS by icon kind. Lit from the top left and drawn inside columns and
 * rows 1 to 14, so icons.js has room for its outline. The icon is also the held model: the item model system pushes each opaque pixel out into
 * a voxel (itemmesh.js). The blocks of the keeps need no icon painter: block items draw their box models.
 */
import {hex, lighten, darken} from "../../textures/color.js";

const SIZE = 16;
/** Vinyl of a disc and its grooves, the hole, and the glint. */
const VINYL = [26, 26, 32], GROOVE = [48, 48, 56], HOLE = [226, 222, 214], GLINT = [120, 120, 134];

/** Command. Draws ASCII art with its top left pixel at (ox, oy): "." is clear, the other characters look up their colour in `pal`. */
function art(p, rows, pal, ox = 0, oy = 0) {
  rows.forEach((row, y) => {
    if (row.length > SIZE) throw new Error(`keeps/icons.js: art row ${y} has ${row.length} characters`);
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      if (!pal[ch]) throw new Error(`keeps/icons.js: art has no colour for "${ch}"`);
      p.set(ox + x, oy + y, pal[ch]);
    });
  });
}

/** Command. Music Disc: black vinyl with two grooves, a label of the disc's colour, a hole and a glint. c1 is the label. */
function musicDisc(p, ic) {
  const label = hex(ic.c1);
  p.ellipse(7.5, 7.5, 6.6, 6.6, nd => nd > 0.9 ? GROOVE : nd > 0.62 && nd < 0.72 ? GROOVE : VINYL);
  p.ellipse(7.5, 7.5, 3, 3, nd => nd > 0.7 ? darken(label, 0.3) : label);
  p.set(7, 7, HOLE); p.set(8, 7, HOLE); p.set(7, 8, HOLE); p.set(8, 8, HOLE);
  for (const [x, y] of [[3, 4], [4, 3], [4, 4]]) p.set(x, y, GLINT);
}

/** Command. Backpack: a rounded leather bag with a flap, a brass buckle, a front pocket and a carry loop. c1 is the leather, c2 its shade. */
function backpack(p, ic) {
  const leather = hex(ic.c1), shade = hex(ic.c2), brass = [214, 170, 70];
  art(p, [
    "......aaaa......",
    ".....a....a.....",
    "....bbbbbbbb....",
    "...bccccccccb...",
    "..bcddddddddcb..",
    "..bcdddeedddcb..",
    "..bcdddeedddcb..",
    "..bccccccccccb..",
    "..bcffffffffcb..",
    "..bcfggggggfcb..",
    "..bcfggggggfcb..",
    "..bcfffffffffb..",
    "..bccccccccccb..",
    "...bbbbbbbbbb...",
  ].map(row => row.padEnd(SIZE, ".")), {a: shade, b: darken(leather, 0.45), c: leather, d: lighten(leather, 0.25), e: brass, f: darken(leather, 0.18), g: lighten(leather, 0.1)}, 0, 1);
  p.set(7, 6, lighten(brass, 0.5)); p.set(4, 5, lighten(leather, 0.5));
}

/** Painters by icon kind. */
export const KEEPS_ICON_PAINTERS = {music_disc: musicDisc, backpack};
