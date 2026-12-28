/**
 * The score model: plain JSON, so it saves, clones (undo) and diffs easily.
 *
 *   score = {meta, parts: [{id, name, abbr, staffCount}], staves: [{id, partIndex, clef, instrument, volume, pan, mute, solo}], measures: [...]}
 *   measure = {id, time?: {num, den, symbol?}, key?: {fifths, minor}, tempo?: {bpm, unit, dotted, text}, pickup?: ticks,
 *              repeatStart?, repeatEnd?: times, endingStart?: [numbers], endingStop?: {numbers, type}, barline?: 'double'|'final'|'dashed',
 *              rehearsal?: string, clefs?: {[staffIndex]: clef}, staves: [{voices: [events[4]]}]}
 *   event = {id, kind: 'note'|'rest', ticks, dur: {type, dots}, tup?: {id, actual, normal}, notes: [{id, pitch, tieNext, fingering?}],
 *            measureRest?, grace?, artic?: [], orn?: [], fermata?, arpeggio?, slurs?: [{type, number}], dynamic?, wedge?: {type, number},
 *            text?: string, chord?: {...}, lyrics?: [{verse, text, syllabic}], tempoText?}
 *
 * A staff has up to four voices; each voice fills the whole bar (rests fill every gap), so a bar is always complete.
 */
import {TICKS_PER_QUARTER, ticksOf, measureTicks, splitTicks, durFromTicks} from './duration.js';

export const VOICES_PER_STAFF = 4;  // voice slots in the model; MusicXML and Verovio draw as many layers as are used, but the keyboard picks 1-4
export const DEFAULT_TIME = {num: 4, den: 4};
export const CLEFS = {
  treble: {sign: 'G', line: 2}, bass: {sign: 'F', line: 4}, alto: {sign: 'C', line: 3}, tenor: {sign: 'C', line: 4},
  'treble-8vb': {sign: 'G', line: 2, octaveChange: -1}, 'treble-8va': {sign: 'G', line: 2, octaveChange: 1},
};

let counter = 0;

/**
 * Near-pure function (advances the id counter). A fresh identifier usable as an XML id.
 * @param {string} prefix One letter: n note, r rest, e event, m measure, t tuplet
 * @returns {string}
 * @example newId('n') // 'n1'
 */
export function newId(prefix) {
  counter += 1;
  return `${prefix}${counter.toString(36)}`;
}

/**
 * Pure function. Deep copy of any model value.
 * @template T
 * @param {T} value
 * @returns {T}
 * @example cloneScore({a: [1]}) // {a: [1]}
 */
export const cloneScore = value => structuredClone(value);

/**
 * Near-pure function (new ids). A rest of `ticks` ticks.
 * @param {number} ticks
 * @param {{num: number, den: number}} time Used to choose the note value
 * @param {number} [offset] Where in the bar it starts, for beat-aware splitting
 * @returns {object[]} One rest per notated piece
 * @example makeRests(40320, {num: 4, den: 4}).length // 1
 */
export function makeRests(ticks, time, offset = 0) {
  return splitTicks(offset, ticks, time, true).map(dur => ({id: newId('r'), kind: 'rest', dur, ticks: ticksOf(dur), notes: []}));
}

/**
 * Near-pure function (new ids). A whole-bar rest.
 * @param {number} ticks Bar length
 * @returns {object}
 * @example makeMeasureRest(80640).measureRest // true
 */
export function makeMeasureRest(ticks) {
  const dur = durFromTicks(ticks) ?? {type: 'whole', dots: 0};
  return {id: newId('r'), kind: 'rest', dur, ticks, measureRest: true, notes: []};
}

/**
 * Near-pure function (new ids). A note or chord.
 * @param {Array<{step: string, alter?: number, octave: number}>} pitches
 * @param {{type: string, dots?: number}} dur
 * @param {{id: string, actual: number, normal: number}} [tup]
 * @returns {object}
 * @example makeNote([{step: 'C', octave: 4}], {type: 'quarter'}).ticks // 20160
 */
export function makeNote(pitches, dur, tup) {
  const full = {type: dur.type, dots: dur.dots ?? 0};
  const ratio = tup ? {actual: tup.actual, normal: tup.normal} : {};
  return {id: newId('e'), kind: 'note', dur: full, ticks: ticksOf({...full, ...ratio}), ...(tup && {tup: {...tup}}),
    notes: pitches.map(pitch => ({id: newId('n'), pitch: {step: pitch.step, alter: pitch.alter ?? 0, octave: pitch.octave}, tieNext: false}))};
}

/**
 * Pure function. The last bar that exists at or before `index` (a bar about to be added has no entry yet and inherits from the bar before it).
 * @example last({measures: [1, 2, 3]}, 5) // 2
 * @example last({measures: [1, 2, 3]}, 1) // 1
 */
const last = (score, index) => Math.min(index, score.measures.length - 1);

/**
 * Pure function. Time signature in force at a bar.
 * @param {object} score
 * @param {number} index
 * @returns {{num: number, den: number}}
 */
export function timeAt(score, index) {
  for (let i = last(score, index); i >= 0; i--) if (score.measures[i].time) return score.measures[i].time;
  return DEFAULT_TIME;
}

/** Pure function. Key signature in force at a bar: {fifths, minor}. */
export function keyAt(score, index) {
  for (let i = last(score, index); i >= 0; i--) if (score.measures[i].key) return score.measures[i].key;
  return {fifths: 0, minor: false};
}

/** Pure function. Clef in force at a bar on a staff (global staff index). */
export function clefAt(score, staffIndex, measureIndex) {
  for (let i = last(score, measureIndex); i >= 0; i--) if (score.measures[i].clefs?.[staffIndex]) return score.measures[i].clefs[staffIndex];
  return score.staves[staffIndex].clef;
}

/** Pure function. Tempo in force at a bar: {bpm, unit, dotted}. */
export function tempoAt(score, index) {
  for (let i = last(score, index); i >= 0; i--) if (score.measures[i].tempo) return score.measures[i].tempo;
  return {bpm: 100, unit: 'quarter', dotted: false};
}

/**
 * Pure function. Length of a bar in ticks (a pickup bar is shorter).
 * @param {object} score
 * @param {number} index
 * @returns {number}
 * @example measureLength({measures: [{time: {num: 3, den: 4}}]}, 0) // 60480
 */
export function measureLength(score, index) {
  return score.measures[index]?.pickup ?? measureTicks(timeAt(score, index));
}

/**
 * Pure function. Start tick of each event of a voice.
 * @param {object[]} events
 * @returns {number[]}
 * @example voiceStarts([{ticks: 10}, {ticks: 5}]) // [0, 10]
 */
export function voiceStarts(events) {
  let at = 0;
  return events.map(event => { const start = at; at += event.ticks; return start; });
}

/**
 * Near-pure function (new ids). Fill/normalise one voice so it covers exactly `length` ticks: gaps become rests, runs of rests
 * are merged and re-split along the beat, and a lone full-bar rest becomes a whole-bar rest. Throws if the notes already
 * overrun the bar. Returns [] for a voice above the first that holds only rests.
 * @param {object[]} events
 * @param {number} length
 * @param {{num: number, den: number}} time
 * @param {number} voiceNo 0-based
 * @returns {object[]}
 */
export function normalizeVoice(events, length, time, voiceNo) {
  const total = events.reduce((sum, event) => sum + event.ticks, 0);
  if (total > length) throw new Error(`Voice overruns its bar by ${total - length} ticks`);
  const padded = total < length ? [...events, ...makeRests(length - total, time, total)] : events;
  const out = [];
  let at = 0, run = [];
  const flush = () => {
    if (!run.length) return;
    const ticks = run.reduce((sum, event) => sum + event.ticks, 0), start = at - ticks;
    if (ticks === length && start === 0) out.push(makeMeasureRest(length));
    else out.push(...makeRests(ticks, time, start));
    run = [];
  };
  for (const event of padded) {
    at += event.ticks;
    if (event.kind === 'rest' && !event.tup && !event.keep) run.push(event);
    else { flush(); out.push(event); }
  }
  flush();
  const onlyRests = out.every(event => event.kind === 'rest');
  return voiceNo > 0 && onlyRests ? [] : out;
}

/**
 * Near-pure function (new ids). A blank measure for every staff of the score.
 * @param {object} score
 * @param {number} index Where it will sit (for its time signature)
 * @returns {object}
 */
export function blankMeasure(score, index) {
  const length = measureLength(score, index), time = timeAt(score, index);
  return {id: newId('m'), staves: score.staves.map(() => ({voices: Array.from({length: VOICES_PER_STAFF}, (_, v) => (v === 0 ? normalizeVoice([], length, time, 0) : []))}))};
}

/**
 * Near-pure function. Build a new empty score.
 * @param {{title?: string, composer?: string, parts: Array<{name: string, abbr?: string, instrument?: string, clefs: string[]}>, time?: object, fifths?: number, minor?: boolean, bpm?: number, measureCount?: number, pickup?: number}} options
 * @returns {object}
 * @example newScore({parts: [{name: 'Piano', clefs: ['treble', 'bass']}]}).staves.length // 2
 */
export function newScore({title = '', composer = '', subtitle = '', parts, time = DEFAULT_TIME, fifths = 0, minor = false, bpm = 100, measureCount = 8, pickup}) {
  const score = {meta: {title, subtitle, composer, lyricist: '', copyright: ''}, parts: [], staves: [], measures: []};
  parts.forEach((part, partIndex) => {
    score.parts.push({id: `P${partIndex + 1}`, name: part.name, abbr: part.abbr ?? part.name.slice(0, 4) + '.', staffCount: part.clefs.length});
    part.clefs.forEach(clef => score.staves.push({id: newId('s'), partIndex, clef: CLEFS[clef], instrument: part.instrument ?? 'piano', volume: 0.8, pan: 0, mute: false, solo: false}));
  });
  for (let i = 0; i < measureCount + (pickup ? 1 : 0); i++) {
    const isPickup = pickup && i === 0;
    score.measures.push({id: newId('m'), staves: []});
    if (i === 0) Object.assign(score.measures[0], {time: {...time}, key: {fifths, minor}, tempo: {bpm, unit: 'quarter', dotted: false}});
    if (isPickup) score.measures[0].pickup = pickup;
    score.measures[i].staves = blankMeasure(score, i).staves;
  }
  return score;
}

/**
 * Pure function. Every event of the score with its address, in bar order, then staff, then voice.
 * @param {object} score
 * @returns {Generator<{event: object, measure: number, staff: number, voice: number, index: number, start: number}>}
 */
export function* eachEvent(score) {
  for (let measure = 0; measure < score.measures.length; measure++) {
    for (let staff = 0; staff < score.staves.length; staff++) {
      const {voices} = score.measures[measure].staves[staff];
      for (let voice = 0; voice < voices.length; voice++) {
        const starts = voiceStarts(voices[voice]);
        for (let index = 0; index < voices[voice].length; index++) yield {event: voices[voice][index], measure, staff, voice, index, start: starts[index]};
      }
    }
  }
}

const indexCache = new WeakMap();

/**
 * Query (cached per score object). Lookup tables from an id found in the drawn score to its place in the model.
 * @param {object} score
 * @returns {{events: Map<string, object>, notes: Map<string, {event: object, note: object, address: object}>, measures: Map<string, number>}}
 */
export function indexScore(score) {
  if (indexCache.has(score)) return indexCache.get(score);
  const events = new Map(), notes = new Map(), measures = new Map();
  score.measures.forEach((measure, i) => measures.set(measure.id, i));
  for (const address of eachEvent(score)) {
    events.set(address.event.id, address);
    for (const note of address.event.notes) notes.set(note.id, {event: address.event, note, address});
  }
  const index = {events, notes, measures};
  indexCache.set(score, index);
  return index;
}

/**
 * Pure function. Total length of the score in quarter notes.
 * @param {object} score
 * @returns {number}
 */
export function scoreQuarters(score) {
  return score.measures.reduce((sum, _, i) => sum + measureLength(score, i), 0) / TICKS_PER_QUARTER;
}

/**
 * Near-pure function (new ids). Fix up a whole score: every voice covers its bar, absent staves/voices exist. Used after import
 * and after any edit that may leave gaps.
 * @param {object} score Mutated in place
 * @returns {object} The same score
 */
export function normalizeScore(score) {
  score.measures.forEach((measure, i) => {
    const length = measureLength(score, i), time = timeAt(score, i);
    while (measure.staves.length < score.staves.length) measure.staves.push({voices: []});
    measure.staves.forEach(staff => {
      while (staff.voices.length < VOICES_PER_STAFF) staff.voices.push([]);
      staff.voices = staff.voices.map((voice, v) => (voice.length || v === 0 ? normalizeVoice(voice, length, time, v) : []));
    });
  });
  return score;
}
