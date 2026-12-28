/**
 * Palette files: Lospec-style .hex (one colour per line) and GIMP .gpl. Colours are "#rrggbb" strings, as in
 * ProjectData.palette (see ../composite.js).
 */
import {hexToPixel, pixelToHex, unpack} from "../color.js";

const GPL_HEADER = "GIMP Palette";
const GPL_COLUMNS = 8; // swatch grid width GIMP shows; 8 suits the short palettes pixel art uses
const OPAQUE = 255;

/**
 * Pure function. Lines of a text file, without a byte-order mark, line endings or outer spaces.
 *
 * @param {string} text
 * @returns {string[]}
 *
 * @example textLines("\ufeffa \r\n b\n") // ["a", "b", ""]
 */
function textLines(text) {
  return text.replace(/^\ufeff/, "").split(/\r?\n/).map(line => line.trim());
}

/**
 * Pure function. Parse a .hex palette: one colour per line ("ff0000" or "#ff0000"; 3-digit "#f00" too). Blank lines
 * and comments (lines starting with ";", "//", or "#" not followed by a hex digit) are skipped. Throws on any other line.
 *
 * @param {string} text
 * @returns {string[]} "#rrggbb" colours, lower case
 *
 * @example parseHexPalette("; my palette\nFF0000\n#00ff00\n\n# blues\n#00f\n") // ["#ff0000", "#00ff00", "#0000ff"]
 */
export function parseHexPalette(text) {
  const colors = [];
  textLines(text).forEach((line, index) => {
    if (!line || line.startsWith(";") || line.startsWith("//") || /^#(?![0-9a-f])/i.test(line)) return;
    if (!/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(line)) throw new Error(`Hex palette line ${index + 1}: "${line}" is not a colour like ff0000`);
    colors.push(pixelToHex(hexToPixel(line)));
  });
  return colors;
}

/**
 * Pure function. Parse a GIMP .gpl palette ("GIMP Palette" header, optional Name:/Columns:, "#" comments, rows "R G B [name]").
 *
 * @param {string} text
 * @returns {{name: string, colors: string[]}} name is "" when the file has none
 *
 * @example parseGpl("GIMP Palette\nName: Fire\nColumns: 4\n#\n255   0   0\tRed\n255 128 0\n") // {name: "Fire", colors: ["#ff0000", "#ff8000"]}
 */
export function parseGpl(text) {
  const lines = textLines(text);
  const start = lines.findIndex(line => line);
  if (lines[start] !== GPL_HEADER) throw new Error(`Not a GIMP palette: the first line must be "${GPL_HEADER}"`);
  let name = "";
  const colors = [];
  lines.slice(start + 1).forEach((line, offset) => {
    if (!line || line.startsWith("#") || /^columns:/i.test(line)) return;
    const nameMatch = line.match(/^name:\s*(.*)$/i);
    if (nameMatch) return void (name = nameMatch[1]);
    const rgb = line.match(/^(\d+)\s+(\d+)\s+(\d+)(\s.*)?$/)?.slice(1, 4).map(Number);
    if (!rgb || rgb.some(v => v > OPAQUE)) throw new Error(`GIMP palette line ${start + offset + 2}: "${line}" is not "R G B [name]" with values 0..255`);
    colors.push("#" + rgb.map(v => v.toString(16).padStart(2, "0")).join(""));
  });
  return {name, colors};
}

/**
 * Pure function. Write colours as a .hex palette (Lospec style: no "#", lower case, one per line).
 *
 * @param {string[]} colors - "#rrggbb"
 * @returns {string}
 *
 * @example serializeHexPalette(["#FF0000", "#00ff00"]) // "ff0000\n00ff00\n"
 */
export function serializeHexPalette(colors) {
  return colors.map(c => pixelToHex(hexToPixel(c)).slice(1) + "\n").join("");
}

/**
 * Pure function. Write colours as a GIMP .gpl palette; each row is named by its hex.
 *
 * @param {string[]} colors - "#rrggbb"
 * @param {string} name
 * @returns {string}
 *
 * @example serializeGpl(["#ff0000"], "Fire") // "GIMP Palette\nName: Fire\nColumns: 8\n#\n255   0   0\t#ff0000\n"
 */
export function serializeGpl(colors, name) {
  const rows = colors.map(c => {
    const pixel = hexToPixel(c);
    const channels = unpack(pixel).slice(0, 3);
    return channels.map(v => String(v).padStart(3)).join(" ") + "\t" + pixelToHex(pixel) + "\n";
  });
  return `${GPL_HEADER}\nName: ${name}\nColumns: ${GPL_COLUMNS}\n#\n${rows.join("")}`;
}

/**
 * Pure function. Parse a palette file by its extension: .hex and .txt as hex lists, .gpl as GIMP. Throws for others.
 *
 * @param {string} fileName @param {string} text
 * @returns {string[]} "#rrggbb" colours
 *
 * @example parsePaletteFile("pico8.HEX", "000000\n1d2b53\n") // ["#000000", "#1d2b53"]
 * @example parsePaletteFile("fire.gpl", "GIMP Palette\n255 0 0\n") // ["#ff0000"]
 */
export function parsePaletteFile(fileName, text) {
  const extension = fileName.toLowerCase().match(/\.[^.]*$/)?.[0];
  if (extension === ".hex" || extension === ".txt") return parseHexPalette(text);
  if (extension === ".gpl") return parseGpl(text).colors;
  throw new Error(`Unknown palette file type "${fileName}": expected .hex, .gpl or .txt`);
}

/**
 * Pure function. The unique fully opaque colours of some pixels, in first-seen order.
 *
 * @param {Uint32Array} pixels - 0xAABBGGRR
 * @returns {string[]} "#rrggbb"
 *
 * @example paletteFromPixels(Uint32Array.of(0xff0000ff, 0, 0xff00ff00, 0xff0000ff, 0x80ffffff)) // ["#ff0000", "#00ff00"]
 */
export function paletteFromPixels(pixels) {
  const seen = new Set();
  for (const p of pixels) if (p >>> 24 === OPAQUE) seen.add(p);
  return [...seen].map(pixelToHex);
}
