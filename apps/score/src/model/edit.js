/**
 * Editing the score. Every function here is a Command: it changes the `score` it is given (the app passes a fresh clone, so
 * undo is just keeping the old one). A position is {staff, voice, measure, tick}: staff is the global staff index, voice 0-3,
 * tick counts from the bar's start. Voices always fill their bar, so an edit replaces a span and rests fill what is left.
 */
import {ticksOf, splitTicks, durFromTicks, tupletRatio, measureTicks, TICKS_PER_QUARTER} from './duration.js';
import {newId, makeNote, makeRests, normalizeVoice, normalizeScore, blankMeasure, measureLength, timeAt, keyAt, voiceStarts, indexScore, VOICES_PER_STAFF} from './score.js';
import {pitchToMidi, transposePitch, diatonicIndex, fromDiatonic} from './pitch.js';

/** Event fields that belong to the first piece of an event cut by a barline. */
const FIRST_PIECE_ONLY = ['artic', 'orn', 'fermata', 'arpeggio', 'dynamic', 'wedge', 'text', 'textBelow', 'chord', 'lyrics'];

/** Query. The events of one voice in one bar, or [] when the voice is unused. */
const voiceAt = (score, {staff, voice, measure}) => score.measures[measure].staves[staff].voices[voice];

/**
 * Command. Add empty bars at the end until bar `measure` exists.
 * @param {object} score
 * @param {number} measure
 * @returns {void}
 */
export function ensureMeasure(score, measure) {
  while (score.measures.length <= measure) score.measures.push(blankMeasure(score, score.measures.length));
}

/**
 * Pure function (new ids). Rests for a gap, or a note shortened to fit if the shortened length is a real note value.
 * @param {object} event
 * @param {number} from Tick inside the event where the kept part starts
 * @param {number} to Tick inside the event where it ends
 * @param {number} barOffset Tick of the event's start within the bar
 * @param {{num: number, den: number}} time
 * @returns {object[]}
 */
function fragment(event, from, to, barOffset, time) {
  const ticks = to - from;
  const dur = durFromTicks(ticks);
  if (event.kind === 'note' && dur && !event.tup) return [{...structuredClone(event), id: newId('e'), dur, ticks, notes: event.notes.map(note => ({...structuredClone(note), id: newId('n')}))}];
  return makeRests(ticks, time, barOffset + from);
}

/**
 * Pure function (new ids). A voice's events with the span [start, end) replaced by `insert`. Events cut by the span are
 * shortened or turned into rests; a tuplet touched by the span is replaced whole.
 * @param {object[]} events A full bar of events
 * @param {number} start
 * @param {number} end
 * @param {object[]} insert Events that exactly fill [start, end), or fewer (rests fill the rest)
 * @param {{num: number, den: number}} time
 * @returns {object[]} Not yet normalised
 */
export function spliceVoice(events, start, end, insert, time) {
  const starts = voiceStarts(events);
  let from = start, to = end;
  events.forEach((event, i) => {
    const eventEnd = starts[i] + event.ticks;
    if (event.tup && starts[i] < to && eventEnd > from) {
      for (const peer of events.filter(other => other.tup?.id === event.tup.id)) {
        const at = starts[events.indexOf(peer)];
        from = Math.min(from, at);
        to = Math.max(to, at + peer.ticks);
      }
    }
  });
  const before = [], after = [];
  events.forEach((event, i) => {
    const s = starts[i], e = s + event.ticks;
    if (e <= from) before.push(event);
    else if (s >= to) after.push(event);
    else {
      if (s < from) before.push(...fragment(event, 0, from - s, s, time));
      if (e > to) after.push(...fragment(event, to - s, event.ticks, s, time));
    }
  });
  const used = insert.reduce((sum, event) => sum + event.ticks, 0);
  const gap = (to - from) - used;
  const filler = gap > 0 ? makeRests(gap, time, from + used) : [];
  return [...before, ...insert, ...filler, ...after];
}

/**
 * Command. Write `event` into a voice at a position, overwriting what is there. An event that runs past the barline is
 * cut into tied pieces that continue in the next bar (added when missing). Tuplet members must fit in the bar.
 * @param {object} score
 * @param {{staff: number, voice: number, measure: number, tick: number}} at
 * @param {object} event A note or rest from makeNote / makeRests
 * @returns {{staff: number, voice: number, measure: number, tick: number, ids: string[]}} Where the next event goes; ids: event ids written
 */
export function putEvent(score, at, event) {
  let {measure, tick} = at;
  let left = event.ticks;
  const ids = [];
  let firstPiece = true;
  while (left > 0) {
    ensureMeasure(score, measure);
    const length = measureLength(score, measure), time = timeAt(score, measure);
    const here = Math.min(left, length - tick);
    if (event.tup && here < left) throw new Error('A tuplet must fit inside one bar');
    const pieces = event.tup ? [event] : splitTicks(tick, here, time, event.kind === 'rest' && !event.measureRest).map(dur => pieceOf(event, dur));
    const lastOfAll = here === left;
    pieces.forEach((piece, i) => {
      const isFirst = firstPiece && i === 0, isLast = lastOfAll && i === pieces.length - 1;
      if (!isFirst) for (const key of FIRST_PIECE_ONLY) delete piece[key];
      if (piece.slurs) piece.slurs = piece.slurs.filter(slur => (slur.type === 'start' ? isFirst : isLast));
      if (!isLast) for (const note of piece.notes) note.tieNext = true;
      ids.push(piece.id);
    });
    const voiceEvents = voiceAt(score, {staff: at.staff, voice: at.voice, measure});
    const base = voiceEvents.length ? voiceEvents : normalizeVoice([], length, time, 0);
    const spliced = spliceVoice(base, tick, tick + here, pieces, time);
    score.measures[measure].staves[at.staff].voices[at.voice] = normalizeVoice(spliced, length, time, at.voice);
    firstPiece = false;
    left -= here;
    tick += here;
    if (tick >= length && left >= 0) { measure += 1; tick = 0; }
  }
  return {staff: at.staff, voice: at.voice, measure, tick, ids};
}

/**
 * Command. Write a whole tuplet group (all its members, in order) at a position. A group that would run past the barline cannot
 * stay a tuplet: it becomes one plain event as long as the whole group (its first member's notes), tied across by putEvent.
 * @param {object} score
 * @param {{staff: number, voice: number, measure: number, tick: number}} at
 * @param {object[]} group Consecutive events sharing one `tup.id`
 * @returns {{staff: number, voice: number, measure: number, tick: number, ids: string[]}} Where the next event goes; ids written
 */
export function putGroup(score, at, group) {
  const total = group.reduce((sum, event) => sum + event.ticks, 0);
  ensureMeasure(score, at.measure);
  const length = measureLength(score, at.measure), time = timeAt(score, at.measure);
  if (at.tick + total > length) {
    const plain = {...structuredClone(group[0]), id: newId('e'), ticks: total, dur: durFromTicks(total) ?? group[0].dur, keep: false};
    delete plain.tup;
    plain.notes = plain.notes.map(note => ({...note, id: newId('n')}));
    return putEvent(score, at, plain);
  }
  const voiceEvents = voiceAt(score, at);
  const base = voiceEvents.length ? voiceEvents : normalizeVoice([], length, time, 0);
  score.measures[at.measure].staves[at.staff].voices[at.voice] = normalizeVoice(spliceVoice(base, at.tick, at.tick + total, group, time), length, time, at.voice);
  const end = at.tick + total;
  return {staff: at.staff, voice: at.voice, measure: end >= length ? at.measure + 1 : at.measure, tick: end >= length ? 0 : end, ids: group.map(event => event.id)};
}

/**
 * Command. Write events one after another from a position (overwriting), keeping each tuplet group together.
 * @param {object} score
 * @param {{staff: number, voice: number, measure: number, tick: number}} at
 * @param {object[]} events
 * @returns {{staff: number, voice: number, measure: number, tick: number, ids: string[]}} Where the next event goes; ids written
 */
export function putStream(score, at, events) {
  let position = {...at, ids: []};
  const ids = [];
  for (let i = 0; i < events.length;) {
    const tup = events[i].tup;
    let end = i + 1;
    while (tup && end < events.length && events[end].tup?.id === tup.id) end += 1;
    position = tup ? putGroup(score, position, events.slice(i, end)) : putEvent(score, position, events[i]);
    ids.push(...position.ids);
    i = end;
  }
  return {...position, ids};
}

/** Pure function (new ids). A copy of an event with another notated duration (tuplet ratio dropped when it is split). */
function pieceOf(event, dur) {
  const copy = structuredClone(event);
  copy.id = newId('e');
  copy.dur = dur;
  copy.ticks = ticksOf(dur);
  delete copy.tup;
  copy.notes = copy.notes.map(note => ({...note, id: newId('n')}));
  return copy;
}

/**
 * Command. Replace events by rests (a delete in a voice). The events keep their time; chords lose only `onlyNoteId` when given.
 * @param {object} score
 * @param {string[]} eventIds
 * @param {string} [onlyNoteId] Remove just this note from its chord
 * @returns {void}
 */
export function deleteEvents(score, eventIds, onlyNoteId) {
  const index = indexScore(score);
  for (const id of eventIds) {
    const address = index.events.get(id);
    if (!address) continue;
    const {event} = address;
    const voice = voiceAt(score, address);
    const at = voice.findIndex(other => other.id === id);
    if (at < 0) continue;
    if (onlyNoteId && event.notes.length > 1) { voice[at].notes = voice[at].notes.filter(note => note.id !== onlyNoteId); continue; }
    const length = measureLength(score, address.measure), time = timeAt(score, address.measure);
    const start = address.start;
    const replaced = event.tup ? voice.map(other => (other.tup?.id === event.tup.id ? {kind: 'rest', id: newId('r'), dur: other.dur, ticks: other.ticks, tup: other.tup, notes: []} : other)) : null;
    const next = replaced ?? spliceVoice(voice, start, start + event.ticks, [], time);
    score.measures[address.measure].staves[address.staff].voices[address.voice] = normalizeVoice(next, length, time, address.voice);
  }
}

/**
 * Command. Give a note another pitch.
 * @param {object} score
 * @param {string} noteId
 * @param {{step: string, alter?: number, octave: number}} pitch
 * @returns {void}
 */
export function setPitch(score, noteId, pitch) {
  const found = indexScore(score).notes.get(noteId);
  if (!found) throw new Error(`No note ${noteId}`);
  found.note.pitch = {step: pitch.step, alter: pitch.alter ?? 0, octave: pitch.octave};
  delete found.note.accidental;
}

/**
 * Command. Move notes by semitones (spelled for the key) or by letter steps.
 * @param {object} score
 * @param {string[]} noteIds
 * @param {{semitones?: number, steps?: number}} move
 * @returns {void}
 */
export function movePitches(score, noteIds, {semitones = 0, steps = 0}) {
  const index = indexScore(score);
  for (const id of noteIds) {
    const {note, address} = index.notes.get(id);
    const fifths = keyAt(score, address.measure).fifths;
    note.pitch = steps ? fromDiatonic(diatonicIndex(note.pitch) + steps, 0) : transposePitch(note.pitch, semitones, fifths);
    if (steps) note.pitch.alter = alterForKey(fifths, note.pitch.step);
  }
}

/** Pure function. Alteration a key signature gives a letter. */
function alterForKey(fifths, step) {
  const order = ['F', 'C', 'G', 'D', 'A', 'E', 'B'], at = order.indexOf(step);
  if (fifths > 0) return at < fifths ? 1 : 0;
  return fifths < 0 && at >= 7 + fifths ? -1 : 0;
}

/**
 * Command. Add a pitch to an existing event (a chord note). Does nothing if the pitch is already in the chord.
 * @param {object} score
 * @param {string} eventId
 * @param {{step: string, alter?: number, octave: number}} pitch
 * @returns {string|null} The new note's id, or null
 */
export function addChordNote(score, eventId, pitch) {
  const address = indexScore(score).events.get(eventId);
  if (!address || address.event.kind !== 'note') return null;
  if (address.event.notes.some(note => pitchToMidi(note.pitch) === pitchToMidi(pitch))) return null;
  const note = {id: newId('n'), pitch: {step: pitch.step, alter: pitch.alter ?? 0, octave: pitch.octave}, tieNext: false};
  address.event.notes.push(note);
  address.event.notes.sort((a, b) => pitchToMidi(a.pitch) - pitchToMidi(b.pitch));
  return note.id;
}

/**
 * Command. Change the notated length of an event in place: it overwrites what follows, or leaves rests.
 * @param {object} score
 * @param {string} eventId
 * @param {{type: string, dots?: number}} dur
 * @returns {{id: string, measure: number}|null} Where the changed event lies
 */
export function setDuration(score, eventId, dur) {
  const address = indexScore(score).events.get(eventId);
  if (!address) return null;
  const {event} = address;
  const next = {...structuredClone(event), dur: {type: dur.type, dots: dur.dots ?? 0}};
  delete next.tup;
  next.ticks = ticksOf(next.dur);
  next.id = event.id;
  next.measureRest = false;
  const at = {staff: address.staff, voice: address.voice, measure: address.measure, tick: address.start};
  if (event.kind === 'rest') return putEvent(score, at, {...next, notes: []}).ids[0] ? {id: eventId, measure: address.measure} : null;
  const result = putEvent(score, at, next);
  return {id: result.ids[0], measure: address.measure};
}

/**
 * Command. Turn an event into a tuplet of `count` notes taking its place in time (a quarter becomes a triplet of eighths).
 * The first member keeps the pitch; the others are rests to fill in.
 * @param {object} score
 * @param {string} eventId
 * @param {number} count
 * @returns {string[]} Ids of the members
 */
export function makeTuplet(score, eventId, count) {
  const address = indexScore(score).events.get(eventId);
  if (!address) throw new Error(`No event ${eventId}`);
  const {event} = address;
  if (event.tup) throw new Error('This note is already in a tuplet');
  const ratio = tupletRatio(count);
  const memberDur = durFromTicks(event.ticks / ratio.normal);
  if (!memberDur) throw new Error(`Cannot divide ${event.dur.type} into a ${count}-tuplet`);
  const tup = {id: newId('t'), ...ratio};
  const members = Array.from({length: count}, (_, i) => {
    if (i === 0 && event.kind === 'note') {
      const first = makeNote(event.notes.map(note => note.pitch), memberDur, tup);
      Object.assign(first, {artic: event.artic, orn: event.orn, dynamic: event.dynamic, chord: event.chord, lyrics: event.lyrics, slurs: event.slurs, text: event.text});
      return Object.fromEntries(Object.entries(first).filter(([, value]) => value !== undefined));
    }
    return {id: newId('r'), kind: 'rest', dur: memberDur, ticks: ticksOf({...memberDur, ...ratio}), tup, notes: [], keep: true};
  });
  const length = measureLength(score, address.measure), time = timeAt(score, address.measure);
  const voice = voiceAt(score, address);
  const spliced = spliceVoice(voice, address.start, address.start + event.ticks, members, time);
  score.measures[address.measure].staves[address.staff].voices[address.voice] = normalizeVoice(spliced, length, time, address.voice);
  return members.map(member => member.id);
}

/**
 * Command. Remove the tuplet an event belongs to, turning its members into plain rests (the notes are dropped).
 * @param {object} score
 * @param {string} eventId
 * @returns {void}
 */
export function breakTuplet(score, eventId) {
  const address = indexScore(score).events.get(eventId);
  if (!address?.event.tup) return;
  const id = address.event.tup.id;
  const voice = voiceAt(score, address);
  const total = voice.filter(event => event.tup?.id === id).reduce((sum, event) => sum + event.ticks, 0);
  const first = voice.findIndex(event => event.tup?.id === id);
  const start = voiceStarts(voice)[first];
  const length = measureLength(score, address.measure), time = timeAt(score, address.measure);
  const next = spliceVoice(voice, start, start + total, [], time);
  score.measures[address.measure].staves[address.staff].voices[address.voice] = normalizeVoice(next, length, time, address.voice);
}

/**
 * Command. Toggle a flag-like list item (articulation, ornament) on events.
 * @param {object} score
 * @param {string[]} eventIds
 * @param {'artic'|'orn'} field
 * @param {string} name
 * @returns {void}
 */
export function toggleMark(score, eventIds, field, name) {
  const index = indexScore(score);
  const events = eventIds.map(id => index.events.get(id)?.event).filter(event => event?.kind === 'note');
  const allHave = events.length > 0 && events.every(event => event[field]?.includes(name));
  for (const event of events) {
    const list = new Set(event[field] ?? []);
    if (allHave) list.delete(name); else list.add(name);
    if (list.size) event[field] = [...list]; else delete event[field];
  }
}

/**
 * Command. Set (or clear, when it is already that value) a simple field on events: dynamic, fermata, text, arpeggio.
 * @param {object} score
 * @param {string[]} eventIds
 * @param {string} field
 * @param {*} value
 * @returns {void}
 */
export function toggleField(score, eventIds, field, value) {
  const index = indexScore(score);
  const events = eventIds.map(id => index.events.get(id)?.event).filter(Boolean);
  const allHave = events.length > 0 && events.every(event => event[field] === value);
  for (const event of events) if (allHave || value === undefined) delete event[field]; else event[field] = value;
}

/**
 * Command. Toggle a tie from each note of the events to the next note of the same pitch.
 * @param {object} score
 * @param {string[]} eventIds
 * @returns {void}
 */
export function toggleTie(score, eventIds) {
  const index = indexScore(score);
  const notes = eventIds.flatMap(id => index.events.get(id)?.event.notes ?? []);
  const allTied = notes.length > 0 && notes.every(note => note.tieNext);
  for (const note of notes) note.tieNext = !allTied;
}

/**
 * Command. Put a slur over events (first to last, in time order), or remove the slurs that start on the first.
 * @param {object} score
 * @param {string[]} eventIds
 * @returns {void}
 */
export function toggleSlur(score, eventIds) {
  const index = indexScore(score);
  const events = eventIds.map(id => index.events.get(id)?.event).filter(event => event?.kind === 'note');
  if (events.length < 2) return;
  const [first, last] = [events[0], events.at(-1)];
  const hasSlur = first.slurs?.some(slur => slur.type === 'start');
  if (hasSlur) { first.slurs = first.slurs.filter(slur => slur.type !== 'start'); if (!first.slurs.length) delete first.slurs; return; }
  const number = 1 + Math.max(0, ...(events.flatMap(event => event.slurs ?? []).map(slur => slur.number ?? 1)));
  first.slurs = [...(first.slurs ?? []), {type: 'start', number}];
  last.slurs = [...(last.slurs ?? []), {type: 'stop', number}];
}

/**
 * Command. Put a hairpin (crescendo or diminuendo) from the first to the last event, or remove it.
 * @param {object} score
 * @param {string[]} eventIds
 * @param {'crescendo'|'diminuendo'} kind
 * @returns {void}
 */
export function toggleHairpin(score, eventIds, kind) {
  const index = indexScore(score);
  const events = eventIds.map(id => index.events.get(id)?.event).filter(Boolean);
  if (events.length < 2) return;
  const first = events[0], last = events.at(-1);
  if (first.wedge?.type === kind) { delete first.wedge; if (last.wedge?.type === 'stop') delete last.wedge; return; }
  first.wedge = {type: kind, number: 1};
  last.wedge = {type: 'stop', number: 1};
}

/**
 * Command. Set the lyric syllable of an event for a verse. Empty text clears it.
 * @param {object} score
 * @param {string} eventId
 * @param {number} verse
 * @param {string} text
 * @param {'single'|'begin'|'middle'|'end'} syllabic
 * @returns {void}
 */
export function setLyric(score, eventId, verse, text, syllabic = 'single') {
  const event = indexScore(score).events.get(eventId)?.event;
  if (!event || event.kind !== 'note') return;
  const rest = (event.lyrics ?? []).filter(lyric => lyric.verse !== verse);
  const lyrics = text ? [...rest, {verse, text, syllabic}].sort((a, b) => a.verse - b.verse) : rest;
  if (lyrics.length) event.lyrics = lyrics; else delete event.lyrics;
}

/**
 * Command. Change one bar's time signature and re-flow the music of every staff from there to the next time change.
 * @param {object} score
 * @param {number} measure
 * @param {{num: number, den: number}} time
 * @returns {void}
 */
export function setTimeSignature(score, measure, time) {
  const end = score.measures.findIndex((m, i) => i > measure && m.time);
  const stop = end < 0 ? score.measures.length : end;
  const streams = flatten(score, measure, stop);
  score.measures[measure].time = {...time};
  if (measure > 0 && JSON.stringify(timeAt(score, measure - 1)) === JSON.stringify(time)) delete score.measures[measure].time;
  refill(score, measure, stop, streams);
}

/** Query. For every staff and voice, the events of bars [from, to) as one stream (whole-bar rests become plain rests). */
function flatten(score, from, to) {
  return score.staves.map((_, staff) => Array.from({length: VOICES_PER_STAFF}, (__, voice) => {
    const stream = [];
    for (let m = from; m < to; m++) {
      const events = voiceAt(score, {staff, voice, measure: m});
      const full = events.length ? events : [{kind: 'rest', id: 'x', ticks: measureLength(score, m), notes: [], measureRest: true}];
      for (const event of full) stream.push(event.measureRest ? {...event, measureRest: false, ticks: event.ticks, dur: durFromTicks(event.ticks) ?? {type: 'whole', dots: 0}} : event);
    }
    return stream;
  }));
}

/** Command. Pour flattened streams back into bars [from, to) of the new length, adding bars when the music needs more. */
function refill(score, from, to, streams) {
  const totalTicks = streams[0][0].reduce((sum, event) => sum + event.ticks, 0);
  let covered = 0, m = from;
  while (covered < totalTicks) { covered += measureLength(score, m); m += 1; }
  const barCount = Math.max(m - from, 1);
  const extra = barCount - (to - from);
  if (extra > 0) for (let i = 0; i < extra; i++) score.measures.splice(to + i, 0, blankMeasure(score, to + i));
  else if (extra < 0) score.measures.splice(from + barCount, -extra);
  score.staves.forEach((_, staff) => {
    for (let voice = 0; voice < VOICES_PER_STAFF; voice++) {
      for (let i = from; i < from + barCount; i++) score.measures[i].staves[staff].voices[voice] = [];
      if (!streams[staff][voice].some(event => event.kind === 'note') && voice > 0) continue;
      putStream(score, {staff, voice, measure: from, tick: 0}, streams[staff][voice].map(event => (event.kind === 'rest' ? {...event, id: newId('r')} : event)));
    }
  });
  normalizeScore(score);
}

/**
 * Command. Insert empty bars before bar `at`.
 * @param {object} score
 * @param {number} at
 * @param {number} count
 * @returns {void}
 */
export function insertMeasures(score, at, count) {
  for (let i = 0; i < count; i++) score.measures.splice(at + i, 0, blankMeasure(score, at + i));
}

/**
 * Command. Delete bars [from, to] (inclusive). A time or key signature, tempo or clef on a deleted bar moves to the bar that takes its place.
 * @param {object} score
 * @param {number} from
 * @param {number} to
 * @returns {void}
 */
export function deleteMeasures(score, from, to) {
  if (to - from + 1 >= score.measures.length) throw new Error('A score needs at least one bar');
  const removed = score.measures.slice(from, to + 1);
  score.measures.splice(from, to - from + 1);
  const carry = score.measures[from] ?? score.measures[from - 1];
  for (const field of ['time', 'key', 'tempo']) {
    const last = [...removed].reverse().find(measure => measure[field]);
    if (last && carry && !carry[field] && from < score.measures.length) carry[field] = last[field];
  }
  if (from === 0 && !score.measures[0].time) score.measures[0].time = removed.find(measure => measure.time)?.time ?? {num: 4, den: 4};
  if (from === 0 && !score.measures[0].key) score.measures[0].key = removed.find(measure => measure.key)?.key ?? {fifths: 0, minor: false};
}

/**
 * Command. Transpose events (or the whole score when `eventIds` is null) by semitones; a key signature moves along when
 * `keys` is true.
 * @param {object} score
 * @param {string[]|null} eventIds
 * @param {number} semitones
 * @param {boolean} [keys]
 * @returns {void}
 */
export function transpose(score, eventIds, semitones, keys = false) {
  const index = indexScore(score);
  const targets = eventIds ? eventIds.map(id => index.events.get(id)).filter(Boolean) : [...index.events.values()];
  const fifthsOf = semitones => ((semitones * 7) % 12 + 12) % 12;  // circle-of-fifths steps for a semitone shift (7 per semitone, mod 12)
  let shift = 0;
  if (keys) {
    const delta = fifthsOf(semitones);
    shift = delta > 6 ? delta - 12 : delta;
    for (const measure of score.measures) if (measure.key) measure.key = {...measure.key, fifths: wrapFifths(measure.key.fifths + shift)};
  }
  for (const {event, measure} of targets) {
    const fifths = keyAt(score, measure).fifths;
    for (const note of event.notes) note.pitch = transposePitch(note.pitch, semitones, fifths);
  }
}

/** Pure function. A key signature number folded into -7..7 (a shift past seven sharps wraps to the flat side). */
const wrapFifths = value => (value > 7 ? value - 12 : value < -7 ? value + 12 : value);

/**
 * Command. Set the key signature at a bar (null removes the change).
 * @param {object} score
 * @param {number} measure
 * @param {{fifths: number, minor: boolean}|null} key
 * @returns {void}
 */
export function setKey(score, measure, key) {
  if (key) score.measures[measure].key = {...key};
  else if (measure > 0) delete score.measures[measure].key;
}

/**
 * Command. Set the clef at a bar on a staff.
 * @param {object} score
 * @param {number} measure
 * @param {number} staff
 * @param {object} clef
 * @returns {void}
 */
export function setClef(score, measure, staff, clef) {
  if (measure === 0) { score.staves[staff].clef = {...clef}; delete score.measures[0].clefs?.[staff]; return; }
  score.measures[measure].clefs = {...(score.measures[measure].clefs ?? {}), [staff]: {...clef}};
}

/**
 * Command. Tempo mark at a bar.
 * @param {object} score
 * @param {number} measure
 * @param {{bpm: number, unit: string, dotted: boolean, text?: string}|null} tempo
 * @returns {void}
 */
export function setTempo(score, measure, tempo) {
  if (tempo) score.measures[measure].tempo = {...tempo};
  else delete score.measures[measure].tempo;
}

/**
 * Command. Toggle repeat start or end on a bar.
 * @param {object} score
 * @param {number} measure
 * @param {'start'|'end'} which
 * @returns {void}
 */
export function toggleRepeat(score, measure, which) {
  const bar = score.measures[measure];
  if (which === 'start') { if (bar.repeatStart) delete bar.repeatStart; else bar.repeatStart = true; return; }
  if (bar.repeatEnd) delete bar.repeatEnd; else bar.repeatEnd = 2;
}

/**
 * Command. Make bars [from, to] a numbered ending (volta bracket), or remove the one starting at `from`.
 * @param {object} score
 * @param {number} from
 * @param {number} to
 * @param {number[]} numbers e.g. [1] or [1, 2]
 * @returns {void}
 */
export function toggleVolta(score, from, to, numbers) {
  const start = score.measures[from];
  if (start.endingStart) {
    const stopAt = score.measures.findIndex((m, i) => i >= from && m.endingStop);
    delete start.endingStart;
    if (stopAt >= 0) delete score.measures[stopAt].endingStop;
    return;
  }
  start.endingStart = [...numbers];
  const type = score.measures[to].repeatEnd ? 'stop' : 'discontinue';
  score.measures[to].endingStop = {numbers: [...numbers], type};
}

/**
 * Command. Set a bar's closing barline ('double', 'final', 'dashed', or null for normal).
 * @param {object} score
 * @param {number} measure
 * @param {string|null} style
 * @returns {void}
 */
export function setBarline(score, measure, style) {
  if (style) score.measures[measure].barline = style; else delete score.measures[measure].barline;
}

/**
 * Pure function. The pitch whose key signature letter lies `steps` ladder steps above `pitch`.
 * @param {object} pitch
 * @param {number} steps
 * @returns {object}
 * @example stepPitch({step: 'C', octave: 4}, 2) // {step: 'E', alter: 0, octave: 4}
 */
export function stepPitch(pitch, steps) {
  return fromDiatonic(diatonicIndex(pitch) + steps, 0);
}

export {TICKS_PER_QUARTER, measureTicks};

/**
 * Command. Add a part (one or more staves) below the existing ones, with empty bars.
 * @param {object} score
 * @param {{name: string, abbr?: string, instrument: string, clefs: object[]}} part clefs: one clef object per staff
 * @returns {void}
 */
export function addPart(score, {name, abbr, instrument, clefs}) {
  const partIndex = score.parts.length;
  score.parts.push({id: `P${partIndex + 1}`, name, abbr: abbr ?? `${name.slice(0, 4)}.`, staffCount: clefs.length});
  clefs.forEach(clef => score.staves.push({id: newId('s'), partIndex, clef: {...clef}, instrument, volume: 0.8, pan: 0, mute: false, solo: false}));
  score.measures.forEach((measure, i) => { const blank = blankMeasure(score, i); measure.staves = blank.staves.map((staff, s) => measure.staves[s] ?? staff); });
}

/**
 * Command. Remove a part and its staves. The score keeps at least one part.
 * @param {object} score
 * @param {number} partIndex
 * @returns {void}
 */
export function removePart(score, partIndex) {
  if (score.parts.length < 2) throw new Error('A score needs at least one part');
  const first = score.staves.findIndex(staff => staff.partIndex === partIndex), count = score.parts[partIndex].staffCount;
  score.staves.splice(first, count);
  score.parts.splice(partIndex, 1);
  score.staves.forEach(staff => { if (staff.partIndex > partIndex) staff.partIndex -= 1; });
  score.parts.forEach((part, i) => { part.id = `P${i + 1}`; });
  for (const measure of score.measures) {
    measure.staves.splice(first, count);
    if (measure.clefs) measure.clefs = Object.fromEntries(Object.entries(measure.clefs).filter(([s]) => Number(s) < first || Number(s) >= first + count).map(([s, clef]) => [Number(s) >= first + count ? Number(s) - count : Number(s), clef]));
  }
}
