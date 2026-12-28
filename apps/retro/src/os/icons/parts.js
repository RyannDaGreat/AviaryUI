/*
  Shared pieces of the pixel icons: hand-drawn sprites (penguins, notes, glyphs), a 3x5 micro font for the text drawn
  inside icons, and drawing helpers for the shapes many icons repeat (pages, folders, monitors, discs, magnifiers).
  Every helper is a Command on a PixelGrid (see pixel.js); coordinates are pixels from the top-left.
*/
import {sprite} from "./pixel.js";

// ---- sprites ---------------------------------------------------------------------------------------------------

/** Front-facing penguin, 12 x 15: the house mascot at icon size. */
export const PENGUIN = sprite(`
  ....kkkk....
  ..kkddkkkk..
  .kdkkkkkkkk.
  .kkwwkkwwkk.
  kkwkwwwwkwkk
  kkwwwoowwwkk
  kkkwwaowwkkk
  kkwwwwwwwwkk
  kdwwwwwwwwkk
  kdwwwwwwwwwk
  kkwwwwwwwwkk
  .kkwwwwwwkk.
  ..kkkkkkkk..
  .ooo....ooo.
  .ooo....ooo.
`);

/** Penguin seen from the side, facing right, sitting, 13 x 15 (toboggan rider). */
export const PENGUIN_SIDE = sprite(`
  ....kkkk.....
  ...kkdkkkk...
  ..kkdkkkwkk..
  ..kkkkkkkkoo.
  ..kkkkkkkooo.
  ..kkkkkkwww..
  .kkkkkkwwww..
  .kdkkkkwwwww.
  kkdkkkkwwwww.
  kkdkkkkwwwwww
  kkkkkkkwwwwww
  kkkkkkkwwwwww
  .kkkkkkwwwwww
  .kkkkkkwwwww.
  ..kkkkkwwww..
`);

/** Penguin, 7 x 9, for 16-pixel icons. */
export const PENGUIN_SMALL = sprite(`
  ..kkk..
  .kkkkk.
  kwkwkwk
  kwwowwk
  kkwwwkk
  kwwwwwk
  kwwwwwk
  .kwwwk.
  oo...oo
`);

/** Eighth note, 9 x 14. */
export const NOTE = sprite(`
  ....kk...
  ....kbk..
  ....kbbk.
  ....kbkbk
  ....kbk.k
  ....kbk..
  ....kbk..
  ....kbk..
  ..kkkbk..
  .kbbbbk..
  kbbbbbk..
  kbbbbk...
  kbbbk....
  .kkk.....
`);

/** Eighth note, 6 x 9, for 16-pixel icons. */
export const NOTE_SMALL = sprite(`
  ..kk..
  ..kbk.
  ..kbbk
  ..kbk.
  ..kbk.
  kkkbk.
  kbbbk.
  kbbk..
  .kk...
`);

/** Card heart, 7 x 6. */
export const HEART = sprite(`
  .RR.RR.
  RRRRRRR
  RRRRRRR
  .RRRRR.
  ..RRR..
  ...R...
`);

/** Curved shortcut arrow in a white square, 9 x 9 (link badge). */
export const LINK_BADGE = sprite(`
  kkkkkkkkk
  kwwwwwwwk
  kwwwkkkkk
  kwwkkkkwk
  kwkkwkkwk
  kwkwwkwwk
  kwkwwwwwk
  kwwwwwwwk
  kkkkkkkkk
`);

/** Question mark, 7 x 11, in colour `B`. */
export const QUESTION = sprite(`
  .BBBBB.
  BBB.BBB
  BB...BB
  .....BB
  ....BBB
  ...BBB.
  ..BBB..
  ..BB...
  .......
  ..BB...
  ..BB...
`);

/** Exclamation mark, 3 x 13 (warning sign). */
export const EXCLAIM = sprite(`
  kkk
  kkk
  kkk
  kkk
  kkk
  .k.
  .k.
  .k.
  .k.
  ...
  ...
  kkk
  kkk
`);

/** Information "i", 4 x 13 (white on blue). */
export const INFO = sprite(`
  .ww.
  .ww.
  ....
  ....
  www.
  .ww.
  .ww.
  .ww.
  .ww.
  .ww.
  .ww.
  .ww.
  wwww
`);

/** Question mark, 5 x 8, in colour `B` (16-pixel icons). */
export const QUESTION_SMALL = sprite(`
  .BBB.
  BB.BB
  ...BB
  ..BB.
  .BB..
  .BB..
  .....
  .BB..
`);

/** Exclamation mark, 2 x 7 (16-pixel warning sign). */
export const EXCLAIM_SMALL = sprite(`
  kk
  kk
  kk
  kk
  ..
  kk
  ..
`);

/** Information "i", 3 x 8 (16-pixel, white on blue). */
export const INFO_SMALL = sprite(`
  .w.
  ...
  ww.
  .w.
  .w.
  .w.
  .w.
  www
`);

/** Card heart, 5 x 4 (16-pixel). */
export const HEART_SMALL = sprite(`
  RR.RR
  RRRRR
  .RRR.
  ..R..
`);

// ---- micro font ------------------------------------------------------------------------------------------------

/** 3 x 5 glyphs for the few words icons show ("C:\>", dates, calculator digits). "#" is ink. */
const MICRO = {
  "0": ["###", "#.#", "#.#", "#.#", "###"], "1": [".#.", "##.", ".#.", ".#.", "###"], "2": ["###", "..#", "###", "#..", "###"],
  "3": ["###", "..#", ".##", "..#", "###"], "4": ["#.#", "#.#", "###", "..#", "..#"], "5": ["###", "#..", "###", "..#", "###"],
  "6": ["###", "#..", "###", "#.#", "###"], "7": ["###", "..#", ".#.", ".#.", ".#."], "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "###"], "C": [".##", "#..", "#..", "#..", ".##"], ":": [".", "#", ".", "#", "."],
  "\\": ["#..", "#..", ".#.", "..#", "..#"], ">": ["#..", ".#.", "..#", ".#.", "#.."], "_": ["...", "...", "...", "...", "###"],
  " ": ["..", "..", "..", "..", ".."],
};

/**
 * Command. Writes text in the 3 x 5 micro font with its top-left at (x, y), one pixel between glyphs. Returns the x
 * after the last glyph. Throws on a character the font lacks.
 */
export function microText(g, text, x, y, c) {
  for (const ch of text) {
    const glyph = MICRO[ch];
    if (!glyph) throw new Error(`Micro font has no glyph "${ch}"`);
    glyph.forEach((row, j) => [...row].forEach((bit, i) => { if (bit === "#") g.px(x + i, y + j, c); }));
    x += glyph[0].length + 1;
  }
  return x;
}

// ---- helpers ---------------------------------------------------------------------------------------------------

/**
 * Command. A dog-eared sheet of paper: white, black outline, the top-right corner folded over by `fold` pixels.
 * Covers x .. x+w-1, y .. y+h-1.
 */
export function page(g, x, y, w, h, fold = 6) {
  const right = x + w - 1, bottom = y + h - 1, foldX = right - fold + 1;
  g.shape((px, py) => px >= x && px <= right && py >= y && py <= bottom && !(px - foldX > py - y), "w");
  g.vline(right - 1, y + fold, bottom - 1, "l").hline(x + 1, right - 1, bottom - 1, "l");
  for (let j = 0; j < fold; j++) for (let i = 0; i < fold; i++) {
    const px = foldX + i, py = y + j;
    if (i > j) continue;  // folded away: whatever is behind the page shows
    else if (i === j || i === 0 || j === fold - 1) g.px(px, py, "k");
    else g.px(px, py, i === 1 || j === fold - 2 ? "l" : "s");
  }
  g.hline(x, foldX, y, "k").vline(x, y, bottom, "k").hline(x, right, bottom, "k").vline(right, y + fold - 1, bottom, "k");
  return g;
}

/** Command. Lines of text on a page: rows of grey/black dashes of varied length, every `step` pixels. */
export function textLines(g, x, y, w, rows, step = 2, c = "g") {
  const lengths = [1, 0.8, 0.95, 0.6, 0.9, 1, 0.7, 0.85, 0.5];
  for (let r = 0; r < rows; r++) g.hline(x, x + Math.round((w - 1) * lengths[r % lengths.length]), y + r * step, c);
  return g;
}

/**
 * Command. A closed manila folder: back panel with a tab at the left, front panel over it, 3D edges. Covers
 * x .. x+w-1, y .. y+h-1 (the tab included). `colors` = {light, body, shade, dark}.
 */
export function folder(g, x, y, w, h, colors = FOLDER_COLORS) {
  const {light, body, shade, dark} = colors, tabW = Math.round(w * 0.4), tabH = Math.max(2, Math.round(h * 0.14));
  const right = x + w - 1, bottom = y + h - 1, frontY = y + tabH + Math.max(1, Math.round(h * 0.1));
  g.rect(x + 1, y, tabW - 1, tabH + 1, body).px(x + tabW, y + 1, body).hline(x + 2, x + tabW - 1, y + 1, light);
  g.rect(x, y + tabH, w, h - tabH, shade);
  g.rect(x, frontY, w, bottom - frontY + 1, body).hline(x + 1, right - 1, frontY, light).vline(x + 1, frontY, bottom - 1, light);
  g.hline(x + 1, right - 1, bottom - 1, shade).vline(right - 1, frontY + 1, bottom - 1, shade);
  g.hline(x, right, frontY - 1, dark);
  return g;
}

/** Command. An open folder: back panel with tab, a sheet of paper inside, the front flap tilted toward the viewer. */
export function openFolder(g, x, y, w, h, colors = FOLDER_COLORS, {paper = true} = {}) {
  const {light, body, shade, dark} = colors, tabW = Math.round(w * 0.4), tabH = Math.max(2, Math.round(h * 0.14));
  const right = x + w - 1, bottom = y + h - 1, flapY = y + Math.round(h * 0.38);
  g.rect(x + 1, y, tabW - 1, tabH + 1, shade).px(x + tabW, y + 1, shade);
  g.rect(x, y + tabH, w - 3, h - tabH, shade).hline(x + 1, x + w - 5, y + tabH, body);
  if (paper) {
    const px = x + 3, pw = w - 9, ph = flapY - y - tabH + 2;
    g.rect(px, y + tabH + 1, pw, ph, "w").frame(px, y + tabH + 1, pw, ph, "k");
    textLines(g, px + 2, y + tabH + 3, pw - 4, Math.max(1, Math.floor((ph - 3) / 2)), 2, "s");
  }
  g.poly([[x + 4, flapY], [right + 1, flapY], [right - 3, bottom + 1], [x, bottom + 1]], body);
  g.line(x + 4, flapY, right, flapY, light).line(x + 4, flapY, x, bottom, dark);
  g.line(x + 5, flapY + 1, x + 2, bottom - 1, light);
  g.line(right, flapY, right - 3, bottom, dark).hline(x, right - 3, bottom, dark);
  return g;
}

export const FOLDER_COLORS = {light: "h", body: "j", shade: "z", dark: "y"};

/** Command. A CRT monitor: raised silver case, sunken black-rimmed glass filled with `screen`. Returns the glass box. */
export function monitor(g, x, y, w, h, screen = "t") {
  g.box(x, y, w, h, "s");
  const gx = x + 3, gy = y + 3, gw = w - 6, gh = h - 6;
  g.bevel(gx - 1, gy - 1, gw + 2, gh + 2, "g", "w").rect(gx, gy, gw, gh, "k").rect(gx + 1, gy + 1, gw - 2, gh - 2, screen);
  return {x: gx + 1, y: gy + 1, w: gw - 2, h: gh - 2};
}

/** Command. A compact disc: silver with a rainbow sheen, clear hub and a hole. */
export function disc(g, cx, cy, r) {
  g.disc(cx, cy, r, "l");
  const sheen = [["e", 0.3, 0.75], ["T", 0.45, 0.6], ["c", 3.45, 3.9], ["x", 3.55, 3.75], ["w", 1.9, 2.3], ["Y", 5.0, 5.25]];
  for (const [c, a0, a1] of sheen) g.shape((x, y) => {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + Math.PI;
    return d <= r - 1 && d > r * 0.35 && a >= a0 && a <= a1;
  }, c);
  g.ring(cx, cy, r * 0.34, "g").disc(cx, cy, r * 0.22, "s").disc(cx, cy, Math.max(1, r * 0.11), "k");
  return g;
}

/** Command. A magnifying glass: round lens at (cx, cy) with radius r, handle down to the right. */
export function magnifier(g, cx, cy, r, handle) {
  const hx = Math.round(cx + r * 0.7), hy = Math.round(cy + r * 0.7);
  for (let i = 0; i < handle; i++) g.rect(hx + i, hy + i, 3, 3, "k").px(hx + i + 1, hy + i + 1, "u");
  g.disc(cx, cy, r + 1, "k").disc(cx, cy, r, "s").disc(cx, cy, r - 1.5, "c");
  g.ring(cx, cy, r - 1.5, "i");
  g.pixels("w", [[Math.floor(cx - r / 2), Math.floor(cy - r / 3)], [Math.floor(cx - r / 2), Math.floor(cy - r / 3) - 1],
    [Math.floor(cx - r / 3), Math.floor(cy - r / 2)], [Math.floor(cx - r / 2) + 1, Math.floor(cy - r / 2)]]);
  return g;
}

/** Command. A six-armed ice crystal centred at (cx, cy): arms of length `arm`, small branches, colour c. */
export function crystal(g, cx, cy, arm, c) {
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3 - Math.PI / 2, dx = Math.cos(a), dy = Math.sin(a);
    g.line(cx, cy, Math.round(cx + dx * arm), Math.round(cy + dy * arm), c);
    const b = arm * 0.6, bx = cx + dx * b, by = cy + dy * b, twig = arm * 0.35;
    for (const turn of [-1, 1]) {
      const ta = a + turn * Math.PI / 3;
      g.line(Math.round(bx), Math.round(by), Math.round(bx + Math.cos(ta) * twig), Math.round(by + Math.sin(ta) * twig), c);
    }
  }
  return g;
}

/** Command. A gear wheel: n teeth, outer radius r, hub hole; silver with top-left light. */
export function gear(g, cx, cy, r, teeth) {
  const body = r * 0.74;
  g.shape((x, y) => {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    return d <= body || (d <= r && Math.cos(a * teeth) > 0.25);
  }, "s");
  g.ball(cx, cy, body, ["g", "s", "l", "w"], {dither: false});
  g.disc(cx, cy, r * 0.3, "g").disc(cx, cy, r * 0.18, ".");
  return g;
}

/** Command. A vertical slider: sunken groove from y0 to y1 at column x, knob centred at knobY. */
export function slider(g, x, y0, y1, knobY) {
  g.vline(x, y0, y1, "k").vline(x + 1, y0, y1, "w").px(x, y1, "w");
  g.box(x - 2, knobY - 1, 5, 4, "s");
  return g;
}

/** Command. A playing card, white with a black frame and rounded corners. */
export function card(g, x, y, w, h) {
  g.rect(x, y, w, h, "w").frame(x, y, w, h, "k");
  for (const [cx, cy] of [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1]]) g.px(cx, cy, ".");
  g.pixels("k", [[x + 1, y + 1], [x + w - 2, y + 1], [x + 1, y + h - 2], [x + w - 2, y + h - 2]]);
  return g;
}
