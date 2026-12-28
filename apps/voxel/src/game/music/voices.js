/**
 * The music palette: the few synthesized voices every theme is played with (one shared sound for the whole game). Each voice builds a
 * small node graph for ONE note into `dest`, starting at time `t`; every envelope ends at exactly 0 so nodes stop on their own.
 *
 *   VOICES.keys(kit, dest, t, 60, {dur: 1.2, vel: 0.6})
 *
 * `kit` is the audio.js kit ({ctx, rand, noise, pulse}). Voices take a MIDI note (`pad` takes a list), a duration in seconds and a
 * velocity 0..1. All voices are Commands (they create nodes).
 */

const mtof = midi => 440 * 2 ** ((midi - 69) / 12);

/** Shortest attack, so no onset clicks (s). */
const MIN_ATTACK = 0.004;
/** Linear fall to 0 after an exponential decay, so the envelope ends exactly at 0 (s). */
const TAIL = 0.015;
/** Level an exponential decay reaches at its decay time: -60 dB. */
const SILENCE = 0.001;
/** Level scale of every voice: one velocity-1 note peaks near this (linear). */
const LEVEL = 0.16;
/** Seconds a damped note (a piano key or pedal coming up) takes to stop: the felt meets the string, it does not cut it. */
const DAMPER_TIME = 0.18;
/** Highest partial frequency we make (Hz), so nothing aliases. */
const MAX_PARTIAL_HZ = 12000;

/**
 * Command. Percussive envelope on a gain parameter: up in `a`, exponential decay to -60 dB over `d`, then 0.
 *
 * @returns {number} the time the envelope ends
 */
function perc(param, t, peak, a, d) {
  const att = Math.max(a, MIN_ATTACK);
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + att);
  param.exponentialRampToValueAtTime(peak * SILENCE, t + att + d);
  param.linearRampToValueAtTime(0, t + att + d + TAIL);
  return t + att + d + TAIL;
}

/**
 * Command. Sustained envelope: up in `a`, hold, linear release `r`, ending at 0 at t + len.
 *
 * @returns {number} t + len
 */
function gate(param, t, peak, a, len, r) {
  const att = Math.min(Math.max(a, MIN_ATTACK), len * 0.5), rel = Math.min(r, len - att);
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + att);
  param.setValueAtTime(peak, t + len - rel);
  param.linearRampToValueAtTime(0, t + len);
  return t + len;
}

/** Command. Starts an oscillator at t, stops it at end, and returns it. */
function osc(ctx, type, freq, t, end, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.value = freq; o.detune.value = detune;
  o.start(t); o.stop(end + 0.02);
  return o;
}

/** Command. A decaying sine partial into `dest`. */
function partial(ctx, dest, t, freq, peak, decay, detune = 0) {
  if (freq > MAX_PARTIAL_HZ) return;
  const g = ctx.createGain(), end = perc(g.gain, t, peak, MIN_ATTACK, decay);
  osc(ctx, "sine", freq, t, end, detune).connect(g);
  g.connect(dest);
}

export const VOICES = {
  /**
   * Soft felt keys: four decaying partials, the higher ones faster, through a low-pass that follows the pitch. o: {dur, vel, damped}. With
   * `damped` the note is held for `dur` and then stopped by a damper in DAMPER_TIME (a piano key or pedal coming up); without it the note rings out by itself.
   */
  keys(k, dest, t, midi, o) {
    const {ctx} = k, f = mtof(midi), vel = (o.vel ?? 0.6) * LEVEL, ring = Math.min(3.2, 0.7 + (o.dur ?? 1) * 0.9);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = Math.min(f * 7, 9000); lp.Q.value = 0.4;
    if (o.damped) {
      const damper = ctx.createGain(), stop = t + o.dur;
      damper.gain.setValueAtTime(1, stop); damper.gain.linearRampToValueAtTime(0, stop + DAMPER_TIME);
      lp.connect(damper); damper.connect(dest);
    } else lp.connect(dest);
    [[1, 1], [2, 0.42], [3, 0.2], [4.01, 0.1], [6, 0.04]].forEach(([r, a], i) => {
      partial(ctx, lp, t, f * r, vel * a, ring / (1 + i * 0.7), i % 2 ? 4 : -4);
    });
  },
  /** Harp-like pluck: saw and triangle through a low-pass that closes fast. o: {dur, vel, bright}. */
  pluck(k, dest, t, midi, o) {
    const {ctx} = k, f = mtof(midi), ring = Math.min(2.2, 0.5 + (o.dur ?? 1) * 0.7);
    const lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = "lowpass"; lp.Q.value = 1;
    lp.frequency.setValueAtTime(Math.min(f * 6 * (o.bright ?? 1), 9000), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.5, 180), t + ring * 0.35);
    const end = perc(g.gain, t, (o.vel ?? 0.6) * LEVEL * 0.9, 0.004, ring);
    osc(ctx, "sawtooth", f, t, end).connect(lp);
    osc(ctx, "triangle", f * 1.003, t, end).connect(lp);
    lp.connect(g); g.connect(dest);
  },
  /** Bell: inharmonic partials with a long ring. o: {dur, vel, ring}. */
  bell(k, dest, t, midi, o) {
    const {ctx} = k, f = mtof(midi), ring = o.ring ?? Math.min(4, 1.6 + (o.dur ?? 1) * 0.8), vel = (o.vel ?? 0.5) * LEVEL;
    [[1, 1, 1], [2.76, 0.35, 0.55], [5.4, 0.14, 0.3], [8.9, 0.06, 0.18]].forEach(([r, a, d]) => partial(ctx, dest, t, f * r, vel * a, ring * d));
  },
  /** Glass chime: a brighter, harmonic-leaning bell. */
  glass(k, dest, t, midi, o) {
    const {ctx} = k, f = mtof(midi), ring = Math.min(3, 1.2 + (o.dur ?? 1) * 0.6), vel = (o.vel ?? 0.5) * LEVEL;
    [[1, 1, 1], [2.01, 0.45, 0.5], [3.97, 0.2, 0.3], [6.1, 0.08, 0.2]].forEach(([r, a, d]) => partial(ctx, dest, t, f * r, vel * a, ring * d));
  },
  /** Music box: a sine with a fast 4x partial and a short 2.4x ping. */
  musicbox(k, dest, t, midi, o) {
    const {ctx} = k, f = mtof(midi), vel = (o.vel ?? 0.5) * LEVEL * 1.1;
    partial(ctx, dest, t, f, vel, 1.5);
    partial(ctx, dest, t, f * 4, vel * 0.3, 0.22);
    partial(ctx, dest, t, f * 2.4, vel * 0.12, 0.12);
  },
  /** Breathy flute: triangle with a late vibrato and band-passed breath noise. o: {dur, vel}. */
  flute(k, dest, t, midi, o) {
    const {ctx} = k, f = mtof(midi), len = Math.max(o.dur ?? 1, 0.45), vel = (o.vel ?? 0.6) * LEVEL, rel = 0.25;
    const lp = ctx.createBiquadFilter(), g = ctx.createGain(), breath = ctx.createGain(), bp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = Math.min(f * 3.2, 8000); lp.Q.value = 0.5;
    const end = gate(g.gain, t, vel, 0.09, len + rel, rel);
    const main = osc(ctx, "triangle", f, t, end), two = osc(ctx, "sine", f * 2, t, end), twoGain = ctx.createGain();
    twoGain.gain.value = 0.12;
    const lfo = osc(ctx, "sine", 5.1, t, end), depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * 0.006, t + len * 0.7);
    lfo.connect(depth); depth.connect(main.frequency);
    bp.type = "bandpass"; bp.frequency.value = Math.min(f * 2, 9000); bp.Q.value = 1.4; breath.gain.value = 0.3;
    const noise = k.ctx.createBufferSource();
    noise.buffer = k.noise.white; noise.loop = true; noise.start(t, k.rand() * (noise.buffer.duration - 0.01)); noise.stop(end + 0.02);
    noise.connect(bp); bp.connect(breath); breath.connect(g);
    main.connect(lp); two.connect(twoGain); twoGain.connect(lp); lp.connect(g); g.connect(dest);
  },
  /** Soft bass: a sine with a quiet 2nd harmonic, slow attack and release. o: {dur, vel}. */
  bass(k, dest, t, midi, o) {
    const {ctx} = k, f = mtof(midi), len = Math.max(o.dur ?? 1, 0.3), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 520; lp.Q.value = 0.5;
    const end = gate(g.gain, t, (o.vel ?? 0.6) * LEVEL * 1.5, 0.03, len + 0.25, Math.min(0.35, len));
    osc(ctx, "sine", f, t, end).connect(lp);
    const h = ctx.createGain(); h.gain.value = 0.35;
    osc(ctx, "triangle", f * 2, t, end).connect(h); h.connect(lp);
    lp.connect(g); g.connect(dest);
  },
  /** Chip lead: the quarter-width pulse wave, low-passed and short, the one pixel-flavoured voice. o: {dur, vel}. */
  chip(k, dest, t, midi, o) {
    const {ctx} = k, f = mtof(midi), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = Math.min(f * 4, 5000); lp.Q.value = 0.6;
    const end = perc(g.gain, t, (o.vel ?? 0.5) * LEVEL * 0.7, 0.004, Math.min(0.5, 0.1 + (o.dur ?? 0.3) * 0.6));
    const p = ctx.createOscillator();
    p.setPeriodicWave(k.pulse); p.frequency.value = f; p.start(t); p.stop(end + 0.02);
    p.connect(lp); lp.connect(g); g.connect(dest);
  },
  /**
   * Pad: detuned oscillators through one low-pass that opens over the chord. `midis` is a list. o: {dur, vel, cut: [lo, hi], waves,
   * attack, release}.
   */
  pad(k, dest, t, midis, o) {
    const {ctx} = k, len = o.dur ?? 4, rel = o.release ?? 1.8, att = o.attack ?? Math.min(1.6, len * 0.4), total = len + rel;
    const [lo, hi] = o.cut || [500, 1500], waves = o.waves || ["sawtooth", "triangle"];
    const lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = "lowpass"; lp.Q.value = 0.6;
    lp.frequency.setValueAtTime(lo, t);
    lp.frequency.linearRampToValueAtTime(hi, t + total * 0.5);
    lp.frequency.linearRampToValueAtTime(lo, t + total);
    const end = gate(g.gain, t, (o.vel ?? 0.6) * LEVEL * 0.9 / Math.sqrt(midis.length * waves.length), att, total, rel);
    for (const m of midis) waves.forEach((type, j) => osc(ctx, type, mtof(m), t, end, (j % 2 ? 1 : -1) * (5 + k.rand() * 5)).connect(lp));
    lp.connect(g); g.connect(dest);
  },
  /** Organ: sustained drawbar tones (1, 2, 3, 4 and the sub octave), slow attack. o: {dur, vel}. */
  organ(k, dest, t, midis, o) {
    const {ctx} = k, len = o.dur ?? 4, g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 1800; lp.Q.value = 0.4;
    const end = gate(g.gain, t, (o.vel ?? 0.6) * LEVEL * 0.8 / Math.sqrt(midis.length), 0.25, len + 0.9, 0.9);
    for (const m of midis) for (const [r, a] of [[0.5, 0.5], [1, 1], [2, 0.5], [3, 0.25], [4, 0.14]]) {
      const pg = ctx.createGain(); pg.gain.value = a;
      osc(ctx, "sine", mtof(m) * r, t, end).connect(pg); pg.connect(lp);
    }
    lp.connect(g); g.connect(dest);
  },
  /** Soft low drum: a sine that drops in pitch, with a quiet noise tap. o: {vel, tune}. */
  thump(k, dest, t, midi, o) {
    const {ctx} = k, f = mtof(midi), g = ctx.createGain(), o1 = ctx.createOscillator();
    o1.frequency.setValueAtTime(f * 1.6, t); o1.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    const end = perc(g.gain, t, (o.vel ?? 0.6) * LEVEL * 2, 0.004, 0.5);
    o1.start(t); o1.stop(end + 0.02);
    o1.connect(g); g.connect(dest);
  },
  /** Shaker: a very short band of high noise. o: {vel}. */
  shaker(k, dest, t, midi, o) {
    const {ctx} = k, src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = k.noise.white; src.loop = true; src.start(t, k.rand() * (src.buffer.duration - 0.01));
    hp.type = "highpass"; hp.frequency.value = 6500;
    const end = perc(g.gain, t, (o.vel ?? 0.5) * LEVEL * 0.5, 0.002, 0.06);
    src.stop(end + 0.02);
    src.connect(hp); hp.connect(g); g.connect(dest);
  },
};

/** Names of the voices, for validation. */
export const VOICE_NAMES = Object.keys(VOICES);
