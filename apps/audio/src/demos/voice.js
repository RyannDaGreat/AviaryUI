/**
 * A small Klatt-style formant speech synthesizer for the demos: it turns an ARPAbet phoneme string (CMUdict style,
 * stress digits on vowels) into a mono phrase that reads clearly as a person talking.
 *
 * Signal path per sample:
 *   glottal source (Rosenberg pulse derivative, per-cycle jitter and shimmer, breath noise)
 *   + aspiration noise (for /h/ and the puff after p, t, k)
 *   -> cascade of seven formant resonators (F1..F7; targets per phoneme, smoothed so transitions glide)
 *   + parallel frication noise through a moving band-pass (s, sh, f, th and the bursts of stops)
 *   -> DC block.
 * Prosody: a declining baseline with a pitch accent on every stressed vowel, a final fall (or rise for a question),
 * slow pitch drift, phrase-final lengthening and a soft breath before each phrase.
 *
 * Formant values are the classic adult-male averages (Peterson & Barney 1952; Klatt 1980); a speaker's formantScale
 * moves them for other voices.
 */

import { TAU, makeRng, seconds, smoothNoise } from './synth.js';

// ------------------------------------------------------------------------------------------------ phoneme table

// f: [F1, F2, F3] Hz (adult male). to: end target of a diphthong. fric: [centre Hz, bandwidth Hz] of the noise.
const PHONEMES = {
  IY: { kind: 'vowel', f: [270, 2290, 3010] },
  IH: { kind: 'vowel', f: [390, 1990, 2550] },
  EH: { kind: 'vowel', f: [530, 1840, 2480] },
  AE: { kind: 'vowel', f: [660, 1720, 2410] },
  AA: { kind: 'vowel', f: [730, 1090, 2440] },
  AO: { kind: 'vowel', f: [570, 840, 2410] },
  UH: { kind: 'vowel', f: [440, 1020, 2240] },
  UW: { kind: 'vowel', f: [300, 870, 2240] },
  AH: { kind: 'vowel', f: [640, 1190, 2390] },
  ER: { kind: 'vowel', f: [490, 1350, 1690] },
  EY: { kind: 'vowel', f: [480, 1900, 2500], to: [330, 2200, 2700] },
  AY: { kind: 'vowel', f: [710, 1200, 2500], to: [380, 1950, 2600] },
  AW: { kind: 'vowel', f: [710, 1200, 2500], to: [420, 950, 2300] },
  OW: { kind: 'vowel', f: [530, 920, 2400], to: [400, 840, 2300] },
  OY: { kind: 'vowel', f: [560, 860, 2400], to: [380, 1950, 2550] },
  M: { kind: 'nasal', f: [260, 1000, 2200] },
  N: { kind: 'nasal', f: [260, 1500, 2500] },
  NG: { kind: 'nasal', f: [260, 2000, 2600] },
  L: { kind: 'liquid', f: [380, 1050, 2700] },
  R: { kind: 'liquid', f: [330, 1100, 1500] },
  W: { kind: 'liquid', f: [300, 650, 2200] },
  Y: { kind: 'liquid', f: [280, 2150, 3000] },
  HH: { kind: 'aspirate' },
  S: { kind: 'fricative', f: [400, 1700, 2600], fric: [6000, 2600], af: 0.32 },
  Z: { kind: 'fricative', voiced: true, f: [300, 1700, 2600], fric: [6000, 2600], af: 0.16 },
  SH: { kind: 'fricative', f: [400, 1900, 2500], fric: [2900, 1700], af: 0.3 },
  ZH: { kind: 'fricative', voiced: true, f: [300, 1900, 2500], fric: [2900, 1700], af: 0.15 },
  F: { kind: 'fricative', f: [400, 1100, 2300], fric: [5000, 7000], af: 0.08 },
  V: { kind: 'fricative', voiced: true, f: [300, 1100, 2300], fric: [5000, 7000], af: 0.05 },
  TH: { kind: 'fricative', f: [400, 1400, 2600], fric: [5500, 7000], af: 0.07 },
  DH: { kind: 'fricative', voiced: true, f: [300, 1400, 2600], fric: [5500, 7000], af: 0.04 },
  P: { kind: 'stop', f: [300, 900, 2200], fric: [1200, 2500], af: 0.25 },
  B: { kind: 'stop', voiced: true, f: [250, 900, 2200], fric: [1200, 2500], af: 0.14 },
  T: { kind: 'stop', f: [350, 1750, 2650], fric: [4200, 3000], af: 0.42 },
  D: { kind: 'stop', voiced: true, f: [250, 1750, 2650], fric: [4200, 3000], af: 0.24 },
  K: { kind: 'stop', velar: true, f: [350, 1900, 2300], fric: [2300, 1500], af: 0.35 },
  G: { kind: 'stop', voiced: true, velar: true, f: [250, 1900, 2300], fric: [2300, 1500], af: 0.2 },
  CH: { kind: 'affricate', stop: 'T', fricative: 'SH' },
  JH: { kind: 'affricate', stop: 'D', fricative: 'ZH' },
};
const SCHWA = [500, 1450, 2450]; // AH0, the reduced vowel
const BANDWIDTHS = [70, 90, 130, 250, 300, 450, 700]; // F1..F7 bandwidths (Hz) for vowels
const FORMANTS = BANDWIDTHS.length; // F6 and F7 keep the voice from sounding muffled above 4 kHz
const NASAL_BW_MUL = [1.4, 3, 3, 1.5, 1.5, 1.5, 1.5]; // nasals: flattened upper formants approximate the murmur

// Durations (s) at speaking rate 1.
const DUR = {
  stressed: 0.135, secondary: 0.105, unstressed: 0.075, schwa: 0.055, diphthongMul: 1.45,
  closure: 0.055, voicedClosure: 0.045, burst: 0.011, aspiration: 0.05, shortAspiration: 0.02, flap: 0.025,
  fricative: 0.095, voicedFricative: 0.065, aspirate: 0.06, nasal: 0.062, liquid: 0.055,
  pause: 0.21, breath: 0.32, breathGap: 0.12, tail: 0.18,
  finalLengthening: 1.55, jitter: 0.12,
};
// Source amplitudes relative to a stressed vowel (1).
const AMP = {
  stressed: 1, secondary: 0.88, unstressed: 0.72, schwa: 0.6, nasal: 0.5, liquid: 0.72,
  voiceBar: 0.12, voicedFricative: 0.4, flap: 0.45, aspiration: 0.5, aspirate: 0.42, breath: 0.1,
};
const TAU_FORMANT = 0.016; // s, formant smoothing: CV transitions take about 40 ms
const TAU_AMP = 0.006; // s, amplitude smoothing
const TAU_BURST = 0.0012; // s, stop bursts snap on and off
const BLOCK = 32; // samples per control update (0.67 ms at 48 kHz)

// ------------------------------------------------------------------------------------------------ speakers

/**
 * Speaker presets. f0 Hz; formantScale multiplies F1..F3; f4/f5 fixed upper formants; breath = breathy-noise share;
 * jitter = per-cycle pitch randomness; range = pitch-accent size multiplier; rate = speaking-rate multiplier.
 */
export const SPEAKERS = {
  host: { f0: 198, formantScale: 1.16, f4: 4100, f5: 4800, f6: 5600, f7: 6800, breath: 0.06, jitter: 0.006, range: 1.15, rate: 1.0, fricScale: 1.1 },
  guest: { f0: 112, formantScale: 1.0, f4: 3400, f5: 3900, f6: 4900, f7: 6100, breath: 0.03, jitter: 0.007, range: 0.9, rate: 0.95, fricScale: 1 },
};

// ------------------------------------------------------------------------------------------------ parsing

/**
 * Pure function. Splits an ARPAbet string into tokens. Vowels carry stress 0/1/2; "," is a short pause; "|" marks a
 * word boundary (no pause, it only helps reading).
 *
 * @param {string} text  e.g. "HH EY1 | W ER1 L D"
 * @returns {{ph: string, stress: number}[]}
 * @example parsePhonemes("HH EY1 , Y UW0") // [{ph:'HH',stress:0},{ph:'EY',stress:1},{ph:',',stress:0},{ph:'Y',stress:0},{ph:'UW',stress:0}]
 */
export function parsePhonemes(text) {
  return text
    .split(/\s+/)
    .filter((t) => t && t !== '|')
    .map((t) => {
      const m = /^([A-Z]+|,)([012])?$/.exec(t);
      if (!m || (m[1] !== ',' && !PHONEMES[m[1]])) throw new Error(`parsePhonemes: unknown token "${t}"`);
      return { ph: m[1], stress: m[2] ? Number(m[2]) : 0 };
    });
}

const isVowel = (tok) => tok && PHONEMES[tok.ph]?.kind === 'vowel';

/**
 * Pure function. Formant targets of a vowel token (AH0 is the schwa).
 *
 * @param {{ph: string, stress: number}} tok
 * @returns {{f: number[], to: number[]}}
 * @example vowelTargets({ph: 'AH', stress: 0}) // {f: [500, 1450, 2450], to: [500, 1450, 2450]}
 */
function vowelTargets(tok) {
  if (tok.ph === 'AH' && tok.stress === 0) return { f: SCHWA, to: SCHWA };
  const p = PHONEMES[tok.ph];
  return { f: p.f, to: p.to ?? p.f };
}

// ------------------------------------------------------------------------------------------------ segments

/**
 * Near-pure function (advances rng: duration jitter). Expands tokens into timed synthesis segments.
 *
 * Each segment: {dur (s), f: [F1,F2,F3] start target, to: end target, nasal, av (voicing), ah (aspiration),
 * af (frication), fric: [Hz, bw], ampTau (s), stress, vowel}.
 *
 * @param {{ph: string, stress: number}[]} tokens
 * @param {number} rate  speaking-rate multiplier (1 = normal)
 * @param {() => number} rng
 * @param {boolean} [breath=true]  start with a soft in-breath
 * @returns {object[]}
 * @example toSegments(parsePhonemes("HH AY1"), 1, makeRng(1)) // breath, gap, /h/ with /aI/ formants, /aI/ glide, tail
 */
export function toSegments(tokens, rate, rng, breath = true) {
  const segs = [];
  const quiet = { av: 0, ah: 0, af: 0, fric: [3000, 3000], nasal: false, ampTau: TAU_AMP, stress: 0, vowel: false };
  const jit = (d) => (d * (1 + DUR.jitter * (2 * rng() - 1))) / rate;
  const push = (s) => segs.push({ ...quiet, to: s.f, ...s });
  const nextVowel = (i) => tokens.slice(i + 1).find(isVowel) ?? { ph: 'AH', stress: 0 };
  const lastVowelIndex = tokens.findLastIndex(isVowel);

  if (breath) push({ dur: DUR.breath, f: SCHWA, ah: AMP.breath });
  push({ dur: DUR.breathGap, f: SCHWA });
  tokens.forEach((tok, i) => {
    const prev = tokens[i - 1], next = tokens[i + 1];
    const final = i >= lastVowelIndex ? DUR.finalLengthening : 1;
    const d = (x) => jit(x) * final;
    if (tok.ph === ',') return push({ dur: jit(DUR.pause), f: SCHWA });
    const p = PHONEMES[tok.ph];
    if (p.kind === 'vowel') {
      const { f, to } = vowelTargets(tok);
      const schwa = tok.ph === 'AH' && tok.stress === 0;
      const base = schwa ? DUR.schwa : [DUR.unstressed, DUR.stressed, DUR.secondary][tok.stress];
      const av = schwa ? AMP.schwa : [AMP.unstressed, AMP.stressed, AMP.secondary][tok.stress];
      return push({ dur: d(base * (p.to ? DUR.diphthongMul : 1)), f, to, av, stress: tok.stress, vowel: true });
    }
    if (p.kind === 'nasal') return push({ dur: d(DUR.nasal), f: p.f, av: AMP.nasal, nasal: true });
    if (p.kind === 'liquid') return push({ dur: d(DUR.liquid), f: p.f, av: AMP.liquid });
    if (p.kind === 'aspirate') return push({ dur: d(DUR.aspirate), f: vowelTargets(nextVowel(i)).f, ah: AMP.aspirate });
    if (p.kind === 'fricative') {
      return push({
        dur: d(p.voiced ? DUR.voicedFricative : DUR.fricative), f: p.f, af: p.af, fric: p.fric,
        av: p.voiced ? AMP.voicedFricative : 0,
      });
    }
    const stop = p.kind === 'affricate' ? PHONEMES[p.stop] : p;
    const nv = vowelTargets(nextVowel(i)).f;
    const locus = stop.velar ? [stop.f[0], Math.min(nv[1] + 300, 2400), Math.min(nv[1] + 600, 2700)] : stop.f;
    const flap = (tok.ph === 'T' || tok.ph === 'D') && (isVowel(prev) || prev?.ph === 'R') && isVowel(next) && next.stress === 0;
    if (flap) return push({ dur: d(DUR.flap), f: [300, 1700, 2600], av: AMP.flap });
    push({ dur: d(stop.voiced ? DUR.voicedClosure : DUR.closure), f: locus, av: stop.voiced ? AMP.voiceBar : 0 });
    push({ dur: d(DUR.burst), f: locus, af: stop.af, fric: stop.fric, ampTau: TAU_BURST });
    if (p.kind === 'affricate') {
      const fr = PHONEMES[p.fricative];
      return push({ dur: d(DUR.fricative * 0.75), f: fr.f, af: fr.af, fric: fr.fric, av: fr.voiced ? AMP.voicedFricative : 0 });
    }
    const afterS = prev?.ph === 'S';
    if (!stop.voiced && isVowel(next) && !afterS) {
      push({ dur: d(next.stress === 1 ? DUR.aspiration : DUR.shortAspiration), f: nv, ah: AMP.aspiration });
    }
  });
  push({ dur: DUR.tail, f: SCHWA });
  return segs;
}

// ------------------------------------------------------------------------------------------------ prosody

/**
 * Pure function. Pitch contour (semitones relative to the speaker's f0) at time t of a phrase.
 *
 * @param {number} t  seconds from the phrase start
 * @param {{baseStart: number, baseEnd: number, start: number, end: number, accents: {t: number, h: number}[],
 *          nuclear: number, finalSt: number}} c
 * @returns {number} semitones
 * @example pitchSemitones(1, {baseStart: 1, baseEnd: -1, start: 0, end: 2, accents: [{t: 1, h: 3}], nuclear: 1, finalSt: -4}) // 3
 */
export function pitchSemitones(t, c) {
  const ACCENT_HALF_WIDTH = 0.17; // s
  const x = Math.min(1, Math.max(0, (t - c.start) / (c.end - c.start)));
  let st = c.baseStart + (c.baseEnd - c.baseStart) * x;
  for (const a of c.accents) {
    const u = (t - a.t) / ACCENT_HALF_WIDTH;
    if (u > -1 && u < 1) st += a.h * (0.5 + 0.5 * Math.cos(Math.PI * u));
  }
  if (t > c.nuclear) {
    const y = Math.min(1, (t - c.nuclear) / Math.max(0.05, c.end - c.nuclear));
    st += c.finalSt * y * y * (3 - 2 * y);
  }
  return st;
}

/**
 * Near-pure function (advances rng). Builds the pitch-contour description of a phrase from its timed segments.
 *
 * @param {object[]} segs  from toSegments, each with .t0 (s)
 * @param {{question?: boolean, energy?: number}} options
 * @param {number} range  speaker accent-size multiplier
 * @param {() => number} rng
 * @returns {object} argument c of pitchSemitones
 * @example contourFor(segs, {question: true}, 1, makeRng(1)) // accents on stressed vowels, final rise of +6 st
 */
function contourFor(segs, { question = false, energy = 1 }, range, rng) {
  const voiced = segs.filter((s) => s.vowel);
  const start = voiced[0].t0, end = voiced.at(-1).t0 + voiced.at(-1).dur;
  const stressed = voiced.filter((s) => s.stress === 1);
  const FIRST_ACCENT = 3.8, MID_ACCENT = 2.2, NUCLEAR_ACCENT = 3.0, ACCENT_SPREAD = 0.8; // semitones
  const accents = stressed.map((s, k) => ({
    t: s.t0 + s.dur * 0.4,
    h: (k === 0 ? FIRST_ACCENT : k === stressed.length - 1 ? NUCLEAR_ACCENT : MID_ACCENT + ACCENT_SPREAD * (rng() - 0.5)) * range * energy,
  }));
  const nuclear = accents.length ? accents.at(-1).t : start;
  const QUESTION_RISE = 6.5, STATEMENT_FALL = -4.5;
  return { baseStart: 1.5 * energy, baseEnd: -1.2, start, end, accents, nuclear, finalSt: question ? QUESTION_RISE : STATEMENT_FALL };
}

// ------------------------------------------------------------------------------------------------ synthesis

const OPEN_PHASE = 0.42, CLOSING_PHASE = 0.17; // Rosenberg pulse shape: open quotient 0.59

/**
 * Pure function. Rosenberg glottal flow at phase p of one cycle, in [0, 1].
 *
 * @param {number} p  [0, 1)
 * @returns {number}
 * @example rosenberg(0.42) // 1 (fully open)
 * @example rosenberg(0.8) // 0 (closed)
 */
export function rosenberg(p) {
  if (p < OPEN_PHASE) return 0.5 * (1 - Math.cos((Math.PI * p) / OPEN_PHASE));
  if (p < OPEN_PHASE + CLOSING_PHASE) return Math.cos((Math.PI * (p - OPEN_PHASE)) / (2 * CLOSING_PHASE));
  return 0;
}

/**
 * Pure function. Klatt resonator coefficients (unity gain at DC): y = A x + B y1 + C y2.
 *
 * @param {number} freq  Hz
 * @param {number} bw  bandwidth Hz
 * @param {number} sampleRate
 * @returns {[number, number, number]} [A, B, C]
 * @example resonator(700, 80, 48000) // [0.0101, 1.9724, -0.9790]
 */
export function resonator(freq, bw, sampleRate) {
  const T = 1 / sampleRate;
  const C = -Math.exp(-TAU * bw * T);
  const B = 2 * Math.exp(-Math.PI * bw * T) * Math.cos(TAU * Math.min(freq, sampleRate * 0.45) * T);
  return [1 - B - C, B, C];
}

/**
 * Near-pure function (advances rng). Renders timed segments with a pitch contour into samples (unnormalized).
 *
 * @param {object[]} segs  from toSegments with .t0
 * @param {object} contour  from contourFor
 * @param {object} speaker  a SPEAKERS entry
 * @param {number} sampleRate
 * @param {() => number} rng
 * @param {number} voicedGain  scales the glottal source (from calibration)
 * @returns {Float32Array}
 * @example renderSegments(segs, contour, SPEAKERS.guest, 48000, makeRng(1), 1) // raw phrase samples
 */
function renderSegments(segs, contour, speaker, sampleRate, rng, voicedGain) {
  const total = segs.reduce((a, s) => a + s.dur, 0);
  const n = seconds(total, sampleRate);
  const out = new Float32Array(n);
  const drift = smoothNoise(Math.ceil(n / BLOCK) + 2, sampleRate / BLOCK, 3, rng);
  const DRIFT_ST = 0.35; // slow random pitch wander, semitones
  const SHIMMER = 0.08; // per-cycle amplitude randomness
  const FRICATION_GAIN = 1.6; // the two-stage band-pass loses level off-centre; this restores it
  const SOURCE_SCALE = 0.1; // brings the pulse derivative (peak about -9) near unit size
  const aF = 1 - Math.exp(-BLOCK / (TAU_FORMANT * sampleRate));
  const fs = speaker.formantScale;
  const bwScale = fs > 1 ? 1.15 : 1;
  // smoothed state
  const F = [...SCHWA.map((v) => v * fs), speaker.f4, speaker.f5, speaker.f6, speaker.f7];
  const BW = [...BANDWIDTHS];
  let av = 0, ah = 0, af = 0, fricF = 3000, fricBw = 3000;
  const y1 = new Float64Array(FORMANTS), y2 = new Float64Array(FORMANTS);
  const coef = Array.from({ length: FORMANTS }, () => [0, 0, 0]);
  const fx1 = [0, 0], fx2 = [0, 0], fy1 = [0, 0], fy2 = [0, 0]; // two cascaded band-pass stages (24 dB/oct skirts)
  let phase = 0, gPrev = 0, cycleF0 = speaker.f0, shimmer = 1;
  let segIdx = 0;
  for (let b0 = 0; b0 < n; b0 += BLOCK) {
    const t = b0 / sampleRate;
    while (segIdx < segs.length - 1 && t >= segs[segIdx].t0 + segs[segIdx].dur) segIdx++;
    const s = segs[segIdx];
    const frac = Math.min(1, (t - s.t0) / s.dur);
    const aA = 1 - Math.exp(-BLOCK / (s.ampTau * sampleRate));
    for (let k = 0; k < 3; k++) {
      const target = (s.f[k] + (s.to[k] - s.f[k]) * frac) * fs;
      F[k] += (target - F[k]) * aF;
      BW[k] += (BANDWIDTHS[k] * bwScale * (s.nasal ? NASAL_BW_MUL[k] : 1) - BW[k]) * aF;
    }
    av += (s.av - av) * aA;
    ah += (s.ah - ah) * aA;
    af += (s.af * speaker.fricScale - af) * aA;
    fricF += (s.fric[0] * (s.vowel ? 1 : speaker.fricScale) - fricF) * aA;
    fricBw += (s.fric[1] - fricBw) * aA;
    for (let k = 0; k < FORMANTS; k++) coef[k] = resonator(F[k], BW[k], sampleRate);
    // frication band-pass (RBJ, 0 dB peak)
    const w = (TAU * Math.min(fricF, sampleRate * 0.45)) / sampleRate;
    const alpha = Math.sin(w) / (2 * Math.max(0.3, fricF / fricBw));
    const fa0 = 1 + alpha, fb0 = alpha / fa0, fb2 = -alpha / fa0, fa1 = (-2 * Math.cos(w)) / fa0, fa2 = (1 - alpha) / fa0;
    const f0 = speaker.f0 * 2 ** ((pitchSemitones(t, contour) + DRIFT_ST * drift[b0 / BLOCK]) / 12);
    const end = Math.min(n, b0 + BLOCK);
    for (let i = b0; i < end; i++) {
      phase += cycleF0 / sampleRate;
      if (phase >= 1) {
        phase -= 1;
        cycleF0 = f0 * (1 + speaker.jitter * (2 * rng() - 1));
        shimmer = 1 + SHIMMER * (2 * rng() - 1);
      }
      const g = rosenberg(phase);
      const dg = ((g - gPrev) * sampleRate) / cycleF0;
      gPrev = g;
      const noise = rng() * 2 - 1;
      let x = av * shimmer * dg * SOURCE_SCALE * voicedGain + (ah + speaker.breath * av * (0.3 + g)) * noise * voicedGain * SOURCE_SCALE * 4;
      for (let k = 0; k < FORMANTS; k++) {
        const c = coef[k];
        const y = c[0] * x + c[1] * y1[k] + c[2] * y2[k];
        y2[k] = y1[k];
        y1[k] = y;
        x = y;
      }
      let fy = rng() * 2 - 1;
      for (let st = 0; st < 2; st++) {
        const fin = fy;
        fy = fb0 * fin + fb2 * fx2[st] - fa1 * fy1[st] - fa2 * fy2[st];
        fx2[st] = fx1[st];
        fx1[st] = fin;
        fy2[st] = fy1[st];
        fy1[st] = fy;
      }
      out[i] = x + af * fy * FRICATION_GAIN;
    }
  }
  return out;
}

/**
 * Pure function. Lays segments out in time: adds .t0 (s) to each.
 *
 * @param {object[]} segs
 * @returns {object[]} new segment objects
 * @example timeSegments([{dur: 0.1}, {dur: 0.2}]) // [{dur: 0.1, t0: 0}, {dur: 0.2, t0: 0.1}]
 */
function timeSegments(segs) {
  let t = 0;
  return segs.map((s) => {
    const out = { ...s, t0: t };
    t += s.dur;
    return out;
  });
}

const CALIBRATION_TARGET_RMS = 0.2; // a stressed vowel comes out at this RMS
const calibrationCache = new Map();

/**
 * Pure function (memoized; the cache only saves time). Gain that makes a sustained stressed /a/ of this speaker come
 * out at CALIBRATION_TARGET_RMS, so frication levels stay right relative to vowels for every voice.
 *
 * @param {object} speaker
 * @param {number} sampleRate
 * @returns {number}
 * @example calibrate(SPEAKERS.host, 48000) // about 0.5 (depends on the formant gains)
 */
function calibrate(speaker, sampleRate) {
  const key = `${JSON.stringify(speaker)}@${sampleRate}`;
  if (calibrationCache.has(key)) return calibrationCache.get(key);
  const CAL_SECONDS = 0.4;
  const seg = { dur: CAL_SECONDS, f: PHONEMES.AA.f, to: PHONEMES.AA.f, av: 1, ah: 0, af: 0, fric: [3000, 3000], nasal: false, ampTau: TAU_AMP, stress: 1, vowel: true, t0: 0 };
  const contour = { baseStart: 0, baseEnd: 0, start: 0, end: CAL_SECONDS, accents: [], nuclear: CAL_SECONDS, finalSt: 0 };
  const raw = renderSegments([seg], contour, speaker, sampleRate, makeRng(1), 1);
  const settled = raw.subarray(raw.length >> 1);
  let s = 0;
  for (const v of settled) s += v * v;
  const gain = CALIBRATION_TARGET_RMS / Math.sqrt(s / settled.length);
  calibrationCache.set(key, gain);
  return gain;
}

/**
 * Near-pure function (advances rng). Speaks one phrase.
 *
 * @param {string} text  ARPAbet with stress digits, e.g. "HH EY1 | EH1 V R IY0 W AH2 N"
 * @param {object} speaker  a SPEAKERS entry
 * @param {number} sampleRate
 * @param {() => number} rng
 * @param {{question?: boolean, energy?: number, breath?: boolean}} [options]  energy scales the pitch range
 *   (1 = calm, 1.4 = excited); breath = start with a soft in-breath (default true)
 * @returns {{samples: Float32Array, speechStart: number, speechEnd: number}}
 *   mono samples (a stressed vowel has RMS about 0.2) with a soft breath first; speechStart/End = samples where the
 *   words begin and end (after the breath, before the tail)
 * @example speak("HH EY1 | DH EH1 R", SPEAKERS.host, 48000, makeRng(7)) // "hey there": about 1 s, speech from 0.44 s
 */
export function speak(text, speaker, sampleRate, rng, options = {}) {
  const breath = options.breath ?? true;
  const segs = timeSegments(toSegments(parsePhonemes(text), speaker.rate, rng, breath));
  const contour = contourFor(segs, options, speaker.range, rng);
  const raw = renderSegments(segs, contour, speaker, sampleRate, rng, calibrate(speaker, sampleRate));
  const DC_CUTOFF = 60; // Hz
  const a = Math.exp((-TAU * DC_CUTOFF) / sampleRate);
  const samples = new Float32Array(raw.length);
  let lp = 0;
  for (let i = 0; i < raw.length; i++) {
    lp = (1 - a) * raw[i] + a * lp;
    samples[i] = raw[i] - lp;
  }
  const words = segs.slice(breath ? 2 : 1, -1);
  return {
    samples,
    speechStart: seconds(words[0].t0, sampleRate),
    speechEnd: seconds(words.at(-1).t0 + words.at(-1).dur, sampleRate),
  };
}
