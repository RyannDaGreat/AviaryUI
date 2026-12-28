#!/usr/bin/env node
// Generates the "Pip's Peak" demo cart (src/carts/pip.floe): a scrolling platformer. Three levels built in the map
// (level n = 128 x 16 cells from row (n - 1) * 16) with a tiny level DSL; sprites from ASCII art; SFX and a song.
import {newCart} from "../../src/machine/cart.js";
import {MAP_W} from "../../src/machine/spec.js";
import {drawTile, parsePattern, makeSfx, writeCart} from "./lib.mjs";

const here = new URL(".", import.meta.url).pathname;
const cart = newCart();
cart.meta = {title: "Pip's Peak", author: "Penguin Suite", description: "Platformer: run, jump and slide a little penguin up the mountain.", order: 3};

const ART = {
  1: `77777777
      77777777
      67676767
      55556555
      55155555
      55555515
      51555555
      55555155`,
  2: `55555155
      55155555
      55555555
      55555515
      15555555
      55551555
      55555555
      51555555`,
  3: `77777777
      7ccccccd
      7c7ccccd
      7cc7cccd
      7ccccccd
      7cccc7cd
      7ccccccd
      dddddddd`,
  4: `66666666
      65555551
      65555551
      11111111
      66661666
      55551555
      55551555
      11111111`,
  5: `77777777
      66666666
      .6.6.6.6
      ........
      ........
      ........
      ........
      ........`,
  6: `........
      ........
      ...7....
      ..76...7
      ..66..76
      .766..66
      .6666766
      66666666`,
  7: `........
      88888888
      .5....5.
      ..9999..
      .9....9.
      ..9999..
      .9....9.
      55555555`,
  8: `77777777
      7cc1cccd
      7c1ccc1d
      7cc1c1cd
      71ccc1cd
      7c1c1ccd
      7ccc1ccd
      dddddddd`,
  9: `........
      ........
      ..9999.9
      .90f9999
      .9999999
      ..9999.9
      ........
      ........`,
  14: `...3....
       ..373...
       ..333...
       .37733..
       .33333..
       3777333.
       ...4....
       ...4....`,
  15: `........
       ........
       ........
       ..7777..
       .773337.
       73333337
       33b3333b
       ........`,
  16: `..1111..
       .117711.
       .171171.
       .179971.
       11777711
       11777711
       .177771.
       ..9..9..`,
  17: `..1111..
       .111771.
       .111171.
       .117797.
       1177771.
       1177771.
       .17777..
       .9...9..`,
  18: `..1111..
       .111771.
       .111171.
       .117797.
       .177771.
       11777711
       .17777..
       ...99...`,
  19: `1.1111.1
       1111771.
       .111171.
       .117797.
       .177771.
       .177771.
       ..7777..
       ..9..9..`,
  20: `..1111..
       .111771.
       .111171.
       1117797.
       1177771.
       .177771.
       .17777.1
       .9....9.`,
  21: `........
       ........
       ...1111.
       .1111771
       11777797
       11777771
       .9977771
       ........`,
  22: `..1111..
       .1.11.1.
       .171171.
       .179971.
       11777711
       .177771.
       ..7777..
       .9....9.`,
  23: `1......1
       11111111
       .171171.
       .179971.
       .177771.
       .177771.
       .177771.
       ..9..9..`,
  24: `........
       8......8
       88.00.88
       .888888.
       88877888
       .888888.
       8.8..8.8
       ........`,
  25: `........
       ........
       8.8008.8
       88888888
       .887788.
       .888888.
       .8.88.8.
       ........`,
  26: `.4......
       .48.....
       .488....
       .4......
       .4......
       .4......
       .4......
       5555....`,
  27: `.4bbbb..
       .4bbbbb.
       .4bbbb..
       .4......
       .4......
       .4......
       .4......
       5555....`,
  29: `55555155
       55155555
       51555555
       55555515
       15551555
       65656565
       .6.66.6.
       .6..6...`,
  30: `.6....6.
       .6....6.
       .7...67.
       .....7..
       ........
       ........
       ........
       ........`,
  28: `..7777..
       .766667.
       76777767
       67777776
       67700776
       67700776
       66600666
       ........`,
};
// Pip (tiles 16-23) is black and white: his black is colour 0 and his background is peach (15), and pip.lua draws him
// with palt(0, false) palt(15, true). With the usual colour 0 background his navy back vanished against the night sky.
const PIP_FIRST = 16, PIP_LAST = 23, PIP_BACKGROUND = 15;
for (const [tile, art] of Object.entries(ART)) {
  const n = Number(tile), rows = art.replace(/^ +/gm, "");
  if (n >= PIP_FIRST && n <= PIP_LAST) drawTile(cart, n, rows.replace(/1/g, "0"), PIP_BACKGROUND);
  else drawTile(cart, n, rows);
}
for (const [marker, from] of [[10, 24], [11, 26], [12, 28], [13, 16]]) drawTile(cart, marker, ART[from].replace(/^ +/gm, ""));
// flags: 0 solid, 1 ice, 2 ledge, 3 spikes, 4 spring, 5 crumbles
const F = {1: 1, 2: 1, 3: 1 | 2, 4: 1, 5: 4, 6: 8, 7: 1 | 16, 8: 1 | 2 | 32, 29: 1};
for (const [tile, bits] of Object.entries(F)) cart.flags[tile] = bits;

// ---- levels: a tiny DSL ----
// Jump reach with the physics in pip.lua (JUMP -3.3, gravity 0.16 while A is held and rising, else 0.3, run 1.5 px/frame):
// about 4 tiles up and 6 tiles across at a run (dash, B: about 9). Gaps here are at most 5 tiles where dashing is not
// needed; every level is checked finishable without dashing by a search bot (agents/.scratchpad/console/qa/pip_solve.mjs).
const LW = 128, LH = 16;
const T = {"#": 1, r: 2, I: 3, "=": 4, "-": 5, "^": 6, S: 7, C: 8, f: 9, c: 10, F: 11, G: 12, P: 13, t: 14, b: 15, R: 29, v: 30};
/** Pure function. A level from DSL commands; returns rows of tile numbers.
 * Commands: ["ground", x0, x1, height, top = "#"] fills columns from the bottom; ["row", x, y, n, ch] n cells to the
 * right; ["at", ch, x, y, x, y, ...] single cells. y counts from the top (0-15); a thing standing on ground of height h is at y = 15 - h. */
function level(commands) {
  const g = Array.from({length: LH}, () => new Array(LW).fill(0));
  const put = (x, y, ch) => { if (x >= 0 && x < LW && y >= 0 && y < LH) g[y][x] = T[ch]; };
  for (const [cmd, ...a] of commands) {
    if (cmd === "ground") { const [x0, x1, h, top = "#"] = a; for (let x = x0; x <= x1; x++) for (let y = LH - h; y < LH; y++) g[y][x] = y === LH - h ? T[top] : 2; }
    else if (cmd === "row") { const [x, y, n, ch] = a; for (let i = 0; i < n; i++) put(x + i, y, ch); }
    else if (cmd === "at") { const [ch, ...cells] = a; for (let i = 0; i < cells.length; i += 2) put(cells[i], cells[i + 1], ch); }
    else throw new Error(`level DSL: unknown command ${cmd}`);
  }
  return g;
}
// 1 snowy start: steps, a spiked dip, a spring to a bonus ledge, a crumbling bridge and a ledge staircase over a pit
const L1 = level([
  ["ground", 0, 18, 2], ["at", "P", 2, 13], ["at", "t", 4, 13, 12, 13], ["row", 6, 13, 3, "f"], ["row", 14, 10, 2, "f"],
  ["ground", 19, 24, 3], ["row", 21, 9, 3, "="], ["row", 21, 8, 3, "f"],
  ["ground", 28, 40, 2], ["at", "c", 35, 13], ["row", 30, 10, 5, "-"], ["row", 30, 9, 5, "f"], ["at", "b", 39, 13],
  ["ground", 41, 44, 1], ["row", 41, 14, 4, "^"], ["row", 41, 10, 4, "f"],
  ["ground", 45, 60, 3], ["at", "F", 47, 12], ["at", "t", 50, 12], ["at", "S", 56, 12], ["row", 57, 5, 6, "="], ["row", 57, 4, 6, "f"],
  ["row", 61, 13, 6, "C"], ["row", 61, 11, 6, "f"],
  ["ground", 67, 80, 3], ["at", "c", 72, 12, 77, 12], ["at", "b", 69, 12],
  ["row", 82, 10, 3, "-"], ["row", 87, 8, 3, "-"], ["row", 82, 9, 3, "f"], ["row", 87, 7, 3, "f"],
  ["ground", 93, 127, 3], ["at", "c", 100, 12, 112, 12], ["row", 104, 9, 4, "="], ["row", 104, 8, 4, "f"],
  ["at", "t", 96, 12, 109, 12, 117, 12, 120, 12], ["at", "b", 114, 12], ["at", "G", 123, 12],
]);
// 2 ice caves: slippery floors, a long crumbling bridge, a spring up to a fish stash, ledges over a bed of spikes
const L2 = level([
  ["row", 0, 0, 128, "r"], ["row", 0, 1, 128, "R"], ["at", "v", 9, 2, 23, 2, 44, 2, 58, 2, 75, 2, 89, 2, 99, 2, 117, 2],
  ["ground", 0, 14, 3], ["at", "P", 2, 12], ["at", "b", 8, 12],
  ["ground", 15, 34, 3, "I"], ["row", 18, 12, 4, "f"], ["at", "c", 26, 12],
  ["ground", 39, 48, 3], ["at", "F", 40, 12], ["row", 35, 9, 4, "f"],
  ["row", 49, 13, 8, "C"], ["row", 49, 11, 8, "f"],
  ["ground", 57, 70, 2], ["row", 61, 13, 3, "^"], ["row", 61, 10, 3, "f"], ["at", "S", 67, 13], ["row", 64, 6, 6, "="], ["row", 64, 5, 6, "f"],
  ["ground", 71, 84, 2, "I"], ["at", "c", 78, 13],
  ["ground", 85, 104, 1], ["row", 85, 14, 20, "^"],
  ["row", 86, 11, 3, "-"], ["row", 91, 9, 3, "-"], ["row", 96, 7, 3, "-"], ["row", 101, 10, 3, "-"],
  ["row", 86, 10, 3, "f"], ["row", 91, 8, 3, "f"], ["row", 96, 6, 3, "f"],
  ["ground", 105, 127, 3], ["at", "c", 112, 12], ["at", "b", 109, 12, 119, 12], ["at", "G", 124, 12],
]);
// 3 the summit: stairs up, a spring to the high ice, a long drop, crumbling steps and a last ledge run
const L3 = level([
  ["ground", 0, 12, 2], ["at", "P", 2, 13], ["at", "t", 6, 13, 10, 13],
  ["row", 14, 11, 3, "="], ["row", 19, 9, 3, "="], ["row", 24, 7, 3, "="],
  ["row", 14, 10, 3, "f"], ["row", 19, 8, 3, "f"], ["row", 24, 6, 3, "f"],
  ["ground", 29, 45, 8], ["at", "c", 36, 7], ["at", "S", 44, 7], ["at", "t", 31, 7],
  ["row", 48, 3, 8, "I"], ["row", 49, 2, 6, "f"],
  ["ground", 56, 80, 4], ["at", "F", 57, 11], ["at", "c", 64, 11, 75, 11], ["row", 60, 8, 3, "-"], ["row", 60, 7, 3, "f"], ["row", 69, 11, 2, "^"],
  ["row", 81, 12, 6, "C"], ["row", 81, 10, 6, "f"],
  ["ground", 87, 100, 6], ["at", "F", 89, 9], ["row", 95, 9, 2, "^"], ["at", "c", 92, 9],
  ["row", 103, 9, 2, "="], ["row", 108, 7, 2, "="], ["row", 113, 9, 2, "="],
  ["row", 103, 8, 2, "f"], ["row", 108, 6, 2, "f"], ["row", 113, 8, 2, "f"],
  ["ground", 116, 127, 5], ["at", "G", 124, 10], ["at", "t", 118, 10, 121, 10],
]);
[L1, L2, L3].forEach((rows, n) => rows.forEach((row, y) => row.forEach((tile, x) => { cart.map[(n * LH + y) * MAP_W + x] = tile; })));

// ---- sound: 0 jump, 1 fish, 2 stomp, 3 hurt, 4 spring, 5 thud, 6 flag / start, 7 goal fanfare ----
cart.sfx[0] = makeSfx(2, ["1c,1,5,1", "24,1,4,1", "2b,1,2,5"]);
cart.sfx[1] = makeSfx(2, ["34,7,5,0", "3b,7,5,5"]);
cart.sfx[2] = makeSfx(2, ["18,0,6,3", "10,6,4,5"]);
cart.sfx[3] = makeSfx(4, ["24,0,6,3", "20,0,6,3", "1c,0,5,3", "18,0,4,5"]);
cart.sfx[4] = makeSfx(2, ["18,3,6,1", "24,3,6,1", "30,3,5,1", "3c,3,3,5"]);
cart.sfx[5] = makeSfx(2, ["0c,6,3,5"]);
cart.sfx[6] = makeSfx(4, ["24,0,5,0", "2b,0,5,0", "30,0,6,5"]);
cart.sfx[7] = makeSfx(6, ["24,0,6,0", "28,0,6,0", "2b,0,6,0", "30,0,7,0", "2b,0,5,0", "30,0,7,0", "34,0,7,2", "34,0,5,5"]);

// ---- music: a bouncy tune in F major ----
cart.instruments[0] = {name: "lead", wave: 1, attack: 0, decay: 4, sustain: 7, release: 3, volume: 9, vibrato: 1, vibratoSpeed: 9, sweep: 0};
cart.instruments[1] = {name: "bass", wave: 3, attack: 0, decay: 3, sustain: 8, release: 2, volume: 13, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[2] = {name: "bell", wave: 7, attack: 0, decay: 6, sustain: 0, release: 6, volume: 7, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[3] = {name: "kick", wave: 5, attack: 0, decay: 3, sustain: 0, release: 2, volume: 12, vibrato: 0, vibratoSpeed: 0, sweep: -8};
cart.instruments[4] = {name: "hat", wave: 6, attack: 0, decay: 1, sustain: 0, release: 1, volume: 4, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[5] = {name: "snare", wave: 6, attack: 0, decay: 2, sustain: 0, release: 2, volume: 8, vibrato: 0, vibratoSpeed: 0, sweep: 0};
const E = "... .. . ...";
/** Pure function. A pattern from per-channel "row:note[:fx]" lists; channel 4 takes drum letters k, h, s. */
function pat(lead, bass, bell, drums) {
  const rows = Array.from({length: 32}, () => [E, E, E, E]);
  const put = (ch, list, inst, vol) => list.split(/\s+/).filter(Boolean).forEach(entry => {
    const [row, note, fx = "..."] = entry.split(":");
    rows[Number(row)][ch] = `${note} ${inst} ${note === "===" ? "." : vol} ${fx}`;
  });
  put(0, lead, "00", "A"); put(1, bass, "01", "D"); put(2, bell, "02", "8");
  drums.split(/\s+/).filter(Boolean).forEach(entry => {
    const [row, kind] = entry.split(":");
    rows[Number(row)][3] = {k: "C-3 03 C ...", h: "C-7 04 5 ...", s: "C-5 05 9 ..."}[kind];
  });
  return parsePattern(rows.map(r => r.join(" | ")).join("\n"));
}
const D = "0:k 2:h 4:s 6:h 8:k 10:h 12:s 14:h 16:k 18:h 20:s 22:h 24:k 26:k 28:s 30:h";
const BASS1 = "0:F-2 4:C-3 8:F-2 12:C-3 16:A#1 20:F-2 24:C-2 28:G-2";
const BASS2 = "0:D-2 4:A-2 8:D-2 12:A-2 16:A#1 20:F-2 24:C-2 26:D-2 28:E-2 30:C-2";
cart.patterns[0] = pat("0:F-5 2:A-5 4:C-6 6:A-5 8:G-5 10:F-5 12:G-5 14:A-5 16:A#5 18:A-5 20:G-5 22:F-5 24:E-5 26:F-5 28:G-5", BASS1, "0:F-4 8:A-4 16:A#4 24:C-5", D);
cart.patterns[1] = pat("0:A-5 2:C-6 4:D-6 6:C-6 8:A-5 12:F-5 16:G-5 18:A-5 20:A#5 22:A-5 24:G-5:V24 30:E-5", BASS2, "0:D-5 8:F-5 16:D-5 24:C-5", D);
cart.patterns[2] = pat("0:F-5 1:G-5 2:A-5 4:F-5 6:C-5 8:F-5 10:A-5 12:C-6 16:D-6 18:C-6 20:A#5 22:A-5 24:G-5 26:E-5 28:F-5:V24", BASS1, "0:C-5 8:F-5 16:F-5 24:E-5", D + " 31:s");
cart.songs[0] = {name: "pip's theme", bpm: 132, order: [0, 1, 0, 2], loop: 0};

writeCart(cart, `${here}pip.lua`, `${here}../../src/carts/pip.floe`);
