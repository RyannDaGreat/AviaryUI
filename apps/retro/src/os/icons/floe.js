/*
  The Floe 95 / Floe 98 icon set: 32 x 32 builders (FLOE_32) and separately drawn 16 x 16 builders (FLOE_16, in
  floe16.js). Each builder draws one icon on a PixelGrid (pixel.js). Style: period 16-colour palette with a few
  256-colour tones, black outlines, light from the top left, shade at the bottom right. Pebble shares most of these
  (pebble.js overrides the ones the classic-Mac style draws differently).
*/
import {
  PENGUIN, PENGUIN_SIDE, NOTE, HEART, LINK_BADGE, QUESTION, EXCLAIM, INFO,
  microText, page, textLines, folder, openFolder, monitor, disc, magnifier, crystal, gear, slider, card,
} from "./parts.js";

/** Command. A drive slab in perspective (top, front, side faces) with a slot and a green light. */
function driveSlab(g, x, y, w, h, depth) {
  const right = x + w, bottom = y + h;
  g.poly([[x, y], [x + depth, y - depth], [right + depth, y - depth], [right, y]], "l");
  g.poly([[right, y], [right + depth, y - depth], [right + depth, bottom - depth], [right, bottom]], "g");
  g.rect(x, y, w, h, "s").hline(x, right - 1, y, "w").vline(x, y, bottom - 1, "w");
  g.hline(x + 3, x + Math.round(w * 0.55), y + Math.round(h / 2), "d").hline(x + 3, x + Math.round(w * 0.55), y + Math.round(h / 2) + 1, "w");
  g.rect(right - 5, bottom - 3, 2, 1, "N");
  g.outline();
  g.line(right, y, right + depth - 1, y - depth + 1, "k").vline(right, y, bottom - 1, "k");
  return g;
}

/** Command. A round shaded badge (message icons, power button). */
function badge(g, cx, cy, r, ramp) {
  g.ball(cx, cy, r, ramp);
  g.outline();
  return g;
}

export const FLOE_32 = {
  computer(g) {
    const glass = monitor(g, 4, 1, 24, 20, "t");
    g.rect(glass.x + 2, glass.y + 1, 9, 6, "w").hline(glass.x + 2, glass.x + 10, glass.y + 1, "b").frame(glass.x + 2, glass.y + 1, 9, 6, "k");
    g.hline(glass.x + 2, glass.x + 10, glass.y + 1, "b");
    g.rect(24, 17, 2, 1, "N");
    g.rect(12, 21, 8, 2, "g").vline(12, 21, 22, "k").vline(19, 21, 22, "k");
    g.box(2, 23, 28, 7, "s").hline(16, 26, 26, "k").hline(16, 26, 27, "w").rect(5, 26, 2, 1, "N");
  },
  drive(g) {
    driveSlab(g, 2, 13, 22, 11, 6);
  },
  floppy(g) {
    g.poly([[5, 3], [24, 3], [27, 6], [27, 29], [5, 29]], "b");
    g.hline(5, 23, 3, "i").vline(5, 3, 28, "i");
    g.rect(10, 3, 12, 10, "s").vline(10, 3, 12, "w").hline(10, 21, 12, "g").vline(21, 3, 12, "g");
    g.rect(16, 5, 3, 6, "b");
    g.rect(8, 16, 16, 13, "w").hline(8, 23, 16, "e");
    textLines(g, 10, 19, 12, 4, 2, "c");
    g.rect(6, 26, 1, 2, "k");
    g.outline();
  },
  cdrom(g) {
    disc(g, 16, 11, 10);
    g.outline();
    driveSlab(g, 3, 20, 22, 8, 4);
  },
  network(g) {
    const left = monitor(g, 2, 2, 15, 12, "t");
    g.rect(left.x + 1, left.y + 1, 4, 3, "w");
    g.rect(7, 14, 5, 1, "g").box(4, 15, 11, 3, "s");
    g.vline(9, 18, 29, "k").hline(9, 22, 29, "k").vline(22, 28, 29, "k");
    const right = monitor(g, 15, 11, 15, 12, "t");
    g.rect(right.x + 1, right.y + 1, 4, 3, "w");
    g.rect(20, 23, 5, 1, "g").box(17, 24, 11, 4, "s");
    g.outline();
  },
  folder(g) {
    folder(g, 2, 5, 28, 23);
    g.outline();
  },
  "folder-open"(g) {
    openFolder(g, 1, 4, 30, 24);
    g.outline();
  },
  "bin-empty"(g) {
    wireBin(g);
  },
  "bin-full"(g) {
    wireBin(g);
    g.poly([[12, 0], [19, 1], [18, 9], [11, 8]], "w");
    textLines(g, 13, 2, 4, 3, 2, "s");
    g.outline();
    for (const [x, y, r] of [[9, 7, 4], [22, 6, 4.5], [16, 8, 3.5]]) {
      g.disc(x, y, r + 1, "k").disc(x, y, r, "w").px(Math.floor(x) + 1, Math.floor(y) + 1, "s").px(Math.floor(x) - 1, Math.floor(y), "s").px(Math.floor(x), Math.floor(y) + 2, "l");
    }
  },
  control(g) {
    folder(g, 1, 7, 26, 22);
    g.box(13, 2, 18, 15, "s");
    slider(g, 17, 5, 13, 9);
    slider(g, 22, 5, 13, 11);
    slider(g, 27, 5, 13, 7);
    g.outline();
  },
  printer(g) {
    g.rect(9, 2, 14, 11, "w").frame(9, 2, 14, 11, "k");
    textLines(g, 11, 4, 10, 4, 2, "g");
    g.box(3, 12, 26, 11, "s");
    g.rect(7, 13, 18, 2, "d").hline(7, 24, 15, "w");
    g.rect(23, 19, 3, 1, "N").rect(19, 19, 3, 1, "g");
    g.poly([[5, 23], [27, 23], [30, 29], [2, 29]], "l");
    g.hline(5, 26, 24, "w").rect(8, 25, 16, 3, "w");
    g.outline();
  },
  help(g) {
    g.rect(8, 6, 20, 24, "w");
    for (let y = 8; y < 29; y += 2) g.hline(9, 26, y, "l");
    g.vline(27, 6, 29, "g").hline(8, 27, 29, "g");
    g.rect(4, 2, 20, 25, "B").rect(4, 2, 4, 25, "b").vline(8, 2, 26, "i").hline(8, 23, 2, "i");
    g.stamp(QUESTION.map(row => row.replaceAll("B", "Y")), 12, 8);
    g.outline();
  },
  run(g) {
    g.box(2, 9, 22, 20, "w", {light: "w", shade: "s"}).rect(3, 10, 20, 3, "b").rect(19, 11, 2, 1, "s");
    textLines(g, 5, 16, 15, 5, 2, "s");
    g.poly([[16, 3], [30, 3], [30, 17], [26, 13], [18, 21], [14, 17], [22, 9], [18, 7]], "N");
    g.line(17, 4, 29, 4, "w").line(29, 4, 29, 15, "n").line(25, 13, 18, 20, "n");
    g.outline();
  },
  find(g) {
    page(g, 2, 1, 19, 24);
    textLines(g, 5, 6, 12, 8);
    magnifier(g, 19, 18, 7, 7);
  },
  documents(g) {
    page(g, 10, 1, 19, 22);
    textLines(g, 13, 6, 12, 6);
    page(g, 3, 8, 19, 22);
    textLines(g, 6, 13, 12, 7);
  },
  settings(g) {
    gear(g, 12, 12, 11, 8);
    gear(g, 24, 23, 7, 6);
    g.outline();
  },
  shutdown(g) {
    badge(g, 16, 16, 14, ["d", "g", "s", "l", "w"]);
    g.ball(16, 16, 11, ["r", "R", "x"]);
    g.shape((x, y) => {
      const dx = x + 0.5 - 16, dy = y + 0.5 - 17, d = Math.hypot(dx, dy), a = Math.atan2(dx, -dy);
      return d >= 4.5 && d <= 7 && Math.abs(a) > 0.75;
    }, "w");
    g.rect(15, 7, 2, 9, "w");
  },
  logoff(g) {
    g.rect(7, 3, 17, 27, "u").rect(9, 5, 13, 25, "d");
    g.poly([[9, 5], [15, 8], [15, 31], [9, 30]], "U");
    g.vline(10, 7, 29, "a").px(13, 18, "k").px(13, 19, "k");
    g.poly([[14, 14], [22, 14], [22, 10], [30, 17], [22, 24], [22, 20], [14, 20]], "N");
    g.hline(15, 22, 15, "w").line(23, 12, 28, 17, "w");
    g.outline();
  },
  user(g) {
    g.ellipse(16, 30, 13, 9, "k").ellipse(16, 31, 7, 8, "w");
    g.poly([[9, 21], [23, 21], [21, 25], [16, 23], [11, 25]], "R");
    g.ball(16, 12, 10, ["k", "k", "k", "k", "d"], {dither: false});
    g.ellipse(12.5, 13, 3.5, 4, "w").ellipse(19.5, 13, 3.5, 4, "w").ellipse(16, 16, 6, 4, "w");
    g.rect(12, 12, 2, 2, "k").rect(19, 12, 2, 2, "k").px(12, 12, "w").px(19, 12, "w");
    g.poly([[13, 15], [19, 15], [16, 19]], "o").hline(14, 18, 15, "a");
  },
  desktop(g) {
    g.box(1, 3, 30, 25, "t", {light: "s", shade: "k"});
    g.rect(2, 24, 28, 3, "s").hline(2, 29, 24, "w").rect(3, 25, 5, 1, "n");
    for (const [x, y] of [[4, 6], [4, 13]]) g.rect(x, y, 4, 4, "w").frame(x, y, 4, 4, "k").rect(x, y + 5, 4, 1, "w");
    g.rect(12, 7, 15, 11, "s").frame(12, 7, 15, 11, "k").rect(13, 8, 13, 2, "b").rect(13, 11, 13, 6, "w");
  },
  "show-desktop"(g) {
    g.poly([[2, 14], [22, 14], [30, 26], [10, 26]], "i");
    g.poly([[5, 15], [20, 15], [26, 24], [11, 24]], "w");
    textLines(g, 10, 18, 9, 3, 2, "s");
    g.line(14, 22, 26, 4, "Y").line(15, 22, 27, 4, "Y").line(16, 22, 28, 4, "z");
    g.pixels("a", [[14, 23], [15, 23]]).px(14, 24, "k").pixels("x", [[26, 3], [27, 3], [28, 3]]);
    g.outline();
  },
  speaker(g) {
    g.box(3, 11, 8, 11, "s");
    g.poly([[10, 11], [18, 4], [18, 29], [10, 22]], "s");
    g.line(11, 11, 17, 5, "w").vline(17, 5, 27, "g").line(11, 21, 17, 27, "g");
    g.outline();
    for (const r of [6, 9.5, 13]) g.shape((x, y) => {
      const dy = y + 0.5 - 16.5, d = Math.hypot(x + 0.5 - 16, dy);
      return x > 19 && d >= r && d < r + 1.2 && Math.abs(dy) < r * 0.7;
    }, "k");
  },
  "doc-text"(g) {
    page(g, 5, 1, 22, 30);
    textLines(g, 8, 8, 15, 10);
  },
  "doc-image"(g) {
    page(g, 5, 1, 22, 30);
    g.rect(8, 9, 16, 16, "c").frame(8, 9, 16, 16, "k");
    g.disc(19, 14, 2.5, "Y");
    g.poly([[9, 24], [9, 19], [14, 15], [19, 20], [23, 17], [23, 24]], "w");
    g.line(9, 19, 14, 15, "e").line(14, 15, 19, 20, "i");
    g.rect(12, 20, 2, 3, "k").px(12, 21, "w");
  },
  "doc-tune"(g) {
    page(g, 5, 1, 22, 30);
    textLines(g, 8, 7, 15, 3, 2, "s");
    g.stamp(NOTE, 12, 13);
  },
  "doc-page"(g) {
    page(g, 5, 1, 22, 30);
    g.rect(8, 7, 15, 2, "b");
    textLines(g, 8, 11, 8, 6, 2, "g");
    g.ball(20, 21, 6.5, ["b", "B", "i", "c"]);
    g.pixels("w", [[17, 18], [18, 18], [17, 19], [21, 20], [22, 20], [22, 21], [19, 23], [20, 24]]);
    g.ring(20, 21, 7.5, "k");
  },
  "doc-link"(g) {
    page(g, 5, 1, 22, 30);
    g.ball(17, 14, 7, ["b", "B", "i", "c"]);
    g.pixels("w", [[14, 11], [15, 11], [14, 12], [18, 13], [19, 13], [19, 14], [16, 16], [17, 17]]);
    g.ring(17, 14, 8, "k");
    g.stamp(LINK_BADGE, 1, 22);
  },
  "doc-unknown"(g) {
    page(g, 5, 1, 22, 30);
    crystal(g, 16, 17, 7, "s");
    g.px(16, 17, "g");
  },
  "msg-info"(g) {
    g.ellipse(16, 14, 14, 12, "w");
    g.poly([[8, 22], [14, 25], [6, 31]], "w");
    g.outline();
    g.ball(16, 14, 9, ["b", "B", "i"]);
    g.stamp(INFO, 14, 8);
  },
  "msg-warning"(g) {
    g.poly([[16, 1], [31, 29], [1, 29]], "Y");
    g.line(16, 3, 3, 27, "h").hline(3, 28, 28, "z").line(17, 3, 29, 27, "z");
    g.outline();
    g.stamp(EXCLAIM, 15, 11);
  },
  "msg-error"(g) {
    badge(g, 16, 16, 14, ["r", "R", "R", "x"]);
    for (let i = 0; i < 12; i++) {
      g.rect(10 + i, 10 + i, 2, 2, "w").rect(20 - i, 10 + i, 2, 2, "w");
    }
  },
  "msg-question"(g) {
    g.ellipse(16, 14, 14, 12, "w");
    g.poly([[8, 22], [14, 25], [6, 31]], "w");
    g.ellipse(17, 15, 12, 10, "l").ellipse(15, 13, 12, 10, "w");
    g.outline();
    g.stamp(QUESTION, 13, 8);
  },
  "logo-floe"(g) {
    floeLogo(g);
  },
  "logo-pebble"(g) {
    pebbleFace(g, 16, 17, 14, 11);
  },
  "app-explorer"(g) {
    folder(g, 1, 9, 24, 20);
    g.outline();
    magnifier(g, 20, 11, 7, 6);
  },
  "app-jotter"(g) {
    g.rect(5, 4, 21, 26, "w").vline(25, 4, 29, "s").hline(5, 25, 29, "s");
    for (let y = 9; y < 29; y += 3) g.hline(6, 24, y, "c");
    g.vline(9, 5, 28, "x");
    g.rect(5, 2, 21, 4, "B").hline(5, 25, 2, "i");
    for (let x = 7; x < 25; x += 3) g.vline(x, 0, 3, "k").px(x, 0, "s");
    g.outline();
    g.line(15, 25, 28, 12, "Y").line(16, 25, 29, 12, "z").line(15, 24, 28, 11, "h");
    g.line(14, 26, 27, 13, "k").line(17, 25, 30, 12, "k").line(28, 10, 30, 12, "k").pixels("x", [[29, 11], [28, 11]]);
    g.pixels("a", [[14, 25], [15, 26], [14, 26]]).px(13, 27, "k");
  },
  "app-doodle"(g) {
    g.ellipse(14, 19, 13, 10, "a");
    g.ball(14, 19, 13, ["U", "a", "a", "h"], {ry: 10});
    g.disc(7, 23, 2.5, ".");
    g.outline();
    for (const [x, y, c] of [[9, 14, "R"], [15, 12, "Y"], [21, 14, "N"], [22, 20, "B"], [15, 25, "P"]]) {
      g.disc(x, y, 2.6, c).px(Math.floor(x) - 1, Math.floor(y) - 1, "w");
    }
    g.line(18, 21, 29, 3, "u").line(19, 21, 30, 3, "U").line(17, 21, 28, 3, "u");
    g.line(16, 22, 30, 1, "k").line(20, 22, 31, 4, "k");
    g.rect(16, 21, 3, 3, "s").pixels("k", [[15, 24], [16, 25], [15, 25], [14, 26]]);
  },
  "app-calc"(g) {
    g.box(5, 1, 22, 30, "s");
    g.bevel(8, 4, 16, 7, "g", "w").rect(9, 5, 14, 5, "e");
    microText(g, "128", 12, 5, "k");
    const keys = [["w", "w", "w", "R"], ["w", "w", "w", "s"], ["w", "w", "w", "s"], ["w", "w", "w", "B"]];
    keys.forEach((row, j) => row.forEach((c, i) => {
      g.rect(8 + i * 4, 13 + j * 4, 3, 3, c).hline(8 + i * 4, 10 + i * 4, 15 + j * 4, "g").vline(10 + i * 4, 13 + j * 4, 15 + j * 4, "g");
    }));
    g.outline();
  },
  "app-crevasse"(g) {
    g.poly([[2, 14], [10, 8], [30, 8], [22, 14]], "e");
    g.poly([[22, 14], [30, 8], [30, 24], [22, 30]], "i");
    g.rect(2, 14, 20, 16, "c");
    g.line(3, 15, 20, 15, "w").line(3, 15, 3, 28, "w");
    g.line(12, 14, 10, 19, "b").line(10, 19, 13, 23, "b").line(13, 23, 11, 29, "b").line(10, 19, 5, 21, "b");
    g.line(13, 23, 18, 25, "b").line(26, 11, 25, 18, "b").line(25, 18, 27, 23, "b").line(18, 11, 22, 10, "b");
    g.outline();
    g.vline(18, 0, 11, "k").vline(19, 1, 11, "g");
    g.poly([[20, 0], [28, 3], [20, 6]], "R").line(20, 1, 26, 3, "x");
    g.line(20, 0, 28, 3, "k").line(28, 3, 20, 7, "k");
  },
  "app-toboggan"(g) {
    g.poly([[0, 22], [32, 30], [32, 32], [0, 32]], "e");
    g.poly([[0, 25], [32, 32], [0, 32]], "c");
    g.line(0, 22, 31, 29, "i");
    for (const [x0, y, x1] of [[0, 9, 5], [1, 13, 6], [0, 17, 4]]) g.hline(x0, x1, y, "c");
    g.stamp(PENGUIN_SIDE, 10, 7);
    g.hline(12, 20, 12, "R").rect(10, 13, 2, 3, "R").px(9, 15, "r");
    g.line(5, 19, 26, 25, "U").line(5, 20, 26, 26, "u");
    g.line(26, 25, 28, 22, "u").line(27, 25, 29, 22, "U").px(29, 21, "u");
    g.line(4, 18, 25, 24, "k").line(4, 21, 26, 27, "k").vline(4, 18, 21, "k").line(27, 26, 30, 21, "k").line(26, 24, 28, 21, "k");
  },
  "app-patience"(g) {
    card(g, 3, 2, 17, 23);
    g.rect(5, 4, 13, 19, "B");
    for (let y = 4; y < 23; y++) for (let x = 5; x < 18; x++) if ((x + y) % 4 === 0) g.px(x, y, "i");
    g.frame(5, 4, 13, 19, "w");
    card(g, 12, 7, 17, 23);
    g.stamp(HEART, 17, 15);
    g.pixels("R", [[14, 9], [15, 9], [14, 10], [16, 10], [14, 11], [15, 11], [16, 11], [14, 12], [16, 12]]);
    g.pixels("R", [[25, 26], [26, 26], [24, 27], [25, 27], [26, 27]]);
  },
  "app-player"(g) {
    disc(g, 13, 14, 12);
    g.outline();
    g.stamp(NOTE, 20, 15);
  },
  "app-control"(g) {
    g.box(2, 3, 28, 26, "s");
    g.rect(3, 4, 26, 4, "b").hline(3, 28, 4, "i");
    slider(g, 8, 10, 25, 19);
    slider(g, 15, 10, 25, 13);
    slider(g, 22, 10, 25, 21);
    g.pixels("N", [[8, 6], [9, 6]]).pixels("Y", [[15, 6], [16, 6]]).pixels("R", [[22, 6], [23, 6]]);
    g.outline();
  },
  "app-prompt"(g) {
    g.box(1, 3, 30, 26, "s");
    g.rect(3, 5, 26, 3, "b");
    g.rect(3, 9, 26, 18, "k");
    microText(g, "C:\\>", 5, 11, "s");
    g.hline(21, 23, 15, "w");
    microText(g, "_", 5, 15, "g");
  },
  "app-navigator"(g) {
    g.ball(16, 16, 14, ["b", "B", "i", "c"]);
    g.poly([[7, 8], [13, 6], [15, 10], [11, 14], [8, 13]], "w").poly([[19, 18], [25, 16], [27, 21], [22, 26], [18, 23]], "e");
    g.poly([[4, 18], [8, 19], [6, 24]], "e").poly([[20, 5], [24, 6], [22, 9]], "w");
    g.outline();
    const tipA = [25, 7], tipB = [7, 25], sideA = [18.5, 18.5], sideB = [13.5, 13.5];
    g.poly([tipA, sideA, [16, 16], sideB], "R").poly([tipB, sideA, [16, 16], sideB], "w");
    g.line(25, 7, 18, 18, "k").line(25, 7, 14, 13, "k").line(7, 25, 18, 18, "k").line(7, 25, 13, 14, "k");
    g.line(24, 8, 15, 14, "x").px(16, 16, "Y");
  },
  "cpl-display"(g) {
    const glass = monitor(g, 2, 2, 28, 21);
    ["R", "o", "Y", "N", "T", "B", "P"].forEach((c, i) => g.rect(glass.x + i * 2, glass.y, 2, glass.h, c));
    g.rect(glass.x, glass.y + glass.h - 3, glass.w, 3, "w");
    g.rect(12, 23, 8, 2, "g").box(7, 25, 18, 4, "s");
    g.outline();
  },
  "cpl-sound"(g) {
    g.box(2, 12, 7, 10, "s");
    g.poly([[8, 12], [15, 6], [15, 28], [8, 22]], "s");
    g.line(9, 12, 14, 7, "w").vline(14, 7, 26, "g");
    g.outline();
    g.stamp(NOTE, 19, 6);
  },
  "cpl-datetime"(g) {
    g.rect(2, 5, 20, 22, "w").rect(2, 5, 20, 6, "R").hline(2, 21, 5, "x");
    for (const x of [6, 11, 16]) g.vline(x, 3, 7, "k").px(x, 3, "s");
    microText(g, "21", 5, 14, "k");
    g.outline();
    g.disc(23, 22, 8.5, "k").ball(23, 22, 7.5, ["s", "l", "w", "w"]);
    for (const [x, y] of [[22, 15], [29, 21], [22, 28], [16, 21]]) g.px(x, y, "k");
    g.vline(22, 17, 21, "k").line(22, 21, 26, 23, "k").px(22, 21, "R");
  },
  "cpl-mouse"(g) {
    g.line(16, 9, 16, 5, "k").line(16, 5, 19, 2, "k").line(19, 2, 26, 2, "k");
    g.ball(16, 19, 9, ["s", "l", "w"], {ry: 12});
    g.hline(8, 24, 16, "g").vline(16, 7, 16, "g");
    g.rect(10, 9, 5, 6, "B").hline(10, 14, 9, "c");
    g.outline();
  },
  "cpl-system"(g) {
    g.box(8, 1, 17, 30, "s");
    g.rect(11, 4, 11, 3, "g").hline(11, 21, 4, "d").hline(12, 20, 5, "k");
    g.rect(11, 9, 11, 3, "g").hline(13, 19, 10, "k");
    for (let y = 15; y < 26; y += 2) g.hline(11, 21, y, "g");
    g.rect(11, 27, 2, 1, "N").rect(15, 27, 2, 1, "Y");
    g.outline();
  },
  "cpl-colors"(g) {
    g.box(2, 4, 28, 24, "s");
    g.rect(3, 5, 26, 3, "b");
    const swatches = [["R", "o", "Y", "N"], ["T", "B", "P", "x"], ["k", "g", "s", "w"]];
    swatches.forEach((row, j) => row.forEach((c, i) => {
      g.bevel(5 + i * 6, 10 + j * 6, 6, 6, "g", "w").rect(6 + i * 6, 11 + j * 6, 4, 4, c);
    }));
    g.outline();
  },
};

/** Command. The Floe wire waste-paper basket (bin-empty; bin-full adds paper). */
function wireBin(g) {
  g.poly([[4, 8], [28, 8], [25, 30], [7, 30]], "s");
  for (let k = 0; k < 8; k++) g.line(6 + k * 3, 9, 8 + Math.round(k * 2.3), 29, "g");
  for (const y of [14, 20, 26]) g.hline(5, 27, y, "g");
  g.line(5, 9, 8, 29, "w");
  g.ellipse(16, 8, 12.5, 3.5, "s").ellipse(16, 8, 10.5, 2.2, "d");
  g.outline();
  return g;
}

/** Command. The Floe emblem at 32 px: a hexagonal ice floe, lit from the top left, holding a white crystal. */
function floeLogo(g) {
  const hex = Array.from({length: 6}, (_, k) => [16 + 15 * Math.cos((k * Math.PI) / 3), 16 + 14 * Math.sin((k * Math.PI) / 3)]);
  g.poly(hex, "i");
  g.poly([[16, 16], ...hex.slice(2, 6)], "c");
  g.poly([[16, 16], hex[3], hex[4], hex[5]], "e");
  g.outline("b");
  crystal(g, 16, 16, 10, "w");
  crystal(g, 17, 17, 10, "b");
  crystal(g, 16, 16, 10, "w");
}

/** Command. The Pebble emblem: a smiling pebble with two eyes and rosy cheeks. */
export function pebbleFace(g, cx, cy, rx, ry) {
  g.ball(cx, cy, rx, ["q", "g", "s", "l", "m"], {ry});
  g.outline();
  const eyeY = Math.round(cy - ry * 0.25), eyeDx = Math.round(rx * 0.35), eyeH = Math.max(1, Math.round(ry * 0.25));
  g.rect(Math.round(cx) - eyeDx - 1, eyeY, 2, eyeH, "k").rect(Math.round(cx) + eyeDx - 1, eyeY, 2, eyeH, "k");
  const smileY = eyeY + eyeH + Math.max(1, Math.round(ry * 0.2)), half = Math.round(rx * 0.35);
  for (let i = -half; i <= half; i++) g.px(Math.round(cx) + i - 1, smileY + Math.round((1 - (i / half) ** 2) * ry * 0.18), "k");
  g.px(Math.round(cx) - half - 2, smileY - 1, "k").px(Math.round(cx) + half, smileY - 1, "k");
  g.px(Math.round(cx) - eyeDx - 3, smileY - 1, "x").px(Math.round(cx) + eyeDx + 2, smileY - 1, "x");
}
