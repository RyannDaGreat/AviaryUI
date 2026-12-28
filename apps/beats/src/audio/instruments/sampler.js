/**
 * Sampler: plays a buffer from the bank (a synthesized kit sample, or "user:<id>") at a rate set by the note, with
 * start offset, reverse, one-shot (play to the end, ignoring note length), attack/release, and a shared resonant lowpass.
 */
import {Instrument, killVoice} from "./instrument.js";
import {filterQ, reversedBuffer, TIME_CONSTANTS_TO_SILENCE} from "../dsp.js";
import {openCutoff} from "./fm.js";

/** The cutoff knob's top (20 kHz) opens the filter fully. */
const OPEN_CUTOFF_HZ = 20000;

/**
 * Pure function. Playback rate for a note: 2^((pitch − root + tune + fine/100) / 12).
 *
 * @param {number} pitch
 * @param {number} root - the channel's root pitch (plays the sample as recorded)
 * @param {number} tune - semitones
 * @param {number} fine - cents
 * @returns {number}
 * @example playbackRateFor(72, 60, 0, 0)    // 2 (an octave up)
 * @example playbackRateFor(60, 60, -12, 0)  // 0.5
 */
export function playbackRateFor(pitch, root, tune, fine) {
  return 2 ** ((pitch - root + tune + fine / 100) / 12);
}

export class Sampler extends Instrument {
  /**
   * Command. Shared lowpass after the voices.
   *
   * @param {BaseAudioContext} context
   * @param {object} params
   * @param {{bank: Map<string, AudioBuffer>, rootPitch: number}} env
   */
  constructor(context, params, env) {
    super(context, params, env);
    this.filter = new BiquadFilterNode(context, {type: "lowpass", frequency: openCutoff(params.cutoff, context.sampleRate, OPEN_CUTOFF_HZ),
      Q: filterQ("lowpass", params.resonance)});
    this.filter.connect(this.output);
    this.warned = new Set();
    Object.assign(this.shared, {
      cutoff: {param: this.filter.frequency, map: value => openCutoff(value, context.sampleRate, OPEN_CUTOFF_HZ)},
      resonance: {param: this.filter.Q, map: value => filterQ("lowpass", value)},
    });
  }

  /**
   * Query. The buffer the sample param names, or null (warns once per missing name: a user sample still decoding, or
   * a sample that is not in the bank).
   *
   * @returns {AudioBuffer|null}
   */
  buffer() {
    const name = this.params.sample, buffer = this.env.bank.get(name);
    if (!buffer && !this.warned.has(name)) {
      this.warned.add(name);
      console.warn(`Sampler: sample "${name}" is not in the bank (yet); its notes are silent.`);
    }
    return buffer ?? null;
  }

  /**
   * Command. Start one voice playing the sample.
   *
   * @param {number} pitch
   * @param {number} vel
   * @param {number} time
   * @returns {object|null} voice
   */
  startVoice(pitch, vel, time) {
    const p = this.params, context = this.context;
    const original = this.buffer();
    if (!original) return null;
    const buffer = p.reverse ? reversedBuffer(original) : original;
    const source = new AudioBufferSourceNode(context, {buffer, playbackRate: playbackRateFor(pitch, this.env.rootPitch, p.tune, p.fine)});
    const amp = new GainNode(context, {gain: 0});
    source.connect(amp).connect(this.filter);
    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(vel, time + p.attack);
    source.start(time, p.start * buffer.duration);
    const voice = {pitch, start: time, peak: vel, sources: [source], nodes: [amp], inbound: []};
    const oneShot = p.oneShot, release = p.release, attack = p.attack;
    voice.release = releaseTime => {
      if (oneShot) return Infinity;
      amp.gain.cancelScheduledValues(releaseTime);
      amp.gain.setValueAtTime(releaseTime < time + attack ? vel * (releaseTime - time) / attack : vel, releaseTime);
      amp.gain.setTargetAtTime(0, releaseTime, release / TIME_CONSTANTS_TO_SILENCE);
      source.stop(releaseTime + release);
      return releaseTime + release;
    };
    voice.kill = killTime => killVoice(amp.gain, voice.sources, killTime);
    return this.track(voice);
  }
}
