/*
  The Floe 95 / Floe 98 small icons, drawn for 16 x 16 (title bars, menus, taskbar, lists): the same subjects as
  FLOE_32 with fewer, bolder details so each stays readable at its native size.
*/
import {
  PENGUIN_SMALL, NOTE_SMALL, HEART_SMALL, QUESTION_SMALL, EXCLAIM_SMALL, INFO_SMALL,
  microText, page, textLines, folder, openFolder, crystal, gear, card,
} from "./parts.js";
import {pebbleFace} from "./floe.js";

/** Command. A small CRT monitor: raised silver case and a sunken screen of colour `screen`. */
function smallMonitor(g, x, y, w, h, screen = "t") {
  g.box(x, y, w, h, "s");
  g.rect(x + 2, y + 2, w - 4, h - 4, "k").rect(x + 3, y + 3, w - 6, h - 6, screen);
  return {x: x + 3, y: y + 3, w: w - 6, h: h - 6};
}

/** Command. A tiny monitor: silver case with a black outline and a screen inset by two pixels. */
function tinyMonitor(g, x, y, w, h) {
  g.rect(x, y, w, h, "s").frame(x, y, w, h, "k").hline(x + 1, x + w - 2, y + 1, "w");
  g.rect(x + 2, y + 2, w - 4, h - 4, "t").px(x + 2, y + 2, "w");
  return g;
}

/** Command. A small drive slab with a top face, a slot and a green light; covers y-2 .. y+h-1. */
function smallDrive(g, x, y, w, h) {
  g.poly([[x, y], [x + 2, y - 2], [x + w + 2, y - 2], [x + w, y]], "l");
  g.poly([[x + w, y], [x + w + 2, y - 2], [x + w + 2, y + h - 2], [x + w, y + h]], "g");
  g.rect(x, y, w, h, "s").hline(x, x + w - 1, y, "w");
  g.hline(x + 2, x + Math.round(w / 2), y + Math.floor(h / 2), "d").px(x + w - 3, y + h - 2, "N");
  g.outline();
  g.vline(x + w, y, y + h - 1, "k").px(x + w + 1, y - 1, "k");
  return g;
}

/** Command. A small page with a 4-pixel fold, covering x .. x+11, 0 .. 15. */
function smallPage(g, x = 2) {
  return page(g, x, 0, 12, 16, 4);
}

/** Command. A small shaded round badge with an outline. */
function smallBadge(g, ramp) {
  g.ball(8, 8, 7, ramp);
  g.outline();
  return g;
}

/** Command. A small vertical slider at column x, groove y0..y1, knob at knobY. */
function smallSlider(g, x, y0, y1, knobY) {
  g.vline(x, y0, y1, "k");
  g.rect(x - 1, knobY, 3, 2, "w").hline(x - 1, x + 1, knobY + 1, "g");
  return g;
}

export const FLOE_16 = {
  computer(g) {
    const glass = smallMonitor(g, 2, 0, 12, 10);
    g.rect(glass.x + 1, glass.y + 1, 3, 2, "w");
    g.rect(6, 10, 4, 1, "g").box(1, 11, 14, 4, "s").hline(8, 12, 12, "k").px(3, 12, "N");
  },
  drive(g) {
    smallDrive(g, 1, 7, 11, 6);
  },
  floppy(g) {
    g.poly([[2, 1], [12, 1], [14, 3], [14, 15], [2, 15]], "b").vline(2, 1, 14, "i").hline(2, 11, 1, "i");
    g.rect(5, 1, 6, 5, "s").rect(8, 2, 2, 3, "b").vline(5, 1, 5, "w");
    g.rect(4, 8, 8, 7, "w").hline(5, 10, 10, "c").hline(5, 10, 12, "c");
    g.outline();
  },
  cdrom(g) {
    g.disc(8, 6, 5.5, "l").disc(8, 6, 2, "g").px(7, 5, "k").pixels("T", [[10, 3], [11, 4]]).pixels("x", [[4, 7], [5, 8]]);
    g.outline();
    smallDrive(g, 1, 11, 11, 4);
  },
  network(g) {
    tinyMonitor(g, 0, 0, 9, 8);
    g.vline(3, 8, 14, "k").hline(3, 7, 14, "k");
    tinyMonitor(g, 6, 5, 10, 8);
    g.hline(9, 13, 13, "k");
  },
  folder(g) {
    folder(g, 1, 2, 14, 12);
    g.outline();
  },
  "folder-open"(g) {
    openFolder(g, 0, 2, 16, 12, undefined, {paper: false});
    g.rect(3, 4, 8, 3, "w").hline(4, 9, 5, "s");
    g.poly([[2, 7], [16, 7], [14, 14], [0, 14]], "j").line(2, 7, 15, 7, "h").line(2, 7, 0, 13, "y");
    g.outline();
  },
  "bin-empty"(g) {
    smallBin(g);
  },
  "bin-full"(g) {
    smallBin(g);
    g.disc(6, 2.5, 2.5, "w").disc(10, 2, 2.5, "w").px(6, 2, "s").px(10, 1, "s");
    g.outline();
  },
  control(g) {
    folder(g, 0, 4, 12, 11);
    g.box(6, 0, 10, 9, "s");
    smallSlider(g, 9, 2, 6, 3);
    smallSlider(g, 12, 2, 6, 5);
    g.outline();
  },
  printer(g) {
    g.rect(4, 0, 8, 6, "w").frame(4, 0, 8, 6, "k").hline(6, 9, 2, "g");
    g.box(1, 5, 14, 7, "s").hline(4, 11, 6, "k").px(12, 9, "N");
    g.poly([[2, 12], [14, 12], [15, 15], [1, 15]], "l");
    g.outline();
  },
  help(g) {
    g.rect(4, 3, 10, 12, "w").vline(13, 3, 14, "g").hline(4, 13, 14, "g");
    g.rect(2, 1, 10, 13, "B").rect(2, 1, 2, 13, "b");
    g.stamp(QUESTION_SMALL.map(row => row.replaceAll("B", "Y")), 5, 4);
    g.outline();
  },
  run(g) {
    g.box(0, 5, 11, 10, "w", {light: "w", shade: "s"}).rect(1, 6, 9, 2, "b");
    g.hline(2, 7, 10, "s").hline(2, 6, 12, "s");
    g.poly([[8, 1], [15, 1], [15, 8], [13, 6], [9, 10], [7, 8], [11, 4], [10, 3]], "N");
    g.outline();
  },
  find(g) {
    page(g, 1, 0, 10, 13, 3);
    textLines(g, 3, 3, 5, 4, 2);
    g.rect(11, 11, 2, 2, "k").rect(12, 12, 3, 3, "k").px(15, 15, "k");
    g.disc(9, 8, 4.5, "k").disc(9, 8, 3.5, "s").disc(9, 8, 2.5, "c").px(8, 7, "w");
  },
  documents(g) {
    page(g, 5, 0, 10, 12, 3);
    page(g, 1, 3, 10, 13, 3);
    textLines(g, 3, 7, 5, 4, 2);
  },
  settings(g) {
    gear(g, 8, 8, 7.5, 8);
    g.outline();
  },
  shutdown(g) {
    smallBadge(g, ["r", "R", "R", "x"]);
    g.shape((x, y) => {
      const dx = x + 0.5 - 8, dy = y + 0.5 - 8.5, d = Math.hypot(dx, dy), a = Math.atan2(dx, -dy);
      return d >= 2.5 && d <= 4 && Math.abs(a) > 0.8;
    }, "w");
    g.vline(7, 3, 8, "w").vline(8, 3, 8, "w");
  },
  logoff(g) {
    g.rect(2, 1, 9, 15, "u").rect(3, 2, 7, 14, "d");
    g.poly([[3, 2], [6, 4], [6, 16], [3, 15]], "U");
    g.poly([[6, 7], [10, 7], [10, 4], [15, 9], [10, 14], [10, 11], [6, 11]], "N");
    g.outline();
  },
  user(g) {
    g.ellipse(8, 16, 7, 5, "k").ellipse(8, 16.5, 3.5, 4, "w");
    g.rect(4, 11, 8, 1, "R");
    g.ball(8, 6, 5.5, ["k", "k", "k", "d"], {dither: false});
    g.ellipse(6, 7, 2, 2.2, "w").ellipse(10, 7, 2, 2.2, "w").ellipse(8, 8.5, 3, 2, "w");
    g.px(6, 6, "k").px(9, 6, "k").pixels("o", [[7, 8], [8, 8], [7, 9], [8, 9]]);
  },
  desktop(g) {
    g.box(0, 1, 16, 13, "t", {light: "s", shade: "k"});
    g.rect(1, 11, 14, 2, "s").rect(2, 12, 3, 1, "n");
    g.rect(2, 3, 3, 2, "w").rect(2, 6, 3, 2, "w");
    g.rect(7, 3, 7, 6, "w").frame(7, 3, 7, 6, "k").hline(8, 12, 4, "b");
  },
  "show-desktop"(g) {
    g.poly([[1, 8], [11, 8], [15, 14], [5, 14]], "i").poly([[3, 9], [10, 9], [13, 13], [6, 13]], "w");
    g.line(7, 12, 14, 1, "Y").line(8, 12, 15, 1, "z").px(7, 13, "k").px(15, 0, "x");
    g.outline();
  },
  speaker(g) {
    g.box(1, 5, 4, 6, "s");
    g.poly([[4, 5], [9, 1], [9, 15], [4, 11]], "s").line(5, 5, 8, 2, "w").vline(8, 3, 13, "g");
    g.outline();
    g.vline(11, 6, 9, "k").px(12, 5, "k").px(12, 10, "k").vline(13, 4, 11, "k").px(14, 3, "k").px(14, 12, "k");
  },
  "doc-text"(g) {
    smallPage(g);
    textLines(g, 4, 4, 7, 5, 2);
  },
  "doc-image"(g) {
    smallPage(g);
    g.rect(4, 5, 8, 8, "c").frame(4, 5, 8, 8, "k").px(9, 7, "Y");
    g.poly([[5, 12], [5, 10], [7, 8], [9, 10], [11, 9], [11, 12]], "w");
  },
  "doc-tune"(g) {
    smallPage(g);
    g.stamp(NOTE_SMALL, 5, 5);
  },
  "doc-page"(g) {
    smallPage(g);
    g.hline(4, 10, 4, "b");
    g.ball(9, 10, 4, ["b", "B", "i", "c"]).ring(9, 10, 4.5, "k").px(8, 8, "w").px(10, 11, "w");
  },
  "doc-link"(g) {
    smallPage(g, 3);
    g.ball(9, 7, 3.5, ["b", "B", "i", "c"]).ring(9, 7, 4.2, "k").px(8, 6, "w");
    g.rect(0, 10, 6, 6, "w").frame(0, 10, 6, 6, "k").pixels("k", [[2, 13], [2, 14], [3, 12], [4, 12], [3, 13]]);
  },
  "doc-unknown"(g) {
    smallPage(g);
    crystal(g, 8, 9, 3, "s");
  },
  "msg-info"(g) {
    smallBadge(g, ["b", "B", "i", "c"]);
    g.stamp(INFO_SMALL, 7, 4);
  },
  "msg-warning"(g) {
    g.poly([[8, 0], [16, 15], [0, 15]], "Y").hline(1, 14, 14, "z");
    g.outline();
    g.stamp(EXCLAIM_SMALL, 7, 6);
  },
  "msg-error"(g) {
    smallBadge(g, ["r", "R", "R", "x"]);
    for (let i = 0; i < 7; i++) g.px(5 + i, 5 + i, "w").px(6 + i, 5 + i, "w").px(10 - i, 5 + i, "w").px(11 - i, 5 + i, "w");
  },
  "msg-question"(g) {
    g.ellipse(8, 7, 7.5, 6.5, "w").poly([[3, 11], [7, 13], [2, 16]], "w");
    g.outline();
    g.stamp(QUESTION_SMALL, 6, 3);
  },
  "logo-floe"(g) {
    const hex = Array.from({length: 6}, (_, k) => [8 + 7.5 * Math.cos((k * Math.PI) / 3), 8 + 7 * Math.sin((k * Math.PI) / 3)]);
    g.poly(hex, "i").poly([[8, 8], ...hex.slice(2, 6)], "c").poly([[8, 8], hex[3], hex[4], hex[5]], "e");
    g.outline("b");
    crystal(g, 8, 8, 5, "w");
  },
  "logo-pebble"(g) {
    pebbleFace(g, 8, 8.5, 7, 6);
  },
  "app-explorer"(g) {
    folder(g, 0, 5, 12, 10);
    g.outline();
    g.rect(12, 11, 2, 2, "k").rect(13, 12, 3, 3, "k");
    g.disc(10, 6, 4.5, "k").disc(10, 6, 3.5, "s").disc(10, 6, 2.5, "c").px(9, 5, "w");
  },
  "app-jotter"(g) {
    g.rect(2, 2, 11, 13, "w");
    for (let y = 5; y < 15; y += 2) g.hline(3, 12, y, "c");
    g.vline(4, 3, 14, "x").rect(2, 1, 11, 2, "B");
    g.outline();
    for (let x = 3; x < 13; x += 2) g.px(x, 0, "k");
    g.line(8, 13, 15, 6, "Y").line(8, 14, 15, 7, "k").line(7, 13, 14, 6, "k").px(7, 14, "k");
  },
  "app-doodle"(g) {
    g.ball(7, 9, 7, ["U", "a", "a", "h"], {ry: 5.5});
    g.disc(3.5, 11.5, 1.2, ".");
    g.outline();
    g.pixels("R", [[4, 6], [5, 6]]).pixels("Y", [[7, 5], [8, 5]]).pixels("N", [[10, 6], [11, 6]]).pixels("B", [[7, 12], [8, 12]]);
    g.line(9, 11, 15, 1, "u").line(10, 11, 15, 2, "k").line(8, 10, 14, 0, "k").px(8, 12, "k").px(9, 12, "s");
  },
  "app-calc"(g) {
    g.box(2, 0, 12, 16, "s");
    g.rect(4, 2, 8, 3, "e").frame(3, 1, 10, 5, "g");
    for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) g.rect(4 + i * 3, 7 + j * 2, 2, 1, j === 0 && i === 2 ? "R" : "w");
  },
  "app-crevasse"(g) {
    g.poly([[1, 8], [4, 5], [15, 5], [12, 8]], "e").poly([[12, 8], [15, 5], [15, 13], [12, 16]], "i");
    g.rect(1, 8, 11, 8, "c").hline(2, 10, 9, "w");
    g.line(6, 8, 5, 11, "b").line(5, 11, 7, 14, "b").line(5, 11, 2, 12, "b");
    g.outline();
    g.vline(10, 0, 6, "k").poly([[11, 0], [15, 2], [11, 4]], "R");
  },
  "app-toboggan"(g) {
    g.poly([[0, 11], [16, 15], [16, 16], [0, 16]], "e").line(0, 11, 15, 15, "i");
    g.stamp(PENGUIN_SMALL.slice(0, 8), 5, 1);
    g.hline(5, 11, 5, "R");
    g.line(2, 10, 13, 13, "u").line(2, 9, 13, 12, "U").line(1, 8, 2, 10, "k").line(13, 13, 15, 10, "k");
  },
  "app-patience"(g) {
    card(g, 1, 0, 9, 13);
    g.rect(2, 1, 7, 11, "B").frame(2, 1, 7, 11, "w");
    card(g, 6, 3, 9, 13);
    g.stamp(HEART_SMALL, 8, 7);
  },
  "app-player"(g) {
    g.disc(7, 7, 6.5, "l").disc(7, 7, 2, "g").px(6, 6, "k").pixels("T", [[9, 2], [10, 3]]).pixels("x", [[2, 8], [3, 10]]);
    g.outline();
    g.stamp(NOTE_SMALL, 10, 6);
  },
  "app-control"(g) {
    g.box(0, 1, 16, 14, "s").rect(1, 2, 14, 2, "b");
    smallSlider(g, 4, 5, 13, 9);
    smallSlider(g, 8, 5, 13, 6);
    smallSlider(g, 12, 5, 13, 10);
  },
  "app-prompt"(g) {
    g.box(0, 1, 16, 14, "s").rect(1, 2, 14, 2, "b").rect(1, 5, 14, 9, "k");
    microText(g, ">", 2, 6, "s");
    g.hline(6, 8, 10, "w");
  },
  "app-navigator"(g) {
    g.ball(8, 8, 7.5, ["b", "B", "i", "c"]);
    g.poly([[3, 4], [7, 3], [7, 6], [4, 7]], "w").poly([[10, 10], [13, 9], [13, 12], [10, 13]], "e");
    g.outline();
    g.line(8, 8, 13, 3, "R").line(9, 8, 13, 4, "R").line(8, 8, 3, 13, "w").line(7, 8, 3, 12, "w").px(8, 8, "Y");
  },
  "cpl-display"(g) {
    const glass = smallMonitor(g, 0, 0, 16, 12);
    ["R", "Y", "N", "T", "B", "P", "R", "Y", "N", "T"].slice(0, glass.w).forEach((c, i) => g.vline(glass.x + i, glass.y, glass.y + glass.h - 1, c));
    g.rect(6, 12, 4, 1, "g").box(3, 13, 10, 3, "s");
  },
  "cpl-sound"(g) {
    g.box(0, 5, 4, 6, "s").poly([[3, 5], [7, 2], [7, 14], [3, 11]], "s").line(4, 5, 6, 3, "w");
    g.outline();
    g.stamp(NOTE_SMALL, 9, 3);
  },
  "cpl-datetime"(g) {
    g.rect(1, 2, 10, 11, "w").rect(1, 2, 10, 3, "R");
    g.px(3, 1, "k").px(6, 1, "k").px(9, 1, "k");
    for (let y = 6; y < 12; y += 2) for (let x = 2; x < 10; x += 2) g.px(x, y, "g");
    g.outline();
    g.disc(11, 11, 5, "k").ball(11, 11, 4, ["s", "l", "w"]).vline(11, 8, 11, "k").hline(11, 13, 11, "k");
  },
  "cpl-mouse"(g) {
    g.line(8, 4, 8, 2, "k").line(8, 2, 11, 0, "k");
    g.ball(8, 10, 5, ["s", "l", "w"], {ry: 6});
    g.hline(3, 12, 8, "g").vline(8, 4, 8, "g").rect(5, 5, 2, 3, "B");
    g.outline();
  },
  "cpl-system"(g) {
    g.box(4, 0, 9, 16, "s");
    g.rect(6, 2, 5, 2, "g").hline(7, 9, 3, "k").rect(6, 5, 5, 1, "k");
    for (let y = 8; y < 13; y += 2) g.hline(6, 10, y, "g");
    g.px(6, 14, "N");
  },
  "cpl-colors"(g) {
    g.box(0, 1, 16, 14, "s").rect(1, 2, 14, 2, "b");
    [["R", "Y", "N"], ["B", "P", "k"]].forEach((row, j) => row.forEach((c, i) => g.rect(2 + i * 4, 5 + j * 4, 4, 4, "k").rect(3 + i * 4, 6 + j * 4, 2, 2, c)));
  },
};

/** Command. The small wire waste-paper basket. */
function smallBin(g) {
  g.poly([[2, 4], [14, 4], [12, 16], [4, 16]], "s");
  for (const x of [4, 6, 8, 10, 12]) g.vline(x, 5, 14, "g");
  g.hline(3, 13, 9, "g").hline(4, 12, 13, "g");
  g.ellipse(8, 4, 6.5, 1.8, "s").ellipse(8, 4, 5, 1, "d");
  g.outline();
  return g;
}
