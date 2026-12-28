/**
 * Demo "Podcast intro": a warm lo-fi music bed (electric piano, pad, bass, soft swung drums, bell motif), a host voice
 * (formant synthesis) that starts after the intro, a stinger track, a ducking envelope on the music under every
 * phrase and a fade-out at the end.
 */

import {
  TAU, addInto, addPanned, biquad, biquadCoeffs, dbToGain, kick, limit, makeRng, nextTick, normalizePeak, normalizeRms, onePole, pingPong,
  reverb, rmsOf, seconds, shaker, silence, snare, svf, hihat, whiteNoise, ramp, fadeEdges, midiToHz, scaleInPlace,
} from './synth.js';
import { bell, chordNotes, electricPiano, padChannel, placeHits, renderNotes, subBass, beatLength } from './music.js';
import { SPEAKERS, speak } from './voice.js';
import { makeClip, makeLabel, makeProject, makeTrack } from './project.js';

const BPM = 96;
const BEATS_PER_BAR = 4;
const BARS = 13; // three rounds of the 4-bar progression, then the tonic
const RING_OUT_BEATS = 4; // the last chord rings this long after the final bar
const SWING = 0.28; // lazy swung eighths

// Fmaj9 - Em7 - Dm9 - Cmaj9 (IV - iii - ii - I in C), voiced in the mid register; the last round ends Dm9/G - C.
const ROUND = [
  { notes: [57, 60, 64, 67], bass: 41 },
  { notes: [55, 59, 62, 64], bass: 40 },
  { notes: [53, 57, 60, 64], bass: 38 },
  { notes: [52, 55, 59, 62], bass: 36 },
];
const DOMINANT = { notes: [53, 57, 60, 64], bass: 43 }; // Dm9 over G: a soft dominant
const TONIC = { notes: [52, 55, 59, 62, 67], bass: 36 };

const HOST_PHRASES = [
  { label: 'Host: welcome', energy: 1.3, text: 'HH EY1 | EH1 V R IY0 W AH2 N , AH0 N D | W EH1 L K AH0 M | B AE1 K | T AH0 | P EH1 NG G W IH0 N | R EY1 D IY0 OW2' },
  { label: 'Host: today’s topic', energy: 1.0, text: 'T AH0 D EY1 | W IH0 R | T AO1 K IH0 NG | AH0 B AW1 T | HH AW0 | S AW1 N D | R IH1 L IY0 | W ER1 K S' },
  { label: 'Host: guest teaser', energy: 1.1, text: 'AY1 V | G AA1 T AH0 | F AE0 N T AE1 S T IH0 K | G EH1 S T | T AH0 D EY1 , S OW1 | S T IH1 K | AH0 R AW1 N D' },
  { label: 'Host: let’s go', energy: 1.45, text: 'L EH1 T S | G EH0 T | S T AA1 R T IH0 D' },
];
const FIRST_WORD_AT = 6.25; // s: bar 3, beat 3
const PHRASE_GAP = 1.25; // s between phrases: room for the music to come back up
const DUCK_LEVEL = 0.25; // -12 dB
const DUCK_RAMP = 0.3; // s
const DUCK_LEAD = 0.25; // s: the music is fully down this long before the first word (covers the breath)
const FADE_OUT = 6; // s at the end of the music
const MUSIC_RMS_DB = -16.5, MUSIC_CEILING_DB = -2; // bed loudness (full level) and its peak ceiling
const VOICE_RMS_DB = -16, VOICE_CEILING_DB = -3; // speech loudness and its peak ceiling

/**
 * Pure function. Chord of bar `bar` (0-based) of the song.
 *
 * @param {number} bar
 * @returns {{notes: number[], bass: number}}
 * @example chordOfBar(1) // Em7: {notes: [55, 59, 62, 64], bass: 40}
 * @example chordOfBar(12) // the closing Cmaj9
 */
function chordOfBar(bar) {
  if (bar === BARS - 1) return TONIC;
  if (bar === BARS - 2) return DOMINANT;
  return ROUND[bar % ROUND.length];
}

/**
 * Pure function. Volume-envelope points that duck music to DUCK_LEVEL under each [start, end] speech span (seconds).
 *
 * @param {[number, number][]} spans  sorted, gaps longer than 2 * DUCK_RAMP + DUCK_LEAD
 * @param {number} sampleRate
 * @returns {{t: number, v: number}[]}
 * @example duckingEnvelope([[6.25, 9.5]], 48000)
 *   // [{t: 273600, v: 1}, {t: 288000, v: 0.25}, {t: 458400, v: 0.25}, {t: 472800, v: 1}]
 */
export function duckingEnvelope(spans, sampleRate) {
  return spans.flatMap(([a, b]) => [
    { t: seconds(a - DUCK_LEAD - DUCK_RAMP, sampleRate), v: 1 },
    { t: seconds(a - DUCK_LEAD, sampleRate), v: DUCK_LEVEL },
    { t: seconds(b, sampleRate), v: DUCK_LEVEL },
    { t: seconds(b + DUCK_RAMP, sampleRate), v: 1 },
  ]);
}

/**
 * Near-pure function (advances rng). The stereo music bed.
 *
 * @param {number} sr
 * @param {() => number} rng
 * @returns {Float32Array[]} [left, right], about 35 s, RMS MUSIC_RMS_DB, peak <= MUSIC_CEILING_DB
 * @example musicBed(48000, makeRng(1)) // lo-fi bed: piano + pad + bass + drums + bells, with reverb
 */
function musicBed(sr, rng) {
  const spb = beatLength(BPM, sr);
  const totalBeats = BARS * BEATS_PER_BAR + RING_OUT_BEATS;
  const n = Math.round(totalBeats * spb);
  const opts = { bpm: BPM, sampleRate: sr };
  const bars = Array.from({ length: BARS }, (_, b) => ({ b, beat: b * BEATS_PER_BAR, ...chordOfBar(b) }));
  const last = BARS - 1;

  // Electric piano: two strummed hits per bar, a held chord at the end; stereo tremolo.
  const epChords = bars.flatMap(({ b, beat, notes }) =>
    b === last
      ? [{ beat, len: BEATS_PER_BAR + 1, notes, vel: 0.75 }]
      : [{ beat, len: 1.5, notes, vel: 0.7 + 0.1 * rng() }, { beat: beat + 2.5, len: 1.3, notes, vel: 0.5 + 0.1 * rng() }],
  );
  const ep = renderNotes(new Float32Array(n), chordNotes(epChords, 0.03), electricPiano, { ...opts, swing: SWING, grid: 0.5, gain: 0.3 });
  const TREMOLO_HZ = 3.6, TREMOLO_DEPTH = 0.3;
  const epBus = [ep.map((v, i) => v * (1 + TREMOLO_DEPTH * Math.sin((TAU * TREMOLO_HZ * i) / sr))),
    ep.map((v, i) => v * (1 - TREMOLO_DEPTH * Math.sin((TAU * TREMOLO_HZ * i) / sr)))];

  // Pad from bar 2, darker and wide.
  const padChords = bars.filter(({ b }) => b >= 1).map(({ b, beat, notes }) => ({ beat, len: b === last ? BEATS_PER_BAR + 1 : BEATS_PER_BAR, notes: notes.map((m) => m - 12) }));
  const PAD_CUTOFF = 1500, PAD_GAIN = 0.09;
  const pad = [[-10], [10]].map((d) => svf(padChannel(padChords, n, BPM, sr, d), PAD_CUTOFF, 0.7, sr).map((v) => v * PAD_GAIN));

  // Bass from bar 3: root, anticipation, and a fifth leading on.
  const bassNotes = bars.filter(({ b }) => b >= 2).flatMap(({ b, beat, bass }) =>
    b === last
      ? [{ beat, len: BEATS_PER_BAR + 1, midi: bass, vel: 0.9 }]
      : [{ beat, len: 1.4, midi: bass, vel: 0.95 }, { beat: beat + 2.5, len: 0.9, midi: bass, vel: 0.8 }, { beat: beat + 3.5, len: 0.4, midi: bass + 7, vel: 0.6 }],
  );
  const bass = renderNotes(new Float32Array(n), bassNotes, subBass, { ...opts, swing: SWING, grid: 0.5, gain: 0.17 });

  // Bell motif over the intro and the outro.
  const MOTIF = [[0.5, 76], [1, 79], [1.5, 81], [2.5, 79], [3, 76], [4.5, 74], [5, 76], [5.5, 79], [6.5, 71], [7, 72]];
  const motifAt = (bar) => MOTIF.map(([beat, midi]) => ({ beat: bar * BEATS_PER_BAR + beat, len: 0.4, midi, vel: 0.5 + 0.2 * rng() }));
  const bells = renderNotes(new Float32Array(n), [...motifAt(0), ...motifAt(9), ...motifAt(11)], bell, { ...opts, swing: SWING, grid: 0.5, gain: 0.13 });
  const bellBus = pingPong(bells, sr, { time: 0.75 * (60 / BPM), feedback: 0.4, mix: 0.45, tail: 0 });

  // Drums from bar 3 (soft, swung), stopping before the final chord.
  const drumBars = bars.filter(({ b }) => b >= 2 && b < last);
  const kickBeats = drumBars.flatMap(({ beat, b }) => [beat, beat + 2.5, ...(b % 2 ? [beat + 1.75] : [])].map((x) => ({ beat: x, vel: x === beat ? 1 : 0.75 })));
  const snareBeats = drumBars.flatMap(({ beat }) => [beat + 1, beat + 3]);
  const hatBeats = drumBars.flatMap(({ beat }) => Array.from({ length: 8 }, (_, k) => ({ beat: beat + k / 2, vel: k % 2 ? 0.55 : 0.85 + 0.15 * rng() })));
  const shakerBeats = drumBars.flatMap(({ beat }) => Array.from({ length: 16 }, (_, k) => ({ beat: beat + k / 4, vel: k % 4 === 2 ? 1 : 0.45 + 0.2 * rng() })));
  const kickBus = placeHits(new Float32Array(n), onePole(kick(sr, rng, { decay: 0.28, click: 0.12, drive: 1.3 }), 3000, sr), [...kickBeats, { beat: last * BEATS_PER_BAR, vel: 1 }], { ...opts, gain: 0.3 });
  const snareBus = placeHits(new Float32Array(n), onePole(snare(sr, rng, { tone: 200, decay: 0.11, noise: 0.6, brightness: 5000 }), 4500, sr), snareBeats, { ...opts, gain: 0.3 });
  const hatBus = placeHits(new Float32Array(n), hihat(sr, rng, { decay: 0.03 }), hatBeats, { ...opts, swing: SWING, grid: 0.5, gain: 0.28 });
  const shakerBus = placeHits(new Float32Array(n), shaker(sr, rng, 0.025), shakerBeats, { ...opts, swing: SWING, grid: 0.5, gain: 0.2 });

  // Reverb send on the melodic instruments.
  const send = silence(n);
  for (const bus of [epBus, pad, bellBus]) for (let c = 0; c < 2; c++) addInto(send[c], bus[c], 0, 1);
  const wet = reverb(send, sr, { room: 0.82, damp: 0.45, wet: 0.22, dry: 1, tail: 0 });
  const out = wet;
  for (let c = 0; c < 2; c++) {
    addInto(out[c], bass, 0, 1);
    addInto(out[c], kickBus, 0, 1);
  }
  addPanned(out, snareBus, 0, 1, -0.12);
  addPanned(out, hatBus, 0, 1, 0.3);
  addPanned(out, shakerBus, 0, 1, -0.35);
  const MUD_CUT = biquadCoeffs('peaking', 280, 0.8, sr, -3);
  const AIR = biquadCoeffs('highshelf', 3000, 0.7, sr, 6);
  const eq = out.map((ch) => fadeEdges(biquad(biquad(ch, MUD_CUT), AIR), sr, 0.01));
  return limit(normalizeRms(eq, MUSIC_RMS_DB), sr, { ceilingDb: MUSIC_CEILING_DB });
}

/**
 * Near-pure function (advances rng). Stinger clips: a reversed reverb swell into bar 3 and two bell sparkles.
 *
 * @param {number} sr
 * @param {() => number} rng
 * @returns {{swell: Float32Array[], sparkle: Float32Array[]}}
 * @example stingers(48000, makeRng(2)) // swell 1.6 s, sparkle about 3 s (stereo)
 */
function stingers(sr, rng) {
  const SPARKLE = [84, 88, 91, 95, 98, 100]; // C6 E6 G6 B6 D7 E7
  const NOTE_GAP = 0.055; // s between arpeggio notes
  const arp = new Float32Array(seconds(1, sr));
  SPARKLE.forEach((m, k) => addInto(arp, bell(midiToHz(m), 0.2, 0.6, sr), seconds(k * NOTE_GAP, sr), 0.25));
  const sparkle = reverb(pingPong(arp, sr, { time: 0.31, feedback: 0.35, mix: 0.4, tail: 1 }), sr, { room: 0.9, damp: 0.3, wet: 0.35, tail: 1 });
  // Reverse swell: reverb of a chord, reversed, plus rising filtered noise.
  const SWELL = 1.6;
  const chord = new Float32Array(seconds(0.3, sr));
  for (const m of [60, 64, 67, 71, 74]) addInto(chord, bell(midiToHz(m), 0.2, 0.7, sr).subarray(0, chord.length), 0, 0.2);
  const tail = reverb(chord, sr, { room: 0.93, damp: 0.2, wet: 0.6, dry: 0, tail: SWELL });
  const n = seconds(SWELL, sr);
  const noise = svf(whiteNoise(n, rng), ramp(n, sr, [[0, 500], [SWELL, 7000]], true), 2, sr, 'bandpass');
  const swell = tail.map((ch) => {
    const r = ch.slice(ch.length - n).reverse();
    for (let i = 0; i < n; i++) r[i] += noise[i] * 0.12 * (i / n) ** 2;
    return fadeEdges(r, sr, 0.005);
  });
  return { swell: normalizePeak(swell, -9), sparkle: normalizePeak(sparkle.map((c) => fadeEdges(c, sr, 0.01)), -12) };
}

/**
 * Near-pure function (new ids; deterministic audio from a fixed seed). Builds the "Podcast intro" project.
 *
 * @param {number} sampleRate
 * @returns {Promise<import('../audio/types.js').Project>}
 * @example await buildPodcast(48000) // 4 tracks (Music bed, Host, Stingers, ...) and 6 labels, about 35 s
 */
export async function buildPodcast(sampleRate) {
  const sr = sampleRate;
  const rng = makeRng(20261221);
  const music = musicBed(sr, rng);
  await nextTick();

  const host = [];
  let wordAt = FIRST_WORD_AT;
  for (const p of HOST_PHRASES) {
    const { samples, speechStart, speechEnd } = speak(p.text, SPEAKERS.host, sr, rng, { energy: p.energy });
    const start = seconds(wordAt, sr) - speechStart;
    host.push({ ...p, samples, speechStart, speechEnd, start, words: [wordAt, wordAt + (speechEnd - speechStart) / sr] });
    wordAt += (speechEnd - speechStart) / sr + PHRASE_GAP;
  }
  // Level the voice like a podcast: speech RMS at VOICE_RMS_DB, peaks limited.
  const speechRms = rmsOf(host.map((h) => h.samples.subarray(h.speechStart, h.speechEnd)));
  host.forEach((h) => {
    scaleInPlace([h.samples], dbToGain(VOICE_RMS_DB) / speechRms);
    h.samples = limit([h.samples], sr, { ceilingDb: VOICE_CEILING_DB })[0];
  });
  await nextTick();

  const { swell, sparkle } = stingers(sr, rng);
  const bar = (b) => seconds((b * BEATS_PER_BAR * 60) / BPM, sr);
  const speechEnd = host.at(-1).words[1];
  const end = music[0].length / sr;

  const tracks = [
    makeTrack('Music bed', 0, [makeClip('Lo-fi bed', 0, music, { fadeOut: seconds(FADE_OUT, sr) })], {
      height: 3, envelope: duckingEnvelope(host.map((h) => h.words), sr), volume: -1,
    }),
    makeTrack('Host', 2, host.map((h, k) => makeClip(`Host ${k + 1}`, h.start, [fadeEdges(h.samples, sr)])), { height: 4, view: 'both' }),
    makeTrack('Stingers', 5, [
      makeClip('Swell', bar(2) - swell[0].length, swell),
      makeClip('Sparkle', bar(2), sparkle, { fadeOut: seconds(0.5, sr) }),
      makeClip('Outro sparkle', bar(9), sparkle.map((c) => c.slice()), { gain: 0.8 }),
    ], { volume: -2 }),
  ];
  const labels = [
    makeLabel(0, seconds(FIRST_WORD_AT - 0.6, sr), 'Intro'),
    ...host.map((h) => makeLabel(seconds(h.words[0], sr), seconds(h.words[1], sr), h.label)),
    makeLabel(seconds(speechEnd + 0.6, sr), seconds(end, sr), 'Outro'),
  ];
  return makeProject('Podcast intro', sr, tracks, labels);
}
