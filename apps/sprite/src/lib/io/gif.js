/**
 * Animated GIF export with gifenc.
 */
// The ESM build by path: gifenc's "main" is a CommonJS bundle whose named exports node cannot see.
import {GIFEncoder, quantize, applyPalette} from "gifenc/dist/gifenc.esm.js";
import {scalePixels} from "./sheet.js";
import {unpack} from "../color.js";

const TRANSPARENT_INDEX = 0; // palette slot reserved for transparent pixels
const MAX_COLORS = 255; // a GIF palette holds 256 entries; one is the transparent slot
const ALPHA_CUTOFF = 128; // GIF has 1-bit alpha: alpha below this becomes transparent, the rest opaque
const DELAY_STEP_MS = 10; // GIF delays are stored in centiseconds
const MIN_DELAY_MS = 20; // browsers replace delays under 20 ms with ~100 ms, so shorter frames would play slower
const DISPOSE_RESTORE_BACKGROUND = 2; // clear each frame before the next, so transparent areas do not show old frames
const LOOP_FOREVER = 0; // gifenc "repeat": 0 loops forever, -1 writes no loop block (play once)
const PLAY_ONCE = -1;

/**
 * Pure function. Unique RGB values (alpha dropped) of the opaque pixels across frames, first-seen order.
 *
 * @param {Uint32Array[]} frames - pixels 0xAABBGGRR
 * @returns {number[]} 0x00BBGGRR values
 *
 * @example opaqueColors([Uint32Array.of(0xff0000ff, 0, 0x7f00ff00), Uint32Array.of(0xc00000ff)]) // [0x0000ff]
 */
function opaqueColors(frames) {
  const seen = new Set();
  for (const pixels of frames) for (const p of pixels) if (p >>> 24 >= ALPHA_CUTOFF) seen.add(p & 0xffffff);
  return [...seen];
}

/**
 * Pure function. Pixels as flat RGBA bytes with alpha forced to 255 (what gifenc's rgb quantizer expects).
 *
 * @param {Uint32Array} pixels - (N) 0xAABBGGRR
 * @returns {Uint8Array} (N*4) r, g, b, 255
 *
 * @example opaqueRgba(Uint32Array.of(0x800000ff)) // Uint8Array [255, 0, 0, 255]
 */
function opaqueRgba(pixels) {
  const out = new Uint32Array(pixels.length);
  for (let i = 0; i < pixels.length; i++) out[i] = (pixels[i] | 0xff000000) >>> 0;
  return new Uint8Array(out.buffer);
}

/**
 * Pure function. One palette for all frames and a function that indexes a frame with it. Exact when the opaque colours
 * fit in 255 slots; otherwise gifenc's quantizer (rgb565) picks 255 colours from the opaque pixels of all frames.
 * Slot 0 is always transparent.
 *
 * @param {Uint32Array[]} frames
 * @returns {{palette: number[][], indexFrame: (pixels: Uint32Array) => Uint8Array, exact: boolean}}
 *
 * @example gifPalette([Uint32Array.of(0xff0000ff, 0)]).palette // [[0, 0, 0], [255, 0, 0]]
 */
function gifPalette(frames) {
  const colors = opaqueColors(frames);
  const isOpaque = p => p >>> 24 >= ALPHA_CUTOFF;
  if (colors.length <= MAX_COLORS) {
    const slot = new Map(colors.map((c, i) => [c, i + 1]));
    const palette = [[0, 0, 0], ...colors.map(c => unpack(c).slice(0, 3))];
    const indexFrame = pixels => Uint8Array.from(pixels, p => (isOpaque(p) ? slot.get(p & 0xffffff) : TRANSPARENT_INDEX));
    return {palette, indexFrame, exact: true};
  }
  const opaque = frames.map(f => f.filter(isOpaque));
  const all = new Uint32Array(opaque.reduce((n, f) => n + f.length, 0));
  opaque.reduce((offset, f) => (all.set(f, offset), offset + f.length), 0);
  const quantized = quantize(opaqueRgba(all), MAX_COLORS, {format: "rgb565"});
  const indexFrame = pixels => {
    const index = applyPalette(opaqueRgba(pixels), quantized, "rgb565");
    return index.map((v, i) => (isOpaque(pixels[i]) ? v + 1 : TRANSPARENT_INDEX));
  };
  return {palette: [[0, 0, 0], ...quantized], indexFrame, exact: false};
}

/**
 * Pure function. A frame duration rounded to what a GIF can store and browsers honour.
 *
 * @param {number} ms
 * @returns {number} a multiple of 10, at least 20
 *
 * @example gifDelay(83) // 80
 * @example gifDelay(16) // 20
 */
export function gifDelay(ms) {
  return Math.max(MIN_DELAY_MS, Math.round(ms / DELAY_STEP_MS) * DELAY_STEP_MS);
}

/**
 * Pure function. Encode an animated GIF. Colours are exact and shared by all frames when the frames use at most 255
 * opaque colours (the usual case for pixel art); with more, gifenc's quantizer reduces them to 255 (lossy). Pixels
 * with alpha < 128 become transparent, the rest are drawn opaque. Durations are rounded by gifDelay.
 *
 * @param {{pixels: Uint32Array, duration: number}[]} frames - pixels (height*width) 0xAABBGGRR; duration in ms
 * @param {number} width @param {number} height
 * @param {{scale?: number, loop?: boolean}} [options] - scale (default 1): whole-number nearest-neighbour upscale;
 *   loop (default true): loop forever, else play once
 * @returns {Uint8Array} GIF file bytes
 *
 * @example encodeGif([{pixels: Uint32Array.of(0xff0000ff, 0), duration: 100}], 2, 1, {scale: 4}) // Uint8Array [71, 73, 70, 56, 57, 97, ...] ("GIF89a", 8x4)
 */
export function encodeGif(frames, width, height, {scale = 1, loop = true} = {}) {
  if (!frames.length) throw new Error("A GIF needs at least one frame");
  frames.forEach(({pixels}, i) => {
    if (pixels.length !== width * height) throw new Error(`GIF frame ${i} has ${pixels.length} pixels, expected ${width * height} (${width}x${height})`);
  });
  const scaled = frames.map(f => scalePixels(f.pixels, width, height, scale));
  const {palette, indexFrame} = gifPalette(scaled);
  const gif = GIFEncoder();
  scaled.forEach((pixels, i) => gif.writeFrame(indexFrame(pixels), width * scale, height * scale, {
    palette: i === 0 ? palette : undefined, // first frame writes the global palette; the rest reuse it
    delay: gifDelay(frames[i].duration),
    transparent: true, transparentIndex: TRANSPARENT_INDEX,
    dispose: DISPOSE_RESTORE_BACKGROUND,
    repeat: loop ? LOOP_FOREVER : PLAY_ONCE,
  }));
  gif.finish();
  return gif.bytes();
}
