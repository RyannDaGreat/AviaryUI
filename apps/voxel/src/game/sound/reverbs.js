/**
 * Procedural reverb impulse responses. Nothing is recorded: each preset is a recipe of early reflections (taps from a room
 * model or scattered) and a late tail of noise split into three bands that decay at their own rates. The tail is darker than the
 * start, rises as echoes get denser, and the whole response is normalised to unit energy, so a preset's `level` is its wet-to-dry
 * energy ratio (as an amplitude) for any source.
 */

/** Speed of sound in blocks per second (a block is a metre). */
const SPEED_OF_SOUND = 343;
/** ln(1000): amplitude falls by 1000 (-60 dB) when the exponent reaches it. */
const LN_THOUSAND = Math.log(1000);
/** Band split of the tail in Hz: low band below the first, high band above the second. */
const BAND_SPLIT = [300, 3000];
/** Gain of the low, mid and high band before decay; shapes a gently falling spectrum from white noise (the narrow low band needs a boost). */
const BAND_GAIN = [2, 0.5, 0.35];
/** Impulse response length as a multiple of the reverberation time (the decay reaches -66 dB). */
const LENGTH_PER_RT = 1.1;
/** Shortest impulse response in seconds. */
const MIN_SECONDS = 0.25;
/** Interaural delay at full pan for early taps, in seconds. */
const EAR_DELAY = 0.0005;
/** Length in seconds of one scattered tap (a short noise grain, so taps are not clicks). */
const GRAIN_SECONDS = 0.002;
/** Early taps are this many times louder than the tail's start level (per unit of their own amplitude), before normalising. */
const EARLY_GAIN = 2.2;
/** Image-source order of the box room model: mirror images within this many room lengths on each axis. */
const IMAGE_ORDER = 2;

/**
 * @typedef {object} Preset
 * @property {number} rt - seconds to -60 dB (mid band)
 * @property {number} hf - high-band decay time as a share of rt
 * @property {number} lf - low-band decay time as a multiple of rt
 * @property {number} ramp - seconds the tail takes to fill in (echo density rising)
 * @property {number} pre - seconds before the first reflection
 * @property {number} level - wet-to-dry amplitude ratio at full weight
 * @property {object} early - {kind: "box", dims: [x, y, z], wall: absorption} or {kind: "scatter", count, window, decay, pre}
 */

/** @type {Record<string, Preset>} */
export const PRESETS = {
  smallRoom: {rt: 0.5, hf: 0.55, lf: 1.1, ramp: 0.015, pre: 0.003, level: 0.45, early: {kind: "box", dims: [4.5, 2.8, 5.5], wall: 0.15}},
  hall: {rt: 1.9, hf: 0.5, lf: 1.15, ramp: 0.04, pre: 0.012, level: 0.55, early: {kind: "box", dims: [14, 7, 22], wall: 0.08}},
  cave: {rt: 3.2, hf: 0.38, lf: 1.1, ramp: 0.05, pre: 0.02, level: 0.65, early: {kind: "scatter", count: 90, window: 0.35, decay: 3.2, pre: 0.02}},
  cavern: {rt: 6.2, hf: 0.32, lf: 1.1, ramp: 0.1, pre: 0.06, level: 0.75, early: {kind: "scatter", count: 70, window: 0.9, decay: 6, pre: 0.06}},
  field: {rt: 0.45, hf: 0.2, lf: 0.8, ramp: 0.05, pre: 0.015, level: 0.12, early: {kind: "scatter", count: 14, window: 0.3, decay: 0.45, pre: 0.015}},
  forest: {rt: 0.9, hf: 0.22, lf: 0.8, ramp: 0.06, pre: 0.01, level: 0.32, early: {kind: "scatter", count: 160, window: 0.45, decay: 0.9, pre: 0.01}},
  underwater: {rt: 1.5, hf: 0.1, lf: 1.3, ramp: 0.03, pre: 0.004, level: 0.7, early: {kind: "scatter", count: 50, window: 0.2, decay: 1.5, pre: 0.004}},
};

/** Pure function. Levels of the presets, by name. @example PRESET_LEVELS.cavern // 0.75 */
export const PRESET_LEVELS = Object.fromEntries(Object.entries(PRESETS).map(([name, p]) => [name, p.level]));

/**
 * Pure function. One-pole low-pass coefficient for a cutoff: y += a * (x - y).
 *
 * @example Math.round(onePoleCoefficient(300, 48000) * 1000) // 39
 */
export const onePoleCoefficient = (cutoff, sampleRate) => 1 - Math.exp(-2 * Math.PI * cutoff / sampleRate);

/**
 * Command (writes into `ir`). Adds a tap with a short noise grain shape: amplitude `amp` at time `t` (s), panned between the channels.
 *
 * @param {Float32Array[]} ir - [left, right]
 * @param {number} pan - -1 (left) .. 1 (right)
 */
function addTap(ir, sampleRate, rand, t, amp, pan) {
  const grain = Math.max(1, Math.round(GRAIN_SECONDS * sampleRate)), left = amp * Math.sqrt((1 - pan) / 2), right = amp * Math.sqrt((1 + pan) / 2);
  const shift = Math.round(EAR_DELAY * pan * sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir[c], gain = c === 0 ? left : right, start = Math.round(t * sampleRate) + (c === 0 ? Math.max(0, shift) : Math.max(0, -shift));
    for (let k = 0; k < grain && start + k < d.length; k++) d[start + k] += gain * (rand() * 2 - 1) * Math.sin(Math.PI * (k + 0.5) / grain);
  }
}

/**
 * Command (writes into `ir`; advances the random generator). Early reflections of a box room by the image-source method:
 * the source is at a fixed spot, the listener at another, and each mirror image of the source within IMAGE_ORDER room lengths adds a tap
 * with delay distance/speed and amplitude (1 - wall)^(reflection count) / distance.
 */
function boxEarly(ir, sampleRate, rand, {dims, wall}, pre, length) {
  const [lx, ly, lz] = dims, source = [lx * 0.3, ly * 0.45, lz * 0.35], listener = [lx * 0.62, ly * 0.55, lz * 0.7];
  const mirror = (i, size, s) => (i % 2 === 0 ? i * size + s : i * size + size - s);
  for (let i = -IMAGE_ORDER; i <= IMAGE_ORDER; i++) for (let j = -IMAGE_ORDER; j <= IMAGE_ORDER; j++) for (let k = -IMAGE_ORDER; k <= IMAGE_ORDER; k++) {
    if (i === 0 && j === 0 && k === 0) continue;
    const dx = mirror(i, lx, source[0]) - listener[0], dy = mirror(j, ly, source[1]) - listener[1], dz = mirror(k, lz, source[2]) - listener[2];
    const dist = Math.hypot(dx, dy, dz), t = pre + dist / SPEED_OF_SOUND - Math.hypot(source[0] - listener[0], source[1] - listener[1], source[2] - listener[2]) / SPEED_OF_SOUND;
    if (t >= length) continue;
    const reflections = Math.abs(i) + Math.abs(j) + Math.abs(k);
    addTap(ir, sampleRate, rand, Math.max(pre, t), EARLY_GAIN * (1 - wall) ** reflections / dist, Math.max(-1, Math.min(1, dx / (dist + 1e-6))) * (rand() < 0.5 ? 1 : -1));
  }
}

/**
 * Command (writes into `ir`; advances the random generator). Scattered early reflections: `count` taps whose density grows with time
 * (as t cubed would give echoes in a rough space), amplitude decaying like the tail, random pan and sign.
 */
function scatterEarly(ir, sampleRate, rand, {count, window, decay, pre}) {
  for (let i = 0; i < count; i++) {
    const t = pre + window * Math.cbrt(rand()), amp = EARLY_GAIN * Math.exp(-LN_THOUSAND * t / decay) * (0.3 + 0.7 * rand()) * (rand() < 0.5 ? 1 : -1);
    addTap(ir, sampleRate, rand, t, amp * 0.5, rand() * 2 - 1);
  }
}

/**
 * Command (advances the random generator). Builds one stereo impulse response from a preset.
 *
 * @param {number} sampleRate - Hz
 * @param {Preset} preset
 * @param {() => number} rand - uniform random numbers in [0, 1)
 * @returns {Float32Array[]} [left, right], unit energy per channel on average (each length = LENGTH_PER_RT * rt, at least MIN_SECONDS)
 * @example makeImpulseResponse(48000, PRESETS.smallRoom, Math.random)[0].length // about 26400 (0.55 s)
 */
export function makeImpulseResponse(sampleRate, preset, rand) {
  const seconds = Math.max(MIN_SECONDS, preset.rt * LENGTH_PER_RT), n = Math.floor(seconds * sampleRate);
  const ir = [new Float32Array(n), new Float32Array(n)];
  const aLow = onePoleCoefficient(BAND_SPLIT[0], sampleRate), aHigh = onePoleCoefficient(BAND_SPLIT[1], sampleRate);
  const rtLow = preset.rt * preset.lf, rtMid = preset.rt, rtHigh = preset.rt * preset.hf;
  for (let c = 0; c < 2; c++) {
    const d = ir[c];
    let low = 0, high = 0;
    for (let i = 0; i < n; i++) {
      const x = rand() * 2 - 1, t = i / sampleRate;
      low += aLow * (x - low); high += aHigh * (x - high);
      const tail = BAND_GAIN[0] * low * Math.exp(-LN_THOUSAND * t / rtLow) + BAND_GAIN[1] * (high - low) * Math.exp(-LN_THOUSAND * t / rtMid) + BAND_GAIN[2] * (x - high) * Math.exp(-LN_THOUSAND * t / rtHigh);
      d[i] = tail * (t < preset.pre ? 0 : 1 - Math.exp(-(t - preset.pre) / preset.ramp));
    }
  }
  const e = preset.early;
  if (e.kind === "box") boxEarly(ir, sampleRate, rand, e, preset.pre, seconds); else scatterEarly(ir, sampleRate, rand, e);
  let energy = 0;
  for (const d of ir) for (let i = 0; i < n; i++) energy += d[i] * d[i];
  const gain = 1 / Math.sqrt(energy / 2);
  for (const d of ir) for (let i = 0; i < n; i++) d[i] *= gain;
  return ir;
}
