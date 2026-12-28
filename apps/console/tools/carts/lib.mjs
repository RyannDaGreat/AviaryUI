// Helpers for the demo cart generators (tools/carts/<id>.mjs): draw sprites from ASCII art, parse tracker text, write the cart.
import {readFileSync, writeFileSync} from "node:fs";
import {SHEET_W, TILE, SHEET_TILES_X, MAP_W} from "../../src/machine/spec.js";
import {parseCell, serializeCart} from "../../src/machine/cart.js";

/**
 * Command. Draws ASCII art into the sprite sheet at tile n (art may span several tiles). Each character is a palette
 * index in hex (0-9, a-f); "." is transparent (colour 0) unless `background` gives a colour for it.
 *
 * @param {object} cart
 * @param {number} n - top-left tile
 * @param {string} art - rows separated by newlines (leading/trailing blank lines and indentation ignored)
 * @param {number} [background] - colour for "."
 */
export function drawTile(cart, n, art, background = 0) {
  const rows = art.split("\n").map(row => row.trim()).filter(Boolean);
  const x0 = (n % SHEET_TILES_X) * TILE, y0 = Math.floor(n / SHEET_TILES_X) * TILE;
  rows.forEach((row, y) => [...row].forEach((char, x) => {
    const colour = char === "." ? background : parseInt(char, 16);
    if (Number.isNaN(colour)) throw new Error(`tile ${n}: bad pixel "${char}" in row ${y}`);
    cart.gfx[(y0 + y) * SHEET_W + x0 + x] = colour;
  }));
}

/** Command. Sets map cells from rows of characters through a legend {char: tile}. */
export function drawMap(cart, cx, cy, rows, legend) {
  rows.forEach((row, y) => [...row].forEach((char, x) => {
    if (!(char in legend)) throw new Error(`map: no tile for "${char}" at ${x},${y}`);
    cart.map[(cy + y) * MAP_W + cx + x] = legend[char];
  }));
}

/**
 * Pure function. Parses a pattern written as 32 text rows of 4 cells ("C-4 00 F ... | ... .. . ... | ...").
 * Short patterns are padded with empty rows. Blank lines are ignored.
 *
 * @param {string} text
 * @returns {{rows: object[][]}}
 */
export function parsePattern(text) {
  const empty = "... .. . ...";
  const lines = text.split("\n").map(line => line.trim()).filter(Boolean);
  if (lines.length > 32) throw new Error(`pattern has ${lines.length} rows, at most 32`);
  while (lines.length < 32) lines.push([empty, empty, empty, empty].join(" | "));
  return {rows: lines.map(line => {
    const cells = line.split("|").map(cell => cell.trim() || empty);
    while (cells.length < 4) cells.push(empty);
    return cells.map(parseCell);
  })};
}

/**
 * Pure function. One SFX from a compact step list, each "pitch,wave,vol,fx" with the pitch in hex like the cart text, e.g. "28,6,7,3" (pitch 40).
 *
 * @param {number} speed
 * @param {string[]} steps - each "pitch,wave,vol,fx"
 * @param {number} [loopStart]
 * @param {number} [loopEnd]
 */
export function makeSfx(speed, steps, loopStart = 0, loopEnd = 0) {
  const parsed = steps.map(step => { const [pitch, wave, vol, fx = 0] = step.split(","); return {pitch: parseInt(pitch, 16), wave: Number(wave), vol: Number(vol), fx: Number(fx)}; });
  while (parsed.length < 32) parsed.push({pitch: 24, wave: 0, vol: 0, fx: 0});
  return {speed, loopStart, loopEnd, steps: parsed};
}

/** Command. Reads Lua code next to the generator, writes the cart text, prints a summary. */
export function writeCart(cart, luaPath, outPath) {
  cart.code = readFileSync(luaPath, "utf8");
  writeFileSync(outPath, serializeCart(cart));
  console.log(`wrote ${outPath}: ${cart.code.split("\n").length} lines of code`);
}
