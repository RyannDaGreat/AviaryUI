/**
 * Penguin Voxel audio with the Web Audio API: sounds synthesized at runtime, recorded takes (sfx/samples.js, decoded lazily from Opus
 * atlases; the synthesized version of a name plays until its recording is decoded) and layered designs built from both (sfx/guns.js,
 * sfx/arms.js, sfx/body.js). No AudioWorklet, no SharedArrayBuffer, so it works on plain http (not a secure context).
 *
 * Attribution: every recording is CC0 1.0: the Kenney packs (Kenney Vleugels), OpenGameArt packs and Freesound recordings. Each file,
 * with its author and link, is listed in sfx/samples/SOURCES.md. The player's body sounds (eating, voice, footsteps) share one
 * processing chain, described in agents/plans/sound_palette.md.
 *
 *   const audio = createAudio();       // no AudioContext yet
 *   audio.startContext();                    // from a user gesture
 *   audio.play("break_stone", {x, y, z});
 *   audio.setMusic({mood: "meadow", intensity: 0.4});
 *   audio.update(dt);                  // every frame
 *
 * Layout of this file: constants, pure helpers, synthesis primitives, sound effects, music, ambience, createAudio.
 */

// ---------------------------------------------------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------------------------------------------------

import {requireFinite, requirePositive} from "./finite.js";
import {registerBuddySfx} from "./buddies/sounds.js";
import {registerTankArenaSfx} from "./tankarena/sounds.js";
import {createSpace} from "./sound/space.js";
import {registerSundrySfx} from "./sundries/sounds.js";
import {registerAliveSfx} from "./alive/sounds.js";
import {MIX, crowdVerdict} from "./sfx/mix.js"; // crowd mixing: share, copies together and range per sound name

const MAX_VOICES = 32; // spec: at most 32 sound effects at once (the quietest or oldest is dropped)
const SPACE_SEND = 0.5; // send of an effect with no `wet` of its own to the dynamic room reverb (the room itself decides how much comes back)
const EMIT_TRIM = 0.5; // level of the positional ambience emitters (campfire, waterfall, machines) on their own bus
const EMIT_SPACE_SEND = 0.3; // send of the emitters to the dynamic room reverb
const MAX_DISTANCE = 48; // blocks; spec: positional sounds are silent past this
const MIN_AUDIBLE = 0.003; // linear level under which a sound is not worth a voice (-50 dB)
const START_DELAY = 0.005; // s; live sounds start slightly ahead of the audio clock so they never start in the past
/**
 * Seconds a play whose recording is still being decoded may wait for it (sfx/samples.js `waitFor`): it is made again when the decode is
 * done, if that is within this time; past it the play is made with the sound's fallback (its synthesized version, where it has one). A
 * small group decodes in 12 to 103 ms (measured); the two large ones are decoded ahead, when what makes their sounds comes near.
 */
const FIRST_PLAY_LATE = 0.4;
const VOICE_LINGER = 0.05; // s; a voice is released this long after its last scheduled sample
const DROP_RELEASE = 0.04; // s; fade-out of a voice dropped by the voice cap
const ATTACK_MIN = 0.002; // s; any shorter and a hard onset clicks
const TAIL = 0.012; // s; linear fall to exactly 0 after an exponential decay, so envelopes end at 0
const SILENCE = 0.001; // -60 dB: the level an exponential decay reaches at its "decay" time (T60)
const NOISE_SECONDS = 2; // length of the shared noise loops
const NOISE_RMS = 0.3; // level the shared noise loops are normalised to
const NOISE_SEAM = 2048; // samples cross-faded so the loop point does not click
const GRAIN_ATTACK = 0.0015; // s; rise of one noise grain
const GRAIN_GUARD = 0.001; // s of silence kept between one grain and the next
const GRAIN_MIN_SPACING = 0.0065; // s; shortest grain spacing (attack + a 4 ms decay + guard)
const PAN_WIDTH = 0.85; // largest stereo pan of a positional sound
const PAN_NEAR = 1.5; // blocks; closer than this the pan fades to centre
const LOOKAHEAD = 0.4; // s of music scheduled ahead of the audio clock
const MUSIC_FADE = 4; // s; spec: music cross-fade
const SFX_VOLUME_TAU = 0.03; // s; smoothing of live volume changes (no zipper noise)
const MUSIC_TRIM = 0.8; // music sits well under the effects
const AMBIENCE_TRIM = 0.22; // ambience is a bed under everything else
const AMBIENCE_LAYER_TRIM = {wind: 1, water: 0.4, lava: 0.3, cave: 0.4, night: 0.5, rain: 1}; // evens out the loudness of the layers
const SOFT_KNEE = 0.7; // soft clipper: linear below this, rounded above
const SOFT_CEIL = 0.98; // soft clipper ceiling, so the output never reaches full scale
const STEP_PITCHES = [0.88, 0.97, 1.06, 1.16]; // the four footstep variations
const SPEED_OF_SOUND = 343; // blocks (metres) per second: a ranged sound (a gunshot, a blast) arrives this late
const CHOKE_TAU = 0.02; // s; time constant of the fade of a choked voice (fast, but no click)
const CLIP_STOP_TAU = 0.015, CLIP_STOP_AFTER = 0.1; // s; a stopped speech clip fades with this time constant (no click) and its source is stopped this much later
const DUCK_ATTACK = 0.008, DUCK_HOLD = 0.12, DUCK_RELEASE = 0.5; // s; ambience ducking under a loud effect: falls fast, holds, comes back slowly

// ---------------------------------------------------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Pure function. Limits x to [lo, hi].
 *
 * @example clamp(5, 0, 1) // 1
 * @example clamp(-2, 0, 1) // 0
 */
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/**
 * Pure function. MIDI note number to frequency in Hz (A4 = 69 = 440 Hz).
 *
 * @example mtof(69) // 440
 * @example mtof(60) // 261.6256
 */
const mtof = midi => 440 * 2 ** ((midi - 69) / 12);

/**
 * Pure function. Small seedable random generator (mulberry32) returning floats in [0, 1).
 *
 * @param {number} seed
 * @returns {() => number}
 * @example mulberry32(1)() === mulberry32(1)() // true
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. Loudness of a positional sound at a distance in blocks: 1 at the listener, 0 at MAX_DISTANCE.
 *
 * @example distanceGain(0) // 1
 * @example distanceGain(10) // about 0.39
 * @example distanceGain(48) // 0
 */
function distanceGain(d) {
  if (d >= MAX_DISTANCE) return 0;
  return (1 - d / MAX_DISTANCE) ** 1.5 / (1 + 0.08 * d);
}

/**
 * Pure function. Low-pass cutoff in Hz for a sound at a distance in blocks (air absorbs the highs).
 *
 * @example distanceCutoff(0) // 20000
 * @example distanceCutoff(10) // about 4444
 */
const distanceCutoff = d => clamp(20000 / (1 + 0.35 * d), 600, 20000);

/**
 * Pure function. Stereo pan (-1 left .. 1 right) for a sound offset (dx, dz) from the listener, who looks along
 * (-sin yaw, -cos yaw): yaw 0 looks to -z, so +x is on the right.
 *
 * @example panFor(5, 0, 0) // 0.85 (right)
 * @example panFor(0, -5, 0) // 0 (straight ahead)
 * @example panFor(5, 0, Math.PI) // -0.85 (listener turned around)
 */
function panFor(dx, dz, yaw) {
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-6) return 0;
  const side = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / dist;
  return clamp(side, -1, 1) * Math.min(1, dist / PAN_NEAR) * PAN_WIDTH;
}

/**
 * Pure function. All MIDI notes of a scale between lo and hi (inclusive).
 *
 * @param {number} root - MIDI note of the scale's tonic (any octave)
 * @param {number[]} scale - semitone offsets inside one octave, e.g. [0, 2, 4, 7, 9]
 * @example scaleNotes(60, [0, 2, 4, 7, 9], 60, 72) // [60, 62, 64, 67, 69, 72]
 */
function scaleNotes(root, scale, lo, hi) {
  const out = [];
  for (let m = lo; m <= hi; m++) if (scale.includes((((m - root) % 12) + 12) % 12)) out.push(m);
  return out;
}

/**
 * Pure function. Index of a weighted random choice.
 *
 * @param {number[]} weights
 * @param {number} u - uniform random number in [0, 1)
 * @example pickWeighted([1, 1, 2], 0.9) // 2
 * @example pickWeighted([1, 1, 2], 0.1) // 0
 */
function pickWeighted(weights, u) {
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = u * total;
  for (let i = 0; i < weights.length; i++) {
    acc -= weights[i];
    if (acc < 0) return i;
  }
  return weights.length - 1;
}

/**
 * Pure function. Soft-clipper curve over [-1, 1]: identity below SOFT_KNEE, rounded off to SOFT_CEIL.
 *
 * @example softClipCurve(2049)[1024] // 0 (the middle sample)
 */
function softClipCurve(size) {
  const curve = new Float32Array(size);
  const span = SOFT_CEIL - SOFT_KNEE;
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1, a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < SOFT_KNEE ? a : SOFT_KNEE + span * Math.tanh((a - SOFT_KNEE) / span));
  }
  return curve;
}

// ---------------------------------------------------------------------------------------------------------------------
// Shared buffers (generated once at startContext)
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Query (advances the random generator). A looping mono noise buffer: "white", "pink" or "brown", gapless at the loop
 * point and normalised to NOISE_RMS.
 *
 * @returns {AudioBuffer} 1 channel, seconds * sampleRate frames
 */
function noiseBuffer(ctx, color, seconds, rand) {
  const n = Math.floor(ctx.sampleRate * seconds), raw = new Float32Array(n + NOISE_SEAM);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, brown = 0;
  for (let i = 0; i < raw.length; i++) {
    const w = rand() * 2 - 1;
    if (color === "white") raw[i] = w;
    else if (color === "pink") { // Paul Kellet's economy pink filter
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      raw[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
    } else { brown = (brown + 0.02 * w) / 1.02; raw[i] = brown; }
  }
  const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = i < NOISE_SEAM ? raw[i] * (i / NOISE_SEAM) + raw[n + i] * (1 - i / NOISE_SEAM) : raw[i];
  let sum = 0;
  for (let i = 0; i < n; i++) sum += d[i] * d[i];
  const gain = NOISE_RMS / Math.sqrt(sum / n);
  for (let i = 0; i < n; i++) d[i] *= gain;
  return buf;
}

/**
 * Query (advances the random generator). Stereo reverb impulse response: decaying noise that gets darker with time.
 *
 * @param {number} seconds - time to -60 dB
 * @returns {AudioBuffer} 2 channels
 */
function impulseResponse(ctx, seconds, rand) {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  const onset = Math.floor(ctx.sampleRate * 0.012);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, keep = 0.15 + 0.8 * Math.min(1, t * 1.6); // one-pole low-pass that closes over time
      y += (1 - keep) * ((rand() * 2 - 1) - y);
      d[i] = y * Math.exp(-6.9 * t) * Math.min(1, i / onset);
    }
  }
  return buf;
}

/**
 * Query. A pulse-wave PeriodicWave with the given duty cycle (voice-like source for formant filters).
 */
function pulseWave(ctx, duty) {
  const harmonics = 64, real = new Float32Array(harmonics + 1), imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) imag[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
  return ctx.createPeriodicWave(real, imag);
}

/**
 * Query. Everything a synthesis function needs from the context: shared noise, pulse wave, random generator.
 */
function buildKit(ctx, rand) {
  const noise = {};
  for (const color of ["white", "pink", "brown"]) noise[color] = noiseBuffer(ctx, color, NOISE_SECONDS, rand);
  return {ctx, rand, noise, pulse: pulseWave(ctx, 0.25)};
}

// ---------------------------------------------------------------------------------------------------------------------
// Envelopes and synthesis primitives. A "voice" v = {k: kit, out: GainNode, t: start time, pitch, end, rand, r, pick}.
// Every primitive takes one options object; times are seconds relative to the voice start (`at`).
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Command. Percussive gain envelope on an AudioParam: 0 -> peak over `a`, optional hold, exponential decay that is
 * -60 dB after `d`, then a short linear fall to exactly 0.
 *
 * @returns {number} time the envelope ends
 */
function perc(param, t, peak, a, d, hold = 0) {
  const att = Math.max(a, ATTACK_MIN);
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + att);
  if (hold > 0) param.setValueAtTime(peak, t + att + hold);
  param.exponentialRampToValueAtTime(peak * SILENCE, t + att + hold + d);
  param.linearRampToValueAtTime(0, t + att + hold + d + TAIL);
  return t + att + hold + d + TAIL;
}

/**
 * Command. Sustained gain envelope: 0 -> peak over `a`, hold, linear release over `r`, ending at 0 at t + len.
 *
 * @returns {number} t + len
 */
function gate(param, t, peak, a, len, r) {
  const att = Math.max(a, ATTACK_MIN), rel = Math.min(r, len - att);
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + att);
  param.setValueAtTime(peak, t + len - rel);
  param.linearRampToValueAtTime(0, t + len);
  return t + len;
}

/**
 * Command. Applies `perc` (when o.d is given) or `gate` (when o.len is given) to a gain parameter.
 */
function envelope(param, t, o) {
  if (o.len !== undefined) return gate(param, t, o.g ?? 0.3, o.a ?? 0.01, o.len, o.r ?? Math.min(0.1, o.len * 0.4));
  return perc(param, t, o.g ?? 0.3, o.a ?? 0.003, o.d ?? 0.2, o.hold ?? 0);
}

/**
 * Command. A biquad filter, set at time t, optionally gliding (exponentially) to f1 at time t1.
 */
function biquad(ctx, [type, f, q = 1, f1], t, t1, scale) {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.Q.value = q;
  node.frequency.setValueAtTime(f * scale, t);
  if (f1) node.frequency.exponentialRampToValueAtTime(f1 * scale, t1);
  return node;
}

/**
 * Command. Starts a looping noise source at a random offset and returns it.
 */
function noiseSource(v, color, t, end) {
  const src = v.k.ctx.createBufferSource();
  src.buffer = v.k.noise[color];
  src.loop = true;
  src.start(t, v.rand() * (src.buffer.duration - 0.01));
  src.stop(end + 0.02);
  return src;
}

/**
 * Command. One oscillator voice.
 *
 * @param {object} o - {type|wave, f, f1 (glide target), glide (s), at, a, d|len (perc|gate), g (peak), hold, vib: [Hz, depth Hz],
 *   cents, filt: [type, f, q, f1], to}
 */
function tone(v, o) {
  const {ctx} = v.k, t = v.t + (o.at || 0), p = v.pitch;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  if (o.wave) osc.setPeriodicWave(o.wave); else osc.type = o.type || "sine";
  const end = envelope(g.gain, t, o);
  osc.frequency.setValueAtTime(o.f * p, t);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1 * p, t + (o.glide ?? end - t));
  if (o.cents) osc.detune.value = o.cents;
  if (o.vib) {
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = o.vib[0];
    depth.gain.setValueAtTime(o.vib[1] * p, t);
    depth.gain.linearRampToValueAtTime(o.vibEnd === undefined ? o.vib[1] * p : o.vibEnd * p, end);
    lfo.connect(depth); depth.connect(osc.frequency);
    lfo.start(t); lfo.stop(end + 0.02);
  }
  let node = osc;
  if (o.filt) { const f = biquad(ctx, o.filt, t, end, p); osc.connect(f); node = f; }
  node.connect(g); g.connect(o.to || v.out);
  osc.start(t); osc.stop(end + 0.02);
  v.end = Math.max(v.end, end);
}

/**
 * Command. Filtered noise burst.
 *
 * @param {object} o - {color, at, a, d|len, g, filt: [[type, f, q, f1], ...], to}
 */
function noise(v, o) {
  const {ctx} = v.k, t = v.t + (o.at || 0), g = ctx.createGain();
  const end = envelope(g.gain, t, o);
  let node = noiseSource(v, o.color || "white", t, end);
  for (const spec of o.filt || []) { const f = biquad(ctx, spec, t, end, v.pitch); node.connect(f); node = f; }
  node.connect(g); g.connect(o.to || v.out);
  v.end = Math.max(v.end, end);
}

/**
 * Command. A train of short noise grains (sand, gravel, crunch, debris, crackle) through one filter and one gain.
 *
 * @param {object} o - {n, span (s), times (overrides n/span), f, q, type, gd (grain T60), g, jit (filter jitter 0..1), at,
 *   decel (spacing grows), color}
 */
function grains(v, o) {
  const {ctx} = v.k, t = v.t + (o.at || 0), p = v.pitch, jit = o.jit ?? 0.25, gd = o.gd ?? 0.02;
  const times = o.times ? [...o.times] : Array.from({length: o.n}, (_, i) => {
    const u = o.decel ? ((i + v.rand() * 0.6) / o.n) ** 1.6 : (i + v.rand() * 0.8) / o.n;
    return u * o.span;
  });
  times.sort((a, b) => a - b);
  for (let i = 1; i < times.length; i++) times[i] = Math.max(times[i], times[i - 1] + GRAIN_MIN_SPACING); // grains must not overlap: their envelopes are one automation timeline
  const g = ctx.createGain(), f = ctx.createBiquadFilter();
  f.type = o.type || "bandpass"; f.Q.value = o.q ?? 1;
  g.gain.setValueAtTime(0, t);
  let end = t;
  times.forEach((tk, i) => {
    const s = t + tk, room = i + 1 < times.length ? t + times[i + 1] - s - GRAIN_ATTACK - GRAIN_GUARD : gd * 2;
    const len = Math.min(gd, room), pk = (o.g ?? 0.3) * (0.45 + 0.55 * v.rand());
    f.frequency.setValueAtTime(o.f * p * (1 + (v.rand() * 2 - 1) * jit), s);
    g.gain.setValueAtTime(0, s);
    g.gain.linearRampToValueAtTime(pk, s + GRAIN_ATTACK);
    g.gain.exponentialRampToValueAtTime(pk * SILENCE, s + GRAIN_ATTACK + len);
    end = s + GRAIN_ATTACK + len;
  });
  g.gain.linearRampToValueAtTime(0, end + TAIL);
  end += TAIL;
  const src = noiseSource(v, o.color || "white", t, end);
  src.connect(f); f.connect(g); g.connect(o.to || v.out);
  v.end = Math.max(v.end, end);
}

/**
 * Command. Modal synthesis: a sum of exponentially decaying sine partials (bells, glass, wood, metal, bone).
 *
 * @param {object} o - {f, ratios, amps, d (T60 of the first partial), tilt (each partial decays this much faster),
 *   g (peak of the sum), at, a, cents (adds a detuned twin of each partial for shimmer)}
 */
function modal(v, o) {
  const {ctx} = v.k, t = v.t + (o.at || 0), p = v.pitch, ratios = o.ratios, tilt = o.tilt ?? 0.7;
  const nyquist = ctx.sampleRate * 0.45;
  const amps = ratios.map((_, i) => o.amps ? o.amps[i] : 1 / (1 + i * 0.6));
  const norm = (o.g ?? 0.3) / amps.reduce((a, b) => a + b, 0);
  ratios.forEach((ratio, i) => {
    const f = o.f * ratio * p;
    if (f > nyquist) return;
    for (const cents of o.cents ? [-o.cents, o.cents] : [0]) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.frequency.value = f; osc.detune.value = cents;
      const end = perc(g.gain, t, norm * amps[i] * (o.cents ? 0.5 : 1), o.a ?? 0.002, o.d * tilt ** i);
      osc.connect(g); g.connect(v.out);
      osc.start(t); osc.stop(end + 0.02);
      v.end = Math.max(v.end, end);
    }
  });
}

const FORMANTS = { // F1, F2, F3 in Hz of voice-like vowels
  a: [800, 1150, 2900], e: [530, 1840, 2480], i: [270, 2290, 3010], o: [500, 880, 2540], u: [330, 800, 2240],
  m: [250, 1100, 2200], ae: [660, 1720, 2410], uh: [640, 1190, 2390],
};
const FORMANT_AMPS = [1, 0.55, 0.3];
const FORMANT_MAKEUP = 3.5; // band-passed saw waves are quiet

/**
 * Command. A voice-like sound: pulse/saw/square oscillator with pitch glide and vibrato through three parallel
 * band-pass "formant" filters that glide between two vowels.
 *
 * @param {object} o - {f0: [start Hz, end Hz], from, to (vowel keys of FORMANTS), len, g, wave, vib: [Hz, depth as fraction
 *   of pitch], breath (noise mix), q, a, r, at}
 */
function vox(v, o) {
  const {ctx} = v.k, t = v.t + (o.at || 0), p = v.pitch, fp = Math.sqrt(p), len = o.len;
  const osc = ctx.createOscillator();
  if (o.wave === "pulse") osc.setPeriodicWave(v.k.pulse); else osc.type = o.wave || "sawtooth";
  const [f0, f1] = o.f0;
  osc.frequency.setValueAtTime(f0 * p, t);
  osc.frequency.exponentialRampToValueAtTime(f1 * p, t + len);
  if (o.vib) {
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = o.vib[0];
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(o.vib[1] * f0 * p, t + len * 0.4);
    lfo.connect(depth); depth.connect(osc.frequency);
    lfo.start(t); lfo.stop(t + len + 0.05);
  }
  const input = ctx.createGain(), mix = ctx.createGain();
  osc.connect(input);
  if (o.breath) {
    const n = ctx.createGain();
    n.gain.value = o.breath;
    noiseSource(v, "white", t, t + len).connect(n); n.connect(input);
  }
  const end = gate(mix.gain, t, o.g ?? 0.3, o.a ?? 0.03, len, o.r ?? Math.min(0.12, len * 0.4));
  const A = FORMANTS[o.from], B = FORMANTS[o.to || o.from];
  for (let i = 0; i < 3; i++) {
    const bp = ctx.createBiquadFilter(), amp = ctx.createGain();
    bp.type = "bandpass"; bp.Q.value = o.q ?? 9;
    bp.frequency.setValueAtTime(A[i] * fp, t);
    if (B !== A) bp.frequency.exponentialRampToValueAtTime(B[i] * fp, t + len);
    amp.gain.value = FORMANT_AMPS[i] * FORMANT_MAKEUP;
    input.connect(bp); bp.connect(amp); amp.connect(mix);
  }
  mix.connect(v.out);
  osc.start(t); osc.stop(end + 0.02);
  v.end = Math.max(v.end, end);
}

// ---------------------------------------------------------------------------------------------------------------------
// Block materials: dig_*, break_*, place_*, step_*
// ---------------------------------------------------------------------------------------------------------------------

/*
 * Each material is a recipe of layers; every layer is optional:
 *   click   {type, f, q, d, g}              one noise tick
 *   thump   {f, f1, d, g}                   low sine drop
 *   modes   {f, ratios, d, g}               ringing partials (hollow wood, glass, metal, bone)
 *   grains  {n, span, f, q, type, gd, g}    grainy noise (sand, gravel, snow, leaves)
 *   swish   {type, f, f1, a, d, q, g}       slow noise swell (grass, cloth, leaves)
 *   squelch {f, f1, d, g}                   wet low glide (mud)
 *   wet                                     reverb send for chime-like materials
 */
const MATERIALS = {
  stone: {click: {f: 3200, q: 0.9, d: 0.05, g: 0.8}, thump: {f: 130, f1: 60, d: 0.12, g: 0.2},
    modes: {f: 1400, ratios: [1, 1.58, 2.3], d: 0.08, g: 0.25}, grains: {n: 4, span: 0.08, f: 3600, q: 1.2, gd: 0.02, g: 0.4}},
  dirt: {click: {type: "lowpass", f: 1400, q: 0.7, d: 0.08, g: 0.5}, thump: {f: 110, f1: 55, d: 0.14, g: 0.45},
    grains: {n: 5, span: 0.07, f: 1800, q: 0.8, gd: 0.03, g: 0.3}},
  grass: {swish: {f: 3000, f1: 1400, a: 0.02, d: 0.14, q: 0.7, g: 0.38}, thump: {f: 90, f1: 60, d: 0.08, g: 0.25},
    grains: {n: 5, span: 0.1, f: 5500, q: 0.6, type: "highpass", gd: 0.015, g: 0.14}},
  sand: {grains: {n: 12, span: 0.12, f: 5500, q: 0.6, gd: 0.012, g: 0.3}, thump: {f: 100, f1: 60, d: 0.08, g: 0.1},
    swish: {type: "bandpass", f: 3500, a: 0.01, d: 0.1, q: 0.6, g: 0.15}},
  gravel: {grains: {n: 7, span: 0.13, f: 2800, q: 1.8, gd: 0.02, g: 0.45}, click: {f: 2000, q: 1, d: 0.04, g: 0.25},
    thump: {f: 100, f1: 60, d: 0.1, g: 0.3}},
  wood: {modes: {f: 240, ratios: [1, 2.35, 3.9, 5.8], d: 0.4, g: 0.5}, click: {f: 900, q: 2.5, d: 0.02, g: 0.3},
    thump: {f: 180, f1: 110, d: 0.07, g: 0.2}},
  glass: {modes: {f: 2400, ratios: [1, 2.32, 3.89, 5.7], d: 0.35, g: 0.3}, click: {type: "highpass", f: 5000, q: 0.7, d: 0.012, g: 0.25}, wet: 0.25},
  cloth: {swish: {type: "lowpass", f: 500, f1: 250, a: 0.015, d: 0.12, q: 0.5, g: 0.5}, thump: {f: 70, f1: 45, d: 0.1, g: 0.2}},
  snow: {grains: {n: 4, span: 0.07, f: 2600, q: 4, gd: 0.02, g: 0.6}, swish: {type: "lowpass", f: 1200, f1: 600, a: 0.02, d: 0.12, q: 0.5, g: 0.22},
    thump: {f: 95, f1: 60, d: 0.08, g: 0.05}},
  metal: {modes: {f: 640, ratios: [1, 2.76, 5.4, 8.93], d: 0.9, g: 0.35}, click: {type: "highpass", f: 4000, q: 0.7, d: 0.01, g: 0.3}},
  crystal: {modes: {f: 2400, ratios: [1, 1.003, 2.01, 3.02, 4.17], d: 1.0, g: 0.28}, click: {type: "highpass", f: 8000, q: 0.7, d: 0.01, g: 0.1}, wet: 0.35},
  leaves: {grains: {n: 12, span: 0.16, f: 6000, q: 0.5, type: "highpass", gd: 0.012, g: 0.24}, swish: {f: 4500, f1: 3000, a: 0.03, d: 0.13, q: 0.5, g: 0.2}},
  mud: {squelch: {f: 220, f1: 90, d: 0.16, g: 0.6}, swish: {type: "lowpass", f: 500, f1: 300, a: 0.02, d: 0.1, q: 0.6, g: 0.3},
    thump: {f: 80, f1: 50, d: 0.1, g: 0.25}},
  bone: {modes: {f: 1100, ratios: [1, 1.8, 3.1], d: 0.05, g: 0.45}, click: {f: 3500, q: 1.5, d: 0.015, g: 0.4}, thump: {f: 200, f1: 130, d: 0.04, g: 0.2}},
};

// gain, time (length scale), n (grain count scale), pitch, low (thump scale), ring (modes scale), click scale
const MODES = {
  dig: {gain: 0.85, time: 0.6, n: 0.5, pitch: 1, low: 0.8, ring: 0.6, click: 1},
  place: {gain: 0.85, time: 0.9, n: 0.7, pitch: 0.86, low: 1.1, ring: 0.8, click: 0.6},
  break: {gain: 1, time: 1.5, n: 1.8, pitch: 0.95, low: 1.3, ring: 1, click: 1},
  step: {gain: 0.6, time: 0.75, n: 0.6, pitch: 1, low: 0.6, ring: 0.5, click: 0.6},
};
const STEP_LOWPASS = 4500; // footsteps are soft, so the top is rolled off
const RUMBLE = {stone: 0.25, dirt: 0.3, gravel: 0.2, mud: 0.25, cloth: 0.15, wood: 0.1, sand: 0.06, snow: 0.05, grass: 0.05, bone: 0.06, glass: 0, metal: 0, crystal: 0, leaves: 0}; // level of the low rumble under break_* sounds (0 = none)

/**
 * Command. Builds one material sound into the voice (see MATERIALS for the layers).
 *
 * @param {string} mat - key of MATERIALS
 * @param {string} mode - key of MODES
 */
function matSound(v, mat, mode) {
  const M = MATERIALS[mat], S = MODES[mode];
  v.pitch *= S.pitch * (mode === "step" ? v.pick(STEP_PITCHES) * v.r(0.97, 1.03) : v.r(0.95, 1.05));
  if (mode === "step") v.lowpass = STEP_LOWPASS;
  const g = S.gain * v.r(0.9, 1.1), time = S.time;
  if (M.click) noise(v, {a: 0.001, d: M.click.d * time, g: M.click.g * g * S.click, filt: [[M.click.type || "bandpass", M.click.f, M.click.q]]});
  if (M.thump) tone(v, {f: M.thump.f, f1: M.thump.f1, glide: M.thump.d * time, d: M.thump.d * time * 1.3, g: M.thump.g * g * S.low});
  if (M.modes) modal(v, {f: M.modes.f, ratios: M.modes.ratios, d: M.modes.d * time, g: M.modes.g * g * S.ring});
  if (M.swish) {
    const s = M.swish;
    noise(v, {color: "pink", a: s.a, d: s.d * time, g: s.g * g, filt: [[s.type || "bandpass", s.f, s.q, s.f1]]});
  }
  if (M.grains) {
    const q = M.grains;
    grains(v, {n: Math.max(1, Math.round(q.n * S.n)), span: q.span * time, f: q.f, q: q.q, type: q.type, gd: q.gd, g: q.g * g});
  }
  if (M.squelch) {
    const s = M.squelch;
    tone(v, {type: "sawtooth", f: s.f, f1: s.f1, glide: s.d * time, a: 0.01, d: s.d * time * 1.2, g: s.g * g * 0.5, filt: ["lowpass", 520, 4, 160]});
    tone(v, {f: 140, f1: 340, glide: 0.07 * time, at: 0.02, d: 0.09 * time, g: 0.25 * g});
  }
  if (mode === "break") { // debris after the hit, and a low rumble of the block falling apart
    const q = M.grains || {f: M.click ? M.click.f : 2000, q: 1, gd: 0.03, g: 0.18, type: "bandpass"};
    grains(v, {n: 7, span: 0.32, at: 0.06, f: q.f, q: q.q, type: q.type, gd: 0.03, g: q.g * 0.8});
    if (RUMBLE[mat] > 0) noise(v, {color: "brown", at: 0.02, a: 0.01, d: 0.22, g: RUMBLE[mat] * g, filt: [["lowpass", 500, 0.7]]});
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// The sound effect table. sfx(name, run, wet, trim): wet = reverb send (0..1), trim = level correction.
// ---------------------------------------------------------------------------------------------------------------------

const SFX = {};
/**
 * Command. Adds or replaces an effect. `extra` (all optional): range (blocks it carries, default MAX_DISTANCE; a ranged sound also arrives
 * late by the speed of sound), choke (group name: a new play of the group fades the group's last voice, so a held trigger does not stack
 * tails), duck (0..1: how far a play at full level pushes the ambience down). The crowd row of the name (sfx/mix.js MIX: share, poly,
 * range) is merged last, so it holds whichever file registers the sound and whenever.
 */
const sfx = (name, run, wet = 0, trim = 1, extra = {}) => { SFX[name] = {run, wet, trim, ...extra, ...MIX[name]}; };

for (const mat of Object.keys(MATERIALS)) {
  for (const mode of Object.keys(MODES)) sfx(`${mode}_${mat}`, v => matSound(v, mat, mode), MATERIALS[mat].wet || 0);
}

// --- Player and world ---
sfx("jump", v => {
  noise(v, {color: "pink", a: 0.01, d: 0.12, g: 0.2, filt: [["bandpass", 500, 1.2, 1400]]});
  tone(v, {f: 190, f1: 330, glide: 0.1, d: 0.12, g: 0.3});
});
sfx("land", v => {
  tone(v, {f: 130, f1: 55, glide: 0.12, d: 0.16, g: 0.55});
  noise(v, {color: "brown", a: 0.004, d: 0.1, g: 0.3, filt: [["lowpass", 500, 0.7]]});
});
sfx("land_hard", v => {
  tone(v, {f: 100, f1: 38, glide: 0.25, d: 0.35, g: 0.7});
  noise(v, {color: "brown", a: 0.004, d: 0.25, g: 0.5, filt: [["lowpass", 700, 0.7]]});
  grains(v, {n: 6, span: 0.12, f: 2000, q: 1.2, gd: 0.03, g: 0.2});
  vox(v, {f0: [140, 90], from: "o", len: 0.18, g: 0.3, at: 0.02});
});
sfx("hurt", v => {
  v.pitch *= v.r(0.95, 1.05);
  vox(v, {f0: [230, 150], from: "a", to: "o", len: 0.28, g: 0.5, vib: [7, 0.03]});
  noise(v, {a: 0.002, d: 0.05, g: 0.15, filt: [["bandpass", 1500, 1]]});
});
sfx("die", v => {
  vox(v, {f0: [220, 60], from: "a", to: "u", len: 1.0, g: 0.5, vib: [5, 0.05], r: 0.5});
  tone(v, {f: 90, f1: 40, glide: 0.3, at: 0.6, d: 0.4, g: 0.5});
  noise(v, {color: "brown", at: 0.6, a: 0.005, d: 0.3, g: 0.3, filt: [["lowpass", 300, 0.7]]});
});
sfx("splash", v => {
  noise(v, {a: 0.005, d: 0.45, g: 0.4, filt: [["bandpass", 1800, 0.5, 700]]});
  noise(v, {color: "pink", a: 0.01, d: 0.7, g: 0.3, filt: [["lowpass", 900, 0.7]]});
  for (let i = 0; i < 4; i++) {
    const f = v.r(500, 1200);
    tone(v, {f, f1: f * 1.8, glide: 0.06, at: 0.05 + i * 0.08 + v.r(0, 0.03), d: 0.08, g: 0.12});
  }
}, 0.1);
sfx("swim", v => {
  noise(v, {color: "pink", len: 0.5, a: 0.1, r: 0.2, g: 0.2, filt: [["bandpass", 700, 1.5, 1100]]});
  grains(v, {n: 3, span: 0.4, f: 1400, q: 2, gd: 0.05, g: 0.1});
});
sfx("lava_pop", v => {
  tone(v, {f: 110, f1: 55, glide: 0.15, d: 0.22, g: 0.5});
  noise(v, {color: "brown", a: 0.004, d: 0.2, g: 0.3, filt: [["lowpass", 450, 0.7]]});
  noise(v, {a: 0.02, d: 0.35, g: 0.08, filt: [["highpass", 3000, 0.7]]});
});
sfx("eat", v => {
  grains(v, {times: [0, 0.12, 0.22], f: 2200, q: 1.1, gd: 0.06, g: 0.5});
  for (const at of [0, 0.12, 0.22]) tone(v, {f: 130, f1: 80, glide: 0.06, at, d: 0.08, g: 0.25});
});
sfx("drink", v => {
  for (const at of [0, 0.17, 0.32]) {
    tone(v, {f: 420, f1: 230, glide: 0.08, at, d: 0.1, g: 0.3, filt: ["lowpass", 700, 1]});
    noise(v, {at, a: 0.005, d: 0.08, g: 0.1, filt: [["bandpass", 400, 1]]});
  }
});
sfx("pickup", v => {
  tone(v, {f: 620, f1: 1240, glide: 0.07, d: 0.16, g: 0.35});
  tone(v, {type: "triangle", f: 1240, f1: 1860, glide: 0.05, at: 0.05, d: 0.14, g: 0.2});
}, 0.2);
sfx("ui_click", v => {
  tone(v, {f: 1700, f1: 1100, glide: 0.02, d: 0.03, g: 0.25});
  noise(v, {a: 0.001, d: 0.012, g: 0.1, filt: [["highpass", 4000, 0.7]]});
});
sfx("ui_open", v => {
  tone(v, {type: "triangle", f: 440, f1: 880, len: 0.14, g: 0.25});
  tone(v, {type: "triangle", f: 660, f1: 1320, at: 0.05, len: 0.14, g: 0.18});
  noise(v, {a: 0.03, d: 0.12, g: 0.06, filt: [["bandpass", 1500, 1, 4000]]});
});
sfx("ui_close", v => {
  tone(v, {type: "triangle", f: 880, f1: 440, len: 0.14, g: 0.25});
  tone(v, {type: "triangle", f: 1320, f1: 660, at: 0.05, len: 0.12, g: 0.15});
  noise(v, {a: 0.03, d: 0.12, g: 0.06, filt: [["bandpass", 4000, 1, 1500]]});
});
sfx("craft", v => {
  for (const at of [0, 0.14, 0.28]) {
    modal(v, {f: 1500 * v.r(0.95, 1.08), ratios: [1, 2.76, 5.4], d: 0.25, g: 0.3, at});
    noise(v, {at, a: 0.001, d: 0.02, g: 0.25, filt: [["highpass", 3000, 0.7]]});
  }
  modal(v, {f: 1900, ratios: [1, 2.76], d: 0.5, g: 0.22, at: 0.42});
}, 0.1);
sfx("equip", v => {
  noise(v, {color: "pink", a: 0.03, d: 0.12, g: 0.25, filt: [["bandpass", 1200, 1, 2000]]});
  modal(v, {f: 2800, ratios: [1, 2.7], d: 0.08, g: 0.25, at: 0.1});
});
sfx("tool_break", v => {
  noise(v, {a: 0.001, d: 0.06, g: 0.5, filt: [["highpass", 1800, 0.7]]});
  modal(v, {f: 700, ratios: [1, 2.3, 4.1], d: 0.5, g: 0.3, at: 0.02, cents: 14});
  tone(v, {f: 110, f1: 60, glide: 0.12, at: 0.12, d: 0.2, g: 0.4});
  grains(v, {n: 5, span: 0.25, at: 0.1, f: 3000, q: 1.2, gd: 0.03, g: 0.2});
});
sfx("level", v => {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    tone(v, {type: "triangle", f, at: i * 0.09, d: 0.35, g: 0.26});
    tone(v, {f: f * 2, at: i * 0.09, d: 0.25, g: 0.1});
  });
  for (const f of [523.25, 659.25, 783.99, 1046.5]) tone(v, {f, at: 0.4, a: 0.02, d: 0.9, g: 0.09});
}, 0.5);
sfx("door_open", v => {
  vox(v, {f0: [110, 170], wave: "sawtooth", from: "o", to: "a", len: 0.28, g: 0.25, vib: [22, 0.05]});
  modal(v, {f: 200, ratios: [1, 2.2, 3.7], d: 0.1, g: 0.3, at: 0.3});
});
sfx("door_close", v => {
  vox(v, {f0: [160, 100], from: "o", len: 0.15, g: 0.15});
  modal(v, {f: 170, ratios: [1, 2.2, 3.7], d: 0.15, g: 0.5, at: 0.12});
  tone(v, {f: 100, f1: 60, glide: 0.08, at: 0.12, d: 0.1, g: 0.4});
});
sfx("torch_place", v => {
  modal(v, {f: 420, ratios: [1, 2.35, 3.9], d: 0.08, g: 0.3});
  noise(v, {color: "pink", a: 0.1, d: 0.35, g: 0.15, filt: [["bandpass", 700, 0.8, 1100]]});
  grains(v, {n: 4, span: 0.3, f: 3500, q: 1, gd: 0.02, g: 0.1});
});
sfx("bridge_build", v => {
  for (let k = 0; k < 12; k++) {
    const at = 0.5 * (k / 12) ** 0.7;
    tone(v, {f: 380 * v.r(0.8, 1.3), at, d: 0.07, g: 0.22 * v.r(0.6, 1)});
    tone(v, {f: 900 * v.r(0.8, 1.3), at, d: 0.03, g: 0.08});
  }
  grains(v, {n: 14, span: 0.55, f: 1200, q: 1.4, gd: 0.03, g: 0.18, decel: true});
});
sfx("glimmer_zap", v => {
  tone(v, {type: "sawtooth", f: 400, f1: 2600, glide: 0.35, len: 0.4, a: 0.02, g: 0.12, vib: [18, 60], filt: ["lowpass", 5000, 1]});
  tone(v, {f: 800, f1: 5200, glide: 0.35, len: 0.4, a: 0.02, g: 0.1});
  for (let i = 0; i < 4; i++) tone(v, {f: v.r(3000, 5500), at: 0.3 + i * 0.06, d: 0.25, g: 0.1});
}, 0.4);
sfx("hook_fire", v => {
  noise(v, {a: 0.005, d: 0.2, g: 0.35, filt: [["bandpass", 3500, 1.2, 700]]});
  tone(v, {type: "triangle", f: 1400, f1: 250, glide: 0.1, d: 0.12, g: 0.2});
  modal(v, {f: 2000, ratios: [1, 2.5], d: 0.05, g: 0.3});
});
sfx("hook_hit", v => {
  modal(v, {f: 520, ratios: [1, 2.76, 5.4], d: 0.6, g: 0.4});
  tone(v, {f: 140, f1: 70, glide: 0.1, d: 0.15, g: 0.45});
  noise(v, {a: 0.001, d: 0.02, g: 0.3, filt: [["highpass", 3000, 0.7]]});
});
sfx("glider_open", v => {
  grains(v, {times: [0, 0.07, 0.15, 0.26, 0.42], type: "lowpass", f: 600, q: 0.7, gd: 0.09, g: 0.4, jit: 0.1, color: "pink"});
  noise(v, {color: "pink", len: 0.4, a: 0.05, g: 0.15, filt: [["bandpass", 500, 0.8, 1200]]});
});
sfx("zip_start", v => {
  modal(v, {f: 1800, ratios: [1, 2.6], d: 0.05, g: 0.3});
  tone(v, {type: "sawtooth", f: 280, f1: 900, glide: 0.5, at: 0.03, len: 0.6, g: 0.1, filt: ["lowpass", 2500, 1]});
  grains(v, {n: 18, span: 0.5, at: 0.03, f: 2500, q: 2, gd: 0.008, g: 0.2});
});
sfx("zip_end", v => {
  tone(v, {type: "sawtooth", f: 900, f1: 200, glide: 0.35, len: 0.4, g: 0.1, filt: ["lowpass", 2500, 1]});
  tone(v, {f: 90, f1: 50, glide: 0.1, at: 0.35, d: 0.15, g: 0.45});
  noise(v, {color: "brown", at: 0.35, a: 0.004, d: 0.12, g: 0.25, filt: [["lowpass", 600, 0.7]]});
});
sfx("fuse", v => {
  noise(v, {len: 1.5, a: 0.08, r: 0.3, g: 0.13, filt: [["highpass", 3500, 0.7]]});
  noise(v, {color: "pink", len: 1.5, a: 0.3, r: 0.3, g: 0.07, filt: [["lowpass", 900, 0.7]]});
  grains(v, {n: 22, span: 1.4, f: 4500, q: 1, gd: 0.01, g: 0.25});
});
sfx("explosion", v => {
  tone(v, {f: 85, f1: 28, glide: 1.2, d: 1.6, g: 0.5});
  tone(v, {f: 45, f1: 30, glide: 1.5, d: 2, g: 0.25});
  noise(v, {color: "brown", a: 0.005, d: 1.8, g: 0.45, filt: [["lowpass", 1000, 0.7, 120]]});
  noise(v, {a: 0.002, d: 0.12, g: 0.3, filt: [["highpass", 1500, 0.7]]});
  grains(v, {n: 18, span: 1.0, at: 0.1, f: 2200, q: 1, gd: 0.04, g: 0.15});
}, 0.4);
sfx("explosion_small", v => {
  tone(v, {f: 130, f1: 50, glide: 0.4, d: 0.5, g: 0.5});
  noise(v, {color: "brown", a: 0.004, d: 0.6, g: 0.4, filt: [["lowpass", 900, 0.7, 200]]});
  noise(v, {a: 0.002, d: 0.06, g: 0.3, filt: [["highpass", 1800, 0.7]]});
  grains(v, {n: 8, span: 0.4, at: 0.05, f: 2400, q: 1, gd: 0.03, g: 0.15});
}, 0.25);
sfx("rock_fall", v => {
  grains(v, {n: 7, span: 0.35, f: 1200, q: 1.2, gd: 0.05, g: 0.25, decel: true, type: "lowpass"});
  noise(v, {len: 0.3, a: 0.1, g: 0.06, filt: [["bandpass", 3000, 4, 1500]]});
  tone(v, {f: 120, f1: 45, glide: 0.2, at: 0.36, d: 0.3, g: 0.55});
  noise(v, {color: "brown", at: 0.36, a: 0.004, d: 0.2, g: 0.4, filt: [["lowpass", 900, 0.7]]});
  noise(v, {at: 0.36, a: 0.001, d: 0.05, g: 0.35, filt: [["bandpass", 2500, 1]]});
  grains(v, {n: 6, span: 0.3, at: 0.4, f: 2500, q: 1.2, gd: 0.03, g: 0.2});
}, 0.2);
sfx("drip", v => {
  tone(v, {f: 900, f1: 1900, glide: 0.05, d: 0.12, g: 0.3});
  tone(v, {f: 1800, f1: 3800, glide: 0.04, d: 0.06, g: 0.08});
}, 0.45);
sfx("bounce", v => {
  tone(v, {f: 230, f1: 640, glide: 0.1, d: 0.45, g: 0.45, vib: [22, 55], vibEnd: 0});
  tone(v, {type: "triangle", f: 640, f1: 300, glide: 0.3, at: 0.1, d: 0.4, g: 0.2});
});
sfx("gnome_trade", v => {
  [0, 0.08, 0.17].forEach(at => modal(v, {f: 3000 * v.r(0.9, 1.1), ratios: [1, 2.4, 3.8], d: 0.35, g: 0.25, at}));
  noise(v, {color: "pink", a: 0.02, d: 0.2, g: 0.08, filt: [["lowpass", 1500, 0.7]]});
}, 0.15);

// --- Guns ---
sfx("gun_pebble", v => {
  noise(v, {a: 0.001, d: 0.04, g: 0.5, filt: [["highpass", 1500, 0.7]]});
  tone(v, {f: 900, f1: 220, glide: 0.05, d: 0.08, g: 0.45});
});
sfx("gun_popper", v => {
  tone(v, {f: 130, f1: 42, glide: 0.18, d: 0.35, g: 0.6});
  noise(v, {a: 0.002, d: 0.28, g: 0.45, filt: [["lowpass", 1800, 0.7, 300]]});
  grains(v, {n: 10, span: 0.25, at: 0.02, f: 3200, q: 0.8, gd: 0.03, g: 0.18});
}, 0.12);
sfx("gun_bolt", v => {
  tone(v, {type: "triangle", f: 1100, f1: 330, glide: 0.22, d: 0.35, g: 0.35, vib: [40, 40], vibEnd: 0});
  tone(v, {type: "sawtooth", f: 550, f1: 165, glide: 0.22, d: 0.3, g: 0.08, filt: ["lowpass", 1500, 1]});
  noise(v, {a: 0.03, d: 0.3, g: 0.3, filt: [["bandpass", 2400, 1.4, 700]]});
  noise(v, {a: 0.001, d: 0.015, g: 0.3, filt: [["highpass", 3000, 0.7]]});
});
sfx("gun_cannon", v => {
  tone(v, {f: 70, f1: 22, glide: 0.5, d: 1.0, g: 0.6});
  tone(v, {f: 45, d: 0.8, g: 0.25});
  noise(v, {color: "brown", a: 0.004, d: 0.9, g: 0.5, filt: [["lowpass", 600, 0.7, 90]]});
  noise(v, {a: 0.002, d: 0.07, g: 0.4, filt: [["highpass", 800, 0.7]]});
}, 0.25);
sfx("gun_frost", v => {
  noise(v, {a: 0.02, d: 0.28, g: 0.3, filt: [["bandpass", 6500, 3, 3000]]});
  modal(v, {f: 4200, ratios: [1, 1.5, 2.2], d: 0.3, g: 0.1});
  noise(v, {at: 0.05, a: 0.01, d: 0.15, g: 0.12, filt: [["highpass", 8000, 0.7]]});
});
sfx("gun_zap", v => {
  noise(v, {len: 0.28, a: 0.004, r: 0.08, g: 0.2, filt: [["highpass", 1800, 0.7]]});
  grains(v, {n: 20, span: 0.26, f: 4200, q: 2, gd: 0.006, g: 0.3});
  tone(v, {type: "sawtooth", f: 180, f1: 1500, glide: 0.1, d: 0.12, g: 0.2, vib: [60, 80], filt: ["lowpass", 4000, 1]});
  tone(v, {type: "square", f: 90, len: 0.25, g: 0.07, filt: ["lowpass", 600, 1]});
});
sfx("gun_empty", v => {
  modal(v, {f: 1900, ratios: [1, 2.1], d: 0.03, g: 0.25});
  noise(v, {a: 0.001, d: 0.01, g: 0.3, filt: [["highpass", 3000, 0.7]]});
  modal(v, {f: 1500, ratios: [1, 2.1], d: 0.025, g: 0.12, at: 0.045});
});
sfx("hit_marker", v => {
  tone(v, {f: 2600, d: 0.025, g: 0.25});
  tone(v, {f: 3900, d: 0.018, g: 0.12});
});
sfx("impact_stone", v => {
  noise(v, {a: 0.001, d: 0.06, g: 0.45, filt: [["bandpass", 2200, 1]]});
  tone(v, {f: 160, f1: 80, glide: 0.05, d: 0.08, g: 0.4});
  grains(v, {n: 4, span: 0.08, f: 3500, q: 1.2, gd: 0.02, g: 0.18});
});
sfx("impact_flesh", v => {
  tone(v, {f: 170, f1: 75, glide: 0.08, d: 0.12, g: 0.55});
  noise(v, {color: "brown", a: 0.003, d: 0.09, g: 0.35, filt: [["lowpass", 800, 0.7]]});
  tone(v, {type: "sawtooth", f: 260, f1: 120, glide: 0.08, at: 0.01, d: 0.1, g: 0.15, filt: ["lowpass", 500, 1]});
});

// --- Creatures ---
const mobPitch = v => { v.pitch *= v.r(0.92, 1.1); };
sfx("mob_gnome_idle", v => {
  mobPitch(v);
  vox(v, {f0: [140, 128], from: "uh", to: "m", len: 0.11, g: 0.4, q: 7});
  vox(v, {f0: [132, 104], from: "uh", to: "m", len: 0.15, g: 0.4, q: 7, at: 0.17});
});
sfx("mob_gnome_hurt", v => {
  mobPitch(v);
  vox(v, {f0: [300, 220], from: "a", to: "o", len: 0.22, g: 0.45, vib: [9, 0.03]}); // one gnome: the same saw voice as its idle, hello and die (it had a square wave, a second voice)
  noise(v, {a: 0.002, d: 0.05, g: 0.1, filt: [["bandpass", 1800, 1]]});
});
sfx("mob_gnome_die", v => {
  mobPitch(v);
  vox(v, {f0: [260, 70], from: "a", to: "u", len: 0.8, g: 0.45, vib: [6, 0.05], r: 0.35});
});
sfx("mob_gnome_hello", v => {
  mobPitch(v);
  vox(v, {f0: [200, 240], from: "e", len: 0.11, g: 0.4});
  vox(v, {f0: [250, 330], from: "e", to: "o", len: 0.2, g: 0.4, at: 0.14, breath: 0.05});
});
// --- The races (bestiary/races.js): the same formant voice (vox) as the gnome, each in its own register. Gnome: idle near 140 Hz, hurt near 300. Orc: about
// 0.6 of the gnome's pitch, round vowels (o, a, u), a growl under the vowel (breath). Elf: about 1.3 of the gnome's pitch, bright vowels (e, i), a little vibrato.
sfx("mob_orc_idle", v => {
  mobPitch(v);
  vox(v, {f0: [86, 74], from: "o", to: "u", len: 0.3, g: 0.45, q: 6, breath: 0.04});
  vox(v, {f0: [80, 66], from: "u", to: "o", len: 0.34, g: 0.45, q: 6, at: 0.4, breath: 0.04});
});
sfx("mob_orc_hurt", v => {
  mobPitch(v);
  vox(v, {f0: [190, 120], from: "a", to: "o", len: 0.26, g: 0.5, vib: [9, 0.03], breath: 0.05});
  noise(v, {a: 0.002, d: 0.06, g: 0.1, filt: [["bandpass", 1100, 1]]});
});
sfx("mob_orc_die", v => {
  mobPitch(v);
  vox(v, {f0: [150, 42], from: "a", to: "u", len: 0.9, g: 0.5, vib: [6, 0.05], r: 0.35, breath: 0.05});
});
sfx("mob_orc_shout", v => {
  mobPitch(v);
  vox(v, {f0: [110, 170], from: "o", to: "a", len: 0.5, g: 0.55, vib: [8, 0.04], breath: 0.08});
  noise(v, {a: 0.02, d: 0.3, g: 0.1, filt: [["bandpass", 900, 1.2]]});
});
sfx("mob_elf_idle", v => {
  mobPitch(v);
  vox(v, {f0: [260, 300], from: "e", to: "i", len: 0.18, g: 0.35, q: 8, vib: [5, 0.02]});
  vox(v, {f0: [290, 240], from: "i", to: "e", len: 0.22, g: 0.35, q: 8, at: 0.26, vib: [5, 0.02]});
});
sfx("mob_elf_hurt", v => {
  mobPitch(v);
  vox(v, {f0: [420, 300], from: "e", to: "a", len: 0.22, g: 0.4, vib: [9, 0.03]});
  noise(v, {a: 0.002, d: 0.05, g: 0.08, filt: [["bandpass", 2200, 1]]});
});
sfx("mob_elf_die", v => {
  mobPitch(v);
  vox(v, {f0: [350, 120], from: "a", to: "i", len: 0.8, g: 0.4, vib: [6, 0.05], r: 0.35});
});

sfx("mob_fluffback_idle", v => {
  mobPitch(v);
  vox(v, {f0: [280, 240], from: "a", to: "e", len: 0.45, g: 0.4, vib: [15, 0.07], q: 6, a: 0.05});
});
sfx("mob_fluffback_hurt", v => {
  mobPitch(v);
  vox(v, {f0: [450, 300], from: "a", to: "ae", len: 0.25, g: 0.4, vib: [20, 0.07], q: 6});
});
sfx("mob_fluffback_die", v => {
  mobPitch(v);
  vox(v, {f0: [380, 110], from: "a", to: "o", len: 0.9, g: 0.4, vib: [14, 0.08], q: 6, r: 0.4});
});
sfx("mob_puddlehop_hop", v => {
  mobPitch(v);
  tone(v, {f: 180, f1: 520, glide: 0.07, d: 0.12, g: 0.4, filt: ["lowpass", 1500, 1]});
  tone(v, {f: 260, f1: 640, glide: 0.05, at: 0.06, d: 0.08, g: 0.15});
});
sfx("mob_puddlehop_hurt", v => {
  mobPitch(v);
  vox(v, {f0: [150, 90], wave: "pulse", from: "o", to: "a", len: 0.25, g: 0.45, vib: [28, 0.12], q: 6});
});
sfx("mob_waddler_squeak", v => {
  mobPitch(v);
  vox(v, {f0: [900, 1500], from: "i", len: 0.09, g: 0.35, q: 7});
  vox(v, {f0: [1100, 1700], from: "i", len: 0.07, g: 0.3, q: 7, at: 0.11});
});
sfx("mob_waddler_hurt", v => {
  mobPitch(v);
  vox(v, {f0: [1200, 600], from: "a", to: "i", len: 0.2, g: 0.35, q: 7, vib: [12, 0.04]});
});
sfx("mob_glowmoth_flutter", v => {
  mobPitch(v);
  grains(v, {n: 14, span: 0.3, f: 1200, q: 2, type: "bandpass", gd: 0.018, g: 0.1, jit: 0.1, color: "pink"});
  modal(v, {f: 2400, ratios: [1, 1.5], d: 0.5, g: 0.08, at: 0.12});
}, 0.5);
sfx("mob_mite_chitter", v => {
  mobPitch(v);
  const times = Array.from({length: 7}, (_, i) => i * 0.045 + v.r(0, 0.01));
  grains(v, {times, f: 3500, q: 4, gd: 0.012, g: 0.3, jit: 0.3});
  times.forEach((at, i) => tone(v, {type: "square", f: v.r(1800, 2600), at, d: 0.015, g: 0.06, filt: ["bandpass", 2400, 3]}));
});
sfx("mob_mite_bite", v => {
  mobPitch(v);
  noise(v, {a: 0.001, d: 0.04, g: 0.4, filt: [["highpass", 2500, 0.7]]});
  tone(v, {type: "sawtooth", f: 900, f1: 300, glide: 0.1, d: 0.12, g: 0.15, filt: ["bandpass", 1500, 2]});
});
sfx("mob_mite_die", v => {
  mobPitch(v);
  tone(v, {type: "square", f: 1400, f1: 200, glide: 0.3, d: 0.3, g: 0.12, filt: ["bandpass", 1500, 2, 300]});
  grains(v, {n: 8, span: 0.3, f: 3000, q: 4, gd: 0.012, g: 0.22, decel: true});
});
sfx("mob_sporeling_puff", v => {
  mobPitch(v);
  noise(v, {a: 0.01, d: 0.15, g: 0.3, filt: [["bandpass", 1000, 1.5, 400]]});
  tone(v, {f: 300, f1: 100, glide: 0.08, d: 0.12, g: 0.35});
});
sfx("mob_sporeling_hurt", v => {
  mobPitch(v);
  vox(v, {f0: [500, 300], from: "o", to: "i", len: 0.2, g: 0.35, q: 7});
  noise(v, {a: 0.01, d: 0.12, g: 0.12, filt: [["bandpass", 1000, 1.5, 400]]});
});
sfx("mob_boulderback_grumble", v => {
  mobPitch(v);
  noise(v, {color: "brown", len: 0.8, a: 0.15, r: 0.3, g: 0.5, filt: [["lowpass", 180, 0.7]]});
  vox(v, {f0: [55, 45], from: "o", len: 0.7, g: 0.4, q: 4, vib: [12, 0.05], a: 0.12});
});
sfx("mob_boulderback_stomp", v => {
  mobPitch(v);
  tone(v, {f: 70, f1: 35, glide: 0.2, d: 0.35, g: 0.7});
  noise(v, {color: "brown", a: 0.003, d: 0.2, g: 0.4, filt: [["lowpass", 300, 0.7]]});
  grains(v, {n: 4, span: 0.1, f: 1500, q: 1, gd: 0.03, g: 0.15});
});
sfx("mob_boulderback_die", v => {
  mobPitch(v);
  noise(v, {color: "brown", len: 1.4, a: 0.1, r: 0.6, g: 0.45, filt: [["lowpass", 220, 0.7, 90]]});
  vox(v, {f0: [60, 35], from: "o", len: 1.0, g: 0.35, q: 4, r: 0.5});
  grains(v, {n: 12, span: 1.0, at: 0.2, f: 1600, q: 1, gd: 0.04, g: 0.2, decel: true});
});
sfx("mob_nightkite_screech", v => {
  mobPitch(v);
  vox(v, {f0: [900, 2800], from: "i", to: "e", len: 0.9, g: 0.3, q: 8, vib: [8, 0.03], breath: 0.15, a: 0.15, r: 0.3});
  tone(v, {type: "sawtooth", f: 910, f1: 2830, glide: 0.8, len: 0.9, a: 0.15, g: 0.03, filt: ["bandpass", 2200, 3]});
}, 0.3);
sfx("mob_nightkite_dive", v => {
  mobPitch(v);
  tone(v, {type: "triangle", f: 3200, f1: 600, glide: 0.6, len: 0.65, a: 0.03, g: 0.18});
  noise(v, {len: 0.65, a: 0.05, g: 0.12, filt: [["bandpass", 2500, 2, 500]]});
});

// --- Animals ---
sfx("mob_dog_bark", v => {
  mobPitch(v);
  vox(v, {f0: [430, 250], from: "a", to: "o", len: 0.14, g: 0.5, q: 6, a: 0.008});
  noise(v, {a: 0.002, d: 0.05, g: 0.18, filt: [["bandpass", 1500, 1.2]]});
});
sfx("mob_dog_whine", v => {
  mobPitch(v);
  vox(v, {f0: [520, 940], from: "i", to: "e", len: 0.24, g: 0.35, q: 7, vib: [9, 0.03]});
  vox(v, {f0: [940, 480], from: "e", to: "o", len: 0.28, g: 0.32, q: 7, vib: [11, 0.04], at: 0.24});
});
sfx("mob_dog_pant", v => {
  mobPitch(v);
  grains(v, {n: 5, span: 0.45, f: 2600, q: 1, gd: 0.06, g: 0.1, color: "pink"});
});
sfx("mob_cat_meow", v => {
  mobPitch(v);
  vox(v, {f0: [560, 840], from: "ae", to: "a", len: 0.2, g: 0.35, q: 7, vib: [7, 0.03], a: 0.05});
  vox(v, {f0: [840, 520], from: "a", to: "o", len: 0.22, g: 0.3, q: 7, at: 0.2});
});
sfx("mob_cat_purr", v => {
  mobPitch(v);
  grains(v, {n: 24, span: 1, f: 170, q: 2, gd: 0.03, g: 0.3, jit: 0.1, color: "brown"});
  tone(v, {f: 62, len: 1, a: 0.1, r: 0.2, g: 0.08});
});
sfx("mob_sheep_baa", v => {
  mobPitch(v);
  vox(v, {f0: [340, 290], from: "ae", to: "a", len: 0.55, g: 0.4, q: 6, vib: [32, 0.1], a: 0.04});
});
sfx("mob_goat_bleat", v => {
  mobPitch(v);
  vox(v, {f0: [520, 380], from: "e", to: "ae", len: 0.4, g: 0.38, q: 6, vib: [40, 0.12], wave: "square", a: 0.03});
});
sfx("mob_horse_whinny", v => {
  mobPitch(v);
  vox(v, {f0: [520, 1100], from: "i", to: "e", len: 0.35, g: 0.35, q: 7, vib: [10, 0.03]});
  vox(v, {f0: [1100, 640], from: "e", to: "a", len: 0.4, g: 0.35, q: 7, vib: [22, 0.06], at: 0.33});
  noise(v, {a: 0.05, d: 0.5, g: 0.06, filt: [["bandpass", 2000, 1]]});
}, 0.2);
sfx("mob_deer_snort", v => {
  mobPitch(v);
  noise(v, {a: 0.01, d: 0.18, g: 0.4, filt: [["bandpass", 900, 1.2, 300]]});
  tone(v, {f: 140, f1: 90, glide: 0.12, d: 0.15, g: 0.25});
});
sfx("mob_finch_chirp", v => {
  mobPitch(v);
  [0, 0.09, 0.19].forEach(at => tone(v, {f: v.r(2900, 3300), f1: v.r(4000, 4600), glide: 0.04, at, d: 0.06, g: 0.2}));
}, 0, 0.6);

// Level corrections read off the offline test (peak and RMS of every sound). A name that does not exist throws at load.
const TRIMS = {
  gun_frost: 1.8, mob_glowmoth_flutter: 1.6, mob_mite_chitter: 2, mob_mite_die: 1.3,
  mob_sporeling_hurt: 0.6, mob_fluffback_hurt: 0.75, mob_fluffback_idle: 0.85, mob_fluffback_die: 0.85,
  mob_boulderback_grumble: 0.8, mob_boulderback_stomp: 0.8,
};

import {registerLowTideSfx} from "./worlds/lowtide/sounds.js";
import {registerAmateriaSfx} from "./worlds/amateria/sounds.js";
import {registerGapSfx} from "./gaps/index.js";
import {registerMoonSfx} from "./space/sounds.js";
import {registerRadiationSfx} from "./space/radsounds.js";
import {registerDustSfx} from "./space/dustsounds.js";
import {registerStaticSfx} from "./space/staticsounds.js";
import {registerBotSfx} from "./space/botsounds.js";
import {registerThrowableSfx} from "./throwables/sounds.js";
import {registerFarmSfx} from "./farm/sounds.js";
import {registerVoiceSfx} from "./bestiary/voices.js"; // the cries of a hit and a death, ten families
import {registerBestiarySfx} from "./bestiary/sounds.js"; // underground biomes
import {registerUndergroundSfx} from "./bestiary/underground/sounds.js"; // small: synthesized only, no recordings
import {registerGiantSfx} from "./giants/sounds.js";
import {registerCatSfx} from "./cats/sounds.js";
let library = null; // the promise of loadSfxLibrary
let libraryLoaded = false;
/** Set when the effect library has loaded: lets go of the decoded sound groups nobody has played for a while (sfx/samples.js). */
let releaseIdleSamples = null;
/** Set with it: bytes of decoded recordings held now (the memory ledger reads it, budget/sources.js), and the seconds a group may go unplayed (the memory governor lowers it under pressure; undefined: the library's own). */
let sampleBytesNow = () => 0, sampleIdleSeconds;
/** Seconds of audio clock between looks at the decoded sound groups. */
const SAMPLE_SWEEP_PERIOD = 30;

/**
 * Command (fills SFX). Loads the rest of the effect library, a chunk of its own that the page fetches beside the main
 * bundle: the material matrix, items, doors, machines, creatures, UI, sky and scenery (sfx/), birds and thunder
 * (sound/sfx.js), enemies, Ages and military sounds, and the recorded takes (sfx/samples.js). Later calls return the
 * same promise. A failed load rejects (the error shows in the console).
 *
 * @returns {Promise<{SFX_GROUPS: object, loadSamples: function, sampleCount: function, wantGroup: function, bankMemory: function, releaseIdleGroups: function}>}
 */
export function loadSfxLibrary() {
  library ??= Promise.all([
    import("./sound/sfx.js"), import("./enemies/sounds.js"), import("./ages/sounds.js"), import("./military/sounds.js"),
    import("./sfx/index.js"), import("./sfx/samples.js"), import("./arsenal/sounds.js"), import("./weapons/sounds.js"),
  ]).then(([sound, enemies, ages, military, lib, samples, arsenal, weaponSounds]) => {
    const synth = {tone, noise, grains, modal};
    sound.registerSoundSfx(sfx, synth); // birds, drips, rain ticks, thunder...
    registerAliveSfx(sfx, synth); // town bells and caravan bells heard from far (alive/sounds.js)
    enemies.registerEnemySfx(sfx, synth); // cave, castle and mushroom enemies
    ages.registerAgeSfx(sfx, synth); // linking, steam, sap and the dial
    registerLowTideSfx(sfx, synth); // Low Tide: the horn, the tide clock, gulls, coral, the sea coming in (worlds/lowtide/sounds.js)
    registerAmateriaSfx(sfx, synth); // Amateria: gong, knocks, chimes, creaks, the sea, clockwork, the orb's roll (worlds/amateria/sounds.js)
    registerGapSfx(sfx, synth); // hand tools and the other item gaps (gaps/)
    registerMoonSfx(sfx, synth); // the Moon creatures: thumps and thrums felt through the ground (space/sounds.js)
    registerRadiationSfx(sfx, synth); // the solar flare alarm, crackle and all clear (space/radsounds.js)
    registerDustSfx(sfx, synth); // the crackle of a dust storm on the suit radio (space/dustsounds.js)
    registerStaticSfx(sfx, synth); // a spark's tick and the hum of charged metal (space/staticsounds.js)
    registerBotSfx(sfx, synth); // the Coin-Op Cheese Robot: coin, boot beep, swing, power-down, jingle (space/botsounds.js)
    registerThrowableSfx(sfx, synth); // snowball throw, landing and scoop (throwables/sounds.js)
    registerFarmSfx(sfx, synth); // saddle (farm/sounds.js)
    registerSundrySfx(sfx, synth); // bell, anvil, copper, Skybeam (sundries/sounds.js)
    registerBestiarySfx(sfx, synth); // the bestiary's animals and the danger zone calls (bestiary/sounds.js)
    registerVoiceSfx(sfx, synth); // hurt and death cries by family: squeal, bark, hiss, roar, chirp, buzz, rumble, splat, clank, whimper (bestiary/voices.js)
    registerGiantSfx(sfx, synth); // the giants' steps, snores and hums, and the golden goose (giants/sounds.js)
    registerCatSfx(sfx, {...synth, vox}); // a kitten's mew, the hiss, the glad trill, the lynx's yowl and the big cats' growl and roar (cats/sounds.js)
    registerUndergroundSfx(sfx, synth); // the underground biomes (bestiary/underground/sounds.js)
    military.registerMilitarySfx(sfx, synth); // gun shots, reloads, bullet impacts, tank gun, engines
    registerBuddySfx(sfx, synth); // Buddyballs: throw, shakes, caught, break out, summon, recall (buddies/sounds.js)
    arsenal.registerArsenalSfx(sfx, synth); // the arsenal: bow, seeker, mortar, beam, lance, gauntlet, grenade
    weaponSounds.registerWeaponSfx(sfx, synth); // the front-line guns: carbine, battle rifle, machine gun, shotguns, suppressed, magnum, flamethrower, railgun (weapons/sounds.js)
    lib.registerSfxLibrary(sfx, {...synth, vox, perc, gate}); // material matrix, items, doors, machines, creatures, UI, sky, scenery
    for (const [name, trim] of Object.entries(TRIMS)) SFX[name].trim = trim;
    samples.registerSamples(sfx, SFX); // recorded versions; the synthesized ones stay as fallback until the takes are decoded
    registerTankArenaSfx(sfx, synth); // the Tank Arena: each weapon's shot and landing, the crawlers, turns, hits, win and loss (tankarena/sounds.js)
    lib.registerLayeredSfx(sfx, {...synth, vox, perc, gate}, SFX); // layered guns, reloads, impacts (sfx/guns.js); last, so they fall back to the recordings above
    libraryLoaded = true; releaseIdleSamples = samples.releaseIdleGroups; sampleBytesNow = () => samples.bankMemory().bytes;
    return {SFX_GROUPS: lib.SFX_GROUPS, loadSamples: samples.loadSamples, sampleCount: samples.sampleCount, wantGroup: samples.wantGroup, bankMemory: samples.bankMemory, releaseIdleGroups: samples.releaseIdleGroups};
  });
  return library;
}

// ---------------------------------------------------------------------------------------------------------------------
// Music instruments. Each takes a mood `m` (its output nodes and the kit) and a start time, builds a small graph that
// ends in a gain which is routed to the mood's dry / reverb / echo sends. Nodes end on their own (envelopes end at 0).
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Command. Sends a node to the mood: dry out (optionally panned), reverb send `wet`, echo send `echo`.
 *
 * @param {object} o - {pan -1..1, wet 0..1, echo 0..1}
 */
function route(m, node, o) {
  const {ctx} = m.k;
  let src = node;
  if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); node.connect(p); src = p; }
  src.connect(m.dry);
  for (const [amount, bus] of [[o.wet, m.rev], [o.echo, m.echo]]) {
    if (!amount) continue;
    const send = ctx.createGain();
    send.gain.value = amount;
    src.connect(send); send.connect(bus);
  }
}

/**
 * Command. Looping noise source for a music note, started at a random offset.
 */
function musicNoise(m, color, t, end) {
  const src = m.k.ctx.createBufferSource();
  src.buffer = m.k.noise[color];
  src.loop = true;
  src.start(t, m.k.rand() * (src.buffer.duration - 0.01));
  src.stop(end + 0.02);
  return src;
}

/**
 * Command. A decaying sine partial into `dest`.
 */
function partial(ctx, dest, t, f, peak, decay, cents = 0) {
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.frequency.value = f; osc.detune.value = cents;
  const end = perc(g.gain, t, peak, 0.002, decay);
  osc.connect(g); g.connect(dest);
  osc.start(t); osc.stop(end + 0.02);
}

const INST = {
  /** Command. Soft pluck: saw + triangle through a low-pass that closes quickly. o: {vel, ring (s), bright, wet, echo, pan}. */
  pluck(m, t, f, o) {
    const {ctx} = m.k, ring = o.ring ?? 1.4;
    const a = ctx.createOscillator(), b = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    a.type = "sawtooth"; b.type = "triangle";
    a.frequency.value = f; b.frequency.value = f * 1.004;
    lp.type = "lowpass"; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(Math.min(f * 7 * (o.bright ?? 1), 12000), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.6, 200), t + ring * 0.35);
    const end = perc(g.gain, t, (o.vel ?? 0.5) * 0.14, 0.004, ring);
    a.connect(lp); b.connect(lp); lp.connect(g);
    a.start(t); b.start(t); a.stop(end + 0.02); b.stop(end + 0.02);
    route(m, g, o);
  },
  /** Command. Bell: three inharmonic partials with long decay. o: {vel, ring, ratios, shimmer (detuned twin), wet, echo, pan}. */
  bell(m, t, f, o) {
    const {ctx} = m.k, ring = o.ring ?? 3, vel = (o.vel ?? 0.5) * 0.16;
    const ratios = o.ratios || [1, 2.76, 5.4], amps = [1, 0.4, 0.16, 0.08], decays = [1, 0.55, 0.3, 0.2];
    const out = ctx.createGain();
    ratios.forEach((r, i) => {
      if (f * r > ctx.sampleRate * 0.45) return;
      partial(ctx, out, t, f * r, vel * amps[i] * (o.shimmer ? 0.6 : 1), ring * decays[i], o.shimmer ? -9 : 0);
      if (o.shimmer) partial(ctx, out, t, f * r, vel * amps[i] * 0.6, ring * decays[i], 9);
    });
    route(m, out, o);
  },
  /** Command. Glassy chime: a brighter, harmonic-leaning bell. */
  glass(m, t, f, o) { INST.bell(m, t, f, {ring: 2, ...o, ratios: [1, 2.01, 3.97, 6.1]}); },
  /** Command. Marimba-like tap: sine plus a fast-dying 4x overtone. */
  marimba(m, t, f, o) {
    const {ctx} = m.k, out = ctx.createGain(), vel = (o.vel ?? 0.5) * 0.3;
    partial(ctx, out, t, f, vel, (o.ring ?? 0.7));
    partial(ctx, out, t, f * 4, vel * 0.35, 0.12);
    route(m, out, o);
  },
  /** Command. Breathy flute: triangle + faint octave, vibrato that fades in, band-passed breath noise. o: {vel, len (s)}. */
  flute(m, t, f, o) {
    const {ctx} = m.k, len = Math.max(o.len ?? 0.8, 0.4), vel = (o.vel ?? 0.5) * 0.16, rel = 0.22;
    const osc = ctx.createOscillator(), two = ctx.createOscillator(), twoGain = ctx.createGain();
    const lp = ctx.createBiquadFilter(), g = ctx.createGain(), breath = ctx.createGain(), bp = ctx.createBiquadFilter();
    osc.type = "triangle"; osc.frequency.value = f;
    two.frequency.value = f * 2; twoGain.gain.value = 0.15;
    lp.type = "lowpass"; lp.frequency.value = Math.min(f * 3.2, 9000); lp.Q.value = 0.5;
    const end = gate(g.gain, t, vel, 0.07, len + rel, rel);
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = 5.2;
    depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * 0.007, t + len * 0.6);
    lfo.connect(depth); depth.connect(osc.frequency);
    bp.type = "bandpass"; bp.frequency.value = Math.min(f * 2, 12000); bp.Q.value = 1.5;
    breath.gain.value = 0.35;
    const noiseSrc = musicNoise(m, "white", t, end);
    noiseSrc.connect(bp); bp.connect(breath); breath.connect(g);
    osc.connect(lp); two.connect(twoGain); twoGain.connect(lp); lp.connect(g);
    for (const n of [osc, two, lfo]) { n.start(t); n.stop(end + 0.02); }
    route(m, g, o);
  },
  /**
   * Command. Pad: detuned oscillators through one low-pass that opens and closes over the chord, slow attack, and a long
   * release that overlaps the next chord. o: {gain, cut: [lo, hi], waves, detune (cents), attack, release, shimmer (tremolo
   * depth), lfoRate, vib (vibrato cents), q, wet, echo}.
   */
  pad(m, t, freqs, len, o) {
    const {ctx} = m.k, rel = o.release ?? 3.2, total = len + rel, att = Math.min(o.attack ?? 2.4, len * 0.45);
    const [lo, hi] = o.cut || [500, 1800], waves = o.waves || ["sawtooth", "triangle"], detune = o.detune ?? 7;
    const lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = "lowpass"; lp.Q.value = o.q ?? 0.7;
    lp.frequency.setValueAtTime(lo, t);
    lp.frequency.linearRampToValueAtTime(hi, t + total * 0.5);
    lp.frequency.linearRampToValueAtTime(lo, t + total);
    const end = gate(g.gain, t, (o.gain ?? 0.1) / Math.sqrt(freqs.length * waves.length), att, total, rel);
    lp.connect(g);
    let out = g;
    const starts = [];
    if (o.shimmer) {
      const trem = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
      trem.gain.value = 1 - o.shimmer;
      lfo.frequency.value = o.lfoRate ?? 4.5; depth.gain.value = o.shimmer;
      lfo.connect(depth); depth.connect(trem.gain); g.connect(trem);
      out = trem; starts.push(lfo);
    }
    let vib = null;
    if (o.vib) {
      const lfo = ctx.createOscillator();
      vib = ctx.createGain();
      lfo.frequency.value = 5.1; vib.gain.value = o.vib;
      lfo.connect(vib); starts.push(lfo);
    }
    for (const f of freqs) {
      waves.forEach((type, j) => {
        const osc = ctx.createOscillator();
        osc.type = type; osc.frequency.value = f;
        osc.detune.value = (j % 2 ? 1 : -1) * detune * (0.6 + m.k.rand() * 0.8);
        if (vib) vib.connect(osc.detune);
        osc.connect(lp);
        starts.push(osc);
      });
    }
    for (const n of starts) { n.start(t); n.stop(end + 0.05); }
    route(m, out, o);
  },
  /** Command. Hand-drum-like tap made of tuned noise and a short pitched body. kind: "doum" | "tak" | "ka". */
  tap(m, t, kind, vel, tune = 1) {
    const {ctx} = m.k, out = ctx.createGain();
    const burst = (d, g, filterType, f, q) => {
      const src = musicNoise(m, "white", t, t + d + 0.05), flt = ctx.createBiquadFilter(), env = ctx.createGain();
      flt.type = filterType; flt.frequency.value = f * tune; flt.Q.value = q;
      perc(env.gain, t, g * vel, 0.001, d);
      src.connect(flt); flt.connect(env); env.connect(out);
    };
    if (kind === "doum") {
      const osc = ctx.createOscillator(), env = ctx.createGain();
      osc.frequency.setValueAtTime(170 * tune, t); osc.frequency.exponentialRampToValueAtTime(95 * tune, t + 0.12);
      const end = perc(env.gain, t, 0.3 * vel, 0.002, 0.38);
      osc.connect(env); env.connect(out); osc.start(t); osc.stop(end + 0.02);
      burst(0.05, 0.12, "lowpass", 400, 0.7);
    } else if (kind === "tak") {
      burst(0.07, 0.2, "bandpass", 2200, 4);
      partial(ctx, out, t, 500 * tune, 0.04 * vel, 0.05);
    } else burst(0.04, 0.14, "bandpass", 3600, 3);
    route(m, out, {wet: 0.15, pan: (m.k.rand() - 0.5) * 0.4});
  },
  /** Command. Low heartbeat-like thump. */
  pulse(m, t, f, vel) {
    const {ctx} = m.k, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.frequency.setValueAtTime(f * 1.5, t); osc.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    const end = perc(g.gain, t, 0.3 * vel, 0.005, 0.9);
    osc.connect(g); osc.start(t); osc.stop(end + 0.02);
    route(m, g, {wet: 0.3});
  },
  /** Command. Short low bass hit (saw, closing low-pass) plus a sine sub. o: {vel, len}. */
  bass(m, t, f, o) {
    const {ctx} = m.k, saw = ctx.createOscillator(), sub = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    saw.type = "sawtooth"; saw.frequency.value = f; sub.frequency.value = f;
    lp.type = "lowpass"; lp.Q.value = 2;
    lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(180, t + 0.12);
    const end = perc(g.gain, t, (o.vel ?? 0.5) * 0.22, 0.004, o.len ?? 0.2);
    saw.connect(lp); lp.connect(g); sub.connect(g);
    saw.start(t); sub.start(t); saw.stop(end + 0.02); sub.stop(end + 0.02);
    route(m, g, {wet: 0.1});
  },
  /** Command. Short, bright chord stab (saw + square, filter sweeping down). */
  stab(m, t, freqs, vel) {
    const {ctx} = m.k, lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = "lowpass"; lp.Q.value = 3;
    lp.frequency.setValueAtTime(3500, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.18);
    const end = perc(g.gain, t, vel * 0.12 / Math.sqrt(freqs.length), 0.003, 0.3);
    lp.connect(g);
    for (const f of freqs) for (const type of ["sawtooth", "square"]) {
      const osc = ctx.createOscillator();
      osc.type = type; osc.frequency.value = f; osc.detune.value = type === "square" ? 6 : -6;
      osc.connect(lp); osc.start(t); osc.stop(end + 0.02);
    }
    route(m, g, {wet: 0.25});
  },
  /** Command. Quiet hi-hat tick. */
  hat(m, t, vel) {
    const {ctx} = m.k, src = musicNoise(m, "white", t, t + 0.08), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    hp.type = "highpass"; hp.frequency.value = 7000;
    perc(g.gain, t, 0.1 * vel, 0.001, 0.03);
    src.connect(hp); hp.connect(g);
    route(m, g, {pan: (m.k.rand() - 0.5) * 0.5});
  },
  /** Command. Bubble: a sine that bends up, soft. */
  bubble(m, t, f, vel) {
    const {ctx} = m.k, osc = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    osc.frequency.setValueAtTime(f, t); osc.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.09);
    lp.type = "lowpass"; lp.frequency.value = 900;
    const end = perc(g.gain, t, 0.25 * vel, 0.004, 0.15);
    osc.connect(lp); lp.connect(g); osc.start(t); osc.stop(end + 0.02);
    route(m, g, {wet: 0.3, pan: (m.k.rand() - 0.5) * 0.8});
  },
  /**
   * Command. Continuous drone that runs until the mood is disposed. o: {oct, parts: [[ratio, wave, amp]], g, cut, lfo, wet}.
   */
  drone(m, o) {
    const {ctx} = m.k, f = mtof(m.spec.root + (o.oct || 0)), t = m.t;
    const parts = o.parts || [[1, "sawtooth", 1], [1.005, "sawtooth", 0.7], [0.5, "sine", 0.8]];
    const norm = 1 / parts.reduce((a, p) => a + p[2], 0), level = o.g ?? 0.1;
    const lp = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
    lp.type = "lowpass"; lp.frequency.value = o.cut ?? 300; lp.Q.value = 0.8;
    g.gain.value = level;
    const oscs = parts.map(([ratio, type, amp]) => {
      const osc = ctx.createOscillator(), a = ctx.createGain();
      osc.type = type; osc.frequency.value = f * ratio; a.gain.value = amp * norm;
      osc.connect(a); a.connect(lp); osc.start(t);
      return osc;
    });
    lfo.frequency.value = o.lfo ?? 0.06; lfoGain.gain.value = level * 0.35;
    lfo.connect(lfoGain); lfoGain.connect(g.gain); lfo.start(t);
    lp.connect(g);
    route(m, g, {wet: o.wet ?? 0.3});
    m.stops.push(() => { for (const n of [...oscs, lfo]) n.stop(); });
  },
};

// ---------------------------------------------------------------------------------------------------------------------
// Music layers. Each layer = {init?(m, L, S), step(m, L, S, step, t)}; L is its spec entry, S its private state.
// The mood steps once per eighth note (or sixteenth when stepsPerBeat is 4) and layers decide what to play.
// ---------------------------------------------------------------------------------------------------------------------

const CELLS = [[2, 2, 4], [1, 1, 2, 4], [3, 1, 2, 2], [2, 1, 1, 4], [4, 4], [2, 2, 2, 2], [1, 1, 1, 1, 4], [6, 2], [3, 3, 2], [2, 4, 2]];
const CELLS_SLOW = [[4], [3, 5], [4, 4], [2, 6], [6, 2], [5, 3, 4]];
const CELLS_FAST = [[1, 1, 2, 1, 1, 2], [2, 1, 1, 2, 2], [1, 1, 1, 1, 2, 2], [3, 1, 2, 2], [2, 2, 1, 1, 2], [1, 2, 1, 4]];
const CELLS_LONG = [[6, 4], [8], [4, 4, 4], [3, 3, 6], [6, 2, 6]];
const MOTION = [-2, -1, -1, 1, 1, 2, -3, 3]; // scale steps a melody can move by (mostly stepwise)

/**
 * Query (advances the random generator). Builds the notes of one phrase starting at `step`.
 *
 * @returns {{events: {step, midi, dur}[], cell: number[], deltas: number[], end: number}}
 */
function buildPhrase(m, L, S, step) {
  const {rand} = m.k, cells = L.cells || CELLS, notes = S.notes;
  const reuse = S.last && rand() < 0.35; // repeating a contour makes the fragment feel like a motif
  const cell = reuse ? S.last.cell : cells[Math.floor(rand() * cells.length)];
  const deltas = reuse ? S.last.deltas : cell.map(() => MOTION[Math.floor(rand() * MOTION.length)]);
  const pcs = m.chord ? m.chord.s.map(s => (((m.spec.root + s) % 12) + 12) % 12) : null;
  const starts = notes.map((n, i) => i).filter(i => !pcs || pcs.includes(notes[i] % 12));
  const pool = starts.length ? starts : notes.map((n, i) => i);
  let idx = pool[Math.floor(rand() * pool.length)], cursor = step;
  const events = cell.map((dur, j) => {
    if (j > 0) idx = clamp(idx + deltas[j], 0, notes.length - 1);
    const ev = {step: cursor, midi: notes[idx], dur: j === cell.length - 1 ? dur * 1.3 : dur};
    cursor += dur;
    return ev;
  });
  return {events, cell, deltas, end: cursor};
}

/** Pure function. Integer in [lo, hi] from a uniform random number. @example randInt([3, 5], 0.99) // 5 */
const randInt = ([lo, hi], u) => lo + Math.floor(u * (hi - lo + 1));

const LAYERS = {
  /** Sparse melodic fragments from the scale: rhythm cells, stepwise motion, repeated contours, rests between phrases. */
  melody: {
    init(m, L, S) {
      const {root, scale} = m.spec;
      S.notes = scaleNotes(root, scale, root + L.lo, root + L.hi);
      S.events = [];
      S.next = L.start ?? randInt([2, 8], m.k.rand());
      S.last = null;
    },
    step(m, L, S, step, t) {
      const {rand} = m.k;
      while (S.events.length && S.events[0].step <= step) {
        const ev = S.events.shift();
        INST[L.inst](m, t + rand() * 0.015, mtof(ev.midi), {
          vel: (L.vel ?? 0.5) * (0.8 + rand() * 0.35), len: ev.dur * m.stepDur, ring: L.ring, bright: L.bright,
          shimmer: L.shimmer, wet: L.wet ?? 0.4, echo: L.echo ?? 0, pan: (rand() - 0.5) * (L.pan ?? 1),
        });
      }
      if (S.events.length || step < S.next) return;
      if (m.quiet) { S.next = step + m.stepsPerBar; return; }
      const phrase = buildPhrase(m, L, S, step);
      S.events = phrase.events; S.last = phrase;
      const gap = randInt(L.gap, rand()) * (1.5 - 0.8 * m.music.intensity);
      S.next = phrase.end + Math.round(gap);
    },
  },
  /** A sustained chord at every chord change. */
  pad: {
    step(m, L, S, step, t) {
      if (!m.chordNew) return;
      const root = m.spec.root + (L.oct || 0), tones = m.chord.s.slice(0, L.voices || 4);
      const freqs = tones.map(s => mtof(root + s));
      if (L.spread) for (const s of tones.slice(0, 2)) freqs.push(mtof(root + 12 + s));
      INST.pad(m, t, freqs, m.chordLen * m.stepDur, L);
    },
  },
  /** The chord's root note as a single plucked tone. */
  root: {
    step(m, L, S, step, t) {
      if (!m.chordNew || m.k.rand() > (L.prob ?? 1)) return;
      INST[L.inst](m, t, mtof(m.spec.root + L.oct + m.chord.s[0]), {vel: L.vel ?? 0.5, ring: L.ring, wet: L.wet ?? 0.3});
    },
  },
  /** Arpeggio over the chord tones, in bursts of a few bars separated by silence. */
  arp: {
    init(m, L, S) { S.on = true; S.until = m.stepsPerBar * randInt(L.on, m.k.rand()); S.i = 0; S.dir = 1; },
    step(m, L, S, step, t) {
      const {rand} = m.k, {root} = m.spec;
      if (step >= S.until) {
        S.on = !S.on;
        S.until = step + m.stepsPerBar * randInt(S.on ? L.on : L.off, rand());
      }
      if (!S.on || m.quiet || rand() > L.prob) return;
      const tones = [];
      for (let oct = 0; oct < 4; oct++) for (const s of m.chord.s) {
        const midi = root + L.lo + (((s - L.lo) % 12) + 12) % 12 + 12 * oct;
        if (midi <= root + L.hi) tones.push(midi);
      }
      tones.sort((a, b) => a - b);
      S.i += S.dir;
      if (S.i >= tones.length - 1 || S.i <= 0 || rand() < 0.12) S.dir = -S.dir;
      S.i = clamp(S.i, 0, tones.length - 1);
      INST[L.inst](m, t + rand() * 0.01, mtof(tones[S.i]), {vel: (L.vel ?? 0.4) * (0.7 + rand() * 0.5), wet: L.wet, echo: L.echo, pan: (rand() - 0.5) * 1.2});
    },
  },
  /** A continuous drone for the whole life of the mood. */
  drone: {init(m, L) { INST.drone(m, L); }, step() {}},
  /** A hand-drum pattern of one bar that mutates now and then. */
  perc: {
    init(m, L, S) {
      S.pattern = ["doum", 0, 0, "tak", 0, "ka", 0, 0, "doum", 0, "tak", 0, 0, "ka", 0, "tak"];
    },
    step(m, L, S, step, t) {
      const {rand} = m.k, pos = step % S.pattern.length;
      if (pos === 0 && rand() < 0.6) S.pattern[Math.floor(rand() * S.pattern.length)] = ["doum", "tak", "ka", 0, 0][Math.floor(rand() * 5)];
      const kind = S.pattern[pos];
      if (kind) INST.tap(m, t, kind, (m.quiet ? 0.4 : 0.8) * (0.7 + rand() * 0.4), L.tune ?? 1);
    },
  },
  /** Slow low heartbeat thumps at random intervals. */
  pulse: {
    init(m, L, S) { S.next = 4; },
    step(m, L, S, step, t) {
      if (step < S.next) return;
      const f = mtof(m.spec.root + (L.oct || 0));
      INST.pulse(m, t, f, 0.9);
      INST.pulse(m, t + 0.38, f, 0.55);
      S.next = step + randInt(L.every, m.k.rand());
    },
  },
  /** Random low bubbles. */
  bubbles: {
    step(m, L, S, step, t) {
      const {rand} = m.k;
      if (m.quiet || rand() > L.prob) return;
      INST.bubble(m, t + rand() * m.stepDur, mtof(m.spec.root + L.lo + Math.floor(rand() * 18)), 0.5 + rand() * 0.5);
    },
  },
  /** Combat: a low pulse that thickens with intensity, hats, and chord stabs that climb the scale. */
  combat: {
    init(m, L, S) { S.rise = 0; },
    step(m, L, S, step, t) {
      const {rand} = m.k, I = m.music.intensity, pos = step % m.stepsPerBar, {root, scale} = m.spec;
      if (pos === 0) S.rise = (S.rise + 1) % 8;
      const f = mtof(root + 12);
      const hit = pos % 8 === 0 || (I > 0.3 && pos % 4 === 0) || (I > 0.55 && pos % 4 === 2) || (I > 0.8 && rand() < 0.45);
      if (hit) INST.bass(m, t, f * (pos === 10 && I > 0.5 ? 1.5 : 1), {vel: 0.5 + 0.5 * I, len: 0.2});
      if (I > 0.4 && pos % 2 === 0) INST.hat(m, t, 0.4 + 0.6 * I * (pos % 4 === 2 ? 1 : 0.6));
      const stabAt = {0: 0, 6: 2, 10: 4}[pos];
      if (I > 0.45 && stabAt !== undefined) {
        const degree = S.rise + stabAt, n = scale.length;
        const note = d => root + 24 + 12 * Math.floor(d / n) + scale[d % n];
        INST.stab(m, t, [note(degree), note(degree + 2)].map(mtof), 0.5 + 0.5 * I);
      }
    },
  },
  /**
   * The title tune: eight bars with a lead melody, then a two-bar breather. Chords, bass and a loose pluck arpeggio sit
   * under it; the lead switches between pluck-and-bell and flute on each pass. The tune ends on an open half cadence (D over G).
   */
  song: {
    step(m, L, S, step, t) {
      const {rand} = m.k, bar = Math.floor(step / TITLE_BAR_STEPS) % TITLE_BARS.length, pos = step % TITLE_BAR_STEPS;
      const pass = Math.floor(step / (TITLE_BAR_STEPS * TITLE_BARS.length)), b = TITLE_BARS[bar], root = m.spec.root;
      if (pos === 0) {
        const len = TITLE_BAR_STEPS * m.stepDur;
        INST.pad(m, t, b.chord.map(s => mtof(root + s)), len, {gain: 0.1, cut: [500, 1700], attack: 0.9, release: 1.8, wet: 0.5});
        INST.marimba(m, t, mtof(b.bass), {vel: 0.7, ring: 1.2, wet: 0.3});
      }
      const lead = b.melody.find(([at]) => at === pos);
      if (lead) {
        const [, midi, dur] = lead, len = dur * m.stepDur;
        if (pass % 2 === 0) {
          INST.pluck(m, t, mtof(midi), {vel: 0.62, ring: 1.6, bright: 1.2, wet: 0.45});
          INST.bell(m, t, mtof(midi + 12), {vel: 0.18, ring: 2.2, wet: 0.6});
        } else {
          INST.flute(m, t, mtof(midi), {vel: 0.62, len, wet: 0.5, echo: 0.15});
          INST.bell(m, t, mtof(midi + 12), {vel: 0.14, ring: 2.2, wet: 0.6});
        }
      }
      if (!b.melody.length) { // breather: a few bells from the major pentatonic scale
        if (rand() < 0.14) INST.bell(m, t, mtof(root + 12 + [0, 2, 4, 7, 9][Math.floor(rand() * 5)] + 12 * Math.floor(rand() * 2)), {vel: 0.3, ring: 3, wet: 0.7, pan: rand() - 0.5});
      } else if (rand() < (pos % 2 === 0 ? 0.55 : 0.2)) { // accompaniment arpeggio under the tune
        const midi = root + b.chord[Math.floor(rand() * b.chord.length)];
        INST.pluck(m, t, mtof(midi < root - 3 ? midi + 12 : midi), {vel: 0.26, ring: 1.0, wet: 0.4, pan: (rand() - 0.5) * 0.8});
      }
    },
  },
};

const TITLE_BAR_STEPS = 8;
// Chords are semitones above C4, bass is a MIDI note, melody events are [step in bar, MIDI note, length in steps].
const TITLE_BARS = [
  {chord: [0, 4, 7, 11], bass: 48, melody: [[0, 76, 2], [2, 79, 2], [4, 81, 3], [7, 79, 1]]},
  {chord: [-3, 0, 4, 7], bass: 45, melody: [[0, 76, 2], [2, 72, 2], [4, 74, 2], [6, 76, 2]]},
  {chord: [-7, -3, 0, 4], bass: 41, melody: [[0, 77, 2], [2, 81, 2], [4, 79, 3], [7, 77, 1]]},
  {chord: [-5, -1, 2, 5], bass: 43, melody: [[0, 76, 2], [2, 74, 2], [4, 74, 4]]},
  {chord: [0, 4, 7, 11], bass: 48, melody: [[0, 76, 2], [2, 79, 2], [4, 84, 3], [7, 83, 1]]},
  {chord: [-8, -5, -1, 4], bass: 40, melody: [[0, 79, 2], [2, 76, 2], [4, 74, 2], [6, 76, 2]]},
  {chord: [-7, -3, 0, 4], bass: 41, melody: [[0, 77, 2], [2, 76, 2], [4, 74, 2], [6, 72, 2]]},
  {chord: [-5, -1, 2, 5], bass: 43, melody: [[0, 71, 2], [2, 74, 4]]},
  {chord: [-7, -3, 0, 4], bass: 41, melody: []},
  {chord: [-5, 0, 2, 7], bass: 43, melody: []},
];

// ---------------------------------------------------------------------------------------------------------------------
// Moods. root = tonic MIDI note, scale = melody scale, chords = [{s: semitones above root, w: weight}], bars = chord length
// range in bars, silence = chance a chord passes with no melody. Layer lo/hi are semitone offsets from root.
// ---------------------------------------------------------------------------------------------------------------------

const MAJOR_PENT = [0, 2, 4, 7, 9], MAJOR = [0, 2, 4, 5, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10], PHRYGIAN_DOMINANT = [0, 1, 4, 5, 7, 8, 10], WHOLE_TONE = [0, 2, 4, 6, 8, 10];
const MINOR = [0, 2, 3, 5, 7, 8, 10], LOCRIAN = [0, 1, 3, 5, 6, 8, 10], HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11], LYDIAN_PENT = [0, 2, 4, 7, 9, 11];

const MOODS = {
  title: {bpm: 76, root: 60, layers: [{type: "song"}]},
  meadow: {
    bpm: 88, root: 62, scale: MAJOR_PENT, bars: [2, 3], silence: 0.1,
    chords: [{s: [0, 4, 7, 11, 14], w: 3}, {s: [5, 9, 12, 16], w: 2}, {s: [7, 11, 14], w: 2}, {s: [9, 12, 16, 19], w: 2}, {s: [2, 5, 9, 12], w: 1}],
    layers: [
      {type: "pad", oct: -12, voices: 4, gain: 0.1, cut: [500, 1900], attack: 2.5, wet: 0.5},
      {type: "melody", inst: "pluck", lo: 12, hi: 26, gap: [5, 14], vel: 0.6, wet: 0.45, ring: 1.5, start: 2},
      {type: "melody", inst: "marimba", lo: -12, hi: 2, gap: [10, 26], vel: 0.5, cells: CELLS_SLOW, wet: 0.3},
      {type: "root", inst: "marimba", oct: -24, prob: 0.8, vel: 0.5},
    ],
  },
  forest: {
    bpm: 70, root: 57, scale: DORIAN, bars: [2, 4], silence: 0.12,
    chords: [{s: [0, 3, 7, 10], w: 3}, {s: [5, 9, 12, 16], w: 2}, {s: [10, 14, 17, 21], w: 2}, {s: [2, 5, 9, 12], w: 1}, {s: [7, 10, 14], w: 1}],
    layers: [
      {type: "pad", oct: -12, voices: 4, gain: 0.12, cut: [350, 1100], waves: ["sawtooth", "sawtooth"], detune: 12, vib: 7, attack: 3.2, release: 4, wet: 0.5},
      {type: "melody", inst: "flute", lo: 12, hi: 26, gap: [6, 18], vel: 0.6, wet: 0.5, echo: 0.2, start: 3},
      {type: "melody", inst: "pluck", lo: 0, hi: 12, gap: [14, 30], vel: 0.35, cells: CELLS_SLOW, wet: 0.3, ring: 1.2},
      {type: "root", inst: "marimba", oct: -24, prob: 0.7, vel: 0.5},
    ],
  },
  snow: {
    bpm: 58, root: 65, scale: LYDIAN, bars: [2, 4], silence: 0.2,
    chords: [{s: [0, 4, 7, 11, 14], w: 3}, {s: [2, 6, 9, 12], w: 2}, {s: [7, 11, 14], w: 1}, {s: [4, 7, 11, 14], w: 1}],
    layers: [
      {type: "pad", oct: 0, voices: 4, gain: 0.08, cut: [1200, 3000], waves: ["sine", "triangle"], attack: 3.5, wet: 0.7},
      {type: "melody", inst: "bell", lo: 12, hi: 31, gap: [8, 24], vel: 0.5, cells: CELLS_SLOW, wet: 0.8, ring: 4, start: 2},
      {type: "melody", inst: "glass", lo: 24, hi: 36, gap: [18, 44], vel: 0.3, cells: CELLS_SLOW, wet: 0.9, ring: 3},
    ],
  },
  desert: {
    bpm: 96, stepsPerBeat: 4, root: 50, scale: PHRYGIAN_DOMINANT, bars: [2, 3], silence: 0.08,
    chords: [{s: [0, 4, 7], w: 3}, {s: [1, 5, 8], w: 2}, {s: [0, 4, 7, 10], w: 2}, {s: [5, 8, 12], w: 1}],
    layers: [
      {type: "drone", oct: -12, g: 0.08, cut: 450, parts: [[1, "sawtooth", 1], [1.5, "sawtooth", 0.4], [0.5, "sine", 0.8]], lfo: 0.08},
      {type: "perc", tune: 1},
      {type: "pad", oct: -12, voices: 3, gain: 0.06, cut: [300, 900], waves: ["sawtooth", "sawtooth"], attack: 2, wet: 0.4},
      {type: "melody", inst: "pluck", lo: 12, hi: 26, gap: [10, 28], vel: 0.6, cells: CELLS_FAST, wet: 0.3, ring: 0.9, bright: 1.4, start: 6},
      {type: "melody", inst: "flute", lo: 12, hi: 24, gap: [30, 70], vel: 0.45, cells: CELLS_LONG, wet: 0.5, start: 40},
    ],
  },
  swamp: {
    bpm: 56, root: 50, scale: WHOLE_TONE, bars: [2, 4], silence: 0.15,
    chords: [{s: [0, 4, 8], w: 2}, {s: [2, 6, 10], w: 2}, {s: [0, 6, 10], w: 1}, {s: [4, 8, 12], w: 1}],
    layers: [
      {type: "pad", oct: -12, voices: 3, gain: 0.12, cut: [220, 650], waves: ["sawtooth", "sawtooth"], detune: 18, q: 1.5, shimmer: 0.3, lfoRate: 0.35, attack: 3, wet: 0.4},
      {type: "melody", inst: "pluck", lo: 0, hi: 14, gap: [3, 9], vel: 0.5, cells: CELLS_SLOW, wet: 0.3, ring: 1.2, bright: 0.5, start: 2},
      {type: "bubbles", prob: 0.08, lo: -12},
      {type: "drone", oct: -24, g: 0.06, cut: 200, lfo: 0.05},
    ],
  },
  night: {
    bpm: 56, root: 57, scale: MINOR, bars: [3, 5], silence: 0.2,
    chords: [{s: [0, 3, 7, 10], w: 3}, {s: [8, 12, 15, 19], w: 2}, {s: [5, 8, 12, 15], w: 2}, {s: [3, 7, 10, 14], w: 1}],
    layers: [
      {type: "pad", oct: -12, voices: 4, gain: 0.12, cut: [300, 1200], attack: 3.5, release: 4, wet: 0.6},
      {type: "melody", inst: "bell", lo: 12, hi: 28, gap: [12, 30], vel: 0.45, cells: CELLS_SLOW, wet: 0.8, ring: 3.5, start: 3},
      {type: "drone", oct: -24, g: 0.05, cut: 200, parts: [[1, "sine", 1], [2, "sine", 0.3]], lfo: 0.04},
    ],
  },
  cave: {
    bpm: 50, root: 52, scale: PHRYGIAN, bars: [4, 8], silence: 0,
    chords: [{s: [0, 7], w: 2}, {s: [0, 1, 7], w: 1}, {s: [0, 5, 7], w: 1}],
    layers: [
      {type: "drone", oct: -12, g: 0.1, cut: 400, parts: [[1, "sine", 1], [1.5, "sine", 0.4], [2.01, "sine", 0.25]], lfo: 0.04, wet: 0.5},
      {type: "pad", oct: -12, voices: 2, gain: 0.04, cut: [200, 500], waves: ["sine", "triangle"], attack: 5, release: 5, wet: 0.7},
      {type: "melody", inst: "bell", lo: 24, hi: 40, gap: [8, 24], vel: 0.4, cells: [[2], [1], [3]], wet: 0.9, echo: 0.7, ring: 2.5, start: 2},
    ],
  },
  deep: {
    bpm: 48, root: 36, scale: LOCRIAN, bars: [3, 6], silence: 0.1,
    chords: [{s: [0, 6, 7], w: 2}, {s: [0, 1, 6], w: 2}, {s: [0, 3, 6], w: 1}],
    layers: [
      {type: "drone", oct: 0, g: 0.14, cut: 220, parts: [[1, "sawtooth", 1], [1.004, "sawtooth", 0.8], [0.5, "sine", 0.9], [1.414, "sine", 0.25]], lfo: 0.05, wet: 0.3},
      {type: "pad", oct: 0, voices: 3, gain: 0.1, cut: [120, 380], waves: ["sawtooth", "sawtooth"], detune: 15, attack: 4, release: 4, wet: 0.5},
      {type: "pulse", oct: 12, every: [10, 22]},
      {type: "melody", inst: "bell", lo: 12, hi: 24, gap: [26, 60], vel: 0.3, cells: [[3], [6]], wet: 0.8, ring: 5, start: 12},
    ],
  },
  fungus: {
    bpm: 64, root: 60, scale: LYDIAN_PENT, bars: [2, 3], silence: 0.1,
    chords: [{s: [0, 4, 7, 11, 14], w: 3}, {s: [2, 6, 9, 12], w: 2}, {s: [4, 7, 11, 14], w: 2}, {s: [9, 12, 16, 19], w: 2}],
    layers: [
      {type: "pad", oct: 0, voices: 4, gain: 0.1, cut: [900, 2800], detune: 14, waves: ["sawtooth", "sawtooth"], shimmer: 0.3, lfoRate: 4.2, attack: 3, wet: 0.7},
      {type: "melody", inst: "bell", lo: 12, hi: 30, gap: [3, 10], vel: 0.5, shimmer: true, wet: 0.8, ring: 3, start: 2},
      {type: "melody", inst: "glass", lo: 24, hi: 40, gap: [8, 22], vel: 0.28, cells: CELLS_SLOW, wet: 0.8, ring: 2.5},
    ],
  },
  crystal: {
    bpm: 104, root: 67, scale: LYDIAN_PENT, bars: [2, 4], silence: 0.06,
    chords: [{s: [0, 4, 7, 11, 14], w: 3}, {s: [9, 12, 16, 19], w: 2}, {s: [5, 9, 12, 16], w: 2}, {s: [7, 11, 14, 17], w: 1}],
    layers: [
      {type: "arp", inst: "glass", lo: 12, hi: 36, prob: 0.7, on: [2, 4], off: [1, 2], vel: 0.45, wet: 0.7, echo: 0.2},
      {type: "pad", oct: 0, voices: 4, gain: 0.07, cut: [2000, 5000], waves: ["sine", "sine"], attack: 3, wet: 0.8},
      {type: "melody", inst: "bell", lo: 24, hi: 38, gap: [10, 26], vel: 0.35, cells: CELLS_SLOW, wet: 0.8, ring: 3},
    ],
  },
  sky: {
    bpm: 72, root: 60, scale: MAJOR, bars: [2, 4], silence: 0.1,
    chords: [{s: [0, 4, 7, 11, 14], w: 3}, {s: [5, 9, 12, 16, 19], w: 2}, {s: [7, 12, 14, 19], w: 1}, {s: [9, 12, 16, 19, 23], w: 2}, {s: [2, 5, 9, 12, 16], w: 1}],
    layers: [
      {type: "pad", oct: -12, voices: 5, gain: 0.11, cut: [600, 2600], spread: true, attack: 3, release: 4, wet: 0.6},
      {type: "pad", oct: 12, voices: 3, gain: 0.04, cut: [1500, 4000], waves: ["sine", "sine"], attack: 3.5, wet: 0.8},
      {type: "melody", inst: "flute", lo: 12, hi: 28, gap: [4, 12], vel: 0.6, cells: CELLS_LONG, wet: 0.6, echo: 0.25, start: 3},
      {type: "melody", inst: "bell", lo: 24, hi: 40, gap: [10, 26], vel: 0.3, cells: CELLS_SLOW, wet: 0.8, ring: 3},
    ],
  },
  combat: {
    bpm: 120, stepsPerBeat: 4, root: 38, scale: HARMONIC_MINOR, bars: [2, 4], silence: 0,
    chords: [{s: [0, 3, 7], w: 3}, {s: [8, 12, 15], w: 2}, {s: [1, 5, 8], w: 1}, {s: [5, 8, 12], w: 1}],
    layers: [
      {type: "drone", oct: 0, g: 0.1, cut: 300, parts: [[1, "sawtooth", 1], [1.005, "sawtooth", 0.7], [1.414, "sine", 0.3]], lfo: 0.1},
      {type: "combat"},
    ],
  },
};

/** Names of the music moods (plus "off"), for validation. */
const MOOD_NAMES = ["off", ...Object.keys(MOODS)];

// ---------------------------------------------------------------------------------------------------------------------
// Ambience layers: continuous, cross-faded. A builder returns {out: GainNode, stops: nodes to stop, tick?(t)}.
// ---------------------------------------------------------------------------------------------------------------------

const AMBIENCE_NAMES = ["wind", "water", "lava", "cave", "night", "rain"];
const AMBIENCE_IDLE_SECONDS = 6; // a layer that stayed silent this long is torn down
const AMBIENCE_ROOM_SEND = 0.22;
const LONG_REVERB_SECONDS = 4.2; // music reverb
const ROOM_REVERB_SECONDS = 1.3; // effects and ambience reverb

/**
 * Command. A started, looping noise source.
 */
function loopNoise(k, color, t) {
  const src = k.ctx.createBufferSource();
  src.buffer = k.noise[color]; src.loop = true;
  src.start(t, k.rand() * (src.buffer.duration - 0.01));
  return src;
}

/**
 * Command. A sine LFO that adds `depth` (in the target's units) to an AudioParam; pushed onto `stops`.
 */
function addLfo(k, stops, target, rate, depth, t) {
  const lfo = k.ctx.createOscillator(), g = k.ctx.createGain();
  lfo.frequency.value = rate; g.gain.value = depth;
  lfo.connect(g); g.connect(target); lfo.start(t);
  stops.push(lfo);
}

/**
 * Command. noise source -> filter -> gain -> dest. Returns the gain node (its .gain can take LFOs).
 */
function noiseBand(k, stops, dest, t, {color, type, f, q = 0.7, g}) {
  const src = loopNoise(k, color, t), flt = k.ctx.createBiquadFilter(), out = k.ctx.createGain();
  flt.type = type; flt.frequency.value = f; flt.Q.value = q; out.gain.value = g;
  src.connect(flt); flt.connect(out); out.connect(dest);
  stops.push(src);
  return {flt, out};
}

/**
 * Command. One decaying sine blip (a drop, a bubble) that bends from f to f1.
 */
function blip(k, dest, t, f, f1, peak, decay) {
  const osc = k.ctx.createOscillator(), g = k.ctx.createGain();
  osc.frequency.setValueAtTime(f, t); osc.frequency.exponentialRampToValueAtTime(f1, t + Math.min(decay, 0.08));
  const end = perc(g.gain, t, peak, 0.003, decay);
  osc.connect(g); g.connect(dest); osc.start(t); osc.stop(end + 0.02);
}

/**
 * Command. A very short filtered noise tick (crackle).
 */
function tick(k, dest, t, f, peak) {
  const src = k.ctx.createBufferSource(), flt = k.ctx.createBiquadFilter(), g = k.ctx.createGain();
  src.buffer = k.noise.white;
  flt.type = "highpass"; flt.frequency.value = f;
  const end = perc(g.gain, t, peak, 0.001, 0.012);
  src.connect(flt); flt.connect(g); g.connect(dest);
  src.start(t, k.rand() * (src.buffer.duration - 0.1)); src.stop(end + 0.01);
}

/**
 * Pure function. Waiting time to the next random event for a Poisson process with the given mean (s).
 *
 * @param {number} u - uniform random number in (0, 1)
 * @example nextEventIn(0.14, Math.exp(-1)) // 0.14
 */
const nextEventIn = (mean, u) => -mean * Math.log(Math.max(u, 1e-6));

/**
 * Command. Calls `emit(at)` for each random event (mean spacing `mean` s) that falls before t + LOOKAHEAD.
 * State lives in `S.next`.
 */
function poisson(S, t, mean, rand, emit) {
  requirePositive("poisson mean", mean); requireFinite("poisson", t); // a mean of 0 makes events arrive with no time between them
  if (S.next === undefined || S.next < t - 0.5) S.next = t + nextEventIn(mean, rand());
  while (S.next < t + LOOKAHEAD) { emit(S.next); S.next += nextEventIn(mean, rand()); }
}

const AMBIENCE = {
  wind(k, out, t, stops) {
    // One character: a broad low rush that swells in slow gusts (about 22 s and 6 s apart, so it never sits at one level) and a faint, broad air
    // band over it. (It used to carry a narrow whistle, Q 9, that wandered between 950 and 1850 Hz: it sounded like a voice and drew the ear.)
    const a = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 380, q: 0.6, g: 1.3});
    addLfo(k, stops, a.flt.frequency, 0.09, 150, t);
    addLfo(k, stops, a.out.gain, 0.17, 0.2, t);
    addLfo(k, stops, a.out.gain, 0.045, 0.45, t);
    const w = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 1100, q: 2, g: 0.06});
    addLfo(k, stops, w.flt.frequency, 0.11, 150, t);
    addLfo(k, stops, w.out.gain, 0.045, 0.03, t);
    return {};
  },
  water(k, out, t, stops) {
    const lap = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 700, g: 1.6});
    addLfo(k, stops, lap.out.gain, 0.31, 0.4, t);
    const trickle = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 1800, q: 2.5, g: 0.4});
    addLfo(k, stops, trickle.out.gain, 0.8, 0.2, t);
    const S = {};
    return {tick(now) { poisson(S, now, 0.14, k.rand, at => { const f = 700 + k.rand() * 1200; blip(k, out, at, f, f * 1.8, 0.08 + 0.08 * k.rand(), 0.07); }); }};
  },
  lava(k, out, t, stops) {
    const rumble = noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 160, g: 2.6});
    addLfo(k, stops, rumble.out.gain, 0.13, 0.6, t);
    const bubbles = {}, crackle = {};
    return {tick(now) {
      poisson(bubbles, now, 0.8, k.rand, at => {
        const f = 70 + k.rand() * 90;
        blip(k, out, at, f * 1.4, f * 0.7, 0.35, 0.22);
        tick(k, out, at, 400, 0.05);
      });
      poisson(crackle, now, 0.15, k.rand, at => tick(k, out, at, 4000 + k.rand() * 2000, 0.04 + 0.04 * k.rand()));
    }};
  },
  cave(k, out, t, stops) {
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 170, g: 2.2});
    for (const [f, g] of [[55, 0.1], [82.7, 0.06]]) {
      const osc = k.ctx.createOscillator(), gain = k.ctx.createGain();
      osc.frequency.value = f; gain.gain.value = g;
      osc.connect(gain); gain.connect(out); osc.start(t);
      addLfo(k, stops, gain.gain, 0.05, g * 0.4, t);
      stops.push(osc);
    }
    const S = {};
    return {tick(now) {
      poisson(S, now, 3.5, k.rand, at => {
        const f = 1400 + k.rand() * 1000;
        blip(k, out, at, f, f * 1.9, 0.3, 0.15);
        blip(k, out, at + 0.23, f, f * 1.9, 0.1, 0.12); // a faint second drop, as if echoed
      });
    }};
  },
  night(k, out, t, stops) {
    noiseBand(k, stops, out, t, {color: "brown", type: "lowpass", f: 220, g: 1.2});
    for (const [f, pulseRate, chirpRate] of [[4100, 28, 0.9], [4500, 31, 1.15], [4900, 33, 1.4]]) {
      const carrier = k.ctx.createOscillator(), am = k.ctx.createGain(), chirp = k.ctx.createGain(), square = k.ctx.createOscillator();
      const smooth = k.ctx.createBiquadFilter(), depth = k.ctx.createGain(), level = k.ctx.createGain();
      carrier.frequency.value = f * (0.97 + k.rand() * 0.06);
      am.gain.value = 0.5;
      addLfo(k, stops, am.gain, pulseRate, 0.5, t); // buzz of the wings
      chirp.gain.value = 0.5;
      square.type = "square"; square.frequency.value = chirpRate;
      smooth.type = "lowpass"; smooth.frequency.value = 40;
      depth.gain.value = 0.5;
      square.connect(smooth); smooth.connect(depth); depth.connect(chirp.gain); // chirp groups
      level.gain.value = 0.07;
      carrier.connect(am); am.connect(chirp); chirp.connect(level); level.connect(out);
      carrier.start(t); square.start(t);
      stops.push(carrier, square);
    }
    return {};
  },
  rain(k, out, t, stops) {
    const hiss = noiseBand(k, stops, out, t, {color: "white", type: "highpass", f: 800, g: 0.45});
    const top = k.ctx.createBiquadFilter();
    top.type = "lowpass"; top.frequency.value = 9000;
    hiss.out.disconnect(); hiss.out.connect(top); top.connect(out);
    const rumble = noiseBand(k, stops, out, t, {color: "pink", type: "bandpass", f: 350, q: 0.5, g: 0.8});
    addLfo(k, stops, rumble.out.gain, 0.05, 0.25, t);
    return {};
  },
};

// ---------------------------------------------------------------------------------------------------------------------
// createAudio
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Command (creates the audio object; touches no audio hardware until `startContext`).
 *
 * @param {object} [options]
 * @param {BaseAudioContext} [options.context] - use this (e.g. an OfflineAudioContext, for tests) instead of a live
 *   AudioContext. `startContext()` then treats it as running, and time only advances through `update(dt)`.
 * @param {number} [options.seed] - seed the random generator (repeatable sounds in tests)
 * @param {boolean} [options.dynamics=true] - false skips the compressor, limiter and soft clipper (to measure raw levels)
 * @param {number} [options.fadeSeconds=4] - music cross-fade time; ambience fades use a fifth of it
 * @returns {object} audio: {startContext, setVolumes, setListener, play, setAmbience, setMusic, update, names, ready, moods, stats, running}
 */
export function createAudio({context = null, seed = null, dynamics = true, fadeSeconds = MUSIC_FADE} = {}) {
  const rand = seed === null ? Math.random : mulberry32(seed);
  const virtual = context !== null;
  let ctx = null, kit = null, bus = null, clock = 0;
  let space = null, occluder = null, dynamicReverb = true; // dynamic room acoustics (sound/); `occluder(x, y, z, listener) -> {gain, cutoff}`
  const volumes = {master: 0.8, sfx: 1, music: 0.6, ambience: 0.7, voice: 1, wind: 1, whoosh: 0.5}; // wind: a multiplier of every wind sound (the ambience wind, gusts, the glider's wind, a ride's wind) on top of the buses above; whoosh: the rush of blocks passing close at speed (sound/whoosh.js), on the sfx bus
  const listener = {x: 0, y: 0, z: 0, yaw: 0};
  const voices = [];
  const chokes = new Map(); // choke group -> its last voice
  let acoustics = null, duckFloor = 1, duckUntil = 0; // acoustics: `() => description of the listener's place` (sound/index.js)
  const music = {want: {mood: "off", intensity: 0.5}, intensity: 0.5, mood: "off", current: null, fading: []};
  let nextSampleSweep = 0; // audio clock time of the next look at the decoded sound groups
  const ambience = {target: Object.fromEntries(AMBIENCE_NAMES.map(n => [n, 0])), layers: {}, dirty: false};
  const ready = loadSfxLibrary(); // start fetching the effect library now

  /** Query. True when sounds can be scheduled (started and the context is running). */
  const isLive = () => ctx !== null && (virtual || ctx.state === "running");
  /** Query. The audio clock in seconds (the virtual clock for a provided context). */
  const now = () => (virtual ? clock : ctx.currentTime);

  /** Command. Builds the shared graph: buses, reverbs, echo, master dynamics. */
  function buildGraph() {
    const gain = (value = 1) => { const g = ctx.createGain(); g.gain.value = value; return g; };
    const b = {mix: gain(), voice: gain(), sfx: gain(), sfxWet: gain(), spaceWet: gain(), emit: gain(), music: gain(), musicWet: gain(), amb: gain(), master: gain(), echoIn: gain(), duck: gain()};
    const longRev = ctx.createConvolver(), roomRev = ctx.createConvolver(), longReturn = gain(0.9), roomReturn = gain(0.7);
    longRev.buffer = impulseResponse(ctx, LONG_REVERB_SECONDS, rand);
    roomRev.buffer = impulseResponse(ctx, ROOM_REVERB_SECONDS, rand);
    b.duck.connect(b.mix); // ambience and emitters reach the mix through the ducker
    for (const bus_ of [b.sfx, b.music, b.voice]) bus_.connect(b.mix);
    b.emit.connect(b.duck);
    space = createSpace(ctx, rand); // dynamic room reverb, ambience filter, underwater filter (sound/space.js)
    b.amb.connect(space.ambIn); space.ambOut.connect(b.duck); b.spaceWet.connect(space.input); space.output.connect(b.mix);
    const emitSend = gain(EMIT_SPACE_SEND);
    b.emit.connect(emitSend); emitSend.connect(space.input);
    const ambSend = gain(AMBIENCE_ROOM_SEND);
    b.sfxWet.connect(roomRev); b.amb.connect(ambSend); ambSend.connect(roomRev); roomRev.connect(roomReturn); roomReturn.connect(b.mix);
    ambSend.connect(space.input); // ambience also gets the reverb of the place
    b.roomReturn = roomReturn; b.roomReturnLevel = 0.7;
    b.musicWet.connect(longRev); longRev.connect(longReturn); longReturn.connect(b.mix);
    // echo: a feedback delay with a darkening filter in the loop (a delay of 0.43 s is far above the 128-sample minimum)
    const delay = ctx.createDelay(1), damp = ctx.createBiquadFilter(), feedback = gain(0.42), echoOut = gain(0.6);
    delay.delayTime.value = 0.43; damp.type = "lowpass"; damp.frequency.value = 2600;
    b.echoIn.connect(delay); delay.connect(damp); damp.connect(feedback); feedback.connect(delay); damp.connect(echoOut); echoOut.connect(b.music);
    if (dynamics) {
      const comp = ctx.createDynamicsCompressor(), limiter = ctx.createDynamicsCompressor(), clip = ctx.createWaveShaper();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.22;
      limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.06;
      clip.curve = softClipCurve(2049); clip.oversample = "2x";
      b.mix.connect(space.master); space.masterGain.connect(comp); comp.connect(limiter); limiter.connect(clip); clip.connect(b.master);
    } else { b.mix.connect(space.master); space.masterGain.connect(b.master); }
    b.master.connect(ctx.destination);
    return b;
  }

  /** Command. Pushes the volume settings to the buses (smoothed, so sliders do not crackle). */
  function applyVolumes(immediate) {
    const t = now();
    const set = (param, value) => (immediate ? param.setValueAtTime(value, t) : param.setTargetAtTime(value, t, SFX_VOLUME_TAU));
    set(bus.master.gain, volumes.master);
    set(bus.voice.gain, volumes.voice);
    set(bus.sfx.gain, volumes.sfx); set(bus.sfxWet.gain, volumes.sfx); set(bus.spaceWet.gain, dynamicReverb ? volumes.sfx : 0);
    set(bus.emit.gain, volumes.ambience * EMIT_TRIM);
    set(bus.roomReturn.gain, dynamicReverb ? 0 : bus.roomReturnLevel); // the fixed room reverb is the fallback when dynamic reverb is off
    set(bus.music.gain, volumes.music * MUSIC_TRIM); set(bus.musicWet.gain, volumes.music * MUSIC_TRIM);
    set(bus.amb.gain, volumes.ambience * AMBIENCE_TRIM);
  }

  // ----- sound effects -----

  /** Command. Releases a finished voice's nodes. */
  function releaseVoice(voice) { for (const n of voice.nodes) n.disconnect(); }

  /**
   * Command. Forgets every voice that ended and disconnects its nodes. (A provided context is pre-scheduled in one go
   * before it renders, so there nothing is disconnected; the voice is only forgotten.)
   */
  function sweepVoices(t) {
    for (let i = voices.length - 1; i >= 0; i--) {
      if (voices[i].end + VOICE_LINGER < t) { if (!virtual) releaseVoice(voices[i]); voices.splice(i, 1); }
    }
  }

  /** Command. Fades a voice out quickly (voice cap); it is released a moment later by sweepVoices. */
  function dropVoice(voice, t) {
    voice.head.gain.setTargetAtTime(0, t, DROP_RELEASE / 4);
    voice.end = t + DROP_RELEASE; voice.level = 0; voice.dropping = true;
  }

  /**
   * Command. Plays a sound effect once.
   *
   * @param {string} name - one of `audio.names`; unknown names throw
   * @param {object} [o] - {x, y, z: world position (positional when x is given), volume = 1, pitch = 1}
   * @param {{late: boolean}|null} [held] - internal: the play is the second try of a play held back for a decode (`holdPlay`); late = it
   *   waited FIRST_PLAY_LATE, so the run plays its fallback if the recording is still missing
   */
  function play(name, o = {}, held = null) {
    const def = SFX[name];
    if (!def && !libraryLoaded) return; // the effect library is still arriving (it starts loading at boot, before any click can unlock audio)
    if (!def) throw new Error(`audio.play: unknown sound "${name}"`);
    if (!isLive()) return;
    if (!held && def.share !== undefined && rand() >= def.share) return; // a crowd sound: only this share of plays is heard (sfx/mix.js); a held play already passed
    const t = now();
    let level = (o.volume ?? 1) * def.trim, cutoff = 0, pan = 0, dist = 0;
    if (o.x !== undefined) {
      const dx = o.x - listener.x, dy = (o.y ?? listener.y) - listener.y, dz = (o.z ?? listener.z) - listener.z, d = Math.hypot(dx, dy, dz);
      const reach = def.range ?? MAX_DISTANCE, near = d * MAX_DISTANCE / reach; // a ranged sound at d falls off like a plain one at `near`
      if (d >= reach) return;
      level *= distanceGain(near);
      cutoff = distanceCutoff(near); pan = panFor(dx, dz, listener.yaw);
      dist = d;
      if (level < MIN_AUDIBLE) return; // walls only make it quieter: no occlusion work for a sound already too faint
      const heard = occluder && dynamicReverb && o.occlude !== false ? occluder(o.x, o.y ?? listener.y, o.z ?? listener.z, listener) : null; // walls between source and listener
      if (heard) { level *= heard.gain; cutoff = Math.min(cutoff, heard.cutoff); }
    }
    if (!Number.isFinite(level)) throw new Error(`audio.play: bad volume or position for "${name}"`);
    if (level < MIN_AUDIBLE) return;
    sweepVoices(t);
    const live = voices.filter(v => !v.dropping);
    if (def.poly) { // copies of one sound together are capped (sfx/mix.js says why); the nearest win
      const same = live.filter(v => v.name === name), {play: room, drop} = crowdVerdict(same.map(v => v.level), level, def.poly);
      if (!room) return;
      if (drop >= 0) dropVoice(same[drop], t);
    }
    if (live.length >= MAX_VOICES) {
      const quietest = live.reduce((a, b) => (b.level < a.level ? b : a)); // ties keep the older one
      if (quietest.level > level) return; // everything playing is louder than this one
      dropVoice(quietest, t);
    }
    const head = ctx.createGain();
    head.gain.value = level;
    const late = def.range ? dist / SPEED_OF_SOUND : 0; // a far shot is heard after it is seen
    const v = {
      k: kit, out: head, t: t + (virtual ? 0 : START_DELAY) + (o.delay ?? 0) + late, pitch: o.pitch ?? 1, end: 0, lowpass: 0, rand, o,
      r: (lo, hi) => lo + rand() * (hi - lo), pick: list => list[Math.floor(rand() * list.length)],
      dist, acoustics, send: 1, // distance in blocks (0 = at the listener); `acoustics()` describes the listener's place (sound/index.js); a run may raise `send`
      chokeOut: null, keep: 0, // a choke group's voice: layers sent to `chokeOut` fade when the next play of the group starts; `keep` = end of the rest
    };
    v.end = v.t;
    v.noWait = held?.late ?? false;
    const nodes = [head];
    if (def.choke) { v.chokeOut = ctx.createGain(); v.chokeOut.connect(head); nodes.push(v.chokeOut); }
    def.run(v);
    if (v.wait) { // a recording of the sound is being decoded: nothing of this voice reaches the mix (head is not connected); the play is made again
      for (const n of nodes) n.disconnect();
      holdPlay(name, o, v.wait);
      return null;
    }
    let tail = head;
    const chain = node => { tail.connect(node); nodes.push(node); tail = node; };
    const lowpassHz = cutoff ? Math.min(cutoff, v.lowpass || cutoff) : v.lowpass;
    if (lowpassHz) { const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = lowpassHz; lp.Q.value = 0.5; chain(lp); }
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; chain(p); }
    tail.connect(bus.sfx);
    if (def.wet) { const w = ctx.createGain(); w.gain.value = def.wet; tail.connect(w); w.connect(bus.sfxWet); nodes.push(w); }
    if (dynamicReverb) { const s = ctx.createGain(); s.gain.value = (def.wet || SPACE_SEND) * (o.reverb ?? 1) * v.send; tail.connect(s); s.connect(bus.spaceWet); nodes.push(s); } // the room decides how much of it comes back
    const voice = {name, head, nodes, end: v.end, level, dropping: false, chokeGain: v.chokeOut, keep: v.keep};
    voices.push(voice);
    if (def.choke) { const last = chokes.get(def.choke); if (last && last.end > v.t) stopVoice(last, v.t); chokes.set(def.choke, voice); }
    if (def.duck) duckAmbience(def.duck * Math.min(1, level), v.t);
    return voice;
  }

  /**
   * Command. Holds back a play whose recording is being decoded and makes it again once: when the decode is done (the recording plays, late
   * by the decode time), or after FIRST_PLAY_LATE seconds if it is not done by then (the sound's fallback plays). A decode that fails
   * rejects `decode` unhandled: the error reaches the console, and the late try plays the fallback.
   *
   * @param {string} name
   * @param {object} o - the options of the play
   * @param {Promise} decode - the decode of the missing group (sfx/samples.js wantGroup)
   */
  function holdPlay(name, o, decode) {
    let done = false;
    const again = late => { if (!done) { done = true; play(name, o, {late}); } };
    decode.then(() => again(false));
    setTimeout(() => again(true), FIRST_PLAY_LATE * 1000);
  }

  /**
   * Command (async). Decodes the bytes of an audio file (ogg opus, mp3, wav) into a buffer at the context's rate.
   *
   * @param {ArrayBuffer} bytes
   * @returns {Promise<AudioBuffer>}
   */
  function decode(bytes) {
    if (!ctx) throw new Error("audio.decode: audio is not started");
    return ctx.decodeAudioData(bytes);
  }

  /**
   * Command. Plays a decoded recording (speech) on the voice bus: dry, not positional, level set by the `voice` volume under `master`.
   * Throws when audio is not running (check `running` first).
   *
   * @param {AudioBuffer} buffer - from `decode`
   * @param {{onEnd?: Function}} [o] - `onEnd` runs once, when the clip has ended or has been stopped
   * @returns {{seconds: number, stop: Function}} `stop()` fades it out quickly
   */
  function playClip(buffer, {onEnd} = {}) {
    if (!isLive()) throw new Error("audio.playClip: audio is not running");
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffer;
    src.connect(gain); gain.connect(bus.voice);
    src.onended = () => { src.disconnect(); gain.disconnect(); onEnd?.(); };
    src.start();
    const stop = () => { const t = now(); gain.gain.setTargetAtTime(0, t, CLIP_STOP_TAU); src.stop(t + CLIP_STOP_AFTER); };
    return {seconds: buffer.duration, stop};
  }

  /**
   * Command. Fades a voice out from time `t` (a choke group, or a reload that was cancelled); it is released by sweepVoices. A choke-group
   * voice fades only its choke node.
   *
   * @param {{head: GainNode, end: number}} voice - as returned by `play`
   * @param {number} [t] - audio time (default now)
   */
  function stopVoice(voice, t = now()) {
    if (voice.end <= t) return;
    const g = (voice.chokeGain ?? voice.head).gain; // a choke voice keeps what was not sent to its choke node (a casing still lands)
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0, t, CHOKE_TAU);
    voice.end = Math.max(voice.chokeGain ? voice.keep : 0, t + CHOKE_TAU * 6);
  }

  /**
   * Command. Pushes the ambience and the emitters down by `amount` (0..1) at time t, holds, and lets them come back (a gunshot or a blast
   * masks the birds and the wind; without it a firefight sits on top of an unchanged bed).
   */
  function duckAmbience(amount, t) {
    const g = bus.duck.gain, floor = 1 - Math.min(1, amount);
    if (floor >= duckFloor && t < duckUntil) return; // already ducked at least this far
    duckFloor = floor; duckUntil = t + DUCK_HOLD;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(floor, t, DUCK_ATTACK);
    g.setTargetAtTime(1, t + DUCK_HOLD, DUCK_RELEASE / 3);
  }

  // ----- music -----

  /** Command. Starts a mood: creates its output gains and fades them in. */
  function startMood(name) {
    const spec = MOODS[name], t = now(), gain = () => { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); return g; };
    const stepsPerBeat = spec.stepsPerBeat || 2;
    const m = {
      name, spec, k: kit, music, dry: gain(), rev: gain(), echo: gain(), stops: [], chord: null, chordNew: false, chordEnd: 0,
      chordLen: 0, quiet: false, step: 0, t: t + (virtual ? 0 : 0.1), stepsPerBar: 4 * stepsPerBeat, stepDur: 60 / spec.bpm / stepsPerBeat,
    };
    m.dry.connect(bus.music); m.rev.connect(bus.musicWet); m.echo.connect(bus.echoIn);
    for (const g of [m.dry, m.rev, m.echo]) g.gain.setTargetAtTime(1, t, fadeSeconds / 5);
    m.ls = spec.layers.map(() => ({}));
    spec.layers.forEach((L, i) => LAYERS[L.type].init?.(m, L, m.ls[i]));
    return m;
  }

  /** Command. Fades a mood out; it is torn down later by tickMusic. */
  function fadeOutMood(m) {
    const t = now();
    for (const g of [m.dry, m.rev, m.echo]) g.gain.setTargetAtTime(0, t, fadeSeconds / 5);
    m.until = t + fadeSeconds * 1.5;
    music.fading.push(m);
  }

  /** Command. Stops a mood's drones and disconnects it. */
  function disposeMood(m) {
    for (const stop of m.stops) stop();
    for (const g of [m.dry, m.rev, m.echo]) g.disconnect();
  }

  /** Command. Picks the next chord (weighted, never the same twice) and marks it new for this step. */
  function nextChord(m) {
    const {spec, k} = m;
    m.chord = m.chord ? spec.chords[pickWeighted(spec.chords.map(c => (c === m.chord ? 0 : c.w)), k.rand())] : spec.chords[0];
    m.chordLen = randInt(spec.bars, k.rand()) * m.stepsPerBar;
    m.chordEnd = m.step + m.chordLen;
    m.chordNew = true;
    m.quiet = m.step > 0 && k.rand() < spec.silence;
  }

  /** Command. Runs every layer for one step of the mood at time m.t. */
  function stepMood(m) {
    m.chordNew = false;
    if (m.spec.chords && m.step >= m.chordEnd) nextChord(m);
    m.spec.layers.forEach((L, i) => LAYERS[L.type].step(m, L, m.ls[i], m.step, m.t));
  }

  /** Command. Switches to the wanted mood (cross-fade). */
  function switchMood() {
    if (music.current) fadeOutMood(music.current);
    else music.intensity = music.want.intensity; // starting from silence: no slow glide from the old value
    music.mood = music.want.mood;
    music.current = music.mood === "off" ? null : startMood(music.mood);
  }

  /** Command. Schedules music steps up to LOOKAHEAD ahead of the audio clock and tears down faded moods. */
  function tickMusic(t) {
    const m = music.current;
    if (m) {
      if (m.t < t - 0.1) m.t = t + 0.02; // the page was hidden: skip ahead instead of flooding the scheduler
      requirePositive("tickMusic step length", m.stepDur); // a step of 0 seconds never reaches t + LOOKAHEAD
      while (m.t < t + LOOKAHEAD) { stepMood(m); m.t += m.stepDur; m.step += 1; }
    }
    for (let i = music.fading.length - 1; i >= 0; i--) {
      if (t >= music.fading[i].until) { disposeMood(music.fading[i]); music.fading.splice(i, 1); }
    }
  }

  // ----- ambience -----

  /** Command. Creates a layer's nodes. */
  function buildLayer(name, t) {
    const out = ctx.createGain(), stops = [];
    out.gain.setValueAtTime(0, t);
    out.connect(bus.amb);
    return {out, stops, ...AMBIENCE[name](kit, out, t, stops), silentSince: null};
  }

  /** Command. Fades layers to their target levels, creating them when first needed. */
  function applyAmbience(t) {
    for (const name of AMBIENCE_NAMES) {
      const target = ambience.target[name];
      let layer = ambience.layers[name];
      if (!layer && target > 0.001) layer = ambience.layers[name] = buildLayer(name, t);
      if (!layer) continue;
      layer.out.gain.setTargetAtTime(target * AMBIENCE_LAYER_TRIM[name] * (name === "wind" ? volumes.wind : 1), t, fadeSeconds / 5);
      if (target > 0.001) layer.silentSince = null; else if (layer.silentSince === null) layer.silentSince = t;
    }
    ambience.dirty = false;
  }

  /** Command. Runs layer event schedulers and tears down layers that stayed silent. */
  function tickAmbience(t) {
    for (const [name, layer] of Object.entries(ambience.layers)) {
      layer.tick?.(t);
      if (layer.silentSince !== null && t - layer.silentSince > AMBIENCE_IDLE_SECONDS) {
        for (const n of layer.stops) n.stop();
        layer.out.disconnect();
        delete ambience.layers[name];
      }
    }
  }

  // ----- the public object -----

  /** Command. Applies stored music and ambience wishes once the context can run. */
  function reconcile() {
    if (music.want.mood !== music.mood) switchMood();
    if (ambience.dirty) applyAmbience(now());
  }

  /**
   * Command. Creates (first call) and resumes the AudioContext. Call from a user gesture (click, key); calling it again
   * is harmless. Settings made before startContext (volumes, ambience, music) are kept and applied now.
   *
   * @returns {boolean} true when the context is running (a first call can return false for a few milliseconds; the next
   *   call, or `audio.running`, says true)
   */
  function startContext() {
    if (ctx === null) {
      ctx = virtual ? context : new (window.AudioContext || window.webkitAudioContext)({latencyHint: "interactive"});
      kit = buildKit(ctx, rand);
      if (!virtual) loadSfxLibrary().then(lib => lib.loadSamples(ctx)); // recorded effects: the first-seconds groups, then the small ones; a play that needs one still decoding waits for it (sfx/samples.js; a failure rejects loudly, in the console)
      bus = buildGraph();
      applyVolumes(true);
    }
    if (!virtual && ctx.state !== "running") ctx.resume();
    if (isLive()) reconcile();
    return isLive();
  }

  return {
    startContext,
    /** Command. Sets any of {master, sfx, music, ambience, voice, wind} (each 0..1), live. `voice` is the bus of recorded speech (playClip); `wind` scales every wind sound (`audio.volumes.wind`). */
    setVolumes(v) {
      for (const [key, value] of Object.entries(v)) {
        if (!(key in volumes)) throw new Error(`audio.setVolumes: unknown channel "${key}"`);
        if (!Number.isFinite(value)) throw new Error(`audio.setVolumes: ${key} is not a number`);
        volumes[key] = clamp(value, 0, 1);
      }
      if (ctx) applyVolumes(false);
      if ("wind" in v) { ambience.dirty = true; if (isLive()) reconcile(); } // the wind layer's level follows the wind volume
    },
    /** Command. Camera position and yaw (0 looks to -z). Cheap; call every frame. */
    setListener({x, y, z, yaw}) { listener.x = x; listener.y = y; listener.z = z; listener.yaw = yaw; },
    play,
    decode,
    playClip,
    stopVoice,
    /** Command. Sets the function that describes the listener's place for effects that depend on it (gun tails, slapback, casings): `() => {sky, rt60, echoes, floor}` (sound/index.js), or null. */
    setAcoustics(fn) { acoustics = fn; },
    /** Command. Sets the function that tests walls between a sound and the listener: `(x, y, z, listener) => {gain, cutoff}` (sound/index.js). */
    setOccluder(fn) { occluder = fn; },
    /** Command. Dynamic reverb on (room reverb from the surroundings, occlusion, indoor and underwater filters) or off (the fixed room reverb). */
    setDynamicReverb(on) {
      dynamicReverb = !!on;
      if (space) { space.setEnabled(dynamicReverb); applyVolumes(false); }
    },
    /** Query. The acoustic space (sound/space.js) once the context exists, else null. */
    get space() { return space; },
    /** Query. What the soundscape needs to build its own nodes: {ctx, kit, bus, now, rand, listener, virtual}; null until startContext. */
    get internals() { return ctx ? {ctx, kit, bus, now, rand, listener, virtual, volumes} : null; },
    /** Query. The live volume settings {master, sfx, music, ambience, voice, wind} (read-only by convention: change them with setVolumes). */
    get volumes() { return volumes; },
    /** Command. Sets continuous layer levels, each 0..1: {wind, water, lava, cave, night, rain}. Missing keys keep their level. */
    setAmbience(levels) {
      for (const [name, value] of Object.entries(levels)) {
        if (!AMBIENCE_NAMES.includes(name)) throw new Error(`audio.setAmbience: unknown layer "${name}"`);
        ambience.target[name] = clamp(value, 0, 1);
      }
      ambience.dirty = true;
      if (isLive()) reconcile();
    },
    /** Command. Chooses the music: mood (see `audio.moods`) and intensity 0..1. Changing the mood cross-fades. */
    setMusic({mood = music.want.mood, intensity = music.want.intensity}) {
      if (!MOOD_NAMES.includes(mood)) throw new Error(`audio.setMusic: unknown mood "${mood}"`);
      music.want.mood = mood; music.want.intensity = clamp(intensity, 0, 1);
      if (isLive()) reconcile();
    },
    /** Command. Per-frame tick: schedules music and ambience events ahead on the audio clock and frees finished voices. */
    update(dt) {
      if (virtual) clock += dt;
      if (!isLive()) return;
      const t = now();
      reconcile();
      music.intensity += (music.want.intensity - music.intensity) * (1 - Math.exp(-dt / 1.2));
      tickMusic(t); tickAmbience(t); sweepVoices(t);
      if (releaseIdleSamples && t >= nextSampleSweep) { nextSampleSweep = t + SAMPLE_SWEEP_PERIOD; releaseIdleSamples(t, sampleIdleSeconds); }
    },
    /** Query. Bytes of decoded recordings the sound banks hold now (0 before the effect library has loaded). */
    sampleBytes: () => sampleBytesNow(),
    /** Command. Sets the seconds a decoded sound group may go unplayed before it is freed (undefined: the library's default). Called by the memory governor. */
    setSampleIdle(seconds) { sampleIdleSeconds = seconds; },
    /** Query. Every effect name (the whole library once `ready` has resolved). */
    get names() { return Object.keys(SFX); },
    /** Promise that resolves when the whole effect library is loaded. */
    ready,
    moods: MOOD_NAMES,
    ambienceLayers: AMBIENCE_NAMES,
    /** Query. Counters for the dev page: {voices (playing), fading (dropped by the cap, still fading out), state}. */
    stats: () => {
      const playing = voices.filter(v => !v.dropping).length;
      return {voices: playing, fading: voices.length - playing, state: ctx ? ctx.state : "locked"};
    },
    get running() { return isLive(); },
    get context() { return ctx; },
  };
}

/** Helpers shared with the soundscape (sound/ambience.js): distance, filtering, panning and the ambience building blocks. */
export {distanceGain, distanceCutoff, panFor, loopNoise, noiseBuffer, noiseBand, addLfo, tick, blip, poisson, nextEventIn, mulberry32};

/** The effect table itself, `{name: {run, wet, trim}}`: the offline measurement of the effect library (agents/.scratchpad/voxel2/sfx) renders effects straight from it. */
export {SFX};
