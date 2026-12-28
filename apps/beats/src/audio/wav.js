/**
 * WAV encoding: 16-bit PCM, interleaved, little endian (RIFF/WAVE, format tag 1).
 */

/** Bytes in the RIFF header plus the fmt and data chunk headers of a PCM WAV. */
const HEADER_BYTES = 44;
/** 16-bit PCM: the file format's sample width that every player reads. */
const BYTES_PER_SAMPLE = 2;
/** Largest 16-bit sample value. */
const INT16_MAX = 32767;

/**
 * Pure function. Encode float channels (−1..1, clipped beyond) into 16-bit PCM WAV bytes. `dither` adds triangular
 * (TPDF) noise of ±1 LSB before rounding, from the given random source.
 *
 * @param {Float32Array[]} channels - one array per channel, equal lengths
 * @param {number} sampleRate
 * @param {{dither?: boolean, random?: () => number}} [options]
 * @returns {Uint8Array} the whole file
 * @example encodeWav([Float32Array.of(0, 1, -1)], 44100).length          // 50 (44 header + 3 × 2)
 * @example new DataView(encodeWav([Float32Array.of(1)], 8000).buffer).getInt16(44, true)  // 32767
 */
export function encodeWav(channels, sampleRate, {dither = false, random = Math.random} = {}) {
  const frames = channels[0].length, count = channels.length;
  const dataBytes = frames * count * BYTES_PER_SAMPLE;
  const bytes = new Uint8Array(HEADER_BYTES + dataBytes);
  const view = new DataView(bytes.buffer);
  const text = (offset, value) => { for (let index = 0; index < value.length; index++) bytes[offset + index] = value.charCodeAt(index); };
  text(0, "RIFF"); view.setUint32(4, HEADER_BYTES - 8 + dataBytes, true); text(8, "WAVE");
  text(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, count, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * count * BYTES_PER_SAMPLE, true);
  view.setUint16(32, count * BYTES_PER_SAMPLE, true); view.setUint16(34, BYTES_PER_SAMPLE * 8, true);
  text(36, "data"); view.setUint32(40, dataBytes, true);
  let offset = HEADER_BYTES;
  for (let frame = 0; frame < frames; frame++) {
    for (let channel = 0; channel < count; channel++) {
      const noise = dither ? random() - random() : 0;
      const value = Math.round(channels[channel][frame] * INT16_MAX + noise);
      view.setInt16(offset, Math.max(-INT16_MAX - 1, Math.min(INT16_MAX, value)), true);
      offset += BYTES_PER_SAMPLE;
    }
  }
  return bytes;
}

/**
 * Pure function. Read back a 16-bit PCM WAV made by encodeWav (for tests): {sampleRate, channels: Float32Array[]}.
 *
 * @param {Uint8Array} bytes
 * @returns {{sampleRate: number, channels: Float32Array[]}}
 * @example decodeWav(encodeWav([Float32Array.of(0.5)], 44100)).channels[0][0]  // ≈ 0.5
 */
export function decodeWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(22, true), sampleRate = view.getUint32(24, true);
  const frames = view.getUint32(40, true) / (count * BYTES_PER_SAMPLE);
  const channels = Array.from({length: count}, () => new Float32Array(frames));
  for (let frame = 0; frame < frames; frame++) {
    for (let channel = 0; channel < count; channel++) channels[channel][frame] = view.getInt16(HEADER_BYTES + (frame * count + channel) * BYTES_PER_SAMPLE, true) / INT16_MAX;
  }
  return {sampleRate, channels};
}

/**
 * Near-pure function (the dither reads Math.random). WAV Blob of an AudioBuffer (16-bit PCM, TPDF dither).
 *
 * @param {AudioBuffer} buffer
 * @returns {Blob}
 * @example audioBufferToWav(rendered).type  // "audio/wav"
 */
export function audioBufferToWav(buffer) {
  const channels = Array.from({length: buffer.numberOfChannels}, (_, index) => buffer.getChannelData(index));
  return new Blob([encodeWav(channels, buffer.sampleRate, {dither: true})], {type: "audio/wav"});
}
