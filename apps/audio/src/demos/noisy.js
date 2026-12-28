/**
 * Demo "Noisy recording": a deliberately bad voice recording to clean up with the editor's effects. A short voiceover
 * (formant synthesis, mono) is degraded with room noise and hiss, 50 Hz mains hum and its harmonics, a low rumble with
 * desk bumps, plosive pops, a few clicks and uneven loudness. The first 2.3 s hold room noise only (the noise profile).
 * A muted "Reference (clean)" track holds the untouched voice for comparison.
 */

import {
  TAU, addInto, brownNoise, dbToGain, decayEnvelope, fadeEdges, makeRng, multiply, nextTick, onePole, oscillator, peakOf, pinkNoise,
  rmsOf, scaleInPlace, seconds, smoothNoise, svf, whiteNoise,
} from './synth.js';
import { SPEAKERS, speak } from './voice.js';
import { makeClip, makeLabel, makeProject, makeTrack } from './project.js';

const NOISE_ONLY = 2.3; // s of room noise before the first breath: the user selects it and presses "Get profile"
const FIRST_WORD_AT = 2.9; // s: the soft in-breath before it starts at about 2.5 s
const PHRASE_GAP = 0.85; // s between the end of one phrase's words and the start of the next
const END_ROOM = 1.6; // s of room noise after the last word

const PHRASES = [
  { label: 'Quiet phrase', gainDb: -10, text: 'DH IH1 S | IH1 Z | AH0 | R AH0 K AO1 R D IH0 NG | M EY1 D | IH0 N | AH0 | N OY1 Z IY0 | R UW1 M' }, // "This is a recording made in a noisy room"
  { label: 'Loud phrase', gainDb: 0, pop: true, text: 'B AH1 T | DH AH0 | V OY1 S | IH1 Z | S T IH1 L | K L IH1 R | IH0 N AH1 F | T AH0 | F IH1 K S' }, // "But the voice is still clear enough to fix"
  { label: 'Loud phrase', gainDb: 2, pop: true, text: 'P R EH1 S | P L EY1 , | DH EH1 N | K L IY1 N | IH1 T | AH1 P | W IH1 TH | DH IY0 | IH0 F EH1 K T S' }, // "Press play, then clean it up with the effects"
  { label: 'Loud phrase', gainDb: -1, pop: true, question: true, text: 'B EH1 T ER0 , | IH1 Z AH0 N T | IH1 T' }, // "Better, isn't it?"
];
const SPEECH_RMS_DB = -19; // speech RMS of a phrase at gainDb 0; the quiet phrase sits 10 dB lower

// Degradation levels, RMS in dBFS: together about -39 dB, so the loudest speech is about 20 dB above the floor.
const ROOM_DB = -45, HISS_DB = -54, HUM_DB = -45, RUMBLE_DB = -43;
const HISS_CUTOFF = 4000; // Hz: hiss is the part of the noise above this
const MAINS_HZ = 50;
const HUM_HARMONICS = [1, 0.7, 0.45, 0.3, 0.15]; // relative amplitudes of 50, 100, 150, 200, 250 Hz
const RUMBLE_CUTOFF = 90; // Hz
const GUST_RATE = 0.4, GUST_DEPTH = 0.4; // slow swells of the rumble: knots a second, share of the level
const BUMPS = [{ at: 7.7, amp: 0.08 }, { at: 13.4, amp: 0.06 }]; // desk bumps: s, peak
const BUMP_HZ = 55, BUMP_TAU = 0.09;
const POP_DELAY = 0.05; // s after the first sound of a phrase: the closure of the p or b, then the burst of air
const POP = { amp: 0.35, hz: 70, tau: 0.03, noiseCutoff: 180, noiseTau: 0.04, noiseGain: 4, length: 0.3 }; // the air outweighs the thud 4:1 before scaling
const CLICKS = [ // phrase index, position as a share of that phrase's words (> 1 = in the gap after it), ring Hz, peak
  { phrase: 0, at: 0.45, hz: 6000, amp: 0.3 },
  { phrase: 0, at: 1.5, hz: 4200, amp: 0.45 },
  { phrase: 1, at: 0.6, hz: 7000, amp: 0.35 },
  { phrase: 2, at: 0.35, hz: 5000, amp: 0.5 },
  { phrase: 3, at: 1.7, hz: 6500, amp: 0.4 },
];
const CLICK_TAU = 0.0003; // s: a click rings for about a millisecond
const TAIL_TAUS = 8; // an exponential decay is cut after this many time constants (-70 dB)
const PEAK_CEILING = 0.95; // the degraded track must stay under this: a build that exceeds it throws

/**
 * Pure function. A copy of x scaled to the given RMS.
 *
 * @param {Float32Array} x  not silent
 * @param {number} db  dBFS
 * @returns {Float32Array}
 * @example rmsOf([withRms(Float32Array.of(1, -1, 1, -1), -20)]) // 0.1
 */
function withRms(x, db) {
  return scaleInPlace([x.slice()], dbToGain(db) / rmsOf([x]))[0];
}

/**
 * Near-pure function (advances rng). Broadband room noise: pink noise plus a thin layer of hiss above 4 kHz.
 *
 * @param {number} n  samples
 * @param {number} sr
 * @param {() => number} rng
 * @returns {Float32Array}
 * @example roomNoise(48000, 48000, makeRng(1)) // 1 s of "shhh", RMS about -44 dBFS
 */
function roomNoise(n, sr, rng) {
  const room = withRms(pinkNoise(n, rng), ROOM_DB);
  const hiss = withRms(svf(whiteNoise(n, rng), HISS_CUTOFF, 0.7, sr, 'highpass'), HISS_DB);
  return addInto(room, hiss, 0, 1);
}

/**
 * Pure function. Mains hum: 50 Hz and its next four harmonics.
 *
 * @param {number} n  samples
 * @param {number} sr
 * @returns {Float32Array}
 * @example humBuzz(48000, 48000) // a steady buzz, RMS -45 dBFS, lines at 50 100 150 200 250 Hz
 */
function humBuzz(n, sr) {
  const hum = new Float32Array(n);
  HUM_HARMONICS.forEach((amp, k) => addInto(hum, oscillator('sine', MAINS_HZ * (k + 1), n, sr), 0, amp));
  return withRms(hum, HUM_DB);
}

/**
 * Near-pure function (advances rng). Low rumble (traffic, air conditioning) that swells slowly, plus desk bumps.
 *
 * @param {number} n  samples
 * @param {number} sr
 * @param {() => number} rng
 * @returns {Float32Array}
 * @example rumble(48000 * 15, 48000, makeRng(2)) // energy below 90 Hz, two thuds at 7.7 s and 13.4 s
 */
function rumble(n, sr, rng) {
  const gusts = smoothNoise(n, sr, GUST_RATE, rng);
  const low = onePole(onePole(brownNoise(n, rng), RUMBLE_CUTOFF, sr), RUMBLE_CUTOFF, sr);
  const out = withRms(low.map((v, i) => v * (1 + GUST_DEPTH * gusts[i])), RUMBLE_DB);
  for (const { at, amp } of BUMPS) {
    const len = seconds(BUMP_TAU * TAIL_TAUS, sr);
    const env = decayEnvelope(len, sr, BUMP_TAU, 0.004);
    addInto(out, multiply(oscillator('sine', BUMP_HZ, len, sr), env), seconds(at, sr), amp);
  }
  return out;
}

/**
 * Pure function. A click: a very short, bright, ringing spike (like a cable crackle or a mouth click).
 *
 * @param {number} sr
 * @param {number} hz  ring pitch
 * @param {number} amp  peak
 * @returns {Float32Array}
 * @example click(48000, 6000, 0.4) // about 3 ms long, starts at 0.4
 */
function click(sr, hz, amp) {
  const n = seconds(CLICK_TAU * TAIL_TAUS, sr);
  return Float32Array.from({ length: n }, (_, i) => amp * Math.exp(-i / sr / CLICK_TAU) * Math.cos((TAU * hz * i) / sr));
}

/**
 * Near-pure function (advances rng). A plosive pop: the thump of a burst of air hitting the microphone (a 70 Hz thud
 * plus low-passed noise).
 *
 * @param {number} sr
 * @param {() => number} rng
 * @returns {Float32Array} 0.3 s, peak about POP.amp
 * @example plosivePop(48000, makeRng(3)) // a boom on a "p"
 */
function plosivePop(sr, rng) {
  const n = seconds(POP.length, sr);
  const body = multiply(oscillator('sine', POP.hz, n, sr), decayEnvelope(n, sr, POP.tau, 0.003));
  const air = multiply(onePole(onePole(whiteNoise(n, rng), POP.noiseCutoff, sr), POP.noiseCutoff, sr), decayEnvelope(n, sr, POP.noiseTau, 0.002));
  const mixed = body.map((v, i) => v + POP.noiseGain * air[i]);
  return scaleInPlace([mixed], POP.amp / peakOf([mixed]))[0];
}

/**
 * Near-pure function (new ids; deterministic audio from a fixed seed). Builds the "Noisy recording" project.
 *
 * @param {number} sampleRate
 * @returns {Promise<import('../audio/types.js').Project>}
 * @example await buildNoisy(48000) // 2 mono tracks (Noisy voice, Reference (clean)), about 17 s, 11 labels
 */
export async function buildNoisy(sampleRate) {
  const sr = sampleRate;
  const rng = makeRng(20261222);
  const at = (sec) => seconds(sec, sr);

  // The clean voice: every phrase levelled to SPEECH_RMS_DB, then pushed up or down by its gainDb.
  let wordAt = FIRST_WORD_AT;
  const phrases = PHRASES.map((p) => {
    const { samples, speechStart, speechEnd } = speak(p.text, SPEAKERS.guest, sr, rng, { question: p.question });
    scaleInPlace([samples], dbToGain(SPEECH_RMS_DB + p.gainDb) / rmsOf([samples.subarray(speechStart, speechEnd)]));
    const start = at(wordAt) - speechStart;
    const words = [wordAt, wordAt + (speechEnd - speechStart) / sr];
    wordAt = words[1] + PHRASE_GAP;
    return { ...p, samples, start, words };
  });
  const total = at(phrases.at(-1).words[1] + END_ROOM);
  await nextTick();

  // The degraded track: voice + room noise + hum + rumble + pops + clicks.
  const noisy = roomNoise(total, sr, rng);
  addInto(noisy, humBuzz(total, sr), 0, 1);
  addInto(noisy, rumble(total, sr, rng), 0, 1);
  for (const p of phrases) {
    addInto(noisy, p.samples, p.start, 1);
    if (p.pop) addInto(noisy, plosivePop(sr, rng), at(p.words[0] + POP_DELAY), 1);
  }
  const clickTimes = CLICKS.map(({ phrase, at: share, hz, amp }) => {
    const [a, b] = phrases[phrase].words;
    const t = at(a + share * (b - a));
    addInto(noisy, click(sr, hz, amp), t, 1);
    return t;
  });
  const peak = peakOf([noisy]);
  if (peak > PEAK_CEILING) throw new Error(`buildNoisy: the degraded voice peaks at ${peak.toFixed(3)}, over ${PEAK_CEILING}`);
  await nextTick();

  const tracks = [
    makeTrack('Noisy voice', 4, [makeClip('Noisy voice', 0, [noisy])], { height: 4, view: 'both' }),
    makeTrack('Reference (clean)', 2, phrases.map((p, k) => makeClip(`Clean ${k + 1}`, p.start, [fadeEdges(p.samples.slice(), sr)])), {
      height: 3, volume: -3, mute: true,
    }),
  ];
  const POP_LABEL = [-0.05, 0.2]; // s around the pop
  const labels = [
    makeLabel(0, at(NOISE_ONLY), 'Noise only - select this for the profile'),
    ...phrases.filter((p) => p.pop).map((p) => makeLabel(at(p.words[0] + POP_DELAY + POP_LABEL[0]), at(p.words[0] + POP_DELAY + POP_LABEL[1]), 'Plosive pops')),
    makeLabel(at(phrases[0].words[0]), at(phrases[0].words[1]), 'Quiet phrase'),
    makeLabel(at(phrases[1].words[0]), at(phrases.at(-1).words[1]), 'Loud phrase'),
    ...clickTimes.map((t) => makeLabel(t, t, 'Click')),
  ];
  return makeProject('Noisy recording', sr, tracks, labels);
}
