/*
  Builds the Penguin Retro pixel fonts from the glyph bitmaps in font-glyphs.mjs into src/fonts/*.otf and
  src/fonts/fonts.css. Run by hand (`npm run fonts`) after changing glyphs; the outputs are committed and the app build
  does not run this.

  Each font pixel is a square of PX font units and units-per-em is the native size times PX, so at its native CSS
  font-size (or a whole multiple) every pixel lands on whole screen pixels and the text is crisp. opentype.js writes
  CFF-flavoured OpenType, hence .otf.

    Floe Sans          11 px  regular + bold (bold = the period's smear: each row ORed with itself shifted right)
    Pebble Sans        12 px  the base design one row taller, smear-bold: chunky 2-pixel stems, 1-pixel hairlines
    Pebble Small        9 px  the base design one row shorter: small labels and lists

  Usage: node scripts/build-fonts.mjs [--dump bitmaps.json]   (--dump also writes every derived bitmap, for review)
*/
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import opentype from "opentype.js";
import {BASE, OVERRIDES} from "./font-glyphs.mjs";

const PX = 64;                // font units per pixel
const BASE_DESCENT_ROWS = 2;  // rows below the baseline in every bitmap
const STRAIGHT_ROWS = [2, 6]; // rows where a straight stretch may be doubled or dropped (inside both caps and x-height)
const OUT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/fonts");

/**
 * Pure function. Parses a "|"-joined glyph into rows, checking the shape.
 *
 * Examples:
 *   parseGlyph("#.|.#", 2) // ["#.", ".#"]
 */
export function parseGlyph(text, rowCount) {
  const rows = text.split("|");
  if (rows.length !== rowCount) throw new Error(`Glyph has ${rows.length} rows, expected ${rowCount}: ${text}`);
  if (rows.some(row => row.length !== rows[0].length || /[^#.]/.test(row))) throw new Error(`Ragged or bad glyph: ${text}`);
  return rows;
}

/**
 * Pure function. The row inside STRAIGHT_ROWS that repeats a neighbour, nearest the middle, or -1 if there is none
 * (doubling or dropping such a row keeps the shape).
 *
 * Examples:
 *   straightRow(["#", "#", "#", "#", "#", "#", "#", "#"]) // 4
 *   straightRow(["#.", ".#", "#.", ".#", "#.", ".#", "#.", ".#"]) // -1
 */
export function straightRow(rows) {
  const [lo, hi] = STRAIGHT_ROWS, middle = (lo + hi + 1) / 2;
  const candidates = [];
  for (let r = lo; r <= hi; r++) if (rows[r] === rows[r - 1] || rows[r] === rows[r + 1]) candidates.push(r);
  if (!candidates.length) return -1;
  return candidates.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b)[0];
}

/** Pure function. Glyph one row taller (a straight row doubled), or null. Example: stretch(["#","#","#","#","#","#","#","#"]).length // 9 */
export function stretch(rows) {
  const r = straightRow(rows);
  return r < 0 ? null : [...rows.slice(0, r + 1), rows[r], ...rows.slice(r + 1)];
}

/** Pure function. Glyph one row shorter (a straight row dropped), or null. Example: shrink(["#","#","#","#","#","#","#","#"]).length // 7 */
export function shrink(rows) {
  const r = straightRow(rows);
  return r < 0 ? null : [...rows.slice(0, r), ...rows.slice(r + 1)];
}

/**
 * Pure function. Smear bold: each row ORed with itself shifted one pixel right; one pixel wider.
 *
 * Examples:
 *   embolden(["#.#"]) // ["####"]
 *   embolden([".#."]) // [".##."]
 */
export function embolden(rows) {
  return rows.map(row => [...row + "."].map((ch, i) => (ch === "#" || row[i - 1] === "#" ? "#" : ".")).join(""));
}

/**
 * Pure function. Derives every glyph of a face: `derive` maps base rows to new rows (or null when it cannot),
 * `overrides` (hand-drawn, "|"-joined) replace the base before `after` runs. Throws listing glyphs needing an override.
 */
function deriveFace(derive, overrides, rowCount, after = rows => rows) {
  const glyphs = {}, missing = [];
  for (const [ch, text] of Object.entries(BASE)) {
    const rows = overrides[ch] ? parseGlyph(overrides[ch], rowCount) : derive(parseGlyph(text, 10));
    if (!rows) missing.push(ch);
    else glyphs[ch] = after(rows);
  }
  if (missing.length) throw new Error(`Need hand-drawn overrides for: ${missing.join(" ")}`);
  return glyphs;
}

/** Pure function. The four faces: bitmaps plus metrics in pixels. */
function faces() {
  const base = Object.fromEntries(Object.entries(BASE).map(([ch, text]) => [ch, parseGlyph(text, 10)]));
  return [
    {family: "Floe Sans", style: "Regular", weight: 400, file: "floe-sans.otf", size: 11, ascent: 10, descent: 3, glyphs: base},
    {family: "Floe Sans", style: "Bold", weight: 700, file: "floe-sans-bold.otf", size: 11, ascent: 10, descent: 3,
      glyphs: Object.fromEntries(Object.entries(base).map(([ch, rows]) => [ch, embolden(rows)]))},
    {family: "Pebble Sans", style: "Regular", weight: 400, file: "pebble-sans.otf", size: 12, ascent: 12, descent: 4,
      glyphs: deriveFace(stretch, OVERRIDES.pebbleSans, 11, embolden)},
    {family: "Pebble Small", style: "Regular", weight: 400, file: "pebble-small.otf", size: 9, ascent: 9, descent: 3,
      glyphs: deriveFace(shrink, OVERRIDES.pebbleSmall, 9)},
  ];
}

/**
 * Pure function. Outline of a bitmap as one rectangle per horizontal run of ink, in font units (y up, baseline 0).
 */
function bitmapPath(rows) {
  const p = new opentype.Path(), above = rows.length - BASE_DESCENT_ROWS;
  rows.forEach((row, r) => {
    const top = (above - r) * PX, bottom = top - PX;
    for (const match of row.matchAll(/#+/g)) {
      const x0 = match.index * PX, x1 = (match.index + match[0].length) * PX;
      p.moveTo(x0, bottom); p.lineTo(x0, top); p.lineTo(x1, top); p.lineTo(x1, bottom); p.close();  // clockwise, y up
    }
  });
  return p;
}

/** Pure function. An opentype.Font for a face. */
function buildFont(face) {
  const notdef = new opentype.Glyph({name: ".notdef", unicode: 0, advanceWidth: 5 * PX, path: bitmapPath(Array(10).fill("....").map((_, i) => (i > 0 && i < 8 ? "####" : "....")))});
  const glyphs = [notdef, ...Object.entries(face.glyphs).map(([ch, rows]) => new opentype.Glyph({
    name: ch === " " ? "space" : `uni${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`,
    unicode: ch.codePointAt(0), advanceWidth: (rows[0].length + 1) * PX, path: bitmapPath(rows),
  }))];
  return new opentype.Font({familyName: face.family, styleName: face.style, unitsPerEm: face.size * PX,
    ascender: face.ascent * PX, descender: -face.descent * PX, glyphs});
}

/** Pure function. The @font-face rules, with the crisp sizes noted. */
function fontsCss(list) {
  const rules = list.map(face => `@font-face {\n  font-family: "${face.family}";\n  src: url("./${face.file}") format("opentype");\n`
    + `  font-weight: ${face.weight};\n  font-style: normal;\n  font-display: block;\n}`);
  return `/* Generated by scripts/build-fonts.mjs. Crisp at whole multiples of the native size:\n`
    + list.filter(face => face.style === "Regular").map(face => `   ${face.family}: ${face.size}px (line ${face.ascent + face.descent}px)`).join("\n")
    + `\n   Floe XB Sans: a smooth sans (Noto Sans, OFL) for the 2000s-style skin, any size. */\n\n${rules.join("\n\n")}\n\n`
    + `@font-face {\n  font-family: "Floe XB Sans";\n  src: url("@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff2") format("woff2");\n  font-weight: 400;\n  font-style: normal;\n  font-display: swap;\n}\n\n`
    + `@font-face {\n  font-family: "Floe XB Sans";\n  src: url("@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff2") format("woff2");\n  font-weight: 700;\n  font-style: normal;\n  font-display: swap;\n}\n`;
}

/** Command. Writes the fonts and fonts.css (and the bitmaps JSON when asked). */
function main() {
  const list = faces();
  fs.mkdirSync(OUT_DIR, {recursive: true});
  for (const face of list) {
    fs.writeFileSync(path.join(OUT_DIR, face.file), Buffer.from(buildFont(face).toArrayBuffer()));
    console.log(`wrote ${face.file} (${Object.keys(face.glyphs).length} glyphs, ${face.size}px)`);
  }
  fs.writeFileSync(path.join(OUT_DIR, "fonts.css"), fontsCss(list));
  console.log("wrote fonts.css");
  const dumpAt = process.argv.indexOf("--dump");
  if (dumpAt >= 0) fs.writeFileSync(process.argv[dumpAt + 1], JSON.stringify(list.map(({family, style, glyphs}) => ({family, style, glyphs}))));
}

main();
