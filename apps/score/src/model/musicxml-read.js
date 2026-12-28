/**
 * MusicXML (partwise) -> score model. Reads the parts, staves, voices, tuplets, ties, slurs, articulations, ornaments,
 * fingering, lyrics, chord symbols, dynamics, hairpins, tempo, repeats and endings that the editor can draw and edit.
 * Things it cannot keep (more than four voices on a staff, cross-staff beaming) are listed in `warnings`.
 */
import {TICKS_PER_QUARTER, ticksOf, durFromTicks, baseTicks, TYPES} from './duration.js';
import {newId, normalizeScore, VOICES_PER_STAFF, DEFAULT_TIME} from './score.js';
import {guessInstrument} from './instruments.js';

const SEMITONE_ROUNDING = 1;  // MusicXML allows quarter-tone alters (0.5); the editor keeps whole semitones
const ARTICULATIONS = {staccato: 'staccato', accent: 'accent', tenuto: 'tenuto', 'strong-accent': 'marcato', staccatissimo: 'staccatissimo', 'detached-legato': 'detached-legato'};
const ORNAMENTS = {'trill-mark': 'trill', mordent: 'mordent', 'inverted-mordent': 'inverted-mordent', turn: 'turn', tremolo: 'tremolo'};
const BAR_STYLES = {'light-light': 'double', 'light-heavy': 'final', dashed: 'dashed', heavy: 'heavy'};

/** Query. First child element with this tag name. */
const child = (node, name) => [...node.children].find(element => element.tagName === name) ?? null;
/** Query. All child elements with this tag name. */
const children = (node, name) => [...node.children].filter(element => element.tagName === name);
/** Query. Text of a child element, or undefined. */
const textOf = (node, name) => child(node, name)?.textContent.trim();
/** Query. Integer text of a child element, or a default. */
const intOf = (node, name, fallback) => { const text = textOf(node, name); return text === undefined ? fallback : Math.round(Number(text)); };

/**
 * Command (parses text). MusicXML text -> score.
 * @param {string} text Uncompressed MusicXML (score-partwise)
 * @returns {{score: object, warnings: string[]}}
 */
export function musicXMLToScore(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const problem = doc.querySelector('parsererror');
  if (problem) throw new Error('This is not a MusicXML file (the XML cannot be read)');  // the browser's own parser message is a long page of text, so it is not shown
  const root = doc.documentElement;
  if (root.tagName === 'score-timewise') throw new Error('Timewise MusicXML is not supported; export it as partwise');
  if (root.tagName !== 'score-partwise') throw new Error(`This is not MusicXML (the root element is <${root.tagName}>)`);
  const warnings = [];
  const score = {meta: readMeta(root), parts: [], staves: [], measures: []};
  const partNodes = children(root, 'part');
  if (!partNodes.length) throw new Error('This MusicXML file has no parts');
  const info = new Map(children(child(root, 'part-list') ?? root, 'score-part').map(node => [node.getAttribute('id'), node]));
  const readParts = partNodes.map(node => readPart(node, info.get(node.getAttribute('id')), warnings));
  const barCount = Math.max(...readParts.map(part => part.measures.length));
  for (let i = 0; i < barCount; i++) score.measures.push({id: newId('m'), staves: []});
  readParts.forEach((part, partIndex) => {
    const base = score.staves.length;
    score.parts.push({id: `P${partIndex + 1}`, name: part.name, abbr: part.abbr, staffCount: part.staffCount});
    part.clefs.forEach(clef => score.staves.push({id: newId('s'), partIndex, clef, instrument: part.instrument, volume: 0.8, pan: 0, mute: false, solo: false}));
    for (let i = 0; i < barCount; i++) {
      const bar = part.measures[i] ?? emptyBar(part.staffCount);
      const target = score.measures[i];
      for (let s = 0; s < part.staffCount; s++) target.staves[base + s] = {voices: bar.staves[s].voices};
      mergeBarFields(target, bar, base);
    }
  });
  if (!score.measures[0].time) score.measures[0].time = {...DEFAULT_TIME};
  if (!score.measures[0].key) score.measures[0].key = {fifths: 0, minor: false};
  fixPickup(score);
  normalizeScore(score);
  return {score, warnings};
}

/** Pure function. A bar with nothing in it, for a part that is shorter than the others. */
const emptyBar = staffCount => ({staves: Array.from({length: staffCount}, () => ({voices: Array.from({length: VOICES_PER_STAFF}, () => [])}))});

/** Command. Copy bar-level facts (time, key, tempo, repeats...) from a part's bar onto the score's bar; the first part wins. */
function mergeBarFields(target, bar, base) {
  for (const [key, value] of Object.entries(bar.fields)) if (target[key] === undefined && key !== 'clefs') target[key] = value;
  if (bar.fields.clefs) target.clefs = {...(target.clefs ?? {}), ...Object.fromEntries(Object.entries(bar.fields.clefs).map(([s, clef]) => [base + Number(s), clef]))};
}

/** Command. A first bar shorter than the time signature is a pickup; its length is the music it holds. */
function fixPickup(score) {
  score.measures.forEach((measure, i) => {
    if (!measure.pickupTicks) return;
    const full = (measure.time ?? score.measures.slice(0, i).reverse().find(m => m.time)?.time ?? DEFAULT_TIME);
    const barTicks = full.num * 4 * TICKS_PER_QUARTER / full.den;
    if (measure.pickupTicks < barTicks) measure.pickup = measure.pickupTicks;
    delete measure.pickupTicks;
  });
}

/** Pure function. Title, composer and friends. */
function readMeta(root) {
  const credits = children(root, 'credit').map(node => [textOf(node, 'credit-type'), children(node, 'credit-words').map(words => words.textContent.trim()).join(' ')]);
  const credit = type => credits.find(([kind]) => kind === type)?.[1];
  const creators = children(child(root, 'identification') ?? root, 'creator');
  const creator = type => creators.find(node => node.getAttribute('type') === type)?.textContent.trim();
  const work = textOf(child(root, 'work') ?? root, 'work-title'), movement = textOf(root, 'movement-title');
  const title = work || movement || credit('title') || '';
  return {title, subtitle: (work && movement && movement !== work ? movement : credit('subtitle')) ?? '', composer: creator('composer') ?? credit('composer') ?? '', lyricist: creator('lyricist') ?? credit('lyricist') ?? '',
    copyright: textOf(child(root, 'identification') ?? root, 'rights') ?? ''};
}

const MUSICXML_PROGRAM_BASE = 1;  // MusicXML counts General MIDI programs from 1, MIDI itself from 0

/** Query. One part: its name, staves, clefs, instrument and bars (events grouped by staff and voice slot). */
function readPart(node, infoNode, warnings) {
  const name = textOf(infoNode ?? node, 'part-name') ?? 'Part';
  const abbr = textOf(infoNode ?? node, 'part-abbreviation') ?? name.slice(0, 4) + '.';
  const program = intOf(child(infoNode ?? node, 'midi-instrument') ?? node, 'midi-program', undefined);
  const barNodes = children(node, 'measure');
  const state = {divisions: 1, staffCount: 1, clefs: {}, voiceSlots: new Map(), open: new Map(), openTuplets: new Map(), warnings, partName: name};
  const measures = barNodes.map((barNode, i) => readMeasure(barNode, i, state));
  const staffCount = state.staffCount;
  const clefs = Array.from({length: staffCount}, (_, s) => state.firstClefs?.[s] ?? (s === 0 ? {sign: 'G', line: 2} : {sign: 'F', line: 4}));
  return {name, abbr, staffCount, clefs, measures, instrument: guessInstrument(name, program === undefined ? undefined : program - MUSICXML_PROGRAM_BASE)};
}

/** Command. One bar of one part. Mutates `state` (divisions, clefs, voice slots, unfinished ties and tuplets). */
function readMeasure(node, index, state) {
  const bar = {fields: {}, staves: []};
  const buckets = new Map();  // "staff:slot" -> {events, cursor}
  const pending = {chord: {}, directions: {}};  // by staff index: things that attach to the next event
  let position = 0, lastStart = 0;
  const scale = () => TICKS_PER_QUARTER / state.divisions;
  const bucket = (staff, voice) => {
    const slotKey = `${staff}:${voice}`;
    if (!state.voiceSlots.has(slotKey)) {
      const used = [...state.voiceSlots.keys()].filter(key => key.startsWith(`${staff}:`)).length;
      if (used >= VOICES_PER_STAFF) { state.warnings.push(`${state.partName}: more than four voices on staff ${staff + 1}; the extra voice is merged into the last one`); state.voiceSlots.set(slotKey, VOICES_PER_STAFF - 1); }
      else state.voiceSlots.set(slotKey, used);
    }
    const key = `${staff}:${state.voiceSlots.get(slotKey)}`;
    if (!buckets.has(key)) buckets.set(key, {staff, slot: state.voiceSlots.get(slotKey), events: [], cursor: 0});
    return buckets.get(key);
  };
  for (const element of node.children) {
    switch (element.tagName) {
      case 'attributes': readAttributes(element, bar, state, index); break;
      case 'backup': position -= intOf(element, 'duration', 0) * scale(); break;
      case 'forward': position += intOf(element, 'duration', 0) * scale(); break;
      case 'direction': readDirection(element, bar, pending); break;
      case 'harmony': readHarmony(element, pending); break;
      case 'barline': readBarline(element, bar); break;
      case 'sound': if (element.getAttribute('tempo') && !bar.fields.tempo) bar.fields.tempo = {bpm: Math.round(Number(element.getAttribute('tempo'))), unit: 'quarter', dotted: false}; break;
      case 'note': {
        const staff = intOf(element, 'staff', 1) - 1;
        const slot = bucket(staff, intOf(element, 'voice', 1));
        const grace = Boolean(child(element, 'grace'));
        const isChord = Boolean(child(element, 'chord'));
        const durationTicks = grace ? 0 : intOf(element, 'duration', 0) * scale();
        const start = isChord ? lastStart : position;
        if (!isChord) {
          if (start > slot.cursor && !grace) slot.events.push(...gapRests(start - slot.cursor));
          const event = newEvent(element, durationTicks, state);
          attachPending(event, staff, pending);
          slot.events.push(event);
          slot.cursor = Math.max(slot.cursor, start + durationTicks);
          lastStart = start;
          if (!grace) position += durationTicks;
        } else {
          const event = slot.events.at(-1);
          if (event && event.kind === 'note') event.notes.push(readNote(element, state));
        }
        break;
      }
      default: break;
    }
  }
  const slotsPerStaff = Array.from({length: state.staffCount}, () => Array.from({length: VOICES_PER_STAFF}, () => []));
  let longest = 0;
  for (const {staff, slot, events, cursor} of buckets.values()) {
    if (staff >= state.staffCount) state.staffCount = staff + 1;
    while (slotsPerStaff.length <= staff) slotsPerStaff.push(Array.from({length: VOICES_PER_STAFF}, () => []));
    slotsPerStaff[staff][slot] = [...slotsPerStaff[staff][slot], ...events];
    longest = Math.max(longest, cursor);
  }
  bar.staves = slotsPerStaff.map(voices => ({voices}));
  if (index === 0 || node.getAttribute('implicit') === 'yes') bar.fields.pickupTicks = longest;
  if (index === 0 && !bar.fields.pickupTicks) delete bar.fields.pickupTicks;
  return bar;
}

/** Pure function (new ids). Rests that fill a gap left by a `forward` or a missing voice. */
function gapRests(ticks) {
  const dur = durFromTicks(ticks) ?? {type: 'quarter', dots: 0};
  const exact = ticksOf(dur) === ticks;
  const pieces = exact ? [{dur, ticks}] : [{dur: {type: TYPES[0], dots: 0}, ticks}];
  return pieces.map(({dur: d, ticks: t}) => ({id: newId('r'), kind: 'rest', dur: d, ticks: t, notes: [], gap: true}));
}

/** Command. `<attributes>`: divisions, key, time, staves, clefs. */
function readAttributes(element, bar, state, index) {
  const divisions = intOf(element, 'divisions', 0);
  if (divisions) state.divisions = divisions;
  const key = child(element, 'key');
  if (key) bar.fields.key = {fifths: intOf(key, 'fifths', 0), minor: textOf(key, 'mode') === 'minor'};
  const time = child(element, 'time');
  if (time) {
    const beats = (textOf(time, 'beats') ?? '4').split('+').reduce((sum, part) => sum + Number(part), 0);
    bar.fields.time = {num: beats, den: intOf(time, 'beat-type', 4), ...(time.getAttribute('symbol') && ['common', 'cut'].includes(time.getAttribute('symbol')) ? {symbol: time.getAttribute('symbol')} : {})};
  }
  const staves = intOf(element, 'staves', 0);
  if (staves) state.staffCount = Math.max(state.staffCount, staves);
  for (const clefNode of children(element, 'clef')) {
    const staff = Number(clefNode.getAttribute('number') ?? 1) - 1;
    const clef = {sign: textOf(clefNode, 'sign'), line: intOf(clefNode, 'line', clefDefaultLine(textOf(clefNode, 'sign')))};
    const octaveChange = intOf(clefNode, 'clef-octave-change', 0);
    if (octaveChange) clef.octaveChange = octaveChange;
    if (clef.sign === 'percussion' || clef.sign === 'TAB') { clef.sign = 'G'; clef.line = 2; }
    if (!state.firstClefs) state.firstClefs = {};
    if (index === 0 && !state.firstClefs[staff]) state.firstClefs[staff] = clef;
    else (bar.fields.clefs ??= {})[staff] = clef;
  }
}

/** Pure function. Line a clef sits on when the file omits it. */
const clefDefaultLine = sign => ({G: 2, F: 4, C: 3}[sign] ?? 2);

/** Command. `<direction>`: dynamics, hairpins, words, tempo, rehearsal queue up for the next event of the staff. */
function readDirection(element, bar, pending) {
  const staff = intOf(element, 'staff', 1) - 1;
  const queue = pending.directions[staff] ??= {};
  const placement = element.getAttribute('placement');
  for (const type of children(element, 'direction-type')) {
    for (const item of type.children) {
      if (item.tagName === 'dynamics') { const dynamic = item.firstElementChild?.tagName; if (dynamic && dynamic !== 'other-dynamics') queue.dynamic = dynamic; }
      else if (item.tagName === 'wedge') queue.wedge = {type: item.getAttribute('type'), number: Number(item.getAttribute('number') ?? 1)};
      else if (item.tagName === 'words') {
        const words = item.textContent.trim();
        if (words) { (queue.words ??= []).push(words); queue.below = placement === 'below'; }
      } else if (item.tagName === 'rehearsal') bar.fields.rehearsal = item.textContent.trim();
      else if (item.tagName === 'metronome') {
        const unit = textOf(item, 'beat-unit') ?? 'quarter', perMinute = Number(textOf(item, 'per-minute'));
        if (perMinute) bar.fields.tempo = {...(bar.fields.tempo ?? {}), bpm: Math.round(perMinute), unit, dotted: Boolean(child(item, 'beat-unit-dot'))};
      }
    }
  }
  const sound = child(element, 'sound');
  if (sound?.getAttribute('tempo') && !bar.fields.tempo) bar.fields.tempo = {bpm: Math.round(Number(sound.getAttribute('tempo'))), unit: 'quarter', dotted: false};
  if (bar.fields.tempo && queue.words) {
    const tempoWord = queue.words.find(word => /^[A-Za-z' .,-]+$/.test(word));
    if (tempoWord && !queue.consumed) { bar.fields.tempo.text = tempoWord; queue.words = queue.words.filter(word => word !== tempoWord); if (!queue.words.length) delete queue.words; }
  }
}

/** Command. `<harmony>` -> chord symbol for the next event. */
function readHarmony(element, pending) {
  const root = child(element, 'root');
  if (!root) return;
  const kindNode = child(element, 'kind');
  const bass = child(element, 'bass');
  const chord = {root: textOf(root, 'root-step'), alter: intOf(root, 'root-alter', 0), kind: kindNode?.textContent.trim() ?? 'major',
    text: kindNode?.getAttribute('text') ?? kindText(kindNode?.textContent.trim())};
  if (bass) chord.bass = {step: textOf(bass, 'bass-step'), alter: intOf(bass, 'bass-alter', 0)};
  pending.chord[intOf(element, 'staff', 1) - 1] = chord;
}

/** Pure function. Display suffix for a chord kind when the file gives no text. */
function kindText(kind) {
  const table = {major: '', minor: 'm', dominant: '7', 'major-seventh': 'maj7', 'minor-seventh': 'm7', diminished: 'dim', 'diminished-seventh': 'dim7', augmented: 'aug',
    'half-diminished': 'm7b5', 'major-sixth': '6', 'minor-sixth': 'm6', 'dominant-ninth': '9', 'major-ninth': 'maj9', 'minor-ninth': 'm9', 'suspended-fourth': 'sus4', 'suspended-second': 'sus2', power: '5'};
  return table[kind] ?? '';
}

/** Command. `<barline>`: repeat signs, endings, special bars. */
function readBarline(element, bar) {
  const left = element.getAttribute('location') === 'left';
  const style = textOf(element, 'bar-style');
  const repeat = child(element, 'repeat');
  const ending = child(element, 'ending');
  if (repeat?.getAttribute('direction') === 'forward') bar.fields.repeatStart = true;
  else if (repeat?.getAttribute('direction') === 'backward') bar.fields.repeatEnd = Number(repeat.getAttribute('times') ?? 2);
  else if (!left && BAR_STYLES[style]) bar.fields.barline = BAR_STYLES[style];
  if (ending) {
    const numbers = (ending.getAttribute('number') ?? '1').split(/[,\s]+/).filter(Boolean).map(Number);
    const type = ending.getAttribute('type');
    if (type === 'start') bar.fields.endingStart = numbers;
    else bar.fields.endingStop = {numbers, type};
  }
}

/** Pure function. Attach queued directions and the chord symbol to the event that starts now. */
function attachPending(event, staff, pending) {
  const queue = pending.directions[staff];
  if (queue) {
    if (queue.dynamic) event.dynamic = queue.dynamic;
    if (queue.wedge) event.wedge = queue.wedge;
    if (queue.words) { event.text = queue.words.join(' '); if (queue.below) event.textBelow = true; }
    delete pending.directions[staff];
  }
  if (pending.chord[staff]) { event.chord = pending.chord[staff]; delete pending.chord[staff]; }
}

/** Pure function (new ids). A note or rest event from a `<note>` (first note of a chord). */
function newEvent(element, durationTicks, state) {
  const rest = child(element, 'rest');
  const grace = child(element, 'grace');
  const dur = readDur(element, durationTicks);
  const modification = child(element, 'time-modification');
  const tup = modification ? tupletOf(element, modification, dur, state) : undefined;
  const event = {id: newId(rest ? 'r' : 'e'), kind: rest ? 'rest' : 'note', dur, ticks: grace ? 0 : durationTicks, notes: []};
  if (tup) {
    event.tup = tup;
    if (ticksOf({...dur, actual: tup.actual, normal: tup.normal}) !== durationTicks) { event.dur = durFromTicks(durationTicks) ?? dur; delete event.tup; }
  } else if (!grace && ticksOf(dur) !== durationTicks) {
    event.dur = durFromTicks(durationTicks) ?? dur;
    if (ticksOf(event.dur) !== durationTicks) throw new Error(`A note of ${durationTicks} ticks cannot be written as one note value`);
  }
  if (rest) { if (rest.getAttribute('measure') === 'yes') event.measureRest = true; return event; }
  if (grace) event.grace = grace.getAttribute('slash') === 'yes' ? 'slash' : true;
  event.notes.push(readNote(element, state));
  readEventNotations(element, event);
  readLyrics(element, event);
  return event;
}

/** Pure function. Note value and dots of a `<note>`; falls back to the duration when `<type>` is missing. */
function readDur(element, ticks) {
  const type = textOf(element, 'type');
  if (type && (TYPES.includes(type) || type === 'breve')) return {type, dots: children(element, 'dot').length};
  return durFromTicks(ticks) ?? {type: 'quarter', dots: 0};
}

/** Command. Tuplet membership: a shared id for the notes between tuplet start and stop (or until the ratio is filled). */
function tupletOf(element, modification, dur, state) {
  const actual = intOf(modification, 'actual-notes', 3), normal = intOf(modification, 'normal-notes', 2);
  const marks = children(child(element, 'notations') ?? element, 'tuplet').map(mark => mark.getAttribute('type'));
  const key = `${actual}:${normal}`;
  let open = state.openTuplets.get(key);
  if (!open || marks.includes('start')) { open = {id: newId('t'), sum: 0, expected: normal * baseTicks(dur.type) * (2 - 2 ** -dur.dots)}; state.openTuplets.set(key, open); }
  open.sum += ticksOf({...dur, actual, normal});
  const group = {id: open.id, actual, normal};
  if (marks.includes('stop') || open.sum >= open.expected) state.openTuplets.delete(key);
  return group;
}

/** Pure function (new ids). One `<note>` as a pitch with its tie and fingering. */
function readNote(element, state) {
  const pitchNode = child(element, 'pitch');
  if (!pitchNode) return {id: newId('n'), pitch: {step: 'C', alter: 0, octave: 4}, tieNext: false};
  const alter = Math.round(Number(textOf(pitchNode, 'alter') ?? 0) * SEMITONE_ROUNDING);
  const note = {id: newId('n'), pitch: {step: textOf(pitchNode, 'step'), alter, octave: intOf(pitchNode, 'octave', 4)}, tieNext: false};
  const startsTie = children(element, 'tie').some(tie => tie.getAttribute('type') === 'start')
    || children(child(element, 'notations') ?? element, 'tied').some(tie => tie.getAttribute('type') === 'start');
  note.tieNext = startsTie;
  const fingering = child(child(child(element, 'notations') ?? element, 'technical') ?? element, 'fingering');
  if (fingering?.textContent.trim()) note.fingering = fingering.textContent.trim();
  void state;
  return note;
}

/** Command. Slurs, articulations, ornaments, fermata and arpeggio of a `<note>`'s `<notations>`. */
function readEventNotations(element, event) {
  for (const notations of children(element, 'notations')) {
    for (const item of notations.children) {
      if (item.tagName === 'slur') {
        const type = item.getAttribute('type');
        if (type === 'start' || type === 'stop') (event.slurs ??= []).push({type, number: Number(item.getAttribute('number') ?? 1)});
      } else if (item.tagName === 'fermata') event.fermata = item.getAttribute('type') === 'inverted' ? 'below' : true;
      else if (item.tagName === 'arpeggiate') event.arpeggio = true;
      else if (item.tagName === 'articulations') { for (const mark of item.children) if (ARTICULATIONS[mark.tagName]) (event.artic ??= []).push(ARTICULATIONS[mark.tagName]); }  // braces: without them the next else-if would bind to the inner if and ornaments were never read
      else if (item.tagName === 'ornaments') { for (const mark of item.children) if (ORNAMENTS[mark.tagName]) (event.orn ??= []).push(ORNAMENTS[mark.tagName]); }
    }
  }
}

/** Command. Lyric syllables of a `<note>`. */
function readLyrics(element, event) {
  for (const lyric of children(element, 'lyric')) {
    const text = children(lyric, 'text').map(node => node.textContent.trim()).join(' ');
    if (!text) continue;
    (event.lyrics ??= []).push({verse: Number(lyric.getAttribute('number') ?? 1) || 1, text, syllabic: textOf(lyric, 'syllabic') ?? 'single', ...(child(lyric, 'extend') ? {extend: true} : {})});
  }
}
