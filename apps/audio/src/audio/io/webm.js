/**
 * WebM / Opus encoder: the browser's WebCodecs AudioEncoder for Opus, muxed by webm-muxer. Browser only.
 *
 * WebCodecs exists only in secure contexts (https or localhost), so over plain http on a LAN address
 * webmSupported() is false. Opus runs at 48 kHz: other rates are resampled first (resample.js).
 */

import {ArrayBufferTarget, Muxer} from 'webm-muxer';
import {checkChannels} from './pcm.js';
import {resample} from './resample.js';
import {makeYielder} from './yield.js';

const OPUS_RATE = 48000; // Opus always codes at 48 kHz
const CHUNK_FRAMES = 4800; // 100 ms per AudioData: few objects, still smooth progress
const MAX_QUEUE = 8; // AudioData chunks waiting in the encoder before we wait for it (bounds memory)
const MICROS_PER_SECOND = 1e6; // WebCodecs timestamps are in microseconds
const MAX_OPUS_CHANNELS = 2; // mono/stereo Opus (more needs a channel mapping family this export does not write)

/**
 * Query. True when this browser can encode Opus with WebCodecs.
 *
 * @param {number} [numberOfChannels]
 * @param {number} [kbps]
 * @returns {Promise<boolean>}
 *
 * @example
 * await webmSupported() // true in Chrome/Edge on https or localhost; false over plain http or without WebCodecs
 */
export async function webmSupported(numberOfChannels = 2, kbps = 128) {
  if (typeof AudioEncoder === 'undefined' || typeof AudioEncoder.isConfigSupported !== 'function') return false;
  const {supported} = await AudioEncoder.isConfigSupported(opusConfig(numberOfChannels, kbps));
  return supported === true;
}

/**
 * Pure function. The AudioEncoder config for Opus.
 *
 * @param {number} numberOfChannels
 * @param {number} kbps
 * @returns {AudioEncoderConfig}
 *
 * @example
 * opusConfig(2, 128) // {codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000}
 */
function opusConfig(numberOfChannels, kbps) {
  return {codec: 'opus', sampleRate: OPUS_RATE, numberOfChannels, bitrate: kbps * 1000};
}

/**
 * Command (uses the browser's AudioEncoder, yields to the event loop, calls onProgress). Encodes 1 or 2 channels as
 * Opus in a WebM file. Check webmSupported() first; this throws if WebCodecs is missing or the encoder fails.
 *
 * @param {Float32Array[]} channels [C][N] floats -1..1, C = 1 or 2
 * @param {number} sampleRate  Hz (resampled to 48 kHz when different)
 * @param {number} kbps        Target bitrate, e.g. 64 / 96 / 128 / 160 / 192 / 256
 * @param {(fraction: number) => void} [onProgress]  0..1
 * @returns {Promise<Uint8Array>} The .webm file
 *
 * @example
 * const webm = await encodeWebmOpus([left, right], 44100, 128); // 10 s -> about 160 kB, starts with 1A 45 DF A3
 */
export async function encodeWebmOpus(channels, sampleRate, kbps, onProgress) {
  checkChannels(channels, 'encodeWebmOpus');
  if (channels.length > MAX_OPUS_CHANNELS) throw new Error(`encodeWebmOpus: WebM/Opus export holds 1 or 2 channels, got ${channels.length}`);
  if (typeof AudioEncoder === 'undefined') throw new Error('WebM/Opus export needs WebCodecs (AudioEncoder), which this browser does not offer here (it also needs https or localhost)');
  const audio = resample(channels, sampleRate, OPUS_RATE);
  const numberOfChannels = audio.length;
  const total = audio[0].length;
  const muxer = new Muxer({target: new ArrayBufferTarget(), audio: {codec: 'A_OPUS', sampleRate: OPUS_RATE, numberOfChannels}});
  let failure = null;
  let wakeOnFailure;
  const failed = new Promise((resolve) => (wakeOnFailure = resolve)); // an errored encoder fires no 'dequeue'
  const encoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (err) => {
      failure = err;
      wakeOnFailure();
    },
  });
  encoder.configure(opusConfig(numberOfChannels, kbps));
  const throwIfFailed = () => {
    if (failure) throw new Error(`Opus encoder failed: ${failure.message}`, {cause: failure});
  };
  const maybeYield = makeYielder();
  try {
    for (let i = 0; i < total; i += CHUNK_FRAMES) {
      const frames = Math.min(CHUNK_FRAMES, total - i);
      const planar = new Float32Array(frames * numberOfChannels);
      audio.forEach((ch, c) => planar.set(ch.subarray(i, i + frames), c * frames));
      const data = new AudioData({format: 'f32-planar', sampleRate: OPUS_RATE, numberOfFrames: frames, numberOfChannels, timestamp: Math.round((i * MICROS_PER_SECOND) / OPUS_RATE), data: planar});
      encoder.encode(data);
      data.close();
      // Wait for the encoder's own 'dequeue' event. Yielding with scheduler.yield() here spins forever: its continuation
      // runs before the encoder's queued tasks, so encodeQueueSize never drops.
      while (encoder.encodeQueueSize > MAX_QUEUE && !failure) await Promise.race([failed, new Promise((resolve) => encoder.addEventListener('dequeue', resolve, {once: true}))]);
      throwIfFailed();
      onProgress?.(Math.min(1, (i + frames) / total));
      await maybeYield();
    }
    await encoder.flush();
    throwIfFailed();
  } finally {
    if (encoder.state !== 'closed') encoder.close(); // free the codec also when encoding failed
  }
  muxer.finalize();
  return new Uint8Array(muxer.target.buffer);
}
