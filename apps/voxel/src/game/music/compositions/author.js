/**
 * Helpers for writing compositions (schema.js): seeded randomness, chords, humanising. All pure; a composition module calls them at import time and exports
 * only the resulting plain data. Notes here are {beat, dur, pitch, vel} like the schema's.
 */
import {pitch} from "./schema.js";

/** Semitones above the root of each chord quality. */
export const CHORD_TONES = {
  maj: [0, 4, 7], min: [0, 3, 7], maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10], dom7: [0, 4, 7, 10], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], sus2: [0, 2, 7], sus4: [0, 5, 7],
  maj9: [0, 4, 7, 11, 14], min9: [0, 3, 7, 10, 14], "6": [0, 4, 7, 9], dim: [0, 3, 6], aug: [0, 4, 8], "maj7#11": [0, 4, 7, 11, 18], "5": [0, 7],
};

/**
 * Pure function (a closure with its own state). A seeded random source in [0, 1) (mulberry32): the same seed gives the same song every time.
 *
 * @param {number} seed
 * @returns {() => number}
 * @example const r = rng(7); [r() === rng(7)(), r() !== r()] // [true, true]
 */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Pure function. The pitches of a chord.
 *
 * @param {string} root - note name of the root, e.g. "D3"
 * @param {string} quality - a key of CHORD_TONES
 * @returns {number[]} MIDI notes, root first
 * @example chord("C3", "maj7") // [48, 52, 55, 59]
 * @example chord("D3", "sus2") // [50, 52, 57]
 */
export function chord(root, quality) {
  const tones = CHORD_TONES[quality];
  if (!tones) throw new Error(`compositions: unknown chord quality "${quality}" (use ${Object.keys(CHORD_TONES).join(", ")})`);
  return tones.map(t => pitch(root) + t);
}

/**
 * Pure function. A chord moved by whole octaves so that its notes sit as close as possible to the notes of the chord before (smooth voice leading).
 *
 * @param {number[]} previous - the last chord's pitches
 * @param {number[]} next - the next chord's pitches (any octave)
 * @returns {number[]} the next chord, each note placed in the octave nearest to the same-ranked note of `previous`, sorted
 * @example voiceLead([48, 52, 55], [41, 45, 48]) // [53, 57, 60]
 */
export function voiceLead(previous, next) {
  const placed = next.map((p, i) => { const target = previous[Math.min(i, previous.length - 1)]; return p + 12 * Math.round((target - p) / 12); });
  return placed.sort((a, b) => a - b);
}

/**
 * Pure function. Notes with human timing and loudness: each note's start moves by up to `timing` beats, its length by up to `length` of itself, its velocity by up to `vel`,
 * and every note is nudged by a slow `rubato` wave (beats of drift over `rubatoBeats`), so nothing sits on a grid. Seeded.
 *
 * @param {{beat: number, dur: number, pitch: number, vel: number}[]} notes
 * @param {{seed: number, timing?: number, vel?: number, length?: number, rubato?: number, rubatoBeats?: number}} how
 * @returns {{beat: number, dur: number, pitch: number, vel: number}[]} new notes (the input is not changed); beat never below 0, vel kept in (0, 1]
 * @example humanize([{beat: 4, dur: 1, pitch: 60, vel: 0.5}], {seed: 1, timing: 0, vel: 0}) // [{beat: 4, dur: 1, pitch: 60, vel: 0.5}]
 */
export function humanize(notes, {seed, timing = 0.03, vel = 0.08, length = 0.05, rubato = 0.04, rubatoBeats = 24}) {
  const r = rng(seed), jitter = amount => (r() * 2 - 1) * amount;
  const phase = r() * Math.PI * 2;
  return notes.map(n => ({
    ...n,
    beat: Math.max(0, n.beat + jitter(timing) + rubato * Math.sin(phase + n.beat / rubatoBeats * Math.PI * 2)),
    dur: n.dur * (1 + jitter(length)),
    vel: Math.min(1, Math.max(0.02, n.vel * (1 + jitter(vel)))),
  }));
}

/**
 * Pure function. Notes of a chord struck one after the other (a roll or an arpeggio): each pitch starts `spread` beats after the one below.
 *
 * @param {number} beat - where the first note starts @param {number[]} pitches @param {number} dur - length of every note
 * @param {number} spread - beats between starts @param {number} vel
 * @example roll(0, [48, 55], 4, 0.25, 0.5) // [{beat: 0, dur: 4, pitch: 48, vel: 0.5}, {beat: 0.25, dur: 3.75, pitch: 55, vel: 0.5}]
 */
export const roll = (beat, pitches, dur, spread, vel) => pitches.map((p, i) => ({beat: beat + i * spread, dur: dur - i * spread, pitch: p, vel}));

/**
 * Pure function. A line of notes written as [name, offset, dur, vel?] and moved to start at `beat`.
 *
 * @param {number} beat - where the line starts
 * @param {[string, number, number, number?][]} items - note name, beats after `beat`, length in beats, optional velocity
 * @param {number} vel - velocity of the notes that name none
 * @example line(8, [["D4", 0, 2], ["F#4", 2, 1, 0.6]], 0.5) // [{beat: 8, dur: 2, pitch: 62, vel: 0.5}, {beat: 10, dur: 1, pitch: 66, vel: 0.6}]
 */
export const line = (beat, items, vel) => items.map(([name, offset, dur, v]) => ({beat: beat + offset, dur, pitch: pitch(name), vel: v ?? vel}));
