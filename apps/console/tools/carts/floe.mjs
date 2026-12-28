#!/usr/bin/env node
// Generates the "Floe Slide" demo cart (src/carts/floe.floe): ice-sliding puzzle. Art, solver-checked levels in the map
// (level i at map cell ((i % 6) * 20, floor(i / 6) * 14)), sound effects and a tracker song. Lua: floe.lua.
import {newCart} from "../../src/machine/cart.js";
import {T, W, H} from "./floe-rules.mjs";
import {makeLevels} from "./floe-levels.mjs";
import {drawTile, parsePattern, makeSfx, writeCart} from "./lib.mjs";

const here = new URL(".", import.meta.url).pathname;
const cart = newCart();
cart.meta = {title: "Floe Slide", author: "Penguin Suite", description: "Puzzle: slide the penguin across the ice, collect every fish, reach the igloo.", order: 2};

// ---- tiles 1-15: the level pieces (tile number = map value; flags say what each one does) ----
const ICE = "6", BG = 6;
drawTile(cart, T.ICE, `
  66666666
  66666666
  66c66666
  66666666
  66666666
  666666c6
  66667666
  66666666`);
drawTile(cart, T.SNOW, `
  77777777
  77767777
  77777767
  76777777
  77777777
  77776777
  67777777
  77777767`);
drawTile(cart, T.ROCK, `
  66555566
  65766556
  57755555
  57555551
  55555551
  55555511
  65511116
  66111166`);
drawTile(cart, T.WATER, `
  11111111
  11111111
  11cc1111
  1c11c111
  11111111
  11111111
  111111cc
  11111111`);
drawTile(cart, T.FISH, `
  ........
  ........
  ..9999.9
  .90f9999
  .9999999
  ..9999.9
  ........
  ........`, BG);
drawTile(cart, T.EXIT, `
  77777777
  77666677
  76777767
  67777776
  67700776
  67700776
  66600666
  77777777`);
drawTile(cart, T.SPAWN, `
  66666666
  66d66d66
  6d6666d6
  66666666
  66666666
  6d6666d6
  66d66d66
  66666666`);
drawTile(cart, T.CRACK, `
  66666666
  66615666
  66651666
  66615566
  65516666
  66665166
  66666516
  66666666`);
drawTile(cart, T.BLOCK, `
  77777771
  7cccccc1
  7c7cccc1
  7cc7ccc1
  7cccccc1
  7cccc7c1
  7cccccc1
  11111111`);
drawTile(cart, 10, `
  11111111
  11111111
  1111cc11
  111c11c1
  11111111
  11111111
  cc111111
  11111111`);  // water, second frame (the cart alternates 4 and 10)
drawTile(cart, 12, `
  66666666
  66666666
  66666666
  66666666
  66666666
  66666666
  66666666
  66666666`);  // plain ice: the cart mixes it with tile 1 so the floor has no visible grid
drawTile(cart, 11, `
  77777777
  77666677
  76777767
  67777776
  67cc7776
  67cc7776
  666cc666
  77777777`);  // locked igloo: ice in the door until every fish is taken
// ---- penguin: 16 front, 17 front step, 18 side, 19 side slide, 20 back, 21 back step, 22 splash, 23 cheer ----
drawTile(cart, 16, `
  ..1111..
  .117711.
  .171171.
  .179971.
  11777711
  11777711
  .177771.
  ..9..9..`);
drawTile(cart, 17, `
  ..1111..
  .117711.
  .171171.
  .179971.
  11777711
  1.7777.1
  .177771.
  ...99...`);
drawTile(cart, 18, `
  ..1111..
  .111171.
  .111109.
  .11177..
  .11777..
  111777..
  .11777..
  ..99....`);
drawTile(cart, 19, `
  ........
  ..1111..
  .111171.
  .111109.
  111177..
  111777..
  .11777..
  ..999...`);
drawTile(cart, 20, `
  ..1111..
  .115511.
  .151151.
  .111111.
  11555511
  11155111
  .111111.
  ..9..9..`);
drawTile(cart, 21, `
  ..1111..
  .115511.
  .151151.
  .111111.
  11555511
  1.1551.1
  .111111.
  ...99...`);
drawTile(cart, 22, `
  ........
  ...c....
  .c.7..c.
  ..c7c...
  .c777c..
  c77777c.
  .c777c..
  ..ccc...`, 0);
drawTile(cart, 23, `
  1......1
  11111111
  .171171.
  .179971.
  .177771.
  .177771.
  .177771.
  ..9..9..`);
// ---- 24-27: decoration: star sparkle frames, snowflake, fish icon for the HUD ----
drawTile(cart, 24, `
  ........
  ........
  ...7....
  ..777...
  ...7....
  ........
  ........
  ........`);
drawTile(cart, 25, `
  ........
  ...7....
  ...7....
  .77777..
  ...7....
  ...7....
  ........
  ........`);
drawTile(cart, 26, `
  ........
  .7.7.7..
  ..777...
  .77777..
  ..777...
  .7.7.7..
  ........
  ........`);
drawTile(cart, 27, `
  ........
  ........
  .9999.9.
  9099999.
  999999..
  .9999.9.
  ........
  ........`);
// ---- 32-35 (2x2 tiles): the big title penguin, drawn 16x16 and stretched by sspr ----
drawTile(cart, 32, `
  .....111111.....
  ....11111111....
  ...1111111111...
  ...1177117711...
  ..117777777711..
  ..117117117711..
  ..117777777711..
  ..117779977711..
  .1117799997111..
  .11177777777111.
  111177777777111.
  11.1777777771.11
  1..1777777771..1
  ...1177777711...
  ....11777711....
  ....999..999....`);

// flags: 0 solid, 1 stops on, 2 drowns, 3 fish, 4 exit, 5 cracks, 6 pushable, 7 spawn (fget teaches the rules)
const FLAGS = {[T.ROCK]: 1, [T.SNOW]: 2, [T.WATER]: 4, 10: 4, [T.FISH]: 8, [T.EXIT]: 16, 11: 16, [T.CRACK]: 32, [T.BLOCK]: 64, [T.SPAWN]: 128};
for (const [tile, bits] of Object.entries(FLAGS)) cart.flags[tile] = bits;

// ---- levels into the map ----
const levels = makeLevels();
levels.forEach(({grid}, i) => {
  const cx = (i % 6) * W, cy = Math.floor(i / 6) * H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) cart.map[(cy + y) * 128 + cx + x] = grid[y * W + x];
});
const pars = levels.map(level => level.par);
const names = levels.map(level => `"${level.spec.name}"`);

// ---- sound: 0 slide, 1 bump, 2 fish, 3 splash, 4 win jingle, 5 push, 6 menu move, 7 crack, 8 undo ----
cart.sfx[0] = makeSfx(2, ["30,6,2,5", "2c,6,2,5", "28,6,1,5", "24,6,1,5"]);
cart.sfx[1] = makeSfx(3, ["0c,3,6,3", "08,3,4,3"]);
cart.sfx[2] = makeSfx(3, ["30,7,6,0", "34,7,6,0", "37,7,6,0", "3c,7,5,5"]);
cart.sfx[3] = makeSfx(4, ["20,6,7,3", "1c,6,6,3", "18,6,5,5", "14,6,4,5", "10,6,3,5"]);
cart.sfx[4] = makeSfx(6, ["24,7,6,0", "28,7,6,0", "2b,7,6,0", "30,7,7,7", "2b,7,5,0", "30,7,7,0", "34,7,7,7", "34,7,4,5"]);
cart.sfx[5] = makeSfx(3, ["10,4,6,3", "0c,6,5,5", "0a,6,3,5"]);
cart.sfx[6] = makeSfx(2, ["30,3,4,5"]);
cart.sfx[7] = makeSfx(2, ["38,6,5,3", "34,6,3,5"]);
cart.sfx[8] = makeSfx(2, ["28,3,4,1", "24,3,4,1"]);

// ---- music: a calm waltz-like loop in A minor; instruments 0 bell lead, 1 soft bass, 2 pad, 3 noise hat ----
cart.instruments[0] = {name: "bell", wave: 7, attack: 0, decay: 7, sustain: 2, release: 7, volume: 10, vibrato: 1, vibratoSpeed: 6, sweep: 0};
cart.instruments[1] = {name: "bass", wave: 3, attack: 0, decay: 5, sustain: 9, release: 4, volume: 13, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[2] = {name: "pad", wave: 5, attack: 6, decay: 6, sustain: 8, release: 9, volume: 7, vibrato: 2, vibratoSpeed: 4, sweep: 0};
cart.instruments[3] = {name: "hat", wave: 6, attack: 0, decay: 2, sustain: 0, release: 1, volume: 5, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[4] = {name: "glock", wave: 5, attack: 0, decay: 5, sustain: 0, release: 5, volume: 9, vibrato: 0, vibratoSpeed: 0, sweep: 0};

/** Pure function. A 32-row pattern from per-channel note lists: "row:note" entries, e.g. "0:A-4 4:C-5". */
function pat(lead, bass, pad, hat, leadInst = 0) {
  const rows = Array.from({length: 32}, () => ["... .. . ...", "... .. . ...", "... .. . ...", "... .. . ..."]);
  const put = (channel, list, inst, vol) => list.split(/\s+/).filter(Boolean).forEach(entry => {
    const [row, note, fx = "..."] = entry.split(":");
    rows[Number(row)][channel] = `${note} ${inst} ${note === "===" ? "." : vol} ${fx}`;
  });
  put(0, lead, `0${leadInst}`, "C"); put(1, bass, "01", "E"); put(2, pad, "02", "9"); put(3, hat, "03", "6");
  return parsePattern(rows.map(row => row.join(" | ")).join("\n"));
}
const HAT = "2:C-7 6:C-7 10:C-7 14:C-7 18:C-7 22:C-7 26:C-7 30:C-7";
cart.patterns[0] = pat("", "0:A-2 8:A-2 16:F-2 24:G-2", "0:A-4 16:F-4 24:G-4", "");
cart.patterns[1] = pat("0:E-5 4:C-5 6:D-5 8:E-5 12:A-4 16:F-5 20:E-5 22:D-5 24:C-5 28:D-5", "0:A-2 8:A-2 16:F-2 24:G-2", "0:C-4 16:A-3 24:B-3", HAT);
cart.patterns[2] = pat("0:E-5 4:G-5 6:A-5 8:G-5 12:E-5 16:D-5 20:C-5 22:D-5 24:E-5:V24", "0:C-3 8:C-3 16:G-2 24:E-2", "0:E-4 16:D-4 24:B-3", HAT);
cart.patterns[3] = pat("0:A-5 2:E-5 4:C-5 6:E-5 8:A-5 10:E-5 12:C-5 14:E-5 16:G-5 18:D-5 20:B-4 22:D-5 24:A-5:A47 28:===", "0:F-2 8:F-2 16:G-2 24:A-2", "0:A-3 16:B-3 24:C-4", HAT, 4);
cart.songs[0] = {name: "drift", bpm: 92, order: [0, 1, 2, 1, 3], loop: 1};

writeCart(cart, `${here}floe.lua`, `${here}../../src/carts/floe.floe`);
console.log(`pars: {${pars.join(", ")}}  names: {${names.join(", ")}}`);
