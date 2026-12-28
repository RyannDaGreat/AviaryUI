/**
 * Builds the Web Audio graph that plays a project. Live playback (engine.js) and export (mixdown) use this same graph,
 * so what you hear is exactly what you export.
 */
import {clipEnd, clipLength, envelopeAt} from "./model.js";

const buffers = new WeakMap();  // clip channel array -> AudioBuffer (clip audio is immutable, so the cache never goes stale)

/**
 * Pure function. Linear gain of a dB value.
 *
 * @example dbToGain(-6.0206) // ≈ 0.5
 */
export const dbToGain = db => Math.pow(10, db / 20);

/**
 * Pure function. The tracks you hear: if any track is soloed, only the soloed ones; never muted ones.
 *
 * @param {import('./types.js').Track[]} tracks
 * @example audibleTracks([{solo: true, mute: false}, {solo: false, mute: false}]).length // 1
 */
export function audibleTracks(tracks) {
  const soloed = tracks.some(track => track.solo);
  return tracks.filter(track => !track.mute && (!soloed || track.solo));
}

/**
 * Query. The AudioBuffer holding a clip's audio, made once per channel array.
 *
 * @param {BaseAudioContext} context
 * @param {Float32Array[]} channels - [C][N]
 * @param {number} sampleRate
 * @returns {AudioBuffer}
 */
export function audioBufferOf(context, channels, sampleRate) {
  let buffer = buffers.get(channels[0]);
  if (!buffer || buffer.numberOfChannels !== channels.length) {
    buffer = new AudioBuffer({numberOfChannels: channels.length, length: Math.max(1, channels[0].length), sampleRate});
    channels.forEach((channel, c) => buffer.copyToChannel(channel, c));
    buffers.set(channels[0], buffer);
  }
  return buffer;
}

/**
 * Command. Schedules a gain param to follow a piecewise-linear curve given as timeline points, from timeline position
 * `from` (heard at context time `when`).
 *
 * @param {AudioParam} param
 * @param {{t: number, v: number}[]} points - sorted timeline points (samples)
 * @param {number} from - timeline sample heard at `when`
 * @param {number} when - context time (s)
 * @param {number} sampleRate
 * @param {number} scale - multiplies every value
 */
function scheduleCurve(param, points, from, when, sampleRate, scale) {
  param.setValueAtTime(envelopeAt(points, from) * scale, when);
  for (const point of points) if (point.t > from) param.linearRampToValueAtTime(point.v * scale, when + (point.t - from) / sampleRate);
}

/**
 * Pure function. A clip's gain curve as timeline points: its fades as linear ramps, times its clip gain.
 *
 * @param {import('./types.js').Clip} clip
 * @returns {{t: number, v: number}[]}
 * @example clipCurve({start: 0, gain: 1, fadeIn: 10, fadeOut: 0, channels: [new Float32Array(100)]}) // [{t:0,v:0},{t:10,v:1},{t:100,v:1}]
 */
export function clipCurve(clip) {
  const end = clipEnd(clip), length = clipLength(clip);
  const fadeIn = Math.min(clip.fadeIn, length), fadeOut = Math.min(clip.fadeOut, length - fadeIn);
  const points = [{t: clip.start, v: fadeIn ? 0 : 1}];
  if (fadeIn) points.push({t: clip.start + fadeIn, v: 1});
  points.push({t: end - fadeOut, v: 1});
  if (fadeOut) points.push({t: end, v: 0});
  return points.map(point => ({t: point.t, v: point.v * clip.gain}));
}

/**
 * Command. Builds and starts the graph that plays [from, to) of a project into `destination`, starting at context time
 * `when`. Returns handles to change track volume/pan live and to stop everything.
 *
 * @param {BaseAudioContext} context
 * @param {import('./types.js').Project} project
 * @param {{from: number, to: number, when: number, destination: AudioNode}} options - from/to in samples
 * @returns {{tracks: Map<string, {volume: GainNode, pan: StereoPannerNode}>, stop: () => void}}
 */
export function playProject(context, project, {from, to, when, destination}) {
  const rate = project.sampleRate, sources = [], tracks = new Map();
  for (const track of audibleTracks(project.tracks)) {
    const volume = new GainNode(context, {gain: dbToGain(track.volume)});
    const envelope = new GainNode(context);
    const pan = new StereoPannerNode(context, {pan: track.pan});
    scheduleCurve(envelope.gain, track.envelope, from, when, rate, 1);
    envelope.connect(volume).connect(pan).connect(destination);
    tracks.set(track.id, {volume, pan});
    for (const clip of track.clips) {
      if (clipEnd(clip) <= from || clip.start >= to) continue;
      const offset = Math.max(0, from - clip.start), stopAt = Math.min(clipLength(clip), to - clip.start);
      const source = new AudioBufferSourceNode(context, {buffer: audioBufferOf(context, clip.channels, rate)});
      const gain = new GainNode(context);
      const startAt = when + Math.max(0, clip.start - from) / rate;
      scheduleCurve(gain.gain, clipCurve(clip), clip.start + offset, startAt, rate, 1);
      source.connect(gain).connect(envelope);
      source.start(startAt, offset / rate, (stopAt - offset) / rate);
      sources.push(source);
    }
  }
  return {tracks, stop: () => { for (const source of sources) { source.onended = null; source.stop(); source.disconnect(); } }};
}

/**
 * Command (renders offline). Mixes [from, to) of a project to stereo exactly as playback sounds.
 *
 * @param {import('./types.js').Project} project
 * @param {number} from - samples
 * @param {number} to - samples
 * @returns {Promise<Float32Array[]>} [2][to - from]
 */
export async function mixdown(project, from, to) {
  const length = Math.max(1, to - from);
  const context = new OfflineAudioContext({numberOfChannels: 2, length, sampleRate: project.sampleRate});
  playProject(context, project, {from, to, when: 0, destination: context.destination});
  const rendered = await context.startRendering();
  return [rendered.getChannelData(0), rendered.getChannelData(1)];
}
