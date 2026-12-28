/**
 * The themes: one per kind of place or moment. A theme has two pools of arrangements, `day` and `night` (for themes that are not tied
 * to the sky, "night" is just the second set; `pick` says whether the sky or chance chooses). An arrangement is a converted piece plus
 * how to play it: tempo, mode map, one voice per stem. All voices come from `voices.js`, so the whole game sounds like one band.
 *
 * Every piece is a public-domain (or CC-BY) composition; see `agents/.scratchpad/voxel2/music/sources.md` for each source and licence.
 * The arrangements are our own: re-voiced, re-timed and layered into stems.
 *
 * Stem fields: voice, center (the MIDI note the part is moved toward, by octaves), vel (0..1), wet (reverb send), echo (echo send).
 * Lead also has grid ("auto" thins a busy line), keep, double ({voice, interval, vel} played with it on the second pass).
 */

import {PLACE_THEMES} from "./places.js";

const stem = (voice, center, vel, wet, extra = {}) => ({voice, center, vel, wet, echo: 0, ...extra});

/** Palettes: a full set of stems. A theme arrangement overrides single fields. */
const PALETTES = {
  warm: {
    lead: stem("keys", 74, 0.6, 0.32, {grid: "auto", double: {voice: "bell", interval: 12, vel: 0.22}}),
    bass: stem("bass", 41, 0.55, 0.1),
    pad: stem("pad", 55, 0.5, 0.5, {cut: [450, 1300]}),
    color: stem("pluck", 69, 0.3, 0.35, {every: 2}),
  },
  wood: {
    lead: stem("flute", 72, 0.6, 0.45, {grid: "auto", echo: 0.12, double: {voice: "pluck", interval: 12, vel: 0.2}}),
    bass: stem("bass", 40, 0.5, 0.1),
    pad: stem("pad", 53, 0.5, 0.5, {cut: [320, 950], waves: ["sawtooth", "sawtooth"]}),
    color: stem("pluck", 64, 0.28, 0.35, {every: 2, bright: 0.7}),
  },
  frost: {
    lead: stem("glass", 79, 0.5, 0.7, {grid: "auto", double: {voice: "bell", interval: 12, vel: 0.2}}),
    bass: stem("bass", 43, 0.4, 0.2),
    pad: stem("pad", 60, 0.42, 0.7, {cut: [900, 2400], waves: ["sine", "triangle"]}),
    color: stem("musicbox", 84, 0.26, 0.7, {every: 3}),
  },
  night: {
    lead: stem("musicbox", 79, 0.55, 0.6, {grid: "auto", double: {voice: "bell", interval: -12, vel: 0.18}}),
    bass: stem("bass", 38, 0.45, 0.15),
    pad: stem("pad", 53, 0.42, 0.65, {cut: [300, 900], waves: ["triangle", "sine"]}),
    color: null,
  },
  murk: {
    lead: stem("flute", 62, 0.5, 0.65, {grid: "auto", echo: 0.25}),
    bass: stem("bass", 36, 0.55, 0.2),
    pad: stem("pad", 48, 0.5, 0.6, {cut: [200, 620], waves: ["sawtooth", "sawtooth"]}),
    color: stem("bell", 72, 0.22, 0.8, {every: 4, echo: 0.3}),
  },
  dry: {
    lead: stem("pluck", 69, 0.6, 0.3, {grid: "auto", bright: 1.2, double: {voice: "flute", interval: 12, vel: 0.2}}),
    bass: stem("bass", 38, 0.55, 0.1),
    pad: stem("pad", 50, 0.42, 0.4, {cut: [300, 900], waves: ["sawtooth", "sawtooth"]}),
    color: null,
    perc: {thump: true, shaker: true},
  },
  chip: {
    lead: stem("chip", 79, 0.5, 0.35, {grid: "auto", double: {voice: "glass", interval: 12, vel: 0.2}}),
    bass: stem("bass", 40, 0.5, 0.1),
    pad: stem("pad", 57, 0.4, 0.6, {cut: [700, 2000], waves: ["triangle", "sine"]}),
    color: stem("musicbox", 84, 0.24, 0.6, {every: 2}),
  },
  // the piano of the scored pieces (score.js): both hands play the felt keys; the damper follows the key and the pedal; no pad, no colour
  piano: {
    lead: stem("keys", 72, 1, 0.3, {damped: true}),
    bass: stem("keys", 48, 1, 0.3, {damped: true}),
    pad: stem("pad", 48, 0, 0.3),
    color: null,
  },
  organ: {
    lead: stem("keys", 69, 0.55, 0.45, {grid: "auto", double: {voice: "bell", interval: 12, vel: 0.15}}),
    bass: stem("bass", 36, 0.6, 0.15),
    pad: stem("organ", 48, 0.5, 0.6),
    color: stem("pluck", 62, 0.25, 0.35, {every: 3, bright: 0.6}),
    perc: {thump: true},
  },
};

/**
 * Pure function. One arrangement: a palette with overrides per stem.
 *
 * @param {number} piece - Mutopia id of the converted piece
 * @param {number} bpm - quarter notes per minute
 * @param {string} palette - a key of PALETTES
 * @param {object} [over] - {shift, mode, accel, tension, lead: {...}, bass: {...}, pad: {...}, color: {...} | null, perc: {...} | null,
 *   score (true: the piece is a score, played as written, see score.js; the bpm is unused), world (an id: only in that world), trim (loudness gain)}
 * @example arr(37, 54, "warm", {lead: {voice: "bell"}}).lead.voice // "bell"
 */
export function arr(piece, bpm, palette, over = {}) {
  const base = PALETTES[palette];
  if (!base) throw new Error(`themes: unknown palette "${palette}"`);
  const merged = {piece, bpm, shift: 0, mode: null, accel: 0, tension: {}, perc: base.perc ?? null, score: false, world: null, trim: null};
  for (const key of ["lead", "bass", "pad", "color"]) merged[key] = over[key] === null ? null : (base[key] === null && !over[key] ? null : {...base[key], ...over[key]});
  for (const key of ["shift", "mode", "accel", "tension", "perc", "score", "world", "trim"]) if (key in over) merged[key] = over[key];
  return merged;
}

/**
 * Pure function. The arrangement of a scored piece (score.js): both hands as the piano, every note played once as written.
 *
 * @param {string} piece - id of the score (scores/index.js)
 * @param {object} [over] - as `arr`: world, trim, lead and bass settings
 * @example scored("clair").score // true
 */
export const scored = (piece, over = {}) => arr(piece, null, "piano", {...over, score: true});

/** The one scored piece: Debussy's Clair de lune. Played in the night of calm places, on the Moon at night (and nowhere else on the Moon), and on the title screen. */
/** Loudness gain of Clair de Lune. Measured offline (dev harness, game volumes): at gain 1 it is -28.4 LUFS integrated with a peak of -6.5 dB; the other pieces sit at -21. A piece that goes from ppp to f cannot be brought to -21 without the f clipping, so this one is raised 4 dB (peak about -2.4 dB) and stays the quietest of the themes. */
const CLAIR_TRIM = 1.6;
const CLAIR = scored("clair", {trim: CLAIR_TRIM}), CLAIR_ON_THE_MOON = scored("clair", {trim: CLAIR_TRIM, world: "moon"});

/**
 * The themes. `pick: "sky"` chooses day or night from the time of day; `pick: "chance"` picks one of the two sets each time;
 * `pick: "single"` (songs-only themes, see places.js) always plays the "day" set.
 * `tense` is the level of the tension stem the theme always has (a boss theme is never calm).
 */
export const THEMES = {
  title: {name: "Title", pick: "chance", day: [arr(37, 52, "warm", {lead: {voice: "keys"}})], night: [arr(354, 60, "night"), CLAIR]},
  meadow: {name: "Meadow", pick: "sky", day: [arr(218, 76, "warm", {lead: {grid: "auto"}}), arr(354, 68, "warm", {lead: {voice: "pluck", grid: "auto"}})], night: [arr(794, 76, "night"), CLAIR]},
  forest: {name: "Forest", pick: "sky", day: [arr(354, 62, "wood"), arr(535, 64, "wood")], night: [arr(504, 54, "night", {lead: {voice: "keys"}}), CLAIR]},
  snow: {name: "Snow", pick: "sky", day: [arr(2032, 56, "frost", {mode: "major>lydian"})], night: [arr(39, 50, "night", {mode: "major>lydian"}), CLAIR]},
  desert: {name: "Desert", pick: "sky", day: [arr(108, 72, "dry", {tension: {shaker: true}})], night: [arr(758, 60, "murk", {lead: {voice: "flute", center: 66}, perc: {thump: true}})]},
  ocean: {name: "Ocean", pick: "sky", day: [arr(1679, 66, "warm", {lead: {voice: "keys", center: 72}, color: {voice: "pluck", center: 66, every: 1}})], night: [CLAIR]},
  swamp: {name: "Swamp", pick: "sky", day: [arr(468, 48, "murk", {lead: {voice: "flute", center: 64}})], night: [arr(469, 44, "murk", {lead: {voice: "bell", center: 70}})]},
  mushroom: {name: "Mushroom Grove", pick: "sky", day: [arr(1777, 92, "chip", {lead: {grid: "auto"}})], night: [arr(203, 84, "chip", {mode: "minor>dorian", lead: {voice: "musicbox"}})]},
  crystal: {name: "Crystal Caves", pick: "chance", day: [arr(5, 66, "frost", {lead: {voice: "glass", grid: "auto", center: 76, double: null}, color: null})], night: [arr(2223, 72, "frost", {lead: {voice: "glass", grid: "auto", center: 76, double: null}, color: null})]},
  cave: {name: "Caves", pick: "chance", day: [arr(535, 60, "murk", {lead: {voice: "keys", center: 66}})], night: [arr(2080, 56, "murk", {lead: {voice: "keys", center: 66}})]},
  deep: {name: "Deep Caves", pick: "chance", day: [arr(472, 40, "murk", {lead: {voice: "bell", center: 64}})], night: [arr(1622, 52, "murk", {mode: "minor>phrygian"})]},
  castle: {name: "Castle", pick: "sky", day: [arr(1545, 84, "organ", {lead: {grid: "auto"}, perc: {thump: true, shaker: false}})], night: [arr(299, 44, "organ")]},
  dungeon: {name: "Dungeon", pick: "chance", tense: 0.35, day: [arr(425, 80, "organ", {perc: null})], night: [arr(1780, 68, "organ", {perc: null})]},
  glassCity: {name: "Glass City", pick: "sky", day: [arr(2116, 44, "frost", {lead: {voice: "glass"}, color: {voice: "chip", center: 76, every: 2, vel: 0.2}})], night: [arr(1744, 60, "night")]},
  town: {name: "Town", pick: "sky", day: [arr(777, 96, "warm", {perc: {shaker: true}})], night: [arr(372, 62, "night", {lead: {voice: "keys"}})]},
  age: {name: "Ages", pick: "sky", day: [arr(165, 80, "warm", {lead: {voice: "flute"}})], night: [arr(1948, 68, "night", {lead: {voice: "flute", center: 72}}), CLAIR_ON_THE_MOON]},
  sky: {name: "Sky", pick: "sky", day: [arr(1193, 70, "frost", {lead: {voice: "flute", center: 76, double: {voice: "bell", interval: 12, vel: 0.2}}})], night: [arr(1552, 58, "night")]},
  mountain: {name: "Mountains", pick: "sky", day: [arr(1628, 80, "organ", {lead: {voice: "flute", center: 69}, perc: null})], night: [arr(1023, 60, "night", {lead: {voice: "keys"}})]},
  storm: {name: "Storm", pick: "chance", tense: 0.3, day: [arr(471, 66, "murk", {lead: {voice: "keys", center: 70}})], night: [arr(743, 100, "organ", {lead: {grid: "auto"}, perc: null})]},
  boss: {name: "Boss", pick: "chance", tense: 1, day: [arr(281, 104, "organ", {accel: 0.3, perc: {thump: true, shaker: true}, tension: {shaker: true}})], night: [arr(941, 116, "organ", {perc: {thump: true, shaker: true}})]},
  fireworks: {name: "Fireworks", pick: "chance", day: [arr(1864, 92, "chip", {lead: {voice: "bell"}, perc: {thump: true}})], night: [arr(1864, 100, "chip", {lead: {voice: "glass"}, perc: {thump: true}})]},
  underworld: {name: "Underworld", pick: "chance", tense: 0.7, day: [arr(1892, 100, "organ", {perc: {thump: true}})], night: [arr(1814, 72, "organ", {perc: null})]},
  ...PLACE_THEMES, // the places of 2.3.8 to 2.3.11: made of song files only (places.js)
};

/** Names of all themes. */
export const THEME_IDS = Object.keys(THEMES);

/** Query. The piece ids used by all themes, without repeats. */
export const usedPieces = () => [...new Set(Object.values(THEMES).flatMap(t => [...t.day, ...t.night].map(a => a.piece)))];

/** Credits of pieces that need one (CC-BY) or that are named in the game (Clair de Lune): shown in Settings, About. Piece id -> credit line. */
export const CREDITS = {
  clair: "Clair de Lune: Claude Debussy, 1905, public domain. Notes from the Mutopia Project edition by Keith OHara (public domain), played by the game's own piano.",
  1679: "Mendelssohn, Venetianisches Gondellied Op. 19 No. 6, typeset by the Mutopia Project (CC BY).",
  1892: "Mussorgsky, Night on Bald Mountain (piano), typeset by the Mutopia Project (CC BY).",
};
