/**
 * WAV file encoding and offline rendering.
 */

const SUPPORTED_BIT_DEPTHS = [16, 24];
const WAV_HEADER_BYTES = 44;
const FORMAT_CHUNK_BYTES = 16; // size of the "fmt " chunk of plain PCM
const FORMAT_PCM = 1; // WAVE_FORMAT_PCM, integer samples
const BITS_PER_BYTE = 8;
const RENDER_CHANNELS = 2; // renderToWav makes a stereo file

/**
 * Pure function. Converts a float sample to a signed integer sample, clamping to [-1, 1].
 *
 * @param {number} x - Sample, nominally -1 to 1
 * @param {number} bitDepth - 16 or 24
 * @returns {number} integer from -(2^(bitDepth-1) - 1) to 2^(bitDepth-1) - 1
 *
 * @example floatToInt(0.5, 16) // 16384
 * @example floatToInt(-1, 16) // -32767
 * @example floatToInt(2, 16) // 32767
 * @example floatToInt(1, 24) // 8388607
 */
export function floatToInt(x, bitDepth) {
  const limit = 2 ** (bitDepth - 1) - 1;
  return Math.round(Math.max(-1, Math.min(1, x)) * limit);
}

/**
 * Command. Writes ASCII text into a DataView.
 *
 * @param {DataView} view
 * @param {number} offset
 * @param {string} text
 * @returns {void}
 */
function writeText(view, offset, text) {
  for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
}

/**
 * Command. Writes one integer sample, little endian, into a DataView.
 *
 * @param {DataView} view
 * @param {number} offset
 * @param {number} value - signed integer
 * @param {number} bitDepth - 16 or 24
 * @returns {void}
 */
function writeSample(view, offset, value, bitDepth) {
  if (bitDepth === 16) view.setInt16(offset, value, true);
  else {
    view.setUint8(offset, value & 0xff);
    view.setUint8(offset + 1, (value >> 8) & 0xff);
    view.setUint8(offset + 2, (value >> 16) & 0xff);
  }
}

/**
 * Query. Encodes an AudioBuffer as a RIFF/WAVE file: PCM, interleaved, little endian, any number of channels.
 * Samples outside -1 to 1 are clamped. Files with more than two channels still use the plain PCM format tag.
 *
 * @param {AudioBuffer} audioBuffer - Anything with numberOfChannels, length, sampleRate and getChannelData(channel)
 * @param {number} [bitDepth] - 16 or 24
 * @returns {Uint8Array} the complete file
 */
export function encodeWav(audioBuffer, bitDepth = 16) {
  if (!SUPPORTED_BIT_DEPTHS.includes(bitDepth)) {
    throw new Error('Unsupported WAV bit depth ' + bitDepth + '. Supported: ' + SUPPORTED_BIT_DEPTHS.join(', '));
  }
  const { numberOfChannels: channels, length, sampleRate } = audioBuffer;
  const bytesPerSample = bitDepth / BITS_PER_BYTE;
  const blockAlign = channels * bytesPerSample;
  const dataBytes = length * blockAlign;
  const bytes = new Uint8Array(WAV_HEADER_BYTES + dataBytes);
  const view = new DataView(bytes.buffer);
  // byte offsets below are the fixed layout of the 44 byte RIFF/WAVE header
  writeText(view, 0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  writeText(view, 8, 'WAVE');
  writeText(view, 12, 'fmt ');
  view.setUint32(16, FORMAT_CHUNK_BYTES, true);
  view.setUint16(20, FORMAT_PCM, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeText(view, 36, 'data');
  view.setUint32(40, dataBytes, true);
  const data = Array.from({ length: channels }, (_, channel) => audioBuffer.getChannelData(channel));
  for (let frame = 0; frame < length; frame++) {
    for (let channel = 0; channel < channels; channel++) {
      writeSample(view, WAV_HEADER_BYTES + frame * blockAlign + channel * bytesPerSample, floatToInt(data[channel][frame], bitDepth), bitDepth);
    }
  }
  return bytes;
}

/**
 * Command. Renders a stereo WAV file offline. Creates an OfflineAudioContext, lets buildGraph schedule everything on it,
 * renders, and encodes the result.
 *
 * @param {number} sampleRate - Hz
 * @param {number} seconds - Length of the rendered file
 * @param {function(OfflineAudioContext): (void | Promise<void>)} buildGraph - Creates and schedules the nodes; connect to ctx.destination
 * @param {number} [bitDepth] - 16 or 24
 * @returns {Promise<Uint8Array>} the WAV file
 */
export async function renderToWav(sampleRate, seconds, buildGraph, bitDepth = 16) {
  if (!(seconds > 0)) throw new Error('seconds must be positive, got ' + seconds);
  const ctx = new OfflineAudioContext(RENDER_CHANNELS, Math.ceil(sampleRate * seconds), sampleRate);
  await buildGraph(ctx);
  return encodeWav(await ctx.startRendering(), bitDepth);
}
