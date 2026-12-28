// FLOE-8 machine constants. SEMANTIC BINDING: floe8-spec (README.md "FLOE-8 machine spec" lists the same numbers).

export const MACHINE_NAME = "FLOE-8";
export const SCREEN_W = 160;
export const SCREEN_H = 120;
export const FPS = 60;
export const COLOURS = 16;

export const TILE = 8;  // a sprite tile is 8 x 8 pixels
export const SHEET_W = 128;  // sprite sheet pixels
export const SHEET_H = 128;
export const SHEET_TILES_X = SHEET_W / TILE;  // 16 tiles per sheet row
export const TILE_COUNT = (SHEET_W / TILE) * (SHEET_H / TILE);  // 256

export const MAP_W = 128;  // map cells
export const MAP_H = 64;

export const CHANNELS = 4;
export const WAVES = ["square", "pulse 25%", "pulse 12%", "triangle", "saw", "sine", "noise", "FM bell"];
export const WAVE_SHORT = ["SQR", "P25", "P12", "TRI", "SAW", "SIN", "NOI", "BEL"];
export const SFX_COUNT = 64;
export const SFX_STEPS = 32;
export const SFX_PITCHES = 64;  // semitones above C2
export const SFX_BASE_MIDI = 36;  // pitch 0 = C2
export const SFX_VOLUMES = 8;
export const SFX_EFFECTS = ["none", "slide", "vibrato", "drop", "swell", "fade", "trill", "echo"];
export const TICK_HZ = 120;  // the chip's effect clock

export const INSTRUMENT_COUNT = 16;
export const PATTERN_COUNT = 64;
export const PATTERN_ROWS = 32;
export const SONG_COUNT = 8;
export const ROWS_PER_BEAT = 4;
export const NOTE_EMPTY = 0;
export const NOTE_OFF = 97;
export const NOTE_MAX = 96;  // 1..96 = C1..B8
export const NOTE_BASE_MIDI = 23;  // note 1 = MIDI 24 (C1)
export const TRACKER_EFFECTS = {A: "arpeggio", U: "slide up", D: "slide down", P: "portamento", V: "vibrato", F: "volume slide", C: "cut", T: "tempo"};

export const BUTTONS = ["left", "right", "up", "down", "A", "B", "X", "Y"];
export const PLAYERS = 2;
export const STORE_SLOTS = 64;

/** Palette "Floe16": [r, g, b] per colour index, with a name for the sprite editor. */
export const PALETTE = [
  {name: "night", rgb: [0x0b, 0x0d, 0x17]},
  {name: "navy", rgb: [0x1f, 0x2a, 0x4a]},
  {name: "plum", rgb: [0x5a, 0x2e, 0x6b]},
  {name: "pine", rgb: [0x1d, 0x6b, 0x5a]},
  {name: "rust", rgb: [0x8a, 0x4b, 0x2e]},
  {name: "slate", rgb: [0x5b, 0x61, 0x70]},
  {name: "frost", rgb: [0xb4, 0xbc, 0xcb]},
  {name: "snow", rgb: [0xf4, 0xf1, 0xe8]},
  {name: "red", rgb: [0xe2, 0x43, 0x4b]},
  {name: "orange", rgb: [0xf2, 0x93, 0x3a]},
  {name: "yellow", rgb: [0xf7, 0xd8, 0x4a]},
  {name: "green", rgb: [0x5c, 0xc9, 0x5e]},
  {name: "sky", rgb: [0x3f, 0xa7, 0xe8]},
  {name: "lavender", rgb: [0x84, 0x76, 0xd8]},
  {name: "pink", rgb: [0xf0, 0x8f, 0xb0]},
  {name: "peach", rgb: [0xf2, 0xc9, 0xa0]},
];

/**
 * Pure function. The palette as a CSS hex string per colour index.
 *
 * @returns {string[]} 16 strings like "#0b0d17"
 *
 * @example paletteHex()[7] // "#f4f1e8"
 */
export function paletteHex() {
  return PALETTE.map(({rgb}) => "#" + rgb.map(value => value.toString(16).padStart(2, "0")).join(""));
}

/**
 * Pure function. Name of a tracker note number.
 *
 * @param {number} note - 0 empty, 1..96 = C1..B8, 97 note off
 * @returns {string} three characters: "C-4", "C#4", "===" (off), "..." (empty)
 *
 * @example noteName(37) // "C-4"
 * @example noteName(38) // "C#4"
 */
export function noteName(note) {
  if (note === NOTE_EMPTY) return "...";
  if (note === NOTE_OFF) return "===";
  const names = ["C-", "C#", "D-", "D#", "E-", "F-", "F#", "G-", "G#", "A-", "A#", "B-"];
  const index = note - 1;
  return names[index % 12] + (1 + Math.floor(index / 12));
}

/**
 * Pure function. Parses a tracker note name back to its number (inverse of noteName).
 *
 * @param {string} name - "C-4", "C#4", "===", "..."
 * @returns {number}
 *
 * @example parseNoteName("C-4") // 37
 * @example parseNoteName("===") // 97
 */
export function parseNoteName(name) {
  if (name === "..." || name === "---") return NOTE_EMPTY;
  if (name === "===") return NOTE_OFF;
  const names = ["C-", "C#", "D-", "D#", "E-", "F-", "F#", "G-", "G#", "A-", "A#", "B-"];
  const semitone = names.indexOf(name.slice(0, 2).toUpperCase());
  const octave = Number(name[2]);
  if (semitone < 0 || !(octave >= 1 && octave <= 8)) throw new Error(`Bad note name "${name}"`);
  return (octave - 1) * 12 + semitone + 1;
}

/**
 * Pure function. Frequency in Hz of a MIDI note number (A4 = 69 = 440 Hz); fractional notes allowed.
 *
 * @param {number} midi
 * @returns {number}
 *
 * @example midiToHz(69) // 440
 * @example Math.round(midiToHz(60)) // 262
 */
export function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
