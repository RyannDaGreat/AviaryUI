/**
 * Score -> a flat list of timed notes for the player and the exporters. Unrolls repeats and endings, merges ties, shapes
 * velocity from dynamics and hairpins, shortens staccato notes, and builds the tempo map. Positions are in quarter notes
 * on the played timeline (a repeated bar appears twice). Everything here is pure.
 */
import {TICKS_PER_QUARTER} from './duration.js';
import {measureLength, tempoAt, timeAt, voiceStarts} from './score.js';
import {pitchToMidi} from './pitch.js';

/** Dynamic marking -> MIDI velocity (1-127). */
export const DYNAMIC_VELOCITY = {ppp: 20, pp: 33, p: 49, mp: 64, mf: 80, f: 96, ff: 112, fff: 124, fp: 96, sf: 112, sfz: 118, rfz: 118};
const DEFAULT_VELOCITY = DYNAMIC_VELOCITY.mf;
const HAIRPIN_SPAN = 28;  // velocity change of a hairpin with no dynamic at its end: about two steps of the scale
const MAX_VELOCITY = 127;  // MIDI limit
const LENGTH_FACTOR = {staccato: 0.5, staccatissimo: 0.3, marcato: 0.8, 'detached-legato': 0.8, default: 0.96};  // share of the written length that sounds
const VELOCITY_BONUS = {accent: 16, marcato: 26, sf: 0, staccatissimo: 4};
const GRACE_QUARTERS = 1 / 16;  // length of a grace note, taken from the time before the main note
const ORNAMENT_STEP_QUARTERS = 1 / 8;  // speed of a trill or mordent: 32nd notes at a quarter-note beat
const UNIT_QUARTERS = {whole: 4, half: 2, quarter: 1, eighth: 0.5};
const WHOLE_TONE = 2;  // semitones: the ornament's upper neighbour
const SECONDS_PER_MINUTE = 60;

/**
 * Pure function. The order bars are played in, with repeat signs and numbered endings.
 * @param {object[]} measures Bars with repeatStart, repeatEnd (number of plays), endingStart ([numbers]) and endingStop
 * @returns {number[]} Bar indices
 * @example playOrder([{}, {repeatEnd: 2}, {}]) // [0, 1, 0, 1, 2]
 * @example playOrder([{}, {endingStart: [1]}, {endingStop: {numbers: [1], type: 'stop'}, repeatEnd: 2}, {endingStart: [2]}, {endingStop: {numbers: [2], type: 'stop'}}]) // [0, 1, 2, 0, 3, 4]
 */
export function playOrder(measures) {
  const order = [];
  let i = 0, pass = 1, start = 0, guard = 0;
  const maxSteps = measures.length * 64 + 64;  // a repeat count above 60 would be a typing error; this only stops an endless loop
  while (i < measures.length) {
    if (++guard > maxSteps) throw new Error('The repeats never finish playing (check the repeat counts)');
    const bar = measures[i];
    if (bar.endingStart && !bar.endingStart.includes(pass)) {
      let j = i;
      while (j < measures.length && !measures[j].endingStop) j += 1;
      i = j + 1;
      continue;
    }
    if (bar.repeatStart && order.at(-1) !== i) start = i;
    order.push(i);
    if (bar.repeatEnd && pass < bar.repeatEnd) { pass += 1; i = start; continue; }
    if (bar.repeatEnd) pass = 1;
    if (bar.endingStop && !measures[i + 1]?.endingStart) pass = 1;
    i += 1;
  }
  return order;
}

/** Pure function. Quarter notes per minute of a tempo mark. */
export const quarterBpm = tempo => tempo.bpm * UNIT_QUARTERS[tempo.unit ?? 'quarter'] * (tempo.dotted ? 1.5 : 1);

/**
 * Pure function. The timed notes of a score.
 * @param {object} score
 * @param {{staves?: number[]}} [options] staves: only these (global indices); default all
 * @returns {{notes: Array<{staff: number, start: number, duration: number, midi: number, velocity: number}>, clicks: Array<{at: number, accent: boolean}>, segments: Array<{measure: number, playedStart: number, length: number}>, totalQuarters: number, tempoSegments: Array<{start: number, qpm: number}>}}
 */
export function buildPlayback(score, {staves} = {}) {
  const order = playOrder(score.measures);
  const wanted = new Set(staves ?? score.staves.map((_, i) => i));
  const segments = [];
  let playedStart = 0;
  for (const measure of order) {
    const length = measureLength(score, measure) / TICKS_PER_QUARTER;
    segments.push({measure, playedStart, length});
    playedStart += length;
  }
  const tempoSegments = segments.map(({measure, playedStart: start}) => ({start, qpm: quarterBpm(tempoAt(score, measure))}));
  const notes = [];
  score.staves.forEach((_, staff) => {
    if (wanted.has(staff)) notes.push(...staffNotes(score, staff, segments));
  });
  notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
  return {notes, clicks: clickTrack(score, segments), segments, totalQuarters: playedStart, tempoSegments};
}

/** Pure function. All notes of one staff over the played timeline. */
function staffNotes(score, staff, segments) {
  const out = [];
  const state = {velocity: DEFAULT_VELOCITY, ramp: null};
  const ties = new Map();  // "voice:midi" -> note still sounding because of a tie
  for (const {measure, playedStart} of segments) {
    const {voices} = score.measures[measure].staves[staff];
    voices.forEach((events, voice) => {
      const starts = voiceStarts(events);
      events.forEach((event, i) => {
        const startQ = playedStart + starts[i] / TICKS_PER_QUARTER;
        if (voice === 0) applyDynamics(event, state, events, i);
        if (event.kind !== 'note') { for (const key of [...ties.keys()].filter(k => k.startsWith(`${voice}:`))) ties.delete(key); return; }
        const lengthQ = event.ticks / TICKS_PER_QUARTER;
        const consumed = new Set();
        for (const note of event.notes) {
          const midi = pitchToMidi(note.pitch), key = `${voice}:${midi}`;
          if (ties.has(key)) {
            const held = ties.get(key);
            held.duration += lengthQ;
            consumed.add(key);
            if (!note.tieNext) { held.duration -= lengthQ * (1 - lengthFactor(event)); ties.delete(key); }
            continue;
          }
          const sounded = {staff, start: startQ - (event.grace ? GRACE_QUARTERS : 0), duration: event.grace ? GRACE_QUARTERS : lengthQ * (note.tieNext ? 1 : lengthFactor(event)), midi, velocity: velocityOf(event, state)};
          out.push(...ornamented(event, sounded));
          if (note.tieNext) { ties.set(key, sounded); consumed.add(key); }
        }
        for (const key of [...ties.keys()].filter(k => k.startsWith(`${voice}:`) && !consumed.has(k))) ties.delete(key);
      });
    });
  }
  return out;
}

/** Pure function. Share of the written length that sounds, from articulations. */
const lengthFactor = event => Math.min(...(event.artic ?? []).map(name => LENGTH_FACTOR[name] ?? 1), LENGTH_FACTOR.default);

/** Pure function. Velocity of an event: the running dynamic plus accents. */
function velocityOf(event, state) {
  const bonus = (event.artic ?? []).reduce((sum, name) => sum + (VELOCITY_BONUS[name] ?? 0), 0) + (DYNAMIC_VELOCITY[event.dynamic] && ['sf', 'sfz', 'rfz'].includes(event.dynamic) ? VELOCITY_BONUS.accent : 0);
  const base = state.ramp ? state.velocity + state.ramp.step * (state.ramp.done) : state.velocity;
  return Math.max(1, Math.min(MAX_VELOCITY, Math.round(base + bonus)));
}

/** Command. Update the running dynamic and hairpin of one staff (mutates `state`) when an event carries a marking. */
function applyDynamics(event, state, events, i) {
  if (event.dynamic && DYNAMIC_VELOCITY[event.dynamic] !== undefined) { state.velocity = DYNAMIC_VELOCITY[event.dynamic]; state.ramp = null; }
  if (event.wedge && event.wedge.type !== 'stop') {
    const count = Math.max(1, countUntilStop(events, i));
    const direction = event.wedge.type === 'crescendo' ? 1 : -1;
    state.ramp = {step: direction * HAIRPIN_SPAN / count, done: 0, remaining: count};
  } else if (state.ramp) {
    state.ramp.done += 1;
    state.ramp.remaining -= 1;
    if (state.ramp.remaining <= 0 || event.wedge?.type === 'stop') { state.velocity = Math.max(1, Math.min(MAX_VELOCITY, state.velocity + state.ramp.step * state.ramp.done)); state.ramp = null; }
  }
}

/** Pure function. How many events of a voice a hairpin spans inside this bar (it may run on into the next bar; the span counts to the bar's end then). */
function countUntilStop(events, from) {
  let count = 0;
  for (let j = from; j < events.length; j++) { count += 1; if (j > from && events[j].wedge?.type === 'stop') break; }
  return count;
}

/** Pure function. A note, or the notes of its trill, mordent or turn. */
function ornamented(event, note) {
  const orn = event.orn ?? [];
  if (!orn.length || event.grace) return [note];
  const upper = note.midi + WHOLE_TONE, step = ORNAMENT_STEP_QUARTERS;
  if (orn.includes('trill')) {
    const count = Math.max(2, Math.floor(note.duration / step));
    return Array.from({length: count}, (_, i) => ({...note, start: note.start + i * step, duration: i === count - 1 ? note.duration - i * step : step, midi: i % 2 ? upper : note.midi}));
  }
  const pattern = orn.includes('turn') ? [upper, note.midi, note.midi - WHOLE_TONE, note.midi] : orn.includes('inverted-mordent') ? [note.midi, upper, note.midi] : orn.includes('mordent') ? [note.midi, note.midi - 1, note.midi] : null;
  if (!pattern) return [note];
  const head = Math.min(step, note.duration / pattern.length);
  return pattern.map((midi, i) => ({...note, start: note.start + i * head, duration: i === pattern.length - 1 ? note.duration - i * head : head, midi}));
}

/** Pure function. Metronome clicks over the played timeline: one per beat, accent on the first of each bar. */
function clickTrack(score, segments) {
  const clicks = [];
  for (const {measure, playedStart, length} of segments) {
    const {num, den} = timeAt(score, measure);
    const compound = num % 3 === 0 && num > 3 && den >= 8;
    const beat = (compound ? 3 : 1) * 4 / den;
    const full = num * 4 / den;
    const offset = length < full ? (length % beat) : 0;  // a pickup bar counts back from its end
    for (let at = offset, n = 0; at < length - 1e-9; at += beat, n += 1) clicks.push({at: playedStart + at, accent: length >= full && n === 0});
  }
  return clicks;
}

/**
 * Pure function. Seconds at a played quarter position, given tempo segments and a speed percentage.
 * @param {Array<{start: number, qpm: number}>} tempoSegments
 * @param {number} quarters
 * @param {number} [percent] Playback speed, 100 = as written
 * @returns {number}
 * @example quartersToSeconds([{start: 0, qpm: 120}], 4) // 2
 * @example quartersToSeconds([{start: 0, qpm: 60}, {start: 2, qpm: 120}], 4) // 3
 */
export function quartersToSeconds(tempoSegments, quarters, percent = 100) {
  let seconds = 0;
  tempoSegments.forEach((segment, i) => {
    const end = Math.min(quarters, tempoSegments[i + 1]?.start ?? Infinity);
    if (end > segment.start) seconds += (end - segment.start) * SECONDS_PER_MINUTE / segment.qpm;
  });
  return seconds * 100 / percent;
}

/**
 * Pure function. The played quarter position at a time in seconds (inverse of quartersToSeconds).
 * @param {Array<{start: number, qpm: number}>} tempoSegments
 * @param {number} seconds
 * @param {number} [percent]
 * @returns {number}
 * @example secondsToQuarters([{start: 0, qpm: 60}, {start: 2, qpm: 120}], 3) // 4
 */
export function secondsToQuarters(tempoSegments, seconds, percent = 100) {
  let left = seconds * percent / 100;
  for (let i = 0; i < tempoSegments.length; i++) {
    const {start, qpm} = tempoSegments[i];
    const span = tempoSegments[i + 1] ? tempoSegments[i + 1].start - start : Infinity;
    const needed = span * SECONDS_PER_MINUTE / qpm;
    if (left <= needed) return start + left * qpm / SECONDS_PER_MINUTE;
    left -= needed;
  }
  return tempoSegments.at(-1).start;
}
