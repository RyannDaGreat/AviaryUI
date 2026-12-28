// Offline rendering of FLOE-8 audio to a WAV file (the "Export WAV" button). Pure JS, runs in the browser and in Node.
//   renderToWav(cartAudioData, {song | sfx, seconds?, sampleRate = 44100}) -> Uint8Array (16-bit stereo PCM WAV)
import {Chip, sfxDurationSeconds, copySfx} from "./chip.js";

const DEFAULT_SAMPLE_RATE = 44100;
const RENDER_BLOCK_FRAMES = 4096;  // render in blocks to keep the work arrays small
const SFX_TAIL_SECONDS = 0.05;  // after a one-shot SFX ends: room for its last gain ramp to reach silence
const WAV_HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;  // 16-bit PCM
const PCM_MAX = 32767;
const FRAME_BYTES = 4;  // one stereo frame: 2 channels x 2 bytes

/**
 * Pure function. Renders a song or an SFX of the cart to a WAV file.
 *
 * @param {{sfx:object[], instruments:object[], patterns:object[], songs:object[]}} data - the cart's audio part
 * @param {{song?: number, sfx?: number, seconds?: number, sampleRate?: number}} options - exactly one of song / sfx.
 *   seconds is required for songs (they loop) and for looping SFX; a one-shot SFX defaults to its own length.
 * @returns {Uint8Array} WAV bytes
 *
 * @example renderToWav(cart, {sfx: 3}).length // 44 + 4 * frames
 * @example renderToWav(cart, {song: 0, seconds: 30}) // 30 s of the song, looping as it does in play
 */
export function renderToWav(data, {song, sfx, seconds, sampleRate = DEFAULT_SAMPLE_RATE}) {
  if ((song === undefined) === (sfx === undefined)) throw new Error("renderToWav needs exactly one of {song, sfx}");
  const chip = new Chip(sampleRate);
  chip.load(data);
  if (song !== undefined) {
    if (seconds === undefined) throw new Error("renderToWav: songs loop, so give seconds");
    chip.playSong(song);
  }
  else {
    chip.playSfx(sfx, 0);
    const length = sfxDurationSeconds(copySfx(data.sfx[sfx], `sfx ${sfx}`));
    if (seconds === undefined && length === null) throw new Error(`renderToWav: sfx ${sfx} loops, so give seconds`);
    seconds ??= length + SFX_TAIL_SECONDS;
  }
  const frames = Math.round(seconds * sampleRate);
  const left = new Float32Array(frames), right = new Float32Array(frames);
  for (let start = 0; start < frames; start += RENDER_BLOCK_FRAMES) {
    const count = Math.min(RENDER_BLOCK_FRAMES, frames - start);
    chip.render(left.subarray(start, start + count), right.subarray(start, start + count), count);
  }
  return encodeWav(left, right, sampleRate);
}

/**
 * Pure function. Encodes stereo float samples as a 16-bit PCM WAV file.
 *
 * @param {Float32Array} left - samples -1..1
 * @param {Float32Array} right - same length
 * @param {number} sampleRate
 * @returns {Uint8Array}
 *
 * @example encodeWav(new Float32Array(10), new Float32Array(10), 44100).length // 84 (44 header + 10 frames * 4 bytes)
 */
export function encodeWav(left, right, sampleRate) {
  const CHANNELS = 2;
  const dataBytes = left.length * CHANNELS * BYTES_PER_SAMPLE;
  const bytes = new Uint8Array(WAV_HEADER_BYTES + dataBytes);
  const view = new DataView(bytes.buffer);
  const text = (offset, string) => [...string].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, WAV_HEADER_BYTES - 8 + dataBytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);  // fmt chunk size for PCM
  view.setUint16(20, 1, true);  // format 1 = PCM
  view.setUint16(22, CHANNELS, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * CHANNELS * BYTES_PER_SAMPLE, true);
  view.setUint16(32, CHANNELS * BYTES_PER_SAMPLE, true);
  view.setUint16(34, BYTES_PER_SAMPLE * 8, true);
  text(36, "data");
  view.setUint32(40, dataBytes, true);
  const pcm = value => Math.round(Math.max(-1, Math.min(1, value)) * PCM_MAX);  // WAV 16-bit range is -32768..32767
  for (let i = 0; i < left.length; i++) {
    view.setInt16(WAV_HEADER_BYTES + i * FRAME_BYTES, pcm(left[i]), true);
    view.setInt16(WAV_HEADER_BYTES + i * FRAME_BYTES + BYTES_PER_SAMPLE, pcm(right[i]), true);
  }
  return bytes;
}
