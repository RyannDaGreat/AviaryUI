/**
 * Ogg Vorbis encoder: libvorbis compiled to WebAssembly (wasm-media-encoders).
 *
 * Bundling: createOggEncoder() carries the wasm inline as a base64 data: URL and instantiates it with
 * WebAssembly.instantiateStreaming(fetch(dataUrl)). That needs no network, no server MIME type for .wasm and no Vite
 * wasm plugin, so it works from a subfolder with base './' and over plain http. formats.js imports this module
 * lazily, so the ~600 kB of base64 loads only when someone exports Ogg.
 */

import {createOggEncoder} from 'wasm-media-encoders';
import {checkChannels, concatBytes} from './pcm.js';
import {makeYielder} from './yield.js';

const CHUNK_FRAMES = 16384; // frames per encode() call: small enough for smooth progress, big enough to be cheap
const MAX_OGG_CHANNELS = 2; // wasm-media-encoders supports 1 or 2 channels
const MIN_QUALITY = -1; // libvorbis VBR quality range
const MAX_QUALITY = 10;

/**
 * Command (yields to the event loop and calls onProgress). Encodes 1 or 2 channels as Ogg Vorbis (VBR).
 *
 * @param {Float32Array[]} channels [C][N] floats -1..1, C = 1 or 2
 * @param {number} sampleRate  Hz (any rate libvorbis has a mode for: 8 kHz .. 192 kHz)
 * @param {number} quality     VBR quality 0..10 (-1 allowed); 3 ≈ 112 kbps, 5 ≈ 160 kbps, 10 ≈ 500 kbps for stereo 44.1 kHz
 * @param {(fraction: number) => void} [onProgress]  0..1
 * @returns {Promise<Uint8Array>} The .ogg file
 *
 * @example
 * const ogg = await encodeOgg([left, right], 48000, 5); // 10 s stereo -> about 200 kB, starts with 'OggS'
 */
export async function encodeOgg(channels, sampleRate, quality, onProgress) {
  const total = checkChannels(channels, 'encodeOgg');
  if (channels.length > MAX_OGG_CHANNELS) throw new Error(`encodeOgg: Ogg Vorbis export holds 1 or 2 channels, got ${channels.length}`);
  if (!(quality >= MIN_QUALITY && quality <= MAX_QUALITY)) throw new Error(`encodeOgg: quality must be ${MIN_QUALITY}..${MAX_QUALITY}, got ${quality}`);
  const encoder = await createOggEncoder();
  encoder.configure({channels: channels.length, sampleRate, vbrQuality: quality});
  const maybeYield = makeYielder();
  const parts = [];
  for (let i = 0; i < total; i += CHUNK_FRAMES) {
    // encode() returns a view into wasm memory that the next call overwrites: copy it
    parts.push(encoder.encode(channels.map((ch) => ch.subarray(i, i + CHUNK_FRAMES))).slice());
    onProgress?.(Math.min(1, (i + CHUNK_FRAMES) / total));
    await maybeYield();
  }
  parts.push(encoder.finalize().slice());
  return concatBytes(parts);
}
