// Text layers: a text description rendered to pixels. The layer keeps the description (`node.text`) so it stays editable
// and re-renders when the font, size or words change; the pixels are what the compositor draws.
import {Surface} from "./surface.js";

const PAD_EM = 0.35;  // room round the glyphs, in em, so italics, swashes and descenders are not clipped
const LINE_MIN_WIDTH = 1;

/**
 * Pure function. A CSS font shorthand for a text description.
 *
 * @example fontString({font: "Inter", size: 48, weight: 700, italic: false}) // 'normal 700 48px "Inter"'
 * @example fontString({font: "Playfair Display", size: 20, weight: 400, italic: true}) // 'italic 400 20px "Playfair Display"'
 */
export function fontString({font, size, weight, italic}) {
  return `${italic ? "italic" : "normal"} ${weight} ${size}px "${font}"`;
}

/**
 * Pure function. The x offset of a line inside a text block for an alignment.
 *
 * @example alignOffset("left", 100, 40) // 0
 * @example alignOffset("center", 100, 40) // 30
 * @example alignOffset("right", 100, 40) // 60
 */
export function alignOffset(align, blockWidth, lineWidth) {
  return align === "center" ? (blockWidth - lineWidth) / 2 : align === "right" ? blockWidth - lineWidth : 0;
}

/**
 * Pure function. Break a string into lines at its newlines and, when `maxWidth` is given, at spaces so that no line is
 * wider than `maxWidth` by `measure`'s reckoning (a single word wider than that stays whole).
 *
 * @param {string} content
 * @param {(line: string) => number} measure - Width of a line in pixels
 * @param {number|null} [maxWidth]
 * @returns {string[]}
 *
 * @example wrapLines("a\nb", s => s.length) // ["a", "b"]
 * @example wrapLines("aa bb cc", s => s.length, 5) // ["aa bb", "cc"]
 * @example wrapLines("abcdefgh", s => s.length, 3) // ["abcdefgh"]
 */
export function wrapLines(content, measure, maxWidth = null) {
  return content.split("\n").flatMap(paragraph => {
    if (!maxWidth) return [paragraph];
    const lines = [];
    let line = "";
    for (const word of paragraph.split(" ")) {
      const trial = line ? `${line} ${word}` : word;
      if (line && measure(trial) > maxWidth) { lines.push(line); line = word; } else line = trial;
    }
    lines.push(line);
    return lines;
  });
}

/**
 * Command (draws on a scratch canvas). Render a text description to a surface placed so the text block's top-left is at
 * (text.x, text.y). The surface is as large as the text plus padding.
 *
 * @param {{content: string, font: string, size: number, weight: number, italic: boolean, color: string, align: "left"|"center"|"right", lineHeight: number, tracking: number, x: number, y: number, width?: number|null}} text
 *   size in pixels, lineHeight a multiple of size, tracking in thousandths of an em, width the wrap width or null
 * @returns {Surface}
 */
export function renderText(text) {
  const scratch = document.createElement("canvas").getContext("2d");
  scratch.font = fontString(text);
  scratch.letterSpacing = `${text.tracking * text.size / 1000}px`;
  const lines = wrapLines(text.content, line => scratch.measureText(line).width, text.width ?? null);
  const widths = lines.map(line => scratch.measureText(line).width);
  const block = Math.max(LINE_MIN_WIDTH, text.width ?? Math.max(...widths));
  const lineHeight = text.size * text.lineHeight;
  const pad = Math.ceil(text.size * PAD_EM);
  const surface = new Surface(Math.ceil(block) + 2 * pad, Math.ceil(lineHeight * lines.length) + 2 * pad, Math.round(text.x) - pad, Math.round(text.y) - pad);
  const ctx = surface.ctx;
  ctx.font = fontString(text);
  ctx.letterSpacing = `${text.tracking * text.size / 1000}px`;
  ctx.fillStyle = text.color;
  ctx.textBaseline = "middle";
  lines.forEach((line, i) => ctx.fillText(line, pad + alignOffset(text.align, block, widths[i]), pad + lineHeight * (i + 0.5)));
  surface.touch();
  return surface;
}

/**
 * Command (loads font files). Wait until a text description's font can be drawn; throws an Error naming the font when it
 * will not load, so text never silently falls back to a default face.
 *
 * @param {{font: string, size: number, weight: number, italic: boolean}} text
 */
export async function ensureFont(text) {
  const loaded = await document.fonts.load(fontString(text), text.content ?? "Ag");
  if (!loaded.length) throw new Error(`The font “${text.font}” (${text.weight}) did not load.`);
}
