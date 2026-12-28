import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WHISPER_SAMPLE_RATE, downmix, bucketMinMax, mergeLevel, buildPeakPyramid, peaksForRange,
  frameRms, dbToAmplitude, splitAtSilences, encodeWav,
} from './audio.js';

const SR = WHISPER_SAMPLE_RATE;
const TONE_HZ = 440;
const TONE_AMPLITUDE = 0.5;

/**
 * Pure function. Concatenates segments of tone (`true`) and digital silence (`false`).
 *
 * @param {[boolean, number][]} segments - [isTone, seconds] pairs
 * @returns {Float32Array} Mono samples at 16 kHz
 *
 * @example bursts([[true, 1], [false, 0.5]]).length // 24000
 */
function bursts(segments) {
  const total = segments.reduce((n, [, seconds]) => n + Math.round(seconds * SR), 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const [isTone, seconds] of segments) {
    const n = Math.round(seconds * SR);
    if (isTone) for (let i = 0; i < n; i++) out[offset + i] = TONE_AMPLITUDE * Math.sin((2 * Math.PI * TONE_HZ * i) / SR);
    offset += n;
  }
  return out;
}

/**
 * Pure function. Seeded pseudo-random signal in [-1, 1] (mulberry32), for brute-force comparisons.
 *
 * @param {number} n - Number of samples
 * @param {number} seed - Integer seed
 * @returns {Float32Array}
 *
 * @example randomSignal(3, 1).length // 3
 */
function randomSignal(n, seed) {
  const out = new Float32Array(n);
  let a = seed;
  for (let i = 0; i < n; i++) {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    out[i] = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  }
  return out;
}

/** Pure function. Brute-force [min, max] of samples[start, end). @example minMax([3, -1, 2], 0, 3) // [-1, 3] */
const minMax = (samples, start, end) => {
  const slice = Array.from(samples.subarray(start, end));
  return [Math.min(...slice), Math.max(...slice)];
};

test('downmix averages channels', () => {
  assert.deepEqual(downmix([new Float32Array([1, 0.5]), new Float32Array([0, -0.5])]), new Float32Array([0.5, 0]));
  assert.deepEqual(downmix([new Float32Array([0.25, -1])]), new Float32Array([0.25, -1]));
});

test('bucketMinMax and mergeLevel match docstring examples', () => {
  const s = new Float32Array([0.1, -0.4, 0.3, 0.9, -0.2]);
  assert.deepEqual(bucketMinMax(s, 2), new Float32Array([-0.4, 0.1, 0.3, 0.9, -0.2, -0.2]));
  assert.deepEqual(mergeLevel(bucketMinMax(s, 2)), new Float32Array([-0.4, 0.9, -0.2, -0.2]));
});

test('buildPeakPyramid levels halve until fewer than 2 buckets and match brute force', () => {
  const samples = randomSignal(10000, 7);
  const { baseBucket, levels } = buildPeakPyramid(samples, 64);
  assert.equal(baseBucket, 64);
  assert.deepEqual(levels.map((l) => l.length / 2), [157, 79, 40, 20, 10, 5, 3, 2, 1]);
  levels.forEach((level, k) => {
    const size = 64 * 2 ** k;
    for (let b = 0; b < level.length / 2; b++) {
      assert.deepEqual([level[2 * b], level[2 * b + 1]], minMax(samples, b * size, Math.min(samples.length, (b + 1) * size)));
    }
  });
  assert.deepEqual(buildPeakPyramid(new Float32Array(0)).levels, [new Float32Array(0)]);
});

test('peaksForRange matches brute-force min/max for aligned columns at every zoom', () => {
  const samples = randomSignal(50000, 3);
  const pyramid = buildPeakPyramid(samples, 64);
  for (const samplesPerColumn of [64, 128, 256, 1024, 65536]) {
    for (const start of [0, 5 * samplesPerColumn]) {
      const columns = 20;
      const peaks = peaksForRange(pyramid, start, start + columns * samplesPerColumn, columns);
      for (let c = 0; c < columns; c++) {
        const from = start + c * samplesPerColumn;
        const expected = from >= samples.length ? [0, 0] : minMax(samples, from, Math.min(samples.length, from + samplesPerColumn));
        assert.deepEqual([peaks[2 * c], peaks[2 * c + 1]], expected, `spc ${samplesPerColumn} start ${start} column ${c}`);
      }
    }
  }
});

test('peaksForRange columns not aligned to buckets cover at least their own samples', () => {
  const samples = randomSignal(50000, 5);
  const peaks = peaksForRange(buildPeakPyramid(samples, 64), 100, 100 + 30 * 191.5, 30);
  for (let c = 0; c < 30; c++) {
    const from = Math.floor(100 + c * 191.5);
    const [min, max] = minMax(samples, from, Math.ceil(100 + (c + 1) * 191.5));
    assert.ok(peaks[2 * c] <= min && peaks[2 * c + 1] >= max, `column ${c}`);
  }
});

test('peaksForRange zeros columns before and after the audio and handles zoom past one bucket', () => {
  const pyramid = buildPeakPyramid(new Float32Array([0.1, -0.4, 0.3, 0.9, -0.2]), 2);
  assert.deepEqual(peaksForRange(pyramid, 0, 8, 2), new Float32Array([-0.4, 0.9, -0.2, -0.2]));
  assert.deepEqual(peaksForRange(pyramid, 4, 8, 2), new Float32Array([-0.2, -0.2, 0, 0]));
  assert.deepEqual(peaksForRange(pyramid, -4, 4, 2), new Float32Array([0, 0, -0.4, 0.9]));
  // Zoomed in to half a sample per column: each column shows the bucket it falls in.
  assert.deepEqual(peaksForRange(pyramid, 0, 2, 4), new Float32Array([-0.4, 0.1, -0.4, 0.1, -0.4, 0.1, -0.4, 0.1]));
});

test('frameRms and dbToAmplitude', () => {
  assert.deepEqual(frameRms(new Float32Array([1, -1, 0.5, 0.5, 0]), 2), new Float32Array([1, 0.5, 0]));
  assert.ok(Math.abs(dbToAmplitude(-20) - 0.1) < 1e-12);
});

test('splitAtSilences: short input is one chunk', () => {
  assert.deepEqual(splitAtSilences(bursts([[true, 5]]), SR), [{ start: 0, end: 5 * SR, silent: false }]);
  assert.deepEqual(splitAtSilences(new Float32Array(0), SR), []);
});

test('splitAtSilences: cuts land in the middle of silences, chunks cover input, respect max length', () => {
  assert.deepEqual(splitAtSilences(bursts([[true, 10], [false, 2], [true, 20]]), SR), [
    { start: 0, end: 176000, silent: false },
    { start: 176000, end: 512000, silent: false },
  ]);

  const long = bursts([[true, 9], [false, 1], [true, 15], [false, 1.5], [true, 20], [false, 1], [true, 12]]);
  const gaps = [[9, 10], [25, 26.5], [46.5, 47.5]].map(([a, b]) => [a * SR, b * SR]);
  const parts = splitAtSilences(long, SR);
  assert.equal(parts[0].start, 0);
  assert.equal(parts.at(-1).end, long.length);
  parts.forEach((p, i) => {
    if (i > 0) assert.equal(p.start, parts[i - 1].end);
    assert.ok(p.end - p.start <= 28 * SR, `chunk ${i} too long`);
    assert.equal(p.silent, false);
  });
  for (const p of parts.slice(0, -1)) assert.ok(gaps.some(([a, b]) => p.end > a && p.end < b), `cut ${p.end / SR} s not in a gap`);
});

test('splitAtSilences: marks silent chunks and respects options', () => {
  const signal = bursts([[true, 5], [false, 40]]);
  const parts = splitAtSilences(signal, SR);
  assert.equal(parts.length, 2);
  assert.equal(parts[0].silent, false);
  assert.equal(parts[1].silent, true);

  const quiet = bursts([[true, 3]]).map((s) => s * dbToAmplitude(-50)); // tone at about -56 dBFS RMS
  assert.equal(splitAtSilences(quiet, SR)[0].silent, true);
  assert.equal(splitAtSilences(quiet, SR, { silenceDb: -70 })[0].silent, false);

  const custom = splitAtSilences(bursts([[true, 3], [false, 0.5], [true, 3]]), SR, { maxChunk: 4, minChunk: 1 });
  assert.equal(custom.length, 2);
  assert.ok(custom[0].end > 3 * SR && custom[0].end < 3.5 * SR);
  assert.throws(() => splitAtSilences(signal, SR, { maxChunk: 5, minChunk: 5 }), /minChunk/);
});

test('encodeWav writes a valid 16-bit PCM mono header and clamped samples', () => {
  const wav = encodeWav(new Float32Array([0, 1, -1, 2, -2, 0.5]), SR);
  const view = new DataView(wav);
  const ascii = (offset, n) => String.fromCharCode(...new Uint8Array(wav, offset, n));
  assert.equal(wav.byteLength, 44 + 12);
  assert.equal(ascii(0, 4), 'RIFF');
  assert.equal(view.getUint32(4, true), 36 + 12);
  assert.equal(ascii(8, 4), 'WAVE');
  assert.equal(ascii(12, 4), 'fmt ');
  assert.equal(view.getUint32(16, true), 16);
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), SR);
  assert.equal(view.getUint32(28, true), SR * 2);
  assert.equal(view.getUint16(32, true), 2);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(ascii(36, 4), 'data');
  assert.equal(view.getUint32(40, true), 12);
  const pcm = Array.from({ length: 6 }, (_, i) => view.getInt16(44 + 2 * i, true));
  assert.deepEqual(pcm, [0, 32767, -32768, 32767, -32768, 16383]);
});
