// Penguin Console hardware spec: "PENGUIN-16" fantasy computer.
export const W = 128;
export const H = 128;
export const SPRITES = 256; // 16 x 16 sheet of 8x8 sprites
export const SHEET = 128; // sheet is 128 x 128 pixels
export const MAP_W = 128;
export const MAP_H = 64;
export const SFX_COUNT = 64;
export const SFX_STEPS = 32;
export const INSTRUMENTS = 16;
export const PATTERNS = 64;
export const PAT_ROWS = 32;
export const ORDER_MAX = 64;
export const TICK_HZ = 120;
export const CHANNELS = 4;
export const CODE_LIMIT = 65536;

// The 16-colour "Antarctic" palette
export const PALETTE_HEX = [
  '#0a0e1f', // 0 ink
  '#262a55', // 1 dusk
  '#5b3a8c', // 2 plum
  '#1c6b73', // 3 deep teal
  '#3fa468', // 4 kelp
  '#b9d95a', // 5 lime
  '#1f45a8', // 6 ocean
  '#3d9ae8', // 7 sky
  '#9be7f2', // 8 ice
  '#f5f7ff', // 9 snow
  '#f4c34d', // 10 beak
  '#ef8a38', // 11 ember
  '#d6403f', // 12 coral
  '#ec7aa6', // 13 blush
  '#8c5a3a', // 14 driftwood
  '#7f8ca8', // 15 slate
];
export const PALETTE_NAMES = ['ink', 'dusk', 'plum', 'teal', 'kelp', 'lime', 'ocean', 'sky', 'ice', 'snow', 'beak', 'ember', 'coral', 'blush', 'wood', 'slate'];
export const PALETTE_RGB = PALETTE_HEX.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
// 32-bit little-endian RGBA packed for Uint32Array views
export const PALETTE_U32 = PALETTE_RGB.map(([r, g, b]) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0);

export const WAVE_NAMES = ['sine', 'tri', 'saw', 'square', 'pulse25', 'pulse12', 'noise', 'organ'];
export const FX_NAMES = ['none', 'slide', 'vibrato', 'drop', 'fade in', 'fade out', 'arp major', 'arp minor'];
export const NOTE_NAMES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];

export function pitchName(p) {
  const o = Math.floor(p / 12) + 2;
  return NOTE_NAMES[((p % 12) + 12) % 12] + o;
}
export function pitchFreq(p) {
  return 65.406 * Math.pow(2, p / 12);
}
// parse "C-3" / "F#4" -> pitch (C-2 = 0)
export function parsePitch(s) {
  const m = /^([A-Ga-g])([-#b]?)(\d)$/.exec(s.trim());
  if (!m) return -1;
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()];
  let semi = base + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return (parseInt(m[3], 10) - 2) * 12 + semi;
}

// ---- built-in 3x5 font in a 4x6 cell. Lowercase maps to uppercase. ----
const G = {
  A: '.#./#.#/###/#.#/#.#', B: '##./#.#/##./#.#/##.', C: '.##/#../#../#../.##', D: '##./#.#/#.#/#.#/##.',
  E: '###/#../##./#../###', F: '###/#../##./#../#..', G: '.##/#../#.#/#.#/.##', H: '#.#/#.#/###/#.#/#.#',
  I: '###/.#./.#./.#./###', J: '..#/..#/..#/#.#/.#.', K: '#.#/#.#/##./#.#/#.#', L: '#../#../#../#../###',
  M: '#.#/###/###/#.#/#.#', N: '##./#.#/#.#/#.#/#.#', O: '.#./#.#/#.#/#.#/.#.', P: '##./#.#/##./#../#..',
  Q: '.#./#.#/#.#/##./.##', R: '##./#.#/##./#.#/#.#', S: '.##/#../.#./..#/##.', T: '###/.#./.#./.#./.#.',
  U: '#.#/#.#/#.#/#.#/###', V: '#.#/#.#/#.#/#.#/.#.', W: '#.#/#.#/###/###/#.#', X: '#.#/#.#/.#./#.#/#.#',
  Y: '#.#/#.#/.#./.#./.#.', Z: '###/..#/.#./#../###',
  0: '###/#.#/#.#/#.#/###', 1: '.#./##./.#./.#./###', 2: '##./..#/.#./#../###', 3: '##./..#/.#./..#/##.',
  4: '#.#/#.#/###/..#/..#', 5: '###/#../##./..#/##.', 6: '.##/#../###/#.#/###', 7: '###/..#/.#./.#./.#.',
  8: '###/#.#/###/#.#/###', 9: '###/#.#/###/..#/##.',
  '!': '.#./.#./.#./.../.#.', '"': '#.#/#.#/.../.../...', '#': '#.#/###/#.#/###/#.#', $: '.##/##./.#./.##/##.',
  '%': '#.#/..#/.#./#../#.#', '&': '.#./#.#/.#./#.#/.##', "'": '.#./.#./.../.../...', '(': '.#./#../#../#../.#.',
  ')': '.#./..#/..#/..#/.#.', '*': '.../#.#/.#./#.#/...', '+': '.../.#./###/.#./...', ',': '.../.../.../.#./#..',
  '-': '.../.../###/.../...', '.': '.../.../.../.../.#.', '/': '..#/..#/.#./#../#..', ':': '.../.#./.../.#./...',
  ';': '.../.#./.../.#./#..', '<': '..#/.#./#../.#./..#', '=': '.../###/.../###/...', '>': '#../.#./..#/.#./#..',
  '?': '##./..#/.#./.../.#.', '@': '.#./#.#/###/#../.##', '[': '##./#../#../#../##.', '\\': '#../#../.#./..#/..#',
  ']': '.##/..#/..#/..#/.##', '^': '.#./#.#/.../.../...', _: '.../.../.../.../###', '`': '#../.#./.../.../...',
  '{': '.##/.#./##./.#./.##', '|': '.#./.#./.#./.#./.#.', '}': '##./.#./.##/.#./##.', '~': '.../.##/##./.../...',
};
// symbols at char codes 128..: heart, star, up, down, left, right, block, ring, smile, note
const SYM = [
  '#.#/###/###/.#./...', '.#./###/.#./#.#/...', '.#./###/#.#/.#./.#.', '.#./.#./#.#/###/.#.',
  '.#./##./###/##./.#.', '.#./.##/###/.##/.#.', '###/###/###/###/###', '.#./#.#/#.#/#.#/.#.',
  '.../#.#/.../#.#/.##', '.##/.#./.#./##./##.',
];
export const FONT = new Uint8Array(256 * 15); // 15 bits per glyph, 1 byte per pixel
function putGlyph(code, s) {
  const rows = s.split('/');
  for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) FONT[code * 15 + y * 3 + x] = rows[y][x] === '#' ? 1 : 0;
}
for (const k in G) {
  putGlyph(k.charCodeAt(0), G[k]);
  if (/[A-Z]/.test(k)) putGlyph(k.toLowerCase().charCodeAt(0), G[k]);
}
SYM.forEach((s, i) => putGlyph(128 + i, s));

export const DEFAULT_CODE = `-- Penguin Console starter cart
-- Press F5 (or the Run button) to play.  Esc stops.
local px_, py_ = 64, 64
local t = 0

function init()
  print("hello from the ice!")
end

function update()
  t = t + 1
  if btn(LEFT)  then px_ = px_ - 1 end
  if btn(RIGHT) then px_ = px_ + 1 end
  if btn(UP)    then py_ = py_ - 1 end
  if btn(DOWN)  then py_ = py_ + 1 end
  if btnp(BTN_A) then sfx(0) end
end

function draw()
  cls(1)
  for i = 0, 15 do
    rectf(i * 8, 120 + math.sin(t / 20 + i) * 3, 8, 8, 6 + i % 3)
  end
  spr(1, px_ - 4, py_ - 4)
  text("PENGUIN CONSOLE", 25, 8, 9)
  text("ARROWS MOVE  Z = BLIP", 17, 18, 8)
end
`;
