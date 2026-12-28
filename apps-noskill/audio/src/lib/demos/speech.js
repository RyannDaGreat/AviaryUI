// Formant "robotic announcer" speech synthesizer (source-filter, Klatt-like cascade).
// Not intelligible text-to-speech, but speech-like: glottal pulse train with prosody (pitch contour per
// phrase, accents, declination, vibrato/jitter), 5 formant resonators following vowel sequences,
// fricative / burst / aspiration noise for consonants and per-syllable amplitude envelopes.
//
// Phrase mini-language (space separated syllables, single-char phonemes):
//   vowels:  a(father) e(bed) i(beet) o(go) u(boot) A(cat) I(bit) @(schwa) O(law) U(book) V(cup) 3(bird)
//   consonants: p t k b d g m n N(ng) l r w y f v s z S(sh) T(th) D(the) h
//   a leading ' marks a stressed syllable; "," and "." tokens are short/long pauses.
//   e.g.  "'wel kVm tu D@ 'pen gwIn ,"

import { rng, gauss, Resonator, SVF, TWO_PI, smoothstep, clamp, biquad, compress, peakOf } from './synth.js';

const VOWELS = {
  a: { F: [730, 1090, 2440], len: 1.25 },
  e: { F: [530, 1840, 2480], len: 1.0 },
  i: { F: [290, 2250, 2990], len: 1.0 },
  o: { F: [460, 860, 2500], len: 1.15 },
  u: { F: [330, 950, 2260], len: 1.0 },
  A: { F: [660, 1720, 2410], len: 1.2 },
  I: { F: [400, 1960, 2550], len: 0.75 },
  '@': { F: [520, 1450, 2500], len: 0.7 },
  O: { F: [570, 840, 2410], len: 1.2 },
  U: { F: [450, 1030, 2240], len: 0.8 },
  V: { F: [640, 1190, 2390], len: 0.9 },
  '3': { F: [490, 1350, 1690], len: 1.1 },
};

// kinds: nasal / glide (voiced, own formant loci), fric (noise through a band filter), asp, stop
const CONS = {
  m: { kind: 'sonor', dur: 0.075, F: [260, 1100, 2200], av: 0.5 },
  n: { kind: 'sonor', dur: 0.065, F: [260, 1700, 2600], av: 0.5 },
  N: { kind: 'sonor', dur: 0.08, F: [260, 1300, 2400], av: 0.5 },
  l: { kind: 'sonor', dur: 0.07, F: [380, 1300, 2700], av: 0.75 },
  r: { kind: 'sonor', dur: 0.075, F: [330, 1060, 1380], av: 0.75 },
  w: { kind: 'sonor', dur: 0.07, F: [300, 650, 2200], av: 0.7 },
  y: { kind: 'sonor', dur: 0.065, F: [280, 2150, 3000], av: 0.7 },
  s: { kind: 'fric', dur: 0.115, fc: 6800, q: 1.6, af: 1.0, av: 0 },
  z: { kind: 'fric', dur: 0.085, fc: 6200, q: 1.6, af: 0.6, av: 0.35 },
  S: { kind: 'fric', dur: 0.125, fc: 3200, q: 1.2, af: 1.1, av: 0 },
  f: { kind: 'fric', dur: 0.09, fc: 5500, q: 0.4, af: 0.35, av: 0 },
  v: { kind: 'fric', dur: 0.06, fc: 4500, q: 0.4, af: 0.2, av: 0.4 },
  T: { kind: 'fric', dur: 0.08, fc: 6500, q: 0.4, af: 0.25, av: 0 },
  D: { kind: 'fric', dur: 0.045, fc: 5000, q: 0.4, af: 0.1, av: 0.45 },
  h: { kind: 'asp', dur: 0.07 },
  p: { kind: 'stop', voiced: false, fc: 1100, q: 0.6, burst: 0.55 },
  t: { kind: 'stop', voiced: false, fc: 4800, q: 1.4, burst: 0.8 },
  k: { kind: 'stop', voiced: false, fc: 2200, q: 1.5, burst: 0.7 },
  b: { kind: 'stop', voiced: true, fc: 1000, q: 0.6, burst: 0.25 },
  d: { kind: 'stop', voiced: true, fc: 4200, q: 1.2, burst: 0.3 },
  g: { kind: 'stop', voiced: true, fc: 2000, q: 1.4, burst: 0.3 },
};

export const VOICES = {
  host: { f0: 112, formantScale: 1.0, accent: 4.6, decl: 0.6, rate: 0.95, breath: 0.03, vibDepth: 0.006, seed: 11, tilt: 5200 },
  guest: { f0: 205, formantScale: 1.16, accent: 4.5, decl: 0.9, rate: 1.0, breath: 0.05, vibDepth: 0.007, seed: 23, tilt: 6000 },
};

function parse(text) {
  const out = [];
  for (const tok of text.trim().split(/\s+/)) {
    if (tok === ',') { out.push({ pause: 0.22 }); continue; }
    if (tok === '.') { out.push({ pause: 0.45 }); continue; }
    let stress = false;
    let s = tok;
    if (s[0] === "'") { stress = true; s = s.slice(1); }
    const ph = s.split('');
    let a = 0;
    while (a < ph.length && !VOWELS[ph[a]]) a++;
    let b = a;
    while (b < ph.length && VOWELS[ph[b]]) b++;
    out.push({ stress, onset: ph.slice(0, a), nucleus: ph.slice(a, b), coda: ph.slice(b) });
  }
  return out;
}

/** Build keyframe tracks for a phrase. Returns {tracks, duration}. */
function planPhrase(text, voice, shout = 1) {
  const syl = parse(text);
  const rate = voice.rate;
  const segs = [];
  const sylInfo = []; // nucleus time ranges for pitch
  let t = 0.04;
  const push = (seg) => { seg.t0 = t; t += seg.dur; seg.t1 = t; segs.push(seg); return seg; };

  const addCons = (c, position, followedByVowel, stress) => {
    const d = CONS[c];
    if (!d) return;
    if (d.kind === 'sonor') {
      push({ dur: d.dur / rate, F: d.F, av: d.av, ah: 0.01, af: 0, h: 0.02 });
    } else if (d.kind === 'fric') {
      push({ dur: (d.dur * (stress ? 1.1 : 0.95)) / rate, F: 'next', av: d.av, ah: 0, af: d.af, fc: d.fc, q: d.q, h: 0.012 });
    } else if (d.kind === 'asp') {
      push({ dur: d.dur / rate, F: 'next', av: 0.08, ah: 0.55, af: 0, h: 0.01 });
    } else if (d.kind === 'stop') {
      push({ dur: (d.voiced ? 0.04 : 0.055) / rate, F: 'prev', av: d.voiced ? 0.25 : 0, ah: 0, af: 0, h: 0.004 });
      push({ dur: 0.012, F: 'next', av: 0.05, ah: 0, af: d.burst, fc: d.fc, q: d.q, h: 0.002 });
      if (!d.voiced && followedByVowel) push({ dur: (stress ? 0.04 : 0.025) / rate, F: 'next', av: 0.1, ah: 0.4, af: 0, h: 0.005 });
      else if (!d.voiced) push({ dur: 0.02, F: 'next', av: 0, ah: 0.25, af: 0, h: 0.005 });
    }
  };

  for (let si = 0; si < syl.length; si++) {
    const s = syl[si];
    if (s.pause) { push({ dur: s.pause, F: 'prev', av: 0, ah: 0, af: 0, h: 0.01, pause: true }); sylInfo.push({ pause: true, t0: t - s.pause, t1: t }); continue; }
    const last = si === syl.length - 1;
    s.onset.forEach((c, i) => addCons(c, 'onset', i === s.onset.length - 1, s.stress));
    const nv = s.nucleus.length;
    const n0 = t;
    s.nucleus.forEach((v, i) => {
      const base = s.stress ? 0.165 : 0.1;
      let dur = (base * VOWELS[v].len * (nv > 1 ? 0.8 : 1) * (last ? 1.5 : 1)) / rate;
      if (i === nv - 1 && s.coda.length) dur *= 0.85;
      push({ dur, F: VOWELS[v].F, av: s.stress ? 1 : 0.7, ah: 0, af: 0, h: Math.min(0.03, dur * 0.3), vowel: true, last, stress: s.stress });
    });
    sylInfo.push({ t0: n0, t1: t, stress: s.stress, last });
    s.coda.forEach((c) => addCons(c, 'coda', false, s.stress));
    if (last) { const l = segs[segs.length - 1]; if (l.av > 0) l.av *= 0.8; }
  }
  push({ dur: 0.12, F: 'prev', av: 0, ah: 0, af: 0, h: 0.02, pause: true });

  // resolve formants from neighbours
  for (let i = 0; i < segs.length; i++) {
    const g = segs[i];
    if (Array.isArray(g.F)) continue;
    const dir = g.F;
    let ref = null;
    if (dir === 'next') {
      for (let j = i + 1; j < segs.length; j++) if (Array.isArray(segs[j].F)) { ref = segs[j].F; break; }
      if (!ref) for (let j = i - 1; j >= 0; j--) if (Array.isArray(segs[j].F)) { ref = segs[j].F; break; }
    } else {
      for (let j = i - 1; j >= 0; j--) if (Array.isArray(segs[j].F)) { ref = segs[j].F; break; }
      if (!ref) for (let j = i + 1; j < segs.length; j++) if (Array.isArray(segs[j].F)) { ref = segs[j].F; break; }
    }
    g.F = ref || [500, 1500, 2500];
    g.resolved = true;
  }

  // keyframe tracks
  const T = { f1: [], f2: [], f3: [], av: [], ah: [], af: [], fc: [], q: [], f0: [] };
  const kf = (tr, tt, v) => T[tr].push([tt, v]);
  const first = segs[0];
  let lastFc = 5000, lastQ = 1;
  for (const g of segs) {
    const h = Math.min(g.h, g.dur * 0.45);
    const ta = g.t0 + h, tb = g.t1 - h;
    const fs = voice.formantScale;
    const fc = g.fc ?? lastFc, q = g.q ?? lastQ;
    if (g.fc) { lastFc = g.fc; lastQ = g.q; }
    for (const tt of [ta, tb]) {
      kf('f1', tt, g.F[0] * fs); kf('f2', tt, g.F[1] * fs); kf('f3', tt, g.F[2] * fs);
      kf('av', tt, g.av); kf('ah', tt, g.ah); kf('af', tt, g.af * (g.af > 0.5 ? shout : 1)); kf('fc', tt, fc * Math.sqrt(fs)); kf('q', tt, q);
    }
    if (g === first) {
      kf('f1', 0, g.F[0] * fs); kf('f2', 0, g.F[1] * fs); kf('f3', 0, g.F[2] * fs);
      kf('av', 0, 0); kf('ah', 0, 0); kf('af', 0, 0); kf('fc', 0, fc); kf('q', 0, q);
    }
  }
  // vowel level (stress / shout) folded in
  for (const g of segs) {
    if (g.vowel && shout !== 1) {
      for (const k of T.av) if (k[0] >= g.t0 && k[0] <= g.t1) k[1] *= shout;
    }
  }

  // pitch contour: declination + pitch accents + final fall
  const dur = t;
  const nuc = sylInfo.filter((s) => !s.pause);
  const decl = (tt) => -voice.decl * tt;
  kf('f0', 0, decl(0) - 1);
  for (const s of sylInfo) {
    if (s.pause) { kf('f0', s.t0, decl(s.t0) - 1.0); kf('f0', s.t1, decl(s.t1) - 2.0); continue; }
    const d = s.t1 - s.t0;
    const lastOne = s === nuc[nuc.length - 1];
    if (lastOne) {
      kf('f0', s.t0, decl(s.t0) + (s.stress ? voice.accent * 0.5 : 0));
      kf('f0', s.t1, decl(s.t1) - 6);
    } else if (s.stress) {
      kf('f0', s.t0, decl(s.t0) - 1.2);
      kf('f0', s.t0 + 0.4 * d, decl(s.t0) + voice.accent);
      kf('f0', s.t1, decl(s.t1) + voice.accent * 0.2);
    } else {
      kf('f0', s.t0, decl(s.t0) - 1.0);
      kf('f0', s.t1, decl(s.t1) - 1.4);
    }
  }
  kf('f0', dur, decl(dur) - 7);
  for (const k of Object.keys(T)) T[k].sort((a, b) => a[0] - b[0]);
  return { T, duration: dur, segs };
}

function makeEval(track) {
  let p = 0;
  return (t) => {
    while (p + 1 < track.length && track[p + 1][0] <= t) p++;
    const a = track[p];
    if (p + 1 >= track.length) return a[1];
    const b = track[p + 1];
    if (t <= a[0]) return a[1];
    const x = (t - a[0]) / Math.max(1e-9, b[0] - a[0]);
    return a[1] + (b[1] - a[1]) * smoothstep(x);
  };
}

const FRAME = 32;

/**
 * Render one phrase. Returns Float32Array mono (unnormalised level around +-1 .. few).
 * opts: seedOffset (changes the noise/jitter realisation)
 */
export function speakPhrase(text, sr, voice, opts = {}) {
  const plan = planPhrase(text, voice, 1);
  const n = Math.ceil((plan.duration + 0.05) * sr);
  const out = new Float32Array(n);
  const r = rng(voice.seed + (opts.seedOffset || 0));
  const E = {};
  for (const k of Object.keys(plan.T)) E[k] = makeEval(plan.T[k]);
  const res = [new Resonator(sr), new Resonator(sr), new Resonator(sr), new Resonator(sr), new Resonator(sr)];
  const bws = [70, 100, 150, 250, 300];
  const fs = voice.formantScale;
  const fric = new SVF(sr);
  const fric2 = new SVF(sr);
  const NASP = 3.0;
  const FRIC_GAIN = 6.5;
  let ph = 0;
  let uPrev = 0;
  let srcLp = 0;
  const lpA = 1 - Math.exp((-TWO_PI * voice.tilt) / sr);
  let jit = 0, shim = 1;
  let vibPh = r() * TWO_PI;
  const vibRate = 5.0 + r() * 0.4;
  let cur = null, nxt = null;
  const frames = Math.ceil(n / FRAME) + 1;
  const ctrl = (fi) => {
    const t = (fi * FRAME) / sr;
    return {
      f1: E.f1(t), f2: E.f2(t), f3: E.f3(t), av: E.av(t), ah: E.ah(t), af: E.af(t), fc: E.fc(t), q: E.q(t),
      f0: voice.f0 * Math.pow(2, E.f0(t) / 12),
    };
  };
  nxt = ctrl(0);
  for (let fi = 0; fi < frames - 1; fi++) {
    cur = nxt;
    nxt = ctrl(fi + 1);
    res[0].set(cur.f1, bws[0]);
    res[1].set(cur.f2, bws[1]);
    res[2].set(cur.f3, bws[2]);
    res[3].set(3300 * fs, bws[3]);
    res[4].set(4400 * fs, bws[4]);
    fric.set(cur.fc, Math.max(0.3, cur.q));
    fric2.set(cur.fc * 0.7, Math.max(0.3, cur.q));
    const i0 = fi * FRAME;
    const i1 = Math.min(n, i0 + FRAME);
    for (let i = i0; i < i1; i++) {
      const x = (i - i0) / FRAME;
      const av = cur.av + (nxt.av - cur.av) * x;
      const ah = cur.ah + (nxt.ah - cur.ah) * x;
      const af = cur.af + (nxt.af - cur.af) * x;
      let f0 = cur.f0 + (nxt.f0 - cur.f0) * x;
      vibPh += (TWO_PI * vibRate) / sr;
      jit += 0.0005 * (gauss(r) * 0.5 - jit * 4);
      f0 *= 1 + voice.vibDepth * Math.sin(vibPh) + 0.004 * jit * 8;
      ph += f0 / sr;
      if (ph >= 1) { ph -= 1; shim = 1 + 0.04 * gauss(r); }
      // Rosenberg glottal flow
      let u;
      if (ph < 0.4) u = 0.5 * (1 - Math.cos((Math.PI * ph) / 0.4));
      else if (ph < 0.56) u = Math.cos((Math.PI * 0.5 * (ph - 0.4)) / 0.16);
      else u = 0;
      const du = (u - uPrev) * (sr / f0) * 0.12;
      uPrev = u;
      srcLp += lpA * (du - srcLp);
      const noise = r() * 2 - 1;
      // aspiration is modulated by the flow so it sounds breathy rather than hissy
      const asp = noise * (NASP * ah + voice.breath * av * (0.4 + 1.2 * u));
      let y = av * shim * srcLp * 3 + asp;
      for (let k = 0; k < 5; k++) y = res[k].process(y);
      let fr = 0;
      if (af > 0.001) {
        const nz = r() * 2 - 1;
        fric.process(nz);
        fric2.process(nz);
        fr = (fric.bp * 0.7 + fric2.bp * 0.5) * af * FRIC_GAIN * 0.5;
        if (cur.fc > 4000) fr *= 0.9;
      }
      out[i] = y + fr;
    }
  }
  return { samples: out, duration: plan.duration };
}

/**
 * Render a sequence of phrases on a timeline.
 * phrases: [{ text, start (seconds), shout?, gain? }] -> Float32Array of `total` seconds
 * returns { buf, spans: [{start, end}] } (end = last audible sample incl. tail)
 */
export function speakTimeline(phrases, sr, voice, total) {
  const out = new Float32Array(Math.ceil(total * sr));
  const spans = [];
  for (const p of phrases) {
    const { samples, duration } = speakPhrase(p.text, sr, voice, { seedOffset: p.seedOffset || 0 });
    const off = Math.round(p.start * sr);
    const g = p.gain ?? 1;
    for (let i = 0; i < samples.length && off + i < out.length; i++) out[off + i] += samples[i] * g;
    spans.push({ start: p.start, end: p.start + duration - 0.1, duration });
  }
  return { buf: out, spans };
}

/** Light vocal-chain shaping: high-pass, presence, compression. In place on mono buffer, returns it. */
export function voiceChain(x, sr, { hp = 75, presence = 3, comp = true } = {}) {
  biquad(x, 'hp', hp, 0.7, sr, 0, true);
  biquad(x, 'peak', 3200, 0.9, sr, presence, true);
  biquad(x, 'lowshelf', 180, 0.7, sr, 1.5, true);
  if (comp) compress(x, sr, { threshold: -20, ratio: 3, attack: 0.004, release: 0.1, makeup: 0 });
  return x;
}

export { peakOf, clamp };
