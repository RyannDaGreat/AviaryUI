// The runtime media pool: everything about media that is not plain JSON. Blobs by key, one <video> element per clip for
// playback, exact decoders for export, decoded audio, waveform peaks and thumbnails, all keyed by media id or clip id.
// The project document (model/project.js) only names media; this module turns names into pixels and samples.
//
// Video in the viewer: one HTMLVideoElement per clip id (two clips of one file at different times need two elements).
// While paused, frameFor seeks the element to the asked time and bumps `version` when the seek lands. While playing,
// syncPlayback plays the elements at the clip's speed and only re-seeks when they drift by more than DRIFT_FRAMES.
// Video in an export: beginExact() switches frameFor to frames decoded by mediabunny (CanvasSink), which prepareFrame
// fetches in order for every frame, so the export is frame-exact whatever the browser's seeking does.
//
// Peaks (waveforms): peaks(mediaId) -> {duration, levels: [{perSecond, min, max}]}: min/max Float32Arrays of the mono
// sum's extremes per bucket (all channels pooled), at PEAK_LEVELS buckets per second, finest last. Pick a level with
// peakLevel(peaks, pixelsPerSecond).
import {Input, BlobSource, ALL_FORMATS, CanvasSink} from "mediabunny";
import {mediaState} from "./mediaState.svelte.js";
import {newMedia, newTrack, newClip, newProject, uid, sourceTime as clipSourceTime, clipEnd} from "../model/project.js";
import {renderMusic} from "./music.js";
import {Compositor} from "./renderer.js";
import {setStatus} from "../store.svelte.js";

const DRIFT_FRAMES = 2;  // a playing element is re-seeked only when it is this many frames off: seeking stutters, small drift is invisible
const SEEK_TOLERANCE = 0.005;  // s: a paused element closer than this to the asked time is on the right frame (a frame at 120 fps lasts 0.0083 s)
const END_MARGIN = 0.001;  // s: elements seek this far before the end to show the last frame (seeking to the exact end may show nothing)
const PLAYBACK_RATE_RANGE = [0.0625, 16];  // HTMLMediaElement throws NotSupportedError outside this; other speeds are shown by seeking
const PREROLL = 1;  // s: a clip starting this soon is seeked to its first frame ahead of time, so it shows on its first frame
const EXACT_EPSILON = 1e-4;  // s: float rounding of timeline seconds (t = frame / fps)
const TIMESTAMP_ROUNDING = 0.001;  // s: a frame stored this close past the asked time is the frame showing there (exact export and paused seeks): WebM stores whole milliseconds, so frame 110 at 30 fps (3.66667 s) is stored as 3.667 s
const PEAK_LEVELS = [50, 200, 1000];  // buckets per second: overview, normal zoom, close zoom (1000 = 48 samples per bucket at 48 kHz)
const THUMB_HEIGHT = 72;  // px: filmstrip and media bin thumbnails, crisp at 2x on a 36 px row
const DEFAULT_DECODE_RATE = 48000;  // Hz: sound decoded on demand before a project's rate is known (the project default)
const THUMB_QUANTUM = 0.25;  // s: thumbnail times round to this, so a scrolling filmstrip reuses frames instead of decoding new ones

const blobs = new Map();  // key -> Blob
const urls = new Map();  // key -> object URL of the blob (video elements)
const inputs = new Map();  // key -> mediabunny Input (thumbnails, exact export frames)
const images = new Map();  // media id -> ImageBitmap
const elements = new Map();  // clip id -> {element, key, hasFrame, seeking, target}
const audio = new Map();  // media id -> {signature, buffer}
const loads = new Map();  // `${media id}|${signature}` -> Promise (one load per media version)
const peakCache = new Map();  // media id -> {signature, peaks}
const thumbs = new Map();  // `${media id}|${signature}|${time}` -> ImageBitmap | "pending" | "none"
const exactReaders = new Map();  // clip id -> SequentialFrames (export)
const exactFrames = new Map();  // clip id -> canvas prepared for the current export frame
let known = {};  // the latest project.media seen, so id-only queries (peaks, thumbnail) find the record
let playingIds = new Set();  // clips whose elements syncPlayback is playing
let exact = false;  // export mode: frameFor returns exact decoded frames
let playbackOwner = null;  // while a real-time export plays the elements, only it moves them (the viewer keeps redrawing underneath)
let thumbQueue = Promise.resolve();  // thumbnails decode one at a time: decoders and the GPU are shared
let thumbCanvas = null, thumbCompositor = null;  // one offscreen compositor for generator thumbnails (browsers cap live WebGL contexts at about 16)

/** Command. Tells the UI something finished loading (reactive counter). */
const bump = () => { mediaState.version += 1; };

/** Command. Shows a load error in the status line (with `text`, default the error's message) and in the console. */
function report(error, what, text = error.message) {
  console.error(what, error);
  setStatus(`${what}: ${text}`);
}

/**
 * Pure function. The media kind of a file from its MIME type, else its extension; null when it is not media.
 *
 * @param {string} name
 * @param {string} mime
 * @returns {"video"|"audio"|"image"|null}
 *
 * @example mediaKindOf("beach.MOV", "") // "video"
 * @example mediaKindOf("song.bin", "audio/mpeg") // "audio"
 * @example mediaKindOf("notes.txt", "text/plain") // null
 */
export function mediaKindOf(name, mime) {
  const family = mime.split("/")[0];
  if (["video", "audio", "image"].includes(family)) return family;
  const extension = name.split(".").pop().toLowerCase();
  return EXTENSION_KINDS[extension] ?? null;
}
const EXTENSION_KINDS = Object.fromEntries([
  ...["mp4", "m4v", "mov", "webm", "mkv", "ogv", "avi"].map(extension => [extension, "video"]),
  ...["mp3", "wav", "ogg", "oga", "opus", "flac", "m4a", "aac", "weba"].map(extension => [extension, "audio"]),
  ...["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "svg"].map(extension => [extension, "image"]),
]);

/**
 * Pure function. What a media's runtime data depends on: music re-renders when its recipe changes, generator thumbnails
 * redraw when their parameters change, files never change.
 *
 * @param {object} media
 * @returns {string}
 *
 * @example mediaSignature({source: {type: "file", key: "blob-1"}}) // "blob-1"
 * @example mediaSignature({source: {type: "music", recipe: "lofi", seed: 3, bpm: 84, duration: 60}}) // '{"type":"music","recipe":"lofi","seed":3,"bpm":84,"duration":60}'
 */
export const mediaSignature = media => media.source.type === "file" ? media.source.key : JSON.stringify(media.source);

/**
 * Pure function. A source time kept inside a file's frames: past the end shows the last frame, before 0 the first.
 *
 * @param {number} t - Source seconds
 * @param {number|null} duration - Media duration, null = endless
 * @returns {number}
 *
 * @example clampSource(12, 10) // 9.999
 * @example clampSource(-1, 10) // 0
 * @example clampSource(3, null) // 3
 */
export const clampSource = (t, duration) => Math.max(0, duration == null ? t : Math.min(t, duration - END_MARGIN));

/**
 * Pure function. Min and max of the pooled channels in buckets of 1/perSecond seconds.
 *
 * @param {Float32Array[]} channels - Equal-length sample arrays
 * @param {number} sampleRate
 * @param {number} perSecond - Buckets per second
 * @returns {{perSecond: number, min: Float32Array, max: Float32Array}}
 *
 * @example computePeakLevel([new Float32Array([0, 0.5, -1, 0.25])], 4, 2) // {perSecond: 2, min: [0, -1], max: [0.5, 0.25]}
 */
export function computePeakLevel(channels, sampleRate, perSecond) {
  const length = channels[0]?.length ?? 0;
  const count = Math.ceil(length * perSecond / sampleRate);
  const min = new Float32Array(count), max = new Float32Array(count);
  for (let bucket = 0; bucket < count; bucket++) {
    const from = Math.floor(bucket * sampleRate / perSecond), to = Math.min(length, Math.floor((bucket + 1) * sampleRate / perSecond));
    let low = 0, high = 0;
    for (const samples of channels) for (let i = from; i < to; i++) {
      const value = samples[i];
      if (value < low) low = value;
      if (value > high) high = value;
    }
    min[bucket] = low; max[bucket] = high;
  }
  return {perSecond, min, max};
}

/**
 * Pure function. A coarser peak level: each output bucket pools `factor` input buckets.
 *
 * @param {{perSecond: number, min: Float32Array, max: Float32Array}} level
 * @param {number} factor - Whole number
 * @returns {{perSecond: number, min: Float32Array, max: Float32Array}}
 *
 * @example coarserPeaks({perSecond: 4, min: new Float32Array([0, -1, -0.5, 0]), max: new Float32Array([1, 0, 0.2, 0.3])}, 2) // {perSecond: 2, min: [-1, -0.5], max: [1, 0.3]}
 */
export function coarserPeaks(level, factor) {
  const count = Math.ceil(level.min.length / factor);
  const min = new Float32Array(count), max = new Float32Array(count);
  for (let bucket = 0; bucket < count; bucket++) {
    const from = bucket * factor, to = Math.min(level.min.length, from + factor);
    let low = 0, high = 0;
    for (let i = from; i < to; i++) { low = Math.min(low, level.min[i]); high = Math.max(high, level.max[i]); }
    min[bucket] = low; max[bucket] = high;
  }
  return {perSecond: level.perSecond / factor, min, max};
}

/**
 * Pure function. Waveform peaks of an audio buffer at every PEAK_LEVELS rate, coarsest first.
 *
 * @param {{duration: number, sampleRate: number, numberOfChannels: number, getChannelData: Function}} buffer - An AudioBuffer
 * @returns {{duration: number, levels: Array<{perSecond: number, min: Float32Array, max: Float32Array}>}}
 *
 * @example computePeaks(audioBuffer).levels.map(level => level.perSecond) // [50, 200, 1000]
 */
export function computePeaks(buffer) {
  const channels = Array.from({length: buffer.numberOfChannels}, (_, i) => buffer.getChannelData(i));
  const levels = [computePeakLevel(channels, buffer.sampleRate, PEAK_LEVELS.at(-1))];
  for (let i = PEAK_LEVELS.length - 2; i >= 0; i--) levels.unshift(coarserPeaks(levels[0], PEAK_LEVELS[i + 1] / PEAK_LEVELS[i]));
  return {duration: buffer.duration, levels};
}

/**
 * Pure function. The coarsest peak level with at least one bucket per pixel (else the finest), for drawing a waveform.
 *
 * @param {{levels: Array<{perSecond: number}>}} peaks
 * @param {number} pixelsPerSecond - Timeline zoom times the device pixel ratio
 * @returns {{perSecond: number, min: Float32Array, max: Float32Array}}
 *
 * @example peakLevel({levels: [{perSecond: 50}, {perSecond: 200}, {perSecond: 1000}]}, 120).perSecond // 200
 * @example peakLevel({levels: [{perSecond: 50}, {perSecond: 200}, {perSecond: 1000}]}, 5000).perSecond // 1000
 */
export const peakLevel = (peaks, pixelsPerSecond) => peaks.levels.find(level => level.perSecond >= pixelsPerSecond) ?? peaks.levels.at(-1);

/**
 * Pure function. The source time a clip shows at timeline second t, kept inside its media.
 *
 * @param {object} clip
 * @param {object} media
 * @param {number} t
 * @returns {number}
 *
 * @example clipSourceAt({start: 2, in: 1, speed: 1}, {duration: 4}, 9) // 3.999
 */
export const clipSourceAt = (clip, media, t) => clampSource(clipSourceTime(clip, t), media.duration);

/**
 * Pure function. The video-file clips on visible video tracks whose span, widened by `reach` seconds on both sides,
 * contains timeline second t.
 *
 * @param {object} project
 * @param {number} t
 * @param {number} [reach]
 * @returns {object[]} Clips
 *
 * @example videoClipsNear(project, 3).map(clip => clip.id) // ["clip-a"]
 */
export function videoClipsNear(project, t, reach = 0) {
  const visible = new Set(project.tracks.filter(track => track.kind === "video" && !track.hidden).map(track => track.id));
  return Object.values(project.clips).filter(clip => visible.has(clip.trackId) && clip.kind === "media" && project.media[clip.mediaId]?.kind === "video"
    && clip.start - reach <= t && t < clipEnd(clip) + reach);
}

/**
 * Pure function. The longest transition in a project: how far past its end an outgoing clip may still be drawn.
 *
 * @param {object} project
 * @returns {number} Seconds
 *
 * @example transitionReach({clips: {a: {transition: {duration: 0.5}}, b: {transition: null}}}) // 0.5
 */
export const transitionReach = project => Math.max(0, ...Object.values(project.clips).map(clip => clip.transition?.duration ?? 0));

/** Query. The object URL of a blob key (created once). */
function urlFor(key) {
  if (!urls.has(key)) {
    const blob = blobs.get(key);
    if (!blob) throw new Error(`Media bytes "${key}" are missing`);
    urls.set(key, URL.createObjectURL(blob));
  }
  return urls.get(key);
}

/** Query. The mediabunny Input reading a blob key (created once). */
function inputFor(key) {
  if (!inputs.has(key)) {
    const blob = blobs.get(key);
    if (!blob) throw new Error(`Media bytes "${key}" are missing`);
    inputs.set(key, new Input({source: new BlobSource(blob), formats: ALL_FORMATS}));
  }
  return inputs.get(key);
}

/**
 * Query. Duration, picture size and sound of a media file, read by mediabunny; null when mediabunny cannot read the format.
 *
 * @param {Blob} blob
 * @returns {Promise<{duration: number, width: number|null, height: number|null, hasVideo: boolean, hasAudio: boolean}|null>}
 */
async function probeWithMediabunny(blob) {
  const input = new Input({source: new BlobSource(blob), formats: ALL_FORMATS});
  try {
    if (!await input.canRead()) return null;
    const video = await input.getPrimaryVideoTrack(), sound = await input.getPrimaryAudioTrack();
    return {duration: await input.computeDuration(), width: video?.displayWidth ?? null, height: video?.displayHeight ?? null, hasVideo: Boolean(video), hasAudio: Boolean(sound)};
  } finally { input.dispose(); }
}

/**
 * Query. The same probe through an HTMLMediaElement, for formats mediabunny does not read. Sound is found by decoding it.
 *
 * @param {Blob} blob
 * @param {"video"|"audio"} kind
 * @returns {Promise<{duration: number, width: number|null, height: number|null, hasVideo: boolean, hasAudio: boolean}>}
 */
async function probeWithElement(blob, kind) {
  const element = document.createElement(kind);
  const url = URL.createObjectURL(blob);
  try {
    element.preload = "metadata";
    element.src = url;
    await new Promise((resolve, reject) => {
      element.onloadedmetadata = resolve;
      element.onerror = () => reject(new Error(element.error?.message || "the browser cannot play this file"));
    });
    if (!Number.isFinite(element.duration)) {  // MediaRecorder files carry no duration: seeking far past the end makes the browser find it
      element.currentTime = Number.MAX_SAFE_INTEGER;
      await new Promise(resolve => { element.ondurationchange = () => Number.isFinite(element.duration) && resolve(); });
    }
    const hasAudio = kind === "audio" || await decodeAudio(blob, DECODE_PROBE_RATE).then(() => true, () => false);  // no decodable sound is an answer, not an error
    return {duration: element.duration, width: element.videoWidth || null, height: element.videoHeight || null, hasVideo: kind === "video", hasAudio};
  } finally { URL.revokeObjectURL(url); }
}
const DECODE_PROBE_RATE = 8000;  // Hz: probing for sound only needs to know decoding works, so decode small

/**
 * Query. Decodes the sound of an audio or video blob to an AudioBuffer at a sample rate.
 *
 * @param {Blob} blob
 * @param {number} sampleRate
 * @returns {Promise<AudioBuffer>}
 */
async function decodeAudio(blob, sampleRate) {
  const context = new OfflineAudioContext(2, 1, sampleRate);  // decodeAudioData resamples to its context's rate
  return context.decodeAudioData(await blob.arrayBuffer());
}

/**
 * Query. Decodes an image blob to a bitmap (kept for frameFor; its size is the media's size).
 *
 * @param {Blob} blob
 * @returns {Promise<ImageBitmap>}
 */
const decodeImage = blob => createImageBitmap(blob);

/**
 * Near-pure function (reads the clock). A file's display name for a media without its extension.
 *
 * @param {string} name
 * @returns {string}
 *
 * @example mediaName("beach day.mp4") // "beach day"
 * @example mediaName("") // "Media 12:04:31"
 */
export const mediaName = name => name.replace(/\.[^.]+$/, "") || `Media ${new Date().toLocaleTimeString()}`;

/**
 * A reader of exact frames in increasing time order (export). It decodes the file sequentially from the first asked time,
 * so each frame costs one decode instead of a seek from the previous key frame.
 */
class SequentialFrames {
  /**
   * @param {CanvasSink} sink
   * @param {number} from - Source seconds of the first frame that will be asked for
   */
  constructor(sink, from) {
    this.iterator = sink.canvases(from);
    this.from = from;
    this.asked = from;
    this.current = null;
    this.next = undefined;  // undefined = not pulled yet, null = the file ended
  }

  /**
   * Command (advances the decoder). The canvas of the frame showing at source second t (t never decreases).
   *
   * @param {number} t
   * @returns {Promise<HTMLCanvasElement|OffscreenCanvas|null>}
   */
  async at(t) {
    this.asked = t;
    if (this.next === undefined) this.next = await this.pull();
    while (this.next && this.next.timestamp <= t + TIMESTAMP_ROUNDING) { this.current = this.next; this.next = await this.pull(); }
    return (this.current ?? this.next)?.canvas ?? null;
  }

  /** Command. The next decoded frame, or null at the end. */
  async pull() {
    const {value, done} = await this.iterator.next();
    return done ? null : value;
  }

  /** Command. Stops the decoder. */
  close() { this.iterator.return(); }
}

/** Command. The <video> element that plays a clip, created on first use. */
function elementFor(clip, media) {
  const key = media.source.key;
  let entry = elements.get(clip.id);
  if (entry && entry.key === key) return entry;
  if (entry) disposeElement(clip.id);
  const element = document.createElement("video");
  Object.assign(element, {muted: true, playsInline: true, preload: "auto", src: urlFor(key)});  // muted: sound comes from engine/audio.js
  entry = {element, key, hasFrame: false, seeking: false, target: null};
  element.addEventListener("loadeddata", () => { entry.hasFrame = true; bump(); });
  element.addEventListener("seeked", () => {
    entry.seeking = false;
    if (entry.target != null && Math.abs(element.currentTime - entry.target) > SEEK_TOLERANCE && !playingIds.has(clip.id)) seekElement(entry, entry.target);
    bump();
  });
  element.addEventListener("error", () => report(new Error(element.error?.message || "cannot decode"), `Video "${media.name}"`));
  elements.set(clip.id, entry);
  return entry;
}

/** Command. Seeks an element, coalescing requests while a seek is under way (the last one wins). */
function seekElement(entry, t) {
  entry.target = t;
  if (entry.seeking) return;
  if (Math.abs(entry.element.currentTime - t) <= SEEK_TOLERANCE) return;
  entry.seeking = true;
  entry.element.currentTime = t;
}

/** Command. Stops and frees the element of a clip. */
function disposeElement(clipId) {
  const entry = elements.get(clipId);
  if (!entry) return;
  entry.element.pause();
  entry.element.removeAttribute("src");
  entry.element.load();  // releases the decoder
  elements.delete(clipId);
}

/** Command. Plays an element, ignoring the AbortError a pause() right after play() raises (expected while scrubbing). */
function playElement(element) {
  element.play().catch(error => { if (error.name !== "AbortError") report(error, "Video playback"); });
}

/** Command. Remembers the project's media records and frees elements of clips that no longer exist. */
function track(project) {
  known = project.media;
  for (const clipId of elements.keys()) if (!project.clips[clipId]) disposeElement(clipId);
}

/** Command. Loads what one media needs at runtime (once per signature); resolves when done. */
function loadMedia(media, sampleRate) {
  const signature = mediaSignature(media);
  const id = `${media.id}|${signature}`;
  if (!loads.has(id)) loads.set(id, startLoad(media, signature, sampleRate).catch(error => {
    loads.delete(id);  // a later ensure may retry (a missing blob registered later)
    report(error, `Loading "${media.name}"`);
  }));
  return loads.get(id);
}

/** Command. The load itself: image bitmaps, decoded sound, rendered music, then peaks. */
async function startLoad(media, signature, sampleRate) {
  const {source} = media;
  if (media.kind === "image" && source.type === "file") images.set(media.id, await decodeImage(blobs.get(source.key) ?? missing(source.key)));
  let buffer = null;
  if (source.type === "music") buffer = await renderMusic(source, sampleRate);
  else if (source.type === "file" && (media.kind === "audio" || (media.kind === "video" && media.hasAudio))) buffer = await decodeAudio(blobs.get(source.key) ?? missing(source.key), sampleRate);
  if (buffer) {
    audio.set(media.id, {signature, buffer});
    peakCache.set(media.id, {signature, peaks: computePeaks(buffer)});
  }
  bump();
}

/** Command. Throws the error for a media file whose bytes are not in the pool. */
function missing(key) { throw new Error(`media bytes "${key}" are missing`); }

/** Command. Renders a generator frame into an ImageBitmap with the shared offscreen compositor. */
async function generatorThumbnail(media, t) {
  const height = THUMB_HEIGHT, width = Math.round(THUMB_HEIGHT * (media.width / media.height));
  thumbCanvas ??= new OffscreenCanvas(width, height);
  thumbCompositor ??= new Compositor(thumbCanvas);
  thumbCompositor.setSize(width, height);
  const trackRecord = newTrack("video", "V1");
  const clip = newClip({trackId: trackRecord.id, kind: "media", mediaId: media.id, start: 0, duration: 1, in: t});
  const project = {...newProject({width, height}), media: {[media.id]: media}, tracks: [trackRecord], clips: {[clip.id]: clip}};
  thumbCompositor.render(project, 0, {frameFor: pool.frameFor});
  return createImageBitmap(thumbCanvas);
}

/** Command. Decodes a video file frame into a small ImageBitmap. */
async function videoThumbnail(media, t) {
  const video = await inputFor(media.source.key).getPrimaryVideoTrack();
  if (!video) return null;
  const wrapped = await new CanvasSink(video, {height: THUMB_HEIGHT}).getCanvas(t);
  return wrapped && createImageBitmap(wrapped.canvas);
}

/** Command. Scales an image media's bitmap to thumbnail height. */
async function imageThumbnail(media) {
  await loadMedia(media, DEFAULT_DECODE_RATE);
  const bitmap = images.get(media.id);
  return bitmap && createImageBitmap(bitmap, {resizeHeight: THUMB_HEIGHT, resizeQuality: "medium"});
}

export const pool = {
  /** Query. Reactive counter: bumps when an async load, seek or thumbnail finishes, so the UI re-reads. */
  get version() { return mediaState.version; },

  /**
   * Command. Stores the bytes of a file media under a key (open, import, record).
   *
   * @param {string} key
   * @param {Blob} blob
   */
  setBlob(key, blob) {
    if (urls.has(key)) { URL.revokeObjectURL(urls.get(key)); urls.delete(key); }
    inputs.get(key)?.dispose();
    inputs.delete(key);
    blobs.set(key, blob);
  },

  /** Query. The bytes stored under a key, or undefined. */
  blob: key => blobs.get(key),

  /**
   * Command. Imports a video, audio or image file: stores its bytes and probes duration, size and sound. The media is
   * not in the project yet: the caller commits it.
   *
   * @param {File} file
   * @returns {Promise<object>} Media (model/project.js newMedia)
   *
   * @example (await pool.addFile(file)) // {id: "media-…", name: "beach", kind: "video", duration: 12.4, width: 1920, height: 1080, hasAudio: true, source: {type: "file", key: "blob-…-…", mime: "video/mp4"}}
   */
  async addFile(file) {
    const kind = mediaKindOf(file.name, file.type);
    if (!kind) throw new Error(`"${file.name}" is not a video, audio or image file`);
    const key = uid("blob");  // not crypto.randomUUID: a page served over plain http (a LAN address) has no crypto.randomUUID
    this.setBlob(key, file);
    const source = {type: "file", key, mime: file.type || `${kind}/*`};
    if (kind === "image") {
      const bitmap = await decodeImage(file);
      const media = newMedia({name: mediaName(file.name), kind, duration: null, width: bitmap.width, height: bitmap.height, hasAudio: false, source});
      images.set(media.id, bitmap);
      return media;
    }
    const probe = await probeWithMediabunny(file) ?? await probeWithElement(file, kind);
    const isVideo = kind === "video" && probe.hasVideo;  // a .webm or .mp4 holding only sound is audio
    return newMedia({
      name: mediaName(file.name), kind: isVideo ? "video" : "audio", duration: probe.duration,
      width: isVideo ? probe.width : null, height: isVideo ? probe.height : null, hasAudio: probe.hasAudio, source,
    });
  },

  /**
   * Command. Loads everything a project's media need (images, decoded sound, music); resolves when all are ready.
   *
   * @param {object} project
   * @returns {Promise<void>}
   */
  async ensure(project) {
    track(project);
    await Promise.all(Object.values(project.media).map(media => loadMedia(media, project.sampleRate)));
  },

  /**
   * Command (seeks a paused element; starts loads). The picture of a clip's media at a source time, for the compositor.
   * Images: ImageBitmap. Video: the clip's <video> element (exact decoded canvas during an export). Generators and
   * music: null (the compositor draws generators itself).
   *
   * @param {object} clip
   * @param {object} media
   * @param {number} sourceTime
   * @returns {TexImageSource|null}
   */
  frameFor(clip, media, sourceTime) {
    if (media.kind === "image") {
      if (!images.has(media.id)) loadMedia(media, DEFAULT_DECODE_RATE);
      return images.get(media.id) ?? null;
    }
    if (media.kind !== "video") return null;
    if (exact) return exactFrames.get(clip.id) ?? null;
    const entry = elementFor(clip, media);
    if (!playingIds.has(clip.id) && !playbackOwner) seekElement(entry, clampSource(sourceTime + TIMESTAMP_ROUNDING, media.duration));  // the element shows the last frame stored at or before the seek time; stored times may round up past the frame's true time
    return entry.hasFrame ? entry.element : null;
  },

  /**
   * Command. Plays, pauses and re-seeks the clips' video elements so they follow the timeline (call once per display
   * frame while playing, and once on pause). Speeds the element cannot play are shown by seeking.
   *
   * @param {object} project
   * @param {number} t - Timeline seconds
   * @param {boolean} playing
   * @param {object|null} [owner] - The claimPlayback owner; while one holds the elements, other calls do nothing
   */
  syncPlayback(project, t, playing, owner = null) {
    if (playbackOwner && owner !== playbackOwner) return;
    track(project);
    const drift = DRIFT_FRAMES / project.fps;
    const active = new Set();
    if (playing && !exact) for (const clip of videoClipsNear(project, t, PREROLL)) {
      const media = project.media[clip.mediaId];
      const entry = elementFor(clip, media), element = entry.element;
      const target = clipSourceAt(clip, media, Math.max(t, clip.start));
      const playable = clip.speed >= PLAYBACK_RATE_RANGE[0] && clip.speed <= PLAYBACK_RATE_RANGE[1] && target < media.duration - END_MARGIN;
      if (t < clip.start - EXACT_EPSILON || t >= clipEnd(clip) || !playable) {  // not started yet, already over, or a speed shown by seeking
        if (!element.paused) element.pause();
        seekElement(entry, target);
        continue;
      }
      active.add(clip.id);
      if (element.playbackRate !== clip.speed) element.playbackRate = clip.speed;
      if (element.paused) { element.currentTime = target; playElement(element); }
      else if (Math.abs(element.currentTime - target) > drift) element.currentTime = target;
    }
    for (const [clipId, entry] of elements) if (!active.has(clipId) && !entry.element.paused) entry.element.pause();
    playingIds = active;
  },

  /**
   * Command. Gives the video elements to one player (a real-time export): until releasePlayback, syncPlayback calls from
   * anyone else do nothing and frameFor stops seeking, so the viewer redrawing underneath cannot pause or rewind them.
   *
   * @param {object} owner - Any unique object, passed again to syncPlayback and releasePlayback
   */
  claimPlayback(owner) {
    if (playbackOwner) throw new Error("The video elements are already in use by another real-time export");
    playbackOwner = owner;
  },

  /**
   * Command. Ends claimPlayback.
   *
   * @param {object} owner
   */
  releasePlayback(owner) {
    if (playbackOwner !== owner) return;
    playbackOwner = null;
    bump();  // the viewer redraws and seeks the elements back to the playhead
  },

  /**
   * Command. Export mode on: frameFor returns exact decoded frames prepared by prepareFrame.
   */
  beginExact() {
    exact = true;
    for (const entry of elements.values()) entry.element.pause();
    playingIds = new Set();
  },

  /** Command. Export mode off: frees the decoders. */
  endExact() {
    exact = false;
    for (const reader of exactReaders.values()) reader.close();
    exactReaders.clear();
    exactFrames.clear();
  },

  /**
   * Command (decodes). Resolves when every video frame the compositor needs at timeline second t is decoded exactly
   * (export, between beginExact and endExact). Times must increase from call to call, as an export's do.
   *
   * @param {object} project
   * @param {number} t
   * @returns {Promise<void>}
   */
  async prepareFrame(project, t) {
    track(project);
    const clips = videoClipsNear(project, t, transitionReach(project));
    await Promise.all([
      ...Object.values(project.media).filter(media => media.kind === "image").map(media => loadMedia(media, project.sampleRate)),
      ...clips.map(async clip => {
        const media = project.media[clip.mediaId];
        const time = clipSourceAt(clip, media, t);
        let reader = exactReaders.get(clip.id);
        if (!reader || time < reader.asked) {
          reader?.close();
          const video = await inputFor(media.source.key).getPrimaryVideoTrack();
          reader = new SequentialFrames(new CanvasSink(video), time);
          exactReaders.set(clip.id, reader);
        }
        exactFrames.set(clip.id, await reader.at(time));
      }),
    ]);
  },

  /**
   * Query (starts a load when missing). The decoded sound of an audio, video or music media, or null until it is ready.
   *
   * @param {string} mediaId
   * @returns {AudioBuffer|null}
   */
  audioBuffer(mediaId) {
    const media = known[mediaId];
    const entry = audio.get(mediaId);
    if (media && entry?.signature === mediaSignature(media)) return entry.buffer;
    if (media) loadMedia(media, entry?.buffer.sampleRate ?? DEFAULT_DECODE_RATE);
    return null;
  },

  /**
   * Command. The decoded sound of a media, loading it first when needed (the audio engine awaits this before playing).
   *
   * @param {object} media
   * @param {number} sampleRate
   * @returns {Promise<AudioBuffer|null>} null for media without sound
   */
  async loadAudio(media, sampleRate) {
    await loadMedia(media, sampleRate);
    const entry = audio.get(media.id);
    return entry?.signature === mediaSignature(media) ? entry.buffer : null;
  },

  /**
   * Query (starts a load when missing). Waveform peaks: {duration, levels: [{perSecond, min, max}]}, coarsest level
   * first (50, 200, 1000 buckets per second); min/max are Float32Arrays of the pooled channels' extremes per bucket.
   * Use peakLevel(peaks, pixelsPerSecond) to pick a level. Null until the sound is decoded.
   *
   * @param {string} mediaId
   * @returns {{duration: number, levels: Array<{perSecond: number, min: Float32Array, max: Float32Array}>}|null}
   */
  peaks(mediaId) {
    const media = known[mediaId];
    const entry = peakCache.get(mediaId);
    if (media && entry?.signature === mediaSignature(media)) return entry.peaks;
    if (media) this.audioBuffer(mediaId);
    return null;
  },

  /**
   * Query (starts a decode when missing). A small picture (THUMB_HEIGHT px high) of a video, image or generator media at
   * a source time, rounded to THUMB_QUANTUM; null until it is ready (then `version` bumps) and for audio and music.
   *
   * @param {string} mediaId
   * @param {number} sourceTime
   * @returns {ImageBitmap|null}
   */
  thumbnail(mediaId, sourceTime) {
    const media = known[mediaId];
    if (!media || !["video", "image", "generator"].includes(media.kind)) return null;
    const time = media.kind === "image" ? 0 : clampSource(Math.round(sourceTime / THUMB_QUANTUM) * THUMB_QUANTUM, media.duration);
    const key = `${mediaId}|${mediaSignature(media)}|${time}`;
    const cached = thumbs.get(key);
    if (cached) return typeof cached === "string" ? null : cached;
    thumbs.set(key, "pending");
    const make = {video: videoThumbnail, image: imageThumbnail, generator: generatorThumbnail}[media.kind];
    thumbQueue = thumbQueue.then(() => make(media, time)).then(bitmap => { thumbs.set(key, bitmap ?? "none"); bump(); }, error => {
      thumbs.set(key, "none");  // not retried: one failure per frame is reported, not one per redraw
      report(error, `Thumbnail of "${media.name}"`, window.isSecureContext ? error.message : "video pictures need https or localhost");  // plain http has no VideoDecoder: its own message is too long for the status line
    });
    return null;
  },
};
