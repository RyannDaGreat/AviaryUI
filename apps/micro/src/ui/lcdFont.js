/**
 * 5x8 character-LCD font. A glyph is 5 column bytes, bit 0 = top row (row 0) ... bit 7 = bottom row (row 7, the descender row).
 * ASCII 0x20-0x7E is the classic 5x7 font; 0x7E/0x7F are arrows like the HD44780 ROM; 0xDF is the degree sign; 0xFF is a full block.
 */

/** Glyph columns of ASCII 0x20 (space) to 0x7D, 5 hex bytes each. */
const ASCII_COLUMNS = `
00 00 00 00 00|00 00 5F 00 00|00 07 00 07 00|14 7F 14 7F 14|24 2A 7F 2A 12|23 13 08 64 62|36 49 56 20 50|00 08 07 03 00
00 1C 22 41 00|00 41 22 1C 00|2A 1C 7F 1C 2A|08 08 3E 08 08|00 80 70 30 00|08 08 08 08 08|00 00 60 60 00|20 10 08 04 02
3E 51 49 45 3E|00 42 7F 40 00|72 49 49 49 46|21 41 49 4D 33|18 14 12 7F 10|27 45 45 45 39|3C 4A 49 49 31|41 21 11 09 07
36 49 49 49 36|46 49 49 29 1E|00 00 14 00 00|00 40 34 00 00|00 08 14 22 41|14 14 14 14 14|00 41 22 14 08|02 01 59 09 06
3E 41 5D 59 4E|7C 12 11 12 7C|7F 49 49 49 36|3E 41 41 41 22|7F 41 41 41 3E|7F 49 49 49 41|7F 09 09 09 01|3E 41 41 51 73
7F 08 08 08 7F|00 41 7F 41 00|20 40 41 3F 01|7F 08 14 22 41|7F 40 40 40 40|7F 02 1C 02 7F|7F 04 08 10 7F|3E 41 41 41 3E
7F 09 09 09 06|3E 41 51 21 5E|7F 09 19 29 46|26 49 49 49 32|03 01 7F 01 03|3F 40 40 40 3F|1F 20 40 20 1F|3F 40 38 40 3F
63 14 08 14 63|03 04 78 04 03|61 59 49 4D 43|00 7F 41 41 41|02 04 08 10 20|00 41 41 41 7F|04 02 01 02 04|40 40 40 40 40
00 03 07 08 00|20 54 54 78 40|7F 28 44 44 38|38 44 44 44 28|38 44 44 28 7F|38 54 54 54 18|00 08 7E 09 02|18 A4 A4 9C 78
7F 08 04 04 78|00 44 7D 40 00|20 40 40 3D 00|7F 10 28 44 00|00 41 7F 40 00|7C 04 78 04 78|7C 08 04 04 78|38 44 44 44 38
FC 18 24 24 18|18 24 24 18 FC|7C 08 04 04 08|48 54 54 54 24|04 04 3F 44 24|3C 40 40 20 7C|1C 20 40 20 1C|3C 40 30 40 3C
44 28 10 28 44|4C 90 90 90 7C|44 64 54 4C 44|00 08 36 41 00|00 00 77 00 00|00 41 36 08 00
`;

const FIRST_ASCII = 0x20;
const ARROW_RIGHT = 0x7e, ARROW_LEFT = 0x7f, DEGREE = 0xdf, FULL_BLOCK = 0xff;
export const GLYPH_COLUMNS = 5;
export const GLYPH_ROWS = 8;
const FIRST_CGRAM = 0, LAST_CGRAM = 7;
/** Drawn for codes this font does not have (the ROM's kana and symbols): a hollow box. */
const MISSING = [0x7f, 0x41, 0x41, 0x41, 0x7f];

const ASCII = ASCII_COLUMNS.trim().split(/[|\n]/).map(glyph => glyph.trim().split(/\s+/).map(byte => parseInt(byte, 16)));
const SPECIAL = {
  [ARROW_RIGHT]: [0x08, 0x08, 0x2a, 0x1c, 0x08],
  [ARROW_LEFT]: [0x08, 0x1c, 0x2a, 0x08, 0x08],
  [DEGREE]: [0x06, 0x09, 0x09, 0x06, 0x00],
  [FULL_BLOCK]: [0xff, 0xff, 0xff, 0xff, 0xff],
};

/**
 * Pure function. The 5 column bytes of a character code (CGRAM rows are converted to columns).
 *
 * @param {number} code - character code 0-255
 * @param {number[][]} [cgram] - the 8 custom characters, each 8 row bytes (bit 4 = leftmost pixel), as the LCD model reports them
 * @returns {number[]} 5 bytes, bit 0 = top row
 *
 * @example glyphColumns(0x41) // [0x7c, 0x12, 0x11, 0x12, 0x7c]  (the letter A)
 * @example glyphColumns(0, [[0x1f, 0, 0, 0, 0, 0, 0, 0]])[0] // 1  (custom char 0, top row lit: bit 0 of every column)
 */
export function glyphColumns(code, cgram = []) {
  if (code >= FIRST_CGRAM && code <= LAST_CGRAM) {
    const rows = cgram[code] ?? [];
    return Array.from({length: GLYPH_COLUMNS}, (_, col) => rows.reduce((bits, row, r) => bits | ((((row ?? 0) >> (GLYPH_COLUMNS - 1 - col)) & 1) << r), 0));
  }
  if (SPECIAL[code]) return SPECIAL[code];
  const glyph = ASCII[code - FIRST_ASCII];
  return code >= FIRST_ASCII && glyph ? glyph : MISSING;
}

/**
 * Pure function. SVG path data drawing every lit pixel of a run of characters as unit squares, scaled.
 *
 * @param {number[]} codes - character codes of one row, left to right
 * @param {number[][]} cgram - custom characters
 * @param {{px: number, py: number, pitch: number}} metrics - pixel width, pixel height, character pitch (all in the caller's units)
 * @returns {string} path `d` string
 *
 * @example textPath([0x2d], [], {px: 1, py: 1, pitch: 6}) // "M0 3h1v1h-1zM1 3h1v1h-1zM2 3h1v1h-1zM3 3h1v1h-1zM4 3h1v1h-1z"
 */
export function textPath(codes, cgram, {px, py, pitch}) {
  const parts = [];
  codes.forEach((code, index) => {
    glyphColumns(code, cgram).forEach((bits, col) => {
      for (let row = 0; row < GLYPH_ROWS; row++) {
        if ((bits >> row) & 1) parts.push(`M${+(index * pitch + col * px).toFixed(3)} ${+(row * py).toFixed(3)}h${px}v${py}h${-px}z`);
      }
    });
  });
  return parts.join("");
}
