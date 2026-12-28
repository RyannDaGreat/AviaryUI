/**
 * What the user can do to the score: select, enter notes, edit, copy and paste. Each function is a Command on the store
 * (it changes the score through store.commit, or the selection and caret). Failures are shown in the status line, never swallowed.
 */
import {store} from './store.svelte.js';
import {makeNote, eachEvent, voiceStarts, keyAt, clefAt, measureLength, newId, indexScore} from './model/score.js';
import * as edit from './model/edit.js';
import {nearestPitch, bottomLineIndex, fromDiatonic, pitchToMidi, diatonicIndex} from './model/pitch.js';
import {ticksOf, tupletRatio, TYPE_BY_KEY} from './model/duration.js';
import {parseChord, formatChord} from './model/chords.js';
import {view} from './view.js';

/** Runs an edit and reports its error in the status line instead of letting it vanish. */
export function attempt(label, work) {
  try {
    return work();
  } catch (error) {
    store.say(`${label}: ${error.message}`, true);
    console.error(error);
    return undefined;
  }
}

// ---------------------------------------------------------------- selection

/** Query. The address {staff, voice, measure, start, event} of an event id. */
const addressOf = id => store.index.events.get(id) ?? null;

/** Command. Select one event (and the clicked note), or toggle/extend a selection. */
export function pickDrawn(id, {extend = false, toggle = false} = {}) {
  const noteHit = store.index.notes.get(id);
  const address = noteHit ? noteHit.address : addressOf(id);
  if (!address) return;
  const eventId = address.event.id;
  if (extend && store.selection.ids.length) return selectRange(store.selection.ids[0], eventId);
  if (toggle) {
    const has = store.selection.ids.includes(eventId);
    store.selection = {ids: has ? store.selection.ids.filter(other => other !== eventId) : [...store.selection.ids, eventId], noteId: noteHit?.note.id ?? null};
  } else store.selection = {ids: [eventId], noteId: noteHit?.note.id ?? null};
  store.caret = {staff: address.staff, voice: address.voice, measure: address.measure, tick: address.start};
  store.lastEventId = eventId;
}

/** Command. Select every event of a staff between two events (time order, all voices). */
function selectRange(fromId, toId) {
  const a = addressOf(fromId), b = addressOf(toId);
  if (!a || !b) return;
  const key = address => address.measure * 1e9 + address.start;
  const [low, high] = key(a) <= key(b) ? [key(a), key(b)] : [key(b), key(a)];
  const ids = [...eachEvent(store.score)].filter(address => address.staff === b.staff && key(address) >= low && key(address) <= high && address.event.kind === 'note' || (address.staff === b.staff && key(address) >= low && key(address) <= high)).map(address => address.event.id);
  store.selection = {ids, noteId: null};
}

/** Command. Select all events of a staff's bar (a click on empty staff), or extend/toggle. */
export function pickMeasure(staff, measure, {extend = false, toggle = false} = {}) {
  const ids = [...eachEvent(store.score)].filter(address => address.staff === staff && address.measure === measure).map(address => address.event.id);
  if (extend && store.selection.ids.length) {
    const first = addressOf(store.selection.ids[0]);
    const low = Math.min(first.measure, measure), high = Math.max(first.measure, measure);
    store.selection = {ids: [...eachEvent(store.score)].filter(address => address.staff === staff && address.measure >= low && address.measure <= high).map(address => address.event.id), noteId: null};
    return;
  }
  store.selection = {ids: toggle ? [...new Set([...store.selection.ids, ...ids])] : ids, noteId: null};
  store.caret = {staff, voice: 0, measure, tick: 0};
  store.lastEventId = null;
}

/** Command. Clear the selection. */
export function clearSelection() { store.selection = {ids: [], noteId: null}; }

/** Command. Select every event of the score. */
export function selectAll() {
  store.selection = {ids: [...eachEvent(store.score)].map(address => address.event.id), noteId: null};
}

/** Query. Bars covered by the selection (or the caret's bar when nothing is selected): [first, last]. */
export function selectedMeasures() {
  const measures = store.selectedEvents.map(address => address.measure);
  return measures.length ? [Math.min(...measures), Math.max(...measures)] : [store.caret.measure, store.caret.measure];
}

/** Query. Staff index of the selection, or the caret's staff. */
const targetStaff = () => store.selectedEvents[0]?.staff ?? store.caret.staff;

/** Command. Move the selection (or caret) to the next or previous event of the same staff and voice; Shift extends. */
export function stepSelection(direction, extend = false) {
  if (store.mode === 'input') return moveCaret(direction);
  const current = store.selectedEvents.at(direction > 0 ? -1 : 0) ?? null;
  const base = current ?? {staff: store.caret.staff, voice: store.caret.voice, measure: store.caret.measure, start: store.caret.tick};
  const run = [...eachEvent(store.score)].filter(address => address.staff === base.staff && address.voice === base.voice);
  const at = run.findIndex(address => address.measure === base.measure && address.start === base.start);
  const next = run[at + direction];
  if (!next) return;
  if (extend) store.selection = {ids: [...store.selection.ids, next.event.id], noteId: null};
  else store.selection = {ids: [next.event.id], noteId: next.event.notes[0]?.id ?? null};
  store.caret = {staff: next.staff, voice: next.voice, measure: next.measure, tick: next.start};
  store.lastEventId = next.event.id;
  const rect = view.rectOf(next.event.id);
  if (rect) view.reveal(rect);
}

/** Command. Jump the selection or caret by whole bars. */
export function stepMeasure(direction) {
  const staff = targetStaff();
  const measure = Math.max(0, Math.min(store.score.measures.length - 1, (store.selectedEvents[0]?.measure ?? store.caret.measure) + direction));
  if (store.mode === 'input') { store.caret = {...store.caret, staff, measure, tick: 0}; return; }
  pickMeasure(staff, measure);
}

// ------------------------------------------------------------- note input

/** Command. Start or stop note input; it starts at the selected event, else at the caret. */
export function toggleNoteInput() {
  if (store.mode === 'input') { store.mode = 'select'; return; }
  const first = store.selectedEvents[0];
  if (first) store.caret = {staff: first.staff, voice: first.voice, measure: first.measure, tick: first.start};
  store.mode = 'input';
  store.restEntry = false;
  store.accidental = 0;
  store.lastEventId = null;
  store.say('Note input: type A-G for pitch, 1-7 for length, R for a rest, Esc to stop');
}

/** Command. Leave note input, or clear the selection. */
export function escape() {
  if (store.mode === 'input') { store.mode = 'select'; return; }
  clearSelection();
}

/** Query. The pitch a letter means at the caret: nearest octave to the last note, with the key's accidental and any pending sharp/flat. */
function pitchForLetter(letter) {
  const {staff, measure} = store.caret;
  const last = store.lastEventId ? addressOf(store.lastEventId)?.event.notes.at(-1)?.pitch : null;
  const clef = clefAt(store.score, staff, measure);
  const middle = fromDiatonic(bottomLineIndex(clef) + 4);
  const pitch = nearestPitch(letter, last ?? middle, keyAt(store.score, measure).fifths);
  return applyAccidental(pitch);
}

/** Pure-ish query. Apply the pending accidental (sharp, flat, natural) to a pitch. */
function applyAccidental(pitch) {
  if (store.accidental === 0) return pitch;
  return {...pitch, alter: store.accidental === 2 ? 0 : store.accidental};
}

/** Command. After a note is entered, return to the key's own accidentals. */
const resetAccidental = () => { store.accidental = 0; };

/** Command. Keyboard note entry: in note input, write the note at the caret (Shift adds it to the last chord); otherwise change the selected notes' pitch to that letter. */
export function enterLetter(letter, asChord = false) {
  if (store.mode !== 'input') return setSelectedPitch(letter);
  attempt('Enter note', () => enterPitch(pitchForLetter(letter), asChord));
}

/** Command. Enter a given pitch at the caret in note input (from the keyboard, the mouse or a MIDI keyboard). */
export function enterPitch(pitch, asChord = false) {
  attempt('Enter note', () => {
    const chordTarget = asChord ? store.lastEventId : null;
    if (chordTarget && addressOf(chordTarget)?.event.kind === 'note') store.commit('Add chord note', draft => edit.addChordNote(draft, chordTarget, pitch));
    else if (store.restEntry) writeEvent(() => restEvent(store.duration), 'Enter rest');
    else writeEvent(() => makeNote([pitch], store.duration, null), 'Enter note');
    resetAccidental();
  });
}

/**
 * Pure function (new id). One rest event as long as a note value. putEvent splits it at beat lines when it must, so the whole length is written.
 * @param {{type: string, dots?: number}} dur
 * @returns {object}
 * @example restEvent({type: 'quarter'}).ticks // 20160
 */
const restEvent = dur => ({id: newId('r'), kind: 'rest', dur: {type: dur.type, dots: dur.dots ?? 0}, ticks: ticksOf(dur), notes: []});

/** Command. Write an event at the caret and advance; appends a bar when the music runs past the last one. */
function writeEvent(build, label) {
  const at = {...store.caret};
  const result = store.commit(label, draft => {
    const written = edit.putEvent(draft, at, build(draft));
    edit.ensureMeasure(draft, written.measure);
    return written;
  });
  store.caret = {staff: at.staff, voice: at.voice, measure: result.measure, tick: result.tick};
  store.lastEventId = result.ids[0];
  store.selection = {ids: [], noteId: null};
}

/** Command. Enter a rest at the caret (in note input) or turn the selected events into rests. */
export function enterRest() {
  if (store.mode === 'input') { attempt('Enter rest', () => writeEvent(() => restEvent(store.duration), 'Enter rest')); return; }
  deleteSelection();
}

/** Command. Mouse entry: a click in note input at a drawn position. */
export function mouseEnter(at, pitch, asChord) {
  attempt('Enter note', () => {
    store.caret = at;
    const hit = pickEventAt(at);
    if (asChord && hit && hit.event.kind === 'note') { store.commit('Add chord note', draft => edit.addChordNote(draft, hit.event.id, applyAccidental(pitch))); return; }
    if (store.restEntry) writeEvent(() => restEvent(store.duration), 'Enter rest');
    else writeEvent(() => makeNote([applyAccidental(pitch)], store.duration), 'Enter note');
    resetAccidental();
  });
}

/** Query. The event at an address (staff, voice, measure, tick). */
function pickEventAt({staff, voice, measure, tick}) {
  const events = store.score.measures[measure].staves[staff].voices[voice];
  const at = voiceStarts(events).findIndex(start => start === tick);
  return at < 0 ? null : {event: events[at]};
}

/** Command. Move the input caret to the previous or next event of its voice (across bars). Past the last event it rests at the end of the last bar. */
export function moveCaret(direction) {
  const {staff, voice, measure, tick} = store.caret;
  const useVoice = address => (store.score.measures[address.measure].staves[staff].voices[voice].length ? voice : 0);
  const run = [...eachEvent(store.score)].filter(address => address.staff === staff && address.voice === useVoice(address));
  const at = run.findIndex(address => address.measure === measure && address.start === tick);
  const base = at >= 0 ? at : run.findIndex(address => address.measure > measure || (address.measure === measure && address.start > tick));
  const target = run[Math.max(0, Math.min(run.length - 1, (base < 0 ? run.length : base) + direction))];
  if (target) store.caret = {staff, voice, measure: target.measure, tick: target.start};
}

/** Command. Backspace in note input: step back and turn the previous event into a rest. */
export function backspace() {
  if (store.mode !== 'input') return deleteSelection();
  moveCaret(-1);
  const hit = pickEventAt(store.caret);
  if (hit) attempt('Delete', () => store.commit('Delete', draft => edit.deleteEvents(draft, [hit.event.id])));
}

/** Command. Choose the note length: for the next entered note, and for the selected events when not in note input. */
export function setDurationKey(digit) {
  const type = TYPE_BY_KEY[digit];
  store.duration = {type, dots: 0};
  store.restEntry = false;
  applyDurationToSelection();
}

/** Command. Toggle a dot on the entry length (and the selection). */
export function toggleDot() {
  store.duration = {...store.duration, dots: store.duration.dots ? 0 : 1};
  applyDurationToSelection();
}

/** Command. Make the selected events as long as the chosen entry length. */
function applyDurationToSelection() {
  if (store.mode === 'input' || !store.selection.ids.length) return;
  attempt('Change length', () => {
    const ids = store.selection.ids, dur = store.duration;
    const next = [];
    store.commit('Change length', draft => {
      for (const id of ids) { const result = edit.setDuration(draft, id, dur); if (result) next.push(result.id); }
    });
    store.selection = {ids: next, noteId: null};
  });
}

/** Command. Pending accidental for the next note; with a selection, applies to the selected notes. */
export function setAccidental(value) {
  if (store.mode === 'input') { store.accidental = store.accidental === value ? 0 : value; return; }
  const noteIds = selectedNoteIds();
  if (!noteIds.length) { store.accidental = store.accidental === value ? 0 : value; return; }
  attempt('Accidental', () => store.commit('Accidental', draft => {
    for (const id of noteIds) {
      const {note} = indexScore(draft).notes.get(id);
      const key = keyAt(draft, indexScore(draft).notes.get(id).address.measure).fifths;
      const natural = nearestPitch(note.pitch.step, note.pitch, key);
      note.pitch = {...note.pitch, alter: value === 2 ? 0 : (note.pitch.alter === value ? natural.alter : value)};
    }
  }));
}

/** Query. Note ids of the selection: the clicked note, or all notes of the selected events. */
export function selectedNoteIds() {
  if (store.selection.noteId && store.selection.ids.length === 1) return [store.selection.noteId];
  return store.selectedEvents.flatMap(({event}) => event.notes.map(note => note.id));
}

/** Command. Move selected notes (or, in note input, the last entered note) by semitones or octaves. */
export function movePitch({semitones = 0, steps = 0}) {
  const ids = store.mode === 'input' && store.lastEventId ? (addressOf(store.lastEventId)?.event.notes.map(note => note.id) ?? []) : selectedNoteIds();
  if (!ids.length) return;
  attempt('Move pitch', () => store.commit('Move pitch', draft => edit.movePitches(draft, ids, {semitones, steps})));
}

/** Command. Set the pitch of the selected notes to a letter (selection mode). */
function setSelectedPitch(letter) {
  const ids = selectedNoteIds();
  if (!ids.length) return;
  attempt('Change pitch', () => store.commit('Change pitch', draft => {
    for (const id of ids) {
      const {note, address} = indexScore(draft).notes.get(id);
      note.pitch = applyAccidental(nearestPitch(letter, note.pitch, keyAt(draft, address.measure).fifths));
    }
  }));
  resetAccidental();
}

/** Command. Choose a voice 1-4: for the caret, and the selected notes move into it. */
export function chooseVoice(voice) {
  store.caret = {...store.caret, voice};
  const ids = store.selection.ids;
  if (store.mode === 'input' || !ids.length) return;
  attempt('Change voice', () => store.commit('Change voice', draft => {
    for (const id of ids) {
      const address = indexScore(draft).events.get(id);
      if (!address || address.voice === voice || address.event.kind !== 'note') continue;
      const copy = structuredClone(address.event);
      edit.deleteEvents(draft, [id]);
      edit.putEvent(draft, {staff: address.staff, voice, measure: address.measure, tick: address.start}, {...copy, id: newId('e')});
    }
  }));
}

/** Command. Move the caret to the staff above or below. */
export function moveStaff(direction) {
  const staff = Math.max(0, Math.min(store.score.staves.length - 1, store.caret.staff + direction));
  store.caret = {...store.caret, staff};
}

// -------------------------------------------------------------- editing

/** Command. Delete the selection (notes become rests; a single chord note is removed from its chord). */
export function deleteSelection() {
  const ids = store.selection.ids;
  if (!ids.length) return;
  attempt('Delete', () => {
    const onlyNote = store.selection.noteId && ids.length === 1 ? store.selection.noteId : undefined;
    store.commit('Delete', draft => edit.deleteEvents(draft, ids, onlyNote));
  });
}

/** Command. Toggle a tie on the selection. */
export const tie = () => withSelection('Tie', draft => edit.toggleTie(draft, store.selection.ids));
/** Command. Toggle a slur over the selection. */
export const slur = () => withSelection('Slur', draft => edit.toggleSlur(draft, store.selection.ids));
/** Command. Toggle an articulation on the selection. */
export const articulation = name => withSelection('Articulation', draft => edit.toggleMark(draft, store.selection.ids, 'artic', name));
/** Command. Toggle an ornament on the selection. */
export const ornament = name => withSelection('Ornament', draft => edit.toggleMark(draft, store.selection.ids, 'orn', name));
/** Command. Set a dynamic on the selection. */
export const dynamic = name => withSelection('Dynamic', draft => edit.toggleField(draft, store.selection.ids.slice(0, 1), 'dynamic', name));
/** Command. Toggle a fermata on the selection. */
export const fermata = () => withSelection('Fermata', draft => edit.toggleField(draft, store.selection.ids, 'fermata', true));
/** Command. Toggle an arpeggio on the selection. */
export const arpeggio = () => withSelection('Arpeggio', draft => edit.toggleField(draft, store.selection.ids, 'arpeggio', true));
/** Command. Toggle a hairpin from the first to the last selected event. */
export const hairpin = kind => withSelection('Hairpin', draft => edit.toggleHairpin(draft, store.selection.ids, kind));
/** Command. Make the selected event a tuplet of `count`. */
export const tuplet = count => withSelection('Tuplet', draft => edit.makeTuplet(draft, store.selection.ids[0], count));
/** Command. Turn grace-note state on or off for the selection. */
export const grace = () => withSelection('Grace note', draft => {
  const index = indexScore(draft);
  for (const id of store.selection.ids) { const event = index.events.get(id)?.event; if (event?.kind === 'note') { if (event.grace) { delete event.grace; event.ticks = ticksOf(event.dur); } else { event.grace = true; event.ticks = 0; } } }
});

/** Command. Run an edit on the selection with the standard error report; says so when nothing is selected. */
function withSelection(label, work) {
  if (!store.selection.ids.length) { store.say(`${label}: select a note first`); return; }
  attempt(label, () => store.commit(label, work));
}

/** Command. Fingering text on the selected notes (empty clears). */
export function setFingering(text) {
  const ids = selectedNoteIds();
  if (!ids.length) { store.say('Select a note first'); return; }
  attempt('Fingering', () => store.commit('Fingering', draft => {
    for (const id of ids) { const {note} = indexScore(draft).notes.get(id); if (text) note.fingering = text; else delete note.fingering; }
  }));
}

/** Command. Set text for the selected event: kind 'chord', 'text', 'lyric' (verse 1) from a typed string. Empty clears. */
export function setEventText(kind, value, verse = 1) {
  const id = store.selection.ids[0] ?? store.lastEventId;
  if (!id) { store.say('Select a note first'); return false; }
  return attempt('Text', () => {
    if (kind === 'chord' && value && !parseChord(value)) { store.say(`"${value}" is not a chord symbol (try Am7 or F#m/C#)`, true); return false; }
    store.commit(kind === 'chord' ? 'Chord symbol' : kind === 'lyric' ? 'Lyric' : 'Text', draft => {
      if (kind === 'lyric') return edit.setLyric(draft, id, verse, value.replace(/\s*-\s*$/, ''), /-\s*$/.test(value) ? 'begin' : 'single');
      const event = indexScore(draft).events.get(id)?.event;
      if (!event) return;
      if (kind === 'chord') { if (value) event.chord = parseChord(value); else delete event.chord; }
      else if (value) event.text = value; else delete event.text;
    });
    return true;
  });
}

/** Query. The current text of a kind on the selected event, for the editing prompt. */
export function currentEventText(kind, verse = 1) {
  const event = addressOf(store.selection.ids[0] ?? store.lastEventId)?.event;
  if (!event) return '';
  if (kind === 'chord') return event.chord ? formatChord(event.chord) : '';
  if (kind === 'lyric') return event.lyrics?.find(lyric => lyric.verse === verse)?.text ?? '';
  return event.text ?? '';
}

/** Command. Type lyrics along the notes: each space-separated word goes on the next note, "-" within a word splits syllables. */
export function setLyricsRun(text, verse = 1) {
  const first = store.selectedEvents[0] ?? addressOf(store.lastEventId);
  if (!first) { store.say('Select the first note of the line', true); return; }
  const syllables = text.trim().split(/\s+/).flatMap(word => { const parts = word.split('-').filter(Boolean); return parts.map((part, i) => ({text: part, syllabic: parts.length === 1 ? 'single' : i === 0 ? 'begin' : i === parts.length - 1 ? 'end' : 'middle'})); });
  attempt('Lyrics', () => store.commit('Lyrics', draft => {
    const run = [...eachEvent(draft)].filter(address => address.staff === first.staff && address.voice === first.voice && address.event.kind === 'note' && (address.measure > first.measure || (address.measure === first.measure && address.start >= first.start)));
    syllables.forEach((syllable, i) => { if (run[i]) edit.setLyric(draft, run[i].event.id, verse, syllable.text, syllable.syllabic); });
  }));
}

// -------------------------------------------------------- measure level

/** Command. Time signature at the first selected bar; the music flows into the new bar length. */
export function setTime(num, den) {
  const [first] = selectedMeasures();
  attempt('Time signature', () => store.commit('Time signature', draft => edit.setTimeSignature(draft, first, {num, den})));
}
/** Command. Key signature at the first selected bar. */
export function setKey(fifths, minor = false) {
  const [first] = selectedMeasures();
  attempt('Key signature', () => store.commit('Key signature', draft => edit.setKey(draft, first, {fifths, minor})));
}
/** Command. Clef at the first selected bar on the selection's staff. */
export function setClef(clef) {
  const [first] = selectedMeasures(), staff = targetStaff();
  attempt('Clef', () => store.commit('Clef', draft => edit.setClef(draft, first, staff, clef)));
}
/** Command. Tempo mark at the first selected bar. */
export function setTempo(tempo) {
  const [first] = selectedMeasures();
  attempt('Tempo', () => store.commit('Tempo', draft => edit.setTempo(draft, first, tempo)));
}
/** Command. Repeat start/end on the selected bars. */
export function repeat(which) {
  const [first, last] = selectedMeasures();
  attempt('Repeat', () => store.commit('Repeat', draft => edit.toggleRepeat(draft, which === 'start' ? first : last, which)));
}
/** Command. Numbered ending over the selected bars. */
export function volta(numbers) {
  const [first, last] = selectedMeasures();
  attempt('Ending', () => store.commit('Ending', draft => edit.toggleVolta(draft, first, last, numbers)));
}
/** Command. Barline style at the end of the last selected bar. */
export function barline(style) {
  const [, last] = selectedMeasures();
  attempt('Barline', () => store.commit('Barline', draft => edit.setBarline(draft, last, style)));
}
/** Command. Rehearsal mark on the first selected bar (empty clears). */
export function rehearsal(text) {
  const [first] = selectedMeasures();
  attempt('Rehearsal mark', () => store.commit('Rehearsal mark', draft => { if (text) draft.measures[first].rehearsal = text; else delete draft.measures[first].rehearsal; }));
}
/** Command. Insert bars before the first selected bar. */
export function insertMeasures(count = 1) {
  const [first] = selectedMeasures();
  attempt('Insert bars', () => store.commit('Insert bars', draft => edit.insertMeasures(draft, first, count)));
}
/** Command. Add bars at the end. */
export function appendMeasures(count = 1) {
  attempt('Add bars', () => store.commit('Add bars', draft => edit.insertMeasures(draft, draft.measures.length, count)));
}
/** Command. Delete the selected bars. */
export function deleteMeasures() {
  const [first, last] = selectedMeasures();
  attempt('Delete bars', () => { store.commit('Delete bars', draft => edit.deleteMeasures(draft, first, last)); clearSelection(); store.caret = {...store.caret, measure: Math.min(first, store.score.measures.length - 1), tick: 0}; });
}
/** Command. Transpose the selection, or the whole score when nothing is selected. */
export function transpose(semitones, keys = false) {
  const ids = store.selection.ids.length ? store.selection.ids : null;
  attempt('Transpose', () => store.commit('Transpose', draft => edit.transpose(draft, ids, semitones, keys && !ids)));
}

// ------------------------------------------------------- copy and paste

/** Command. Copy the selected events of the first selected voice into the app clipboard. */
export function copy() {
  const first = store.selectedEvents[0];
  if (!first) { store.say('Select something to copy'); return false; }
  const same = store.selectedEvents.filter(address => address.staff === first.staff && address.voice === first.voice);
  store.clipboard = same.map(({event}) => structuredClone(event));
  store.say(`Copied ${same.length} ${same.length === 1 ? 'item' : 'items'}`);
  return true;
}

/** Command. Cut = copy then delete. */
export function cut() { if (copy()) deleteSelection(); }

/** Command. Paste the clipboard at the caret (note input) or at the first selected event. */
export function paste() {
  const events = store.clipboard;
  if (!events?.length) { store.say('Nothing to paste'); return; }
  const first = store.selectedEvents[0];
  const at = first ? {staff: first.staff, voice: first.voice, measure: first.measure, tick: first.start} : {...store.caret};
  attempt('Paste', () => {
    const written = [];
    const result = store.commit('Paste', draft => {
      const tupMap = new Map();
      const copies = events.map(source => {
        const copy = structuredClone(source);
        copy.id = newId(copy.kind === 'rest' ? 'r' : 'e');
        copy.notes = copy.notes.map(note => ({...note, id: newId('n')}));
        if (copy.tup) { if (!tupMap.has(copy.tup.id)) tupMap.set(copy.tup.id, newId('t')); copy.tup = {...copy.tup, id: tupMap.get(copy.tup.id)}; }
        delete copy.measureRest;
        copy.keep = copy.kind === 'rest' && Boolean(copy.tup);
        return copy;
      });
      const position = edit.putStream(draft, at, copies);
      edit.ensureMeasure(draft, position.measure);
      written.push(...position.ids);
      return position;
    });
    store.caret = {staff: at.staff, voice: at.voice, measure: result.measure, tick: result.tick};
    store.selection = {ids: written.filter(id => store.index.events.has(id)), noteId: null};
    store.say(`Pasted ${events.length} ${events.length === 1 ? 'item' : 'items'}`);
  });
}

export {tupletRatio, pitchToMidi, diatonicIndex, measureLength};
