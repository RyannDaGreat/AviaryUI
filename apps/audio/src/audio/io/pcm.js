/**
 * Shared helpers for float <-> integer PCM and channel validation, used by the WAV, FLAC and MP3 encoders.
 */

/**
 * Pure function. Checks that channels is a non-empty array of equal-length Float32Arrays; throws a clear Error if not.
 *
 * @param {Float32Array[]} channels [C][N]
 * @param {string} who  Name of the caller, for the error message
 * @returns {number} N, the frame count
 *
 * @example
 * checkChannels([new Float32Array(4), new Float32Array(4)], 'encodeWav') // 4
 * checkChannels([], 'encodeWav') // throws Error('encodeWav: no channels')
 */
export function checkChannels(channels, who) {
  if (!Array.isArray(channels) || channels.length === 0) throw new Error(`${who}: no channels`);
  const length = channels[0].length;
  for (const [c, channel] of channels.entries()) {
    if (!(channel instanceof Float32Array)) throw new Error(`${who}: channel ${c} is not a Float32Array`);
    if (channel.length !== length) throw new Error(`${who}: channel ${c} has ${channel.length} samples, channel 0 has ${length}`);
  }
  return length;
}

/**
 * Pure function without dither; near-pure with dither (reads Math.random). Converts float samples to signed
 * integers of the given bit depth: round(x * 2^(bits-1)), clamped to [-2^(bits-1), 2^(bits-1) - 1].
 *
 * Scaling by 2^(bits-1) (not 2^(bits-1) - 1) makes decode -> encode bit exact: a decoder that maps v to v / 2^(bits-1)
 * gives back exactly v here. The cost is that +1.0 clips to max by one LSB, which is inaudible.
 *
 * TPDF dither adds the sum of two independent uniform values in [-0.5, 0.5) LSB (triangular, +-1 LSB peak) before
 * rounding. It turns quantization distortion into a flat, signal-independent noise floor. It breaks bit exactness.
 *
 * @param {Float32Array[]} channels [C][N] floats, nominal range -1..1
 * @param {number} bits  Target bit depth, 8..32
 * @param {boolean} [dither]  Add TPDF dither
 * @returns {Int32Array[]} [C][N] integers in the bits-wide signed range
 *
 * @example
 * floatToInt([new Float32Array([0, 0.5, -1, 1, 2])], 16) // [Int32Array [0, 16384, -32768, 32767, 32767]]
 * floatToInt([new Float32Array([0.25])], 24)             // [Int32Array [2097152]]
 */
export function floatToInt(channels, bits, dither = false) {
  const scale = 2 ** (bits - 1);
  const max = scale - 1;
  const min = -scale;
  return channels.map((channel) => {
    const out = new Int32Array(channel.length);
    for (let i = 0; i < channel.length; i++) {
      const noise = dither ? Math.random() + Math.random() - 1 : 0;
      const v = Math.round(channel[i] * scale + noise);
      out[i] = v > max ? max : v < min ? min : v;
    }
    return out;
  });
}

/**
 * Pure function. Converts signed integers of the given bit depth back to floats: v / 2^(bits-1).
 *
 * @param {Int32Array[]} channels [C][N]
 * @param {number} bits
 * @returns {Float32Array[]} [C][N]
 *
 * @example
 * intToFloat([Int32Array.of(16384, -32768)], 16) // [Float32Array [0.5, -1]]
 */
export function intToFloat(channels, bits) {
  const scale = 2 ** (bits - 1);
  return channels.map((channel) => Float32Array.from(channel, (v) => v / scale));
}

/**
 * Pure function. Joins byte arrays into one.
 *
 * @param {Uint8Array[]} parts
 * @returns {Uint8Array}
 *
 * @example
 * concatBytes([Uint8Array.of(1, 2), Uint8Array.of(3)]) // Uint8Array [1, 2, 3]
 */
export function concatBytes(parts) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
