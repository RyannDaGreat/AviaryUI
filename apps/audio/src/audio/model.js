/**
 * The project model: pure functions that make and edit Projects (shapes in types.js).
 *
 * Every function returns new objects and never mutates its input, and audio arrays are shared, not copied, wherever an
 * edit leaves them unchanged (subarray views). So an undo snapshot is just the previous Project object.
 * Positions and lengths are integer samples. Clips on a track are sorted by start and never overlap.
 */

export const DEFAULT_RATE = 48000;  // Hz: the browser's usual device rate, so playback needs no resampling
export const TRACK_COLORS = 8;  // size of the track palette (--track-0 … --track-7 in the app theme)
export const DEFAULT_TRACK_HEIGHT = 3;  // squares: name row, volume row, pan row

/**
 * Near-pure function (random). A new unique id: a random version 4 UUID. Not crypto.randomUUID, which exists only on
 * secure pages; the app also runs over plain http on a LAN address, where getRandomValues still works.
 *
 * @returns {string}
 * @example uid() // "3f1c9a52-7d0e-4b1a-9c3e-5a2f8e61d7b4"
 */
export function uid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;  // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80;  // variant 10
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Pure function. Length of a clip in samples.
 *
 * @param {import('./types.js').Clip} clip
 * @returns {number}
 * @example clipLength({channels: [new Float32Array(480)]}) // 480
 */
export const clipLength = clip => clip.channels[0].length;

/**
 * Pure function. Timeline position just past a clip's last sample.
 *
 * @example clipEnd({start: 100, channels: [new Float32Array(50)]}) // 150
 */
export const clipEnd = clip => clip.start + clipLength(clip);

/**
 * Near-pure function (new id). A clip with defaults for everything not given.
 *
 * @param {Partial<import('./types.js').Clip> & {channels: Float32Array[]}} fields
 * @returns {import('./types.js').Clip}
 * @example makeClip({channels: [new Float32Array(10)]}).gain // 1
 */
export const makeClip = fields => ({id: uid(), name: "Clip", start: 0, gain: 1, fadeIn: 0, fadeOut: 0, ...fields});

/**
 * Near-pure function (new id). A track with defaults for everything not given.
 *
 * @param {Partial<import('./types.js').Track>} fields
 * @returns {import('./types.js').Track}
 * @example makeTrack({name: "Voice"}).view // "wave"
 */
export const makeTrack = (fields = {}) => ({id: uid(), name: "Track", color: 0, volume: 0, pan: 0, mute: false, solo: false,
  view: "wave", height: DEFAULT_TRACK_HEIGHT, clips: [], envelope: [], ...fields});

/**
 * Pure function. An empty project.
 *
 * @example emptyProject().tracks // []
 */
export const emptyProject = (sampleRate = DEFAULT_RATE) => ({version: 1, name: "Untitled", sampleRate, tracks: [], labels: []});

/**
 * Pure function. Timeline length of a project: the end of its last clip or label.
 *
 * @param {import('./types.js').Project} project
 * @returns {number} samples
 * @example projectLength({tracks: [{clips: [{start: 10, channels: [new Float32Array(5)]}]}], labels: [{end: 40}]}) // 40
 */
export function projectLength(project) {
  const ends = project.tracks.flatMap(track => track.clips.map(clipEnd)).concat(project.labels.map(label => label.end));
  return Math.max(0, ...ends);
}

/**
 * Pure function. Views of samples [a, b) of every channel (no copy).
 *
 * @param {Float32Array[]} channels - [C][N]
 * @returns {Float32Array[]} [C][b - a]
 * @example sliceChannels([Float32Array.of(1, 2, 3, 4)], 1, 3) // [Float32Array [2, 3]]
 */
export const sliceChannels = (channels, a, b) => channels.map(channel => channel.subarray(a, b));

/**
 * Pure function. Joins pieces end to end, channel by channel. A mono piece joined to stereo pieces is copied to both sides.
 *
 * @param {Float32Array[][]} pieces - each [C_i][N_i]
 * @returns {Float32Array[]} [max C_i][sum N_i]
 * @example concatChannels([[Float32Array.of(1)], [Float32Array.of(2, 3)]]) // [Float32Array [1, 2, 3]]
 */
export function concatChannels(pieces) {
  const count = Math.max(...pieces.map(piece => piece.length));
  const total = pieces.reduce((sum, piece) => sum + piece[0].length, 0);
  return Array.from({length: count}, (_, c) => {
    const out = new Float32Array(total);
    let at = 0;
    for (const piece of pieces) { out.set(piece[Math.min(c, piece.length - 1)], at); at += piece[0].length; }
    return out;
  });
}

/**
 * Pure function. Silent channels.
 *
 * @example zeros(2, 3) // [Float32Array [0, 0, 0], Float32Array [0, 0, 0]]
 */
export const zeros = (count, length) => Array.from({length: count}, () => new Float32Array(length));

/**
 * Pure function. The part of a clip between timeline positions a and b (clamped to the clip). Keeps the fade at each
 * end that survives; a cut end gets no fade. Returns null when the clip has no samples in [a, b).
 *
 * @param {import('./types.js').Clip} clip
 * @param {number} a - timeline start
 * @param {number} b - timeline end
 * @returns {import('./types.js').Clip|null}
 * @example cropClip({start: 0, channels: [new Float32Array(100)], fadeIn: 10, fadeOut: 10}, 50, 200) // {start: 50, …, fadeIn: 0, fadeOut: 10} (50 samples)
 */
export function cropClip(clip, a, b) {
  const from = Math.max(a, clip.start), to = Math.min(b, clipEnd(clip));
  if (to <= from) return null;
  const keepsStart = from === clip.start, keepsEnd = to === clipEnd(clip), length = to - from;
  return {...clip, id: keepsStart ? clip.id : uid(), start: from, channels: sliceChannels(clip.channels, from - clip.start, to - clip.start),
    fadeIn: keepsStart ? Math.min(clip.fadeIn, length) : 0, fadeOut: keepsEnd ? Math.min(clip.fadeOut, length) : 0};
}

/**
 * Pure function. Joins two clips into one: a's audio, then b's; a's start and fade-in, b's fade-out.
 *
 * @example joinClips({start: 0, channels: [Float32Array.of(1)], fadeIn: 0}, {channels: [Float32Array.of(2)], fadeOut: 0}).channels // [Float32Array [1, 2]]
 */
export const joinClips = (a, b) => ({...a, channels: concatChannels([a.channels, b.channels]), fadeOut: b.fadeOut});

/**
 * Pure function. Moves envelope points at or after `from` by `delta` and drops points that land in [from + delta, from)
 * when delta is negative (the removed range).
 *
 * @param {import('./types.js').EnvelopePoint[]} envelope
 * @example shiftEnvelope([{t: 0, v: 1}, {t: 50, v: .5}, {t: 100, v: 1}], 60, -30) // [{t: 0, v: 1}, {t: 70, v: 1}]
 */
export function shiftEnvelope(envelope, from, delta) {
  return envelope.filter(point => point.t < from + Math.min(0, delta) || point.t >= from)
    .map(point => point.t >= from ? {...point, t: point.t + delta} : point);
}

/**
 * Pure function. Removes the audio in [a, b) from a track. With ripple, everything after b moves left by b - a and a clip
 * that spanned the range becomes one clip again; without ripple the range is left empty (clips are split).
 *
 * @param {import('./types.js').Track} track
 * @returns {import('./types.js').Track}
 * @example removeRange(track, 48000, 96000, true) // the second second of audio gone, the rest pulled left
 */
export function removeRange(track, a, b, ripple) {
  if (b <= a) return track;
  const width = b - a, clips = [];
  for (const clip of track.clips) {
    const before = cropClip(clip, -Infinity, a), after = cropClip(clip, b, Infinity);
    if (ripple && before && after && before.start < a && clipEnd(after) > b) { clips.push(joinClips(before, after)); continue; }
    if (before) clips.push(before);
    if (after) clips.push(ripple ? {...after, start: after.start - width} : after);
  }
  return {...track, clips, envelope: ripple ? shiftEnvelope(track.envelope, b, -width) : track.envelope};
}

/**
 * Pure function. The clips of a track inside [a, b), with starts relative to a: what Copy puts on the clipboard.
 *
 * @returns {import('./types.js').Clip[]}
 * @example extractRange(track, 1000, 2000) // [{start: 0, channels: …1000 samples…}]
 */
export const extractRange = (track, a, b) => track.clips.map(clip => cropClip(clip, a, b)).filter(Boolean)
  .map(clip => ({...clip, id: uid(), start: clip.start - a}));

/**
 * Pure function. Splits a track's clip at timeline position t (no change when t is not strictly inside a clip).
 *
 * @example splitAt(track, 48000).clips.length // one more than before when 48000 falls inside a clip
 */
export function splitAt(track, t) {
  const clips = track.clips.flatMap(clip => clip.start < t && t < clipEnd(clip) ? [cropClip(clip, -Infinity, t), cropClip(clip, t, Infinity)] : [clip]);
  return {...track, clips};
}

/**
 * Pure function. Inserts pieces (clips with starts relative to `at`) into a track at `at`, pushing everything from `at`
 * onwards right by `width` (ripple insert, as Paste does). A clip spanning `at` is split there.
 *
 * @param {import('./types.js').Track} track
 * @param {number} at - timeline position
 * @param {import('./types.js').Clip[]} pieces - clips relative to at
 * @param {number} width - samples to push the rest right by
 * @example insertRange(track, 0, [{start: 0, channels: …}], 4800).clips[0].start // 0
 */
export function insertRange(track, at, pieces, width) {
  const split = splitAt(track, at);
  const moved = split.clips.map(clip => clip.start >= at ? {...clip, start: clip.start + width} : clip);
  const placed = pieces.map(clip => ({...clip, id: uid(), start: clip.start + at}));
  return {...track, clips: sortClips([...moved, ...placed]), envelope: shiftEnvelope(track.envelope, at, width)};
}

/**
 * Pure function. Clips sorted by start.
 *
 * @example sortClips([{start: 9}, {start: 1}]) // [{start: 1}, {start: 9}]
 */
export const sortClips = clips => [...clips].sort((a, b) => a.start - b.start);

/**
 * Pure function. Replaces the audio in [a, b) of every clip with silence (clip boundaries unchanged).
 *
 * @example silenceRange(track, 0, 4800) // the first 0.1 s of each clip there is now zeros
 */
export function silenceRange(track, a, b) {
  const clips = track.clips.map(clip => {
    const from = Math.max(a, clip.start), to = Math.min(b, clipEnd(clip));
    if (to <= from) return clip;
    const local = [from - clip.start, to - clip.start];
    return {...clip, channels: concatChannels([sliceChannels(clip.channels, 0, local[0]), zeros(clip.channels.length, to - from), sliceChannels(clip.channels, local[1], clipLength(clip))])};
  });
  return {...track, clips};
}

/**
 * Pure function. Keeps only the audio inside [a, b) (Trim audio). Nothing moves.
 *
 * @example trimToRange(track, 48000, 96000).clips // only the parts within that second
 */
export const trimToRange = (track, a, b) => ({...track, clips: track.clips.map(clip => cropClip(clip, a, b)).filter(Boolean)});

/**
 * Pure function. Range [from, to) covering every clip that overlaps [a, b), or null when none does.
 *
 * @example clipSpan(track, 10, 20) // {from: 0, to: 48000} when one clip of one second starts at 0
 */
export function clipSpan(track, a, b) {
  const hit = track.clips.filter(clip => clip.start < b && clipEnd(clip) > a);
  return hit.length ? {from: Math.min(...hit.map(clip => clip.start)), to: Math.max(...hit.map(clipEnd))} : null;
}

/**
 * Command-free async transform. Runs `process` on the part of each clip inside [a, b) and puts the result back in place.
 * When the result is longer or shorter (tempo change), the rest of that clip and the later clips of the track move by
 * the difference. Pure apart from awaiting `process`.
 *
 * @param {import('./types.js').Track} track
 * @param {(channels: Float32Array[], at: number) => Promise<Float32Array[]>} process - [C][N] -> [C][M]; `at` is the sample
 *   where the slice starts on the timeline, for effects that look at other tracks over the same stretch (Auto duck)
 * @returns {Promise<import('./types.js').Track>}
 * @example await processRange(track, 0, 48000, async ch => ch.map(c => c.map(x => -x))) // first second inverted
 */
export async function processRange(track, a, b, process) {
  const clips = [];
  let shift = 0;
  for (const clip of track.clips) {
    const from = Math.max(a, clip.start), to = Math.min(b, clipEnd(clip));
    if (to <= from) { clips.push(shift ? {...clip, start: clip.start + shift} : clip); continue; }
    const local = [from - clip.start, to - clip.start];
    const done = await process(sliceChannels(clip.channels, ...local), from);
    const channels = concatChannels([sliceChannels(clip.channels, 0, local[0]), done, sliceChannels(clip.channels, local[1], clipLength(clip))]);
    clips.push({...clip, start: clip.start + shift, channels});
    shift += done[0].length - (to - from);
  }
  return {...track, clips};
}

/**
 * Pure function. Where time moves when processRange changed a track's length: the (old, new) sample positions of every
 * clip edge and of the processed part's edges, in order. Between two points time maps linearly (so a stretched part
 * scales, a gap keeps its length); after the last point everything moves by the total change.
 *
 * @param {import('./types.js').Track} before
 * @param {import('./types.js').Track} after  the same track after processRange(before, a, b, ...)
 * @returns {[number, number][]}
 * @example warpPoints({clips: [{start: 0, channels: [new Float32Array(100)]}]}, {clips: [{start: 0, channels: [new Float32Array(50)]}]}, 0, 100) // [[0, 0], [0, 0], [100, 50], [100, 50]]
 */
export function warpPoints(before, after, a, b) {
  return before.clips.flatMap((clip, i) => {
    const moved = after.clips[i];
    const from = Math.max(a, clip.start), to = Math.min(b, clipEnd(clip));
    const processed = to > from ? clipLength(moved) - (clipLength(clip) - (to - from)) : 0;
    const newFrom = moved.start + (to > from ? from - clip.start : 0);
    return to > from
      ? [[clip.start, moved.start], [from, newFrom], [to, newFrom + processed], [clipEnd(clip), clipEnd(moved)]]
      : [[clip.start, moved.start], [clipEnd(clip), clipEnd(moved)]];
  });
}

/**
 * Pure function. Maps a time through warpPoints (piecewise linear; identity before the first point).
 *
 * @param {[number, number][]} points
 * @param {number} t
 * @returns {number}
 * @example warpTime([[0, 0], [0, 0], [100, 50], [100, 50]], 50) // 25
 * @example warpTime([[0, 0], [0, 0], [100, 50], [100, 50]], 150) // 100
 */
export function warpTime(points, t) {
  if (!points.length || t <= points[0][0]) return t;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (t < x1 && x1 > x0) return y0 + ((t - x0) * (y1 - y0)) / (x1 - x0);
  }
  const [lastOld, lastNew] = points[points.length - 1];
  return t + (lastNew - lastOld);
}

/**
 * Pure function. Mixes a track's clips over [a, b) into one buffer, with clip gain and fades applied (not the track's
 * volume, pan or envelope). Empty parts are silence.
 *
 * @param {import('./types.js').Track} track
 * @returns {Float32Array[]} [C][b - a], C = most channels of any clip in the range (1 if none)
 * @example renderTrackRange(track, 0, 4800)[0].length // 4800
 */
export function renderTrackRange(track, a, b) {
  const hit = track.clips.filter(clip => clip.start < b && clipEnd(clip) > a);
  const out = zeros(Math.max(1, ...hit.map(clip => clip.channels.length)), Math.max(0, b - a));
  for (const clip of hit) {
    const from = Math.max(a, clip.start), to = Math.min(b, clipEnd(clip));
    for (let c = 0; c < out.length; c++) {
      const source = clip.channels[Math.min(c, clip.channels.length - 1)], target = out[c];
      for (let t = from; t < to; t++) target[t - a] += source[t - clip.start] * clip.gain * fadeGain(clip, t - clip.start);
    }
  }
  return out;
}

/**
 * Pure function. Gain of a clip's fades at local sample i (linear ramps; 1 outside the fades).
 *
 * @example fadeGain({fadeIn: 100, fadeOut: 0, channels: [new Float32Array(1000)]}, 25) // 0.25
 */
export function fadeGain(clip, i) {
  const length = clipLength(clip);
  let gain = 1;
  if (clip.fadeIn > 0 && i < clip.fadeIn) gain *= i / clip.fadeIn;
  if (clip.fadeOut > 0 && i >= length - clip.fadeOut) gain *= (length - i) / clip.fadeOut;
  return gain;
}

/**
 * Pure function. Mixes several channel buffers of the same length (mono sources go to both sides of a stereo mix).
 *
 * @param {Float32Array[][]} buffers - each [C_i][N]
 * @returns {Float32Array[]} [max C_i][N]
 * @example mixBuffers([[Float32Array.of(1)], [Float32Array.of(2)]]) // [Float32Array [3]]
 */
export function mixBuffers(buffers) {
  if (!buffers.length) return [new Float32Array(0)];
  const out = zeros(Math.max(...buffers.map(b => b.length)), buffers[0][0].length);
  for (const buffer of buffers) out.forEach((target, c) => { const source = buffer[Math.min(c, buffer.length - 1)]; for (let i = 0; i < target.length; i++) target[i] += source[i]; });
  return out;
}

/**
 * Pure function. Envelope gain at timeline position t (linear between points; held flat past the ends; 1 if empty).
 *
 * @param {import('./types.js').EnvelopePoint[]} envelope - sorted by t
 * @example envelopeAt([{t: 0, v: 1}, {t: 100, v: 0}], 25) // 0.75
 */
export function envelopeAt(envelope, t) {
  if (!envelope.length) return 1;
  if (t <= envelope[0].t) return envelope[0].v;
  const last = envelope[envelope.length - 1];
  if (t >= last.t) return last.v;
  const i = envelope.findIndex(point => point.t > t), p = envelope[i - 1], q = envelope[i];
  return p.v + (q.v - p.v) * (t - p.t) / (q.t - p.t);
}

/**
 * Pure function. Moves a clip to `start` on a target track's clips, sliding it into the nearest free gap so clips never
 * overlap. Returns the start it lands on, or null when the clip fits in no gap near there.
 *
 * @param {import('./types.js').Clip[]} others - the target track's other clips, sorted
 * @param {number} length - the moving clip's length
 * @param {number} start - wanted start
 * @returns {number|null}
 * @example fitStart([{start: 100, channels: [new Float32Array(100)]}], 50, 120) // 200 (pushed past the clip it hit)
 */
export function fitStart(others, length, start) {
  const gaps = [];
  let free = 0;
  for (const clip of others) { gaps.push([free, clip.start]); free = clipEnd(clip); }
  gaps.push([free, Infinity]);
  const options = gaps.filter(([a, b]) => b - a >= length).map(([a, b]) => Math.min(Math.max(start, a), b - length));
  if (!options.length) return null;
  return options.reduce((best, s) => Math.abs(s - start) < Math.abs(best - start) ? s : best);
}

/**
 * Pure function. Replaces one track of a project (matched by id).
 *
 * @example withTrack(project, {...project.tracks[0], mute: true}).tracks[0].mute // true
 */
export const withTrack = (project, track) => ({...project, tracks: project.tracks.map(t => t.id === track.id ? track : t)});

/**
 * Pure function. Applies fn to every track whose id is in ids.
 *
 * @example mapTracks(project, ["a"], t => ({...t, solo: true}))
 */
export const mapTracks = (project, ids, fn) => ({...project, tracks: project.tracks.map(t => ids.includes(t.id) ? fn(t) : t)});

/**
 * Pure function. Moves labels at or after `from` by delta and drops labels inside a removed range (delta < 0).
 *
 * @example shiftLabels([{start: 10, end: 10}, {start: 100, end: 120}], 50, -20) // [{start: 10, end: 10}, {start: 80, end: 100}]
 */
export function shiftLabels(labels, from, delta) {
  return labels.filter(l => !(delta < 0 && l.start >= from + delta && l.start < from))
    .map(l => l.start >= from ? {...l, start: l.start + delta, end: l.end + delta} : l);
}

/**
 * Pure function. Seconds to whole samples.
 *
 * @example toSamples(1.5, 48000) // 72000
 */
export const toSamples = (seconds, sampleRate) => Math.round(seconds * sampleRate);

/**
 * Pure function. Formats a sample position as h:mm:ss.mmm (hours only when needed).
 *
 * @example formatTime(90 * 48000 + 24000, 48000) // "1:30.500"
 * @example formatTime(3725 * 48000, 48000) // "1:02:05.000"
 */
export function formatTime(samples, sampleRate) {
  const total = Math.max(0, samples) / sampleRate, hours = Math.floor(total / 3600), minutes = Math.floor(total / 60) % 60;
  const seconds = (total % 60).toFixed(3).padStart(6, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}
