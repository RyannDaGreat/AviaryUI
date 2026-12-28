/**
 * Voice plumbing shared by all instruments: a voice is a set of Web Audio nodes behind one output gain.
 * It tracks its nodes so they can be disconnected when the voice ends, and it can be stopped early without a click.
 */
import { SILENCE, decayValue, silentAfter, whiteNoise } from './dsp.js';

const STOP_RELEASE = 0.05; // s, length of the fade-out used by stop()
const MIN_ATTACK = 0.002; // s, an instant start would click
const NOISE_SECONDS = 2; // length of the looping noise buffer; long enough that the loop is not heard as a rhythm
const NOISE_SEED = 12345;

const noiseBuffers = new WeakMap(); // AudioContext -> AudioBuffer
const periodicWaves = new WeakMap(); // AudioContext -> Map(harmonics array -> PeriodicWave)

/**
 * Command. Creates a voice: an output gain connected to destination. Adds one GainNode to the graph.
 *
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} destination
 * @returns {{ctx, out: GainNode, nodes: AudioNode[], sources: AudioScheduledSourceNode[]}}
 */
export function createVoice(ctx, destination) {
  const out = ctx.createGain();
  out.connect(destination);
  return { ctx, out, nodes: [out], sources: [] };
}

/**
 * Command. Registers a node with the voice so it is disconnected when the voice ends. Returns the node.
 *
 * @param {object} voice
 * @param {AudioNode} node
 * @returns {AudioNode}
 */
export function track(voice, node) {
  voice.nodes.push(node);
  return node;
}

/**
 * Command. Starts a source node at startAt, stops it at stopAt, and registers it with the voice. Returns the source.
 *
 * @param {object} voice
 * @param {AudioScheduledSourceNode} source
 * @param {number} startAt - AudioContext time
 * @param {number} stopAt - AudioContext time
 * @param {number} [offset] - Offset into the buffer, for AudioBufferSourceNode only
 * @returns {AudioScheduledSourceNode}
 */
export function playSource(voice, source, startAt, stopAt, offset) {
  if (offset === undefined) source.start(startAt);
  else source.start(startAt, offset);
  source.stop(stopAt);
  voice.sources.push(source);
  return track(voice, source);
}

/**
 * Query. The shared looping white noise buffer of a context (made once per context).
 *
 * @param {BaseAudioContext} ctx
 * @returns {AudioBuffer} mono, NOISE_SECONDS long
 */
export function noiseBuffer(ctx) {
  if (!noiseBuffers.has(ctx)) {
    const length = Math.round(ctx.sampleRate * NOISE_SECONDS);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    buffer.copyToChannel(whiteNoise(length, NOISE_SEED), 0);
    noiseBuffers.set(ctx, buffer);
  }
  return noiseBuffers.get(ctx);
}

/**
 * Command. Creates a looping noise source, started at a random place in the buffer, and registers it with the voice.
 *
 * @param {object} voice
 * @param {number} startAt - AudioContext time
 * @param {number} stopAt - AudioContext time
 * @param {number} offsetFraction - 0 to 1, where in the noise buffer to start
 * @returns {AudioBufferSourceNode}
 */
export function playNoise(voice, startAt, stopAt, offsetFraction) {
  const source = voice.ctx.createBufferSource();
  source.buffer = noiseBuffer(voice.ctx);
  source.loop = true;
  return playSource(voice, source, startAt, stopAt, offsetFraction * NOISE_SECONDS);
}

/**
 * Query. A PeriodicWave with sine-phase harmonics, made once per context and harmonics array.
 *
 * @param {BaseAudioContext} ctx
 * @param {number[]} harmonics - Amplitude per harmonic number; index 0 (DC) is ignored
 * @returns {PeriodicWave}
 */
export function periodicWave(ctx, harmonics) {
  if (!periodicWaves.has(ctx)) periodicWaves.set(ctx, new Map());
  const cache = periodicWaves.get(ctx);
  if (!cache.has(harmonics)) {
    const imag = Float32Array.from(harmonics);
    cache.set(harmonics, ctx.createPeriodicWave(new Float32Array(imag.length), imag));
  }
  return cache.get(harmonics);
}

/**
 * Command. Schedules an amplitude envelope on a gain AudioParam and returns when the sound is inaudible.
 *
 * Sustained (tau = Infinity): linear attack, hold until start + duration, linear release.
 * Decaying (finite tau): linear attack, exponential decay, and when the note ends an exponential release (damper)
 * with time constant min(release, tau). A decay that reaches silence before the note ends needs no release.
 *
 * @param {AudioParam} param - A gain AudioParam, assumed to be at 0 before start
 * @param {object} env
 * @param {number} env.start - AudioContext time of the note start
 * @param {number} env.duration - Notated length in seconds
 * @param {number} env.attack - Attack in seconds (shortened for very short notes)
 * @param {number} env.peak - Level at the end of the attack
 * @param {number} env.tau - Decay time constant in seconds, or Infinity for a sustained sound
 * @param {number} env.release - Sustained: seconds of linear release. Decaying: release time constant in seconds.
 * @returns {number} AudioContext time after which the sound is below the silence level
 */
export function applyEnvelope(param, { start, duration, attack, peak, tau, release }) {
  const attackTime = Math.max(Math.min(attack, duration / 2), MIN_ATTACK);
  const attackEnd = start + attackTime;
  const noteEnd = Math.max(start + duration, attackEnd);
  param.setValueAtTime(0, start);
  param.linearRampToValueAtTime(peak, attackEnd);
  if (tau === Infinity) {
    param.setValueAtTime(peak, noteEnd);
    param.linearRampToValueAtTime(0, noteEnd + release);
    return noteEnd + release;
  }
  param.setTargetAtTime(0, attackEnd, tau);
  const naturalEnd = attackEnd + silentAfter(tau);
  if (noteEnd >= naturalEnd) return naturalEnd;
  const levelAtEnd = decayValue(peak, tau, noteEnd - attackEnd);
  const releaseTau = Math.min(release, tau);
  param.setValueAtTime(levelAtEnd, noteEnd);
  param.setTargetAtTime(0, noteEnd, releaseTau);
  return noteEnd + releaseTau * Math.log(levelAtEnd / (peak * SILENCE));
}

/**
 * Command. Finishes a voice: wires up cleanup and returns the handle given to callers.
 * When every source has ended, all nodes of the voice are disconnected so nothing piles up.
 *
 * @param {object} voice
 * @param {number} startTime - AudioContext time the voice starts sounding
 * @param {number} endTime - AudioContext time the voice is inaudible
 * @returns {{endTime: number, stop: function(number): void}}
 */
export function finishVoice(voice, startTime, endTime) {
  const { ctx, out, nodes, sources } = voice;
  let running = sources.length;
  const sourceEnded = () => {
    running -= 1;
    if (running === 0) nodes.forEach(node => node.disconnect());
  };
  sources.forEach(source => { source.onended = sourceEnded; });
  const handle = {
    endTime,
    stop(at) {
      const from = Math.max(at, ctx.currentTime);
      const until = from + STOP_RELEASE;
      if (until >= handle.endTime) return;
      out.gain.cancelScheduledValues(from);
      out.gain.setValueAtTime(1, from);
      out.gain.linearRampToValueAtTime(0, until);
      const stopAt = Math.max(until, startTime);
      sources.forEach(source => source.stop(stopAt));
      handle.endTime = stopAt;
    },
  };
  return handle;
}
