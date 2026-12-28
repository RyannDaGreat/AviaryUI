/**
 * Scored pieces: a piece played as written (every note of both hands) instead of arranged into stems. The arranger (arranger.js) thins and
 * re-voices a converted piece; a score keeps all notes and adds what a player adds: a tempo map with rubato, dynamics that follow the
 * markings, a sustain pedal, a lead in the melody and a rolled chord. Everything here is pure: no audio, no clock.
 *
 * A score module (scores/*.js) is `{id, title, composer, credit, key, beatsPerBar, beatsPerPulse, notes, tempo, dynamics, preroll}`:
 *   notes     {unitsPerBeat, rh, lh}: flat [onset delta, midi, duration] triples per hand (scores/*_notes.js, made by tools/score_from_midi.mjs)
 *   tempo     [[bar, pulses per minute], ...]: the tempo at a bar position (bars count from 1, fractions are inside the bar); the tempo moves
 *             in straight lines between the points, and two points at one position are a jump. A pulse is `beatsPerPulse` quarter notes.
 *   dynamics  [[bar, level name or 0..1], ...]: the loudness at a bar position, moving the same way (a hairpin is two points)
 *   preroll   silent seconds before the first note (the engine fades a piece in over FADE seconds, so the first notes are not lost)
 *
 * The stems: the right hand is `lead`, the left hand is `bass` (both the piano voice, see themes.js); `performScore` returns the same event
 * list as `buildEvents` (engine.js), so the engine schedules a score like any other piece.
 */
import {seeded, stemOptions} from "./arranger.js";

/** Level of each dynamic marking (velocity 0..1 of the voice). The steps are about 3 dB apart; a player's pp and ppp are far apart in loudness. */
export const DYNAMICS = {ppp: 0.2, pp: 0.3, p: 0.42, mp: 0.52, mf: 0.62, f: 0.78, ff: 0.95};

/** The left hand plays under the melody and a right-hand chord note that is not the top note is an inner voice (share of the marked level). */
export const HAND_LEVEL = {melody: 1, inner: 0.72, left: 0.78};
/** Seconds a note under the top of a right-hand chord comes after the top note: the melody sounds a little ahead of its harmony. */
export const MELODY_LEAD = 0.012;
/** A chord of at least this many notes, each held at least this many beats, is rolled from the bottom up, one note after the other (seconds). */
export const ROLL_MIN_NOTES = 5, ROLL_MIN_BEATS = 1.4, ROLL_STEP = 0.03;
/** The pedal is lifted and put down again at most this many pulses apart, and the new pedal goes down this many units after the new bass note. */
export const MAX_PEDAL_PULSES = 2, PEDAL_DOWN_DELAY_UNITS = 2;
/** The last pedal is held this many beats after the last note ends, and a note under the pedal still stops with a damper that takes this long (s). */
export const FINAL_HOLD_BEATS = 3, DAMPER_SECONDS = 0.18;
/** Share of the level a note's loudness may be off by, from one note to the next, so that no two notes of an arpeggio are the same (seeded). */
export const VELOCITY_JITTER = 0.08;
/** Seed of the loudness jitter (the year of the piece): the same performance every time. */
export const JITTER_SEED = 1905;

/**
 * Pure function. The value at `x` of a curve made of points [x, y] sorted by x: straight lines between points, the first and last value held
 * outside. Two points at the same x make a jump (the later one wins from there on).
 *
 * @param {[number, number][]} points
 * @example curve([[1, 60], [3, 80]], 2) // 70
 * @example curve([[1, 60], [3, 60], [3, 80], [5, 80]], 3) // 80
 * @example curve([[1, 60], [3, 80]], 9) // 80
 */
export function curve(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = points.length - 1; i > 0; i--) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (x >= x1) return y1;
    if (x > x0) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return points[points.length - 1][1];
}

/**
 * Pure function. Names in a dynamics curve turned into levels. @example levelPoints([[1, "pp"], [3, 0.5]]) // [[1, 0.3], [3, 0.5]]
 */
export const levelPoints = points => points.map(([bar, level]) => {
  const value = typeof level === "number" ? level : DYNAMICS[level];
  if (value === undefined) throw new Error(`score: unknown dynamic "${level}"`);
  return [bar, value];
});

/**
 * Pure function. Seconds from the start of the music to every unit, for `count + 1` units: the sum of the length of each unit at the tempo
 * of its middle (a pulse is `beatsPerPulse` quarter notes).
 *
 * @param {[number, number][]} tempo - [bar, pulses per minute] points
 * @example secondsTable([[1, 60]], 4.5, 1, 1, 4)[4] // 4 (one beat per pulse at 60 per minute: one second a beat)
 * @example secondsTable([[1, 120]], 4, 1, 2, 4)[4] // 1 (two units a beat, 120 beats a minute: half a second a beat)
 */
export function secondsTable(tempo, beatsPerBar, beatsPerPulse, unitsPerBeat, count) {
  const table = new Float64Array(count + 1);
  for (let u = 0; u < count; u++) {
    const bar = 1 + (u + 0.5) / unitsPerBeat / beatsPerBar, pulsesPerMinute = curve(tempo, bar);
    table[u + 1] = table[u] + 60 / pulsesPerMinute / (beatsPerPulse * unitsPerBeat);
  }
  return table;
}

/**
 * Pure function. The notes of a hand as {u, midi, du} (onset and duration in units), from the flat delta triples.
 *
 * @example decodeHand([0, 60, 48, 48, 64, 24]) // [{u: 0, midi: 60, du: 48}, {u: 48, midi: 64, du: 24}]
 */
export function decodeHand(flat) {
  const out = [];
  let u = 0;
  for (let i = 0; i < flat.length; i += 3) { u += flat[i]; out.push({u, midi: flat[i + 1], du: flat[i + 2]}); }
  return out;
}

/**
 * Pure function. The units at which the pedal is changed: at the start of a pulse when the lowest note struck in it (the bass) is another
 * pitch class than the one before, and at the latest every MAX_PEDAL_PULSES pulses. Windows with no bass note keep the bass of the one before.
 *
 * @param {{u: number, midi: number}[]} bassHand - the left hand
 * @param {number} pulseUnits - units in a pulse
 * @param {number} end - unit at which the last note ends
 * @example pedalChanges([{u: 0, midi: 48}, {u: 144, midi: 48}, {u: 216, midi: 43}], 72, 288) // [0, 144, 216]
 */
export function pedalChanges(bassHand, pulseUnits, end) {
  const changes = [];
  let bassClass = null, since = Infinity;
  for (let start = 0; start < end; start += pulseUnits) {
    const struck = bassHand.filter(n => n.u >= start && n.u < start + pulseUnits);
    const lowest = struck.length ? Math.min(...struck.map(n => n.midi)) % 12 : bassClass;
    if (lowest !== bassClass || since >= MAX_PEDAL_PULSES) { changes.push(start); bassClass = lowest; since = 0; }
    since++;
  }
  return changes;
}

/**
 * Pure function. The unit at which a note stops sounding: where its key comes up, unless the pedal is down then, in which case the end of
 * that pedal (the next change). Spans are the change units; the last span ends at `finalEnd`.
 *
 * @example pedalRelease(30, [0, 24, 48], 96) // 48 (the key comes up in the pedal that lasts from 24 to 48)
 * @example pedalRelease(24, [0, 24, 48], 96) // 24 (the key comes up as the pedal changes)
 * @example pedalRelease(60, [0, 24, 48], 96) // 96
 */
export function pedalRelease(keyUp, changes, finalEnd) {
  const next = changes.find(c => c >= keyUp);
  return next === undefined ? finalEnd : next;
}

/**
 * Pure function. The chords that are rolled: groups of notes (from both hands) with one onset, at least ROLL_MIN_NOTES of them, all held at
 * least ROLL_MIN_BEATS. Returns the delay in seconds for each note object of such a chord, lowest note first.
 *
 * @param {{u: number, midi: number, du: number}[]} notes - both hands, any order
 * @returns {Map<object, number>} note -> seconds after the onset
 * @example [...rollDelays([60, 64, 67, 72, 76].map(m => ({u: 0, midi: m, du: 96})), 48).values()] // [0, 0.03, 0.06, 0.09, 0.12]
 */
export function rollDelays(notes, unitsPerBeat) {
  const byOnset = new Map(), delays = new Map();
  for (const n of notes) byOnset.set(n.u, [...(byOnset.get(n.u) ?? []), n]);
  for (const group of byOnset.values()) {
    if (group.length < ROLL_MIN_NOTES || group.some(n => n.du < ROLL_MIN_BEATS * unitsPerBeat)) continue;
    group.sort((a, b) => a.midi - b.midi).forEach((n, i) => delays.set(n, i * ROLL_STEP));
  }
  return delays;
}

/**
 * Pure function. The events of a whole performance of a score, sorted by time, in the engine's event format.
 *
 * @param {object} piece - a score module (see the top of this file)
 * @param {{lead: object, bass: object}} arrangement - the stems' voice and options (themes.js)
 * @returns {{events: {t: number, stem: string, voice: string, midi: number, dur: number, vel: number, opts: object}[], end: number, intro: number, seconds: number, key: object}}
 *   t and dur in seconds from the start of the performance; `seconds` is the music without the preroll and the final ring
 * @example performScore({id: "x", key: {tonic: 0, mode: "major"}, beatsPerBar: 4, beatsPerPulse: 1, preroll: 0, tempo: [[1, 60]], dynamics: [[1, "p"]], notes: {unitsPerBeat: 4, rh: [0, 72, 4], lh: [0, 48, 4]}}, {lead: {voice: "keys"}, bass: {voice: "keys"}}).events.length // 2
 */
export function performScore(piece, arrangement) {
  const {unitsPerBeat: perBeat, rh, lh} = piece.notes, pulseUnits = piece.beatsPerPulse * perBeat, barUnits = piece.beatsPerBar * perBeat;
  const right = decodeHand(rh), left = decodeHand(lh), all = [...right, ...left];
  const last = Math.max(...all.map(n => n.u + n.du)), finalEnd = last + FINAL_HOLD_BEATS * perBeat;
  const seconds = secondsTable(piece.tempo, piece.beatsPerBar, piece.beatsPerPulse, perBeat, finalEnd);
  const changes = pedalChanges(left, pulseUnits, last), levels = levelPoints(piece.dynamics), rand = seeded(JITTER_SEED), rolls = rollDelays(all, perBeat);
  const topOf = new Map();
  for (const n of right) topOf.set(n.u, Math.max(topOf.get(n.u) ?? 0, n.midi));
  const events = [];
  for (const [stem, hand] of [["lead", right], ["bass", left]]) {
    const c = arrangement[stem];
    for (const n of hand) {
      const role = stem === "bass" ? "left" : n.midi === topOf.get(n.u) ? "melody" : "inner";
      const level = curve(levels, 1 + n.u / barUnits) * HAND_LEVEL[role] * (1 - VELOCITY_JITTER / 2 + rand() * VELOCITY_JITTER);
      const delay = (rolls.get(n) ?? 0) + (role === "inner" ? MELODY_LEAD : 0);
      const start = piece.preroll + seconds[n.u] + delay, stop = piece.preroll + seconds[pedalRelease(n.u + n.du, changes, finalEnd)];
      events.push({t: start, stem, voice: c.voice, midi: n.midi, dur: Math.max(stop - start, 0.05), vel: level * (c.vel ?? 1), opts: stemOptions(c)});
    }
  }
  events.sort((a, b) => a.t - b.t);
  return {events, end: piece.preroll + seconds[finalEnd], intro: 0, seconds: seconds[last], key: piece.key};
}
