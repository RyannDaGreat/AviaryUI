/**
 * Item icons of the hand tools (16 x 16 pixel art), plugged into icons.js PAINTERS by icon kind. Lit from the top left and drawn inside columns
 * and rows 1 to 14, so icons.js has room for its outline. The icon is also the held model: the item model system pushes each opaque pixel out
 * into a voxel (itemmesh.js).
 */
import {hex, lighten, darken} from "../../textures/color.js";

const SIZE = 16;
/** Wood of a handle: highlight and body. */
const WOOD_HI = [206, 160, 100], WOOD_MID = [158, 112, 66];

/** Command. Draws ASCII art with its top left pixel at (ox, oy): "." is clear, the other characters look up their colour in `pal`. */
function art(p, rows, pal, ox = 0, oy = 0) {
  rows.forEach((row, y) => {
    if (row.length > SIZE) throw new Error(`handtools/icons.js: art row ${y} has ${row.length} characters`);
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      if (!pal[ch]) throw new Error(`handtools/icons.js: art has no colour for "${ch}"`);
      p.set(ox + x, oy + y, pal[ch]);
    });
  });
}

/** Command. Paints a diagonal tool: fn(a, b) gives each pixel's colour or null. a runs along the handle from the lower left (0) to the upper right (14), b across it, positive toward the upper left. */
const diagonal = (p, fn) => p.each((x, y) => fn((x - y + 14) / 2, (15 - x - y) / 2));

/** Command. Hoe: a long handle with a flat blade across its top end that bends down at the tip. c1 is the metal, c2 its shade. */
function hoe(p, ic) {
  const metal = hex(ic.c1), shade = hex(ic.c2 ?? ic.c1);
  diagonal(p, (a, b) => {
    if (a >= 9.8 && a <= 13 && b >= 0.3 && b <= 4.8) return a > 12 ? lighten(metal, 0.45) : a > 10.9 ? metal : shade;     // the blade
    if (a >= 7.6 && a < 9.8 && b >= 3.2 && b <= 4.8) return b > 4 ? shade : metal;                                           // the tip, bent down
    if (a >= 0.5 && a <= 11.4 && b >= -0.5 && b <= 0) return b === 0 ? WOOD_HI : WOOD_MID;                                    // the handle
    return null;
  });
}

/** Command. Flint: a chipped grey stone with a lighter facet on top and a dark edge below. c1 is the stone. */
function flint(p, ic) {
  const stone = hex(ic.c1);
  art(p, [
    "................",
    "......aa........",
    ".....abbbb......",
    "....abbbbbb.....",
    "...abbbbbbbbc...",
    "..abbbbbbbbbbc..",
    "..abbbbbbbbbbcc.",
    "..abbbbbbbbbccc.",
    "...bbbbbbbbbcc..",
    "....bbbbbbbccc..",
    ".....bbbbbccc...",
    ".......ccc......",
  ].map(row => row.padEnd(SIZE, ".")), {a: lighten(stone, 0.55), b: stone, c: darken(stone, 0.35)});
  p.set(6, 4, lighten(stone, 0.8)); p.set(7, 4, lighten(stone, 0.7)); p.set(5, 6, lighten(stone, 0.6));  // glints on the chipped faces
  p.set(9, 7, darken(stone, 0.25)); p.set(8, 8, darken(stone, 0.2));                                        // a crack
}

/** Command. Flint and Steel: a C-shaped steel striker with a chunk of flint pressed against it and a spark. c1 is the steel, c2 the flint. */
function flintSteel(p, ic) {
  const steel = hex(ic.c1), stone = hex(ic.c2);
  p.ellipse(6, 9.5, 4.8, 4.5, (nd, dx, dy) => nd > 0.34 && nd <= 1 && !(dx > 1.5 && Math.abs(dy) < 1.6) ? (dx + dy < -1 ? lighten(steel, 0.35) : nd > 0.78 ? darken(steel, 0.3) : steel) : null);
  p.rect(5, 4, 4, 2, darken(steel, 0.15));                                                                    // the flat bar the loop hangs from
  art(p, ["..aab", ".aabb", "aabbb", ".abbc"], {a: lighten(stone, 0.5), b: stone, c: darken(stone, 0.4)}, 8, 2);                  // the flint chunk
  for (const [x, y, k] of [[9, 8, 0.2], [10, 6, 0.5], [12, 7, 0.1], [11, 10, 0.4]]) p.set(x, y, lighten([255, 200, 70], k));  // sparks
}

/** Command. Clock: a pocket watch, brass case, cream face, four ticks, a long dark hand and a short red one. c1 is the brass, c2 the face. */
function clock(p, ic) {
  const brass = hex(ic.c1), face = hex(ic.c2), ink = [48, 38, 40];
  p.ellipse(8, 9, 6.3, 6.1, (nd, dx, dy) => nd > 0.62 ? (dx + dy < -2 ? lighten(brass, 0.4) : nd > 0.85 ? darken(brass, 0.3) : brass) : dx + dy < -3 ? lighten(face, 0.2) : face);
  p.rect(7, 1, 2, 2, darken(brass, 0.1)); p.rect(6, 3, 4, 1, brass); p.set(7, 1, lighten(brass, 0.5));         // the crown on top
  for (const [x, y] of [[8, 5], [8, 13], [4, 9], [12, 9]]) p.set(x, y, ink);                                  // twelve, six, nine, three
  p.line(8, 9, 8, 6, ink); p.line(8, 9, 10, 10, [190, 56, 48]);                                               // the two hands
  p.set(8, 9, darken(brass, 0.4));
}

/** Command. Depth Meter: a round brass gauge with a blue dial, a scale down the right side, a needle, and a plumb bob on a short chain. c1 is the brass, c2 the dial. */
function depthMeter(p, ic) {
  const brass = hex(ic.c1), dial = hex(ic.c2), ink = [40, 44, 64], bob = [130, 136, 150];
  p.ellipse(8, 6.2, 6, 5.6, (nd, dx, dy) => nd > 0.62 ? (dx + dy < -2 ? lighten(brass, 0.4) : nd > 0.85 ? darken(brass, 0.3) : brass) : dx + dy < -2 ? lighten(dial, 0.35) : dial);
  for (const y of [3, 5, 7, 9]) p.set(11, y, ink);                                                            // the scale
  p.line(8, 6, 5, 9, [210, 60, 50]); p.set(8, 6, ink);                                                        // the needle, pointing down
  p.line(8, 11, 8, 12, brass);                                                                                // the chain
  art(p, ["..ab..", ".abbc.", "..bc.."], {a: lighten(bob, 0.5), b: bob, c: darken(bob, 0.35)}, 5, 12);                                  // the bob
}

/** Command. Spyglass: a three-section brass telescope across the icon, a leather grip at the eye end, bands between sections and a blue lens. c1 is the brass, c2 the leather. */
function spyglass(p, ic) {
  const brass = hex(ic.c1), leather = hex(ic.c2), glass = [140, 200, 240];
  diagonal(p, (a, b) => {
    const half = a < 3.2 ? 1.1 : a < 8 ? 1.6 : 2.2;
    if (a < 0.5 || a > 13.6 || Math.abs(b) > half) return null;
    if (Math.abs(a - 3.2) < 0.5 || Math.abs(a - 8) < 0.5) return darken(brass, 0.45);                         // the bands between sections
    if (a > 13.0) return b > 0.3 ? lighten(glass, 0.5) : glass;                                               // the lens
    if (a < 3.2) return b > 0 ? lighten(leather, 0.25) : leather;                                             // the grip
    return b > 0.8 ? lighten(brass, 0.5) : b > -0.6 ? brass : darken(brass, 0.3);
  });
}

/** Command. Magic Mirror: an oval hand mirror, gold rim, glass with a bright streak, a handle, and a sparkle. c1 is the glass, c2 the gold. */
function magicMirror(p, ic) {
  const glass = hex(ic.c1), gold = hex(ic.c2);
  p.ellipse(7.5, 6, 5, 5.6, (nd, dx, dy) => nd > 0.66 ? (dx + dy < -2 ? lighten(gold, 0.45) : nd > 0.88 ? darken(gold, 0.3) : gold) : dx + dy < -2.5 && dx + dy > -4.6 ? [255, 255, 255] : mixGlass(glass, dx, dy));
  p.rect(7, 12, 2, 2, gold); p.set(7, 12, lighten(gold, 0.4)); p.rect(6, 14, 4, 1, darken(gold, 0.2)); // the handle and its end cap
  for (const [x, y] of [[13, 1], [13, 3], [12, 2], [14, 2]]) p.set(x, y, [255, 250, 220]);              // a sparkle
}

/** Pure function. The glass colour of the mirror at an offset from its centre: lighter toward the upper left. */
const mixGlass = (glass, dx, dy) => lighten(darken(glass, 0.1), Math.max(0, 0.25 - (dx + dy) * 0.04));

/** Painters by icon kind. */
export const HANDTOOL_ICON_PAINTERS = {hoe, flint, flint_steel: flintSteel, clock, depth_meter: depthMeter, spyglass, magic_mirror: magicMirror};
