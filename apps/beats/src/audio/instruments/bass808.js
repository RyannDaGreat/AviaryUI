/**
 * 808 bass: a sine body whose pitch drops from note + pitchDrop to the note over dropTime, a click transient, a long
 * exponential decay, then a shared drive (tanh waveshaper) and lowpass. Mono: a note that starts while the previous
 * one is still held slides to the new pitch over `glide` (no retrigger), otherwise it cuts the previous note.
 */
import {Instrument, killVoice, holdParam} from "./instrument.js";
import {midiHz, TIME_CONSTANTS_TO_SILENCE, SMOOTH_SECONDS} from "../dsp.js";
import {sampleCurve, DRIVE_RANGE, clickSamples} from "../shapes.js";
import {FLAT_Q_DB} from "./fm.js";

/** Voice level before the gain knob: the body alone, leaving room for the click and drive. */
const VOICE_LEVEL = 0.8;
/** Attack of the body: fast enough to punch, slow enough not to click on its own. */
const ATTACK_SECONDS = 0.003;
/** Fade after the note ends (808 notes follow their length, like a gated sample). */
const RELEASE_SECONDS = 0.06;
/** Drive 1 pushes the body this many times into the tanh curve (heavy saturation, hard-clipped-sounding sine). */
const MAX_DRIVE_GAIN = 12;
/** Driving makes the 808 louder; output × gain^−DRIVE_COMPENSATION keeps loudness roughly level across the knob. */
const DRIVE_COMPENSATION = 0.35;
/** The click is mixed under the body: click knob 1 is about as loud as the body's peak. */
const CLICK_LEVEL = 0.9;
/** Shortest slide when glide is 0 and notes overlap: heard as an instant pitch jump without a click. */
const MIN_GLIDE_SECONDS = 0.002;

/**
 * Pure function. Pre-gain into the shaper and post-gain after it for a drive knob value.
 *
 * @param {number} drive - 0..1
 * @returns {{pre: number, post: number}}
 * @example driveGains(0)  // {pre: 0.0625, post: 1}  (unity through the curve's linear middle)
 */
export function driveGains(drive) {
  const gain = 1 + drive * (MAX_DRIVE_GAIN - 1);
  return {pre: gain / DRIVE_RANGE, post: gain ** -DRIVE_COMPENSATION};
}

const curveCache = new WeakMap();
const clickCache = new WeakMap();

export class Bass808 extends Instrument {
  /**
   * Command. Shared chain: bus → drive pre-gain → tanh shaper → post-gain → lowpass → output.
   *
   * @param {BaseAudioContext} context
   * @param {object} params
   * @param {object} env
   */
  constructor(context, params, env) {
    super(context, params, env);
    if (!curveCache.has(context)) curveCache.set(context, sampleCurve(Math.tanh));
    if (!clickCache.has(context)) {
      const data = clickSamples(context.sampleRate);
      const buffer = context.createBuffer(1, data.length, context.sampleRate);
      buffer.copyToChannel(data, 0);
      clickCache.set(context, buffer);
    }
    const {pre, post} = driveGains(params.drive);
    this.bus = new GainNode(context, {gain: pre});
    this.shaper = new WaveShaperNode(context, {curve: curveCache.get(context), oversample: "4x"});
    this.post = new GainNode(context, {gain: post});
    this.filter = new BiquadFilterNode(context, {type: "lowpass", frequency: params.cutoff, Q: FLAT_Q_DB});
    this.bus.connect(this.shaper).connect(this.post).connect(this.filter).connect(this.output);
    Object.assign(this.shared, {cutoff: {param: this.filter.frequency, map: value => value}});
    this.monoVoice = null;
  }

  /**
   * Command. Drive is two params (pre and post gain); glide them together.
   *
   * @param {string} key
   * @param {*} value
   * @param {number} time
   */
  voiceParam(key, value, time) {
    if (key !== "drive") return;
    const {pre, post} = driveGains(value);
    this.bus.gain.setTargetAtTime(pre, time, SMOOTH_SECONDS);
    this.post.gain.setTargetAtTime(post, time, SMOOTH_SECONDS);
  }

  /**
   * Command. Start one 808 voice: dropping sine body plus click.
   *
   * @param {number} pitch
   * @param {number} vel
   * @param {number} time
   * @returns {object} voice
   */
  startVoice(pitch, vel, time) {
    const p = this.params, context = this.context;
    const f = midiHz(pitch + 12 * p.octave);
    const osc = new OscillatorNode(context, {frequency: f});
    const amp = new GainNode(context, {gain: 0});
    osc.connect(amp).connect(this.bus);
    osc.frequency.setValueAtTime(f * 2 ** (p.pitchDrop / 12), time);
    osc.frequency.exponentialRampToValueAtTime(f, time + p.dropTime);
    const peak = vel * VOICE_LEVEL, decayConstant = p.decay / TIME_CONSTANTS_TO_SILENCE;
    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(peak, time + ATTACK_SECONDS);
    amp.gain.setTargetAtTime(0, time + ATTACK_SECONDS, decayConstant);
    osc.start(time);
    const naturalEnd = time + ATTACK_SECONDS + p.decay;
    osc.stop(naturalEnd);
    this.click(vel * p.click, time);

    const voice = {pitch, start: time, peak, osc, amp, sources: [osc], nodes: [amp], inbound: [], noteEnd: Infinity};
    const levelAt = at => at < time + ATTACK_SECONDS ? peak * (at - time) / ATTACK_SECONDS : peak * Math.exp(-(at - time - ATTACK_SECONDS) / decayConstant);
    voice.release = releaseTime => {
      if (releaseTime >= naturalEnd) return naturalEnd;
      amp.gain.cancelScheduledValues(releaseTime);
      amp.gain.setValueAtTime(levelAt(releaseTime), releaseTime);
      amp.gain.setTargetAtTime(0, releaseTime, RELEASE_SECONDS / TIME_CONSTANTS_TO_SILENCE);
      osc.stop(releaseTime + RELEASE_SECONDS);
      return releaseTime + RELEASE_SECONDS;
    };
    voice.slide = (toPitch, at, end) => {
      const glide = Math.max(MIN_GLIDE_SECONDS, this.params.glide);
      holdParam(osc.frequency, at);
      osc.frequency.exponentialRampToValueAtTime(midiHz(toPitch + 12 * this.params.octave), at + glide);
      holdParam(amp.gain, at);
      amp.gain.setTargetAtTime(0, at, decayConstant);
      osc.stop(naturalEnd);
      voice.pitch = toPitch;
      voice.noteEnd = end;
      if (end < Infinity) voice.release(end);
    };
    voice.kill = killTime => killVoice(amp.gain, voice.sources, killTime);
    return this.track(voice);
  }

  /**
   * Command. The attack click: a one-shot buffer that disconnects itself when done.
   *
   * @param {number} level
   * @param {number} time
   */
  click(level, time) {
    if (level <= 0) return;
    const source = new AudioBufferSourceNode(this.context, {buffer: clickCache.get(this.context)});
    const gain = new GainNode(this.context, {gain: level * CLICK_LEVEL});
    source.connect(gain).connect(this.bus);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start(time);
  }

  /**
   * Command. One mono note: slide when it overlaps the held note, otherwise cut the old note and start fresh.
   *
   * @param {number} pitch
   * @param {number} vel
   * @param {number} time
   * @param {number} end - release time (Infinity while a live key is held)
   */
  monoNote(pitch, vel, time, end) {
    const current = this.monoVoice && this.voices.has(this.monoVoice) ? this.monoVoice : null;
    if (current && time >= current.start && time < current.noteEnd) { current.slide(pitch, time, end); return; }
    if (current) current.kill(time);
    this.monoVoice = this.startVoice(pitch, vel, time);
    this.monoVoice.noteEnd = end;
    if (end < Infinity) this.monoVoice.release(end);
  }

  /** Command. Scheduled note (always mono). */
  playNote(pitch, vel, time, duration) { this.monoNote(pitch, vel, time, time + duration); }

  /** Command. Live note (mono). */
  noteOn(pitch, vel) {
    this.monoNote(pitch, vel, this.context.currentTime, Infinity);
    this.live.set(pitch, this.monoVoice);
  }

  /** Command. Release a live note if it is the one sounding. */
  noteOff(pitch) {
    const voice = this.live.get(pitch);
    this.live.delete(pitch);
    if (!voice || voice !== this.monoVoice || voice.pitch !== pitch) return;
    const now = this.context.currentTime;
    voice.noteEnd = now;
    voice.release(now);
  }

  /** Command. Silence everything. */
  allOff(time) {
    super.allOff(time);
    this.monoVoice = null;
  }
}
