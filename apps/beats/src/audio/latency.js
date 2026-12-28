/**
 * Processing delays of Web Audio nodes that the mixer has to know about, measured in Chromium (agents/.scratchpad/beats/audio/latency_probe.cjs):
 * a DynamicsCompressorNode delays its signal by a 6 ms lookahead; an oversampling WaveShaperNode by a fixed number of
 * frames. The mixer lines tracks up with delay nodes (like a plugin delay compensation) and tells the clicks, the
 * playhead and the offline render how late everything is.
 */

/** DynamicsCompressorNode lookahead (Chromium: 6 ms, rounded down to whole frames). */
const COMPRESSOR_LOOKAHEAD_SECONDS = 0.006;
/** WaveShaperNode delay in frames by oversample setting. */
const OVERSAMPLE_FRAMES = {none: 0, "2x": 128, "4x": 192};

/**
 * Pure function. Delay of a DynamicsCompressorNode in seconds.
 *
 * @param {number} sampleRate
 * @returns {number}
 * @example compressorLatency(48000)  // 0.006
 */
export function compressorLatency(sampleRate) {
  return Math.floor(COMPRESSOR_LOOKAHEAD_SECONDS * sampleRate) / sampleRate;
}

/**
 * Pure function. Delay of an oversampling WaveShaperNode in seconds.
 *
 * @param {"none"|"2x"|"4x"} oversample
 * @param {number} sampleRate
 * @returns {number}
 * @example oversampleLatency("4x", 48000)  // 0.004
 * @example oversampleLatency("none", 48000)  // 0
 */
export function oversampleLatency(oversample, sampleRate) {
  return OVERSAMPLE_FRAMES[oversample] / sampleRate;
}
