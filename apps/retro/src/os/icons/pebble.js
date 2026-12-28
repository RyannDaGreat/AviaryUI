/*
  Pebble System 7 icons: the ones the classic-Mac style draws differently from Floe (folder = tabbed lavender folder,
  drive = flat grey box, bin = a can with a lid, computer = a compact all-in-one). Every other name uses the Floe art.
  Style: soft platinum greys and lavender, thin black outlines, light from the top left, no heavy bevels.
*/
import {folder, openFolder} from "./parts.js";
import {FLOE_32} from "./floe.js";
import {FLOE_16} from "./floe16.js";

const PEBBLE_FOLDER = {light: "w", body: "v", shade: "V", dark: "q"};

/** Pure function. A Floe builder redrawn with Pebble's lavender folder colours in place of the manila ones. */
function lavender(builder) {
  return g => { builder(g); g.recolor("j", "v").recolor("z", "V").recolor("h", "w").recolor("y", "q"); };
}

/** Command. A trash can: ribbed body tapering slightly, lid with a handle; `full` shows paper and the lid askew. */
function trashCan(g, s, full) {
  const k = s / 32, r = v => Math.round(v * k), top = r(10);
  g.poly([[r(6), top], [r(26), top], [r(25), r(31)], [r(7), r(31)]], "m");
  for (let x = r(9); x < r(24); x += Math.max(2, r(4))) g.vline(x, top + 1, r(29), "s").vline(x + 1, top + 1, r(29), "g");
  g.vline(r(7), top, r(29), "w");
  if (full) {
    g.poly([[r(8), r(4)], [r(15), r(2)], [r(17), top], [r(9), top]], "w").poly([[r(17), r(3)], [r(24), r(5)], [r(23), top], [r(15), top]], "e");
    g.outline();
    const lid = [[r(3), r(9)], [r(26), r(1)], [r(28), r(4)], [r(5), r(12)]];
    g.poly(lid, "s").line(r(3), r(9), r(26), r(1), "w");
    g.line(r(3), r(9), r(26), r(1), "k").line(r(26), r(1), r(28), r(4), "k").line(r(28), r(4), r(5), r(12), "k").line(r(5), r(12), r(3), r(9), "k");
    return g;
  }
  g.outline();
  const lidY = r(6), lidL = r(4), lidW = r(24), lidH = Math.max(2, r(4)), knobH = Math.max(2, r(3));
  g.rect(lidL, lidY, lidW, lidH, "s").hline(lidL, lidL + lidW - 1, lidY, "w").frame(lidL, lidY, lidW, lidH, "k");
  g.rect(r(12), lidY - knobH, r(8), knobH + 1, "s").frame(r(12), lidY - knobH, r(8), knobH + 1, "k");
  return g;
}

export const PEBBLE_32 = {
  control: lavender(FLOE_32.control),
  "app-explorer": lavender(FLOE_32["app-explorer"]),
  folder(g) {
    folder(g, 2, 6, 28, 21, PEBBLE_FOLDER);
    g.outline();
  },
  "folder-open"(g) {
    openFolder(g, 1, 5, 30, 22, PEBBLE_FOLDER);
    g.outline();
  },
  drive(g) {
    g.rect(2, 12, 28, 12, "m").hline(3, 28, 13, "w").vline(3, 13, 22, "w").hline(3, 28, 22, "s").vline(28, 13, 22, "s");
    g.hline(2, 29, 11, "l").hline(3, 28, 10, "l");
    g.hline(5, 9, 20, "k").px(26, 20, "N");
    g.outline();
  },
  "bin-empty"(g) { trashCan(g, 32, false); },
  "bin-full"(g) { trashCan(g, 32, true); },
  computer(g) {
    g.box(7, 1, 18, 26, "m", {light: "w", shade: "s"});
    g.bevel(9, 3, 14, 12, "s", "w").rect(10, 4, 12, 10, "k").rect(11, 5, 10, 8, "w");
    g.hline(11, 20, 5, "l").pixels("k", [[12, 5], [14, 5], [16, 5]]).hline(11, 20, 6, "k");
    g.rect(13, 8, 7, 4, "w").frame(13, 8, 7, 4, "k").hline(14, 18, 9, "g").rect(11, 8, 1, 1, "V").rect(11, 10, 1, 1, "V");
    g.hline(16, 22, 19, "k").hline(16, 22, 20, "w");
    g.rect(10, 22, 3, 1, "V");
    g.rect(8, 27, 16, 3, "s").frame(8, 27, 16, 3, "k").hline(9, 22, 27, "l");
  },
};

export const PEBBLE_16 = {
  control: lavender(FLOE_16.control),
  "app-explorer": lavender(FLOE_16["app-explorer"]),
  folder(g) {
    folder(g, 1, 2, 14, 12, PEBBLE_FOLDER);
    g.outline();
  },
  "folder-open"(g) {
    openFolder(g, 0, 2, 16, 12, PEBBLE_FOLDER, {paper: false});
    g.rect(3, 4, 8, 3, "w");
    g.poly([[2, 7], [16, 7], [14, 14], [0, 14]], "v").line(2, 7, 15, 7, "w").line(2, 7, 0, 13, "q");
    g.outline();
  },
  drive(g) {
    g.rect(1, 6, 14, 6, "m").hline(1, 14, 6, "w").hline(2, 13, 5, "l").hline(3, 5, 10, "k").px(12, 10, "N");
    g.outline();
  },
  "bin-empty"(g) { trashCan(g, 16, false); },
  "bin-full"(g) {
    g.poly([[3, 6], [13, 6], [12, 16], [4, 16]], "m");
    for (const x of [6, 8, 10]) g.vline(x, 7, 14, "g");
    g.vline(4, 6, 14, "w").rect(4, 3, 4, 3, "w").rect(8, 4, 3, 2, "e").px(5, 4, "s");
    g.outline();
    g.line(1, 6, 13, 2, "s").line(1, 5, 13, 1, "k").line(1, 7, 14, 3, "k").px(14, 2, "k").px(1, 6, "k");
  },
  computer(g) {
    g.rect(3, 0, 10, 14, "m").hline(4, 11, 1, "w").vline(4, 1, 12, "w");
    g.rect(5, 2, 6, 6, "k").rect(6, 3, 4, 4, "w").hline(6, 9, 3, "g").rect(7, 5, 2, 1, "V");
    g.hline(8, 11, 10, "k");
    g.outline();
    g.rect(4, 14, 8, 2, "s").frame(4, 14, 8, 2, "k");
  },
};
