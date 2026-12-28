/**
 * The two synthesis engines. Every instrument in timbres.js is a parameter set for one of them.
 *
 * additiveVoice: a sum of sine partials, each with its own decay (piano, mallets, organ).
 * filteredVoice: oscillators through a filter with a cutoff sweep, vibrato, formants and noise (strings, winds, brass, plucks).
 *
 * Both take (voice, note, spec). note = {when, duration, freq, midi, velocity, amp}. Both return the time the voice is inaudible.
 */
import { brightness, clampCutoff, hash01 } from './dsp.js';
import { applyEnvelope, periodicWave, playNoise, playSource, track } from './voice.js';

const VIBRATO_FADE_IN = 0.4; // s, vibrato depth ramps up over this time after its delay
const VIBRATO_RATE_SPREAD = 0.08; // fraction; each voice gets a slightly different vibrato rate so chords do not wobble in sync
const VIBRATO_SEED_KEY = 7919; // multiplies the MIDI note into a hash key for the per-voice jitter
const VIBRATO_SEED_TIME = 1000; // converts the start time (s) into a hash key
const NOISE_OFFSET_KEY = 104729; // multiplies the MIDI note into a hash key for the noise start offset
const CLICK_FLOOR = 0.001; // level the short noise bursts fall to (-60 dB)

/**
 * Command. Adds a gain node to the voice, connects it to target (if given), and returns it.
 *
 * @param {object} voice
 * @param {AudioNode | null} target - Where the gain output goes; null leaves it unconnected
 * @param {number} value - Gain
 * @returns {GainNode}
 */
function addGain(voice, target, value) {
  const gain = track(voice, voice.ctx.createGain());
  gain.gain.value = value;
  if (target) gain.connect(target);
  return gain;
}

/**
 * Command. Adds a biquad filter to the voice, connects it to target, and returns it.
 * q is a plain Q for bandpass and peaking filters, and a resonance in dB for lowpass filters (Web Audio convention).
 *
 * @param {object} voice
 * @param {AudioNode} target
 * @param {{type: string, frequency: number, q: number, gain?: number}} shape - gain is in dB (peaking filters only)
 * @returns {BiquadFilterNode}
 */
function addFilter(voice, target, { type, frequency, q, gain = 0 }) {
  const filter = track(voice, voice.ctx.createBiquadFilter());
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  filter.gain.value = gain;
  filter.connect(target);
  return filter;
}

/**
 * Command. A short burst of filtered noise (hammer thump, pluck click, mallet knock) into the voice output.
 *
 * @param {object} voice
 * @param {object} note - See the module comment
 * @param {{gain: number, seconds: number, ratio: number, q: number, type: string}} click
 *   gain relative to note.amp, burst length, filter centre as a multiple of the note frequency, filter Q and type
 * @returns {number} time the burst has faded out
 */
function playClick(voice, note, click) {
  const { when, freq, midi, amp } = note;
  const end = when + click.seconds;
  const gain = addGain(voice, voice.out, 0);
  gain.gain.setValueAtTime(amp * click.gain, when);
  gain.gain.exponentialRampToValueAtTime(CLICK_FLOOR * amp * click.gain, end);
  const filter = addFilter(voice, gain, { type: click.type, frequency: clampCutoff(freq * click.ratio, voice.ctx.sampleRate), q: click.q });
  playNoise(voice, when, end, hash01(midi * NOISE_OFFSET_KEY)).connect(filter);
  return end;
}

/**
 * Command. Additive engine. Each partial is a sine oscillator with its own gain envelope.
 *
 * spec.partials(note, ceiling) returns [{ratio, gain, tau, cents}]: frequency multiple, relative level,
 * decay time constant in seconds (Infinity = sustained) and detune in cents.
 * spec.attack and spec.release are as in applyEnvelope. spec.click is an optional noise burst (see playClick).
 *
 * @param {object} voice
 * @param {object} note
 * @param {object} spec
 * @returns {number} time the voice is inaudible
 */
export function additiveVoice(voice, note, spec) {
  const { ctx } = voice;
  const { when, duration, freq, amp } = note;
  const ceiling = clampCutoff(Infinity, ctx.sampleRate);
  let end = spec.click ? playClick(voice, note, spec.click) : when;
  for (const partial of spec.partials(note, ceiling)) {
    const gain = addGain(voice, voice.out, 0);
    const partialEnd = applyEnvelope(gain.gain, {
      start: when, duration, attack: spec.attack, peak: amp * partial.gain, tau: partial.tau, release: spec.release,
    });
    const osc = ctx.createOscillator();
    osc.frequency.value = freq * partial.ratio;
    osc.detune.value = partial.cents;
    osc.connect(gain);
    playSource(voice, osc, when, partialEnd);
    end = Math.max(end, partialEnd);
  }
  return end;
}

/**
 * Command. Adds a vibrato LFO to the voice and connects it to the detune of every oscillator.
 * Depth is in cents and fades in after spec.delay seconds.
 *
 * @param {object} voice
 * @param {object} note
 * @param {{rate: number, depth: number, delay: number}} vibrato - rate in Hz, depth in cents, delay in seconds
 * @param {OscillatorNode[]} oscillators
 * @param {number} end - time the voice is inaudible
 * @returns {void}
 */
function addVibrato(voice, note, vibrato, oscillators, end) {
  const { when, midi } = note;
  const jitter = (hash01(midi * VIBRATO_SEED_KEY + Math.round(when * VIBRATO_SEED_TIME)) - 0.5) * 2 * VIBRATO_RATE_SPREAD;
  const lfo = voice.ctx.createOscillator();
  lfo.frequency.value = vibrato.rate * (1 + jitter);
  const depth = addGain(voice, null, 0);
  depth.gain.setValueAtTime(0, when);
  depth.gain.setValueAtTime(0, when + vibrato.delay);
  depth.gain.linearRampToValueAtTime(vibrato.depth, when + vibrato.delay + VIBRATO_FADE_IN);
  lfo.connect(depth);
  oscillators.forEach(osc => depth.connect(osc.detune));
  playSource(voice, lfo, when, end);
}

/**
 * Command. Builds the oscillators of a filtered voice and connects them to mix. Returns them (not yet started).
 *
 * @param {object} voice
 * @param {object} note
 * @param {object[]} waves - spec.waves: [{type | harmonics, cents, gain, ratio}]
 * @param {AudioNode} mix - Where the oscillators are summed
 * @returns {OscillatorNode[]}
 */
function buildWaves(voice, note, waves, mix) {
  return waves.map(wave => {
    const osc = voice.ctx.createOscillator();
    if (wave.harmonics) osc.setPeriodicWave(periodicWave(voice.ctx, wave.harmonics));
    else osc.type = wave.type;
    osc.frequency.value = note.freq * (wave.ratio ?? 1);
    osc.detune.value = wave.cents ?? 0;
    if (wave.gain === undefined) osc.connect(mix);
    else osc.connect(addGain(voice, mix, wave.gain));
    return osc;
  });
}

/**
 * Command. Cutoff sweep of the main lowpass: from spec.cutoff.from to spec.cutoff.to (multiples of the note frequency)
 * over spec.cutoff.time seconds, scaled by velocity brightness.
 *
 * @param {BiquadFilterNode} filter
 * @param {object} note
 * @param {{from: number, to: number, time: number, max?: number}} cutoff - max: optional highest cutoff in Hz (spectral limit of the instrument)
 * @param {number} sampleRate
 * @returns {void}
 */
function sweepCutoff(filter, note, cutoff, sampleRate) {
  const scale = note.freq * brightness(note.velocity);
  const limit = cutoff.max ?? Infinity;
  filter.frequency.setValueAtTime(clampCutoff(Math.min(scale * cutoff.from, limit), sampleRate), note.when);
  filter.frequency.exponentialRampToValueAtTime(clampCutoff(Math.min(scale * cutoff.to, limit), sampleRate), note.when + cutoff.time);
}

/**
 * Command. Parallel bandpass formants (a vowel) plus a dry path, all into target. Returns the node to feed.
 *
 * @param {object} voice
 * @param {AudioNode} target
 * @param {{bands: {freq: number, q: number, gain: number}[], dry: number}} spec
 * @returns {GainNode}
 */
function addFormantBank(voice, target, { bands, dry }) {
  const input = addGain(voice, null, 1);
  input.connect(addGain(voice, target, dry));
  for (const band of bands) {
    const out = addGain(voice, target, band.gain);
    input.connect(addFilter(voice, out, { type: 'bandpass', frequency: band.freq, q: band.q }));
  }
  return input;
}

/**
 * Command. Filtered engine.
 *
 * spec.waves: oscillators, spec.cutoff: lowpass sweep {from, to, time, q, max?}, spec.formants: series peaking filters [{freq, q, gain}],
 * spec.formantBank: optional parallel bandpass vowel {bands, dry}, spec.vibrato: optional {rate, depth, delay},
 * spec.noise: optional continuous breath noise {gain, ratio, q}, spec.click: optional noise burst,
 * spec.tau(midi): optional decay time constant (plucked sounds), spec.attack, spec.release.
 *
 * @param {object} voice
 * @param {object} note
 * @param {object} spec
 * @returns {number} time the voice is inaudible
 */
export function filteredVoice(voice, note, spec) {
  const { ctx } = voice;
  const { when, duration, freq, midi, amp } = note;
  const amplitude = addGain(voice, voice.out, 0);
  const end = applyEnvelope(amplitude.gain, {
    start: when, duration, attack: spec.attack, peak: amp, tau: spec.tau ? spec.tau(midi) : Infinity, release: spec.release,
  });
  let head = amplitude;
  if (spec.formantBank) head = addFormantBank(voice, head, spec.formantBank);
  for (const formant of [...(spec.formants ?? [])].reverse()) {
    head = addFilter(voice, head, { type: 'peaking', frequency: formant.freq, q: formant.q, gain: formant.gain });
  }
  const lowpass = addFilter(voice, head, { type: 'lowpass', frequency: freq, q: spec.cutoff.q });
  sweepCutoff(lowpass, note, spec.cutoff, ctx.sampleRate);
  const oscillators = buildWaves(voice, note, spec.waves, lowpass);
  oscillators.forEach(osc => playSource(voice, osc, when, end));
  if (spec.vibrato) addVibrato(voice, note, spec.vibrato, oscillators, end);
  if (spec.noise) {
    const breath = addFilter(voice, amplitude, { type: 'bandpass', frequency: clampCutoff(freq * spec.noise.ratio, ctx.sampleRate), q: spec.noise.q });
    const level = addGain(voice, breath, spec.noise.gain);
    playNoise(voice, when, end, hash01(midi * NOISE_OFFSET_KEY)).connect(level);
  }
  return spec.click ? Math.max(end, playClick(voice, note, spec.click)) : end;
}
