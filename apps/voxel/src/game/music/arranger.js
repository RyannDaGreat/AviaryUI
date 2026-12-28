/**
 * The arranger: turns a converted piece (data from `pieces/`) and an arrangement (from `themes.js`) into timed notes for the stems
 * lead, bass, pad, color and tension. Everything here is a pure function: no audio, no randomness that is not seeded.
 *
 * Re-orchestration is done by choosing a voice for each stem; re-harmonising is a mode map (for example major to lydian moves
 * the 4th degree up a semitone in every part); re-timing is the tempo, an optional accelerando and a thinning grid for the lead.
 */
import {requireFinite} from "../finite.js";

/** One stored unit is this many quarter-note beats (a 32nd note); see tools/voices.mjs. */
export const UNIT = 0.125;

/** Lead notes per second above which "auto" thinning keeps only half-beat onsets, and only whole-beat onsets. */
export const BUSY_HALF = 2.4, BUSY_WHOLE = 3.6;

/** Semitone changes by scale degree (semitones above the tonic) for each mode change. Keys are `${from}>${to}`. */
export const MODE_MAPS = {
  "major>lydian": {5: 6},
  "major>mixolydian": {11: 10},
  "major>dorian": {4: 3, 11: 10},
  "major>minor": {4: 3, 9: 8, 11: 10},
  "minor>dorian": {8: 9},
  "minor>phrygian": {2: 1},
  "minor>major": {3: 4, 8: 9, 10: 11},
};

/**
 * Pure function. Seeded random generator (mulberry32) returning floats in [0, 1).
 *
 * @example (() => { const a = seeded(5), b = seeded(5); return a() === b(); })() // true
 */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. Splits a flat array into rows of `n` numbers.
 *
 * @example rows([1, 2, 3, 4, 5, 6], 3) // [[1, 2, 3], [4, 5, 6]]
 */
export function rows(flat, n) {
  const out = [];
  for (let i = 0; i + n <= flat.length; i += n) out.push(flat.slice(i, i + n));
  return out;
}

/**
 * Pure function. Maps a MIDI note from one mode to another around a tonic, then transposes.
 *
 * @param {number} midi
 * @param {{tonic: number, map: object|null, shift: number}} how - tonic pitch class, degree map (from `MODE_MAPS`), semitones to add
 * @example mapPitch(65, {tonic: 0, map: MODE_MAPS["major>lydian"], shift: 0}) // 66 (F becomes F sharp)
 * @example mapPitch(60, {tonic: 0, map: null, shift: 2}) // 62
 */
export function mapPitch(midi, {tonic, map, shift}) {
  const degree = (((midi - tonic) % 12) + 12) % 12;
  return midi - degree + (map?.[degree] ?? degree) + shift;
}

/**
 * Lowest and highest pitch (MIDI) any stem may play. Below E1 the voices are inaudible on laptop speakers and only add mud; above E7 the
 * plain waveforms turn into a whistle that is tiring on repeat.
 */
export const PITCH_MIN = 28, PITCH_MAX = 100;

/**
 * Pure function. Moves a pitch by whole octaves into [lo, hi] (the pitch class stays the same).
 *
 * @example foldPitch(20, 28, 100) // 32
 * @example foldPitch(120, 28, 100) // 96
 * @example foldPitch(60, 28, 100) // 60
 */
export function foldPitch(midi, lo = PITCH_MIN, hi = PITCH_MAX) {
  requireFinite("foldPitch", midi, lo, hi);
  if (hi - lo < 11) throw new RangeError(`foldPitch: the range ${lo}..${hi} holds less than an octave, so a pitch would jump between its ends for ever`); // 11: lo..hi must contain every pitch class
  let m = midi;
  while (m < lo) m += 12;
  while (m > hi) m -= 12;
  return m;
}

/**
 * Pure function. Median of a list of numbers (0 for an empty list).
 *
 * @example median([60, 72, 64]) // 64
 */
export const median = list => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : 0);

/**
 * Pure function. Whole octaves (in semitones) to add so the median of `pitches` lands near `center`.
 *
 * @example octaveToward([48, 52, 55], 72) // 24
 * @example octaveToward([70, 74], 72) // 0
 */
export const octaveToward = (pitches, center) => 12 * Math.round((center - median(pitches)) / 12);

/**
 * Pure function. Thins a note line: a note stays when its onset is on `grid` beats or it is at least `keep` beats long. Each kept note
 * is held until the next kept onset (at most `cap` beats). `grid` 0 keeps everything.
 *
 * @param {{t: number, midi: number, dur: number}[]} line - beats
 * @example thin([{t: 0, midi: 60, dur: 0.5}, {t: 0.5, midi: 62, dur: 0.5}, {t: 1, midi: 64, dur: 1}], {grid: 1, keep: 2, cap: 4}).map(n => n.midi) // [60, 64]
 */
export function thin(line, {grid, keep = 2, cap = 4}) {
  if (!grid) return line;
  const kept = line.filter(n => Math.abs(n.t / grid - Math.round(n.t / grid)) < 1e-6 || n.dur >= keep);
  return kept.map((n, i) => {
    const next = kept[i + 1];
    return {...n, dur: Math.min(cap, Math.max(n.dur, next ? Math.min(next.t - n.t, n.dur * 2) : n.dur))};
  });
}

/**
 * Pure function. The thinning grid (in beats) for a lead line of `count` notes over `beats` beats at `bpm`: 0 (keep all) for a calm
 * line, 0.5 or 1 when the line is busy.
 *
 * @example autoGrid(100, 100, 60) // 0
 * @example autoGrid(300, 100, 72) // 0.5
 * @example autoGrid(400, 100, 100) // 1
 */
export function autoGrid(count, beats, bpm) {
  const rate = count / beats * bpm / 60;
  return rate > BUSY_WHOLE ? 1 : rate > BUSY_HALF ? 0.5 : 0;
}

/**
 * Pure function. The percussion stem: a soft drum on the first beat of every bar (and a lighter one on the third beat of a 4-beat bar)
 * and an optional shaker on every beat. Times in beats.
 *
 * @example percLine({tonic: 0, beats: 8, beatsPerBar: 4}, {thump: true}).length // 4
 */
export function percLine({tonic, beats, beatsPerBar}, {thump = false, shaker = false}) {
  const out = [], root = 36 + tonic;
  for (let t = 0; t < beats; t += beatsPerBar) {
    if (thump) {
      out.push({t, dur: 1, midi: root, voice: "thump", vel: 0.55});
      if (beatsPerBar >= 4) out.push({t: t + beatsPerBar / 2, dur: 1, midi: root, voice: "thump", vel: 0.3});
    }
  }
  if (shaker) for (let t = 0; t < beats; t += 1) out.push({t, dur: 0.25, midi: 0, voice: "shaker", vel: 0.3});
  return out;
}

/**
 * Pure function. Time in seconds of beat `b` for a tempo that starts at `bpm` and speeds up by the fraction `accel` over `total`
 * beats (0 means constant). The tempo is bpm * (1 + accel * b / total).
 *
 * @example beatSeconds(4, 60, 0, 100) // 4
 * @example beatSeconds(100, 60, 1, 100) < 100 // true
 */
export function beatSeconds(b, bpm, accel, total) {
  if (!accel) return b * 60 / bpm;
  const k = accel / total;
  return (60 / bpm) * Math.log(1 + k * b) / k;
}

/**
 * Pure function. The tension stem of a piece: a low heartbeat on the tonic every bar, a dark cluster (tonic, minor second, tritone)
 * held for two bars, and an optional shaker on the half beats. Times in beats.
 *
 * @param {{tonic: number, beats: number, beatsPerBar: number}} p
 * @param {{shaker?: boolean, beat?: number}} o - beat: the pulse unit in beats (default one bar)
 * @returns {{t: number, dur: number, midi: number|number[], voice: string, vel: number}[]}
 * @example tensionLine({tonic: 2, beats: 8, beatsPerBar: 4}, {}).filter(e => e.voice === "thump").length // 2
 */
export function tensionLine({tonic, beats, beatsPerBar}, {shaker = false}) {
  const out = [], root = 36 + tonic;
  for (let t = 0; t < beats; t += beatsPerBar) {
    out.push({t, dur: 1, midi: root, voice: "thump", vel: 0.8});
    out.push({t: t + beatsPerBar * 0.5, dur: 1, midi: root + 7, voice: "thump", vel: 0.4});
  }
  for (let t = 0; t < beats; t += beatsPerBar * 2) {
    out.push({t, dur: Math.min(beatsPerBar * 2, beats - t), midi: [root + 12, root + 13, root + 18], voice: "pad", vel: 0.5});
  }
  if (shaker) for (let t = 0; t < beats; t += 0.5) out.push({t, dur: 0.25, midi: 0, voice: "shaker", vel: t % 1 ? 0.35 : 0.6});
  return out;
}

/**
 * Pure function. Arranges one piece for one theme variant. Returns the stems with every time in SECONDS from the start of the
 * performance of one pass (the engine adds the intro and the pass offsets).
 *
 * @param {object} piece - a module from `pieces/` (flat arrays in units)
 * @param {object} arr - the arrangement:
 *   {bpm, shift = 0, mode = null ("major>lydian" ...), accel = 0,
 *    lead: {voice, center, grid = 0, keep = 2, vel = 0.6}, bass: {voice, center, vel}, pad: {voice, center, vel, ...voice options},
 *    color: {voice, center, every = 2, vel} | null, tension: {shaker}}
 * @returns {{seconds: number, bpm: number, beatsPerBar: number, key: {tonic: number, mode: string}, stems: object}}
 *   stems.lead|bass|color: {t, dur, midi, vel}[]; stems.pad: {t, dur, midi: number[], vel}[]; stems.tension: like lead (`voice` per event)
 */
export function arrange(piece, arr) {
  const rand = seeded(piece.id), {tonic} = piece.key, shift = arr.shift ?? 0;
  const map = arr.mode ? MODE_MAPS[arr.mode] : null;
  if (arr.mode && !map) throw new Error(`arranger: unknown mode map "${arr.mode}"`);
  const how = {tonic, map, shift};
  const toBeats = ([u, midi, du]) => ({t: u * UNIT, midi: mapPitch(midi, how), dur: du * UNIT});
  const total = piece.beats, accel = arr.accel ?? 0, sec = b => beatSeconds(b, arr.bpm, accel, total);
  const place = (line, center) => {
    const lift = octaveToward(line.map(n => n.midi), center);
    return line.map(n => ({...n, midi: foldPitch(n.midi + lift)}));
  };
  const timed = (line, velBase, humanise = true) => line.map(n => {
    const strong = Math.abs(n.t / piece.beatsPerBar - Math.round(n.t / piece.beatsPerBar)) < 1e-6;
    const jitter = humanise ? (rand() - 0.5) * 0.012 : 0;
    return {t: Math.max(0, sec(n.t) + jitter), dur: Math.max(0.12, sec(n.t + n.dur) - sec(n.t)), midi: n.midi, vel: velBase * (strong ? 1.12 : 1) * (0.92 + rand() * 0.16)};
  });

  const L = arr.lead, B = arr.bass, P = arr.pad, C = arr.color;
  const grid = L.grid === "auto" ? autoGrid(piece.lead.length / 3, total, arr.bpm) : (L.grid ?? 0);
  const lead = thin(rows(piece.lead, 3).map(toBeats), {grid, keep: L.keep ?? 2, cap: L.cap ?? 4});
  const bass = rows(piece.bass, 3).map(toBeats);
  const padEvents = [];
  for (let i = 0; i < piece.chords.length;) {
    const [u, du, count] = piece.chords.slice(i, i + 3);
    const midis = piece.chords.slice(i + 3, i + 3 + count).map(m => mapPitch(m, how));
    padEvents.push({t: u * UNIT, dur: du * UNIT, midi: midis});
    i += 3 + count;
  }
  const padLift = octaveToward(padEvents.map(e => e.midi[0]), P.center);
  const stems = {
    lead: timed(place(lead, L.center), L.vel ?? 0.6),
    bass: timed(place(bass, B.center), B.vel ?? 0.6, false),
    pad: padEvents.map(e => ({t: sec(e.t), dur: sec(e.t + e.dur) - sec(e.t), midi: e.midi.map(m => foldPitch(m + padLift)), vel: P.vel ?? 0.5})),
    color: [],
    tension: [],
    perc: [],
  };
  if (C) {
    const inner = rows(piece.inner, 3).map(toBeats).filter((_, i) => i % (C.every ?? 2) === 0);
    stems.color = timed(place(inner, C.center), C.vel ?? 0.4);
  }
  const root = (tonic + shift + 12) % 12;
  stems.tension = tensionLine({tonic: root, beats: total, beatsPerBar: piece.beatsPerBar}, arr.tension ?? {}).map(e => ({...e, t: sec(e.t), dur: sec(e.t + e.dur) - sec(e.t)}));
  const inSeconds = e => ({...e, t: sec(e.t), dur: sec(e.t + e.dur) - sec(e.t)});
  if (arr.perc) stems.perc = percLine({tonic: root, beats: total, beatsPerBar: piece.beatsPerBar}, arr.perc).map(inSeconds);
  return {seconds: sec(total), bpm: arr.bpm, beatsPerBar: piece.beatsPerBar, key: {tonic: root, mode: arr.mode?.split(">")[1] ?? piece.key.mode}, stems};
}

/**
 * Pure function. The voice options of a stem's settings: everything that is not an arranging or mixing field (those are read by the arranger and the engine).
 *
 * @example stemOptions({voice: "keys", center: 72, vel: 0.6, wet: 0.3, damped: true}) // {damped: true}
 */
export const stemOptions = c => { const {voice, center, vel, wet, echo, grid, keep, cap, every, double, ...rest} = c; return rest; };
