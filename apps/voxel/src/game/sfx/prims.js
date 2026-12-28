/**
 * Extra synthesis voices for the sound effect library, built on the audio.js ones: FM (magic, zaps, bells), Karplus-Strong plucks (strings,
 * chimes), rising bubble blips (water), click ratchets (chains, gears) and a render cache (`cachedRun`) that turns a heavy effect into a few
 * pre-rendered buffers. Each takes a voice `v` and an options object like the audio.js voices, and times are seconds from the voice start.
 */
import {pickRound, ratchetTimes} from "./vary.js";

/** Cache: effect name to {buffers (rendered variants), busy}. */
const STORE = new Map();
/** Karplus-Strong buffers by "semitone-index:decay-index". */
const KS_STORE = new Map();
/** Seconds between the end of one background render and the start of the next (keeps the main thread free). */
const RENDER_PAUSE = 0.35;
/** Peak level under which the end of a rendered buffer counts as silent (-80 dB). */
const SILENT = 1e-4;
/** Samples of fade-out at the end of a rendered buffer, so a cached play never clicks. */
const END_FADE = 96;
/** Harmonics of the pulse wave the offline kit makes (same as audio.js pulseWave). */
const PULSE_HARMONICS = 64;
/** Pitch bins per semitone of the plucked-string cache: a quarter tone, the rest is done by playbackRate. */
const KS_BINS_PER_SEMITONE = 2;
/** Plucked-string variants kept per pitch bin. */
const KS_VARIANTS = 3;

/**
 * Query. True when effects may be pre-rendered on this context: a live AudioContext in a browser. A provided OfflineAudioContext (the tests)
 * runs every effect live so the measurement sees the real synthesis.
 */
const canCache = ctx => typeof OfflineAudioContext !== "undefined" && !(ctx instanceof OfflineAudioContext);

/**
 * Query. Pulse wave with duty 0.25 for an offline kit (same as audio.js).
 */
function pulseFor(ctx) {
  const real = new Float32Array(PULSE_HARMONICS + 1), imag = new Float32Array(PULSE_HARMONICS + 1);
  for (let n = 1; n <= PULSE_HARMONICS; n++) imag[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * 0.25);
  return ctx.createPeriodicWave(real, imag);
}

/**
 * Pure function. Karplus-Strong string: a noise burst circulates in a delay line through a two-point average (a low-pass, so highs fade
 * first). `rho` below 1 shortens the decay; `pos` (0..1) is the plucking position (a comb on the burst, 0.5 = middle = hollow).
 *
 * @param {number} f - Hz
 * @param {number} sr - sample rate
 * @param {number} seconds - length
 * @param {{rho: number, pos: number, bright: number, rand: () => number}} o - rho 0.9..0.9999, bright 0..1 (1 = raw noise burst)
 * @returns {Float32Array} samples (1 channel), peak normalised to 0.9; frequency is sr / (floor(sr / f) + 0.5) (playbackRate corrects it)
 * @example ksSamples(440, 8000, 0.1, {rho: 0.99, pos: 0.3, bright: 0.5, rand: Math.random}).length // 800
 */
export function ksSamples(f, sr, seconds, {rho, pos, bright, rand}) {
  const n = Math.max(2, Math.floor(sr / f)), len = Math.floor(sr * seconds), out = new Float32Array(len);
  const line = new Float32Array(n);
  let prevBurst = 0;
  for (let i = 0; i < n; i++) { const w = rand() * 2 - 1; prevBurst += (w - prevBurst) * bright; line[i] = prevBurst; } // softened burst
  const comb = Math.max(1, Math.round(pos * n));
  for (let i = n - 1; i >= comb; i--) line[i] -= line[i - comb] * 0.9;
  let idx = 0, prev = line[n - 1], peak = 1e-9;
  for (let i = 0; i < len; i++) {
    const cur = line[idx], y = rho * 0.5 * (cur + prev);
    prev = cur; line[idx] = y; out[i] = y;
    idx = (idx + 1) % n;
    if (Math.abs(y) > peak) peak = Math.abs(y);
  }
  const norm = 0.9 / peak;
  for (let i = 0; i < len; i++) out[i] *= norm;
  return out;
}

/**
 * Command. Builds the extra voices around the audio.js envelopes.
 *
 * @param {{perc: Function, gate: Function}} E - audio.js envelope functions
 * @returns {{fm: Function, pluck: Function, blips: Function, ratchet: Function, cachedRun: Function, playBuffer: Function}}
 */
export function makePrims({perc, gate, tone, grains}) {
  /** Command. Applies a perc or gate envelope by the same rule as audio.js. Returns the end time. */
  const env = (param, t, o) => (o.len !== undefined ? gate(param, t, o.g ?? 0.3, o.a ?? 0.01, o.len, o.r ?? Math.min(0.1, o.len * 0.4)) : perc(param, t, o.g ?? 0.3, o.a ?? 0.003, o.d ?? 0.3));

  /**
   * Command. Two-operator FM voice: carrier sin(2 pi fc t + I(t) sin(2 pi fm t)). A non-integer ratio gives metal, an integer glass.
   * The index glides from `index` to `index1` over the sound, so the spectrum collapses as the sound dies (Chowning's bell).
   *
   * @param {object} o - {f (carrier Hz), ratio (fm / fc), index, index1 (end, default 0.05), f1 (carrier glide target), glide (s),
   *   crackle (s between random index jumps, 0 = none), type, at, a, d|len, g, filt: [type, f, q], to}
   */
  function fm(v, o) {
    const {ctx} = v.k, t = v.t + (o.at || 0), p = v.pitch;
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain();
    const end = env(g.gain, t, o), dur = end - t, fm0 = o.f * p * o.ratio;
    car.type = o.type || "sine";
    car.frequency.setValueAtTime(o.f * p, t); mod.frequency.setValueAtTime(fm0, t);
    if (o.f1) {
      car.frequency.exponentialRampToValueAtTime(o.f1 * p, t + (o.glide ?? dur));
      mod.frequency.exponentialRampToValueAtTime(o.f1 * p * o.ratio, t + (o.glide ?? dur));
    }
    const i0 = fm0 * o.index, i1 = Math.max(fm0 * (o.index1 ?? 0.05), 0.01);
    depth.gain.setValueAtTime(i0, t);
    if (o.crackle) for (let s = o.crackle; s < dur; s += o.crackle * (0.5 + v.rand())) depth.gain.setValueAtTime(Math.max(i0 * (1 - s / dur) * (0.2 + 1.6 * v.rand()), 0.01), t + s);
    else depth.gain.exponentialRampToValueAtTime(i1, end);
    mod.connect(depth); depth.connect(car.frequency);
    let node = car;
    if (o.filt) { const f = ctx.createBiquadFilter(); f.type = o.filt[0]; f.frequency.value = o.filt[1] * p; f.Q.value = o.filt[2] ?? 1; car.connect(f); node = f; }
    node.connect(g); g.connect(o.to || v.out);
    for (const osc of [car, mod]) { osc.start(t); osc.stop(end + 0.02); }
    v.end = Math.max(v.end, end);
  }

  /**
   * Command. A plucked string (Karplus-Strong), rendered once per quarter-tone into a few buffers and played with playbackRate.
   *
   * @param {object} o - {f (Hz), ring (s, length of the buffer), rho (0.97..0.9995, higher rings longer), pos (0..1), bright (0..1), g, at}
   */
  function pluck(v, o) {
    const {ctx} = v.k, t = v.t + (o.at || 0), f = o.f * v.pitch, sr = ctx.sampleRate, ring = o.ring ?? 1.2;
    const bin = Math.round(12 * Math.log2(f / 440) * KS_BINS_PER_SEMITONE), fBin = 440 * 2 ** (bin / 12 / KS_BINS_PER_SEMITONE);
    const key = `${sr}:${bin}:${o.rho ?? 0.996}:${o.pos ?? 0.3}:${o.bright ?? 0.6}:${ring}`;
    let list = KS_STORE.get(key);
    if (!list) KS_STORE.set(key, list = []);
    if (list.length < KS_VARIANTS) {
      const samples = ksSamples(fBin, sr, ring, {rho: o.rho ?? 0.996, pos: o.pos ?? 0.3, bright: o.bright ?? 0.6, rand: v.rand});
      const fade = Math.min(END_FADE * 8, samples.length);
      for (let i = 0; i < fade; i++) samples[samples.length - 1 - i] *= i / fade;
      const buf = ctx.createBuffer(1, samples.length, sr);
      buf.copyToChannel(samples, 0);
      list.push(buf);
    }
    const n = Math.max(2, Math.floor(sr / fBin)), real = sr / (n + 0.5); // true frequency of the delay line
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = list[pickRound(key, list.length, v.rand)];
    src.playbackRate.value = f / real;
    g.gain.value = o.g ?? 0.3;
    src.connect(g); g.connect(o.to || v.out);
    const dur = src.buffer.duration / src.playbackRate.value;
    src.start(t); src.stop(t + dur + 0.02);
    v.end = Math.max(v.end, t + dur);
  }

  /**
   * Command. Bubbles and drops: short sine blips that rise in pitch (the sound of a bubble or a drop landing in water).
   *
   * @param {object} o - {n, f (centre Hz), spreadF (0..1 random spread), span (s over which they occur), rise (end/start ratio), d, g, at, decel}
   */
  function blips(v, o) {
    const n = o.n ?? 4;
    for (let i = 0; i < n; i++) {
      const u = o.decel ? ((i + v.rand() * 0.7) / n) ** 1.5 : (i + v.rand() * 0.8) / n, f = o.f * (1 + (v.rand() * 2 - 1) * (o.spreadF ?? 0.4));
      tone(v, {f, f1: f * (o.rise ?? 1.8), glide: 0.045, at: (o.at || 0) + u * (o.span ?? 0.3), a: 0.003, d: o.d ?? 0.07, g: (o.g ?? 0.15) * (0.5 + 0.5 * v.rand())});
    }
  }

  /**
   * Command. A ratchet: a train of noise ticks whose gaps grow or shrink (chain rattle, gear tick, slowing winch).
   *
   * @param {object} o - {n, first (first gap s), ratio (gap factor), f, q, type, gd, g, jit, at}
   */
  function ratchet(v, o) {
    const times = ratchetTimes(o.n, o.first, o.ratio).map(x => x + v.rand() * (o.wobble ?? 0.004));
    grains(v, {times, f: o.f, q: o.q ?? 3, type: o.type, gd: o.gd ?? 0.012, g: o.g ?? 0.3, jit: o.jit ?? 0.15, at: o.at});
  }

  /**
   * Command. Plays a rendered buffer into the voice.
   *
   * @param {{buffer: AudioBuffer, rate?: number, g?: number, at?: number}} o
   */
  function playBuffer(v, {buffer, rate = 1, g = 1, at = 0}) {
    const {ctx} = v.k, t = v.t + at, src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffer; src.playbackRate.value = rate; gain.gain.value = g;
    src.connect(gain); gain.connect(v.out);
    const dur = buffer.duration / rate;
    src.start(t); src.stop(t + dur + 0.02);
    v.end = Math.max(v.end, t + dur);
  }

  /** Command. Renders one more variant of a cached effect offline, then schedules the next until `variants` exist. */
  async function renderVariant(name, v0, st, seconds, variants, build) {
    const sr = v0.k.ctx.sampleRate, off = new OfflineAudioContext(1, Math.ceil(seconds * sr), sr), head = off.createGain();
    head.connect(off.destination);
    const {rand} = v0;
    const ov = {k: {ctx: off, rand, noise: v0.k.noise, pulse: pulseFor(off)}, out: head, t: 0, pitch: 1, end: 0, lowpass: 0, rand, o: {}, r: (lo, hi) => lo + rand() * (hi - lo), pick: list => list[Math.floor(rand() * list.length)]};
    build(ov);
    const rendered = await off.startRendering(), data = rendered.getChannelData(0);
    let last = data.length - 1;
    while (last > 0 && Math.abs(data[last]) < SILENT) last--;
    const len = Math.min(data.length, last + 1 + END_FADE), buf = v0.k.ctx.createBuffer(1, len, sr), out = buf.getChannelData(0);
    out.set(data.subarray(0, len));
    for (let i = 0; i < END_FADE && i < len; i++) out[len - 1 - i] *= i / END_FADE;
    st.buffers.push(buf);
    st.busy = false;
    if (st.buffers.length < variants) setTimeout(() => { st.busy = true; renderVariant(name, v0, st, seconds, variants, build); }, RENDER_PAUSE * 1000);
  }

  /**
   * Command. Wraps a heavy effect: the first plays run live and start a background render of `variants` versions (OfflineAudioContext);
   * later plays pick one of the rendered buffers (never the same twice in a row) with a random playback rate and level. The cached
   * effect must depend on nothing but `pitch` and `volume` (it reads no options); `post(v)` runs live either way (filters, delays).
   *
   * @param {string} name - cache key
   * @param {{seconds: number, variants?: number, build: (v: object) => void, post?: (v: object) => void}} spec - seconds: upper bound of the length
   * @returns {(v: object) => void} the `run` function for `sfx(name, run, ...)`
   */
  function cachedRun(name, {seconds, variants = 4, build, post}) {
    const st = {buffers: [], busy: false};
    STORE.set(name, st);
    return v => {
      post?.(v);
      if (!canCache(v.k.ctx)) return build(v);
      if (!st.busy && st.buffers.length < variants && st.buffers.length === 0) { st.busy = true; renderVariant(name, v, st, seconds, variants, build); }
      if (!st.buffers.length) return build(v);
      const buffer = st.buffers[pickRound(`cache:${name}`, st.buffers.length, v.rand)];
      return playBuffer(v, {buffer, rate: v.pitch * (0.96 + 0.08 * v.rand()), g: 0.9 + 0.2 * v.rand()});
    };
  }

  return {fm, pluck, blips, ratchet, cachedRun, playBuffer};
}

/**
 * Query. How many variants of each cached effect are rendered so far (for the dev page and the report).
 *
 * @returns {Object<string, number>}
 */
export const cacheStatus = () => Object.fromEntries([...STORE].map(([k, st]) => [k, st.buffers.length]));
