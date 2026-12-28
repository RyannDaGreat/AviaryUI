#!/usr/bin/env node
// Generates the "Glacier Rush" demo cart (src/carts/rally.floe): a pseudo-3D night rally. Sprites are painted with
// small shape helpers; the mountain panorama is built into the map (64 x 8 cells); SFX and a driving song in the tracker.
import {newCart} from "../../src/machine/cart.js";
import {SHEET_W, MAP_W} from "../../src/machine/spec.js";
import {parsePattern, makeSfx, writeCart} from "./lib.mjs";
import {rng} from "./floe-levels.mjs";

const here = new URL(".", import.meta.url).pathname;
const cart = newCart();
cart.meta = {title: "Glacier Rush", author: "Penguin Suite", description: "Racing: a pseudo-3D night rally over frozen hills, three laps against the clock.", order: 4};

/** Command. Sets one sheet pixel. */
const pset = (x, y, c) => { if (x >= 0 && y >= 0 && x < SHEET_W && y < SHEET_W) cart.gfx[y * SHEET_W + x] = c; };
/** Command. Fills a sheet rectangle. */
const rect = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) pset(i, j, c); };
/** Command. Fills a sheet ellipse centred at (cx, cy) with radii rx, ry. */
const oval = (cx, cy, rx, ry, c) => { for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) if ((i * i) / (rx * rx + 0.5) + (j * j) / (ry * ry + 0.5) <= 1) pset(cx + i, cy + j, c); };

// ---- player car, 32x16 at sheet (0,64), (32,64) leaning left, (64,64) leaning right ----
const CAR_Y = 64;  // the player car's row in the sheet
for (const [ox, lean] of [[0, 0], [32, -1], [64, 1]]) {
  const r = (x, y, w, h, c) => rect(x, y + CAR_Y, w, h, c), p = (x, y, c) => pset(x, y + CAR_Y, c);
  r(ox + 3, 11, 6, 5, 1); r(ox + 23, 11, 6, 5, 1);            // tyres
  r(ox + 4, 5, 24, 7, 8); r(ox + 4, 5, 24, 1, 14);             // body and its lit edge
  r(ox + 9 + lean, 1, 14, 4, 8); r(ox + 10 + lean, 2, 12, 3, 1); r(ox + 11 + lean, 2, 4, 1, 12);  // roof, rear window, glint
  r(ox + 2, 4, 28, 1, 5);                                         // spoiler
  r(ox + 5, 7, 4, 2, 9); r(ox + 23, 7, 4, 2, 9); p(ox + 5, 7, 10); p(ox + 26, 7, 10);  // tail lights
  r(ox + 13, 9, 6, 2, 7);                                         // number plate
  r(ox + 4, 11, 24, 1, 5); p(ox + 10, 12, 5); p(ox + 11, 12, 6);  // bumper, exhaust
}
// ---- traffic, 16x16 each at tiles 72, 74, 76 (sheet x 64, 80, 96, y 32) ----
rect(66, 34, 12, 9, 12); rect(67, 35, 10, 2, 7); rect(66, 41, 2, 2, 8); rect(76, 41, 2, 2, 8); rect(66, 43, 12, 1, 5); rect(66, 44, 3, 4, 1); rect(75, 44, 3, 4, 1);  // blue truck
rect(86, 33, 4, 4, 13); rect(85, 36, 6, 3, 1); rect(84, 39, 8, 5, 10); rect(87, 42, 2, 1, 8); rect(82, 45, 3, 2, 6); rect(91, 45, 3, 2, 6); rect(84, 44, 8, 1, 4);  // snowmobile with rider
rect(97, 35, 14, 9, 11); rect(98, 36, 12, 3, 1); rect(99, 36, 3, 1, 12); rect(97, 42, 2, 2, 8); rect(109, 42, 2, 2, 8); rect(97, 44, 14, 1, 5); rect(97, 45, 3, 3, 1); rect(108, 45, 3, 3, 1);  // green van
// ---- roadside: pine 16x24 at (0,32), rock 16x16 at (16,40), snowman 8x16 at (32,32), sign 16x16 at (40,32) ----
for (let layer = 0; layer < 3; layer++) {
  const top = layer * 6, height = 9;
  for (let j = 0; j < height; j++) {
    const half = Math.floor((j + 1) * (3 + layer * 1.5) / height) + 1;
    for (let i = -half; i < half; i++) pset(8 + i, top + j + 32, j === 0 || i === -half || (j < 2 && i < 0) ? 7 : 3);
  }
}
rect(7, 32 + 20, 2, 4, 4);
oval(24, 50, 7, 5, 5); oval(22, 48, 4, 2, 6); rect(17, 55, 14, 1, 1);  // rock with a lit top and a shadow
oval(36, 44, 3, 3, 7); oval(36, 39, 2, 2, 7); pset(35, 38, 1); pset(37, 38, 1); pset(38, 39, 9); rect(35, 34, 3, 2, 1); rect(34, 36, 5, 1, 1); pset(36, 43, 1); pset(36, 45, 1);  // snowman with hat
rect(47, 38, 2, 10, 4); rect(41, 33, 14, 7, 10); rect(42, 34, 12, 5, 1); rect(44, 36, 8, 1, 10); pset(51, 35, 10); pset(52, 36, 10); pset(51, 37, 10);  // curve sign: arrow right

// ---- mountains: tiles 1-8 and a 64 x 8 panorama in the map ----
const TILE = 8;
/** Command. Paints mountain tile n: kind "fill", "up", "down", "flat"; snowy adds white edges. Rock is plum with
 * scattered navy specks; down slopes (facing away from the moon on the left) get a darker shaded edge. */
function mountainTile(n, kind, snowy) {
  const x0 = n * TILE;
  const speck = rng(n * 31 + 7);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const inside = kind === "fill" || kind === "flat" || (kind === "up" ? x >= TILE - 1 - y : x <= y);
    if (!inside) continue;
    const edge = kind === "fill" ? false : kind === "flat" ? y === 0 : kind === "up" ? x === TILE - 1 - y || x === TILE - y : x === y || x === y - 1;
    const texture = speck() < 0.12 ? 1 : 2;
    const cap = snowy && kind !== "fill" && (kind === "flat" ? y < 2 : y < 3);
    let c = texture;
    if (edge) c = snowy ? 7 : (kind === "down" ? 1 : 13);
    else if (cap) c = kind === "down" ? 6 : 7;
    pset(x0 + x, y, c);
  }
}
const MT = {fill: 1, up: 2, down: 3, flat: 4, upSnow: 5, downSnow: 6, flatSnow: 7};
mountainTile(MT.fill, "fill"); mountainTile(MT.up, "up"); mountainTile(MT.down, "down"); mountainTile(MT.flat, "flat");
mountainTile(MT.upSnow, "up", true); mountainTile(MT.downSnow, "down", true); mountainTile(MT.flatSnow, "flat", true);
const ROWS = 8, COLS = 64;
// The skyline: two sine swells whose periods divide the panorama width (so it wraps without a seam) plus seeded noise,
// followed by a walk that moves at most one level per column (the slope tiles are 45 degrees).
const noise = rng(11);
const want = Array.from({length: COLS}, (_, x) => 4.2 + 1.9 * Math.sin((2 * Math.PI * x * 2) / COLS) + 1.1 * Math.sin((2 * Math.PI * x * 5) / COLS + 1) + (noise() - 0.5) * 1.6);
const heights = [];
let h = Math.round(want[0]);
for (let x = 0; x <= COLS; x++) {
  heights.push(h);
  const remaining = COLS - x, back = heights[0] - h;
  const step = Math.abs(back) >= remaining ? Math.sign(back) : Math.max(-1, Math.min(1, Math.round(want[(x + 1) % COLS] - h)));
  h = Math.max(2, Math.min(7, h + step));
}
for (let x = 0; x < COLS; x++) {
  const a = heights[x], b = heights[x + 1];
  const top = Math.max(a, b), snowy = top >= 4;
  for (let level = 1; level <= top; level++) {
    let tile = MT.fill;
    if (level === top) tile = b > a ? (snowy ? MT.upSnow : MT.up) : b < a ? (snowy ? MT.downSnow : MT.down) : (snowy ? MT.flatSnow : MT.flat);
    cart.map[(ROWS - level) * MAP_W + x] = tile;
  }
  for (let level = top + 1; level <= ROWS; level++) cart.map[(ROWS - level) * MAP_W + x] = 0;
  cart.map[(ROWS - 1) * MAP_W + x] = MT.fill;  // the bottom row is solid so no sky shows under the hills
}

// ---- sound: 0 unused, 1 crash, 2 lap, 3 countdown beep, 4 go / finish, 5 overtake, 6 time out ----
cart.sfx[1] = makeSfx(3, ["18,6,7,3", "14,6,6,3", "10,6,5,5", "0c,6,3,5"]);
cart.sfx[2] = makeSfx(4, ["24,1,6,0", "28,1,6,0", "2b,1,6,0", "30,1,7,5"]);
cart.sfx[3] = makeSfx(8, ["24,0,5,0", "24,0,3,5"]);
cart.sfx[4] = makeSfx(10, ["30,0,6,0", "30,0,6,0", "30,0,4,5"]);
cart.sfx[5] = makeSfx(2, ["2b,3,4,1", "30,3,4,0"]);
cart.sfx[6] = makeSfx(8, ["24,4,6,0", "20,4,6,0", "1b,4,6,0", "18,4,6,5"]);

// ---- music: 0 lead (pulse), 1 bass (saw), 2 arp (square), 3 engine (saw, used by the engine note), 4 kick, 5 hat, 6 snare ----
cart.instruments[0] = {name: "lead", wave: 1, attack: 0, decay: 5, sustain: 9, release: 4, volume: 9, vibrato: 2, vibratoSpeed: 9, sweep: 0};
cart.instruments[1] = {name: "bass", wave: 4, attack: 0, decay: 4, sustain: 8, release: 2, volume: 11, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[2] = {name: "arp", wave: 2, attack: 0, decay: 3, sustain: 4, release: 2, volume: 6, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[3] = {name: "engine", wave: 4, attack: 0, decay: 0, sustain: 15, release: 2, volume: 5, vibrato: 1, vibratoSpeed: 15, sweep: 0};
cart.instruments[4] = {name: "kick", wave: 5, attack: 0, decay: 3, sustain: 0, release: 2, volume: 15, vibrato: 0, vibratoSpeed: 0, sweep: -8};
cart.instruments[5] = {name: "hat", wave: 6, attack: 0, decay: 1, sustain: 0, release: 1, volume: 5, vibrato: 0, vibratoSpeed: 0, sweep: 0};
cart.instruments[6] = {name: "snare", wave: 6, attack: 0, decay: 3, sustain: 0, release: 3, volume: 9, vibrato: 0, vibratoSpeed: 0, sweep: 0};

const E = "... .. . ...";
/** Pure function. A pattern from per-channel "row:note[:fx]" lists; the drum channel takes "row:k|h|s". */
function pat(lead, bass, arp, drums) {
  const rows = Array.from({length: 32}, () => [E, E, E, E]);
  const put = (ch, list, inst, vol) => list.split(/\s+/).filter(Boolean).forEach(entry => {
    const [row, note, fx = "..."] = entry.split(":");
    rows[Number(row)][ch] = `${note} ${inst} ${note === "===" ? "." : vol} ${fx}`;
  });
  put(0, lead, "00", "B"); put(1, bass, "01", "D"); put(2, arp, "02", "8");
  drums.split(/\s+/).filter(Boolean).forEach(entry => {
    const [row, kind] = entry.split(":");
    rows[Number(row)][3] = {k: "C-3 04 C ...", h: "C-7 05 6 ...", s: "C-5 06 B ..."}[kind];
  });
  return parsePattern(rows.map(r => r.join(" | ")).join("\n"));
}
const BEAT = "0:k 2:h 4:s 6:h 8:k 10:h 11:k 12:s 14:h 16:k 18:h 20:s 22:h 24:k 26:h 27:k 28:s 30:h";
const BASS_A = "0:A-2 2:A-2 4:A-3 6:A-2 8:A-2 10:A-3 12:A-2 14:G-2 16:F-2 18:F-2 20:F-3 22:F-2 24:G-2 26:G-2 28:G-3 30:E-2";
const BASS_B = "0:D-2 2:D-2 4:D-3 6:D-2 8:F-2 10:F-2 12:F-3 14:F-2 16:C-3 18:C-3 20:C-2 22:C-3 24:E-2 26:E-2 28:E-3 30:E-2";
const ARP_A = "0:A-4:A37 8:A-4:A37 16:F-4:A47 24:G-4:A47";
const ARP_B = "0:D-4:A37 8:F-4:A47 16:C-5:A47 24:E-4:A37";
cart.patterns[0] = pat("", BASS_A, ARP_A, "0:k 8:k 16:k 24:k 28:s 30:s");
cart.patterns[1] = pat("0:E-5 3:A-5 6:C-6 8:B-5 10:A-5 12:G-5 14:E-5 16:F-5 19:A-5 22:C-6 24:D-6 26:C-6 28:B-5:V36", BASS_A, ARP_A, BEAT);
cart.patterns[2] = pat("0:A-5 2:F-5 4:D-5 6:F-5 8:A-5 12:C-6 14:A-5 16:G-5 18:E-5 20:C-5 22:E-5 24:G-5 26:B-5 28:G#5:V36", BASS_B, ARP_B, BEAT);
cart.patterns[3] = pat("0:E-6 2:D-6 4:C-6 6:B-5 8:A-5 10:C-6 12:E-6 16:F-6 18:E-6 20:D-6 22:C-6 24:B-5:U02 28:===", BASS_A, ARP_A, BEAT + " 31:s");
cart.songs[0] = {name: "night drive", bpm: 150, order: [0, 1, 2, 1, 3, 2], loop: 1};

writeCart(cart, `${here}rally.lua`, `${here}../../src/carts/rally.floe`);
