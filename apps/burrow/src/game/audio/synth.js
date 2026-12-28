/**
 * Synth building blocks shared by the sound effects and the music: noise buffers, envelopes, oscillator and noise layers, and the small
 * layer-spec helpers (`O`, `N`, `seq`, `rep`) that the recipe tables are written with.
 * The AudioContext is always passed in (`ctx`), never imported, so tests can pass a fake one. Nothing here touches the DOM at import time.
 *
 * A "voice" is `{ctx, out, t, rate, nodes, end}`: where the sound goes (`out`), when it starts (`t`, seconds on the context clock), a pitch
 * multiplier (`rate`), and the nodes it made (so it can be cut short and disconnected later). Every source a voice starts also gets a stop time.
 */

export const FLOOR = 0.0001;  // exponential ramps cannot start or end at 0 (Web Audio spec), so silence is this small gain
const STOP_PAD = 0.05;  // seconds a source runs past its envelope end, so the tail is never clipped
const NOISE_SECONDS = 2;  // length of the shared noise buffers; sources loop them, so any sound length works
const MIDI_A4 = 69, HZ_A4 = 440, SEMITONES = 12;
const BROWN_LEAK = 0.02, BROWN_GAIN = 3.5;  // brown noise: leaky integrator of white noise, scaled back up to a usable level
const NOISE_CACHE = new WeakMap();  // ctx -> {white, brown}; one pair of buffers per context

/**
 * Pure function. MIDI note number to frequency in Hz (A4 = 69 = 440 Hz).
 * @example midiToHz(69) // 440
 * @example midiToHz(60) // 261.6255653005986
 */
export const midiToHz = m => HZ_A4 * 2 ** ((m - MIDI_A4) / SEMITONES);

/**
 * Query (reads and fills a per-context cache). The shared white and brown noise buffers of a context.
 * @param {AudioContext} ctx
 * @returns {{white: AudioBuffer, brown: AudioBuffer}} mono buffers, NOISE_SECONDS long
 */
export function noiseBuffers(ctx) {
  if (NOISE_CACHE.has(ctx)) return NOISE_CACHE.get(ctx);
  const length = Math.floor(ctx.sampleRate * NOISE_SECONDS);
  const white = ctx.createBuffer(1, length, ctx.sampleRate), brown = ctx.createBuffer(1, length, ctx.sampleRate);
  const w = white.getChannelData(0), b = brown.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    w[i] = Math.random() * 2 - 1;
    last = (last + BROWN_LEAK * w[i]) / (1 + BROWN_LEAK);
    b[i] = last * BROWN_GAIN;
  }
  const pair = {white, brown};
  NOISE_CACHE.set(ctx, pair);
  return pair;
}

/** Command. Start a voice: `out` is the node it plays into, `t` its start time, `rate` a pitch multiplier. Returns the voice object. */
export const createVoice = (ctx, out, t, rate = 1) => ({ctx, out, t, rate, nodes: [], sources: [], end: t});

/** Command. Remember a started source (and its helper nodes) on the voice and push the voice end time out to `stopAt`. */
function register(v, source, extra, stopAt) {
  v.nodes.push(source, ...extra);
  v.sources.push(source);
  v.end = Math.max(v.end, stopAt);
}

/**
 * Command. Percussive gain envelope on an AudioParam: silence, linear rise to `peak`, exponential fall to silence.
 * @returns {number} time the envelope ends
 */
export function perc(param, t, peak, attack, decay) {
  param.setValueAtTime(FLOOR, t);
  param.linearRampToValueAtTime(Math.max(peak, FLOOR), t + attack);
  param.exponentialRampToValueAtTime(FLOOR, t + attack + decay);
  return t + attack + decay;
}

/**
 * Command. Held gain envelope: rise to `peak`, hold for `hold` seconds, fall over `release`. For pads and drones.
 * @returns {number} time the envelope ends
 */
export function swell(param, t, peak, attack, hold, release) {
  param.setValueAtTime(FLOOR, t);
  param.linearRampToValueAtTime(Math.max(peak, FLOOR), t + attack);
  param.setValueAtTime(Math.max(peak, FLOOR), t + attack + hold);
  param.exponentialRampToValueAtTime(FLOOR, t + attack + hold + release);
  return t + attack + hold + release;
}

/**
 * Command. Put a biquad filter in front of `node` per spec; returns the node that now feeds the chain (the filter, or `node` when no spec).
 * @param {{type: string, freq: number, to?: number, q?: number}} [spec] `to` glides the cutoff over `dur` seconds
 */
function addFilter(v, spec, t, dur, source) {
  if (!spec) return {head: source, made: []};
  const f = v.ctx.createBiquadFilter();
  f.type = spec.type;
  f.frequency.setValueAtTime(spec.freq * v.rate, t);
  if (spec.to) f.frequency.exponentialRampToValueAtTime(spec.to * v.rate, t + dur);
  f.Q.value = spec.q ?? 1;
  source.connect(f);
  return {head: f, made: [f]};
}

/**
 * Command. One oscillator layer with a gain envelope (and optional filter, glide, vibrato) into the voice output.
 * @param {object} v voice
 * @param {object} o {type: "sine"|"triangle"|"sawtooth"|"square", freq Hz, to Hz (glide target), glide seconds (default dur), dur seconds of decay (or hold when env is "swell"),
 *   gain, attack s, release s (swell only), env "perc"|"swell", at s offset from voice start, detune cents, filter {type, freq, to, q}, vibrato {hz, depth Hz}}
 * @returns {{osc: OscillatorNode, gain: GainNode}} so callers can add an LFO to the gain or frequency
 */
export function osc(v, o) {
  const {ctx} = v, t = v.t + (o.at ?? 0), dur = o.dur, attack = o.attack ?? 0.003;
  const source = ctx.createOscillator(), g = ctx.createGain();
  source.type = o.type ?? "sine";
  const nyquist = ctx.sampleRate / 2;  // WebAudio's nominal range ends here; higher values only produce console warnings (bell partials of high notes)
  source.frequency.setValueAtTime(Math.min(o.freq * v.rate, nyquist), t);
  if (o.to) source.frequency.exponentialRampToValueAtTime(Math.min(o.to * v.rate, nyquist), t + (o.glide ?? dur));
  if (o.detune) source.detune.value = o.detune;
  const envEnd = o.env === "swell" ? swell(g.gain, t, o.gain ?? 0.3, attack, dur, o.release ?? 0.3) : perc(g.gain, t, o.gain ?? 0.3, attack, dur);
  const {head, made} = addFilter(v, o.filter, t, dur, source);
  head.connect(g);
  g.connect(v.out);
  const stopAt = envEnd + STOP_PAD;
  source.start(t); source.stop(stopAt);
  register(v, source, [g, ...made], stopAt);
  if (o.vibrato) lfo(v, source.frequency, {hz: o.vibrato.hz, depth: o.vibrato.depth, from: t, until: stopAt});
  return {osc: source, gain: g};
}

/**
 * Command. One filtered noise layer with a gain envelope into the voice output.
 * @param {object} v voice
 * @param {object} o {dur, gain, attack, at, color "white"|"brown", filter: {type, freq, to, q}} (the filter fields may also sit directly on `o` as type, freq, to, q)
 */
export function noise(v, o) {
  const {ctx} = v, t = v.t + (o.at ?? 0), attack = o.attack ?? 0.002;
  const source = ctx.createBufferSource(), g = ctx.createGain();
  source.buffer = noiseBuffers(ctx)[o.color ?? "white"];
  source.loop = true;
  const envEnd = perc(g.gain, t, o.gain ?? 0.3, attack, o.dur);
  const spec = o.filter ?? (o.type ? {type: o.type, freq: o.freq, to: o.to, q: o.q} : null);
  const {head, made} = addFilter(v, spec, t, o.dur, source);
  head.connect(g);
  g.connect(v.out);
  const stopAt = envEnd + STOP_PAD;
  source.start(t); source.stop(stopAt);
  register(v, source, [g, ...made], stopAt);
}

/**
 * Command. Low frequency oscillator added onto an AudioParam (tremolo on a gain, vibrato on a frequency) for a time window.
 * @param {object} v voice
 * @param {AudioParam} param
 * @param {{hz: number, depth: number, from: number, until: number}} o `depth` is in the param's own unit
 */
export function lfo(v, param, {hz, depth, from, until}) {
  const source = v.ctx.createOscillator(), g = v.ctx.createGain();
  source.frequency.value = hz;
  g.gain.value = depth * v.rate;
  source.connect(g);
  g.connect(param);
  source.start(from); source.stop(until);
  register(v, source, [g], until);
}

/** Pure function. Layer spec for an oscillator layer (see `osc`). @example O({freq: 440, dur: 0.1}) // {k: "osc", freq: 440, dur: 0.1} */
export const O = o => ({k: "osc", ...o});

/** Pure function. Layer spec for a noise layer (see `noise`). @example N({dur: 0.1, type: "lowpass", freq: 800}).k // "noise" */
export const N = o => ({k: "noise", ...o});

/**
 * Pure function. A run of oscillator layers, one per frequency, `gap` seconds apart (arpeggios, chimes, melodic stings).
 * @example seq([440, 550], 0.1, {dur: 0.2}) // [{k: "osc", freq: 440, at: 0, dur: 0.2}, {k: "osc", freq: 550, at: 0.1, dur: 0.2}]
 */
export const seq = (freqs, gap, common) => freqs.map((freq, i) => O({freq, at: i * gap, ...common}));

/**
 * Pure function. `n` copies of a layer group, `gap` seconds apart (ratchets, footsteps, crackle). `make(i, at)` returns one layer or a list.
 * @example rep(3, 0.1, (i, at) => N({dur: 0.02, at})).map(l => l.at) // [0, 0.1, 0.2]
 */
export const rep = (n, gap, make) => Array.from({length: n}, (_, i) => make(i, i * gap)).flat();

/**
 * Pure function. Inharmonic bell: the fundamental plus partials at fixed ratios, each quieter and shorter than the last.
 * @example bell(1000, {dur: 0.3, gain: 0.2}).map(l => l.freq) // [1000, 2760, 5400]
 */
export const bell = (freq, {dur, gain, at = 0}) => BELL_PARTIALS.map(([ratio, level, life]) => O({freq: freq * ratio, dur: dur * life, gain: gain * level, at}));
const BELL_PARTIALS = [[1, 1, 1], [2.76, 0.5, 0.6], [5.4, 0.25, 0.3]];  // [frequency ratio, level, life share]; ratios of a struck metal bar

/** Command. Play a list (nested lists allowed) of layer specs into the voice. */
export function play(v, layers) {
  for (const l of layers.flat(Infinity)) {
    if (l.k === "osc") osc(v, l);
    else if (l.k === "noise") noise(v, l);
    else throw new Error(`unknown layer kind: ${l.k}`);
  }
}

/** Command. Cut a voice short: fade its output in `fade` seconds, stop every source, so the CPU is freed now. Used when a voice is dropped. */
export function cutVoice(v, now, fade = 0.02) {
  v.out.gain.cancelScheduledValues(now);
  v.out.gain.setValueAtTime(v.out.gain.value, now);
  v.out.gain.linearRampToValueAtTime(0, now + fade);
  for (const s of v.sources) s.stop(now + fade);
  v.end = now + fade;
}
