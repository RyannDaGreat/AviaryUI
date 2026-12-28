// The project document: plain JSON, saved as project.json inside a .pmotion file. Runtime objects (blobs, decoded audio,
// video elements, peaks) never live here: engine/media.js keeps them by media id. Every edit goes through the store
// (store.svelte.js commit), which snapshots this object for undo. Times are seconds (floats); frame snapping is done
// by the UI with snapToFrame.
//
// Project {version, name, width, height, fps, sampleRate, background: [r,g,b] 0..1,
//          media: {[id]: Media}, tracks: Track[] (display order, top to bottom: video tracks, then audio tracks),
//          clips: {[id]: Clip}, markers: [{id, t, label}]}
// Media   {id, name, kind: "video"|"audio"|"image"|"generator"|"music", duration (s, null = endless: image, generator),
//          width, height, hasAudio, source}
//          source: {type: "file", key, mime}            the bytes live in the media pool and in the saved file under media/<key>
//                | {type: "generator", generator, params} a GLSL scene from engine/generators.js
//                | {type: "music", recipe, seed, bpm, duration}  synthesized by engine/music.js
// Track   {id, kind: "video"|"audio", name, muted, solo, locked, hidden}
// Clip    {id, trackId, kind: "media"|"title"|"solid"|"adjustment", mediaId, name, start, duration, in, speed, linkId,
//          transform: {x, y, scale, rotation, anchorX, anchorY}, opacity, blend, effects: Effect[], transition,
//          title, solid, volume, pan, fadeIn, fadeOut}
//          start: timeline seconds; duration: timeline seconds; in: source seconds at the clip's start; speed: source s per timeline s.
//          transform x/y: project pixels from the frame centre; scale 1 = the source fitted inside the frame; rotation: degrees.
//          Every transform value, opacity, volume, pan and effect parameter is an animated value (model/anim.js).
//          transition: null | {type, duration, ease}: at the clip's head, from the clip that ends where this one starts on the same track.
//          volume: linear gain (1 = unity); fadeIn/fadeOut: seconds.
// Effect  {id, type, enabled, params: {[key]: animated value}}  (types: engine/effects.js EFFECTS)

export const PROJECT_VERSION = 1;
export const DEFAULT_SIZE = {width: 1920, height: 1080};
export const DEFAULT_FPS = 30;
export const DEFAULT_SAMPLE_RATE = 48000;
export const STILL_DURATION = 5;  // seconds an image, title or generator clip lasts when first dropped (an editor's usual still length)

let counter = 0;
/**
 * Near-pure function (advances a counter and reads the clock). A short unique id with a readable prefix.
 *
 * @param {string} prefix
 * @returns {string}
 *
 * @example uid("clip") // "clip-lq3k2a-7"
 */
export const uid = prefix => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;

/**
 * Pure function. The default transform: centred, fitted, upright.
 *
 * @returns {{x: number, y: number, scale: number, rotation: number, anchorX: number, anchorY: number}}
 *
 * @example defaultTransform().scale // 1
 */
export const defaultTransform = () => ({x: 0, y: 0, scale: 1, rotation: 0, anchorX: 0, anchorY: 0});

/**
 * Near-pure function (new ids). An empty project with two video and two audio tracks.
 *
 * @param {object} [options] - name, width, height, fps
 * @returns {object} Project
 *
 * @example newProject({name: "Intro"}).tracks.map(track => track.name) // ["V2", "V1", "A1", "A2"]
 */
export function newProject({name = "Untitled", width = DEFAULT_SIZE.width, height = DEFAULT_SIZE.height, fps = DEFAULT_FPS} = {}) {
  return {
    version: PROJECT_VERSION, name, width, height, fps, sampleRate: DEFAULT_SAMPLE_RATE, background: [0, 0, 0],
    media: {}, clips: {}, markers: [],
    tracks: [newTrack("video", "V2"), newTrack("video", "V1"), newTrack("audio", "A1"), newTrack("audio", "A2")],
  };
}

/**
 * Near-pure function (new id). A track.
 *
 * @param {"video"|"audio"} kind
 * @param {string} name
 * @returns {object} Track
 *
 * @example newTrack("audio", "A3").kind // "audio"
 */
export const newTrack = (kind, name) => ({id: uid("track"), kind, name, muted: false, solo: false, locked: false, hidden: false});

/**
 * Near-pure function (new id). A media entry.
 *
 * @param {object} fields - name, kind, duration, width, height, hasAudio, source
 * @returns {object} Media
 *
 * @example newMedia({name: "Aurora", kind: "generator", source: {type: "generator", generator: "aurora", params: {}}}).duration // null
 */
export const newMedia = fields => ({id: uid("media"), duration: null, width: DEFAULT_SIZE.width, height: DEFAULT_SIZE.height, hasAudio: false, ...fields});

/**
 * Near-pure function (new id). A clip with every field at its default; `fields` overrides.
 *
 * @param {object} fields - At least trackId, kind, start, duration
 * @returns {object} Clip
 *
 * @example newClip({trackId: "t", kind: "solid", start: 0, duration: 2}).opacity // 1
 */
export const newClip = fields => ({
  id: uid("clip"), mediaId: null, name: "", in: 0, speed: 1, linkId: null,
  transform: defaultTransform(), opacity: 1, blend: "normal", effects: [], transition: null,
  title: null, solid: null, volume: 1, pan: 0, fadeIn: 0, fadeOut: 0, ...fields,
});

/**
 * Near-pure function (new id). An effect instance with its registry defaults; `params` overrides.
 *
 * @param {{type: string, params: Array<{key: string, default: *}>}} spec - A registry entry from engine/effects.js
 * @param {object} [params]
 * @returns {object} Effect
 *
 * @example newEffect({type: "blur", params: [{key: "radius", default: 8}]}).params.radius // 8
 */
export const newEffect = (spec, params = {}) => ({
  id: uid("fx"), type: spec.type, enabled: true,
  params: {...Object.fromEntries(spec.params.map(param => [param.key, structuredClone(param.default)])), ...params},
});

/**
 * Pure function. Timeline second where a clip ends.
 *
 * @param {{start: number, duration: number}} clip
 * @returns {number}
 *
 * @example clipEnd({start: 2, duration: 3}) // 5
 */
export const clipEnd = clip => clip.start + clip.duration;

/**
 * Pure function. The project's length: the end of its last clip.
 *
 * @param {object} project
 * @returns {number} Seconds
 *
 * @example projectDuration({clips: {a: {start: 1, duration: 4}, b: {start: 0, duration: 2}}}) // 5
 */
export const projectDuration = project => Math.max(0, ...Object.values(project.clips).map(clipEnd));

/**
 * Pure function. The clips of one track, in time order.
 *
 * @param {object} project
 * @param {string} trackId
 * @returns {object[]}
 *
 * @example trackClips({clips: {a: {trackId: "t", start: 3}, b: {trackId: "t", start: 1}}}, "t").map(clip => clip.start) // [1, 3]
 */
export const trackClips = (project, trackId) => Object.values(project.clips).filter(clip => clip.trackId === trackId).sort((a, b) => a.start - b.start);

/**
 * Pure function. The clip of a track under timeline second t, if any (start inclusive, end exclusive).
 *
 * @param {object} project
 * @param {string} trackId
 * @param {number} t
 * @returns {object|undefined}
 *
 * @example clipAt({clips: {a: {trackId: "t", start: 1, duration: 2}}}, "t", 2.5).start // 1
 */
export const clipAt = (project, trackId, t) => Object.values(project.clips).find(clip => clip.trackId === trackId && clip.start <= t && t < clipEnd(clip));

/**
 * Pure function. The clip that ends exactly where `clip` starts on its track (the outgoing side of its transition).
 *
 * @param {object} project
 * @param {object} clip
 * @returns {object|undefined}
 *
 * @example previousAdjacent({clips: {a: {id: "a", trackId: "t", start: 0, duration: 2}}}, {id: "b", trackId: "t", start: 2}).id // "a"
 */
export const previousAdjacent = (project, clip) => Object.values(project.clips).find(other => other.id !== clip.id && other.trackId === clip.trackId && Math.abs(clipEnd(other) - clip.start) < 1e-4);

/**
 * Pure function. Source second shown by a clip at timeline second t.
 *
 * @param {{start: number, in: number, speed: number}} clip
 * @param {number} t
 * @returns {number}
 *
 * @example sourceTime({start: 10, in: 2, speed: 2}, 11) // 4
 */
export const sourceTime = (clip, t) => clip.in + (t - clip.start) * clip.speed;

/**
 * Pure function. Rounds seconds to the nearest frame boundary.
 *
 * @param {number} t
 * @param {number} fps
 * @returns {number}
 *
 * @example snapToFrame(1.01, 30) // 1
 * @example snapToFrame(0.05, 30) // 0.0666…
 */
export const snapToFrame = (t, fps) => Math.round(t * fps) / fps;

/**
 * Pure function. Formats seconds as a timecode HH:MM:SS:FF.
 *
 * @param {number} t
 * @param {number} fps
 * @returns {string}
 *
 * @example timecode(61.5, 30) // "00:01:01:15"
 */
export function timecode(t, fps) {
  const frames = Math.round(Math.max(0, t) * fps);
  const pad = n => String(n).padStart(2, "0");
  const f = frames % fps, s = Math.floor(frames / fps) % 60, m = Math.floor(frames / fps / 60) % 60, h = Math.floor(frames / fps / 3600);
  return `${pad(h)}:${pad(m)}:${pad(s)}:${pad(f)}`;
}

/**
 * Pure function. Visible video tracks bottom-first (compositing order), honouring hidden.
 *
 * @param {object} project
 * @returns {object[]} Tracks
 *
 * @example compositeOrder({tracks: [{kind: "video", name: "V2"}, {kind: "video", name: "V1"}, {kind: "audio"}]}).map(track => track.name) // ["V1", "V2"]
 */
export const compositeOrder = project => project.tracks.filter(track => track.kind === "video" && !track.hidden).reverse();

/**
 * Pure function. Audio-producing tracks honouring mute and solo (a soloed track silences every unsoloed one).
 *
 * @param {object} project
 * @returns {object[]} Tracks
 *
 * @example audibleTracks({tracks: [{kind: "audio", solo: true}, {kind: "audio", solo: false}]}).length // 1
 */
export function audibleTracks(project) {
  const audio = project.tracks.filter(track => track.kind === "audio");
  const soloed = audio.some(track => track.solo);
  return audio.filter(track => !track.muted && (!soloed || track.solo));
}
