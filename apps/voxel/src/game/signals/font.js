/**
 * The pixel font of signs and banners: a 5 x 7 bitmap font, capital letters only (lower case is drawn as capitals), digits and common
 * punctuation. Text is laid out into a bitmap of on/off pixels; the sign renderer (decor.js) paints it, and tests print it.
 */

/** Colour of sign ink as red, green, blue bytes (#1e1a16). */
export const SIGN_INK = [0x1e, 0x1a, 0x16];
/** Glyph size in pixels and the gaps between glyphs and between lines. */
export const GLYPH_W = 5, GLYPH_H = 7, GAP_X = 1, GAP_Y = 2;
/**
 * The smallest text area of a sign, in glyph cells: 12 columns by 4 lines (a bitmap of 71 x 34 pixels). Text that fits is drawn at this, the
 * largest size. This is not a limit on the text: longer text wraps onto more lines and the bitmap grows, so the glyphs shrink on the board.
 */
export const BASE_COLS = 12, BASE_LINES = 4;
/** Pixels of one glyph cell across (glyph and gap) and of one line down (glyph and gap). */
const CELL_W = GLYPH_W + GAP_X, LINE_H = GLYPH_H + GAP_Y;
/** Width over height of the smallest text area; the default board shape when none is given. */
export const BASE_ASPECT = (BASE_COLS * CELL_W - GAP_X) / (BASE_LINES * LINE_H - GAP_Y);

/** Rows of 5 pixels (# on, . off) separated by "/". */
const TABLE = {
  A: ".###./#...#/#...#/#####/#...#/#...#/#...#", B: "####./#...#/#...#/####./#...#/#...#/####.", C: ".####/#..../#..../#..../#..../#..../.####",
  D: "####./#...#/#...#/#...#/#...#/#...#/####.", E: "#####/#..../#..../####./#..../#..../#####", F: "#####/#..../#..../####./#..../#..../#....",
  G: ".####/#..../#..../#.###/#...#/#...#/.###.", H: "#...#/#...#/#...#/#####/#...#/#...#/#...#", I: ".###./..#../..#../..#../..#../..#../.###.",
  J: "..###/...#./...#./...#./...#./#..#./.##..", K: "#...#/#..#./#.#../##.../#.#../#..#./#...#", L: "#..../#..../#..../#..../#..../#..../#####",
  M: "#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#", N: "#...#/##..#/#.#.#/#..##/#...#/#...#/#...#", O: ".###./#...#/#...#/#...#/#...#/#...#/.###.",
  P: "####./#...#/#...#/####./#..../#..../#....", Q: ".###./#...#/#...#/#...#/#.#.#/#..#./.##.#", R: "####./#...#/#...#/####./#.#../#..#./#...#",
  S: ".####/#..../#..../.###./....#/....#/####.", T: "#####/..#../..#../..#../..#../..#../..#..", U: "#...#/#...#/#...#/#...#/#...#/#...#/.###.",
  V: "#...#/#...#/#...#/#...#/#...#/.#.#./..#..", W: "#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#", X: "#...#/#...#/.#.#./..#../.#.#./#...#/#...#",
  Y: "#...#/#...#/.#.#./..#../..#../..#../..#..", Z: "#####/....#/...#./..#../.#.../#..../#####",
  0: ".###./#...#/#..##/#.#.#/##..#/#...#/.###.", 1: "..#../.##../..#../..#../..#../..#../.###.", 2: ".###./#...#/....#/...#./..#../.#.../#####",
  3: "####./....#/....#/.###./....#/....#/####.", 4: "...#./..##./.#.#./#..#./#####/...#./...#.", 5: "#####/#..../####./....#/....#/#...#/.###.",
  6: "..##./.#.../#..../####./#...#/#...#/.###.", 7: "#####/....#/...#./..#../.#.../.#.../.#...", 8: ".###./#...#/#...#/.###./#...#/#...#/.###.",
  9: ".###./#...#/#...#/.####/....#/...#./.##..",
  " ": "...../...../...../...../...../...../.....", ".": "...../...../...../...../...../.##../.##..", ",": "...../...../...../...../...../.##../..#..",
  "!": "..#../..#../..#../..#../..#../...../..#..", "?": ".###./#...#/....#/...#./..#../...../..#..", ":": "...../..#../..#../...../..#../..#../.....",
  ";": "...../..#../..#../...../..#../..#../.#...", "-": "...../...../...../#####/...../...../.....", "+": "...../..#../..#../#####/..#../..#../.....",
  "=": "...../...../#####/...../#####/...../.....", "/": "....#/...#./...#./..#../.#.../.#.../#....", "\\": "#..../.#.../.#.../..#../...#./...#./....#",
  "(": "...#./..#../.#.../.#.../.#.../..#../...#.", ")": ".#.../..#../...#./...#./...#./..#../.#...", "'": "..#../..#../.#.../...../...../...../.....",
  "\"": ".#.#./.#.#./...../...../...../...../.....", "*": "..#../#.#.#/.###./#.#.#/..#../...../.....", "&": ".##../#..#./#.#../.#.../#.#.#/#..#./.##.#",
  "#": ".#.#./.#.#./#####/.#.#./#####/.#.#./.#.#.", "%": "##..#/##.#./...#./..#../.#.../.#.##/#..##", "@": ".###./#...#/#.###/#.#.#/#.###/#..../.####",
  "_": "...../...../...../...../...../...../#####", "<": "...#./..#../.#.../#..../.#.../..#../...#.", ">": ".#.../..#../...#./....#/...#./..#../.#...",
  "[": ".###./.#.../.#.../.#.../.#.../.#.../.###.", "]": ".###./...#./...#./...#./...#./...#./.###.",
};
/** What an unknown character looks like: a box. */
const UNKNOWN = "#####/#...#/#...#/#...#/#...#/#...#/#####";

/**
 * Pure function. The 7 rows of 5 pixels of a character (# on, . off). Lower case gives the capital; characters the font lacks give a box.
 *
 * @param {string} ch - one character
 * @returns {string[]} 7 strings of 5 characters
 *
 * @example glyphRows("A") // [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"]
 * @example glyphRows("a") // [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"]
 * @example glyphRows("~").length // 7
 */
export const glyphRows = ch => (TABLE[ch.toUpperCase()] ?? UNKNOWN).split("/");

/** Pure function. Length of a string in characters (code points), so a character outside the font counts once. @example charCount("AB") // 2 */
const charCount = s => [...s].length;

/**
 * Pure function. Cleans the lines of a sign: capitals, no control characters, no empty lines at the end. Any number of lines of any length.
 *
 * @param {string[]} lines
 * @returns {string[]}
 *
 * @example cleanLines(["hello", "x".repeat(20)]) // ["HELLO", "XXXXXXXXXXXXXXXXXXXX"]
 * @example cleanLines(["MARKET", "THIS WAY", "", ""]) // ["MARKET", "THIS WAY"]
 * @example cleanLines([]) // []
 */
export function cleanLines(lines) {
  const clean = lines.map(line => String(line ?? "").replace(/[\x00-\x1f\x7f]/g, "").toUpperCase());
  while (clean.length && !clean.at(-1)) clean.pop();
  return clean;
}

/**
 * Pure function. Wraps one line of text into rows of at most `cols` characters: breaks at spaces, and splits a word longer than a row.
 *
 * @param {string} text
 * @param {number} cols - characters per row, 1 or more
 * @returns {string[]} one row for an empty line
 *
 * @example wrapLine("PLEASE SHUT THE GATE", 12) // ["PLEASE SHUT", "THE GATE"]
 * @example wrapLine("ABCDEFGH", 3) // ["ABC", "DEF", "GH"]
 * @example wrapLine("", 12) // [""]
 */
export function wrapLine(text, cols) {
  const rows = [];
  let row = "";
  for (const word of text.split(" ")) {
    const joined = row ? `${row} ${word}` : word;
    if (charCount(joined) <= cols) { row = joined; continue; }
    if (row) rows.push(row);
    let rest = [...word];
    for (; rest.length > cols; rest = rest.slice(cols)) rows.push(rest.slice(0, cols).join(""));
    row = rest.join("");
  }
  rows.push(row);
  return rows;
}

/**
 * Pure function. Picks how many characters go on a row so the text is as large as it can be on a board of the given shape: of every row width
 * from BASE_COLS to the longest line, keeps the one whose bitmap, padded to the board's shape, is the narrowest (the narrower the bitmap, the
 * bigger each pixel on the board; ties go to fewer columns). Text that fits BASE_COLS by BASE_LINES keeps the base size.
 *
 * @param {string[]} lines
 * @param {number} [aspect] - width over height of the board
 * @returns {{cols: number, rows: string[]}} characters per row and the wrapped rows
 *
 * @example layoutText(["HELLO"]) // {cols: 12, rows: ["HELLO"]}
 * @example layoutText(["THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG AND RUNS AWAY"]).cols // 15 (4 rows of up to 15)
 */
export function layoutText(lines, aspect = BASE_ASPECT) {
  const clean = cleanLines(lines), counts = clean.map(charCount), longest = Math.max(BASE_COLS, ...counts);
  const boardOf = (cols, rowCount) => Math.max(cols * CELL_W - GAP_X, (Math.max(BASE_LINES, rowCount) * LINE_H - GAP_Y) * aspect);
  // A floor on the board width of a row width: a line of n characters wrapped into r rows of `cols` drops at most r - 1 spaces at the
  // breaks, so r * cols >= n - (r - 1), r >= (n + 1) / (cols + 1). Trying widths by their floor lets the search stop early (long text would
  // otherwise wrap once for every width).
  const floorOf = cols => boardOf(cols, counts.reduce((r, n) => r + Math.ceil((n + 1) / (cols + 1)), 0));
  const widths = Array.from({length: longest - BASE_COLS + 1}, (_, i) => BASE_COLS + i).sort((a, b) => floorOf(a) - floorOf(b) || a - b);
  let best = null;
  for (const cols of widths) {
    if (best && floorOf(cols) > best.boardW) break;
    const rows = clean.flatMap(text => wrapLine(text, cols)), boardW = boardOf(cols, rows.length);
    if (!best || boardW < best.boardW || (boardW === best.boardW && cols < best.cols)) best = {cols, rows, boardW};
  }
  return {cols: best.cols, rows: best.rows};
}

/**
 * Pure function. Lays out a sign's text as a bitmap in the board's shape, each row centred, the block of rows centred on the board. Glyphs are
 * always whole pixels; long text gives a bigger bitmap, which the board shows with smaller pixels.
 *
 * @param {string[]} lines
 * @param {number} [aspect] - width over height of the board
 * @returns {{width: number, height: number, on: Uint8Array}} row-major, 1 where a pixel is lit, top row first
 *
 * @example textBitmap(["I"]).width // 71
 * @example textBitmap(["I"]).height // 34
 * @example textBitmap([""]).on.reduce((a, b) => a + b, 0) // 0
 * @example textBitmap(["I"]).on.reduce((a, b) => a + b, 0) // 11
 * @example textBitmap(["THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG AND RUNS AWAY"]).width // 89 (15 columns)
 */
export function textBitmap(lines, aspect = BASE_ASPECT) {
  const {cols, rows} = layoutText(lines, aspect);
  const textW = cols * CELL_W - GAP_X, textH = Math.max(BASE_LINES, rows.length) * LINE_H - GAP_Y;
  const width = Math.max(textW, Math.round(textH * aspect)), height = Math.max(textH, Math.round(width / aspect));
  const left = Math.floor((width - textW) / 2), top = Math.floor((height - textH) / 2);
  const on = new Uint8Array(width * height);
  rows.forEach((text, row) => {
    const chars = [...text], start = left + Math.floor((textW - (chars.length * CELL_W - GAP_X)) / 2);
    chars.forEach((ch, col) => glyphRows(ch).forEach((bits, y) => {
      for (let x = 0; x < GLYPH_W; x++) if (bits[x] === "#") on[(top + row * LINE_H + y) * width + start + col * CELL_W + x] = 1;
    }));
  });
  return {width, height, on};
}

/**
 * Pure function. A bitmap as text art, for tests and the report.
 *
 * @param {{width: number, height: number, on: Uint8Array}} bitmap
 * @returns {string}
 *
 * @example asciiArt({width: 2, height: 2, on: Uint8Array.from([1, 0, 0, 1])}) // "#.\n.#"
 */
export const asciiArt = ({width, height, on}) => Array.from({length: height}, (_, y) => Array.from({length: width}, (_, x) => (on[y * width + x] ? "#" : ".")).join("")).join("\n");
