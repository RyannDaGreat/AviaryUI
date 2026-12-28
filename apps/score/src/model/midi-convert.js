/**
 * Score <-> standard MIDI file. Export unrolls repeats (what you hear is what you get). Import quantizes to a sixteenth-note
 * grid, splits each track into voices, and picks clefs by pitch range.
 */
import {writeMidi, readMidi} from '../audio/midi.js';
import {INSTRUMENTS} from '../audio/synth.js';
import {buildPlayback} from './playback.js';
import {newScore, makeNote, makeRests, timeAt, measureLength, normalizeScore, eachEvent} from './score.js';
import {putEvent, ensureMeasure} from './edit.js';
import {TICKS_PER_QUARTER, ticksOf, durFromTicks} from './duration.js';
import {spellMidi} from './pitch.js';
import {guessInstrument} from './instruments.js';

const EXPORT_PPQ = 480;  // MIDI ticks per quarter in exported files: the common value
const PERCUSSION_CHANNEL = 9;  // MIDI channel 10 is drums; instruments must stay off it
const MIDI_CHANNELS = 16;
const GRID_DIVISION = 4;  // import grid: sixteenth notes, four per quarter
const SPLIT_MIDI = 60;  // import: a track spanning both sides of middle C becomes a grand staff split here
const GRAND_STAFF_SPAN = 24;  // semitones of range (two octaves) before a track is written on two staves
const BASS_CLEF_BELOW = 55;  // import: a track whose average pitch is below this (G3) uses the bass clef
const MAX_IMPORT_VOICES = 4;
const DEFAULT_BARS = 1;

/**
 * Pure function. Standard MIDI file bytes for a score.
 * @param {object} score
 * @returns {Uint8Array}
 */
export function scoreToMidi(score) {
  const plan = buildPlayback(score);
  const ticks = quarters => Math.round(quarters * EXPORT_PPQ);
  const channelOf = staff => { const channel = staff % (MIDI_CHANNELS - 1); return channel >= PERCUSSION_CHANNEL ? channel + 1 : channel; };
  const tracks = score.staves.map((staff, i) => ({
    name: score.parts[staff.partIndex].name + (score.parts[staff.partIndex].staffCount > 1 ? ` ${i - score.staves.findIndex(s => s.partIndex === staff.partIndex) + 1}` : ''),
    channel: channelOf(i), program: INSTRUMENTS.find(instrument => instrument.id === staff.instrument)?.program ?? 0,
    notes: plan.notes.filter(note => note.staff === i).map(note => ({tick: ticks(note.start), duration: Math.max(1, ticks(note.duration)), midi: note.midi, velocity: note.velocity})),
  })).filter(track => track.notes.length);
  const tempos = plan.tempoSegments.map(segment => ({tick: ticks(segment.start), bpm: segment.qpm})).filter((tempo, i, all) => i === 0 || tempo.bpm !== all[i - 1].bpm);
  const timeSigs = plan.segments.map(({measure, playedStart}) => ({tick: ticks(playedStart), ...timeAt(score, measure)})).filter((sig, i, all) => i === 0 || sig.num !== all[i - 1].num || sig.den !== all[i - 1].den);
  return writeMidi({ppq: EXPORT_PPQ, tempos, timeSigs, tracks, title: score.meta.title || undefined});
}

/**
 * Command (reads bytes). Build a score from a MIDI file.
 * @param {Uint8Array} bytes
 * @returns {{score: object, warnings: string[]}}
 */
export function midiToScore(bytes) {
  const midi = readMidi(bytes);
  const warnings = [];
  const tracks = midi.tracks.filter(track => track.notes.length && !track.percussion);
  if (!tracks.length) throw new Error('This MIDI file has no pitched notes');
  const timeSig = midi.timeSigs[0] ?? {num: 4, den: 4};
  const key = midi.keySigs[0] ?? {fifths: 0, minor: false};
  const bpm = Math.round(midi.tempos[0]?.bpm ?? 100);
  const gridTicks = midi.ppq / GRID_DIVISION, barTicksMidi = midi.ppq * 4 * timeSig.num / timeSig.den;
  const end = Math.max(...tracks.flatMap(track => track.notes.map(note => note.tick + note.duration)));
  const bars = Math.max(DEFAULT_BARS, Math.ceil(end / barTicksMidi));
  const score = newScore({title: '', parts: tracks.map(track => ({name: track.name || 'Part', instrument: guessInstrument(track.name || '', track.program), clefs: staffPlans(track).map(p => p.clef)})), time: timeSig, fifths: key.fifths, minor: key.minor, bpm, measureCount: bars});
  let staffIndex = 0;
  for (const track of tracks) {
    for (const staffPlan of staffPlans(track)) {
      const voices = assignVoices(staffPlan.notes, gridTicks, warnings, track.name);
      voices.forEach((voice, voiceIndex) => writeVoice(score, staffIndex, voiceIndex, voice, key.fifths));
      staffIndex += 1;
    }
  }
  while (score.measures.length > DEFAULT_BARS && isSilent(score.measures.at(-1))) score.measures.pop();  // the last note may end just past a barline
  normalizeScore(score);
  return {score, warnings};
}

/**
 * Pure function. Whether a bar holds only rests.
 * @example isSilent({staves: [{voices: [[{kind: 'rest'}], []]}]}) // true
 * @example isSilent({staves: [{voices: [[{kind: 'note'}], []]}]}) // false
 */
const isSilent = measure => measure.staves.every(staff => staff.voices.every(voice => voice.every(event => event.kind === 'rest')));

/** Pure function. Split a track into one or two staves (a wide range becomes a grand staff). */
function staffPlans(track) {
  const pitches = track.notes.map(note => note.midi);
  const low = Math.min(...pitches), high = Math.max(...pitches);
  const average = pitches.reduce((sum, p) => sum + p, 0) / pitches.length;
  if (high - low >= GRAND_STAFF_SPAN && low < SPLIT_MIDI && high >= SPLIT_MIDI) {
    return [{clef: 'treble', notes: track.notes.filter(note => note.midi >= SPLIT_MIDI)}, {clef: 'bass', notes: track.notes.filter(note => note.midi < SPLIT_MIDI)}];
  }
  return [{clef: average < BASS_CLEF_BELOW ? 'bass' : 'treble', notes: track.notes}];
}

/** Pure function. Quantize notes to the grid and spread them over at most four voices (a voice holds one line, with chords for simultaneous equal-length notes). */
function assignVoices(notes, grid, warnings, trackName) {
  const quantized = notes.map(note => ({midi: note.midi, start: Math.round(note.tick / grid), length: Math.max(1, Math.round(note.duration / grid))}))
    .sort((a, b) => a.start - b.start || b.midi - a.midi);
  const voices = [];  // each: {end, items: [{start, length, midis}]}
  for (const note of quantized) {
    let voice = voices.find(candidate => candidate.items.at(-1).start === note.start && candidate.items.at(-1).length === note.length);
    if (voice) { voice.items.at(-1).midis.push(note.midi); continue; }
    voice = voices.find(candidate => candidate.end <= note.start);
    if (!voice) {
      if (voices.length >= MAX_IMPORT_VOICES) { if (!warnings.includes(`${trackName || 'A track'} has more than four overlapping lines; extra notes were dropped`)) warnings.push(`${trackName || 'A track'} has more than four overlapping lines; extra notes were dropped`); continue; }
      voice = {end: 0, items: []};
      voices.push(voice);
    }
    voice.items.push({start: note.start, length: note.length, midis: [note.midi]});
    voice.end = note.start + note.length;
  }
  return voices.map(voice => voice.items);
}

/** Command. Write one voice's items (grid units) into a staff, with rests in the gaps. */
function writeVoice(score, staff, voice, items, fifths) {
  let at = {staff, voice, measure: 0, tick: 0};
  let cursor = 0;
  const gridTicks = TICKS_PER_QUARTER / GRID_DIVISION;
  const place = event => { at = putEvent(score, at, event); ensureMeasure(score, at.measure); };
  for (const item of items) {
    if (item.start > cursor) { for (const rest of restsFor((item.start - cursor) * gridTicks, score, at)) place(rest); }
    const pieces = noteFor(item, gridTicks, fifths);
    place(pieces);
    cursor = item.start + item.length;
  }
}

/** Pure function (new ids). Rests covering a gap, as one event per notated piece (putEvent splits at barlines). */
function restsFor(ticks, score, at) {
  const dur = durFromTicks(ticks);
  if (dur) return [{...makeRests(ticks, timeAt(score, Math.min(at.measure, score.measures.length - 1)), at.tick)[0], dur, ticks}];
  const first = largestStandard(ticks);
  return [{...makeRests(first, timeAt(score, 0), 0)[0], ticks: first, dur: durFromTicks(first)}, ...restsFor(ticks - first, score, at)];
}

/** Pure function (new ids). A chord or note for an item. A length that is not one note value is made the longest standard value that fits, and the rest is tied on by putEvent's splitting. */
function noteFor(item, gridTicks, fifths) {
  const ticks = item.length * gridTicks;
  const dur = durFromTicks(ticks) ?? durFromTicks(largestStandard(ticks));
  const event = makeNote(item.midis.sort((a, b) => a - b).map(midi => spellMidi(midi, fifths)), dur);
  event.ticks = ticks;
  if (ticksOf(dur) !== ticks) { event.dur = durFromTicks(ticksOf(dur)); event.ticks = ticksOf(dur); }
  return event;
}

/** Pure function. The longest note value (dotted or plain) not longer than `ticks`. */
function largestStandard(ticks) {
  let best = 0;
  for (const type of ['whole', 'half', 'quarter', 'eighth', '16th', '32nd', '64th']) {
    for (const dots of [1, 0]) { const value = ticksOf({type, dots}); if (value <= ticks && value > best) best = value; }
  }
  return best;
}

export {measureLength, eachEvent};
