/* Penguin Platformer audio: the single AudioContext, the bus graph, chip-style synthesis primitives and every sound effect.
   Everything is synthesized at runtime (no samples). Every synthesis function takes a context and a destination node, so the
   same code plays live and renders into an OfflineAudioContext (the dev bench uses that to verify levels).

   Graph: music bus ─┐
                     ├─ master gain ─ compressor ─ soft clipper ─ destination
          sfx bus ───┘                                                          */

const BUS_DEFAULTS = {master: 0.8, music: 0.7, sfx: 0.9};  // music sits under the effects so they cut through (measured on the bench)
const LIMITER = {threshold: -8, knee: 4, ratio: 16, attack: 0.002, release: 0.15};  // dB, dB, :1, s, s
const CLIP_HEADROOM = 2;  // the soft clipper's curve covers input up to ±2.0; only beyond that is it a hard clamp
const CLIP_KNEE = 0.75;  // signal below this passes the clipper untouched
const CLIP_CEILING = 0.98;  // the clipper's output never exceeds this, so nothing reaches the 1.0 digital limit
const CLIP_CURVE_POINTS = 4096;
const PULSE_HARMONICS = 64;  // enough partials that a pulse at bass pitches still sounds square
const TRI_STEPS = 32;  // the classic chip triangle is a 32-step staircase (4-bit), which gives it its buzzy edge
const TRI_SAMPLES = 2048;  // resolution used to take the staircase's Fourier series
const NOISE_SECONDS = 2;  // looped white noise buffer: long enough that the loop point is inaudible
const METAL_PERIOD = 93;  // samples in the short looped noise: a metallic, pitched hiss like the chip's "short" noise mode
const MIN_RAMP = 0.002;  // s; the shortest attack/release that does not click
const A4_HZ = 440;
const A4_MIDI = 69;

let state = null;  // {ctx, master, music, sfx} once initAudio has run
let muted = false;
const volumes = {...BUS_DEFAULTS};
const initListeners = [];
const cache = new WeakMap();  // context -> {waves, noise}: periodic waves and noise buffers belong to one context

/* ───────────────────────────── context and buses ───────────────────────────── */

/**
 * Command. Creates the single AudioContext and bus graph on the first call (call it from a user gesture), resumes it if
 * the browser suspended it, and runs onAudioInit listeners once. Idempotent.
 *
 * @returns {AudioContext}
 */
export function initAudio() {
  if (!state) {
    const ctx = new AudioContext();
    state = {ctx, ...buildOutputChain(ctx, ctx.destination)};
    for (const fn of initListeners.splice(0)) fn(ctx);
  }
  if (state.ctx.state === "suspended") state.ctx.resume();
  return state.ctx;
}

/**
 * Command. Registers fn(ctx) to run once the context exists (immediately if it already does). Music uses this to start a
 * track that was requested before the first user gesture.
 *
 * @param {function(AudioContext): void} fn
 */
export function onAudioInit(fn) {
  if (state) fn(state.ctx);
  else initListeners.push(fn);
}

/** Query. The AudioContext, or null before initAudio. */
export function audioContext() { return state?.ctx ?? null; }

/** Query. The music bus input node, or null before initAudio. */
export function musicBus() { return state?.music ?? null; }

/** Query. The sound-effect bus input node, or null before initAudio. */
export function sfxBus() { return state?.sfx ?? null; }

/**
 * Command. Builds music bus + sfx bus -> master -> compressor -> soft clipper -> destination in ctx (live or offline),
 * using the current volumes and mute state.
 *
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} destination
 * @returns {{master: GainNode, music: GainNode, sfx: GainNode}}
 */
export function buildOutputChain(ctx, destination) {
  const compressor = ctx.createDynamicsCompressor();
  for (const [key, value] of Object.entries(LIMITER)) compressor[key].value = value;
  const preClip = gainNode(ctx, 1 / CLIP_HEADROOM);
  const clipper = ctx.createWaveShaper();
  clipper.curve = softClipCurve(CLIP_CURVE_POINTS, CLIP_HEADROOM, CLIP_KNEE, CLIP_CEILING);
  const master = gainNode(ctx, muted ? 0 : volumes.master);
  const music = gainNode(ctx, volumes.music);
  const sfx = gainNode(ctx, volumes.sfx);
  music.connect(master);
  sfx.connect(master);
  master.connect(compressor).connect(preClip).connect(clipper).connect(destination);
  return {master, music, sfx};
}

/**
 * Command. Sets a bus volume (0..1); remembered before initAudio and applied when the graph is built.
 *
 * @param {"master"|"music"|"sfx"} bus
 * @param {number} value
 */
export function setVolume(bus, value) {
  if (!(bus in volumes)) throw new Error(`Unknown audio bus "${bus}"`);
  volumes[bus] = value;
  if (state && !(bus === "master" && muted)) rampTo(state[bus].gain, value);
}

/** Query. The volume (0..1) of "master", "music" or "sfx". */
export function getVolume(bus) {
  if (!(bus in volumes)) throw new Error(`Unknown audio bus "${bus}"`);
  return volumes[bus];
}

/** Command. Mutes or unmutes everything (the master volume is kept). */
export function setMuted(value) {
  muted = Boolean(value);
  if (state) rampTo(state.master.gain, muted ? 0 : volumes.master);
}

/** Query. Whether audio is muted. */
export function isMuted() { return muted; }

/** Command. Glides an AudioParam to value in a few ms, so volume changes never click. */
function rampTo(param, value) {
  const now = state.ctx.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + 4 * MIN_RAMP);
}

/** Command. Creates a GainNode in ctx with the given gain. */
export function gainNode(ctx, gain) {
  const node = ctx.createGain();
  node.gain.value = gain;
  return node;
}

/* ───────────────────────────── pure helpers ───────────────────────────── */

/**
 * Pure function. Soft-clip transfer curve for a WaveShaper whose input was scaled by 1/headroom: identity below knee,
 * then a tanh shoulder that approaches ceiling, so the output can never exceed ceiling.
 *
 * @param {number} points - curve length
 * @param {number} headroom - signal level that maps to the curve's end
 * @param {number} knee - level below which the curve is the identity
 * @param {number} ceiling - the output limit
 * @returns {Float32Array}
 *
 * @example softClipCurve(5, 2, 0.75, 0.98) // [-0.98, -0.933, 0, 0.933, 0.98] (input -2, -1, 0, 1, 2)
 */
export function softClipCurve(points, headroom, knee, ceiling) {
  const curve = new Float32Array(points);
  const room = ceiling - knee;
  for (let i = 0; i < points; i++) {
    const x = headroom * (2 * i / (points - 1) - 1);
    const mag = Math.abs(x);
    curve[i] = Math.sign(x) * (mag <= knee ? mag : knee + room * Math.tanh((mag - knee) / room));
  }
  return curve;
}

/**
 * Pure function. Cosine-series coefficients of a pulse wave with the given duty cycle (fraction of the period high).
 *
 * @param {number} duty - 0..1 (0.125, 0.25, 0.5 are the classic chip duties)
 * @param {number} harmonics
 * @returns {{real: Float32Array, imag: Float32Array}}
 *
 * @example pulseCoefficients(0.5, 3).real // [0, 0.6366, 0, -0.2122]: a square wave has only odd harmonics
 */
export function pulseCoefficients(duty, harmonics) {
  const real = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) real[n] = 2 / (n * Math.PI) * Math.sin(n * Math.PI * duty);
  return {real, imag: new Float32Array(harmonics + 1)};
}

/**
 * Pure function. Fourier-series coefficients of the chip's 32-step staircase triangle (levels 15..0..15), found by sampling
 * one period and projecting onto each harmonic.
 *
 * @param {number} harmonics
 * @returns {{real: Float32Array, imag: Float32Array}}
 *
 * @example steppedTriangleCoefficients(3).real[1] // ≈ 0.862: almost all energy in the fundamental, like a triangle
 */
export function steppedTriangleCoefficients(harmonics) {
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  const half = TRI_STEPS / 2;
  for (let i = 0; i < TRI_SAMPLES; i++) {
    const step = Math.floor(i * TRI_STEPS / TRI_SAMPLES);
    const level = step < half ? half - 1 - step : step - half;  // 15 down to 0, then 0 up to 15
    const value = level / (half - 1) * 2 - 1;
    const phase = 2 * Math.PI * i / TRI_SAMPLES;
    for (let n = 1; n <= harmonics; n++) {
      real[n] += value * Math.cos(n * phase) * 2 / TRI_SAMPLES;
      imag[n] += value * Math.sin(n * phase) * 2 / TRI_SAMPLES;
    }
  }
  return {real, imag};
}

/**
 * Pure function. Frequency in Hz of a MIDI note number.
 *
 * @example midiToHz(69) // 440
 * @example midiToHz(81) // 880
 */
export function midiToHz(midi) { return A4_HZ * 2 ** ((midi - A4_MIDI) / 12); }

const NOTE_OFFSETS = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11};

/**
 * Pure function. MIDI number of a note name like "C4", "F#5" or "Bb3" (C4 = 60).
 *
 * @example noteToMidi("C4") // 60
 * @example noteToMidi("F#5") // 78
 * @example noteToMidi("Bb3") // 58
 */
export function noteToMidi(name) {
  const match = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!match) throw new Error(`Bad note name "${name}"`);
  const accidental = {"#": 1, b: -1, "": 0}[match[2]];
  return 12 * (Number(match[3]) + 1) + NOTE_OFFSETS[match[1]] + accidental;
}

/**
 * Pure function. Hz of a note name, or a number passed through.
 *
 * @example hz("A4") // 440
 * @example hz(523.25) // 523.25
 */
export function hz(note) { return typeof note === "number" ? note : midiToHz(noteToMidi(note)); }

/* ───────────────────────────── synthesis primitives ─────────────────────────────
   A "voice context" v = {ctx, out, t, p, sources?}: where to connect, the start time, a pitch multiplier, and an
   optional array that collects every started source (the music sequencer cancels them on pause). */

/** Query (cached per context). Periodic waves and noise buffers for ctx, built on first use. */
function bank(ctx) {
  let entry = cache.get(ctx);
  if (entry) return entry;
  const wave = ({real, imag}) => ctx.createPeriodicWave(real, imag);
  entry = {
    waves: {
      pulse12: wave(pulseCoefficients(0.125, PULSE_HARMONICS)),
      pulse25: wave(pulseCoefficients(0.25, PULSE_HARMONICS)),
      pulse50: wave(pulseCoefficients(0.5, PULSE_HARMONICS)),
      tri: wave(steppedTriangleCoefficients(PULSE_HARMONICS)),
    },
    noise: {white: noiseBuffer(ctx, Math.round(NOISE_SECONDS * ctx.sampleRate)), metal: noiseBuffer(ctx, METAL_PERIOD)},
  };
  cache.set(ctx, entry);
  return entry;
}

/** Near-pure function (uses Math.random; fresh buffer). A mono buffer of white noise in -1..1. */
function noiseBuffer(ctx, length) {
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/**
 * Command. Schedules a linear attack-decay-sustain-release envelope on a gain param.
 *
 * @param {AudioParam} param
 * @param {number} t - start time
 * @param {number} gate - seconds the note is held
 * @param {{vol: number, attack: number, decay: number, sustain: number, release: number}} e - sustain is a fraction of vol
 * @returns {number} the time the envelope reaches zero
 */
function envelope(param, t, gate, {vol, attack, decay, sustain, release}) {
  const a = Math.max(attack, MIN_RAMP);
  const r = Math.max(release, MIN_RAMP);
  const held = vol * sustain;
  param.setValueAtTime(0, t);
  if (gate <= a) param.linearRampToValueAtTime(vol * gate / a, t + gate);
  else {
    param.linearRampToValueAtTime(vol, t + a);
    if (gate < a + decay) param.linearRampToValueAtTime(vol + (held - vol) * (gate - a) / decay, t + gate);
    else {
      param.linearRampToValueAtTime(held, t + a + decay);
      param.setValueAtTime(held, t + gate);
    }
  }
  param.linearRampToValueAtTime(0, t + gate + r);
  return t + gate + r;
}

/** Command. Starts and stops a source node and records {node, start, stop} in v.sources (if present). */
function run(v, node, start, stop) {
  node.start(start);
  node.stop(stop);
  v.sources?.push({node, start, stop});
  return node;
}

/**
 * Command. Plays one oscillator note.
 *
 * @param {object} v - voice context {ctx, out, t, p}
 * @param {object} o - {wave: "pulse12"|"pulse25"|"pulse50"|"tri"|"triangle"|"sine"|"square"|"sawtooth", f: Hz or note,
 *   to?: end Hz (exponential sweep over glide, default dur), arp?: Hz/notes cycled every arpStep s (chip "chords"),
 *   at = 0 (offset s), dur (gate s), vol = 0.5, attack, decay = dur, sustain = 0, release, vib?: {rate, cents, delay}}
 * @returns {number} end time
 */
export function tone(v, o) {
  const {ctx, p = 1} = v;
  const t = v.t + (o.at ?? 0);
  const osc = ctx.createOscillator();
  const waves = bank(ctx).waves;
  if (waves[o.wave]) osc.setPeriodicWave(waves[o.wave]);
  else osc.type = o.wave;
  const f = o.arp ? o.arp.map(n => hz(n) * p) : [hz(o.f) * p];
  osc.frequency.setValueAtTime(f[0], t);
  if (o.arp) for (let i = 1, s = t + o.arpStep; s < t + o.dur; i++, s += o.arpStep) osc.frequency.setValueAtTime(f[i % f.length], s);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(hz(o.to) * p, t + (o.glide ?? o.dur));
  const amp = ctx.createGain();
  const end = envelope(amp.gain, t, o.dur, {vol: o.vol ?? 0.5, attack: o.attack ?? MIN_RAMP, decay: o.decay ?? o.dur, sustain: o.sustain ?? 0, release: o.release ?? MIN_RAMP});
  if (o.vib) vibrato(v, osc.detune, t, end, o.vib);
  osc.connect(amp).connect(o.dest ?? v.out);
  run(v, osc, t, end);
  return end;
}

/** Command. Wobbles a detune param with a sine LFO ({rate Hz, cents depth, delay s before it fades in}). */
function vibrato(v, detune, t, end, {rate, cents, delay = 0}) {
  const lfo = v.ctx.createOscillator();
  lfo.frequency.value = rate;
  const depth = v.ctx.createGain();
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(cents, t + Math.max(delay, MIN_RAMP));
  lfo.connect(depth).connect(detune);
  run(v, lfo, t, end);
}

/**
 * Command. Plays filtered noise.
 *
 * @param {object} v - voice context
 * @param {object} o - {type: "white"|"metal" = "white", filter: BiquadFilterType = "lowpass", f: cutoff Hz, to?: end Hz,
 *   q = 1, rate = 1 (playback rate: lower is grittier), at, dur, vol, attack, decay, sustain, release}
 * @returns {number} end time
 */
export function noise(v, o) {
  const {ctx, p = 1} = v;
  const t = v.t + (o.at ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = bank(ctx).noise[o.type ?? "white"];
  src.loop = true;
  src.playbackRate.value = (o.rate ?? 1) * p;
  const filter = ctx.createBiquadFilter();
  filter.type = o.filter ?? "lowpass";
  filter.Q.value = o.q ?? 1;
  filter.frequency.setValueAtTime(o.f * p, t);
  if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to * p, t + (o.glide ?? o.dur));
  const amp = ctx.createGain();
  const end = envelope(amp.gain, t, o.dur, {vol: o.vol ?? 0.5, attack: o.attack ?? MIN_RAMP, decay: o.decay ?? o.dur, sustain: o.sustain ?? 0, release: o.release ?? MIN_RAMP});
  src.connect(filter).connect(amp).connect(o.dest ?? v.out);
  run(v, src, t, end);
  return end;
}

/**
 * Command. Plays notes one after another, each `step` s apart, with tone options o (the last lasts o.last s if given).
 *
 * @returns {number} end time of the last note
 */
function notes(v, list, step, o) {
  let end = v.t;
  list.forEach((note, i) => {
    const last = i === list.length - 1;
    end = Math.max(end, tone(v, {...o, f: note, at: (o.at ?? 0) + i * step, dur: last && o.last ? o.last : (o.dur ?? step)}));
  });
  return end;
}

/* ───────────────────────────── sound effects ─────────────────────────────
   Sound-design values below were tuned by ear on the dev bench and levelled by measurement (each effect's loudest 50 ms
   RMS lands within a few dB of the others): `level` scales the whole effect, the per-layer `vol`s set its internal mix.
   Each play(v) returns its end time. */

const SFX = {
  jump: {level: 0.9, play: v => tone(v, {wave: "pulse25", f: 240, to: 660, glide: 0.12, dur: 0.15, vol: 0.5})},
  bigjump: {level: 0.85, play: v => Math.max(
    tone(v, {wave: "pulse25", f: 180, to: 840, glide: 0.2, dur: 0.24, vol: 0.45}),
    tone(v, {wave: "tri", f: 90, to: 420, glide: 0.2, dur: 0.24, vol: 0.4}))},
  doublejump: {level: 0.9, play: v => Math.max(
    tone(v, {wave: "pulse12", f: 520, to: 1240, glide: 0.09, dur: 0.1, vol: 0.4}),
    tone(v, {wave: "pulse12", f: 700, to: 1600, glide: 0.08, at: 0.07, dur: 0.12, vol: 0.35}),
    noise(v, {filter: "bandpass", f: 1800, to: 4200, dur: 0.15, vol: 0.4, q: 2}))},
  coin: {level: 0.6, play: v => Math.max(
    tone(v, {wave: "pulse25", f: "E6", dur: 0.055, vol: 0.4, sustain: 0.9}),
    tone(v, {wave: "pulse25", f: "B6", at: 0.055, dur: 0.2, vol: 0.4}),
    tone(v, {wave: "tri", f: "B6", at: 0.055, dur: 0.16, vol: 0.3}))},
  stomp: {level: 0.85, play: v => Math.max(
    tone(v, {wave: "pulse50", f: 520, to: 130, glide: 0.09, dur: 0.1, vol: 0.4}),
    tone(v, {wave: "tri", f: 160, to: 60, dur: 0.11, vol: 0.6}),
    noise(v, {f: 1200, to: 200, dur: 0.08, vol: 0.5}))},
  bump: {level: 1.1, play: v => Math.max(
    tone(v, {wave: "tri", f: 190, to: 90, dur: 0.09, vol: 0.7}),
    tone(v, {wave: "pulse50", f: 140, to: 110, dur: 0.06, vol: 0.3}))},
  break: {level: 0.9, play: v => Math.max(
    noise(v, {f: 5000, to: 400, dur: 0.25, vol: 0.6}),
    noise(v, {f: 3000, to: 300, at: 0.04, dur: 0.18, vol: 0.4}),
    noise(v, {filter: "bandpass", f: 2000, to: 500, at: 0.09, dur: 0.15, vol: 0.4}),
    tone(v, {wave: "tri", f: 120, to: 50, dur: 0.12, vol: 0.5}))},
  powerup_appear: {level: 0.75, play: v => tone(v, {wave: "pulse12", f: 330, to: 990, glide: 0.45, dur: 0.5, vol: 0.4, sustain: 0.6, decay: 0.3, vib: {rate: 18, cents: 60}})},
  powerup: {level: 0.75, play: v => notes(v, ["C5", "E5", "G5", "C6", "D5", "F#5", "A5", "D6", "E5", "G#5", "B5", "E6"], 0.035,
    {wave: "pulse25", vol: 0.4, sustain: 0.7, last: 0.18})},
  frost: {level: 0.75, play: v => Math.max(
    tone(v, {wave: "pulse12", arp: ["E6", "B6", "E7", "G#6"], arpStep: 0.025, f: "E6", dur: 0.36, vol: 0.35}),
    tone(v, {wave: "tri", f: "E5", to: "E6", dur: 0.3, vol: 0.4}),
    noise(v, {filter: "highpass", f: 6000, dur: 0.36, vol: 0.2}))},
  wing: {level: 0.9, play: v => Math.max(
    noise(v, {filter: "bandpass", f: 900, to: 2400, dur: 0.09, vol: 0.5, q: 1.5}),
    noise(v, {filter: "bandpass", f: 1000, to: 2600, at: 0.1, dur: 0.09, vol: 0.45, q: 1.5}),
    tone(v, {wave: "pulse12", f: 600, to: 1000, at: 0.02, dur: 0.16, vol: 0.25}))},
  star: {level: 0.75, play: v => Math.max(
    notes(v, ["C6", "E6", "G6", "B6", "C7"], 0.035, {wave: "pulse25", vol: 0.35, sustain: 0.6}),
    notes(v, ["D6", "F#6", "A6", "C#7", "D7"], 0.035, {wave: "pulse25", at: 0.18, vol: 0.35, sustain: 0.6, last: 0.22}),
    tone(v, {wave: "tri", f: "D5", at: 0.18, dur: 0.3, vol: 0.4}))},
  hurt: {level: 0.85, play: v => tone(v, {wave: "pulse50", f: 760, to: 190, glide: 0.3, dur: 0.32, vol: 0.45, vib: {rate: 22, cents: 80}})},
  die: {level: 0.85, play: v => Math.max(
    tone(v, {wave: "pulse25", f: 880, to: 110, glide: 0.9, dur: 1.0, vol: 0.45, sustain: 0.5, decay: 0.6, vib: {rate: 9, cents: 60}}),
    tone(v, {wave: "tri", f: 440, to: 55, glide: 0.9, dur: 1.0, vol: 0.4, sustain: 0.5, decay: 0.6}),
    noise(v, {f: 400, to: 100, at: 0.95, dur: 0.2, vol: 0.4}))},
  spring: {level: 0.85, play: v => Math.max(
    tone(v, {wave: "tri", f: 220, to: 880, glide: 0.12, dur: 0.3, vol: 0.7, vib: {rate: 28, cents: 120}}),
    tone(v, {wave: "pulse12", f: 220, to: 880, glide: 0.12, dur: 0.2, vol: 0.2}))},
  superspring: {level: 0.8, play: v => Math.max(
    tone(v, {wave: "tri", f: 160, to: 1300, glide: 0.25, dur: 0.5, vol: 0.7, vib: {rate: 26, cents: 140}}),
    tone(v, {wave: "pulse25", f: 160, to: 1300, glide: 0.25, dur: 0.35, vol: 0.25}),
    noise(v, {filter: "bandpass", f: 1000, to: 6000, dur: 0.3, vol: 0.2}))},
  key: {level: 0.75, play: v => Math.max(
    notes(v, ["A6", "E7"], 0.06, {wave: "pulse12", vol: 0.35, sustain: 0.8}),
    tone(v, {wave: "tri", arp: ["A6", "C#7", "E7"], arpStep: 0.03, f: "A6", at: 0.12, dur: 0.24, vol: 0.4}),
    noise(v, {filter: "highpass", f: 7000, at: 0.12, dur: 0.2, vol: 0.15}))},
  door: {level: 0.95, play: v => Math.max(
    tone(v, {wave: "pulse50", f: 70, to: 55, dur: 0.35, vol: 0.3, sustain: 0.8, decay: 0.1, vib: {rate: 30, cents: 50}}),
    noise(v, {f: 300, dur: 0.4, vol: 0.3, sustain: 0.6, decay: 0.2}),
    tone(v, {wave: "tri", f: 110, to: 45, at: 0.35, dur: 0.15, vol: 0.7}))},
  checkpoint: {level: 0.8, play: v => Math.max(
    notes(v, ["G5", "C6", "E6"], 0.07, {wave: "pulse12", vol: 0.35, sustain: 0.7, last: 0.28}),
    notes(v, ["G5", "C6", "E6"], 0.07, {wave: "tri", vol: 0.35, sustain: 0.7, last: 0.28}))},
  goal: {level: 0.7, play: v => Math.max(
    notes(v, ["C5", "G5", "C6", "E6", "G6"], 0.07, {wave: "pulse25", vol: 0.35, sustain: 0.7}),
    tone(v, {wave: "pulse25", arp: ["C6", "E6", "G6"], arpStep: 0.035, f: "C6", at: 0.35, dur: 0.7, vol: 0.35}),
    tone(v, {wave: "tri", f: "C5", at: 0.35, dur: 0.8, vol: 0.45}),
    noise(v, {filter: "highpass", f: 5000, at: 0.35, dur: 0.6, vol: 0.12}))},
  snowball: {level: 1.0, play: v => Math.max(
    noise(v, {filter: "bandpass", f: 600, to: 1800, dur: 0.1, vol: 0.5, q: 1.5}),
    tone(v, {wave: "tri", f: 500, to: 300, dur: 0.05, vol: 0.3}))},
  enemy_hit: {level: 0.85, play: v => Math.max(
    tone(v, {wave: "pulse50", f: 900, to: 250, glide: 0.12, dur: 0.13, vol: 0.45}),
    noise(v, {filter: "highpass", f: 2000, dur: 0.05, vol: 0.4}))},
  cannon: {level: 0.8, play: v => Math.max(
    noise(v, {f: 900, to: 80, dur: 0.4, vol: 0.8}),
    tone(v, {wave: "tri", f: 130, to: 35, dur: 0.3, vol: 0.8}),
    tone(v, {wave: "pulse50", f: 90, to: 40, dur: 0.12, vol: 0.3}))},
  crumble: {level: 1.0, play: v => {
    const GRAINS = 6;  // crackles in the crumble, each a little lower and quieter
    let end = noise(v, {f: 600, to: 200, dur: 0.4, vol: 0.2});
    for (let i = 0; i < GRAINS; i++) end = Math.max(end, noise(v, {filter: "bandpass", f: 1400 - i * 180, q: 2, at: i * 0.06, dur: 0.05, vol: 0.45 * (1 - i / (GRAINS + 1))}));
    return end;
  }},
  pause: {level: 0.75, play: v => notes(v, ["E6", "B5"], 0.09, {wave: "pulse50", dur: 0.06, vol: 0.35})},
  select: {level: 0.75, play: v => notes(v, ["A5", "D6"], 0.05, {wave: "pulse25", vol: 0.35, sustain: 0.8, last: 0.08})},
  gem: {level: 0.7, play: v => Math.max(
    notes(v, ["D6", "F#6", "A6", "D7"], 0.04, {wave: "pulse25", vol: 0.35, sustain: 0.7}),
    tone(v, {wave: "tri", f: "D7", at: 0.16, dur: 0.25, vol: 0.4, vib: {rate: 12, cents: 30}}),
    tone(v, {wave: "pulse12", arp: ["A6", "D7", "F#7"], arpStep: 0.03, f: "A6", at: 0.16, dur: 0.3, vol: 0.2}))},
  time_warning: {level: 0.7, play: v => Math.max(
    notes(v, ["B5", "B5", "B5"], 0.14, {wave: "pulse50", dur: 0.08, vol: 0.35, sustain: 0.8}),
    notes(v, ["B4", "B4", "B4"], 0.14, {wave: "pulse25", dur: 0.08, vol: 0.25, sustain: 0.8}))},
  splash: {level: 0.9, play: v => Math.max(
    noise(v, {filter: "bandpass", f: 2500, to: 400, dur: 0.3, vol: 0.6}),
    tone(v, {wave: "sine", f: 500, to: 900, at: 0.05, dur: 0.05, vol: 0.3}),
    tone(v, {wave: "sine", f: 700, to: 1200, at: 0.12, dur: 0.04, vol: 0.3}),
    tone(v, {wave: "sine", f: 400, to: 800, at: 0.2, dur: 0.05, vol: 0.3}))},
  land: {level: 0.8, play: v => Math.max(
    noise(v, {f: 500, to: 150, dur: 0.06, vol: 0.35}),
    tone(v, {wave: "tri", f: 110, to: 60, dur: 0.06, vol: 0.4}))},
  kick: {level: 0.9, play: v => Math.max(
    tone(v, {wave: "pulse25", f: 380, to: 190, glide: 0.05, dur: 0.07, vol: 0.45}),
    noise(v, {filter: "highpass", f: 3000, dur: 0.03, vol: 0.35}))},
  skid: {level: 0.9, play: v => Math.max(
    noise(v, {type: "metal", filter: "bandpass", f: 2500, to: 1800, q: 3, dur: 0.18, vol: 0.5, sustain: 0.7, decay: 0.05}),
    tone(v, {wave: "pulse12", f: 330, dur: 0.15, vol: 0.15, vib: {rate: 40, cents: 100}}))},
  menu_move: {level: 0.8, play: v => tone(v, {wave: "pulse12", f: 1200, dur: 0.025, vol: 0.3, sustain: 0.8})},
  menu_ok: {level: 0.75, play: v => notes(v, ["C6", "G6"], 0.055, {wave: "pulse25", vol: 0.35, sustain: 0.8, last: 0.12})},
  place: {level: 0.6, play: v => tone(v, {wave: "tri", f: 620, to: 480, dur: 0.035, vol: 0.35})},
  erase: {level: 0.7, play: v => Math.max(
    noise(v, {filter: "bandpass", f: 1500, to: 500, dur: 0.05, vol: 0.3}),
    tone(v, {wave: "pulse12", f: 500, to: 250, dur: 0.05, vol: 0.2}))},
  undo: {level: 0.7, play: v => notes(v, ["G5", "D5"], 0.045, {wave: "tri", dur: 0.04, vol: 0.4, sustain: 0.6})},
};

/** Every sound-effect name sfx() accepts. */
export const SFX_NAMES = Object.keys(SFX);

/**
 * Command. Plays sound effect `name` now. Does nothing before initAudio (expected: no user gesture has happened yet, so
 * there is no context to play into). An unknown name throws.
 *
 * @param {string} name - one of SFX_NAMES
 * @param {{pitch?: number, pan?: number, volume?: number}} [opts] - pitch multiplier, stereo pan -1..1, volume multiplier
 */
export function sfx(name, opts = {}) {
  if (!SFX[name]) throw new Error(`Unknown sound effect "${name}"`);
  if (!state) return;  // expected control flow: audio not started yet
  playSfxInto(state.ctx, state.sfx, name, opts, state.ctx.currentTime);
}

/**
 * Command. Plays sound effect `name` into dest of ctx (live or offline) at time t.
 *
 * @returns {number} end time
 */
export function playSfxInto(ctx, dest, name, {pitch = 1, pan = 0, volume = 1} = {}, t = ctx.currentTime) {
  const effect = SFX[name];
  if (!effect) throw new Error(`Unknown sound effect "${name}"`);
  const out = gainNode(ctx, effect.level * volume);
  const panner = ctx.createStereoPanner();
  panner.pan.value = pan;
  out.connect(panner).connect(dest);
  const v = {ctx, out, t, p: pitch, sources: []};
  const end = effect.play(v);
  const last = v.sources.reduce((a, b) => (b.stop > a.stop ? b : a));
  last.node.onended = () => panner.disconnect();  // free the effect's nodes once its last source ends
  return end;
}
