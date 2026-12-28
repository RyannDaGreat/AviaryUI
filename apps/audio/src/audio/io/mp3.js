/**
 * MP3 encoder: LAME (pure JS port, @breezystack/lamejs), constant bitrate.
 */

import {Mp3Encoder} from '@breezystack/lamejs';
import {checkChannels, concatBytes, floatToInt} from './pcm.js';
import {resample} from './resample.js';
import {makeYielder} from './yield.js';

export const MP3_SAMPLE_RATES = [32000, 44100, 48000]; // MPEG-1 Layer III rates (full quality at 128-320 kbps)
const MP3_FALLBACK_RATE = 48000; // other rates are resampled to this
export const MP3_BITRATES = [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]; // MPEG-1 Layer III bitrate table
const MP3_FRAME_SAMPLES = 1152; // samples per MPEG-1 Layer III frame; feeding whole frames avoids LAME re-buffering
const PCM16_BITS = 16; // lamejs takes 16-bit integer PCM
const MAX_MP3_CHANNELS = 2;

/**
 * Pure function. The sample rate an MP3 export of audio at `rate` uses: rate itself when MP3 supports it, else 48 kHz.
 *
 * @param {number} rate  Hz
 * @returns {number}
 *
 * @example
 * mp3SampleRate(44100) // 44100
 * mp3SampleRate(96000) // 48000
 */
export function mp3SampleRate(rate) {
  return MP3_SAMPLE_RATES.includes(rate) ? rate : MP3_FALLBACK_RATE;
}

/**
 * Command (yields to the event loop and calls onProgress; output is deterministic). Encodes 1 or 2 channels as a CBR
 * MP3. Rates other than 32/44.1/48 kHz are first resampled to 48 kHz (windowed sinc, see resample.js).
 *
 * @param {Float32Array[]} channels [C][N] floats -1..1, C = 1 or 2
 * @param {number} sampleRate  Hz
 * @param {number} kbps        One of MP3_BITRATES (128 / 192 / 256 / 320 in the export dialog)
 * @param {(fraction: number) => void} [onProgress]  0..1
 * @returns {Promise<Uint8Array>} The .mp3 file (raw MPEG frames, no ID3 tag)
 *
 * @example
 * const mp3 = await encodeMp3([left, right], 48000, 192); // 10 s stereo -> about 240 kB
 */
export async function encodeMp3(channels, sampleRate, kbps, onProgress) {
  checkChannels(channels, 'encodeMp3');
  if (channels.length > MAX_MP3_CHANNELS) throw new Error(`encodeMp3: MP3 holds 1 or 2 channels, got ${channels.length}`);
  if (!MP3_BITRATES.includes(kbps)) throw new Error(`encodeMp3: ${kbps} kbps is not an MP3 bitrate (${MP3_BITRATES.join(', ')})`);
  const rate = mp3SampleRate(sampleRate);
  const pcm = floatToInt(resample(channels, sampleRate, rate), PCM16_BITS).map((ch) => Int16Array.from(ch));
  const encoder = new Mp3Encoder(pcm.length, rate, kbps);
  const maybeYield = makeYielder();
  const parts = [];
  const total = pcm[0].length;
  for (let i = 0; i < total; i += MP3_FRAME_SAMPLES) {
    const frame = pcm.map((ch) => ch.subarray(i, i + MP3_FRAME_SAMPLES));
    parts.push(toBytes(encoder.encodeBuffer(...frame)));
    onProgress?.(Math.min(1, (i + MP3_FRAME_SAMPLES) / total));
    await maybeYield();
  }
  parts.push(toBytes(encoder.flush()));
  return concatBytes(parts);
}

/**
 * Pure function. Views lamejs's Int8Array output as bytes (no copy).
 *
 * @param {Int8Array} int8
 * @returns {Uint8Array}
 *
 * @example
 * toBytes(Int8Array.of(-1, 1)) // Uint8Array [255, 1]
 */
function toBytes(int8) {
  return new Uint8Array(int8.buffer, int8.byteOffset, int8.byteLength);
}
