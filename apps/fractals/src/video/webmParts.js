// Small pure helpers for encodeWebm.js. No browser APIs here, so they can be tested in plain Node.

const BITS_PER_PIXEL = 0.15; // usual "good quality" budget for screen-like content with sharp edges
const MIN_BITRATE = 1_000_000; // below ~1 Mbit/s tiny canvases (e.g. 320x180) turn to mush at the default budget
// No upper clamp on purpose: the encoder accepts any bitrate, and a user who asks for a huge canvas wants the bits.

const RIFF_HEADER_BYTES = 12; // "RIFF" + u32 size + "WEBP"
const CHUNK_HEADER_BYTES = 8; // fourcc + u32 size
const VP8_FRAME_TAG_BYTES = 3; // frame tag: key-frame bit, version, show bit, first-partition size
const VP8_START_CODE = [0x9d, 0x01, 0x2a]; // marks a VP8 key frame, right after the frame tag
const VP8_DIMENSION_MASK = 0x3fff; // top 2 bits of each dimension are an upscale hint, not size

/**
 * Table of VP9 levels: [level code, max luma picture size]. Source: VP9 bitstream spec, annex A.
 */
const VP9_LEVELS = [
  ["10", 36864], ["11", 73728], ["20", 122880], ["21", 245760], ["30", 552960], ["31", 983040],
  ["40", 2228224], ["50", 8912896], ["60", 35651584],
];
const VP9_PROFILE_0_8BIT = "vp09.00"; // profile 0 = 4:2:0, 8 bit

/**
 * Pure function. Default bitrate in bits per second for a video size and frame rate.
 *
 * @param {number} width
 * @param {number} height
 * @param {number} fps
 * @returns {number} integer bits/s
 *
 * @example defaultBitrate(1920, 1080, 30) // 9331200
 * @example defaultBitrate(320, 180, 10)   // 1000000 (floor)
 */
export function defaultBitrate(width, height, fps) {
  return Math.round(Math.max(MIN_BITRATE, width * height * fps * BITS_PER_PIXEL));
}

/**
 * Pure function. VP9 codec string whose level is big enough for the picture size.
 *
 * @param {number} width
 * @param {number} height
 * @returns {string} e.g. "vp09.00.40.08"
 *
 * @example vp9CodecString(320, 180)   // "vp09.00.11.08"  (57600 px -> level 1.1)
 * @example vp9CodecString(1920, 1080) // "vp09.00.40.08"
 * @example vp9CodecString(3840, 2160) // "vp09.00.50.08"
 */
export function vp9CodecString(width, height) {
  const pixels = width * height;
  const [level] = VP9_LEVELS.find(([, maxPixels]) => pixels <= maxPixels) ?? VP9_LEVELS.at(-1);
  return `${VP9_PROFILE_0_8BIT}.${level}.08`;
}

/** Pure function. Reads a 4-letter chunk name from bytes. @example fourcc(Uint8Array.of(82,73,70,70), 0) // "RIFF" */
function fourcc(bytes, offset) {
  return String.fromCharCode(...bytes.subarray(offset, offset + 4));
}

/**
 * Pure function. Finds the raw VP8 key frame inside a lossy WebP file (RIFF container).
 * A WebP "VP8 " chunk is exactly one WebM VP8 frame, so no re-encoding is needed.
 * Throws a plain-words Error when the file is not a lossy WebP (e.g. lossless "VP8L", or a PNG fallback).
 *
 * @param {Uint8Array} bytes whole .webp file
 * @returns {{data: Uint8Array, width: number, height: number}} VP8 bitstream and the size stored in it
 *
 * @example
 * // tiny fake file: RIFF header + one "VP8 " chunk holding a 16x8 key frame header
 * const vp8 = [0x50, 0, 0, ...[0x9d, 0x01, 0x2a], 16, 0, 8, 0]; // frame tag (key frame), start code, width, height
 * const file = Uint8Array.from([..."RIFF", 0, 0, 0, 0, ..."WEBP", ..."VP8 ", vp8.length, 0, 0, 0, ...vp8].map(
 *   (v) => (typeof v === "string" ? v.charCodeAt(0) : v)));
 * extractVp8Frame(file) // {data: Uint8Array(10), width: 16, height: 8}
 */
export function extractVp8Frame(bytes) {
  if (fourcc(bytes, 0) !== "RIFF" || fourcc(bytes, 8) !== "WEBP") {
    throw new Error("The browser did not return a WebP image for this frame.");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = RIFF_HEADER_BYTES; at + CHUNK_HEADER_BYTES <= bytes.length; ) {
    const name = fourcc(bytes, at);
    const size = view.getUint32(at + 4, true);
    const start = at + CHUNK_HEADER_BYTES;
    if (name === "VP8 ") return readVp8KeyFrame(bytes.subarray(start, start + size));
    if (name === "VP8L") throw new Error("The browser made a lossless WebP; lossy WebP is needed for video.");
    at = start + size + (size % 2); // RIFF chunks are padded to even length
  }
  throw new Error("The WebP image from the browser has no lossy picture data.");
}

/** Pure function. Checks a VP8 bitstream is a key frame and reads its size. @param {Uint8Array} data */
function readVp8KeyFrame(data) {
  const isKeyFrame = (data[0] & 1) === 0; // frame tag bit 0: 0 = key frame
  const codeAt = VP8_FRAME_TAG_BYTES;
  if (!isKeyFrame || VP8_START_CODE.some((byte, k) => data[codeAt + k] !== byte)) {
    throw new Error("The WebP picture data is not a VP8 key frame.");
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const sizeAt = codeAt + VP8_START_CODE.length;
  return {
    data,
    width: view.getUint16(sizeAt, true) & VP8_DIMENSION_MASK,
    height: view.getUint16(sizeAt + 2, true) & VP8_DIMENSION_MASK,
  };
}
