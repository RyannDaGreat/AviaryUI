/**
 * Score model -> MusicXML 3.1 (partwise). The same text feeds the engraver (Verovio) and the file export, so what you see is
 * what you save. Note and rest elements carry the model's ids, which is how a click on the drawing finds its note.
 */
import {TICKS_PER_QUARTER, beamBreaks, ticksOf} from './duration.js';
import {timeAt, measureLength, voiceStarts} from './score.js';
import {pitchToMidi} from './pitch.js';

const BEAMABLE = new Set(['eighth', '16th', '32nd', '64th']);
const BEAM_LEVEL = {eighth: 1, '16th': 2, '32nd': 3, '64th': 4};
const INSTRUMENT_BAR = {double: 'light-light', final: 'light-heavy', dashed: 'dashed', heavy: 'heavy'};
const ARTICULATION_ELEMENT = {staccato: 'staccato', accent: 'accent', tenuto: 'tenuto', marcato: 'strong-accent', staccatissimo: 'staccatissimo', 'detached-legato': 'detached-legato'};
const ORNAMENT_ELEMENT = {trill: 'trill-mark', mordent: 'mordent', 'inverted-mordent': 'inverted-mordent', turn: 'turn', tremolo: 'tremolo'};
const TREMOLO_MARKS = 3;  // slashes on a tremolo stem
const ESCAPES = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'};

/**
 * Pure function. Escape text for XML.
 * @param {string} text
 * @returns {string}
 * @example esc('Fish & Chips') // 'Fish &amp; Chips'
 */
export const esc = text => String(text).replace(/[&<>"]/g, char => ESCAPES[char]);

/** Pure function. Greatest common divisor of two integers. */
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/**
 * Pure function. `<tag>` wrapper.
 * @example tag('step', 'C') // '<step>C</step>'
 * @example tag('chord', '', {}) // '<chord/>'
 */
function tag(name, body = '', attrs = {}) {
  const list = Object.entries(attrs).filter(([, v]) => v !== undefined && v !== null && v !== false).map(([k, v]) => ` ${k}="${esc(v === true ? 'yes' : v)}"`).join('');
  return body === '' ? `<${name}${list}/>` : `<${name}${list}>${body}</${name}>`;
}

/**
 * Pure function. Beam marks for the events of one voice in one bar: array parallel to `events`, each {[level]: 'begin'|...}.
 * @param {object[]} events
 * @param {{num: number, den: number}} time
 * @returns {Array<Object<number, string>>}
 */
export function beamMarks(events, time) {
  const starts = voiceStarts(events), breaks = beamBreaks(time), beatIndex = start => breaks.filter(b => b <= start).length;
  const marks = events.map(() => ({}));
  const beamable = events.map(event => event.kind === 'note' && !event.grace && BEAMABLE.has(event.dur.type));
  let at = 0;
  while (at < events.length) {
    if (!beamable[at]) { at += 1; continue; }
    let end = at;
    while (end + 1 < events.length && beamable[end + 1] && beatIndex(starts[end + 1]) === beatIndex(starts[at])) end += 1;
    if (end > at) markGroup(events, marks, at, end);
    at = end + 1;
  }
  return marks;
}

/** Command. Fill `marks` for the beamed group events[from..to]: one beam per level, hooks for lone short notes. */
function markGroup(events, marks, from, to) {
  const deepest = Math.max(...events.slice(from, to + 1).map(event => BEAM_LEVEL[event.dur.type]));
  for (let level = 1; level <= deepest; level++) {
    let i = from;
    while (i <= to) {
      if (BEAM_LEVEL[events[i].dur.type] < level) { i += 1; continue; }
      let j = i;
      while (j + 1 <= to && BEAM_LEVEL[events[j + 1].dur.type] >= level) j += 1;
      if (j > i) { marks[i][level] = 'begin'; for (let k = i + 1; k < j; k++) marks[k][level] = 'continue'; marks[j][level] = 'end'; }
      else marks[i][level] = i === from ? 'forward hook' : 'backward hook';
      i = j + 1;
    }
  }
}

/**
 * Pure function. For each note id, whether a tie starts there and whether one ends there. A tie counts only when the next
 * event of the same voice holds the same pitch; a dangling flag is ignored so the engraver never sees an open tie.
 * @param {object} score
 * @returns {Map<string, {start: boolean, stop: boolean}>}
 */
export function resolveTies(score) {
  const ties = new Map();
  const flag = id => { if (!ties.has(id)) ties.set(id, {start: false, stop: false}); return ties.get(id); };
  score.staves.forEach((_, staff) => {
    for (let voice = 0; voice < 4; voice++) {
      const run = score.measures.flatMap(measure => measure.staves[staff].voices[voice] ?? []).filter(event => !event.grace);
      run.forEach((event, i) => {
        if (event.kind !== 'note') return;
        for (const note of event.notes) {
          if (!note.tieNext) continue;
          const next = run[i + 1]?.notes.find(other => pitchToMidi(other.pitch) === pitchToMidi(note.pitch) && run[i + 1].kind === 'note');
          if (!next) continue;
          flag(note.id).start = true;
          flag(next.id).stop = true;
        }
      });
    }
  });
  return ties;
}

/**
 * Pure function. The `<divisions>` value: ticks-per-quarter reduced by the gcd of every duration.
 * @param {object} score
 * @returns {number}
 */
function divisionsOf(score) {
  let g = TICKS_PER_QUARTER;
  score.measures.forEach(measure => measure.staves.forEach(staff => staff.voices.forEach(voice => voice.forEach(event => { g = gcd(g, event.ticks); }))));
  score.measures.forEach((_, i) => { g = gcd(g, measureLength(score, i)); });
  return TICKS_PER_QUARTER / g;
}

/**
 * Pure function. MusicXML for a score.
 * @param {object} score
 * @param {{partIndices?: number[], title?: boolean}} [options] partIndices: write only these parts (part extraction)
 * @returns {string}
 */
export function scoreToMusicXML(score, {partIndices} = {}) {
  const parts = (partIndices ?? score.parts.map((_, i) => i));
  const staffBase = score.parts.map((_, i) => score.parts.slice(0, i).reduce((sum, p) => sum + p.staffCount, 0));
  const divisions = divisionsOf(score), perDivision = TICKS_PER_QUARTER / divisions;
  const ties = resolveTies(score);
  const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<score-partwise version="3.1">'];
  const {meta} = score;
  out.push(tag('work', tag('work-title', esc(meta.title || ''))));
  out.push(tag('identification', [meta.composer && tag('creator', esc(meta.composer), {type: 'composer'}), meta.lyricist && tag('creator', esc(meta.lyricist), {type: 'lyricist'}),
    meta.copyright && tag('rights', esc(meta.copyright))].filter(Boolean).join('')));
  out.push(creditXML(meta));
  out.push('<part-list>');
  const grouped = parts.length > 1;
  if (grouped) out.push('<part-group type="start" number="1"><group-symbol>bracket</group-symbol><group-barline>yes</group-barline></part-group>');
  parts.forEach(pi => {
    const part = score.parts[pi];
    const braced = grouped && part.staffCount > 1;  // inside a bracket, a part with several staves (piano) needs its own brace
    if (braced) out.push('<part-group type="start" number="2"><group-symbol>brace</group-symbol><group-barline>yes</group-barline></part-group>');
    out.push(tag('score-part', tag('part-name', esc(part.name)) + tag('part-abbreviation', esc(part.abbr)), {id: part.id}));
    if (braced) out.push('<part-group type="stop" number="2"/>');
  });
  if (grouped) out.push('<part-group type="stop" number="1"/>');
  out.push('</part-list>');
  parts.forEach((pi, order) => out.push(partXML(score, pi, staffBase[pi], {divisions, perDivision, ties, first: order === 0})));
  out.push('</score-partwise>');
  return out.join('\n');
}

/** Pure function. Title, subtitle and composer as page-1 credits, which the engraver draws as the page head. */
function creditXML({title, subtitle, composer, lyricist}) {
  const credit = (type, text, attrs) => tag('credit', tag('credit-type', type) + tag('credit-words', esc(text), attrs), {page: 1});
  return [title && credit('title', title, {justify: 'center', valign: 'top', 'font-size': 22, 'default-x': 600, 'default-y': 1600}),
    subtitle && credit('subtitle', subtitle, {justify: 'center', valign: 'top', 'font-size': 13, 'default-x': 600, 'default-y': 1560}),
    composer && credit('composer', composer, {justify: 'right', valign: 'bottom', 'font-size': 11, 'default-x': 1140, 'default-y': 1530}),
    lyricist && credit('lyricist', lyricist, {justify: 'left', valign: 'bottom', 'font-size': 11, 'default-x': 60, 'default-y': 1530})].filter(Boolean).join('');
}

/** Pure function. One `<part>`. */
function partXML(score, partIndex, base, ctx) {
  const part = score.parts[partIndex];
  const lines = [`<part id="${part.id}">`];
  score.measures.forEach((measure, mi) => {
    const length = measureLength(score, mi), time = timeAt(score, mi);
    lines.push(`<measure number="${mi + 1}"${measure.pickup ? ' implicit="yes"' : ''}>`);
    lines.push(leftBarlineXML(measure));
    lines.push(attributesXML(score, partIndex, base, mi, ctx.divisions));
    if (ctx.first) lines.push(measureDirectionsXML(measure));
    let wrote = false;
    for (let s = 0; s < part.staffCount; s++) {
      const voices = measure.staves[base + s].voices;
      voices.forEach((events, v) => {
        if (!events.length) return;
        if (wrote) lines.push(tag('backup', tag('duration', length / ctx.perDivision)));
        wrote = true;
        const xmlVoice = s * 4 + v + 1;
        const marks = beamMarks(events, time);
        events.forEach((event, i) => lines.push(eventXML(event, {staffLocal: s + 1, staffCount: part.staffCount, voice: xmlVoice, beams: marks[i], ctx, events, i})));
      });
    }
    lines.push(rightBarlineXML(measure));
    lines.push('</measure>');
  });
  lines.push('</part>');
  return lines.join('\n');
}

/** Pure function. `<attributes>` for a bar: everything on the first bar, then only what changes. */
function attributesXML(score, partIndex, base, mi, divisions) {
  const measure = score.measures[mi], part = score.parts[partIndex];
  const bits = [];
  if (mi === 0) bits.push(tag('divisions', divisions));
  if (measure.key) bits.push(tag('key', tag('fifths', measure.key.fifths) + tag('mode', measure.key.minor ? 'minor' : 'major')));
  if (measure.time) bits.push(tag('time', tag('beats', measure.time.num) + tag('beat-type', measure.time.den), {symbol: measure.time.symbol}));
  if (mi === 0 && part.staffCount > 1) bits.push(tag('staves', part.staffCount));
  for (let s = 0; s < part.staffCount; s++) {
    const clef = mi === 0 ? score.staves[base + s].clef : measure.clefs?.[base + s];
    const first = mi === 0 && measure.clefs?.[base + s] ? measure.clefs[base + s] : clef;
    if (first) bits.push(tag('clef', tag('sign', first.sign) + tag('line', first.line) + (first.octaveChange ? tag('clef-octave-change', first.octaveChange) : ''), {number: part.staffCount > 1 ? s + 1 : undefined}));
  }
  return bits.length ? tag('attributes', bits.join('')) : '';
}

/** Pure function. Tempo mark and rehearsal letter at the start of a bar. */
function measureDirectionsXML(measure) {
  const out = [];
  if (measure.rehearsal) out.push(tag('direction', tag('direction-type', tag('rehearsal', esc(measure.rehearsal))), {placement: 'above'}));
  const tempo = measure.tempo;
  if (tempo) {
    const unitQuarters = {whole: 4, half: 2, quarter: 1, eighth: 0.5}[tempo.unit] * (tempo.dotted ? 1.5 : 1);
    const parts = [];
    if (tempo.text) parts.push(tag('direction-type', tag('words', esc(tempo.text))));
    if (tempo.bpm) parts.push(tag('direction-type', tag('metronome', tag('beat-unit', tempo.unit) + (tempo.dotted ? '<beat-unit-dot/>' : '') + tag('per-minute', tempo.bpm))));
    out.push(tag('direction', parts.join('') + tag('sound', '', {tempo: +(tempo.bpm * unitQuarters).toFixed(3)}), {placement: 'above'}));
  }
  return out.join('');
}

/** Pure function. Barline at the left of a bar: repeat start and the start of a volta bracket. */
function leftBarlineXML(measure) {
  if (!measure.repeatStart && !measure.endingStart) return '';
  const bits = [];
  if (measure.repeatStart) bits.push(tag('bar-style', 'heavy-light'));
  if (measure.endingStart) bits.push(tag('ending', `${measure.endingStart.join(', ')}.`, {number: measure.endingStart.join(','), type: 'start'}));
  if (measure.repeatStart) bits.push(tag('repeat', '', {direction: 'forward'}));
  return tag('barline', bits.join(''), {location: 'left'});
}

/** Pure function. Barline at the right of a bar: ending bracket end, repeat end, or a special barline. */
function rightBarlineXML(measure) {
  const bits = [];
  const style = measure.repeatEnd ? 'light-heavy' : INSTRUMENT_BAR[measure.barline];
  if (style) bits.push(tag('bar-style', style));
  if (measure.endingStop) bits.push(tag('ending', '', {number: measure.endingStop.numbers.join(','), type: measure.endingStop.type}));
  if (measure.repeatEnd) bits.push(tag('repeat', '', {direction: 'backward', times: measure.repeatEnd > 2 ? measure.repeatEnd : undefined}));
  return bits.length ? tag('barline', bits.join(''), {location: 'right'}) : '';
}

/** Pure function. Directions (dynamic, hairpin, words, chord symbol) then the note or rest elements of one event. */
function eventXML(event, {staffLocal, staffCount, voice, beams, ctx, events, i}) {
  const staff = staffCount > 1 ? tag('staff', staffLocal) : '';
  const lines = [];
  const direction = (body, placement) => lines.push(tag('direction', tag('direction-type', body) + staff, {placement}));
  if (event.chord) lines.push(harmonyXML(event.chord, staff));
  if (event.text) direction(tag('words', esc(event.text), {'font-style': 'italic'}), event.textBelow ? 'below' : 'above');
  if (event.dynamic) direction(tag('dynamics', `<${event.dynamic}/>`), 'below');
  if (event.wedge) direction(tag('wedge', '', {type: event.wedge.type, number: event.wedge.number ?? 1}), 'below');
  if (event.kind === 'rest') {
    lines.push(tag('note', tag('rest', '', {measure: event.measureRest}) + tag('duration', event.ticks / ctx.perDivision) + tag('voice', voice) + (event.measureRest ? '' : typeXML(event)) + staff, {id: event.id}));
    return lines.join('');
  }
  event.notes.forEach((note, n) => lines.push(noteXML(event, note, n, {voice, staff, beams, ctx, events, i})));
  return lines.join('');
}

/** Pure function. The `<type>`, dots and time-modification of an event. */
function typeXML(event) {
  const dots = '<dot/>'.repeat(event.dur.dots);
  const modification = event.tup ? tag('time-modification', tag('actual-notes', event.tup.actual) + tag('normal-notes', event.tup.normal)) : '';
  return tag('type', event.dur.type) + dots + modification;
}

/** Pure function. One `<note>` (a chord is several, the later ones marked `<chord/>`). */
function noteXML(event, note, n, {voice, staff, beams, ctx, events, i}) {
  const {pitch} = note, tie = ctx.ties.get(note.id) ?? {};
  const first = n === 0;
  const body = [];
  if (event.grace) body.push(tag('grace', '', {slash: event.grace === 'slash' ? 'yes' : undefined}));
  if (!first) body.push('<chord/>');
  body.push(tag('pitch', tag('step', pitch.step) + (pitch.alter ? tag('alter', pitch.alter) : '') + tag('octave', pitch.octave)));
  if (!event.grace) body.push(tag('duration', event.ticks / ctx.perDivision));
  if (tie.stop) body.push(tag('tie', '', {type: 'stop'}));
  if (tie.start) body.push(tag('tie', '', {type: 'start'}));
  body.push(tag('voice', voice), typeXML(event) + (note.accidental ? tag('accidental', note.accidental) : ''), staff);
  if (first) Object.entries(beams).forEach(([level, kind]) => body.push(tag('beam', kind, {number: level})));
  const notations = notationsXML(event, note, first, tie, {events, i});
  if (notations) body.push(notations);
  if (first) for (const lyric of event.lyrics ?? []) if (lyric.text) body.push(tag('lyric', tag('syllabic', lyric.syllabic ?? 'single') + tag('text', esc(lyric.text)) + (lyric.extend ? '<extend/>' : ''), {number: lyric.verse ?? 1}));
  return tag('note', body.join(''), {id: note.id});
}

/** Pure function. `<notations>` of a note: ties, slurs, tuplet brackets, articulations, ornaments, fingering, fermata. */
function notationsXML(event, note, first, tie, {events, i}) {
  const bits = [];
  if (tie.stop) bits.push(tag('tied', '', {type: 'stop'}));
  if (tie.start) bits.push(tag('tied', '', {type: 'start'}));
  if (first) {
    for (const slur of event.slurs ?? []) bits.push(tag('slur', '', {type: slur.type, number: slur.number ?? 1}));
    if (event.tup) {
      const sameGroup = other => other?.tup?.id === event.tup.id;
      const starts = !sameGroup(events[i - 1]), stops = !sameGroup(events[i + 1]);
      const bracket = events.filter(sameGroup).every(other => BEAMABLE.has(other.dur.type)) ? 'no' : 'yes';
      if (starts) bits.push(tag('tuplet', '', {type: 'start', bracket, 'show-number': 'actual'}));
      if (stops) bits.push(tag('tuplet', '', {type: 'stop'}));
    }
    if (event.fermata) bits.push(tag('fermata', '', {type: event.fermata === 'below' ? 'inverted' : 'upright'}));
    if (event.arpeggio) bits.push('<arpeggiate/>');
    const articulations = (event.artic ?? []).map(name => tag(ARTICULATION_ELEMENT[name] ?? name));
    if (articulations.length) bits.push(tag('articulations', articulations.join('')));
    const ornaments = (event.orn ?? []).map(name => name === 'tremolo' ? tag('tremolo', TREMOLO_MARKS, {type: 'single'}) : tag(ORNAMENT_ELEMENT[name] ?? name));
    if (ornaments.length) bits.push(tag('ornaments', ornaments.join('')));
  }
  if (note.fingering) bits.push(tag('technical', tag('fingering', esc(note.fingering))));
  return bits.length ? tag('notations', bits.join('')) : '';
}

/** Pure function. `<harmony>`: a chord symbol above the staff. */
function harmonyXML(chord, staff) {
  const root = tag('root', tag('root-step', chord.root) + (chord.alter ? tag('root-alter', chord.alter) : ''));
  const bass = chord.bass ? tag('bass', tag('bass-step', chord.bass.step) + (chord.bass.alter ? tag('bass-alter', chord.bass.alter) : '')) : '';
  return tag('harmony', root + tag('kind', chord.kind, {text: chord.text ?? ''}) + bass + staff);
}

export {ticksOf};
