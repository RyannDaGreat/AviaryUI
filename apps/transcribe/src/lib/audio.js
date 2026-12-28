// Audio helpers for Penguin Transcribe: decoding, waveform peaks, chunking for Whisper, WAV export.

/** Whisper models are trained on 16 kHz mono audio; every sample fed to them must be at this rate. */
export const WHISPER_SAMPLE_RATE = 16000;

// Web Audio resamples every decoded file to its context's rate and never exposes the file's own rate.
// 48 kHz is the most common rate for video and above anything speech needs, so this first step loses nothing.
const DECODE_SAMPLE_RATE = 48000;

// Silence detection works on 20 ms frames: short enough to find the gap between words, long enough to be stable.
const SILENCE_FRAME_SECONDS = 0.02;

// 16-bit PCM WAV layout (RIFF spec).
const WAV_HEADER_BYTES = 44;
const WAV_BITS_PER_SAMPLE = 16;
const WAV_BYTES_PER_SAMPLE = WAV_BITS_PER_SAMPLE / 8;
const WAV_FMT_CHUNK_BYTES = 16; // size of the PCM "fmt " chunk body
const WAV_FORMAT_PCM = 1;
const INT16_NEGATIVE_SCALE = 0x8000; // -1.0 maps to -32768
const INT16_POSITIVE_SCALE = 0x7fff; // +1.0 maps to  32767

/**
 * Pure function. Averages C channels into one mono channel.
 *
 * Shapes: Float32Array[] (C arrays of [N]) -> Float32Array [N]
 *
 * @param {Float32Array[]} channels - One array per channel, all the same length
 * @returns {Float32Array} The per-sample mean of all channels
 *
 * @example downmix([new Float32Array([1, 0.5]), new Float32Array([0, -0.5])]) // Float32Array [0.5, 0]
 */
export function downmix(channels) {
  const length = channels[0].length;
  const mono = new Float32Array(length);
  for (const channel of channels) {
    for (let i = 0; i < length; i++) mono[i] += channel[i];
  }
  for (let i = 0; i < length; i++) mono[i] /= channels.length;
  return mono;
}

/**
 * Command (untested: needs a browser). Decodes any audio or video file's bytes and resamples them to 16 kHz mono.
 * Mutates: detaches `arrayBuffer` (decodeAudioData takes ownership of it).
 *
 * Shapes: ArrayBuffer (encoded file) -> Float32Array [ceil(duration * 16000)] mono samples at 16 kHz
 *
 * @param {ArrayBuffer} arrayBuffer - Encoded file bytes (mp3, wav, m4a, mp4, webm, ...)
 * @returns {Promise<{samples: Float32Array, sampleRate: number, duration: number, originalSampleRate: number, channels: number}>}
 *   `originalSampleRate` is the rate the browser decoded at (Web Audio hides the file's own rate).
 * @throws {Error} "This file has no audio track the browser can decode", with the browser's error as `cause`
 */
export async function decodeToMono16k(arrayBuffer) {
  const decodeContext = new OfflineAudioContext(1, 1, DECODE_SAMPLE_RATE);
  let decoded;
  try {
    decoded = await decodeContext.decodeAudioData(arrayBuffer);
  } catch (cause) {
    throw new Error('This file has no audio track the browser can decode', { cause });
  }
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, c) => decoded.getChannelData(c));
  const mono = decodeContext.createBuffer(1, decoded.length, decoded.sampleRate);
  mono.copyToChannel(downmix(channels), 0);

  // OfflineAudioContext rejects a length of 0, so even an empty file renders one sample.
  const length = Math.max(1, Math.ceil(decoded.duration * WHISPER_SAMPLE_RATE));
  const resampleContext = new OfflineAudioContext(1, length, WHISPER_SAMPLE_RATE);
  const source = resampleContext.createBufferSource();
  source.buffer = mono;
  source.connect(resampleContext.destination);
  source.start();
  const rendered = await resampleContext.startRendering();
  return {
    samples: rendered.getChannelData(0),
    sampleRate: WHISPER_SAMPLE_RATE,
    duration: decoded.duration,
    originalSampleRate: decoded.sampleRate,
    channels: decoded.numberOfChannels,
  };
}

/**
 * Pure function. Min and max of each consecutive bucket of `bucketSize` samples (last bucket may be short).
 *
 * Shapes: Float32Array [N] -> Float32Array [2 * ceil(N / bucketSize)] (min, max) pairs
 *
 * @param {Float32Array} samples - Mono samples
 * @param {number} bucketSize - Samples per bucket
 * @returns {Float32Array}
 *
 * @example bucketMinMax(new Float32Array([0.1, -0.4, 0.3, 0.9, -0.2]), 2) // Float32Array [-0.4, 0.1, 0.3, 0.9, -0.2, -0.2]
 */
export function bucketMinMax(samples, bucketSize) {
  const buckets = Math.ceil(samples.length / bucketSize);
  const pairs = new Float32Array(2 * buckets);
  for (let b = 0; b < buckets; b++) {
    let min = Infinity, max = -Infinity;
    const end = Math.min(samples.length, (b + 1) * bucketSize);
    for (let i = b * bucketSize; i < end; i++) {
      if (samples[i] < min) min = samples[i];
      if (samples[i] > max) max = samples[i];
    }
    pairs[2 * b] = min;
    pairs[2 * b + 1] = max;
  }
  return pairs;
}

/**
 * Pure function. Halves the resolution of a (min, max) level by merging neighbouring bucket pairs.
 *
 * Shapes: Float32Array [2*B] (min, max) pairs -> Float32Array [2*ceil(B/2)] (min, max) pairs
 *
 * @param {Float32Array} level - (min, max) pairs
 * @returns {Float32Array}
 *
 * @example mergeLevel(new Float32Array([-0.4, 0.1, 0.3, 0.9, -0.2, -0.2])) // Float32Array [-0.4, 0.9, -0.2, -0.2]
 */
export function mergeLevel(level) {
  const buckets = level.length / 2;
  const merged = new Float32Array(2 * Math.ceil(buckets / 2));
  for (let b = 0; b < buckets; b += 2) {
    const hasPartner = b + 1 < buckets;
    merged[b] = hasPartner ? Math.min(level[2 * b], level[2 * b + 2]) : level[2 * b];
    merged[b + 1] = hasPartner ? Math.max(level[2 * b + 1], level[2 * b + 3]) : level[2 * b + 1];
  }
  return merged;
}

/**
 * Pure function. Builds a min/max pyramid for drawing a zoomable waveform fast.
 * Level 0 has one (min, max) pair per `baseBucket` samples; level k has buckets of baseBucket * 2^k samples.
 * The last level has fewer than 2 buckets.
 *
 * Shapes: Float32Array [N] -> levels[k]: Float32Array [2 * ceil(N / (baseBucket * 2^k))] (min, max) pairs
 *
 * @param {Float32Array} samples - Mono samples
 * @param {number} [baseBucket=64] - Samples per level-0 bucket
 * @returns {{baseBucket: number, levels: Float32Array[]}}
 *
 * @example buildPeakPyramid(new Float32Array([0.1, -0.4, 0.3, 0.9, -0.2]), 2).levels
 * // [Float32Array [-0.4, 0.1, 0.3, 0.9, -0.2, -0.2], Float32Array [-0.4, 0.9, -0.2, -0.2], Float32Array [-0.4, 0.9]]
 */
export function buildPeakPyramid(samples, baseBucket = 64) {
  const levels = [bucketMinMax(samples, baseBucket)];
  while (levels.at(-1).length / 2 >= 2) levels.push(mergeLevel(levels.at(-1)));
  return { baseBucket, levels };
}

/**
 * Pure function. (min, max) per pixel column for the sample range [startSample, endSample).
 * Uses the coarsest pyramid level that still has at least one bucket per column (level 0 when zoomed in
 * further), and merges all buckets each column touches. Columns outside the audio get (0, 0).
 *
 * Shapes: pyramid of N samples -> Float32Array [2 * columns] (min, max) pairs
 *
 * @param {{baseBucket: number, levels: Float32Array[]}} pyramid - From buildPeakPyramid
 * @param {number} startSample - First sample of the view (may be negative or fractional)
 * @param {number} endSample - Sample just past the view
 * @param {number} columns - Pixel columns to fill
 * @returns {Float32Array}
 *
 * @example
 * const pyramid = buildPeakPyramid(new Float32Array([0.1, -0.4, 0.3, 0.9, -0.2]), 2);
 * peaksForRange(pyramid, 0, 8, 2) // Float32Array [-0.4, 0.9, -0.2, -0.2]  (level 1: 4 samples per column)
 * peaksForRange(pyramid, 4, 8, 2) // Float32Array [-0.2, -0.2, 0, 0]       (second column is past the end)
 */
export function peaksForRange(pyramid, startSample, endSample, columns) {
  const samplesPerColumn = (endSample - startSample) / columns;
  let levelIndex = 0;
  while (levelIndex + 1 < pyramid.levels.length && pyramid.baseBucket * 2 ** (levelIndex + 1) <= samplesPerColumn) levelIndex++;
  const level = pyramid.levels[levelIndex];
  const bucketSize = pyramid.baseBucket * 2 ** levelIndex;
  const bucketCount = level.length / 2;

  const peaks = new Float32Array(2 * columns);
  for (let c = 0; c < columns; c++) {
    const columnStart = startSample + c * samplesPerColumn;
    const first = Math.max(0, Math.floor(columnStart / bucketSize));
    const last = Math.min(bucketCount, Math.max(first + 1, Math.ceil((columnStart + samplesPerColumn) / bucketSize)));
    if (columnStart + samplesPerColumn <= 0 || first >= last) continue; // outside the audio: stays (0, 0)
    let min = Infinity, max = -Infinity;
    for (let b = first; b < last; b++) {
      if (level[2 * b] < min) min = level[2 * b];
      if (level[2 * b + 1] > max) max = level[2 * b + 1];
    }
    peaks[2 * c] = min;
    peaks[2 * c + 1] = max;
  }
  return peaks;
}

/**
 * Pure function. Root-mean-square of each consecutive frame (the last frame may be short).
 *
 * Shapes: Float32Array [N] -> Float32Array [ceil(N / frameSize)]
 *
 * @param {Float32Array} samples - Mono samples
 * @param {number} frameSize - Samples per frame
 * @returns {Float32Array}
 *
 * @example frameRms(new Float32Array([1, -1, 0.5, 0.5, 0]), 2) // Float32Array [1, 0.5, 0]
 */
export function frameRms(samples, frameSize) {
  const frames = Math.ceil(samples.length / frameSize);
  const rms = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const start = f * frameSize;
    const end = Math.min(samples.length, start + frameSize);
    let sumSquares = 0;
    for (let i = start; i < end; i++) sumSquares += samples[i] * samples[i];
    rms[f] = Math.sqrt(sumSquares / (end - start));
  }
  return rms;
}

/**
 * Pure function. Converts decibels relative to full scale into a linear amplitude.
 *
 * @param {number} db - Level in dBFS
 * @returns {number}
 *
 * @example dbToAmplitude(-20) // 0.1
 */
export function dbToAmplitude(db) {
  return 10 ** (db / 20);
}

/**
 * Pure function. Splits audio into contiguous chunks short enough for Whisper's 30 s window,
 * cutting in the middle of the quietest run of 20 ms frames between minChunk and maxChunk seconds after each
 * chunk start. The last chunk takes the remainder. A chunk is `silent` when its loudest frame is below
 * silenceDb; the transcriber skips those, because Whisper hallucinates text on silence.
 *
 * Shapes: Float32Array [N] -> [{start, end, silent}] sample ranges covering [0, N)
 *
 * @param {Float32Array} samples - Mono samples
 * @param {number} sampleRate - Samples per second
 * @param {{maxChunk?: number, minChunk?: number, silenceDb?: number}} [options]
 *   maxChunk: longest chunk in seconds (default 28: Whisper's window is 30 s, minus margin);
 *   minChunk: shortest non-final chunk in seconds (default 8); silenceDb: silence threshold in dBFS (default -45)
 * @returns {{start: number, end: number, silent: boolean}[]}
 *
 * @example
 * // 10 s of tone, 2 s of silence, 20 s of tone, at 16 kHz:
 * splitAtSilences(signal, 16000)
 * // [{start: 0, end: 176000, silent: false}, {start: 176000, end: 512000, silent: false}]  (cut at 11 s, mid-gap)
 */
export function splitAtSilences(samples, sampleRate, { maxChunk = 28, minChunk = 8, silenceDb = -45 } = {}) {
  if (!(minChunk < maxChunk)) throw new Error(`minChunk (${minChunk} s) must be smaller than maxChunk (${maxChunk} s)`);
  const frameSize = Math.round(SILENCE_FRAME_SECONDS * sampleRate);
  const rms = frameRms(samples, frameSize);
  const maxSamples = Math.floor(maxChunk * sampleRate);
  const minSamples = Math.floor(minChunk * sampleRate);
  const threshold = dbToAmplitude(silenceDb);
  // Each cut lands up to 1.5 frames before start + maxChunk; below 2 frames a chunk could make no progress.
  if (maxSamples < 2 * frameSize) throw new Error(`maxChunk (${maxChunk} s) must be at least 2 frames of ${SILENCE_FRAME_SECONDS} s`);

  const cuts = [0];
  while (samples.length - cuts.at(-1) > maxSamples) {
    const start = cuts.at(-1);
    const firstFrame = Math.ceil((start + minSamples) / frameSize);
    const lastFrame = Math.floor((start + maxSamples - frameSize) / frameSize);
    let quietest = lastFrame;
    for (let f = lastFrame; f >= firstFrame; f--) if (rms[f] < rms[quietest]) quietest = f;
    let runStart = quietest; // cut in the middle of a run of equally quiet frames (e.g. digital silence)
    while (runStart - 1 >= firstFrame && rms[runStart - 1] === rms[quietest]) runStart--;
    cuts.push(Math.floor(((runStart + quietest + 1) * frameSize) / 2));
  }
  cuts.push(samples.length);

  const chunks = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [start, end] = [cuts[i], cuts[i + 1]];
    if (end > start) chunks.push({ start, end, silent: frameRms(samples.subarray(start, end), frameSize).reduce((a, b) => Math.max(a, b), 0) < threshold });
  }
  return chunks;
}

/**
 * Pure function. Encodes mono samples as a 16-bit PCM WAV file; samples outside [-1, 1] are clamped.
 *
 * Shapes: Float32Array [N] -> ArrayBuffer [44 + 2N] bytes
 *
 * @param {Float32Array} samples - Mono samples in [-1, 1]
 * @param {number} sampleRate - Samples per second
 * @returns {ArrayBuffer}
 *
 * @example new Uint8Array(encodeWav(new Float32Array([0, 1, -1]), 16000)).slice(44) // Uint8Array [0, 0, 255, 127, 0, 128]
 */
export function encodeWav(samples, sampleRate) {
  const dataBytes = samples.length * WAV_BYTES_PER_SAMPLE;
  const buffer = new ArrayBuffer(WAV_HEADER_BYTES + dataBytes);
  const view = new DataView(buffer);
  const writeAscii = (offset, text) => [...text].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));

  writeAscii(0, 'RIFF');
  view.setUint32(4, WAV_HEADER_BYTES - 8 + dataBytes, true); // RIFF size excludes "RIFF" and itself
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, WAV_FMT_CHUNK_BYTES, true);
  view.setUint16(20, WAV_FORMAT_PCM, true);
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * WAV_BYTES_PER_SAMPLE, true); // byte rate
  view.setUint16(32, WAV_BYTES_PER_SAMPLE, true); // block align
  view.setUint16(34, WAV_BITS_PER_SAMPLE, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataBytes, true);

  samples.forEach((sample, i) => {
    const s = Math.max(-1, Math.min(1, sample));
    view.setInt16(WAV_HEADER_BYTES + i * WAV_BYTES_PER_SAMPLE, s < 0 ? s * INT16_NEGATIVE_SCALE : s * INT16_POSITIVE_SCALE, true);
  });
  return buffer;
}
