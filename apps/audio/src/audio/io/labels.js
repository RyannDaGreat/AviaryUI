/**
 * Label import/export in Audacity's label-track text format: one label per line, "start\tend\ttext", times in seconds
 * with 6 decimals. Audacity also writes a second line "\\\tlowFreq\thighFreq" after spectral-selection labels; the
 * reader skips those.
 *
 * Six decimals (1 µs) is finer than one sample at any rate up to 500 kHz, so samples -> text -> samples is exact.
 */

const DECIMALS = 6; // Audacity writes and reads 6 decimals
const SPECTRAL_LINE_PREFIX = '\\'; // Audacity's frequency-range continuation line

/**
 * Pure function. Labels to Audacity label text. Tabs and line breaks in label text cannot be stored in this format
 * and are written as spaces.
 *
 * @param {import('../types.js').Label[]} labels
 * @param {number} sampleRate  Hz
 * @returns {string}  One line per label, ending with a newline ('' for no labels)
 *
 * @example
 * labelsToText([{id: 'a', start: 48000, end: 96000, text: 'Verse'}, {id: 'b', start: 24, end: 24, text: 'Click'}], 48000)
 * // '1.000000\t2.000000\tVerse\n0.000500\t0.000500\tClick\n'
 */
export function labelsToText(labels, sampleRate) {
  const seconds = (samples) => (samples / sampleRate).toFixed(DECIMALS);
  return labels.map((l) => `${seconds(l.start)}\t${seconds(l.end)}\t${l.text.replace(/[\t\r\n]+/g, ' ')}\n`).join('');
}

/**
 * Near-pure function (the default makeId reads Math.random). Parses Audacity label text into labels, rounding times
 * to the nearest sample. Accepts "start\tend\ttext", "start\tend" (empty text) and "start\ttext" (a point label);
 * skips blank lines and spectral "\\" lines; throws with the line number for a line whose start is not a number.
 *
 * @param {string} text
 * @param {number} sampleRate  Hz
 * @param {(index: number) => string} [makeId]  Id of the index-th label
 * @returns {import('../types.js').Label[]}
 *
 * @example
 * labelsFromText('1.000000\t2.000000\tVerse\n\\\t200.0\t4000.0\n0.5\tClick\n', 48000, (i) => 'L' + i)
 * // [{id: 'L0', start: 48000, end: 96000, text: 'Verse'}, {id: 'L1', start: 24000, end: 24000, text: 'Click'}]
 */
export function labelsFromText(text, sampleRate, makeId = randomLabelId) {
  const labels = [];
  for (const [lineIndex, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim() || line.startsWith(SPECTRAL_LINE_PREFIX)) continue;
    const fields = line.split('\t');
    const start = parseSeconds(fields[0]);
    if (start === null) throw new Error(`Label file line ${lineIndex + 1}: "${fields[0]}" is not a time in seconds`);
    const end = parseSeconds(fields[1]);
    const textFields = end === null ? fields.slice(1) : fields.slice(2);
    const toSamples = (s) => Math.round(s * sampleRate);
    labels.push({id: makeId(labels.length), start: toSamples(start), end: toSamples(end ?? start), text: textFields.join('\t')});
  }
  return labels;
}

/**
 * Pure function. A decimal number of seconds, or null when the field is missing or not a number.
 *
 * @param {string|undefined} field
 * @returns {number|null}
 *
 * @example
 * parseSeconds(' 1.5 ')  // 1.5
 * parseSeconds('Verse')  // null
 */
function parseSeconds(field) {
  if (field === undefined || !/^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(field)) return null;
  return Number(field);
}

/**
 * Near-pure function (reads Math.random). A random label id. Not crypto.randomUUID: that only exists in secure
 * contexts, and the app also runs over plain http.
 *
 * @returns {string}
 *
 * @example
 * randomLabelId() // 'label-k3j9x0qa'
 */
function randomLabelId() {
  return 'label-' + Math.random().toString(36).slice(2, 10);
}
