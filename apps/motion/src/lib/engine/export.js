// Video export. With WebCodecs (mediabunny): frame by frame, offline, exact: an OffscreenCanvas compositor renders each
// frame after pool.prepareFrame has decoded every video frame it needs, the frame is encoded, and the sound is the
// offline mixdown (engine/audio.js renderMix). Faster or slower than real time, the result is identical.
// Without WebCodecs: MediaRecorder records the compositor's canvas and the live mix while the project plays in real time.
import {
  Output, BufferTarget, Mp4OutputFormat, WebMOutputFormat, CanvasSource, AudioBufferSource,
  getFirstEncodableVideoCodec, getFirstEncodableAudioCodec, QUALITY_LOW, QUALITY_MEDIUM, QUALITY_HIGH, QUALITY_VERY_HIGH,
} from "mediabunny";
import {Compositor} from "./renderer.js";
import {pool} from "./media.js";
import {renderMix, scheduleMix, loadBuffers} from "./audio.js";

const YIELD_INTERVAL = 40;  // ms of rendering between yields to the event loop, so the progress bar and Cancel stay live
const REALTIME_LEAD = 0.1;  // s: the real-time timeline starts this long after its sound is scheduled (scheduling in the past would clip the first notes)
const AUDIO_CHANNELS = 2;

/** Export containers: each lists its codecs in order of preference (the first the browser can encode wins). */
export const FORMATS = [
  {id: "mp4", label: "MP4", icon: "mdi:filmstrip", extension: "mp4", mime: "video/mp4", video: ["avc", "hevc", "av1", "vp9"], audio: ["aac", "opus"],
    output: () => new Mp4OutputFormat({fastStart: "in-memory"})},  // moov first: the file plays while it downloads
  {id: "webm", label: "WebM", icon: "mdi:web", extension: "webm", mime: "video/webm", video: ["vp9", "vp8", "av1"], audio: ["opus", "vorbis"],
    output: () => new WebMOutputFormat()},
];

/** The real-time fallback format (MediaRecorder): containers in order of preference. */
export const REALTIME_FORMAT = {id: "realtime", label: "Real time", icon: "mdi:record-rec", extension: "webm", mime: "video/webm",
  recorderTypes: ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]};

/** Quality presets: mediabunny qualities (bitrates that scale with resolution and codec) and the real-time equivalents. */
export const QUALITIES = [
  {value: "low", label: "Low", quality: QUALITY_LOW, bitsPerPixel: 0.04},  // bitsPerPixel: MediaRecorder bitrate per pixel per frame
  {value: "medium", label: "Medium", quality: QUALITY_MEDIUM, bitsPerPixel: 0.08},
  {value: "high", label: "High", quality: QUALITY_HIGH, bitsPerPixel: 0.15},
  {value: "veryHigh", label: "Very high", quality: QUALITY_VERY_HIGH, bitsPerPixel: 0.3},
];

const RESOLUTION_HEIGHTS = [1080, 720, 540];

/**
 * Pure function. An even number near x (H.264 and VP9 encoders reject odd frame sizes: 4:2:0 chroma halves each side).
 *
 * @param {number} x
 * @returns {number}
 *
 * @example even(959.4) // 960
 * @example even(721) // 722
 */
export const even = x => Math.max(2, Math.round(x / 2) * 2);

/**
 * Pure function. The resolution choices for a project: its own size, then 1080p, 720p and 540p at its aspect ratio.
 *
 * @param {{width: number, height: number}} project
 * @returns {Array<{value: string, label: string, width: number, height: number}>}
 *
 * @example resolutionOptions({width: 1920, height: 1080}).map(option => option.label) // ["Project 1920×1080", "1080p", "720p", "540p"]
 * @example resolutionOptions({width: 1080, height: 1920})[2] // {value: "720", label: "720p", width: 720, height: 1280}
 */
export function resolutionOptions(project) {
  const portrait = project.height > project.width;
  const aspect = project.width / project.height;
  return [
    {value: "project", label: `Project ${project.width}×${project.height}`, width: even(project.width), height: even(project.height)},
    ...RESOLUTION_HEIGHTS.map(lines => ({  // "1080p" names the short side, portrait or landscape
      value: String(lines), label: `${lines}p`,
      width: portrait ? lines : even(lines * aspect), height: portrait ? even(lines / aspect) : lines,
    })),
  ];
}

/**
 * Pure function. Timeline span of the selected clips, or null without a selection.
 *
 * @param {object} project
 * @param {string[]} selection - Clip ids
 * @returns {{t0: number, t1: number}|null}
 *
 * @example selectionRange({clips: {a: {start: 2, duration: 3}, b: {start: 6, duration: 1}}}, ["a", "b"]) // {t0: 2, t1: 7}
 */
export function selectionRange(project, selection) {
  const clips = selection.map(id => project.clips[id]).filter(Boolean);
  if (!clips.length) return null;
  return {t0: Math.min(...clips.map(clip => clip.start)), t1: Math.max(...clips.map(clip => clip.start + clip.duration))};
}

/**
 * Pure function. Seconds as m:ss for elapsed and remaining times.
 *
 * @param {number} seconds
 * @returns {string}
 *
 * @example clock(75.4) // "1:15"
 * @example clock(Infinity) // "–"
 */
export const clock = seconds => Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}` : "–";

/** Query. True when the browser has WebCodecs encoders. */
export const hasWebCodecs = () => typeof VideoEncoder === "function" && typeof AudioEncoder === "function";

/** Query. True when the real-time fallback can run (MediaRecorder and canvas capture). */
export const hasRecorder = () => typeof MediaRecorder === "function" && typeof HTMLCanvasElement.prototype.captureStream === "function";

/**
 * Query (asks the encoders). The formats this browser can export at a size, with the codecs it will use. A format whose
 * video codecs all fail is left out; one whose audio codecs all fail exports without sound (audioCodec null).
 *
 * @param {{width: number, height: number, fps: number, sampleRate: number}} target
 * @returns {Promise<Array<object>>} FORMATS entries plus {videoCodec, audioCodec}, or [REALTIME_FORMAT] without WebCodecs
 *
 * @example await availableFormats({width: 1920, height: 1080, fps: 30, sampleRate: 48000}) // [{id: "mp4", videoCodec: "avc", audioCodec: "aac", …}, {id: "webm", videoCodec: "vp9", audioCodec: "opus", …}]
 */
export async function availableFormats({width, height, fps, sampleRate}) {
  if (!hasWebCodecs()) return hasRecorder() ? [REALTIME_FORMAT] : [];
  const formats = await Promise.all(FORMATS.map(async format => ({
    ...format,
    videoCodec: await getFirstEncodableVideoCodec(format.video, {width, height, frameRate: fps}),
    audioCodec: await getFirstEncodableAudioCodec(format.audio, {numberOfChannels: AUDIO_CHANNELS, sampleRate}),
  })));
  return formats.filter(format => format.videoCodec);
}

/** Command. Lets the event loop run (progress paint, Cancel clicks). */
const breathe = () => new Promise(resolve => setTimeout(resolve));

/** Command. Throws the standard AbortError when the export was cancelled. */
function checkAbort(signal) {
  if (signal?.aborted) throw new DOMException("Export cancelled", "AbortError");
}

/**
 * Command (encodes; uses the GPU). Exports timeline seconds [t0, t1) frame by frame with WebCodecs.
 *
 * @param {object} project
 * @param {{format: object, width: number, height: number, fps: number, quality: object, t0: number, t1: number, audio: boolean}} settings
 *   format: an availableFormats entry; quality: a QUALITIES entry
 * @param {{onProgress?: (frame: number, frames: number) => void, signal?: AbortSignal}} [options]
 * @returns {Promise<Blob>} The video file
 */
export async function exportVideo(project, settings, {onProgress = () => {}, signal} = {}) {
  const {format, width, height, fps, quality, t0, t1} = settings;
  const canvas = new OffscreenCanvas(width, height);
  const compositor = new Compositor(canvas);
  compositor.setSize(width, height);
  const output = new Output({format: format.output(), target: new BufferTarget()});
  const video = new CanvasSource(canvas, {codec: format.videoCodec, quality: quality.quality});
  output.addVideoTrack(video, {frameRate: fps});
  const sound = settings.audio && format.audioCodec ? new AudioBufferSource({codec: format.audioCodec, quality: quality.quality}) : null;
  if (sound) output.addAudioTrack(sound);
  const frames = Math.max(1, Math.round((t1 - t0) * fps));
  pool.beginExact();
  try {
    await output.start();
    await pool.ensure(project);
    if (sound) await sound.add(await renderMix(project, t0, t1, project.sampleRate));
    let breathed = performance.now();
    for (let frame = 0; frame < frames; frame++) {
      checkAbort(signal);
      const t = t0 + frame / fps;
      await pool.prepareFrame(project, t);
      compositor.render(project, t, {frameFor: pool.frameFor});
      await video.add(frame / fps, 1 / fps);
      onProgress(frame + 1, frames);
      if (performance.now() - breathed > YIELD_INTERVAL) { await breathe(); breathed = performance.now(); }
    }
    await output.finalize();
  } catch (error) {
    if (output.state !== "finalized" && output.state !== "canceled") await output.cancel();
    throw error;
  } finally {
    pool.endExact();
    compositor.dispose();
  }
  return new Blob([output.target.buffer], {type: format.mime});
}

/**
 * Command (plays the project in real time; uses the GPU and an AudioContext). The fallback without WebCodecs: records the
 * compositor canvas and the live mix with MediaRecorder. Takes as long as the range lasts; the tab must stay visible.
 *
 * @param {object} project
 * @param {{width: number, height: number, fps: number, quality: object, t0: number, t1: number, audio: boolean}} settings
 * @param {{onProgress?: (frame: number, frames: number) => void, signal?: AbortSignal}} [options]
 * @returns {Promise<Blob>}
 */
export async function exportRealtime(project, settings, {onProgress = () => {}, signal} = {}) {
  const {width, height, fps, quality, t0, t1} = settings;
  const mimeType = REALTIME_FORMAT.recorderTypes.find(type => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw new Error("this browser cannot record video");
  const canvas = Object.assign(document.createElement("canvas"), {width, height});
  const compositor = new Compositor(canvas);
  compositor.setSize(width, height);
  const audioContext = new AudioContext();
  const destination = audioContext.createMediaStreamDestination();
  const stream = new MediaStream([...canvas.captureStream(fps).getVideoTracks(), ...(settings.audio ? destination.stream.getAudioTracks() : [])]);
  const recorder = new MediaRecorder(stream, {mimeType, videoBitsPerSecond: Math.round(quality.bitsPerPixel * width * height * fps)});
  const chunks = [];
  recorder.ondataavailable = event => chunks.push(event.data);
  const frames = Math.max(1, Math.round((t1 - t0) * fps));
  let t = t0;
  try {
    pool.claimPlayback(recorder);  // the viewer keeps redrawing under the dialog: it must not pause or rewind the elements recorded here
    await audioContext.resume();
    await pool.ensure(project);
    const buffers = settings.audio ? await loadBuffers(project, t0, t1) : new Map();
    const silence = audioContext.createConstantSource();  // an idle stream destination sends no samples, and the recorder only starts once every track flows
    silence.offset.value = 0;
    silence.connect(destination);
    silence.start();
    let recording = false;
    recorder.onstart = () => { recording = true; };
    recorder.start();
    while (!recording) {  // each recorded track starts at its first sample, and the canvas track only sends a frame when drawn
      checkAbort(signal);
      pool.syncPlayback(project, t0 - REALTIME_LEAD, true, recorder);  // cues the clips starting at t0 on their first frame
      compositor.render(project, t0, {frameFor: pool.frameFor});
      await new Promise(requestAnimationFrame);
    }
    const when = audioContext.currentTime + REALTIME_LEAD;
    scheduleMix(audioContext, destination, project, buffers, t0, t1, when);
    while (t < t1) {
      checkAbort(signal);
      t = t0 + audioContext.currentTime - when;  // negative during the lead: clips starting at t0 wait, cued on their first frame
      pool.syncPlayback(project, t, true, recorder);
      compositor.render(project, Math.min(Math.max(t, t0), t1), {frameFor: pool.frameFor});
      onProgress(Math.max(0, Math.min(frames, Math.round((t - t0) * fps))), frames);
      await new Promise(requestAnimationFrame);
    }
    const stopped = new Promise(resolve => { recorder.onstop = resolve; });
    recorder.stop();
    await stopped;
  } finally {
    if (recorder.state !== "inactive") recorder.stop();
    pool.syncPlayback(project, t, false, recorder);
    pool.releasePlayback(recorder);
    stream.getTracks().forEach(track => track.stop());
    await audioContext.close();
    compositor.dispose();
  }
  return new Blob(chunks, {type: mimeType.split(";")[0]});
}
