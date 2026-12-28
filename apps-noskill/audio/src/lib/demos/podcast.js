// "Podcast Intro" demo: formant-speech host, ducked music bed, jingle stinger and a whoosh riser.
import {
  rng, tick, mixInto, reverb, delay, biquad, SVF, TWO_PI, peakOf, normalize, fadeEdges, dbToLin, midiToHz, whiteNoise, clamp,
} from './synth.js';
import { speakTimeline, voiceChain, VOICES } from './speech.js';
import { synthNote, fmTone, kick, snare, clap, hat, crash, duckCurve } from './music.js';

export const BPM = 100;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const STEP = BEAT / 4;

// A minor "pop" loop: Am - F - C - G (smooth voice leading)
const CHORDS = [
  { root: 45, pad: [57, 60, 64], arp: [69, 72, 76, 81] }, // Am
  { root: 41, pad: [57, 60, 65], arp: [69, 72, 77, 81] }, // F
  { root: 48, pad: [55, 60, 64], arp: [67, 72, 76, 79] }, // C
  { root: 43, pad: [55, 59, 62], arp: [67, 71, 74, 79] }, // G
];

function renderMusicBed(sr, { bars, outroBar }) {
  const n = Math.round(bars * BAR * sr);
  const mk = () => [new Float32Array(n), new Float32Array(n)];
  const [padL, padR] = mk();
  const [arpL, arpR] = mk();
  const [bassL, bassR] = mk();
  const [drL, drR] = mk();
  const kickTimes = [];

  const K = kick(sr), S = snare(sr), C = clap(sr), HC = hat(sr), HO = hat(sr, { open: true }), CR = crash(sr);
  const hum = rng(99);

  for (let b = 0; b < bars; b++) {
    const ch = CHORDS[b % 4];
    const t0 = b * BAR;
    // ---- pad: detuned saw unison, filter opens gradually through the intro
    const open = b < 2 ? 650 : b < 4 ? 950 : 1300;
    for (const m of ch.pad) {
      synthNote(padL, padR, sr, t0, BAR - 0.05, midiToHz(m), {
        wave: 'saw', voices: [-14, -7, 0, 7, 14].map((c, i) => ({ cents: c, pan: (i - 2) * 0.36 })),
        a: 0.55, d: 0.5, s: 0.85, r: 1.3, cutoff0: open * 1.3, cutoff1: open, cutDecay: 1.0, q: 0.7, gain: 0.2,
      });
    }
    synthNote(padL, padR, sr, t0, BAR - 0.05, midiToHz(ch.pad[0] + 12), {
      wave: 'tri', voices: [{ cents: -5, pan: -0.4 }, { cents: 5, pan: 0.4 }], a: 0.7, s: 0.7, r: 1.2, cutoff0: 2500, cutoff1: 2500, gain: 0.12,
    });

    // ---- arp: soft 16th plucks (enters in bar 1)
    if (b >= 1) {
      const cyc = [0, 1, 2, 3, 2, 1, 3, 2];
      const acc = [1, 0.5, 0.55, 0.85, 0.5, 0.55, 0.9, 0.5];
      for (let s = 0; s < 16; s++) {
        const k = cyc[s % 8];
        const vel = acc[s % 8] * (b === 1 ? 0.7 : 1);
        synthNote(arpL, arpR, sr, t0 + s * STEP, 0.1, midiToHz(ch.arp[k]), {
          wave: 'square', pw: 0.4, voices: [{ cents: -7, pan: -0.25 }, { cents: 7, pan: 0.25 }], a: 0.002, d: 0.14, s: 0.0, r: 0.12,
          cutoff0: 4200, cutoff1: 900, cutDecay: 0.1, q: 1.3, gain: 0.115 * vel, pan: s % 2 ? 0.3 : -0.3,
        });
      }
    }

    // ---- bass (enters in bar 2): syncopated, chord roots with octave/fifth
    if (b >= 2) {
      const pat = [[0, 3, 0], [3, 3, 0], [6, 2, 12], [8, 3, 0], [11, 2, 7], [14, 2, 12]];
      for (const [s, len, iv] of pat) {
        synthNote(bassL, bassR, sr, t0 + s * STEP, len * STEP * 0.9, midiToHz(ch.root + iv), {
          wave: 'saw', a: 0.004, d: 0.18, s: 0.55, r: 0.06, cutoff0: 900, cutoff1: 260, cutDecay: 0.14, q: 1.0, gain: 0.55, sub: 0.7, drive: 1.4,
        });
      }
    }

    // ---- drums
    const hits = (buf, step, g, pan = 0) => {
      const off = Math.round((t0 + step * STEP) * sr);
      mixInto(drL, buf, off, g * (1 - Math.max(0, pan)));
      mixInto(drR, buf, off, g * (1 + Math.min(0, pan)));
    };
    if (b >= 1) {
      for (let s = 0; s < 16; s += 2) {
        const open14 = s === 14 && b % 2 === 1 && b >= 3;
        if (open14) hits(HO, s, 0.4, 0.2);
        else hits(HC, s, (s % 4 === 2 ? 0.5 : 0.35) * (s === 0 ? 0.9 : 1), s % 4 === 2 ? 0.15 : -0.1);
      }
      if (b >= 2) hits(HC, 15, 0.16, 0.25);
    }
    if (b >= 2) {
      const ks = b % 4 === 3 ? [0, 6, 10, 13] : [0, 6, 10];
      for (const s of ks) { hits(K, s, 0.95); kickTimes.push(t0 + s * STEP); }
    }
    if (b >= 3) {
      hits(S, 4, 0.7); hits(S, 12, 0.75); hits(C, 12, 0.22, -0.1);
    }
    // fills (end of bar 3, and before the outro)
    if (b === 3 || b === outroBar - 1) {
      for (let k = 0; k < 4; k++) hits(S, 12 + k, 0.35 + k * 0.17);
    }
    if (b === outroBar) hits(CR, 0, 0.55, 0.1);
  }

  const duck = duckCurve(n, sr, kickTimes, { depth: 0.38, release: 0.16 });

  // reverb / delay sends
  const sendL = new Float32Array(n), sendR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    padL[i] *= duck[i]; padR[i] *= duck[i];
    sendL[i] = padL[i] * 0.8 + arpL[i];
    sendR[i] = padR[i] * 0.8 + arpR[i];
  }
  const [dL, dR] = delay(arpL, arpR, sr, { time: STEP * 3, feedback: 0.42, mix: 0.4, tone: 3500, pingpong: true });
  const arpDL = new Float32Array(n), arpDR = new Float32Array(n);
  for (let i = 0; i < n; i++) { arpDL[i] = dL[i] - arpL[i]; arpDR[i] = dR[i] - arpR[i]; } // echoes only
  const [rL, rR] = reverb(sendL, sendR, sr, { rt60: 2.2, wet: 0.28, dry: 0, damp: 0.45, predelay: 0.02, width: 1 });

  const L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    L[i] = padL[i] * 0.9 + arpL[i] * 0.85 + arpDL[i] + bassL[i] * 0.9 + drL[i] * 0.8 + rL[i];
    R[i] = padR[i] * 0.9 + arpR[i] * 0.85 + arpDR[i] + bassR[i] * 0.9 + drR[i] * 0.8 + rR[i];
  }
  // gentle glue saturation
  for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i] * 1.1) / 1.1; R[i] = Math.tanh(R[i] * 1.1) / 1.1; }
  normalize([L, R], 0.8);
  return [L, R];
}

function renderStinger(sr) {
  const tail = 1.8;
  const n = Math.round((6 * STEP + 1.5 + tail) * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  const notes = [69, 72, 76, 81, 84, 88]; // A minor arpeggio up
  notes.forEach((m, i) => {
    const t = i * STEP;
    const pan = -0.6 + (1.2 * i) / (notes.length - 1);
    fmTone(L, R, sr, t, 0.9, midiToHz(m), { ratio: 2, index: 2.2, idxDecay: 0.12, decay: 0.28, gain: 0.3, pan });
    fmTone(L, R, sr, t, 0.9, midiToHz(m), { ratio: 3.5, index: 0.8, idxDecay: 0.05, decay: 0.12, gain: 0.08, pan });
    synthNote(L, R, sr, t, 0.06, midiToHz(m - 12), { wave: 'saw', a: 0.002, d: 0.1, s: 0, r: 0.1, cutoff0: 3500, cutoff1: 600, cutDecay: 0.08, gain: 0.1, pan: -pan * 0.5 });
  });
  // final sparkling chord (Am add9 voicing), held
  const tc = 6 * STEP;
  [57, 69, 76, 81, 88, 91].forEach((m, i) => {
    fmTone(L, R, sr, tc, 1.6, midiToHz(m), { ratio: 2, index: 1.6, idxDecay: 0.3, decay: 0.7 + i * 0.05, gain: 0.2, pan: (i % 2 ? 1 : -1) * (0.15 + i * 0.1) });
  });
  synthNote(L, R, sr, tc, 0.5, midiToHz(45), { wave: 'saw', a: 0.004, d: 0.3, s: 0.3, r: 0.3, cutoff0: 1200, cutoff1: 300, cutDecay: 0.2, gain: 0.35, sub: 0.7 });
  // air sparkle at the hit
  const r = rng(77);
  const nz = biquad(whiteNoise(Math.round(0.5 * sr), r), 'hp', 8000, 0.7, sr);
  for (let i = 0; i < nz.length; i++) {
    const t = i / sr;
    const e = Math.exp(-t / 0.12) * 0.12;
    const o = Math.round(tc * sr) + i;
    if (o < n) { L[o] += nz[i] * e; R[o] += nz[(i + 37) % nz.length] * e; }
  }
  const [oL, oR] = reverb(L, R, sr, { rt60: 1.8, wet: 0.32, damp: 0.4, tail: 0, predelay: 0.012 });
  normalize([oL, oR], 0.85);
  const end = Math.round((6 * STEP + 1.5 + 1.2) * sr);
  const cut = Math.min(oL.length, end + Math.round(0.6 * sr));
  const a = oL.slice(0, cut), b = oR.slice(0, cut);
  fadeEdges(a, sr, 0.001, 0.5); fadeEdges(b, sr, 0.001, 0.5);
  return [a, b];
}

function renderWhoosh(sr, dur = 2.6, tail = 0.8) {
  const n = Math.round((dur + tail) * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  const r = rng(31);
  const fL = new SVF(sr), fR = new SVF(sr), hL = new SVF(sr), hR = new SVF(sr);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const x = Math.min(1, t / dur);
    let amp, fc;
    if (t < dur) { amp = Math.pow(x, 2.4); fc = 250 * Math.pow(26, Math.pow(x, 0.9)); }
    else { const y = (t - dur) / tail; amp = 0.35 * Math.pow(1 - y, 2); fc = 7000 * Math.pow(0.06, y); }
    if ((i & 15) === 0) {
      fL.set(fc, 1.6); fR.set(fc * 1.06, 1.6);
      hL.set(fc * 0.5, 0.7); hR.set(fc * 0.5, 0.7);
    }
    const nl = r() * 2 - 1, nr = r() * 2 - 1;
    fL.process(nl); fR.process(nr);
    hL.process(nl); hR.process(nr);
    // moving pan: sweeps left -> right as it rises
    const pan = t < dur ? -0.7 + 1.4 * x : 0.7 - 1.0 * ((t - dur) / tail);
    const th = ((pan + 1) * Math.PI) / 4;
    const gl = Math.cos(th) * 1.2, gr = Math.sin(th) * 1.2;
    const sL = (fL.bp * 1.6 + hL.hp * 0.15) * amp, sR = (fR.bp * 1.6 + hR.hp * 0.15) * amp;
    L[i] = sL * (0.5 + 0.5 * gl); R[i] = sR * (0.5 + 0.5 * gr);
    // faint rising tone under the noise for a sense of pitch
    if (t < dur) {
      phase += (TWO_PI * 180 * Math.pow(8, x)) / sr;
      const tone = Math.sin(phase) * amp * amp * 0.08;
      L[i] += tone; R[i] += tone;
    }
  }
  const [oL, oR] = reverb(L, R, sr, { rt60: 1.1, wet: 0.25, damp: 0.5, dry: 1 });
  fadeEdges(oL, sr, 0.02, 0.1); fadeEdges(oR, sr, 0.02, 0.1);
  normalize([oL, oR], 0.8);
  return [oL, oR];
}

export async function buildPodcast(sr, hooks = {}) {
  const prog = (v) => hooks.progress && hooks.progress(v);
  prog(0);

  // ---------- host voice
  const voice = VOICES.host;
  const lines = [
    "'wel kVm tu D@ 'pen gwIn 'a di o 'So",
    "D@ 'ples wer 'saUnd 'kVmz @ 'laIv , 'ev ri 'wik",
    "'lets 'daIv 'In , @nd 'mek 'sVm 'noyz",
  ];
  const introEnd = 9.6; // 4 bars
  const starts = [introEnd + 0.3];
  // render lengths first so we can place the phrases with comfortable gaps
  const probe = speakTimeline(lines.map((text, i) => ({ text, start: 0, seedOffset: i * 3 })), sr, voice, 12);
  const durs = probe.spans.map((s) => s.end - s.start);
  starts.push(starts[0] + durs[0] + 1.3);
  starts.push(starts[1] + durs[1] + 1.3);
  const total = 28.8;
  const vt = speakTimeline(lines.map((text, i) => ({ text, start: starts[i], seedOffset: i * 3 })), sr, voice, total);
  const voiceBuf = vt.buf;
  voiceChain(voiceBuf, sr, { presence: 3.5 });
  const [vl, vr] = reverb(voiceBuf, voiceBuf, sr, { rt60: 0.45, wet: 0.14, damp: 0.5, predelay: 0.008, dry: 1, width: 0.2 });
  const host = new Float32Array(voiceBuf.length);
  for (let i = 0; i < host.length; i++) host[i] = 0.5 * (vl[i] + vr[i]);
  normalize([host], 0.85);
  const spans = vt.spans;
  prog(0.2);
  await tick();

  // ---------- music bed
  const lastEnd = spans[spans.length - 1].end;
  const outroBar = Math.ceil((lastEnd + 0.15) / BAR);
  const bars = Math.round(total / BAR);
  const [mL, mR] = renderMusicBed(sr, { bars, outroBar });
  prog(0.6);
  await tick();

  // ducking envelope (relative to full level) built from the actual phrase positions
  const duck = dbToLin(-15), gap = dbToLin(-8);
  const env = [{ t: 0, g: 1 }];
  const ramp = 0.4;
  const outroStart = outroBar * BAR;
  spans.forEach((s, i) => {
    const a = s.start - 0.15, b = s.end + 0.1;
    if (i === 0) env.push({ t: a - ramp, g: 1 });
    else {
      const pb = spans[i - 1].end + 0.1;
      const mid = (pb + a) / 2;
      const up = Math.min(pb + ramp, mid), dn = Math.max(a - ramp, mid);
      env.push({ t: up, g: gap }, { t: dn, g: gap });
    }
    env.push({ t: a, g: duck }, { t: b, g: duck });
  });
  env.push({ t: spans[spans.length - 1].end + 0.1 + 0.6, g: 1 });
  env.push({ t: total, g: 1 });
  for (let i = 1; i < env.length; i++) if (env[i].t <= env[i - 1].t) env[i].t = env[i - 1].t + 0.005;
  const envFinal = env;

  // ---------- stinger and whoosh
  const [sL, sR] = renderStinger(sr);
  const whooshStart = starts[0] - 0.15 - 2.6;
  const [wL, wR] = renderWhoosh(sr);
  prog(0.9);
  await tick();

  const spec = {
    name: 'Podcast Intro',
    notes: [
      'Host voice is a synthesized "announcer" in three phrases; the Music bed is ducked under it with a volume envelope.',
      'Click the Music bed clip and look at the envelope line: drag the breakpoints to change how deep or fast the ducking is.',
      'Try Effect > Normalize or Amplify on the Host voice, then listen to how it sits against the music.',
      'Mute or solo tracks to hear each layer; the Jingle stinger appears twice (start and outro).',
      'Select the whoosh riser and try Effect > Fade In / Reverse, or shift it in time with the Time Shift tool.',
      'Select all (Ctrl+A) and export to hear the finished mix; the music fades out over the last seconds.',
    ],
    tracks: [
      { name: 'Host voice', color: 0, gainDb: 0, pan: 0, view: 'multi', height: 200, clips: [{ name: 'Host - intro read', start: 0, channels: [host] }] },
      {
        name: 'Music bed', color: 2, gainDb: -5, pan: 0, view: 'wave', height: 130,
        clips: [{ name: 'Bed - A minor loop 100 BPM', start: 0, channels: [mL, mR], fadeIn: 0.02, fadeOut: 3.0, env: envFinal }],
      },
      {
        name: 'Jingle stinger', color: 4, gainDb: -2, pan: 0, view: 'wave', height: 90,
        clips: [
          { name: 'Stinger', start: 0, channels: [sL, sR] },
          { name: 'Stinger (outro)', start: outroStart, channels: [sL.slice(), sR.slice()], gain: 0.85 },
        ],
      },
      { name: 'Sound FX', color: 6, gainDb: -5, pan: 0, view: 'wave', height: 90, clips: [{ name: 'Whoosh riser', start: whooshStart, channels: [wL, wR] }] },
    ],
    labels: [
      { start: 0, end: whooshStart, text: 'Intro (music up)' },
      { start: whooshStart, end: whooshStart + 2.6, text: 'Whoosh riser' },
      { start: spans[0].start, end: spans[0].end, text: 'Host 1' },
      { start: spans[1].start, end: spans[1].end, text: 'Host 2' },
      { start: spans[2].start, end: spans[2].end, text: 'Host 3' },
      { start: spans[0].start - 0.55, end: spans[0].start - 0.55, text: 'Music ducks' },
      { start: spans[2].end + 0.1, end: spans[2].end + 0.6, text: 'Music bed up' },
      { start: outroStart, end: total, text: 'Outro + stinger' },
    ],
    selection: { start: spans[0].start, end: spans[0].end },
    selectTrack: 0,
  };
  prog(1);
  return spec;
}
