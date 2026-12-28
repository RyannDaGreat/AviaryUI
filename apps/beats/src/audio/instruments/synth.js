/**
 * Subtractive synth: two oscillators (each with stereo unison), a sub oscillator one octave down, noise, a filter with
 * its own envelope and key tracking, an amp ADSR, an LFO to cutoff and pitch, glide, and a mono/legato mode.
 *
 * Per voice: oscillators → (unison: left/right merger) → level gains → filter → amp → instrument output (gain).
 * Shared by all voices: the cutoff (a ConstantSource summed into each filter's frequency, so automation of cutoff
 * reaches voices that start later), the LFO, and the output gain.
 */
import {Instrument, killVoice, holdParam} from "./instrument.js";
import {midiHz, scheduleAttackDecay, scheduleRelease, filterQ, noiseBuffer, DECAY_TIME_CONSTANTS, SMOOTH_SECONDS} from "../dsp.js";

const OSC_TYPES = {saw: "sawtooth", square: "square", triangle: "triangle", sine: "sine"};
/** Voice level before the gain knob: two full oscillators, sub and noise together stay near full scale. */
const VOICE_LEVEL = 0.5;
/** The middle unison voice feeds both sides; −3 dB keeps it level with the voices that feed one side. */
const CENTER_UNISON_LEVEL = Math.SQRT1_2;
/** White noise is much denser than an oscillator at the same peak; this brings the noise knob in line with the oscillators. */
const NOISE_LEVEL = 0.35;
/** Key tracking is centred on middle C: a note there hears the cutoff as set. */
const KEYTRACK_CENTER = 60;
const CENTS_PER_OCTAVE = 1200;
/** Phase-rotated copies of each waveform: unison voices take different ones, so they never start in phase (no flam). */
const UNISON_PHASES = 8;
/** Harmonics in the unison wave tables: covers the audible range for notes down to about 40 Hz. */
const UNISON_HARMONICS = 512;
/** Shortest glide when legato notes slide with glide 0: a jump this short is heard as instant, without a click. */
const MIN_GLIDE_SECONDS = 0.002;

/**
 * Pure function. Fourier sine-series amplitude of harmonic n of a waveform (peak-normalised later by Web Audio).
 *
 * @param {"saw"|"square"|"triangle"|"sine"} wave
 * @param {number} n - harmonic number ≥ 1
 * @returns {number}
 * @example harmonicAmplitude("saw", 2)     // ≈ -0.318
 * @example harmonicAmplitude("square", 2)  // 0
 */
export function harmonicAmplitude(wave, n) {
  if (wave === "sine") return n === 1 ? 1 : 0;
  if (wave === "saw") return 2 / Math.PI * (n % 2 ? 1 : -1) / n;
  if (n % 2 === 0) return 0;
  return wave === "square" ? 4 / (Math.PI * n) : 8 / (Math.PI * Math.PI * n * n) * (((n - 1) / 2) % 2 ? -1 : 1);
}

/**
 * Pure function. Periodic wave coefficients of a waveform shifted by a phase.
 *
 * @param {string} wave
 * @param {number} phase - radians
 * @param {number} [harmonics=UNISON_HARMONICS]
 * @returns {{real: Float32Array, imag: Float32Array}}
 * @example phasedWave("sine", 0, 2).imag  // Float32Array [0, 1, 0]
 */
export function phasedWave(wave, phase, harmonics = UNISON_HARMONICS) {
  const real = new Float32Array(harmonics + 1), imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) {
    const amplitude = harmonicAmplitude(wave, n);
    imag[n] = amplitude * Math.cos(n * phase);
    real[n] = amplitude * Math.sin(n * phase);
  }
  return {real, imag};
}

const waveCache = new WeakMap();
/**
 * Query. A cached PeriodicWave of a waveform at one of UNISON_PHASES phases (built once per context).
 *
 * @param {BaseAudioContext} context
 * @param {string} wave
 * @param {number} phaseIndex
 * @returns {PeriodicWave}
 */
function unisonWave(context, wave, phaseIndex) {
  if (!waveCache.has(context)) waveCache.set(context, new Map());
  const cache = waveCache.get(context), key = `${wave}:${phaseIndex}`;
  if (!cache.has(key)) {
    const {real, imag} = phasedWave(wave, 2 * Math.PI * phaseIndex / UNISON_PHASES);
    cache.set(key, context.createPeriodicWave(real, imag));
  }
  return cache.get(key);
}

/**
 * Pure function. Detune offsets (cents) and stereo sides of unison voices: detunes spread evenly over ±spread/2; voices
 * alternate left/right in detune order, an odd middle voice sits in the centre.
 *
 * @param {number} count
 * @param {number} spread - cents between the lowest and highest voice
 * @returns {{detune: number, side: "L"|"R"|"C"}[]}
 * @example unisonLayout(1, 20)  // [{detune: 0, side: "C"}]
 * @example unisonLayout(3, 20)  // [{detune: -10, side: "L"}, {detune: 0, side: "C"}, {detune: 10, side: "R"}]
 */
export function unisonLayout(count, spread) {
  if (count === 1) return [{detune: 0, side: "C"}];
  const middle = count % 2 ? (count - 1) / 2 : -1;
  let sideIndex = 0;
  return Array.from({length: count}, (_, index) => {
    const detune = spread * (index / (count - 1) - 0.5);
    if (index === middle) return {detune, side: "C"};
    return {detune, side: sideIndex++ % 2 ? "R" : "L"};
  });
}

export class Synth extends Instrument {
  /**
   * Command. Shared nodes: cutoff source, LFO with its cutoff and pitch depths.
   *
   * @param {BaseAudioContext} context
   * @param {object} params
   * @param {object} env
   */
  constructor(context, params, env) {
    super(context, params, env);
    this.cutoff = new ConstantSourceNode(context, {offset: params.cutoff});
    this.lfo = new OscillatorNode(context, {type: "sine", frequency: params.lfoRate});
    this.lfoCutoff = new GainNode(context, {gain: params.lfoCutoff * CENTS_PER_OCTAVE});
    this.lfoPitch = new GainNode(context, {gain: params.lfoPitch});
    this.lfo.connect(this.lfoCutoff);
    this.lfo.connect(this.lfoPitch);
    // Chrome only processes nodes that reach the output. With no voice playing these shared nodes reach nothing, so a knob
    // glide on them would not run, and the first note after a change would still hear the old value. A silent tap keeps them running.
    this.keepAlive = new GainNode(context, {gain: 0});
    this.keepAlive.connect(this.output);
    for (const node of [this.cutoff, this.lfoCutoff, this.lfoPitch]) node.connect(this.keepAlive);
    this.cutoff.start();
    this.lfo.start();
    this.ownedSources = [this.cutoff, this.lfo];
    Object.assign(this.shared, {
      cutoff: {param: this.cutoff.offset, map: value => value},
      lfoRate: {param: this.lfo.frequency, map: value => value},
      lfoCutoff: {param: this.lfoCutoff.gain, map: value => value * CENTS_PER_OCTAVE},
      lfoPitch: {param: this.lfoPitch.gain, map: value => value},
    });
    this.monoVoice = null;
    this.held = [];
  }

  /**
   * Command. Build one voice and start it at `time`.
   *
   * @param {number} pitch
   * @param {number} vel
   * @param {number} time
   * @param {number|null} [fromPitch] - glide from this pitch (mono)
   * @returns {object} voice
   */
  startVoice(pitch, vel, time, fromPitch = null) {
    const p = this.params, context = this.context;
    const voice = {pitch, start: time, peak: vel * VOICE_LEVEL, sources: [], nodes: [], inbound: [], oscs: [], levels: {}};
    const amp = new GainNode(context, {gain: 0});
    const filter = new BiquadFilterNode(context, {type: p.filterType, frequency: 0, Q: filterQ(p.filterType, p.resonance)});
    filter.connect(amp).connect(this.output);
    this.cutoff.connect(filter.frequency);
    this.lfoCutoff.connect(filter.detune);
    voice.inbound.push([this.cutoff, filter.frequency], [this.lfoCutoff, filter.detune]);
    voice.nodes.push(amp, filter);
    Object.assign(voice, {amp, filter});

    const semi2 = p.osc2Semi;
    this.addLayer(voice, "osc1", p.wave1, 0, 0, 1 - p.oscMix, filter, time);
    this.addLayer(voice, "osc2", p.wave2, semi2, p.osc2Detune, p.oscMix, filter, time);
    if (p.sub > 0) this.addLayer(voice, "sub", "sine", -12, 0, p.sub, filter, time, 1);
    if (p.noise > 0) this.addNoise(voice, filter, time);
    this.tune(voice, pitch, time, fromPitch);

    const note = pitch + 12 * p.octave;
    voice.filterBase = p.keyTrack * (note - KEYTRACK_CENTER) * 100;
    voice.ampEnv = {attack: p.aA, decay: p.aD, sustain: p.aS, release: p.aR};
    voice.filterEnv = {attack: p.fA, decay: p.fD, sustain: p.fS, release: p.fR};
    voice.filterPeak = p.filterEnv * CENTS_PER_OCTAVE;
    scheduleAttackDecay(amp.gain, voice.ampEnv, time, voice.peak);
    scheduleAttackDecay(filter.detune, voice.filterEnv, time, voice.filterPeak, voice.filterBase);

    voice.release = releaseTime => {
      const end = scheduleRelease(amp.gain, voice.ampEnv, voice.start, releaseTime, voice.peak);
      scheduleRelease(filter.detune, voice.filterEnv, voice.start, releaseTime, voice.filterPeak, voice.filterBase);
      for (const source of voice.sources) source.stop(end);
      return end;
    };
    voice.kill = killTime => killVoice(amp.gain, voice.sources, killTime);
    return this.track(voice);
  }

  /**
   * Command. Add one oscillator layer (with unison) to a voice. Layer pitch is the note shifted by `semi` semitones.
   *
   * @param {object} voice
   * @param {string} name - "osc1" | "osc2" | "sub" (voiceParam finds the level by it)
   * @param {string} wave
   * @param {number} semi
   * @param {number} detune - cents
   * @param {number} level
   * @param {AudioNode} destination
   * @param {number} time - start time
   * @param {number} [count] - unison voices (default the unison knob)
   */
  addLayer(voice, name, wave, semi, detune, level, destination, time, count = this.params.unison) {
    const context = this.context;
    const layout = unisonLayout(count, this.params.spread);
    const gain = new GainNode(context, {gain: level * (count > 1 ? Math.sqrt(2 / count) : 1)});
    gain.connect(destination);
    voice.nodes.push(gain);
    voice.levels[name] = {gain, count};
    const merger = count > 1 ? new ChannelMergerNode(context, {numberOfInputs: 2}) : null;
    const center = count % 2 && count > 1 ? new GainNode(context, {gain: CENTER_UNISON_LEVEL}) : null;
    if (merger) { merger.connect(gain); voice.nodes.push(merger); }
    if (center) { center.connect(merger, 0, 0); center.connect(merger, 0, 1); voice.nodes.push(center); }
    const vibrato = this.params.lfoPitch > 0;
    layout.forEach((unit, index) => {
      const osc = new OscillatorNode(context, {detune: detune + unit.detune});
      if (count > 1) osc.setPeriodicWave(unisonWave(context, wave, (index * 3 + voice.sources.length) % UNISON_PHASES));
      else osc.type = OSC_TYPES[wave];
      if (!merger) osc.connect(gain);
      else if (unit.side === "C") osc.connect(center);
      else osc.connect(merger, 0, unit.side === "L" ? 0 : 1);
      if (vibrato) { this.lfoPitch.connect(osc.detune); voice.inbound.push([this.lfoPitch, osc.detune]); }
      osc.start(time);
      voice.sources.push(osc);
      voice.oscs.push({osc, semi, name, unisonDetune: unit.detune});
    });
  }

  /**
   * Near-pure command (random start point in the noise loop). Add the noise layer to a voice.
   *
   * @param {object} voice
   * @param {AudioNode} destination
   * @param {number} time
   */
  addNoise(voice, destination, time) {
    const buffer = noiseBuffer(this.context);
    const source = new AudioBufferSourceNode(this.context, {buffer, loop: true});
    const gain = new GainNode(this.context, {gain: this.params.noise * NOISE_LEVEL});
    source.connect(gain).connect(destination);
    voice.nodes.push(gain);
    voice.levels.noise = {gain, count: 1};
    source.start(time, Math.random() * buffer.duration);
    voice.sources.push(source);
  }

  /**
   * Command. Set (or glide) a voice's oscillators to a pitch at `time`.
   *
   * @param {object} voice
   * @param {number} pitch
   * @param {number} time
   * @param {number|null} fromPitch - glide start pitch, or null to jump
   */
  tune(voice, pitch, time, fromPitch) {
    const octave = 12 * this.params.octave;
    for (const {osc, semi} of voice.oscs) {
      const target = midiHz(pitch + octave + semi);
      osc.frequency.cancelScheduledValues(time);
      if (fromPitch === null) { osc.frequency.setValueAtTime(target, time); continue; }
      osc.frequency.setValueAtTime(midiHz(fromPitch + octave + semi), time);
      osc.frequency.exponentialRampToValueAtTime(target, time + Math.max(MIN_GLIDE_SECONDS, this.params.glide));
    }
    voice.pitch = pitch;
  }

  /**
   * Command. Legato: keep a sounding voice going from `time` (cancel its planned release, continue its envelopes).
   *
   * @param {object} voice
   * @param {number} time
   */
  resume(voice, time) {
    resumeEnvelope(voice.amp.gain, voice.ampEnv, voice.start, time, voice.peak, 0);
    resumeEnvelope(voice.filter.detune, voice.filterEnv, voice.start, time, voice.filterPeak, voice.filterBase);
  }

  /**
   * Command. One note in mono mode: legato slide when it overlaps the sounding note, otherwise a new voice that cuts
   * the old one (gliding from its pitch when glide > 0).
   *
   * @param {number} pitch
   * @param {number} vel
   * @param {number} time
   * @param {number} end - release time (Infinity while a live key is held)
   */
  monoNote(pitch, vel, time, end) {
    const current = this.monoVoice && this.voices.has(this.monoVoice) ? this.monoVoice : null;
    if (current && time >= current.start && time < current.noteEnd) {
      this.tune(current, pitch, time, current.pitch);
      this.resume(current, time);
    } else {
      if (current) current.kill(time);
      this.monoVoice = this.startVoice(pitch, vel, time, current && this.params.glide > 0 ? current.pitch : null);
    }
    this.monoVoice.noteEnd = end;
    if (end < Infinity) this.monoVoice.release(end);
  }

  /** Command. Scheduled note (mono-aware). */
  playNote(pitch, vel, time, duration) {
    if (this.params.mono) this.monoNote(pitch, vel, time, time + duration);
    else super.playNote(pitch, vel, time, duration);
  }

  /** Command. Live note (mono-aware: held keys stack, releasing the top one slides back to the one below). */
  noteOn(pitch, vel) {
    if (!this.params.mono) { super.noteOn(pitch, vel); return; }
    this.held = this.held.filter(each => each !== pitch).concat(pitch);
    this.monoNote(pitch, vel, this.context.currentTime, Infinity);
  }

  /** Command. Release a live note (mono-aware). */
  noteOff(pitch) {
    if (!this.params.mono) { super.noteOff(pitch); return; }
    this.held = this.held.filter(each => each !== pitch);
    const voice = this.monoVoice;
    if (!voice || voice.pitch !== pitch || voice.noteEnd !== Infinity) return;
    const now = this.context.currentTime;
    if (this.held.length) { this.tune(voice, this.held.at(-1), now, voice.pitch); return; }
    voice.noteEnd = now;
    voice.release(now);
  }

  /** Command. Silence everything (mono state too). */
  allOff(time) {
    super.allOff(time);
    this.held = [];
    this.monoVoice = null;
  }

  /**
   * Command. Apply a non-shared param to sounding voices.
   *
   * @param {string} key
   * @param {*} value
   * @param {number} time
   */
  voiceParam(key, value, time) {
    const p = this.params;
    for (const voice of this.voices) {
      if (key === "resonance" || key === "filterType") {
        if (key === "filterType") voice.filter.type = value;
        voice.filter.Q.setTargetAtTime(filterQ(p.filterType, p.resonance), time, SMOOTH_SECONDS);
      } else if (key === "oscMix") {
        setLevel(voice.levels.osc1, 1 - value, time);
        setLevel(voice.levels.osc2, value, time);
      } else if (key === "sub" || key === "noise") {
        setLevel(voice.levels[key], key === "noise" ? value * NOISE_LEVEL : value, time);
      } else if (key === "osc2Detune") {
        for (const each of voice.oscs) if (each.name === "osc2") each.osc.detune.setTargetAtTime(value + each.unisonDetune, time, SMOOTH_SECONDS);
      }
    }
  }
}

/**
 * Command. Smoothly set a layer's level (unison-normalised), if the voice has that layer.
 *
 * @param {{gain: GainNode, count: number}|undefined} level
 * @param {number} value
 * @param {number} time
 */
function setLevel(level, value, time) {
  if (!level) return;
  level.gain.gain.setTargetAtTime(value * (level.count > 1 ? Math.sqrt(2 / level.count) : 1), time, SMOOTH_SECONDS);
}

/**
 * Command. Continue an ADSR from `time` as if no release were planned: hold the current level, then finish the
 * attack or keep decaying towards sustain (an exponential approach continues exactly from wherever it is).
 *
 * @param {AudioParam} param
 * @param {{attack: number, decay: number, sustain: number}} env
 * @param {number} start - note-on time
 * @param {number} time
 * @param {number} peak
 * @param {number} base
 */
export function resumeEnvelope(param, env, start, time, peak, base) {
  holdParam(param, time);
  const attackEnd = start + env.attack;
  if (time < attackEnd) param.linearRampToValueAtTime(base + peak, attackEnd);
  param.setTargetAtTime(base + env.sustain * peak, Math.max(time, attackEnd), env.decay / DECAY_TIME_CONSTANTS);
}
