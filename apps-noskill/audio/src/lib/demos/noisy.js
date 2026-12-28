// "Noisy Recording Rescue" demo: a voice-like take with hiss, mains hum, rumble, pops, clicks and a clipped peak,
// plus a muted clean reference track for A/B comparison.
import {
  rng, tick, biquad, SVF, TWO_PI, normalize, fadeEdges, rmsOf, peakOf, whiteNoise, pinkNoise, gauss, scaleBuf, clamp, smoothstep, dbToLin,
} from './synth.js';
import { speakTimeline, voiceChain, VOICES } from './speech.js';

export const NOISE_ONLY_END = 1.8;
const TOTAL = 16.0;

export async function buildNoisy(sr, hooks = {}) {
  const prog = (v) => hooks.progress && hooks.progress(v);
  prog(0);
  const voice = VOICES.guest;
  const lines = [
    "'he lo , 'DIs 'Iz @ 'test rI 'kOr dIN",
    "D@ 'rum Iz 'noy zi , @nd D@ 'saUnd Iz 'bAd",
    "'kAn yu 'plis 'trAI tu 'fIks It , 'now",
  ];
  const probe = speakTimeline(lines.map((text, i) => ({ text, start: 0, seedOffset: i * 5 })), sr, voice, 12);
  const durs = probe.spans.map((s) => s.end - s.start);
  const starts = [NOISE_ONLY_END + 0.35];
  starts.push(starts[0] + durs[0] + 1.6);
  starts.push(starts[1] + durs[1] + 1.6);
  const vt = speakTimeline(lines.map((text, i) => ({ text, start: starts[i], seedOffset: i * 5 })), sr, voice, TOTAL);
  const clean = vt.buf;
  const spans = vt.spans;
  voiceChain(clean, sr, { hp: 90, presence: 3 });
  // compress level evenly; then shape the final word as a shout
  const shoutStart = spans[2].end - 0.5, shoutEnd = spans[2].end + 0.12;
  const shoutGain = (t) => 1 + 0.8 * smoothstep((t - (shoutStart - 0.05)) / 0.12) * (1 - smoothstep((t - shoutEnd) / 0.1));
  for (let i = 0; i < clean.length; i++) clean[i] *= shoutGain(i / sr);
  // reference speech level: speech RMS (active) ~ 0.13, shout peaks <= 0.8
  const probeRms = rmsOf(clean, starts[0] * sr, (starts[0] + durs[0]) * sr);
  scaleBuf(clean, 0.13 / probeRms);
  const pk = peakOf(clean);
  if (pk > 0.8) scaleBuf(clean, 0.8 / pk);
  const speechRms = rmsOf(clean, starts[0] * sr, (starts[0] + durs[0]) * sr);
  prog(0.3);
  await tick();

  // ---------- noisy version: clip the shout, then add artifacts
  const n = clean.length;
  const x = Float32Array.from(clean);
  const clipWin = (t) => smoothstep((t - (shoutStart - 0.06)) / 0.06) * (1 - smoothstep((t - (shoutEnd + 0.02)) / 0.06));
  const T = 0.62;
  for (let i = 0; i < n; i++) {
    const w = clipWin(i / sr);
    if (w > 0) {
      const driven = T * Math.tanh((x[i] * 2.4) / T);
      x[i] = x[i] * (1 - w) + driven * w;
    }
  }
  const r = rng(2024);
  // hiss: white + a little pink, about 20 dB under the speech level
  const w1 = whiteNoise(n, r), p1 = pinkNoise(n, r);
  const hiss = new Float32Array(n);
  for (let i = 0; i < n; i++) hiss[i] = w1[i] * 0.75 + p1[i] * 0.9;
  const hissG = (speechRms * dbToLin(-22)) / rmsOf(hiss);
  // hum: 60 Hz + harmonics, slight level breathing
  const hum = new Float32Array(n);
  const harm = [[60, 1.0], [120, 0.75], [180, 0.5], [240, 0.32], [300, 0.12]];
  harm.forEach(([f, a], k) => {
    const ph0 = 0.7 * k;
    for (let i = 0; i < n; i++) hum[i] += a * Math.sin(TWO_PI * f * (i / sr) + ph0) * (1 + 0.04 * Math.sin(TWO_PI * 0.17 * (i / sr) + k));
  });
  const humG = (speechRms * dbToLin(-23)) / rmsOf(hum);
  // rumble: sub-bass noise with a slow swell around 8 s (passing truck)
  const rumble = biquad(biquad(whiteNoise(n, r), 'lp', 30, 0.7, sr), 'lp', 40, 0.7, sr);
  const rg = (speechRms * dbToLin(-27)) / rmsOf(rumble);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    rumble[i] *= rg * (0.7 + 1.1 * Math.exp(-Math.pow((t - 8.2) / 1.6, 2)));
  }
  const noisy = new Float32Array(n);
  for (let i = 0; i < n; i++) noisy[i] = x[i] + hiss[i] * hissG + hum[i] * humG + rumble[i];

  // mic pops (plosive thumps: low-frequency burst) and clicks (digital ticks / mouth clicks)
  const pops = [spans[1].start + 0.02, spans[0].start + 1.5];
  const clicks = [spans[0].end + 0.35, spans[1].end + 0.45, spans[2].start - 0.5];
  const popAmp = 0.5, clickAmp = 0.45;
  pops.forEach((tp, k) => {
    const s0 = Math.round(tp * sr);
    const nz = biquad(whiteNoise(Math.round(0.2 * sr), r), 'lp', 140, 0.7, sr);
    for (let i = 0; i < nz.length && s0 + i < n; i++) {
      const t = i / sr;
      const e = Math.exp(-t / 0.035) * Math.min(1, t / 0.004);
      noisy[s0 + i] += (Math.sin(TWO_PI * (62 + 20 * Math.exp(-t / 0.03)) * t) * 0.8 + nz[i] * 7) * e * popAmp * (k ? 0.7 : 1);
    }
  });
  clicks.forEach((tc, k) => {
    const s0 = Math.round(tc * sr);
    if (k < 2) { // sharp digital tick: 1-2 samples, slightly ringing
      noisy[s0] += clickAmp * 1.6;
      noisy[s0 + 1] -= clickAmp * 1.2;
      noisy[s0 + 2] += clickAmp * 0.5;
    } else { // mouth click: ~4 ms damped noise burst
      for (let i = 0; i < Math.round(0.005 * sr); i++) noisy[s0 + i] += (r() * 2 - 1) * clickAmp * Math.exp(-i / (0.0012 * sr));
    }
  });
  // anything that went past full scale after summing gets soft-limited (preamp saturation)
  for (let i = 0; i < n; i++) { const v = noisy[i]; if (Math.abs(v) > 0.7) noisy[i] = Math.sign(v) * (0.7 + 0.3 * Math.tanh((Math.abs(v) - 0.7) / 0.3)); }
  fadeEdges(noisy, sr, 0.0005, 0.02);
  fadeEdges(clean, sr, 0.0005, 0.02);
  prog(0.9);

  const spec = {
    name: 'Noisy Recording Rescue',
    notes: [
      'The Noisy take starts with 1.8 s of room tone only, and it is already selected: open Effect > Noise Reduction and press “Get noise profile from selection”.',
      'Then set Apply to: Entire tracks and press Apply to remove the hiss; use Preview and try different reduction / sensitivity settings.',
      'A 60 Hz mains hum (with 120/180/240 Hz harmonics) is audible in every gap. Switch to the spectrogram view to see the lines, then try Effect > Filter > Mains hum (60 Hz, 4 harmonics).',
      'A slow low-frequency rumble sits below 60 Hz: Effect > Filter > High-pass at 80-100 Hz removes it.',
      'Two mic pops and three clicks are labelled; select one, zoom to it (Ctrl+E) and Silence it (Ctrl+L), or redraw the waveform with the Draw tool (D) at sample level.',
      'The shout at the end of Phrase 3 clips: tame it with Effect > Compressor or Limiter, or lower it with Amplify.',
      'Unmute "Reference (clean)" and mute the noisy take to A/B compare your result against the clean speech.',
    ],
    tracks: [
      { name: 'Noisy take', color: 1, gainDb: 0, pan: 0, view: 'multi', height: 230, clips: [{ name: 'Noisy take', start: 0, channels: [noisy] }] },
      { name: 'Reference (clean)', color: 4, gainDb: 0, pan: 0, mute: true, view: 'wave', height: 110, clips: [{ name: 'Clean reference', start: 0, channels: [clean] }] },
    ],
    labels: [
      { start: 0, end: NOISE_ONLY_END, text: 'Noise only (select this for the profile)' },
      { start: spans[0].start, end: spans[0].end, text: 'Phrase 1' },
      { start: spans[1].start, end: spans[1].end, text: 'Phrase 2' },
      { start: spans[2].start, end: spans[2].end, text: 'Phrase 3' },
      { start: spans[0].end + 0.8, end: spans[1].start - 0.05, text: 'Hum (hear it in the gap)' },
      { start: pops[1], end: pops[1], text: 'Pop' },
      { start: pops[0], end: pops[0], text: 'Pop' },
      { start: clicks[0], end: clicks[0], text: 'Click' },
      { start: clicks[1], end: clicks[1], text: 'Click' },
      { start: clicks[2], end: clicks[2], text: 'Click (mouth)' },
      { start: shoutStart, end: shoutEnd, text: 'Clipping' },
      { start: 7.2, end: 9.2, text: 'Rumble swell' },
    ].sort((a, b) => a.start - b.start),
    selection: { start: 0, end: NOISE_ONLY_END },
    selectTrack: 0,
  };
  prog(1);
  return spec;
}
