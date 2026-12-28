#!/usr/bin/env node
// Generates the "Comet Floe" demo cart (src/carts/comet.floe): a vertical shoot-'em-up over an ice planet. The planet
// surface is a 20 x 64 cell strip in the map that the cart scrolls; sprites below; SFX and two songs in the tracker.
import {newCart} from "../../src/machine/cart.js";
import {MAP_W} from "../../src/machine/spec.js";
import {drawTile, parsePattern, makeSfx, writeCart} from "./lib.mjs";
import {rng} from "./floe-levels.mjs";

const here = new URL(".", import.meta.url).pathname;
const cart = newCart();
cart.meta = {title: "Comet Floe", author: "Penguin Suite", description: "Shoot-'em-up: fly over an ice planet, power up and beat the frost guardians.", order: 1};

// ---- ship: 1 level, 2 banking left, 3 banking right ----
drawTile(cart, 1, `
  ...77...
  ...cc...
  ..7cc7..
  ..6cc6..
  .76cc67.
  7666666d
  76d66d67
  .5....5.`);
drawTile(cart, 2, `
  ...77...
  ...cc...
  ..7cc6..
  ..6cc6..
  .76cc6..
  766666d.
  6d66d66.
  .5...5..`);
drawTile(cart, 3, `
  ...77...
  ...cc...
  ..6cc7..
  ..6cc6..
  ..6cc67.
  .d666667
  .66d66d6
  ..5...5.`);
drawTile(cart, 4, `
  ...aa...
  ...a7...
  ...a7...
  ...aa...
  ...9a...
  ...99...
  ........
  ........`);  // player shot
// ---- foes: 16-17 swooper, 18-19 diver, 20-21 ground turret ----
drawTile(cart, 16, `
  8......8
  88.22.88
  .882288.
  ..8778..
  ..2882..
  .2.88.2.
  ........
  ........`);
drawTile(cart, 17, `
  ........
  ...22...
  8882288.
  888778.8
  ..2882..
  ..2..2..
  ........
  ........`);
drawTile(cart, 18, `
  ...33...
  ..3bb3..
  .3b77b3.
  3bb11bb3
  .3bbbb3.
  ..3..3..
  ..b..b..
  ........`);
drawTile(cart, 19, `
  ...33...
  ..3bb3..
  .3b77b3.
  3bb11bb3
  .3bbbb3.
  .3....3.
  .b....b.
  ........`);
drawTile(cart, 20, `
  .555555.
  55666655
  56622665
  56288265
  56622665
  55666655
  .555555.
  ...55...`);
drawTile(cart, 21, `
  .555555.
  55666655
  56688665
  56877865
  56688665
  55666655
  .555555.
  ...55...`);
// ---- items: 22 power, 23 shield, 24 bomb; 26 life icon, 27 bomb icon ----
drawTile(cart, 22, `
  .999999.
  9aaaaaa9
  9a777aa9
  9a7aa7a9
  9a777aa9
  9a7aaaa9
  9aaaaaa9
  .999999.`);
drawTile(cart, 23, `
  .cccccc.
  c777777c
  c7cc77cc
  c77cc77c
  ccc77c7c
  c7cc77cc
  c777777c
  .cccccc.`);
drawTile(cart, 24, `
  .888888.
  8eeeeee8
  8e77eee8
  8e7e7ee8
  8e77eee8
  8e7e7ee8
  8e77eee8
  .888888.`);
drawTile(cart, 26, `
  ...7....
  ...c....
  ..7c7...
  .76c67..
  766666d.
  .5...5..
  ........
  ........`);
drawTile(cart, 27, `
  ..8.....
  .888....
  88e88...
  .888....
  ..8.....
  ........
  ........
  ........`);
// ---- guardian, 32x32 at tile 64 ----
drawTile(cart, 64, `
  ..........dddddddddddd..........
  ........dd222222222222dd........
  ......dd2222222222222222dd......
  .....d222266666666666622222.....
  ....d22266677777777776662222....
  ...d2226677cccccccccc77662222...
  ..d22266cc777cc11cc777cc662222..
  ..d22267c77777c11c77777c762222..
  .d222267cc7117cccc7117cc7622222.
  .d222267ccc11cccccc11ccc7622222.
  d22222667cccccc88cccccc76622222d
  d222222667ccc888888ccc766222222d
  d2222222667788888888776622222222
  dd2222222666788ee88766622222222d
  .dd22222222667788776622222222dd.
  ..dd222222222666666222222222dd..
  ...dd2222222222222222222222dd...
  .d...dd22dd22222222dd22dd...d...
  dd....d22d.d222222d.d22d....dd..
  d2d...d22d..d2222d..d22d...d2d..
  d22d..d22d..d2222d..d22d..d22d..
  d222d.d88d..d2882d..d88d.d222d..
  .d222d.88....d88d....88.d222d...
  ..d22d.9......99......9.d22d....
  ...d2d.................d2d......
  ....dd.................dd.......
  ................................
  ................................
  ................................
  ................................
  ................................
  ................................`);

// ---- the ice planet: drifting floes on a dark sea, in the map ----
// The map holds a 20 x 64 cell strip that the cart scrolls and wraps. Floes are drawn with "marching squares": a grid of
// corner points is either ice or sea, and each cell's tile is picked from its four corners (16 cases, tiles 32-47), so
// the coastlines join up smoothly. Extra full-ice tiles (49-52) and sea tiles (53-54) add cracks, drifts and glints.
// (Tile 48 stays unused: serializeCart trims trailing "0" hex digits of a map row, which would cut a final tile 0x30.)
const SEA = 0, ICE_BODY = 1, ICE_RIM = 13, ICE_SHADE = 2, ICE_MARK = 5;
const MARCH = 32, ICE_DECOR = 49, SEA_DECOR = 53;
/**
 * Pure function. The pixels of one marching-squares tile: corners tl, tr, br, bl (bits 1, 2, 4, 8) are ice or sea; a
 * pixel is ice where the bilinear blend of its corners is at least one half. Ice touching sea above or to the left gets a
 * bright rim, below or to the right a dark shade, so floes look lit from the top left.
 * @param {number} mask - 0-15
 * @returns {string} 8 rows of 8 palette digits
 * @example marchTile(15).split("\n")[3] // "11111111"
 */
function marchTile(mask) {
  const [tl, tr, br, bl] = [1, 2, 4, 8].map(bit => (mask & bit ? 1 : 0));
  const ice = (x, y) => {
    const u = (x + 0.5) / 8, v = (y + 0.5) / 8;
    return (tl * (1 - u) + tr * u) * (1 - v) + (bl * (1 - u) + br * u) * v >= 0.5;
  };
  const rows = [];
  for (let y = 0; y < 8; y++) {
    let row = "";
    for (let x = 0; x < 8; x++) {
      if (!ice(x, y)) row += SEA.toString(16);
      else if (!ice(x, y - 1) || !ice(x - 1, y)) row += ICE_RIM.toString(16);
      else if (!ice(x, y + 1) || !ice(x + 1, y)) row += ICE_SHADE.toString(16);
      else row += ICE_BODY.toString(16);
    }
    rows.push(row);
  }
  return rows.join("\n");
}
for (let mask = 0; mask < 16; mask++) drawTile(cart, MARCH + mask, marchTile(mask));
drawTile(cart, ICE_DECOR, `
  11111111
  11111111
  11115111
  11151111
  11511111
  11151111
  11115511
  11111111`);  // crack
drawTile(cart, ICE_DECOR + 1, `
  11111111
  1ddd1111
  11111111
  11111111
  1111ddd1
  11111111
  11111111
  11111111`);  // snow drifts
drawTile(cart, ICE_DECOR + 2, `
  11111111
  11122111
  11211211
  12111121
  11211211
  11122111
  11111111
  11111111`);  // small crater
drawTile(cart, ICE_DECOR + 3, `
  11111111
  11111111
  11d11111
  11111111
  11111111
  11111d11
  11111111
  11111111`);  // glints
drawTile(cart, SEA_DECOR, `
  ........
  ........
  ........
  ...1....
  ..1.1...
  ...1....
  ........
  ........`);  // a small ice chunk
drawTile(cart, SEA_DECOR + 1, `
  ........
  ........
  ........
  ........
  .1......
  ........
  .....1..
  ........`);  // ripples
// Corner field: smooth seeded noise on a lattice that wraps vertically (row 64 = row 0), thresholded into ice / sea.
const random = rng(77);
const CW = 21, CH = 64, CELL = 4;  // corner grid size; noise lattice spacing in corners
const lattice = Array.from({length: CH / CELL}, () => Array.from({length: Math.ceil(CW / CELL) + 1}, () => random()));
/** Pure function. Smooth value noise at corner (x, y), wrapping vertically. @example noiseAt(0, 0) >= 0 // true */
function noiseAt(x, y) {
  const gx = x / CELL, gy = y / CELL, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
  const s = t => t * t * (3 - 2 * t);
  const at = (i, j) => lattice[((j % lattice.length) + lattice.length) % lattice.length][i];
  const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * s(fx), bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * s(fx);
  return top + (bottom - top) * s(fy);
}
const corner = Array.from({length: CH}, (_, y) => Array.from({length: CW}, (_, x) => noiseAt(x, y) + (random() - 0.5) * 0.12 > 0.56));
// Saddles (two opposite ice corners) draw as two touching tips; fill them so every coastline is one smooth line.
for (let changed = true; changed;) {
  changed = false;
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW - 1; x++) {
    const a = corner[y][x], b = corner[y][x + 1], c = corner[(y + 1) % CH][x + 1], d = corner[(y + 1) % CH][x];
    if (a === c && b === d && a !== b) { corner[y][x] = corner[y][x + 1] = corner[(y + 1) % CH][x] = corner[(y + 1) % CH][x + 1] = true; changed = true; }
  }
}
for (let y = 0; y < 64; y++) for (let x = 0; x < 20; x++) {
  const c = (cx, cy) => corner[cy % CH][cx];
  const mask = (c(x, y) ? 1 : 0) | (c(x + 1, y) ? 2 : 0) | (c(x + 1, y + 1) ? 4 : 0) | (c(x, y + 1) ? 8 : 0);
  let tile = MARCH + mask;
  const r = random();
  if (mask === 15 && r < 0.22) tile = ICE_DECOR + Math.floor(r / 0.055);
  if (mask === 0) tile = r < 0.04 ? SEA_DECOR : r < 0.1 ? SEA_DECOR + 1 : 0;  // open sea is empty map (the stars show)
  cart.map[y * MAP_W + x] = tile;
}

// ---- sound: 0 shot, 1 power-up, 2 pop, 3 bomb, 4 big boom, 5 start, 6 enemy fire, 7 guardian warning siren ----
cart.sfx[0] = makeSfx(1, ["30,2,3,3", "2c,2,2,3"]);
cart.sfx[1] = makeSfx(3, ["24,0,5,0", "28,0,5,0", "2b,0,5,0", "30,0,6,0", "34,0,6,5"]);
cart.sfx[2] = makeSfx(2, ["20,6,6,3", "1c,6,5,3", "18,6,3,5"]);
cart.sfx[3] = makeSfx(4, ["10,6,7,3", "0c,6,7,3", "0a,6,6,5", "08,6,5,5", "06,6,4,5", "04,6,3,5"]);
cart.sfx[4] = makeSfx(5, ["14,6,7,3", "10,6,7,3", "0c,6,6,5", "08,6,5,5", "06,6,4,5"]);
cart.sfx[5] = makeSfx(3, ["18,1,5,1", "24,1,5,1", "30,1,6,1", "3c,1,5,5"]);
cart.sfx[6] = makeSfx(2, ["28,4,3,3"]);
cart.sfx[7] = makeSfx(6, ["24,1,5,1", "2a,1,5,1", "24,1,5,1", "2a,1,5,1", "24,1,5,1", "2a,1,4,1", "24,1,3,1", "2a,1,2,5"]);

// ---- music: song 0 "launch" (stage), song 1 "guardian" (boss) ----
cart.instruments[0] = {name: "lead", wave: 0, attack: 0, decay: 5, sustain: 8, release: 4, volume: 9, vibrato: 2, vibratoSpeed: 10, sweep: 0};
cart.instruments[1] = {name: "bass", wave: 3, attack: 0, decay: 4, sustain: 10, release: 2, volume: 13, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[2] = {name: "arp", wave: 1, attack: 0, decay: 3, sustain: 3, release: 2, volume: 6, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[3] = {name: "kick", wave: 5, attack: 0, decay: 3, sustain: 0, release: 2, volume: 13, vibrato: 0, vibratoSpeed: 0, sweep: -8};
cart.instruments[4] = {name: "hat", wave: 6, attack: 0, decay: 1, sustain: 0, release: 1, volume: 5, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[5] = {name: "snare", wave: 6, attack: 0, decay: 3, sustain: 0, release: 3, volume: 9, vibrato: 0, vibratoSpeed: 0, sweep: 0};
const E = "... .. . ...";
/** Pure function. A pattern from per-channel "row:note[:fx]" lists; channel 4 takes drum letters k, h, s. */
function pat(lead, bass, arp, drums) {
  const rows = Array.from({length: 32}, () => [E, E, E, E]);
  const put = (ch, list, inst, vol) => list.split(/\s+/).filter(Boolean).forEach(entry => {
    const [row, note, fx = "..."] = entry.split(":");
    rows[Number(row)][ch] = `${note} ${inst} ${note === "===" ? "." : vol} ${fx}`;
  });
  put(0, lead, "00", "B"); put(1, bass, "01", "D"); put(2, arp, "02", "7");
  drums.split(/\s+/).filter(Boolean).forEach(entry => {
    const [row, kind] = entry.split(":");
    rows[Number(row)][3] = {k: "C-3 03 D ...", h: "C-7 04 5 ...", s: "C-5 05 A ..."}[kind];
  });
  return parsePattern(rows.map(r => r.join(" | ")).join("\n"));
}
const DRUMS = "0:k 2:h 4:s 6:h 8:k 10:k 12:s 14:h 16:k 18:h 20:s 22:h 24:k 26:k 28:s 29:s 30:h";
const B1 = Array.from({length: 16}, (_, i) => `${i * 2}:${["E-2", "E-3"][i % 2]}`).join(" ").replace(/16:E-2 18:E-3 20:E-2 22:E-3/, "16:C-2 18:C-3 20:C-2 22:C-3").replace(/24:E-2 26:E-3 28:E-2 30:E-3/, "24:D-2 26:D-3 28:D-2 30:D-3");
const B2 = B1.replace(/E-/g, "A-").replace(/C-2|C-3/g, m => m.replace("C", "F")).replace(/D-2|D-3/g, m => m.replace("D", "G"));
cart.patterns[0] = pat("", B1, "0:E-4:A37 8:E-4:A37 16:C-4:A47 24:D-4:A47", "0:k 8:k 16:k 24:k 28:s 30:s");
cart.patterns[1] = pat("0:E-5 2:G-5 4:B-5 6:A-5 8:G-5 10:E-5 12:D-5 14:E-5 16:C-5 18:E-5 20:G-5 22:C-6 24:B-5:V24 28:A-5 30:B-5", B1, "0:E-4:A37 8:E-4:A37 16:C-4:A47 24:D-4:A47", DRUMS);
cart.patterns[2] = pat("0:A-5 4:C-6 6:B-5 8:A-5 10:E-5 12:F-5 14:G-5 16:F-5 20:A-5 22:G-5 24:E-5:V24 28:D-5 30:E-5", B2, "0:A-4:A37 8:A-4:A37 16:F-4:A47 24:G-4:A47", DRUMS);
cart.patterns[3] = pat("0:B-5 1:C-6 2:B-5 4:G-5 8:E-5 12:G-5 14:A-5 16:B-5 20:D-6 24:E-6:V36 30:===", B1, "0:E-5:A37 16:C-5:A47 24:D-5:A47", DRUMS + " 31:s");
// guardian: tense, half-step riff
cart.patterns[4] = pat("0:E-5 3:F-5 6:E-5 8:D#5 11:E-5 14:B-4 16:C-5 19:B-4 22:A#4 24:B-4:V36", "0:E-2 2:E-2 4:F-2 6:E-2 8:E-2 10:E-2 12:F-2 14:G-2 16:E-2 18:E-2 20:F-2 22:E-2 24:D#2 26:D#2 28:E-2 30:B-1", "0:E-4:A36 8:E-4:A36 16:E-4:A36 24:D#4:A36", "0:k 2:k 4:s 6:k 8:k 10:k 12:s 14:k 16:k 18:k 20:s 22:k 24:k 26:s 28:s 30:s");
cart.patterns[5] = pat("0:G-5 2:F#5 4:G-5 6:A-5 8:B-5 12:C-6 14:B-5 16:A-5 18:G-5 20:F#5 22:E-5 24:D#5:V36", "0:E-2 2:E-2 4:F-2 6:E-2 8:G-2 10:G-2 12:A-2 14:G-2 16:E-2 18:E-2 20:F-2 22:E-2 24:B-1 26:B-1 28:D#2 30:B-1", "0:G-4:A35 8:G-4:A35 16:E-4:A37 24:B-3:A47", "0:k 2:k 4:s 6:k 8:k 10:k 12:s 14:k 16:k 18:k 20:s 22:k 24:k 26:s 28:s 30:s");
cart.songs[0] = {name: "launch", bpm: 144, order: [0, 1, 2, 1, 3], loop: 1};
cart.songs[1] = {name: "guardian", bpm: 156, order: [4, 5], loop: 0};

writeCart(cart, `${here}comet.lua`, `${here}../../src/carts/comet.floe`);
