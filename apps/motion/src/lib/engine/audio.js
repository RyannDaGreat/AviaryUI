// Playback audio engine and offline mixdown. Every audio clip on an audible track (model/project.js audibleTracks)
// becomes an AudioBufferSourceNode -> GainNode (volume keyframes, fades) -> StereoPannerNode (pan) -> master gain.
// Playback and mixdown build the same graph (scheduleMix), one into the AudioContext, one into an OfflineAudioContext.
// The AudioContext clock is the player's master clock: now() is timeline seconds, and it advances with or without sound.
// Speed changes pitch (playbackRate), as on tape: no time stretching.
import {audibleTracks, clipEnd} from "../model/project.js";
import {valueAt, isAnimated} from "../model/anim.js";
import {pool} from "./media.js";
import {setStatus} from "../store.svelte.js";

const ENVELOPE_RATE = 100;  // Hz: volume and pan automation is sampled this often (10 ms steps: smooth to the ear, cheap to build)
const START_LEAD = 0.05;  // s: sources start this far after "now", so the first one is scheduled before its start time passes
const RESUME_WAIT = 300;  // ms: how long play() waits for a suspended context to resume before playing picture without sound
const METER_SIZE = 1024;  // analyser window in samples (about 21 ms at 48 kHz: one display frame of signal)
const MIX_CHANNELS = 2;  // stereo out

let context = null, master = null, meters = null;  // live graph, created on the first play (a user gesture)
let voices = [];  // the playing source nodes
let clock = null;  // {t, at, read}: timeline second t at clock reading `at`; read() returns seconds of the clock in use
let playing = false, stoppedAt = 0;
let generation = 0;  // bumps on every play and stop, so a play still loading sound when another starts gives up

/**
 * Pure function. The gain of a clip at local time u (seconds from its start): its animated volume times its fades.
 *
 * @param {object} clip - volume, fadeIn, fadeOut, duration
 * @param {number} u
 * @returns {number}
 *
 * @example clipGainAt({volume: 0.5, fadeIn: 1, fadeOut: 0, duration: 4}, 0.5) // 0.25
 * @example clipGainAt({volume: 1, fadeIn: 0, fadeOut: 2, duration: 4}, 3) // 0.5
 * @example clipGainAt({volume: {keys: [{t: 0, v: 0, ease: "linear"}, {t: 2, v: 1, ease: "linear"}]}, fadeIn: 0, fadeOut: 0, duration: 4}, 1) // 0.5
 */
export function clipGainAt(clip, u) {
  const fadeIn = clip.fadeIn > 0 ? Math.min(1, u / clip.fadeIn) : 1;
  const fadeOut = clip.fadeOut > 0 ? Math.min(1, (clip.duration - u) / clip.fadeOut) : 1;
  return valueAt(clip.volume, u) * Math.max(0, fadeIn) * Math.max(0, fadeOut);
}

/**
 * Pure function. Samples a function of local time at `rate` Hz from u0 to u1 (both ends included), for setValueCurveAtTime.
 *
 * @param {(u: number) => number} curve
 * @param {number} u0
 * @param {number} u1
 * @param {number} rate - Samples per second
 * @returns {Float32Array} At least two values
 *
 * @example sampleCurve(u => u * 10, 0, 0.5, 4) // Float32Array [0, 2.5, 5]
 */
export function sampleCurve(curve, u0, u1, rate) {
  const count = Math.max(2, Math.ceil((u1 - u0) * rate) + 1);
  return Float32Array.from({length: count}, (_, i) => curve(u0 + (u1 - u0) * i / (count - 1)));
}

/**
 * Pure function. True when a clip's gain changes over time (keyframed volume or a fade), so it needs an automation curve.
 *
 * @param {object} clip
 * @returns {boolean}
 *
 * @example gainMoves({volume: 1, fadeIn: 0, fadeOut: 0.5}) // true
 * @example gainMoves({volume: 0.8, fadeIn: 0, fadeOut: 0}) // false
 */
export const gainMoves = clip => isAnimated(clip.volume) || clip.fadeIn > 0 || clip.fadeOut > 0;

/**
 * Pure function. The audio clips heard in a timeline span: clips on audible tracks with sound-bearing media, overlapping [t0, t1).
 *
 * @param {object} project
 * @param {number} t0
 * @param {number} t1
 * @returns {object[]} Clips
 *
 * @example audibleClips(project, 0, 10).map(clip => clip.id) // ["clip-music", "clip-voice"]
 */
export function audibleClips(project, t0, t1) {
  const tracks = new Set(audibleTracks(project).map(track => track.id));
  return Object.values(project.clips).filter(clip => {
    const media = project.media[clip.mediaId];
    return tracks.has(clip.trackId) && clip.kind === "media" && media && (media.kind === "audio" || media.kind === "music" || media.hasAudio)
      && clipEnd(clip) > t0 && clip.start < t1;
  });
}

/**
 * Command. Builds the mix graph of [t0, t1) into a context: one source, gain and panner per clip, all into `destination`,
 * timeline second t0 heard at context time `when`. Buffers must already be loaded (see loadBuffers).
 *
 * @param {BaseAudioContext} audioContext
 * @param {AudioNode} destination
 * @param {object} project
 * @param {Map<string, AudioBuffer>} buffers - media id -> decoded sound
 * @param {number} t0 - Timeline seconds
 * @param {number} t1 - Timeline seconds
 * @param {number} when - Context seconds at which t0 is heard
 * @returns {AudioBufferSourceNode[]} The sources (to stop them)
 */
export function scheduleMix(audioContext, destination, project, buffers, t0, t1, when) {
  const sources = [];
  for (const clip of audibleClips(project, t0, t1)) {
    const buffer = buffers.get(clip.mediaId);
    if (!buffer) continue;  // media without decodable sound (a video file with no audio track) plays silent
    const from = Math.max(t0, clip.start), to = Math.min(t1, clipEnd(clip));
    const offset = clip.in + (from - clip.start) * clip.speed;
    if (offset >= buffer.duration || to <= from) continue;
    const start = when + (from - t0), span = to - from;
    const source = new AudioBufferSourceNode(audioContext, {buffer, playbackRate: clip.speed});
    const gain = new GainNode(audioContext);
    const panner = new StereoPannerNode(audioContext);
    const u0 = from - clip.start, u1 = to - clip.start;
    if (gainMoves(clip)) gain.gain.setValueCurveAtTime(sampleCurve(u => clipGainAt(clip, u), u0, u1, ENVELOPE_RATE), start, span);
    else gain.gain.value = valueAt(clip.volume, u0);
    if (isAnimated(clip.pan)) panner.pan.setValueCurveAtTime(sampleCurve(u => valueAt(clip.pan, u), u0, u1, ENVELOPE_RATE), start, span);
    else panner.pan.value = clip.pan;
    source.connect(gain).connect(panner).connect(destination);
    source.start(start, offset, span * clip.speed);
    sources.push(source);
  }
  return sources;
}

/**
 * Command (decodes or renders missing sound). The decoded sound of every clip heard in [t0, t1), by media id.
 *
 * @param {object} project
 * @param {number} t0
 * @param {number} t1
 * @returns {Promise<Map<string, AudioBuffer>>}
 */
export async function loadBuffers(project, t0, t1) {
  const ids = [...new Set(audibleClips(project, t0, t1).map(clip => clip.mediaId))];
  const buffers = await Promise.all(ids.map(id => pool.loadAudio(project.media[id], project.sampleRate)));
  return new Map(ids.map((id, i) => [id, buffers[i]]).filter(([, buffer]) => buffer));
}

/** Command. Creates the live context, master gain and stereo meters (first play, inside the user's click). */
function createContext() {
  context = new AudioContext({latencyHint: "interactive"});
  master = new GainNode(context);
  const splitter = new ChannelSplitterNode(context, {numberOfOutputs: MIX_CHANNELS});
  meters = Array.from({length: MIX_CHANNELS}, (_, channel) => {
    const analyser = new AnalyserNode(context, {fftSize: METER_SIZE});
    splitter.connect(analyser, channel);
    return {analyser, samples: new Float32Array(METER_SIZE)};
  });
  master.connect(context.destination);
  master.connect(splitter);
}

/**
 * Command. Resumes a suspended context, waiting at most RESUME_WAIT ms (outside a user gesture the browser keeps it
 * suspended and resume() never settles).
 *
 * @returns {Promise<boolean>} True when the context runs
 */
async function resumeContext() {
  if (context.state === "running") return true;
  const resumed = context.resume().catch(error => { console.error(error); setStatus(`Sound: ${error.message}`); });
  await Promise.race([resumed, new Promise(resolve => setTimeout(resolve, RESUME_WAIT))]);
  return context.state === "running";
}

export const audio = {
  /**
   * Command. Plays the mix from timeline second t. Call it inside the user's click: browsers only start sound on a gesture.
   * Without a running context the clock falls back to performance.now() and the picture plays silent.
   *
   * @param {object} project
   * @param {number} t
   */
  async play(project, t) {
    if (!context) createContext();
    this.stop();
    const mine = ++generation;
    playing = true;
    stoppedAt = t;  // now() holds t while the sound loads
    const running = await resumeContext();
    const end = Math.max(t, ...Object.values(project.clips).map(clipEnd));
    const buffers = await loadBuffers(project, t, end);
    if (mine !== generation) return;  // stopped or restarted while loading
    if (!running) {
      setStatus("Sound starts after a click");
      clock = {t, at: performance.now() / 1000, read: () => performance.now() / 1000};
      return;
    }
    const when = context.currentTime + START_LEAD;
    clock = {t, at: when, read: () => context.currentTime};
    voices = scheduleMix(context, master, project, buffers, t, end, when);
  },

  /** Command. Stops every voice; now() holds where playback stopped. */
  stop() {
    if (playing) stoppedAt = this.now();
    generation += 1;
    playing = false;
    for (const voice of voices) { voice.stop(); voice.disconnect(); }
    voices = [];
    clock = null;
  },

  /**
   * Query. Timeline seconds from the master clock (the AudioContext's, else performance.now()). Holds t until the first
   * source starts, so the playhead never steps back.
   *
   * @returns {number}
   */
  now() {
    if (!clock) return stoppedAt;
    return clock.t + Math.max(0, clock.read() - clock.at);
  },

  /**
   * Query. Stereo peak levels of the last few milliseconds of output, 0..1 (above 1 clips).
   *
   * @returns {[number, number]}
   */
  level() {
    if (!meters || !playing) return [0, 0];
    return meters.map(({analyser, samples}) => {
      analyser.getFloatTimeDomainData(samples);
      let peak = 0;
      for (const value of samples) peak = Math.max(peak, Math.abs(value));
      return peak;
    });
  },

  /**
   * Command. Rebuilds the mix after an edit while playing (keeps the playhead).
   *
   * @param {object} project
   */
  refresh(project) {
    if (playing) return this.play(project, this.now());
  },

  /** Query. True while the engine is playing. */
  get playing() { return playing; },
};

/**
 * Command (renders offline). The mix of timeline seconds [t0, t1) as an AudioBuffer: the same graph as playback.
 *
 * @param {object} project
 * @param {number} t0
 * @param {number} t1
 * @param {number} sampleRate
 * @returns {Promise<AudioBuffer>}
 *
 * @example (await renderMix(project, 0, 10, 48000)).duration // 10
 */
export async function renderMix(project, t0, t1, sampleRate) {
  const offline = new OfflineAudioContext(MIX_CHANNELS, Math.max(1, Math.ceil((t1 - t0) * sampleRate)), sampleRate);
  scheduleMix(offline, offline.destination, project, await loadBuffers(project, t0, t1), t0, t1, 0);
  return offline.startRendering();
}
