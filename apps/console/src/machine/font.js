// The FLOE-8 built-in pixel font. No DOM: runs in the browser and in Node.
//
// ASCII 32-126 are 3 x 5 pixels in a 4 x 6 cell (1px gap right and below). Codes 128-143 are game symbols,
// 5 x 5 pixels in a 6 x 6 cell. Every glyph sits on row 4 (the baseline). Lowercase has a 3-row x-height
// (rows 2-4); b d h k l reach row 0. a e s z t use one more row (rows 1-4) so they are not shrunken capitals
// and stay readable; g p q y are raised one row so their tail fits in row 4.
// Confusable pairs kept apart: 0 square / O round / o small; 1 flag+base / l foot / I serifs / i dot;
// 5 flat top / S round / s short; 2 round top / Z flat / z short; 8 closed / B flat left; g tail / q stem / 9 tall.
//
// Symbols: 128 left, 129 right, 130 up, 131 down, 132 button A, 133 button B, 134 button X, 135 button Y (a solid block with the letter cut out as a 3 x 3 hole),
// 136 heart, 137 star, 138 music note, 139 skull, 140 coin (diamond), 141 penguin face, 142 checkerboard, 143 full block.

export const GLYPH_H = 5;
export const CELL_H = GLYPH_H + 1;  // one blank row below each line
const GAP = 1;  // blank column after each glyph
const FONT_CODES = 144;  // codes 0-143; 0-31 and 127 have no glyph
const ON = "#";

// The glyph sheet. Blocks are separated by blank lines. The first line of a block names its glyphs: a single
// character is itself, a number is a code point. Each of the next 5 lines holds one row per glyph ("#" on, "." off).
// A glyph's width is the length of its rows.
const SHEET = `
32  !   "   #   $   %   &   '   (   )   *   +   ,   -   .   /
... .#. #.# #.# .## #.# .#. .#. ..# #.. ... ... ... ... ... ..#
... .#. #.# ### ##. ..# #.# .#. .#. .#. #.# .#. ... ... ... ..#
... .#. ... #.# .#. .#. .#. ... .#. .#. .#. ### ... ### ... .#.
... ... ... ### .## #.. #.# ... .#. .#. #.# .#. .#. ... ... #..
... .#. ... #.# ##. #.# .## ... ..# #.. ... ... #.. ... .#. #..

0   1   2   3   4   5   6   7   8   9   :   ;   <   =   >   ?
### .#. .#. ##. #.# ### .## ### ### ### ... ... ..# ... #.. ##.
#.# ##. #.# ..# #.# #.. #.. ..# #.# #.# .#. .#. .#. ### .#. ..#
#.# .#. ..# .#. ### ##. ### ..# ### ### ... ... #.. ... ..# .#.
#.# .#. .#. ..# ..# ..# #.# .#. #.# ..# .#. .#. .#. ### .#. ...
### ### ### ##. ..# ##. ### .#. ### ##. ... #.. ..# ... #.. .#.

@   A   B   C   D   E   F   G   H   I   J   K   L   M   N   O
.#. .#. ##. .## ##. ### ### .## #.# ### ..# #.# #.. #.# ##. .#.
#.# #.# #.# #.. #.# #.. #.. #.. #.# .#. ..# #.# #.. ### #.# #.#
### ### ##. #.. #.# ##. ##. #.# ### .#. ..# ##. #.. ### #.# #.#
#.. #.# #.# #.. #.# #.. #.. #.# #.# .#. #.# #.# #.. #.# #.# #.#
.## #.# ##. .## ##. ### #.. .## #.# ### .#. #.# ### #.# #.# .#.

P   Q   R   S   T   U   V   W   X   Y   Z   [   \\   ]   ^   _
##. .#. ##. .## ### #.# #.# #.# #.# #.# ### ##. #.. .## .#. ...
#.# #.# #.# #.. .#. #.# #.# #.# #.# #.# ..# #.. #.. ..# #.# ...
##. #.# ##. .#. .#. #.# #.# ### .#. .#. .#. #.. .#. ..# ... ...
#.. ##. #.# ..# .#. #.# #.# ### #.# .#. #.. #.. ..# ..# ... ...
#.. .## #.# ##. .#. ### .#. #.# #.# .#. ### ##. ..# .## ... ###

\`   a   b   c   d   e   f   g   h   i   j   k   l   m   n   o
#.. ... #.. ... ..# ... .## ... #.. .#. ..# #.. ##. ... ... ...
.#. ##. #.. ... ..# .#. .#. .## #.. ... ... #.. .#. ... ... ...
... .## ##. .## .## #.# ### #.# ##. ##. .## #.# .#. ##. ##. .#.
... #.# #.# #.. #.# ##. .#. .## #.# .#. ..# ##. .#. ### #.# #.#
... .## ##. .## .## .## .#. ##. #.# .## ##. #.# .## #.# #.# .#.

p   q   r   s   t   u   v   w   x   y   z   {   |   }   ~
... ... ... ... ... ... ... ... ... ... ... .## .#. ##. ...
##. .## ... .## .#. ... ... ... ... #.# ### .#. .#. .#. ...
#.# #.# .## #.. ### #.# #.# #.# #.# #.# ..# ##. .#. .## ##.
##. .## #.. .## .#. #.# #.# ### .#. .## .#. .#. .#. .#. .##
#.. ..# #.. ##. .## .## .#. ### #.# ##. ### .## .#. ##. ...

128   129   130   131   132   133   134   135
..#.. ..#.. ..#.. ..#.. ##### ##### ##### #####
.#... ...#. .###. ..#.. ##.## #..## #.#.# #.#.#
##### ##### #.#.# #.#.# #...# #...# ##.## ##.##
.#... ...#. ..#.. .###. #.#.# #..## #.#.# ##.##
..#.. ..#.. ..#.. ..#.. ##### ##### ##### #####

136   137   138   139   140   141   142   143
.#.#. ..#.. ..##. .###. ..#.. .###. #.#.# #####
##### ##### ..#.# ##### .###. #.#.# .#.#. #####
##### .###. ..#.. #.#.# ##.## #...# #.#.# #####
.###. .#.#. ###.. ##### .###. #...# .#.#. #####
..#.. #...# ##... .#.#. ..#.. .#.#. #.#.# #####
`;

// Drawn for characters with no glyph.
const UNKNOWN_ROWS = ["...", "###", "#.#", "###", "..."];

/** Unicode characters that draw as a game symbol, so JS strings like "♥" work. */
export const SYMBOL_ALIASES = {
  "←": 128, "→": 129, "↑": 130, "↓": 131, "Ⓐ": 132, "Ⓑ": 133, "Ⓧ": 134, "Ⓨ": 135,
  "♥": 136, "★": 137, "♪": 138, "☠": 139, "◆": 140, "▒": 142, "█": 143,
};

/**
 * Pure function. Bit mask of one glyph row: bit x (value 1 << x) is pixel column x, so bit 0 is the leftmost pixel.
 *
 * @param {string} row - "#" for on, "." for off, leftmost pixel first
 * @returns {number}
 *
 * @example rowBits("#..") // 1
 * @example rowBits(".##") // 6
 */
export function rowBits(row) {
  let bits = 0;
  for (let x = 0; x < row.length; x++) if (row[x] === ON) bits |= 1 << x;
  return bits;
}

/**
 * Pure function. Parses a glyph sheet (see SHEET) into a map from code point to its rows.
 *
 * @param {string} sheet
 * @returns {Map<number, string[]>} code -> GLYPH_H strings of equal length
 *
 * @example parseSheet("A\n.#.\n#.#\n###\n#.#\n#.#").get(65)[2] // "###"
 * @example parseSheet("32\n...\n...\n...\n...\n...").has(32) // true
 */
export function parseSheet(sheet) {
  const glyphs = new Map();
  const blocks = sheet.trim().split(/\n\s*\n/);
  for (const block of blocks) {
    const [header, ...rowLines] = block.split("\n");
    const names = header.trim().split(/\s+/);
    if (rowLines.length !== GLYPH_H) throw new Error(`Font block "${header.trim()}" has ${rowLines.length} rows, expected ${GLYPH_H}`);
    const rows = rowLines.map(line => line.trim().split(/\s+/));
    names.forEach((name, index) => {
      const code = name.length === 1 ? name.codePointAt(0) : Number(name);
      const glyphRows = rows.map(cells => cells[index]);
      const width = glyphRows[0]?.length;
      if (!Number.isInteger(code) || glyphRows.some(row => row === undefined || row.length !== width)) {
        throw new Error(`Font glyph "${name}" is malformed: ${JSON.stringify(glyphRows)}`);
      }
      glyphs.set(code, glyphRows);
    });
  }
  return glyphs;
}

const GLYPHS = parseSheet(SHEET);

/** Width in pixels of each code's glyph (index = code point); 0 = no glyph. */
export const GLYPH_WIDTHS = new Uint8Array(FONT_CODES);

/** Glyph rows as bit masks (see rowBits): row r of code c is FONT[c * GLYPH_H + r]. */
export const FONT = new Uint8Array(FONT_CODES * GLYPH_H);

for (const [code, rows] of GLYPHS) {
  if (code >= FONT_CODES) throw new Error(`Font glyph code ${code} is past the font table (${FONT_CODES} codes)`);
  GLYPH_WIDTHS[code] = rows[0].length;
  rows.forEach((row, r) => { FONT[code * GLYPH_H + r] = rowBits(row); });
}

const UNKNOWN_BITS = UNKNOWN_ROWS.map(rowBits);
const UNKNOWN_W = UNKNOWN_ROWS[0].length;

/**
 * Pure function. The font code of one character: its code point, or a symbol code for a SYMBOL_ALIASES character.
 *
 * @param {string} char - one character (one code point)
 * @returns {number}
 *
 * @example charCode("A") // 65
 * @example charCode("♥") // 136
 */
export function charCode(char) {
  return SYMBOL_ALIASES[char] ?? char.codePointAt(0);
}

/**
 * Pure function. Whether the font has a glyph for a code (other codes draw as a small box).
 *
 * @param {number} code
 * @returns {boolean}
 *
 * @example hasGlyph(65) // true
 * @example hasGlyph(200) // false
 */
export function hasGlyph(code) {
  return code >= 0 && code < FONT_CODES && GLYPH_WIDTHS[code] > 0;
}

/**
 * Pure function. Width in pixels of a code's glyph: 3 for ASCII, 5 for the symbols 128-143, 3 for the unknown box.
 *
 * @param {number} code
 * @returns {number}
 *
 * @example glyphWidth(65) // 3
 * @example glyphWidth(136) // 5
 */
export function glyphWidth(code) {
  return hasGlyph(code) ? GLYPH_WIDTHS[code] : UNKNOWN_W;
}

/**
 * Pure function. Horizontal distance from one glyph's left edge to the next: the glyph width plus the gap.
 *
 * @param {number} code
 * @returns {number}
 *
 * @example advance(65) // 4
 * @example advance(136) // 6
 */
export function advance(code) {
  return glyphWidth(code) + GAP;
}

/**
 * Pure function. Bit mask of row r of a code's glyph (the unknown box for codes with no glyph).
 *
 * @param {number} code
 * @param {number} r - row 0..GLYPH_H-1
 * @returns {number} bit x = pixel column x
 *
 * @example glyphRow(65, 0) // 2  (".#.")
 * @example glyphRow(143, 0) // 31  ("#####")
 */
export function glyphRow(code, r) {
  return hasGlyph(code) ? FONT[code * GLYPH_H + r] : UNKNOWN_BITS[r];
}

/**
 * Pure function. Width in pixels of a line of codes, without the gap after the last glyph.
 *
 * @param {string} line - text with no "\n"
 * @returns {number}
 *
 * @example lineWidth("Hi") // 7
 * @example lineWidth("") // 0
 */
function lineWidth(line) {
  let width = 0;
  for (const char of line) width += advance(charCode(char));
  return Math.max(0, width - GAP);
}

/**
 * Pure function. Width in pixels of text, without the trailing gap; for several lines, the widest line.
 *
 * @param {string} str
 * @returns {number}
 *
 * @example textWidth("SCORE") // 19
 * @example textWidth("ab\nlonger") // 23
 * @example textWidth("♥") // 5
 */
export function textWidth(str) {
  return Math.max(...String(str).split("\n").map(lineWidth));
}

/**
 * Command. Draws text by calling set(x, y, colour) once for every lit pixel. "\n" starts a new line CELL_H lower.
 * Characters with no glyph draw as a small box.
 *
 * @param {(x: number, y: number, colour: number) => void} set - plots one pixel (clipping is its job)
 * @param {string} str
 * @param {number} x - left edge of the first glyph
 * @param {number} y - top edge of the first line
 * @param {number} colour
 * @returns {number} the width drawn (as textWidth)
 */
export function drawText(set, str, x, y, colour) {
  const text = String(str);
  let penX = x;
  let penY = y;
  for (const char of text) {
    if (char === "\n") { penX = x; penY += CELL_H; continue; }
    const code = charCode(char);
    const width = glyphWidth(code);
    for (let r = 0; r < GLYPH_H; r++) {
      const bits = glyphRow(code, r);
      for (let column = 0; column < width; column++) if (bits & (1 << column)) set(penX + column, penY + r, colour);
    }
    penX += width + GAP;
  }
  return textWidth(text);
}
