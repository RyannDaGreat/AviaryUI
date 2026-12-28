/** Pure helpers for the Serial Monitor and Serial Plotter. */

/**
 * Pure function. Parses one line printed by a sketch into plot samples, like a serial plotter: numbers separated by
 * commas, spaces or tabs, each optionally labelled `name:value`. Unlabelled values are called "Value 1", "Value 2"...
 * A line with no number gives [].
 *
 * @param {string} line
 * @returns {{label: string, value: number}[]}
 *
 * @example parsePlotLine("512,3.5") // [{label: "Value 1", value: 512}, {label: "Value 2", value: 3.5}]
 * @example parsePlotLine("temp:21.5 hum:40") // [{label: "temp", value: 21.5}, {label: "hum", value: 40}]
 * @example parsePlotLine("hello") // []
 */
export function parsePlotLine(line) {
  const samples = [];
  line.trim().split(/[\s,]+/).filter(Boolean).forEach((token, index) => {
    const colon = token.lastIndexOf(":");
    const label = colon > 0 ? token.slice(0, colon) : `Value ${index + 1}`;
    const text = colon > 0 ? token.slice(colon + 1) : token;
    if (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(text)) samples.push({label, value: Number(text)});
  });
  return samples;
}

/**
 * Pure function. Appends decoded text to a list of finished lines and a partial last line.
 *
 * @param {{lines: string[], partial: string}} buffer
 * @param {string} text - newly received text
 * @returns {{lines: string[], partial: string, finished: string[]}} `finished` = the lines completed by this text
 *
 * A CR at the very end waits in `partial`: the LF that completes CR LF may arrive in the next call (one byte at a time).
 * @example appendText({lines: [], partial: "ab"}, "c\nde") // {lines: ["abc"], partial: "de", finished: ["abc"]}
 * @example appendText({lines: [], partial: "ab\r"}, "\n") // {lines: ["ab"], partial: "", finished: ["ab"]}
 */
export function appendText(buffer, text) {
  const parts = (buffer.partial + text).split(/\r\n|\n|\r(?!$)/);
  const partial = parts.pop();
  return {lines: [...buffer.lines, ...parts], partial, finished: parts};
}

/** Line endings the monitor can append to what the user sends. */
export const LINE_ENDINGS = [
  {value: "none", label: "No line ending", text: ""},
  {value: "nl", label: "Newline", text: "\n"},
  {value: "cr", label: "Carriage return", text: "\r"},
  {value: "both", label: "Both NL & CR", text: "\r\n"},
];

/** Baud rates offered by the monitor (the Serial.begin values sketches commonly use). */
export const BAUD_RATES = [300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 74880, 115200, 230400, 250000, 500000, 1000000, 2000000];

/** Series colours for the plotter, in order of first appearance. */
export const PLOT_COLORS = ["#4f9ad6", "#e0a620", "#3d9a5b", "#d94141", "#8a52c8", "#e07a2c", "#2fb3b3", "#d65fa0"];
/** A series named after a colour is drawn in that colour, so "red:120" is not a blue line. */
const NAMED_PLOT_COLORS = {red: "#d94141", green: "#3d9a5b", blue: "#4f9ad6", yellow: "#e0a620", orange: "#e07a2c", purple: "#8a52c8", cyan: "#2fb3b3", pink: "#d65fa0"};

/**
 * Pure function. The drawing colour of a plotted series.
 *
 * @param {string} label - series name
 * @param {number} index - order of first appearance
 * @returns {string} CSS colour
 *
 * @example seriesColor("red", 0) // "#d94141"
 * @example seriesColor("temperature", 1) // "#e0a620"
 */
export const seriesColor = (label, index) => NAMED_PLOT_COLORS[label.toLowerCase()] ?? PLOT_COLORS[index % PLOT_COLORS.length];

/**
 * Pure function. Round-number gridline values inside a range, about `target` of them.
 *
 * @param {number} lo - lowest value shown
 * @param {number} hi - highest value shown
 * @param {number} target - wanted number of lines
 * @returns {{ticks: number[], step: number}}
 *
 * @example niceTicks(-16.3, 237, 5) // {ticks: [0, 100, 200], step: 100}
 * @example niceTicks(0, 1, 5) // {ticks: [0, 0.2, 0.4, 0.6, 0.8, 1], step: 0.2}
 */
export function niceTicks(lo, hi, target) {
  const raw = ((hi - lo) || 1) / target;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / magnitude;
  const step = (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * magnitude;
  const first = Math.ceil(lo / step - 1e-9);
  const count = Math.floor(hi / step + 1e-9) - first + 1;
  return {ticks: Array.from({length: Math.max(count, 0)}, (_, i) => +((first + i) * step).toPrecision(12)), step};
}
