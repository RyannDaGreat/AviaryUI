/**
 * Build-time MIDI reading (not part of the game bundle). Reads a Standard MIDI File as DATA with @tonejs/midi and returns
 * the notes in beats, plus tempo, meter and a key estimate.
 */
import {readFileSync} from "node:fs";
import midiPackage from "@tonejs/midi";

const {Midi} = midiPackage; // the package is CommonJS: no named export

/** Krumhansl-Schmuckler key profiles (major, minor), pitch class 0 = tonic. */
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const PITCH_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

/**
 * Pure function. Correlation of two equal-length arrays.
 *
 * @example correlation([1, 2, 3], [2, 4, 6]) // 1
 */
export function correlation(a, b) {
  const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return num / Math.sqrt(da * db || 1);
}

/**
 * Pure function. Estimates the key of notes ({midi, dur}) by the Krumhansl-Schmuckler method.
 *
 * @returns {{tonic: number, mode: "major"|"minor", name: string, score: number}} tonic is a pitch class 0..11
 * @example estimateKey([{midi: 60, dur: 2}, {midi: 64, dur: 1}, {midi: 67, dur: 1}]).name // "C major"
 */
export function estimateKey(notes) {
  const hist = new Array(12).fill(0);
  for (const n of notes) hist[((n.midi % 12) + 12) % 12] += n.dur;
  let best = {score: -2};
  for (let tonic = 0; tonic < 12; tonic++) for (const [mode, profile] of [["major", MAJOR_PROFILE], ["minor", MINOR_PROFILE]]) {
    const rotated = hist.map((_, i) => hist[(i + tonic) % 12]);
    const score = correlation(rotated, profile);
    if (score > best.score) best = {tonic, mode, name: `${PITCH_NAMES[tonic]} ${mode}`, score};
  }
  return best;
}

/**
 * Query. Reads a MIDI file. Notes are in beats (quarter notes) from the start; tempo is the first tempo event.
 *
 * @returns {{bpm: number, beatsPerBar: number, notes: {midi: number, t: number, dur: number, vel: number, track: number}[], tracks: string[], key: object, bars: number}}
 */
export function readMidi(path) {
  const midi = new Midi(readFileSync(path)), ppq = midi.header.ppq;
  const bpm = midi.header.tempos[0]?.bpm ?? 120;
  const sig = midi.header.timeSignatures[0]?.timeSignature ?? [4, 4];
  const beatsPerBar = sig[0] * 4 / sig[1];
  const notes = [];
  midi.tracks.forEach((track, i) => {
    if (track.instrument.percussion) return;
    for (const n of track.notes) notes.push({midi: n.midi, t: n.ticks / ppq, dur: n.durationTicks / ppq, vel: n.velocity, track: i});
  });
  notes.sort((a, b) => a.t - b.t || b.midi - a.midi);
  const end = notes.reduce((m, n) => Math.max(m, n.t + n.dur), 0);
  return {bpm, beatsPerBar, sig, notes, tracks: midi.tracks.map(t => `${t.name || "?"}:${t.notes.length}`), key: estimateKey(notes), bars: end / beatsPerBar};
}
