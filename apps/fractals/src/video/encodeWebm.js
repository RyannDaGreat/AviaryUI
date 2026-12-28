// Turns canvas frames into a WebM Blob with exact frame times, in the browser, on a static site.
// Frames are rendered offline and may be slow, so timestamps come from the frame index (i / fps), never from the clock.
//
// Two routes, both muxed by mediabunny (WebM writer):
//   'webcodecs' : VideoEncoder (VP9, or VP8 if VP9 is missing). Needs https or localhost.
//   'webp-webm' : each frame -> lossy WebP (a VP8 key frame inside) -> VP8 frame copied into the WebM. Works on plain http.
//
// drawFrame must leave its pixels readable after it resolves (2D canvas, ImageBitmap, or a WebGL canvas with
// preserveDrawingBuffer: true), because the frame is read after the await, possibly in a later task.

import {BufferTarget, EncodedPacket, EncodedVideoPacketSource, Output, WebMOutputFormat} from "mediabunny";
import {defaultBitrate, extractVp8Frame, vp9CodecString} from "./webmParts.js";

const WEBP_QUALITY = 0.92; // must stay below 1: at 1 the browser switches to lossless WebP, which WebM cannot hold
const KEYFRAME_SECONDS = 2; // a key frame this often keeps seeking in the finished file quick
const MAX_QUEUED_FRAMES = 8; // each queued VideoFrame holds a raw picture in memory; this stops a fast drawFrame from filling RAM
const MICROSECONDS = 1e6; // VideoFrame timestamps are in microseconds
const NO_WEBP_NOTE = "This browser cannot encode WebP frames; use Chrome, Edge or Brave.";

/**
 * Pure function. Error with name 'AbortError', as fetch() and friends throw on cancel.
 *
 * @returns {Error}
 * @example abortError().name // "AbortError"
 */
function abortError() {
  return Object.assign(new Error("Video export was cancelled."), {name: "AbortError"});
}

/**
 * Query. True when this browser really encodes WebP from a canvas (Safari and some others silently return PNG).
 *
 * @returns {boolean}
 */
function canEncodeWebp() {
  if (typeof document === "undefined") return false;
  return document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp");
}

/**
 * Query. What this browser can do for WebM export.
 *
 * @returns {{method: 'webcodecs' | 'webp-webm' | 'none', note: string}} note is "" for the normal route, else says why
 *   the route is not the best one (or why there is none). 'webcodecs' may still fall back to 'webp-webm' inside
 *   encodeWebm() if the encoder supports neither VP9 nor VP8; the returned method then says so.
 */
export function webmSupport() {
  if (typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined") return {method: "webcodecs", note: ""};
  const why = globalThis.isSecureContext
    ? "This browser has no video encoder."
    : "This page is not on https or localhost, so the browser hides its video encoder.";
  if (canEncodeWebp()) {
    return {method: "webp-webm", note: `${why} Video is built from WebP frames instead: timing is exact, files are bigger and quality is a little lower.`};
  }
  return {method: "none", note: `${why} ${NO_WEBP_NOTE}`};
}

/**
 * Query. Finds a VideoEncoder config the browser accepts, trying VP9 then VP8.
 *
 * @returns {Promise<{codec: 'vp9' | 'vp8', config: VideoEncoderConfig} | null>} null if neither is supported
 */
async function pickVideoEncoderConfig({width, height, fps, bitrate}) {
  const candidates = [["vp9", vp9CodecString(width, height)], ["vp8", "vp8"]];
  for (const [codec, codecString] of candidates) {
    const config = {codec: codecString, width, height, bitrate, framerate: fps, latencyMode: "quality"};
    if ((await VideoEncoder.isConfigSupported(config)).supported) return {codec, config};
  }
  return null;
}

/**
 * Command. Backend that encodes with VideoEncoder. Creates and owns one VideoEncoder.
 *
 * @param {{codec: string, config: VideoEncoderConfig}} picked from pickVideoEncoderConfig
 * @param {number} fps
 * @param {(packet: EncodedPacket) => void} onPacket called for each finished packet, in order
 * @returns backend {method, codec, codecString, keyOnly, encodeFrame(frame, i), finish(), abort()}
 */
function videoEncoderBackend({codec, config}, fps, onPacket) {
  let rejectFailed;
  const failed = new Promise((_, reject) => (rejectFailed = reject));
  failed.catch(() => {}); // the rejection is delivered through Promise.race below; this only stops a duplicate warning
  const encoder = new VideoEncoder({
    output: (chunk) => onPacket(EncodedPacket.fromEncodedChunk(chunk)),
    error: (cause) => rejectFailed(new Error(`The browser's video encoder failed: ${cause.message}`)),
  });
  encoder.configure(config);
  const frameMicroseconds = Math.round(MICROSECONDS / fps);
  const keyInterval = Math.max(1, Math.round(fps * KEYFRAME_SECONDS));
  return {
    method: "webcodecs",
    codec,
    codecString: config.codec,
    keyOnly: false,
    async encodeFrame(source, index) {
      while (encoder.encodeQueueSize >= MAX_QUEUED_FRAMES) {
        await Promise.race([new Promise((done) => encoder.addEventListener("dequeue", done, {once: true})), failed]);
      }
      const frame = new VideoFrame(source, {timestamp: Math.round(index * MICROSECONDS / fps), duration: frameMicroseconds});
      encoder.encode(frame, {keyFrame: index % keyInterval === 0});
      frame.close();
    },
    finish: () => Promise.race([encoder.flush(), failed]),
    abort: () => encoder.state !== "closed" && encoder.close(),
  };
}

/**
 * Command. Backend that turns each frame into a lossy WebP and copies its VP8 key frame. Uses one scratch canvas.
 *
 * @param {{width: number, height: number, fps: number}} size
 * @param {(packet: EncodedPacket) => void} onPacket called for each finished packet, in order
 * @returns backend with the same shape as videoEncoderBackend
 */
function webpBackend({width, height, fps}, onPacket) {
  if (!canEncodeWebp()) throw new Error(NO_WEBP_NOTE);
  const scratch = Object.assign(document.createElement("canvas"), {width, height});
  const context = scratch.getContext("2d", {alpha: false}); // opaque: WebP then has no alpha chunk, only the VP8 picture
  const toBlob = () => new Promise((done) => scratch.toBlob(done, "image/webp", WEBP_QUALITY));
  return {
    method: "webp-webm",
    codec: "vp8",
    codecString: "vp8",
    keyOnly: true, // every frame is its own key frame, so files are large but any frame can be seeked
    async encodeFrame(source, index) {
      context.fillStyle = "#000";
      context.fillRect(0, 0, width, height);
      context.drawImage(source, 0, 0);
      const blob = await toBlob();
      if (blob?.type !== "image/webp") throw new Error(NO_WEBP_NOTE);
      const vp8 = extractVp8Frame(new Uint8Array(await blob.arrayBuffer()));
      if (vp8.width !== width || vp8.height !== height) {
        throw new Error(`Frame ${index} came out ${vp8.width}x${vp8.height} instead of ${width}x${height}.`);
      }
      onPacket(new EncodedPacket(vp8.data, "key", index / fps, 1 / fps));
    },
    finish: async () => {},
    abort: () => {},
  };
}

/**
 * Pure function. Throws a plain-words Error if the options cannot describe a video.
 *
 * @example checkOptions({width: 320, height: 180, fps: 10, frameCount: 30, drawFrame() {}}) // returns undefined
 * @example checkOptions({width: 320, height: 180, fps: 0, frameCount: 30, drawFrame() {}}) // throws "fps must be above 0."
 */
function checkOptions({width, height, fps, frameCount, drawFrame}) {
  for (const [name, value] of Object.entries({width, height, frameCount})) {
    if (!Number.isInteger(value) || value < 1) throw new Error(`${name} must be a whole number of 1 or more.`);
  }
  if (!(fps > 0)) throw new Error("fps must be above 0.");
  if (typeof drawFrame !== "function") throw new Error("drawFrame must be a function.");
}

/**
 * Command. Renders every frame through drawFrame(i) and returns a WebM. Frame i is stamped i / fps, so the length
 * is frameCount / fps whatever time drawFrame takes. Throws an Error with a plain message on failure, and an Error
 * named 'AbortError' when signal is aborted.
 *
 * @param {object} options
 * @param {number} options.width pixels
 * @param {number} options.height pixels
 * @param {number} options.fps frames per second of the finished video
 * @param {number} options.frameCount
 * @param {(i: number) => Promise<HTMLCanvasElement | OffscreenCanvas | ImageBitmap>} options.drawFrame exactly width x height
 * @param {(done: number, total: number) => void} [options.onProgress] after each frame: done counts 1..frameCount
 * @param {AbortSignal} [options.signal]
 * @param {number} [options.bitrate] bits/s; default width * height * fps * 0.15, at least 1 Mbit/s (webcodecs only)
 * @returns {Promise<{blob: Blob, method: 'webcodecs' | 'webp-webm'}>}
 */
export async function encodeWebm(options) {
  checkOptions(options);
  const {width, height, fps, frameCount, drawFrame, onProgress, signal} = options;
  const bitrate = options.bitrate ?? defaultBitrate(width, height, fps);
  const support = webmSupport();
  if (support.method === "none") throw new Error(support.note);

  const output = new Output({format: new WebMOutputFormat(), target: new BufferTarget()});
  let writing = Promise.resolve(); // packets are written one at a time, in order
  let source;
  const onPacket = (packet) => (writing = writing.then(() => source.add(packet)));
  const picked = support.method === "webcodecs" ? await pickVideoEncoderConfig({width, height, fps, bitrate}) : null;
  if (support.method === "webcodecs" && !picked && !canEncodeWebp()) {
    throw new Error(`This browser's video encoder supports neither VP9 nor VP8. ${NO_WEBP_NOTE}`);
  }
  const backend = picked ? videoEncoderBackend(picked, fps, onPacket) : webpBackend({width, height, fps}, onPacket);
  source = new EncodedVideoPacketSource(backend.codec);
  output.addVideoTrack(source, {
    frameRate: fps,
    hasOnlyKeyPackets: backend.keyOnly,
    decoderConfig: {codec: backend.codecString, codedWidth: width, codedHeight: height},
  });

  try {
    await output.start();
    for (let i = 0; i < frameCount; i++) {
      if (signal?.aborted) throw abortError();
      const frame = await drawFrame(i);
      if (signal?.aborted) throw abortError();
      await backend.encodeFrame(frame, i);
      await writing;
      onProgress?.(i + 1, frameCount);
    }
    await backend.finish();
    await writing;
    await output.finalize();
  } catch (cause) {
    backend.abort();
    await output.cancel();
    throw cause;
  }
  return {blob: new Blob([output.target.buffer], {type: "video/webm"}), method: backend.method};
}
