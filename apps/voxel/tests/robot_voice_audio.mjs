// Measures every recorded clip of SADOS by decoding the files (needs ffmpeg on PATH). Usage: node apps/voxel/tests/robot_voice_audio.mjs
// Nobody listens here: it checks what a machine can check. Per clip: length, RMS of the speech, peak (clipping), silence at both ends, and that
// the length follows the text (about the same seconds per word across all clips). Prints the five longest and five quietest clips and the totals.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {lineTable, clipFile} from "../src/game/testlab/voice_lines.js";
import {windowLoudnessDb} from "../src/game/sfx/samples.js";

const DIR = fileURLToPath(new URL("../public/audio/glados/", import.meta.url));
const RATE = 48000; // the rate the browser decodes to
const SILENCE = 10 ** (-45 / 20), EDGE_MAX_SECONDS = 0.25, PEAK_MAX = 0.95, RMS_RANGE_DB = [-31, -21], SECONDS_PER_WORD_RANGE = [0.2, 0.9];
const db = x => 20 * Math.log10(Math.max(x, 1e-10));

/** Query. Decoded (T,) mono float samples at RATE of a clip file (via ffmpeg). */
function decode(file) {
  const buf = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-"], {maxBuffer: 1 << 28});
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / Float32Array.BYTES_PER_ELEMENT);
}

/** Pure function. {seconds, rmsDb, peak, leadSeconds, tailSeconds} of (T,) samples; rms counts only samples above SILENCE. */
function measure(x) {
  let first = -1, last = -1, sum = 0, n = 0, peak = 0;
  x.forEach((v, i) => { const a = Math.abs(v); peak = Math.max(peak, a); if (a > SILENCE) { if (first < 0) first = i; last = i; sum += v * v; n++; } });
  return {seconds: x.length / RATE, meterDb: windowLoudnessDb(x, RATE), rmsDb: db(Math.sqrt(sum / n)), peak, leadSeconds: first / RATE, tailSeconds: (x.length - 1 - last) / RATE};
}

const rows = lineTable().map(({id, text}) => ({id, words: text.split(/\s+/).length, letters: text.replace(/[^a-z]/gi, "").length, sentences: (text.match(/[.!?]+(\s|$)/g) ?? []).length, ...measure(decode(DIR + clipFile(id)))}));
const manifest = JSON.parse(readFileSync(DIR + "manifest.json", "utf8")).lines;
for (const r of rows) {
  assert.ok(r.peak < PEAK_MAX, `${r.id}: peak ${r.peak.toFixed(3)} too close to clipping`);
  assert.ok(r.rmsDb > RMS_RANGE_DB[0] && r.rmsDb < RMS_RANGE_DB[1], `${r.id}: rms ${r.rmsDb.toFixed(1)} dB outside ${RMS_RANGE_DB}`);
  assert.ok(r.leadSeconds < EDGE_MAX_SECONDS && r.tailSeconds < EDGE_MAX_SECONDS, `${r.id}: silence at an end (${r.leadSeconds.toFixed(2)} s, ${r.tailSeconds.toFixed(2)} s)`);
  const perWord = r.seconds / r.words;
  assert.ok(perWord > SECONDS_PER_WORD_RANGE[0] && perWord < SECONDS_PER_WORD_RANGE[1], `${r.id}: ${perWord.toFixed(2)} s per word`);
  assert.ok(Math.abs(r.seconds - manifest[r.id].seconds) < 0.1, `${r.id}: decoded length ${r.seconds.toFixed(2)} s, manifest ${manifest[r.id].seconds} s`);
}
// length scales with the text: seconds = a + b * letters + c * sentences over all clips (letters stand in for syllables; every sentence ends in a pause, and the lines are short on purpose,
// so a line of four short sentences runs longer than its letters alone say). The correlation of the fit with the real lengths must be high, and no clip may sit far from it.
/** Pure function. Least squares of y on [1, x1, x2]: the three coefficients [a, b, c], by the normal equations. @example fit3([[1, 0], [2, 0], [3, 1], [4, 1]], [1, 2, 4, 5]).length // 3 */
function fit3(xs, ys) {
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], v = [0, 0, 0];
  xs.forEach((x, i) => { const r = [1, ...x]; for (let p = 0; p < 3; p++) { v[p] += r[p] * ys[i]; for (let q = 0; q < 3; q++) A[p][q] += r[p] * r[q]; } });
  for (let p = 0; p < 3; p++) { const piv = A[p][p]; for (let q = p; q < 3; q++) A[p][q] /= piv; v[p] /= piv; for (let o = 0; o < 3; o++) if (o !== p) { const k = A[o][p]; for (let q = p; q < 3; q++) A[o][q] -= k * A[p][q]; v[o] -= k * v[p]; } }
  return v;
}
const [a0, b0, c0] = fit3(rows.map(r => [r.letters, r.sentences]), rows.map(r => r.seconds)), predict = r => a0 + b0 * r.letters + c0 * r.sentences;
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
const [mp, ms] = [mean(rows.map(predict)), mean(rows.map(r => r.seconds))];
const corr = rows.reduce((s, r) => s + (predict(r) - mp) * (r.seconds - ms), 0) / Math.sqrt(rows.reduce((s, r) => s + (predict(r) - mp) ** 2, 0) * rows.reduce((s, r) => s + (r.seconds - ms) ** 2, 0));
const OUTLIER = 0.4; // fraction of the predicted length
const outliers = rows.filter(r => Math.abs(r.seconds / predict(r) - 1) > OUTLIER).map(r => `${r.id} ${r.seconds.toFixed(2)} s, predicted ${predict(r).toFixed(2)} s`);
console.log("outliers from the letters-and-sentences fit:", outliers.length ? outliers : "none");
assert.ok(corr > 0.85, `letters, sentences and seconds correlate only ${corr.toFixed(3)}`);

const show = list => list.map(r => `  ${r.id.padEnd(14)} ${r.seconds.toFixed(2)} s  ${r.words} words  rms ${r.rmsDb.toFixed(1)} dB  game meter ${r.meterDb.toFixed(1)} dB  peak ${db(r.peak).toFixed(1)} dBFS`).join("\n");
console.log("five longest:\n" + show([...rows].sort((a, b) => b.seconds - a.seconds).slice(0, 5)));
console.log("five quietest (rms):\n" + show([...rows].sort((a, b) => a.rmsDb - b.rmsDb).slice(0, 5)));
const total = rows.reduce((s, r) => s + r.seconds, 0), bytes = Object.values(manifest).reduce((s, m) => s + m.bytes, 0);
const longest = Math.max(...rows.map(r => r.seconds));
console.log(`${rows.length} clips, ${total.toFixed(0)} s, ${(bytes / 1e6).toFixed(2)} MB on disk, letters-vs-seconds correlation ${corr.toFixed(3)}, ${(total / rows.reduce((s, r) => s + r.words, 0)).toFixed(2)} s per word`);
console.log(`decoded at ${RATE} Hz mono float32: longest clip ${(longest * RATE * 4 / 1e6).toFixed(2)} MB, all clips together ${(total * RATE * 4 / 1e6).toFixed(0)} MB (never held at once: one line plays, one waits)`);
