/**
 * Base class of the instruments: voice bookkeeping (scheduled notes, live notes, stop, teardown), param updates from
 * sync, and sample-accurate automation. A subclass builds one voice per note in startVoice() and lists its shared
 * AudioParams (one per instrument, heard by every voice) in `shared`.
 *
 * Voice shape (made by startVoice):
 *   {pitch, start, peak, sources: AudioScheduledSourceNode[], nodes: AudioNode[], inbound: [AudioNode, AudioParam][],
 *    release(time) -> silentTime, kill(time)}
 * Sources stop at the voice's end; when the first one ends the voice disconnects everything (no leaked nodes).
 */
import {glideParam, KILL_FADE_SECONDS, disconnectAll} from "../dsp.js";

export class Instrument {
  /**
   * Command. Create the instrument's output node.
   *
   * @param {BaseAudioContext} context
   * @param {object} params - full params (specs defaults merged)
   * @param {{bank: Map<string, AudioBuffer>, rootPitch: number}} env - sample bank and the channel's root pitch
   */
  constructor(context, params, env) {
    this.context = context;
    this.params = {...params};
    this.env = env;
    this.output = new GainNode(context, {gain: params.gain});
    this.voices = new Set();
    this.live = new Map();
    /** key → {param: AudioParam, map: value → param value}: params every voice hears through one node. */
    this.shared = {gain: {param: this.output.gain, map: value => value}};
  }

  /**
   * Command. Apply changed params (sync): smooth glides for shared AudioParams, voiceParam() for the rest.
   *
   * @param {object} params - full params
   * @param {Set<string>} [locked] - keys owned by automation right now (skipped)
   */
  update(params, locked = new Set()) {
    const now = this.context.currentTime;
    for (const [key, value] of Object.entries(params)) {
      if (value === this.params[key] || locked.has(key)) continue;
      this.params[key] = value;
      const shared = this.shared[key];
      if (shared) glideParam(shared.param, shared.map(value), now);
      else this.voiceParam(key, value, now);
    }
  }

  /**
   * Command. Automation value at a time: a linear ramp on shared params (`first` sets the starting point), otherwise
   * a change applied to sounding voices at that time and to later notes.
   *
   * @param {string} key
   * @param {number} value
   * @param {number} time
   * @param {boolean} [first=false] - start of an automation run (cancels later events, jumps to the value)
   */
  automate(key, value, time, first = false) {
    this.params[key] = value;
    const shared = this.shared[key];
    if (!shared) { this.voiceParam(key, value, time); return; }
    if (first) { shared.param.cancelScheduledValues(time); shared.param.setValueAtTime(shared.map(value), time); }
    else shared.param.linearRampToValueAtTime(shared.map(value), time);
  }

  /**
   * Command. Apply a non-shared param change to sounding voices (subclasses override; default: later notes only).
   *
   * @param {string} key
   * @param {*} value
   * @param {number} time
   */
  voiceParam(key, value, time) {}

  /**
   * Command. Build and start one voice (subclasses implement). Returns null when nothing can sound (e.g. no sample).
   *
   * @param {number} pitch
   * @param {number} vel - 0..1
   * @param {number} time
   * @returns {object|null} voice
   */
  startVoice(pitch, vel, time) { throw new Error(`${this.constructor.name} has no startVoice`); }

  /**
   * Command. Register a voice: tear it down when its first source ends.
   *
   * @param {object} voice
   * @returns {object} the voice
   */
  track(voice) {
    this.voices.add(voice);
    voice.sources[0].onended = () => {
      for (const [node, param] of voice.inbound) node.disconnect(param);
      disconnectAll(voice.sources);
      disconnectAll(voice.nodes);
      this.voices.delete(voice);
    };
    return voice;
  }

  /**
   * Command. A scheduled note: start at `time`, release after `duration` seconds.
   *
   * @param {number} pitch
   * @param {number} vel
   * @param {number} time
   * @param {number} duration - seconds
   */
  playNote(pitch, vel, time, duration) {
    const voice = this.startVoice(pitch, vel, time);
    if (voice) voice.release(time + duration);
  }

  /**
   * Command. A live note held until noteOff (a second noteOn of the same pitch releases the first).
   *
   * @param {number} pitch
   * @param {number} vel
   */
  noteOn(pitch, vel) {
    const time = this.context.currentTime;
    this.noteOff(pitch);
    const voice = this.startVoice(pitch, vel, time);
    if (voice) this.live.set(pitch, voice);
  }

  /**
   * Command. Release a live note.
   *
   * @param {number} pitch
   */
  noteOff(pitch) {
    const voice = this.live.get(pitch);
    if (!voice) return;
    this.live.delete(pitch);
    voice.release(this.context.currentTime);
  }

  /**
   * Command. Silence everything quickly (transport stop): sounding voices fade out, voices scheduled to start later
   * never start.
   *
   * @param {number} time
   */
  allOff(time) {
    for (const voice of this.voices) voice.kill(Math.max(time, voice.start));
    this.live.clear();
  }

  /** Command. Stop all voices and detach the output. */
  dispose() {
    this.allOff(this.context.currentTime);
    for (const shared of this.ownedSources ?? []) shared.stop();
    this.output.disconnect();
  }
}

/**
 * Command. Fade a gain to silence over KILL_FADE_SECONDS from `time` and stop the sources there.
 *
 * @param {AudioParam} gain
 * @param {AudioScheduledSourceNode[]} sources
 * @param {number} time
 */
export function killVoice(gain, sources, time) {
  holdParam(gain, time);
  gain.setTargetAtTime(0, time, KILL_FADE_SECONDS / 3);
  for (const source of sources) source.stop(time + KILL_FADE_SECONDS);
}

/**
 * Command. Cancel an AudioParam's events after `time` but keep the level it has there (no jump back to an older value
 * when a ramp is cut short). Firefox has no cancelAndHoldAtTime; there the param holds its last scheduled value.
 *
 * @param {AudioParam} param
 * @param {number} time
 */
export function holdParam(param, time) {
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(time);
  else param.cancelScheduledValues(time);
}
