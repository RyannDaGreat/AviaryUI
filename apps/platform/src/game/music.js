/* Penguin Platformer music: original chiptune tracks and jingles, and a lookahead sequencer on the AudioContext clock.

   A track is a 4-channel arrangement like a classic sound chip: lead (pulse), harm (pulse: arpeggios, chip chords or a
   counter-melody), bass (triangle) and drums (noise + triangle kick). It is written as sections played in `order`, and
   loops seamlessly from the last bar to the first. Each section has:
     chords  one chord per bar, e.g. "C Em F G"; "Dm,G" splits a bar in equal parts; "C/E" puts E in the bass.
     lead    a note line (below); harmLine / bassLine optionally replace the generated harm / bass with a written line.
     harm, bass, drums   pattern names per bar from the track's pattern tables, e.g. "stab*7 fill" (name*N repeats).
   Note line: space-separated tokens, "|" between bars (each bar must add up to the bar's steps). A token is note[:steps]:
     "E5" an eighth (2 sixteenth steps), "E5:4" a quarter, "r:4" a rest, "-:2" holds the previous note 2 more steps.
   Patterns: one character per sixteenth step. harm: 1-6 = chord tones low to high (voice-led, octave copies above the
   chord's own tones), c = whole chord as a fast chip arpeggio, "-" hold, "." rest. bass: R root (or slash bass), O root
   an octave up, F fifth, L fifth below, T third, X the chord's 4th tone. drums: k kick, s snare, h closed hat, o open
   hat, c crash, t high tom, m low tom, K kick+hat, S snare+hat, C crash+kick.

   All melodies and progressions here are original compositions for this game. */

import {audioContext, musicBus, onAudioInit, tone, noise, midiToHz, noteToMidi, gainNode} from "./audio.js";
import {THEMES} from "./constants.js";

const LOOKAHEAD = 0.12;  // s scheduled ahead of the clock: covers main-thread stalls up to this long
const TICK_MS = 25;  // scheduler wake-up period; far shorter than LOOKAHEAD so a late tick never starves it
const BEHIND_LIMIT = 0.25;  // s; if the clock got this far ahead of the schedule (tab stalled), skip ahead, don't burst
const START_DELAY = 0.03;  // s between a call and the first scheduled note, so its start is never already in the past
const START_FADE = 0.03;  // s fade-in when nothing was playing (avoids a click)
const CROSSFADE = 0.6;  // s fade between tracks
const PAUSE_FADE = 0.06;  // s duck on game pause
const JINGLE_CUT_FADE = 0.08;  // s fade-out of the track a full jingle interrupts
const CHECKPOINT_DUCK = 0.3;  // music level under the checkpoint jingle
const HURRY_RATE = 1.25;  // tempo multiplier in hurry mode (low time)
const CHIP_FRAME = 1 / 60;  // s per step of a chip chord arpeggio: one video frame, as on the old consoles
const JINGLE_TAIL = 0.4;  // s after a jingle's last note for releases and cymbals to ring out
const TRACE_LENGTH = 512;  // scheduler trace entries kept for the dev bench's timing check
const STEPS_PER_BAR = 16;
const STEPS_PER_BEAT = 4;
const DEFAULT_NOTE_STEPS = 2;  // a bare note token is an eighth
const BASS_LOW = 40;  // E2: bass roots are placed in E2..D#3, the triangle's warm range
const HARM_CENTER = 70;  // Bb4: default centre of the harm channel's chord voicings
const VOICING_RANGE_WEIGHT = 0.5;  // how strongly a voicing is pulled towards the centre vs. towards the previous chord

/* Default instrument per channel (vol is linear gain before the music bus; envelope times in s; gate = fraction of the
   note's length that is held, the rest is the gap that articulates repeated notes). Tracks override any field. */
const VOICE_DEFAULTS = {
  lead: {wave: "pulse25", vol: 0.15, attack: 0.004, decay: 0.12, sustain: 0.65, release: 0.05, gate: 0.9, pan: 0.12, vib: {rate: 5.5, cents: 14, delay: 0.16}},
  harm: {wave: "pulse12", vol: 0.075, attack: 0.003, decay: 0.08, sustain: 0.5, release: 0.03, gate: 0.85, pan: -0.22, center: HARM_CENTER},
  bass: {wave: "tri", vol: 0.3, attack: 0.003, decay: 0.05, sustain: 0.9, release: 0.02, gate: 0.85, pan: 0},
  drums: {vol: 0.45, pan: 0},
};

const CHORD_QUALITIES = {
  "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9],
  sus2: [0, 2, 7], sus4: [0, 5, 7], "7sus4": [0, 5, 7, 10], dim: [0, 3, 6], aug: [0, 4, 8], add9: [0, 4, 7, 14],
};

/* ───────────────────────────── drum kit ─────────────────────────────
   Each hit is a short tone/noise recipe (values tuned by ear); vol is the track's drum level. */

const KIT = {
  k: (v, vol) => Math.max(tone(v, {wave: "tri", f: 160, to: 45, glide: 0.07, dur: 0.09, vol: vol * 1.6}), noise(v, {f: 1500, dur: 0.015, vol: vol * 0.4})),
  s: (v, vol) => Math.max(noise(v, {filter: "highpass", f: 900, dur: 0.12, vol: vol * 0.8}), tone(v, {wave: "pulse50", f: 220, to: 140, dur: 0.05, vol: vol * 0.25})),
  h: (v, vol) => noise(v, {filter: "highpass", f: 7000, dur: 0.03, vol: vol * 0.5}),
  o: (v, vol) => noise(v, {filter: "highpass", f: 6000, dur: 0.14, vol: vol * 0.4}),
  c: (v, vol) => noise(v, {filter: "highpass", f: 3500, dur: 0.7, vol: vol * 0.45}),
  t: (v, vol) => tone(v, {wave: "tri", f: 260, to: 140, dur: 0.12, vol: vol * 1.3}),
  m: (v, vol) => tone(v, {wave: "tri", f: 170, to: 90, dur: 0.14, vol: vol * 1.3}),
};
const KIT_COMBOS = {K: "kh", S: "sh", C: "ck"};

/* ───────────────────────────── pure music helpers ───────────────────────────── */

/**
 * Pure function. Parses a chord symbol into pitch classes (root first) and its bass pitch class.
 *
 * @param {string} symbol - e.g. "C", "F#m", "Bb7", "Cmaj7", "C/E"
 * @returns {{pcs: number[], bass: number, intervals: number[]}}
 *
 * @example parseChord("Am") // {pcs: [9, 0, 4], bass: 9, intervals: [0, 3, 7]}
 * @example parseChord("C/E").bass // 4
 */
export function parseChord(symbol) {
  const match = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(symbol);
  const intervals = match && CHORD_QUALITIES[match[2]];
  if (!intervals) throw new Error(`Bad chord "${symbol}"`);
  const root = noteToMidi(`${match[1]}4`) % 12;
  const pcs = intervals.map(i => (root + i) % 12);
  return {pcs, bass: match[3] ? noteToMidi(`${match[3]}4`) % 12 : root, intervals};
}

/**
 * Pure function. Expands "name*N" repeats into one entry per bar and checks the count.
 *
 * @example expandBars("main*3 fill", 4) // ["main", "main", "main", "fill"]
 */
export function expandBars(spec, bars) {
  const list = spec.trim().split(/\s+/).flatMap(token => {
    const [name, times = "1"] = token.split("*");
    return Array(Number(times)).fill(name);
  });
  if (list.length !== bars) throw new Error(`"${spec}" gives ${list.length} bars, the section has ${bars}`);
  return list;
}

/**
 * Pure function. Parses a section's chord string into, per bar, the chords with their start step and length.
 *
 * @example parseBarChords("C Dm,G", 16)[1] // [{chord: Dm, start: 0, len: 8}, {chord: G, start: 8, len: 8}]
 */
export function parseBarChords(spec, stepsPerBar) {
  return spec.trim().split(/\s+/).map(bar => {
    const parts = bar.split(",");
    const len = stepsPerBar / parts.length;
    if (!Number.isInteger(len)) throw new Error(`Bar "${bar}" does not split ${stepsPerBar} steps evenly`);
    return parts.map((symbol, i) => ({chord: parseChord(symbol), start: i * len, len}));
  });
}

/**
 * Pure function. Parses a note line into notes with step positions; checks every bar adds up to stepsPerBar.
 *
 * @param {string} line - e.g. "E5 G5 C6:4 r:4 -:2 | ..."
 * @param {number} stepsPerBar
 * @param {number} bars - expected bar count
 * @returns {{step: number, len: number, midi: number}[]}
 *
 * @example parseLine("C5:4 -:4 E5 r:6", 16, 1) // [{step: 0, len: 8, midi: 72}, {step: 8, len: 2, midi: 76}]
 */
export function parseLine(line, stepsPerBar, bars) {
  const barTexts = line.split("|");
  if (barTexts.length !== bars) throw new Error(`Line has ${barTexts.length} bars, expected ${bars}: "${line}"`);
  const out = [];
  barTexts.forEach((text, bar) => {
    let pos = 0;
    for (const token of text.trim().split(/\s+/)) {
      const [name, count] = token.split(":");
      const len = count ? Number(count) : DEFAULT_NOTE_STEPS;
      const step = bar * stepsPerBar + pos;
      if (name === "-") {
        if (!out.length) throw new Error(`Tie with nothing before it in "${line}"`);
        out.at(-1).len += len;
      } else if (name !== "r") out.push({step, len, midi: noteToMidi(name)});
      pos += len;
    }
    if (pos !== stepsPerBar) throw new Error(`Bar ${bar + 1} has ${pos} steps, not ${stepsPerBar}: "${text.trim()}"`);
  });
  return out;
}

/**
 * Pure function. Splits a one-character-per-step pattern into hits with lengths ("-" extends, "." rests).
 *
 * @example patternHits("R-.O") // [{step: 0, len: 2, char: "R"}, {step: 3, len: 1, char: "O"}]
 */
export function patternHits(pattern) {
  const hits = [];
  [...pattern].forEach((char, step) => {
    if (char === "-") {
      if (!hits.length) throw new Error(`Pattern "${pattern}" starts with a hold`);
      hits.at(-1).len++;
    } else if (char !== ".") hits.push({step, len: 1, char});
    else hits.push(null);  // a rest ends the previous hit's holds
  });
  return hits.filter(Boolean);
}

/**
 * Pure function. Picks the voicing of a chord (as MIDI notes, ascending) that moves least from the previous voicing while
 * staying near center: smooth voice leading for arpeggios and chip chords.
 *
 * @param {number[]} pcs - pitch classes, root first
 * @param {number} center - MIDI note the voicing should hover around
 * @param {number[]|null} prev - previous voicing
 * @returns {number[]}
 *
 * @example voiceChord([0, 4, 7], 66, null) // [64, 67, 72]  (C major near F#4: first inversion E-G-C)
 * @example voiceChord([5, 9, 0], 66, [60, 64, 67]) // [60, 65, 69]  (F major as C-F-A: the C stays put)
 */
export function voiceChord(pcs, center, prev) {
  const mean = notes => notes.reduce((a, b) => a + b, 0) / notes.length;
  let best = null;
  let bestScore = Infinity;
  for (let k = 0; k < pcs.length; k++) {
    const order = [...pcs.slice(k), ...pcs.slice(0, k)];
    for (let base = center - 18; base <= center + 6; base++) {
      if ((base % 12 + 12) % 12 !== order[0]) continue;
      const voicing = [base];
      for (const pc of order.slice(1)) {
        let next = voicing.at(-1) + 1;
        while ((next % 12 + 12) % 12 !== pc) next++;
        voicing.push(next);
      }
      const motion = prev ? Math.abs(mean(voicing) - mean(prev)) + common(voicing, prev) : 0;
      const score = motion + VOICING_RANGE_WEIGHT * Math.abs(mean(voicing) - center);
      if (score < bestScore) [best, bestScore] = [voicing, score];
    }
  }
  return best;
}

/** Pure function. Voice-leading cost: summed distance from each note to its nearest note in the other voicing. @example common([60, 64], [60, 65]) // 1 */
function common(a, b) { return a.reduce((sum, n) => sum + Math.min(...b.map(m => Math.abs(n - m))), 0); }

/**
 * Pure function. Bass MIDI note for a bass pattern character over a chord.
 *
 * @example bassNote("R", parseChord("C")) // 48 (C3)
 * @example bassNote("F", parseChord("A")) // 52 (E3, the fifth above A2)
 */
export function bassNote(char, chord) {
  const place = pc => BASS_LOW + ((pc - BASS_LOW) % 12 + 12) % 12;
  const root = place(chord.pcs[0]);
  const table = {R: place(chord.bass), O: place(chord.bass) + 12, F: root + 7, L: root - 5, T: root + chord.intervals[1], X: root + (chord.intervals[3] ?? 12)};
  if (!(char in table)) throw new Error(`Bad bass pattern character "${char}"`);
  return table[char];
}

/**
 * Pure function. Compiles a track definition into a step-indexed event table, validating every line and pattern.
 *
 * @param {object} def - see the file header
 * @returns {{id, stepsPerBar, stepsPerBeat, loopSteps, bars, events: object[][], voices, endStep}}
 *   events[step] lists {ch: "lead"|"harm"|"bass", len, midi | midis} and {ch: "drums", hit}
 *
 * @example compileTrack(TRACK_DEFS[0]).loopSteps // 512 (32 bars of 16 steps)
 */
export function compileTrack(def) {
  const spb = def.stepsPerBar ?? STEPS_PER_BAR;
  const voices = Object.fromEntries(Object.entries(VOICE_DEFAULTS).map(([ch, base]) => [ch, {...base, ...def.voices?.[ch]}]));
  const list = [];
  let offset = 0;
  let prevVoicing = null;
  const pattern = (table, name) => {
    const text = def.patterns[table]?.[name];
    if (text === undefined) throw new Error(`${def.id}: no ${table} pattern "${name}"`);
    if (text.length !== spb) throw new Error(`${def.id}: ${table} pattern "${name}" has ${text.length} steps, not ${spb}`);
    return text;
  };
  for (const sectionName of def.order) {
    const section = def.sections[sectionName];
    if (!section) throw new Error(`${def.id}: no section "${sectionName}"`);
    const barChords = parseBarChords(section.chords, spb);
    const bars = barChords.length;
    const chordAt = (bar, step) => barChords[bar].find(c => step >= c.start && step < c.start + c.len).chord;
    const addLine = (ch, line) => { for (const n of parseLine(line, spb, bars)) list.push({step: offset + n.step, ch, len: n.len, midi: n.midi}); };
    addLine("lead", section.lead);
    if (section.harmLine) addLine("harm", section.harmLine);
    if (section.bassLine) addLine("bass", section.bassLine);
    for (let bar = 0; bar < bars; bar++) {
      const at = offset + bar * spb;
      if (!section.harmLine) {
        for (const hit of patternHits(pattern("harm", expandBars(section.harm, bars)[bar]))) {
          const chord = chordAt(bar, hit.step);
          prevVoicing = voiceChord(chord.pcs, voices.harm.center, prevVoicing);
          const tones = [...prevVoicing, ...prevVoicing.map(n => n + 12)];
          const event = hit.char === "c" ? {midis: prevVoicing} : {midi: tones[Number(hit.char) - 1]};
          if (event.midi === undefined && !event.midis) throw new Error(`${def.id}: bad harm character "${hit.char}"`);
          list.push({step: at + hit.step, ch: "harm", len: hit.len, ...event});
        }
      }
      if (!section.bassLine) {
        for (const hit of patternHits(pattern("bass", expandBars(section.bass, bars)[bar]))) {
          list.push({step: at + hit.step, ch: "bass", len: hit.len, midi: bassNote(hit.char, chordAt(bar, hit.step))});
        }
      }
      for (const hit of patternHits(pattern("drums", expandBars(section.drums, bars)[bar]))) {
        for (const h of KIT_COMBOS[hit.char] ?? hit.char) {
          if (!KIT[h]) throw new Error(`${def.id}: bad drum character "${h}"`);
          list.push({step: at + hit.step, ch: "drums", len: 1, hit: h});
        }
      }
    }
    offset += bars * spb;
  }
  const events = Array.from({length: offset}, () => []);
  for (const e of list) events[e.step].push(e);
  const endStep = Math.max(...list.map(e => e.step + e.len));
  return {id: def.id, stepsPerBar: spb, stepsPerBeat: def.stepsPerBeat ?? STEPS_PER_BEAT, swing: def.swing ?? 0, bpm: def.bpm,
    echo: def.echo ?? null, loopSteps: offset, bars: offset / spb, events, voices, endStep};
}

/**
 * Pure function. Seconds per sixteenth step at a tempo and rate multiplier.
 *
 * @example secondsPerStep({bpm: 150, stepsPerBeat: 4}, 1) // 0.1
 */
export function secondsPerStep(track, rate) { return 60 / (track.bpm * track.stepsPerBeat * rate); }

/* ───────────────────────────── the tracks ─────────────────────────────
   Every track: 4/4 (or 3/4) sections, seamless loop, A/B sections, drum fills at section ends. */

/* Shared drum/bass/harm pattern vocabulary; tracks add their own. */
const COMMON_PATTERNS = {
  harm: {arp: "1234321234321234", arp8: "1-2-3-4-3-2-3-4-", stab: "..c-..c-..c-..c-", up16: "1234123412341234", none: "................"},
  drums: {none: "................"},
};

/**
 * Pure function. Merges a track's pattern tables over the shared ones.
 *
 * @example withPatterns({drums: {x: "k..."}}).drums // {none: "................", x: "k..."}
 */
function withPatterns(own) {
  const out = {};
  for (const table of ["harm", "bass", "drums"]) out[table] = {...COMMON_PATTERNS[table], ...own[table]};
  return out;
}

const GLACIER_A = "E5 G5 C6:3 B5:1 A5 G5 E5 G5 | G5:3 E5:1 D5 E5 B4:4 r:4 | A5 C6 A5 F5 G5 A5 C6:4 | B5:3 A5:1 G5 D5 G5:8 | " +
  "E5 G5 C6:3 B5:1 A5 G5 E5 C6 | E6:3 D6:1 C6 A5 E5:4 r A5 | F5 A5 D6 C6 B5 G5 D5 F5 | E5:4 C5 G4 C5:4 r:4";
const TITLE_A7 = "D5:3 D5:1 G5:4 B5:6 A5 | G5:3 E5:1 C5:4 E5:4 G5:4 | B5:3 A5:1 G5:4 E5:4 B4:4 | A4:3 B4:1 D5:4 F#5:8 | " +
  "D5:3 D5:1 G5:4 B5:6 D6 | E6:6 D6 C6:4 G5:4 | A5:3 C6:1 B5 A5 F#5:4 D5:4";
const AURORA_A2 = "E5:4 F#5:4 G5:4 | B5:6 A5 G5:4 | A5:4 C6:4 E6:4 | D6:8 F#5:4 | G5:6 F#5 E5:4 | G5:4 B5:4 E6:4 | D6:6 C6 A5:4 | B5:12";
const CAVERN_A = "A4 C5 E5:4 r D5 E5:4 | F5:6 E5 C5:4 r:4 | D5 F5 A5:4 G5 F5 E5:4 | E5:8 G#4:4 B4:4 | " +
  "A4 C5 E5:4 r A5 G5:4 | F5:4 A5:4 C6:6 B5 | Bb5:6 A5 F5:4 D5:4 | E5:6 D5 G#4:8";
const EMBER_A = "A5:3 A5:3 G5 A5 C6 A5:4 | F5:3 F5:3 E5 D5:4 r:4 | D6:3 D6:3 C6 Bb5 A5 F5:4 | G5:3 E5:3 C5 E5 G5 C6:4 | " +
  "A5:3 A5:3 G5 A5 C6 D6:4 | F6:3 E6:3 D6 C6 A5 F5 D5 | Bb5 D6 F6:4 E6 C6 G5:4 | C#6:4 A5:4 E5 G5 C#6 E6";
const CASTLE_A = "C5 Eb5 G5 C6:4 B5 C6 G5 | Ab5:6 G5 Eb5:4 C5:4 | F5 Ab5 C6 F6:4 Eb6 D6 C6 | B5:8 G5:4 D5:4 | " +
  "C6 D6 Eb6:4 D6 C6 B5 C6 | Ab5:4 C6:4 Eb6:6 D6 | C6:4 Ab5:4 F5 Ab5 C6 D6 | B5:4 G5:4 F5:4 D5:4";

export const TRACK_DEFS = [
  {
    id: "title", name: "Polar Promenade", theme: null, bpm: 132,
    patterns: withPatterns({
      harm: {quarters: "c-..c-..c-..c-.."},
      bass: {march: "R-.RF-.FR-.RO-.F"},
      drums: {main: "k.h.s.hhk.h.s.hs", start: "c.h.s.hhk.h.s.hs", roll: "k.s.s.sss.ssssss"},
    }),
    sections: {
      A: {chords: "G C Em D G C Am,D G", lead: `${TITLE_A7} | G5:8 r:4 D5 F#5`, harm: "quarters*8", bass: "march*8", drums: "start main*6 roll"},
      A2: {chords: "G C Em D G C Am,D G", lead: `${TITLE_A7} | G5:8 r:4 D5 F#5`, harm: "arp8*8", bass: "march*8", drums: "start main*6 roll"},
      B: {chords: "Em C G D Em C Am D7", harm: "arp8*8", bass: "march*8", drums: "start main*6 roll",
        lead: "G5:4 F#5 E5 B4:8 | C5 E5 G5:4 C6:4 B5:4 | B5:4 A5 G5 D5:8 | F#5 A5 D6:4 C6:4 A5:4 | " +
          "G5:4 B5:4 E6:6 D6 | C6:4 B5 A5 G5:4 E5:4 | A5:4 C6:4 E6:4 D6 C6 | B5:4 A5:4 F#5 A5 C6 F#5"},
      A3: {chords: "G C Em D G C Am,D G", lead: `${TITLE_A7} | G5:12 D5:4`, harm: "up16*7 quarters", bass: "march*8", drums: "start main*6 roll"},
    },
    order: ["A", "A2", "B", "A3"],
  },
  {
    id: "glacier", name: "Floe Hopper", theme: "glacier", bpm: 150, swing: 0.4,
    patterns: withPatterns({
      bass: {bounce: "R.O.F.O.R.O.F.O.", walk: "R-O-R-O-F-O-T-O-"},
      drums: {main: "k.h.s.hkk.h.s.h.", start: "c.h.s.hkk.h.s.h.", fill: "k.h.s.h.s.s.sstm"},
    }),
    sections: {
      A: {chords: "C Em F G C Am Dm,G C", lead: GLACIER_A, harm: "stab*8", bass: "bounce*8", drums: "start main*6 fill"},
      A2: {chords: "C Em F G C Am Dm,G C", lead: GLACIER_A, harm: "arp*8", bass: "bounce*8", drums: "start main*6 fill"},
      B: {chords: "F G Em Am Dm Em F G7", harm: "arp8*8", bass: "walk*8", drums: "start main*6 fill",
        lead: "A5:6 G5 F5:4 C5:4 | D5 G5 B5:4 A5:4 G5:4 | G5:6 E5 B4:4 E5:4 | C6:3 B5:1 A5 E5 A5:8 | " +
          "F5:6 E5 D5:4 A5:4 | G5:3 F5:1 E5 B4 E5:8 | A5 C6 F6 E6 D6 C6 A5 F5 | G5:4 B5:4 D6 F6 D6 B5"},
    },
    order: ["A", "A2", "B", "A2"],
  },
  {
    id: "aurora", name: "Curtain of Lights", theme: "aurora", bpm: 88, stepsPerBar: 12,
    echo: {beats: 0.75, feedback: 0.38, send: 0.35},
    voices: {lead: {wave: "pulse50", vol: 0.12, attack: 0.03, decay: 0.3, sustain: 0.7, release: 0.15, vib: {rate: 4.5, cents: 18, delay: 0.25}},
      harm: {vol: 0.06, center: 79, release: 0.08}},
    patterns: {
      harm: {slow: "1-2-3-4-3-2-", shimmer: "123432123432"},
      bass: {long: "R-------F---", rock: "R-----O---F-"},
      drums: {light: "k.....h.....", main: "k...h.s...h.", fill: "k...s.s.sstt"},
    },
    sections: {
      A: {chords: "Em7 Cmaj7 Am7 Bm7 Em7 Cmaj7 Am7 B7", harm: "slow*8", bass: "long*8", drums: "light*8",
        lead: "B4:4 E5:4 F#5:4 | G5:8 B5:4 | A5:6 G5 E5:4 | F#5:12 | B4:4 E5:4 G5:4 | B5:8 C6 B5 | A5:4 E5:4 C6:4 | B5:8 D#5:4"},
      A2: {chords: "Em7 Cmaj7 Am7 Bm7 Em7 Cmaj7 Am7 B7", lead: AURORA_A2, harm: "shimmer*8", bass: "long*8", drums: "main*7 fill"},
      B: {chords: "Cmaj7 D Bm7 Em7 Am7 D Gmaj7 B7", harm: "shimmer*8", bass: "rock*8", drums: "main*7 fill",
        lead: "E6:6 D6 B5:4 | A5:6 F#5 D5:4 | F#5:4 A5:4 D6:4 | B5:12 | C6:6 B5 A5:4 | F#5:4 A5:4 C6:4 | B5:8 D6:4 | D#6:6 C6 A5 F#5"},
    },
    order: ["A", "A2", "B", "A2"],
  },
  {
    id: "cavern", name: "Geode Hollow", theme: "cavern", bpm: 104,
    echo: {beats: 0.75, feedback: 0.42, send: 0.4},
    voices: {lead: {wave: "pulse50", vol: 0.12, attack: 0.008, decay: 0.2, sustain: 0.5, release: 0.08}, harm: {center: 64, vol: 0.07}},
    patterns: withPatterns({
      harm: {broken: "1.3.2.3.1.3.2.3.", drip: "1...2...3...2..."},
      bass: {tresillo: "R--R--R-R--R--F-", drone: "R---------------"},
      drums: {main: "k..hs..hk.k.s.h.", start: "c..hs..hk.k.s.h.", fill: "k..hs..hk.s.sstm", sparse: "k.......h......."},
    }),
    sections: {
      A: {chords: "Am F Dm E Am F Bb E7", lead: CAVERN_A, harm: "broken*8", bass: "tresillo*8", drums: "start main*6 fill"},
      B: {chords: "Dm Am Dm E F G Am E", harm: "up16*8", bass: "tresillo*8", drums: "start main*6 fill",
        lead: "r:4 D6 C6 A5:4 F5:4 | E5:6 A5 C6:8 | D6 E6 F6:4 E6 D6 A5:4 | B5:6 G#5 E5:8 | " +
          "A5:4 C6:4 F6:4 E6:4 | D6:6 B5 G5:8 | C6:4 B5 A5 E5:4 C5:4 | B4:4 E5:4 G#5:4 B5:4"},
      C: {chords: "Am Am F F Dm Dm E E", harm: "drip*8", bass: "drone*8", drums: "sparse*7 fill",
        lead: "A6:1 r:15 | r:8 E6:1 r:7 | C6:1 r:7 A5:1 r:7 | r:16 | F6:1 r:5 D6:1 r:9 | r:8 A5:1 r:7 | G#5:1 r:7 B5:1 r:7 | " +
          "E6:1 r:3 D6:1 r:3 B5:1 r:3 G#5:1 r:3"},
    },
    order: ["A", "B", "A", "C"],
  },
  {
    id: "ember", name: "Cinder Rush", theme: "ember", bpm: 168,
    voices: {lead: {vol: 0.14, decay: 0.08, sustain: 0.7}, harm: {vol: 0.065}},
    patterns: withPatterns({
      harm: {drive: "c.c..c..c.c..c..", three: "1-2-3-1-2-3-1-2-"},
      bass: {pump: "R-R-O-R-R-R-O-R-", climb: "R-R-O-R-F-R-O-R-"},
      drums: {main: "k.hhs.hhk.khs.hh", start: "c.hhs.hhk.khs.hh", fill: "k.hhs.hhs.sss.ss", run: "k.hks.hhk.hks.hk"},
    }),
    sections: {
      A: {chords: "Dm Dm Bb C Dm Dm Bb,C A", lead: EMBER_A, harm: "drive*8", bass: "pump*8", drums: "start main*6 fill"},
      A2: {chords: "Dm Dm Bb C Dm Dm Bb,C A", lead: EMBER_A, harm: "up16*8", bass: "pump*8", drums: "start main*6 fill"},
      B: {chords: "Bb C F A Bb C Dm A", harm: "three*8", bass: "climb*8", drums: "start run*6 fill",
        lead: "F6:8 D6:4 Bb5:4 | E6:8 C6:4 G5:4 | A5:4 C6:4 F6:4 E6 C6 | E6:12 C#6:4 | " +
          "D6:4 F6:4 Bb6:6 A6 | G6:4 E6:4 C6:4 E6:4 | F6:4 E6 D6 A5:4 D6:4 | C#6 E6 A6:4 G6 E6 C#6 A5"},
    },
    order: ["A", "A2", "B", "A2"],
  },
  {
    id: "castle", name: "Blizzard Citadel", theme: null, bpm: 144,
    voices: {lead: {wave: "pulse50", vol: 0.12, sustain: 0.7}, harm: {wave: "pulse25", vol: 0.06, center: 67}},
    patterns: withPatterns({
      harm: {hits: "c-.c-.c-c-.c-.c-", toll: "1.4.1.4.1.4.1.4."},
      bass: {pulse: "R.R.O.R.R.R.O.R.", eights: "R.R.R.R.R.R.R.R."},
      drums: {main: "k.h.s.hkk.h.s.hs", start: "c.h.s.hkk.h.s.hs", fill: "k.s.s.ssk.ssssss", gallop: "k.k.s.k.k.k.s.kk"},
    }),
    sections: {
      A: {chords: "Cm Ab Fm G Cm Ab Fm G7", lead: CASTLE_A, harm: "up16*8", bass: "pulse*8", drums: "start main*6 fill"},
      B: {chords: "Eb Bb Cm G Ab Eb Fm G", harm: "hits*8", bass: "pulse*8", drums: "start main*6 fill",
        lead: "G5:6 Bb5 Eb6:8 | D6:6 C6 Bb5:4 F5:4 | G5:4 C6:4 Eb6:4 D6 C6 | D6:8 B5:8 | " +
          "C6:4 Eb6:4 Ab6:6 G6 | G6:4 Eb6:4 Bb5:4 G5:4 | Ab5 C6 F6:4 Eb6 D6 C6 Ab5 | B5 C6 D6 F6 G6:4 B5:4"},
      C: {chords: "Cm Db Cm Db Ab G Ab G", harm: "toll*8", bass: "eights*8", drums: "gallop*7 fill",
        lead: "G5 G5 r G5 Ab5:4 G5:4 | Ab5 Ab5 r Ab5 Bb5:4 Ab5:4 | G5 G5 r G5 C6:4 Eb6:4 | F6:8 Db6:4 Ab5:4 | " +
          "C6 C6 r C6 Eb6:4 C6:4 | B5 B5 r B5 D6:4 B5:4 | C6:4 Eb6:4 Ab6:4 G6:4 | F6:4 D6:4 B5:4 G5:4"},
    },
    order: ["A", "B", "C", "A"],
  },
];

/* Jingles: the same format, played once. */
const JINGLE_DEFS = {
  clear: {bpm: 200, patterns: withPatterns({
    harm: {end: "c---------......"}, bass: {eights: "R.R.R.R.R.R.R.R.", end: "R---------......"},
    drums: {beat: "k.s.k.s.k.s.ssss", turn: "k.s.k.s.k.s.sstt", end: "c..............."}}),
    sections: {J: {chords: "C F,G C", lead: "C5:1 E5:1 G5:1 C6:1 E6 C6 G6:6 r | A6 F6 C6 A5 B5 D6 G6:4 | E6:10 r:6",
      harm: "up16*2 end", bass: "eights*2 end", drums: "beat turn end"}}},
  death: {bpm: 150, voices: {lead: {vib: {rate: 6, cents: 30, delay: 0.05}}},
    patterns: withPatterns({harm: {hold: "c-------c-------"}, bass: {hold: "R-------R-------"}}),
    sections: {J: {chords: "Am,Fm6", lead: "E6:1 r:1 C6:1 r:1 A5 E5 Ab5 F5 D5:4", harm: "hold", bass: "hold", drums: "none"}}},
  checkpoint: {bpm: 200, stepsPerBar: 8, patterns: {harm: {up: "..1234--"}, bass: {hold: "R-------"}, drums: {none: "........"}},
    sections: {J: {chords: "C", lead: "C6:1 E6:1 G6:1 C7:5", harm: "up", bass: "hold", drums: "none"}}},
  campaign: {bpm: 160, patterns: withPatterns({
    harm: {end: "c-----------...."}, bass: {oct: "R-O-R-O-R-O-R-O-", end: "R-----------...."},
    drums: {start: "c.h.s.h.k.h.s.h.", main: "k.h.s.h.k.h.s.h.", roll: "k.s.k.s.ssssssss", end: "c..............."}}),
    sections: {J: {chords: "G C Am,D G", lead: "D5 G5 B5 D6:6 B5 D6 | E6:6 D6 C6 E6 G6:4 | C6 E6 A6:4 F#6:4 A6:4 | G6:12 r:4",
      harm: "up16*3 end", bass: "oct*3 end", drums: "start main roll end"}}},
};

const COMPILED = new Map(TRACK_DEFS.map(def => [def.id, compileTrack(def)]));
const JINGLES = Object.fromEntries(Object.entries(JINGLE_DEFS).map(([id, def]) => {
  const track = compileTrack({...def, id, order: ["J"]});
  return [id, {...track, duration: track.endStep * secondsPerStep(track, 1) + JINGLE_TAIL}];
}));

/** The track list the game shows: {id, name, theme (a THEMES entry, or null for title/castle), bpm, bars}. */
export const TRACKS = TRACK_DEFS.map(({id, name, theme, bpm}) => ({id, name, theme, bpm, bars: COMPILED.get(id).bars}));

/** Names of the jingles playJingle accepts. */
export const JINGLE_NAMES = Object.keys(JINGLES);

for (const theme of THEMES) if (!TRACKS.some(t => t.theme === theme)) throw new Error(`No music track for theme "${theme}"`);

/**
 * Query (reads the track table). The compiled track for an id or "theme:<name>"; throws on unknown ids.
 *
 * @example resolveTrack("theme:glacier").id // "glacier"
 */
export function resolveTrack(id) {
  const themed = /^theme:(.+)$/.exec(id);
  const track = themed ? COMPILED.get(TRACKS.find(t => t.theme === themed[1])?.id) : COMPILED.get(id);
  if (!track) throw new Error(`Unknown music track "${id}"`);
  return track;
}

/* ───────────────────────────── scheduling (shared by live play and offline render) ───────────────────────────── */

/**
 * Command. Builds a track's channel buses in ctx: per-channel panners -> track fader -> dest, plus the echo send
 * (lead and harm) when the track has one.
 *
 * @returns {{fader: GainNode, outs: {lead, harm, bass, drums}}}
 */
function buildTrackOutput(ctx, dest, track) {
  const fader = gainNode(ctx, 1);
  fader.connect(dest);
  const outs = {};
  for (const ch of ["lead", "harm", "bass", "drums"]) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = track.voices[ch].pan;
    panner.connect(fader);
    outs[ch] = panner;
  }
  if (track.echo) {
    const send = gainNode(ctx, track.echo.send);
    const delay = ctx.createDelay(1);
    delay.delayTime.value = track.echo.beats * 60 / track.bpm;
    const feedback = gainNode(ctx, track.echo.feedback);
    send.connect(delay).connect(feedback).connect(delay);
    delay.connect(fader);
    outs.lead.connect(send);
    outs.harm.connect(send);
  }
  return {fader, outs};
}

/**
 * Command. Plays every event of one step at time t (swing shifts the off-beat eighths), collecting started sources.
 */
function scheduleStep(ctx, outs, track, step, t, sps, sources) {
  const local = step % track.loopSteps;
  const swung = local % track.stepsPerBeat === track.stepsPerBeat / 2 ? t + track.swing * sps : t;
  for (const e of track.events[local]) {
    const v = {ctx, out: outs[e.ch], t: swung, p: 1, sources};
    const voice = track.voices[e.ch];
    if (e.ch === "drums") KIT[e.hit](v, voice.vol);
    else {
      const freqs = e.midis?.map(midiToHz);
      tone(v, {...voice, f: freqs ? freqs[0] : midiToHz(e.midi), arp: freqs, arpStep: CHIP_FRAME, dur: e.len * sps * voice.gate});
    }
  }
}

/**
 * Command. Renders the first `seconds` of a track into dest of ctx (used with an OfflineAudioContext on the dev bench).
 *
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {string} id - track id or "theme:<name>"
 * @param {number} seconds
 * @param {number} [rate] - tempo multiplier (HURRY_RATE to hear hurry mode)
 */
export function renderTrackInto(ctx, dest, id, seconds, rate = 1) {
  const track = resolveTrack(id);
  const {outs} = buildTrackOutput(ctx, dest, track);
  const sps = secondsPerStep(track, rate);
  for (let step = 0, t = 0; t < seconds; step++, t += sps) scheduleStep(ctx, outs, track, step, t, sps, []);
}

/**
 * Command. Schedules a whole jingle into dest of ctx from time t0.
 *
 * @returns {number} the time the jingle has finished ringing
 */
export function renderJingleInto(ctx, dest, name, t0 = 0) {
  const jingle = JINGLES[name];
  if (!jingle) throw new Error(`Unknown jingle "${name}"`);
  const {outs} = buildTrackOutput(ctx, dest, jingle);
  const sps = secondsPerStep(jingle, 1);
  for (let step = 0; step < jingle.loopSteps; step++) scheduleStep(ctx, outs, jingle, step, t0 + step * sps, sps, []);
  return t0 + jingle.duration;
}

/* ───────────────────────────── live player ─────────────────────────────
   Graph per context: track faders -> duck (jingles) -> pause gain -> music bus. A player is one playing track; during a
   crossfade the old player keeps scheduling until its fade ends. */

let graph = null;  // {ctx, duck, pause}
let current = null;  // the player of the current track
const players = new Set();
let timer = null;
let hurry = false;
let paused = false;
let pendingId = null;  // a track requested before the first user gesture
/** Dev: the last scheduled steps {id, step, time, sps} so the bench can check the scheduler keeps time. */
export const schedulerTrace = [];

onAudioInit(() => { if (pendingId) playMusic(pendingId); });

/** Command. Creates the duck and pause gains on the music bus once per context. */
function ensureGraph() {
  const ctx = audioContext();
  if (graph?.ctx !== ctx) {
    const pause = gainNode(ctx, paused ? 0 : 1);
    pause.connect(musicBus());
    const duck = gainNode(ctx, 1);
    duck.connect(pause);
    graph = {ctx, duck, pause};
  }
  return graph;
}

/** Command. Glides an AudioParam from its current value to value over seconds. */
function glide(param, value, seconds) {
  const now = graph.ctx.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + seconds);
}

/** Command. Starts the scheduler interval if it is not running, and stops it when nothing is playing. */
function updateTimer() {
  if (players.size && !timer) timer = setInterval(tick, TICK_MS);
  if (!players.size && timer) {
    clearInterval(timer);
    timer = null;
  }
}

/** Command. Scheduler tick: schedules every playing track up to LOOKAHEAD past the clock. */
function tick() {
  const now = graph.ctx.currentTime;
  for (const player of players) if (!player.frozen) advance(player, now);
}

/** Command. Schedules one player's steps up to now + LOOKAHEAD, applying tempo changes on beat boundaries. */
function advance(player, now) {
  const {track} = player;
  if (player.time < now - BEHIND_LIMIT) player.time = now + START_DELAY;  // the tab stalled: resume on the grid, don't burst
  while (player.time < now + LOOKAHEAD) {
    if (player.step % track.stepsPerBeat === 0) player.rate = hurry ? HURRY_RATE : 1;
    const sps = secondsPerStep(track, player.rate);
    const sources = [];
    scheduleStep(graph.ctx, player.outs, track, player.step, player.time, sps, sources);
    player.scheduled.push({step: player.step, time: player.time, sources});
    schedulerTrace.push({id: track.id, step: player.step, time: player.time, sps});
    if (schedulerTrace.length > TRACE_LENGTH) schedulerTrace.shift();
    player.time += sps;
    player.step++;
  }
  while (player.scheduled.length && player.scheduled[0].time < now) player.scheduled.shift();
}

/** Command. Creates and registers a player for track that fades in over fade seconds. */
function startPlayer(track, fade) {
  const ctx = graph.ctx;
  const {fader, outs} = buildTrackOutput(ctx, graph.duck, track);
  fader.gain.setValueAtTime(0, ctx.currentTime);
  fader.gain.linearRampToValueAtTime(1, ctx.currentTime + fade);
  const player = {id: track.id, track, fader, outs, step: 0, time: ctx.currentTime + START_DELAY, rate: hurry ? HURRY_RATE : 1, scheduled: [], frozen: paused};
  players.add(player);
  updateTimer();
  return player;
}

/** Command. Fades a player out over fade seconds, then cancels its pending notes and removes it. */
function retire(player, fade) {
  const ctx = graph.ctx;
  player.fader.gain.cancelScheduledValues(ctx.currentTime);
  player.fader.gain.setValueAtTime(player.fader.gain.value, ctx.currentTime);
  player.fader.gain.linearRampToValueAtTime(0, ctx.currentTime + fade);
  setTimeout(() => {
    players.delete(player);
    cancelFrom(player, 0);
    setTimeout(() => player.fader.disconnect(), LOOKAHEAD * 1000);
    updateTimer();
  }, fade * 1000);
}

/**
 * Command. Silences a player's scheduled notes that start after `after` and rewinds the player to the first of them,
 * so it can resume from that step.
 */
function cancelFrom(player, after) {
  const now = graph.ctx.currentTime;
  const cut = player.scheduled.filter(entry => entry.time > after);
  for (const entry of cut) for (const {node} of entry.sources) node.stop(now);
  if (cut.length) player.step = cut[0].step;
  player.scheduled = player.scheduled.filter(entry => entry.time <= after);
}

/**
 * Command. Crossfades to a track (no-op if it is already playing). id is a track id or "theme:<name>"; unknown ids
 * throw. Before the first user gesture the request is remembered and starts when initAudio runs.
 */
export function playMusic(id) {
  const track = resolveTrack(id);
  if (!audioContext()) { pendingId = track.id; return; }  // expected: no gesture yet, start on initAudio
  pendingId = null;
  if (current?.id === track.id) return;
  ensureGraph();
  if (current) retire(current, CROSSFADE);
  current = startPlayer(track, current ? CROSSFADE : START_FADE);
}

/** Command. Fades out and stops the current track. */
export function stopMusic(fadeSeconds = 0.3) {
  pendingId = null;
  if (!current) return;
  retire(current, fadeSeconds);
  current = null;
}

/** Command. Hurry mode (low time): the music plays HURRY_RATE times faster, from the next beat. */
export function setHurry(on) { hurry = Boolean(on); }

/**
 * Command. Game pause: ducks music (and jingles) to silence and freezes the sequencer; unpausing resumes in place.
 */
export function pauseMusic(value) {
  if (paused === Boolean(value)) return;
  paused = Boolean(value);
  if (!audioContext()) return;  // expected: nothing is playing before the first gesture
  const {ctx, pause} = ensureGraph();
  glide(pause.gain, paused ? 0 : 1, PAUSE_FADE);
  for (const player of players) {
    if (paused) cancelFrom(player, ctx.currentTime + PAUSE_FADE);
    else player.time = ctx.currentTime + START_DELAY;
    player.frozen = paused;
  }
}

/**
 * Command. Plays a jingle: "clear", "death" and "campaign" stop the music (playMusic restarts a track from its top);
 * "checkpoint" plays over the music ducked. Resolves when the jingle has finished (after its nominal length if audio
 * has not started yet, so game timing does not depend on audio).
 *
 * @param {"clear"|"death"|"campaign"|"checkpoint"} name
 * @returns {Promise<void>}
 */
export function playJingle(name) {
  const jingle = JINGLES[name];
  if (!jingle) throw new Error(`Unknown jingle "${name}"`);
  const ctx = audioContext();
  if (!ctx) return new Promise(resolve => setTimeout(resolve, jingle.duration * 1000));  // expected: audio not started
  const {duck, pause} = ensureGraph();
  if (name === "checkpoint") {
    glide(duck.gain, CHECKPOINT_DUCK, PAUSE_FADE);
    duck.gain.setValueAtTime(CHECKPOINT_DUCK, ctx.currentTime + jingle.duration - PAUSE_FADE);
    duck.gain.linearRampToValueAtTime(1, ctx.currentTime + jingle.duration);
  } else {
    stopMusic(JINGLE_CUT_FADE);
    glide(duck.gain, 1, PAUSE_FADE);
  }
  const out = gainNode(ctx, 1);
  out.connect(pause);
  const end = renderJingleInto(ctx, out, name, ctx.currentTime + START_DELAY);
  return new Promise(resolve => {
    const clock = ctx.createConstantSource();  // a silent source used only for its audio-clock-accurate `ended` event
    clock.connect(gainNode(ctx, 0)).connect(out);
    clock.onended = () => { out.disconnect(); resolve(); };
    clock.start();
    clock.stop(end);
  });
}

/** Query. The id of the playing (or pending) track, or null. */
export function currentTrack() { return current?.id ?? pendingId; }
