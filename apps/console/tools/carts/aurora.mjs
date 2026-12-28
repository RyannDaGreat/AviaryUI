#!/usr/bin/env node
// Generates the "Aurora Loops" demo cart (src/carts/aurora.floe): a 16-step loop sequencer under the northern lights.
// Sprites: row icons, a conductor penguin, horizon tiles; the map holds the snowy horizon (20 x 2 cells at the map's
// top-left); the tracker holds the title theme (song 0); SFX 0-1 are the toy's drums; instruments 0-3 are its voices.
import {newCart} from "../../src/machine/cart.js";
import {MAP_W} from "../../src/machine/spec.js";
import {drawTile, drawMap, parsePattern, makeSfx, writeCart} from "./lib.mjs";

const here = new URL(".", import.meta.url).pathname;
const cart = newCart();
cart.meta = {title: "Aurora Loops", author: "Penguin Suite", description: "Music toy: paint a 16-step loop and watch the northern lights dance to it.", order: 5};

// ---- row icons: 1 kick drum, 2 hi-hat, 3 note gem (white, tinted per voice with pal) ----
drawTile(cart, 1, `
  ........
  .555555.
  56666665
  57777775
  56666665
  56666665
  .555555.
  .5....5.`);
drawTile(cart, 2, `
  ...5....
  .666666.
  ...5....
  ...5....
  .666666.
  ...5....
  ...5....
  ..555...`);
drawTile(cart, 3, `
  ........
  ...7....
  ..777...
  .77777..
  ..777...
  ...7....
  ........
  ........`);
// ---- the conductor penguin, 16-17 (baton up / down); aurora.lua outlines him so his navy back shows on the night sky ----
drawTile(cart, 16, `
  ......7.
  ..111.7.
  .11111a.
  .171711.
  1177771.
  .17777..
  .17777..
  ..9..9..`);
drawTile(cart, 17, `
  ........
  ..111...
  .11111..
  .171711.
  1177771a
  .177771.
  .17777..
  ..9..9..`);
// ---- horizon: 33 snow, 34 slope up, 35 slope down, 36 pine, 37 snow with drifts, 38 igloo. (Not 32: serializeCart
// trims trailing "0" hex digits of a map row, which would cut a final tile 0x20 from the row.) ----
drawTile(cart, 33, `
  77777777
  76777777
  77777677
  77777777
  66777777
  77777767
  77767777
  66666666`);
drawTile(cart, 34, `
  .......7
  ......77
  .....777
  ....7777
  ...77777
  ..777767
  .7777777
  77677777`);
drawTile(cart, 35, `
  7.......
  77......
  777.....
  7777....
  77677...
  777777..
  7777777.
  77777767`);
drawTile(cart, 36, `
  ...3....
  ..373...
  ..333...
  .37333..
  .33333..
  3733373.
  ...4....
  77747777`);
drawTile(cart, 37, `
  ........
  ........
  ........
  ........
  ...777..
  .776677.
  77777777
  77777777`);
drawTile(cart, 38, `
  ..7777..
  .766667.
  76777767
  67777776
  67711776
  67711776
  66611666
  77777777`);
drawMap(cart, 0, 0, [
  "..36..3/\\...7.36.3/\\",
  "PPPPPPPPPPPPPPPPPPPP",
], {".": 0, "/": 34, "\\": 35, "3": 36, "6": 37, "7": 38, "P": 33});

// ---- the toy's drums: SFX 0 kick, 1 hat ----
cart.sfx[0] = makeSfx(3, ["1c,5,7,3", "10,5,5,3"]);
cart.sfx[1] = makeSfx(2, ["3c,6,5,0", "3c,6,3,5"]);

// ---- voices 0-3 (the toy's instruments) and 4-7 for the title theme ----
cart.instruments[0] = {name: "bell", wave: 7, attack: 0, decay: 7, sustain: 0, release: 7, volume: 12, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[1] = {name: "glass", wave: 5, attack: 1, decay: 6, sustain: 3, release: 8, volume: 13, vibrato: 2, vibratoSpeed: 8, sweep: 0};
cart.instruments[2] = {name: "reed", wave: 1, attack: 1, decay: 5, sustain: 6, release: 5, volume: 9, vibrato: 1, vibratoSpeed: 10, sweep: 0};
cart.instruments[3] = {name: "pad", wave: 3, attack: 5, decay: 6, sustain: 10, release: 10, volume: 12, vibrato: 3, vibratoSpeed: 4, sweep: 0};
cart.instruments[4] = {name: "kick", wave: 5, attack: 0, decay: 3, sustain: 0, release: 2, volume: 13, vibrato: 0, vibratoSpeed: 0, sweep: -8};
cart.instruments[5] = {name: "hat", wave: 6, attack: 0, decay: 1, sustain: 0, release: 1, volume: 4, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[6] = {name: "bass", wave: 3, attack: 0, decay: 4, sustain: 9, release: 3, volume: 13, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[7] = {name: "snare", wave: 6, attack: 0, decay: 3, sustain: 0, release: 3, volume: 7, vibrato: 0, vibratoSpeed: 0, sweep: 0};

// ---- title theme "northern lights": A minor, chords Am F C G, two bars per pattern ----
const E = "... .. . ...";
/** Pure function. A pattern from per-channel "row:note[:fx]" lists: lead (glass), bass, chords (pad), drums (k h s). */
function pat(lead, bass, chords, drums) {
  const rows = Array.from({length: 32}, () => [E, E, E, E]);
  const put = (ch, list, inst, vol) => list.split(/\s+/).filter(Boolean).forEach(entry => {
    const [row, note, fx = "..."] = entry.split(":");
    rows[Number(row)][ch] = `${note} ${inst} ${note === "===" ? "." : vol} ${fx}`;
  });
  put(0, lead, "01", "B"); put(1, bass, "06", "C"); put(2, chords, "03", "8");
  drums.split(/\s+/).filter(Boolean).forEach(entry => {
    const [row, kind] = entry.split(":");
    rows[Number(row)][3] = {k: "C-3 04 C ...", h: "C-7 05 5 ...", s: "C-5 07 9 ...", b: "E-6 00 6 ..."}[kind];
  });
  return parsePattern(rows.map(r => r.join(" | ")).join("\n"));
}
const GROOVE = "0:k 4:h 8:s 10:k 12:h 16:k 20:h 24:s 26:k 28:h 30:h";
const BELLS = "0:b 6:b 12:b 18:b 24:b";   // the intro: a bell twinkle instead of drums
const BASS = (a, b) => `0:${a}-2 6:${a}-2 8:${a}-3 12:${a}-2 16:${b}-2 22:${b}-2 24:${b}-3 28:${b}-2`;
cart.patterns[0] = pat("", BASS("A", "F"), "0:A-3:A37 16:F-3:A47", BELLS);
cart.patterns[1] = pat("0:E-5 2:A-5 4:G-5 6:E-5 8:D-5 10:E-5 12:C-5 14:D-5 16:C-5 18:A-4 20:C-5 22:D-5 24:E-5:V24 30:D-5", BASS("A", "F"), "0:A-3:A37 16:F-3:A47", GROOVE);
cart.patterns[2] = pat("0:G-5 2:E-5 4:C-5 6:E-5 8:G-5 10:A-5 12:G-5 16:D-5 18:G-5 20:A-5 22:G-5 24:E-5:V24 28:D-5", BASS("C", "G"), "0:C-4:A47 16:G-3:A47", GROOVE);
cart.patterns[3] = pat("0:A-5 4:C-6 6:A-5 8:G-5 10:E-5 12:G-5 16:A-5 20:E-5 22:D-5 24:E-5:V24 28:===", BASS("A", "G"), "0:A-3:A37 16:G-3:A47", GROOVE + " 31:s");
cart.songs[0] = {name: "northern lights", bpm: 100, order: [0, 1, 2, 1, 3], loop: 1};

writeCart(cart, `${here}aurora.lua`, `${here}../../src/carts/aurora.floe`);
