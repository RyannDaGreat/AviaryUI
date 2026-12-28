/**
 * Lyrics on notes: the note fields the singing voice reads, and the helpers that put typed or pasted text on notes.
 *
 * A voice note is a normal note plus optional fields:
 *   lyric  text shown on the note; "_" holds the vowel of the note before (melisma)
 *   ph     phonemes sung (ARPAbet, array of strings); when missing the voice pronounces `lyric` itself
 *   bend   pitch curve [{t: 0..1 along the note, s: semitones}]
 *   vib    vibrato depth multiplier (1 = the channel's vibrato)
 *   breath extra breathiness 0..1
 *   dyn    crescendo (+) or diminuendo (-) across the note, -1..1
 * Text input and the phoneme dictionary live in audio/voice/ (pronounce.js, lyricText.js).
 */
import {pronounce, parsePhonemes} from "../audio/voice/pronounce.js";
import {checkOneSyllable} from "../audio/voice/phonemes.js";
import {tokenizeLyrics} from "../audio/voice/lyricText.js";

/** The lyric of a note that holds the vowel before it. */
export const HOLD_LYRIC = "_";

/**
 * Pure function. Notes in singing order: by start, lower pitch first when two start together (a stable copy).
 *
 * @param {{tick: number, pitch: number}[]} notes
 * @returns {object[]}
 * @example orderedNotes([{tick: 96, pitch: 60}, {tick: 0, pitch: 64}]).map(note => note.tick)  // [0, 96]
 */
export function orderedNotes(notes) {
  return [...notes].sort((a, b) => a.tick - b.tick || a.pitch - b.pitch);
}

/**
 * Pure function. What a lyric token puts on a note: the shown text and the phonemes.
 *
 * @param {{text: string, ph: string[], hold: boolean}} token
 * @returns {{lyric: string, ph: string[]}}
 * @example tokenFields({text: "la", ph: ["L", "AA"], hold: false})  // {lyric: "la", ph: ["L", "AA"]}
 * @example tokenFields({text: "", ph: [], hold: true})             // {lyric: "_", ph: []}
 */
export function tokenFields(token) {
  return token.hold ? {lyric: HOLD_LYRIC, ph: []} : {lyric: token.text, ph: [...token.ph]};
}

/**
 * Pure function. Lay tokens onto notes in order. Notes beyond the tokens keep what they have; tokens beyond the notes are
 * counted, not placed.
 *
 * @param {{id: string}[]} notes - in singing order
 * @param {{text: string, ph: string[], hold: boolean}[]} tokens
 * @returns {{changes: {id: string, lyric: string, ph: string[]}[], leftover: number}}
 * @example flowOntoNotes([{id: "a"}, {id: "b"}], [{text: "hel", ph: ["HH", "EH", "L"], hold: false}]).changes  // [{id: "a", lyric: "hel", ph: ["HH", "EH", "L"]}]
 * @example flowOntoNotes([{id: "a"}], [{text: "x", ph: [], hold: false}, {text: "y", ph: [], hold: false}]).leftover  // 1
 */
export function flowOntoNotes(notes, tokens) {
  const count = Math.min(notes.length, tokens.length);
  const changes = Array.from({length: count}, (_, index) => ({id: notes[index].id, ...tokenFields(tokens[index])}));
  return {changes, leftover: tokens.length - count};
}

/**
 * Pure function. A single line from notes that overlap (chords): of the notes that start together the highest stays, and a
 * note that is still sounding when the next one starts is cut short there. The voice sings one note at a time.
 *
 * @param {{tick: number, pitch: number, dur: number}[]} notes
 * @returns {{notes: object[], dropped: number}} `notes` are in time order; `dropped` is how many were removed
 * @example skyline([{tick: 0, pitch: 60, dur: 96}, {tick: 0, pitch: 67, dur: 96}]).notes.map(note => note.pitch)  // [67]
 * @example skyline([{tick: 0, pitch: 60, dur: 384}, {tick: 96, pitch: 62, dur: 96}]).notes.map(note => note.dur)  // [96, 96]
 */
export function skyline(notes) {
  const ordered = [...notes].sort((a, b) => a.tick - b.tick || b.pitch - a.pitch);
  const line = ordered.filter((note, index) => index === 0 || note.tick !== ordered[index - 1].tick);
  const cut = line.map((note, index) => {
    const next = line[index + 1];
    return next && note.tick + note.dur > next.tick ? {...note, dur: next.tick - note.tick} : note;
  });
  return {notes: cut, dropped: notes.length - line.length};
}

/**
 * Pure function. All the notes of one channel in song order, for lyrics that run over the whole track. Patterns come in the
 * order of their first clip on the playlist (a note's tick is then its place in the song); a pattern that no clip plays
 * follows after the end of the song. A pattern played by several clips counts once.
 *
 * @param {{patterns: object[], clips: object[]}} project
 * @param {string} channelId
 * @returns {{id: string, tick: number, dur: number, pitch: number}[]} in singing order, one entry per note
 * @example trackLine({patterns: [{id: "p", length: 384, notes: {c: [{id: "n", tick: 96, dur: 96, pitch: 60}]}}], clips: [{type: "pattern", ref: "p", start: 768, length: 384, offset: 0}]}, "c")  // [{id: "n", tick: 864, dur: 96, pitch: 60}]
 */
export function trackLine(project, channelId) {
  const firstClip = new Map();
  for (const clip of [...project.clips].sort((a, b) => a.start - b.start)) if (clip.type === "pattern" && !firstClip.has(clip.ref)) firstClip.set(clip.ref, clip);
  const placed = [...firstClip.values()].filter(clip => project.patterns.some(pattern => pattern.id === clip.ref));
  let after = placed.reduce((end, clip) => Math.max(end, clip.start + clip.length), 0);
  const places = placed.map(clip => ({pattern: project.patterns.find(pattern => pattern.id === clip.ref), base: clip.start - clip.offset}));
  for (const pattern of project.patterns) if (!firstClip.has(pattern.id)) { places.push({pattern, base: after}); after += pattern.length; }
  return places.flatMap(({pattern, base}) => orderedNotes(pattern.notes[channelId] ?? []).map(note => ({id: note.id, tick: base + note.tick, dur: note.dur, pitch: note.pitch})));
}

/**
 * Pure function. The notes that should hold a vowel when a lyric has fewer syllables than the line has notes. A note joined
 * to the one before it (no gap) is a slur and holds first; then the shortest notes; then the later ones. The first note never
 * holds, since there is no vowel before it.
 *
 * @param {{tick: number, dur: number}[]} notes - in singing order
 * @param {number} count - how many notes hold
 * @returns {Set<number>} indices into `notes`
 * @example holdIndices([{tick: 0, dur: 96}, {tick: 96, dur: 96}, {tick: 288, dur: 96}], 1)  // Set {1}  (joined to the note before)
 * @example holdIndices([{tick: 0, dur: 96}, {tick: 192, dur: 192}, {tick: 480, dur: 48}], 1)  // Set {2}  (the shortest)
 */
export function holdIndices(notes, count) {
  const joined = index => notes[index - 1].tick + notes[index - 1].dur >= notes[index].tick;
  const ranked = notes.map((_, index) => index).slice(1)
    .sort((a, b) => Number(joined(b)) - Number(joined(a)) || notes[a].dur - notes[b].dur || b - a);
  return new Set(ranked.slice(0, count));
}

/**
 * Query (reads the pronunciation dictionary). Fit a lyric to a line of notes, one syllable per note. With more syllables than
 * notes the extras are flagged (not placed). With fewer, the surplus notes become holds ("_", melisma) chosen by `holdIndices`,
 * and the syllables go on the other notes in order. A "_" the user typed is a token like any other. Nothing is written: the caller shows the result, then applies `changes`.
 *
 * @param {{id: string, tick: number, dur: number, pitch: number}[]} notes - in singing order
 * @param {{text: string, ph: string[], hold: boolean}[]} tokens
 * @returns {{assignments: {id: string, lyric: string, ph: string[], hold: boolean}[], changes: object[], extras: string[], holds: number}}
 *   `assignments` has one entry per note; `changes` is the same without `hold` (for the editor); `extras` are the unplaced syllables.
 * @example fitLyrics([{id: "a", tick: 0, dur: 96}, {id: "b", tick: 96, dur: 48}, {id: "c", tick: 192, dur: 96}], tokenizeLyrics("la di")).assignments.map(each => each.lyric)  // ["la", "_", "di"]
 * @example fitLyrics([{id: "a", tick: 0, dur: 96}], tokenizeLyrics("la di da")).extras  // ["di", "da"]
 */
export function fitLyrics(notes, tokens) {
  const spare = notes.length - tokens.length;
  const holds = spare > 0 ? holdIndices(notes, spare) : new Set();
  let next = 0;
  const assignments = notes.map((note, index) => {
    if (holds.has(index) || next >= tokens.length) return {id: note.id, ...tokenFields({hold: true}), hold: true};
    const token = tokens[next++];
    return {id: note.id, ...tokenFields(token), hold: token.hold};
  });
  return {assignments, changes: assignments.map(({hold, ...change}) => change), extras: tokens.slice(next).map(token => token.text), holds: holds.size};
}

/**
 * Query (reads the pronunciation dictionary). Put pasted text on notes: tokens from the text, one per note.
 *
 * @param {{id: string}[]} notes - in singing order
 * @param {string} text
 * @returns {{changes: object[], leftover: number, tokens: number}}
 */
export function flowText(notes, text) {
  const tokens = tokenizeLyrics(text);
  return {...flowOntoNotes(notes, tokens), tokens: tokens.length};
}

/**
 * Query (reads the pronunciation dictionary). What one note gets from a typed lyric: "_" holds, "[HH AH]" gives the
 * phonemes directly, empty clears, anything else is pronounced as one word on this one note. Throws for a bad phoneme.
 *
 * @param {string} text
 * @returns {{lyric: string, ph: string[]}}
 * @example noteFields("_")        // {lyric: "_", ph: []}
 * @example noteFields("[HH AH]")  // {lyric: "HH AH", ph: ["HH", "AH"]}
 * @example noteFields("")         // {lyric: "", ph: []}
 */
export function noteFields(text) {
  const trimmed = text.trim();
  if (!trimmed) return {lyric: "", ph: []};
  if (trimmed === HOLD_LYRIC) return {lyric: HOLD_LYRIC, ph: []};
  const manual = /^\[(.*)\]$/.exec(trimmed);
  if (manual) return {lyric: manual[1].trim(), ph: checkOneSyllable(parsePhonemes(manual[1]))};
  return {lyric: trimmed, ph: pronounce(trimmed)};
}

/**
 * Query (reads the pronunciation dictionary). What a lyric typed on one note puts on it and the notes after it: "_",
 * "[HH AH]" and empty text affect only the first note; a word of several syllables ("hello") spreads over the next
 * notes, one syllable each. Throws for a bad phoneme.
 *
 * @param {{id: string}[]} notes - the current note first, then the ones after it in singing order
 * @param {string} text
 * @returns {{changes: {id: string, lyric: string, ph: string[]}[], leftover: number}}
 * @example typedFlow([{id: "a"}, {id: "b"}], "_").changes  // [{id: "a", lyric: "_", ph: []}]
 * @example typedFlow([{id: "a"}, {id: "b"}], "pen-guin").changes.map(change => change.lyric)  // ["pen", "guin"]
 */
export function typedFlow(notes, text) {
  const trimmed = text.trim();
  if (!trimmed || trimmed === HOLD_LYRIC || trimmed.startsWith("[")) return {changes: [{id: notes[0].id, ...noteFields(text)}], leftover: 0};
  return flowText(notes, text);
}

/**
 * Pure function. The text a note shows in the roll: its lyric, or its phonemes in the phoneme view.
 *
 * @param {{lyric?: string, ph?: string[]}} note
 * @param {boolean} phonemeView
 * @returns {string}
 * @example noteLabel({lyric: "la", ph: ["L", "AA"]}, false)  // "la"
 * @example noteLabel({lyric: "la", ph: ["L", "AA"]}, true)   // "L AA"
 * @example noteLabel({}, false)                               // ""
 */
export function noteLabel(note, phonemeView) {
  if (phonemeView) return note.lyric === HOLD_LYRIC ? "_" : (note.ph ?? []).join(" ");
  return note.lyric ?? "";
}

/**
 * Pure function. The text of the editor for a note: its lyric, or its phonemes in brackets in the phoneme view.
 *
 * @param {{lyric?: string, ph?: string[]}} note
 * @param {boolean} phonemeView
 * @returns {string}
 * @example editorText({lyric: "la", ph: ["L", "AA"]}, true)  // "[L AA]"
 */
export function editorText(note, phonemeView) {
  if (!phonemeView) return note.lyric ?? "";
  return note.lyric === HOLD_LYRIC ? HOLD_LYRIC : note.ph?.length ? `[${note.ph.join(" ")}]` : "";
}

/**
 * Pure function. The lyrics of the notes as one text (what a lyrics panel shows for the notes it will replace): syllables
 * joined by hyphens inside a word cannot be recovered, so each note is one space-separated token, holds as "_".
 *
 * @param {{lyric?: string}[]} notes - in singing order
 * @returns {string}
 * @example notesText([{lyric: "he"}, {lyric: "llo"}, {lyric: "_"}, {}])  // "he llo _"
 */
export function notesText(notes) {
  return notes.map(note => note.lyric ?? "").filter(Boolean).join(" ");
}
