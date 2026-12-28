/**
 * Playlist maths: snapping, zoom, grid lines, ruler labels, painting runs and splitting. Everything here is pure and
 * works in ticks (time.js) and pixels; the components only draw and handle pointers.
 */
import {barTicks, beatTicks, STEP} from "../model/time.js";

/** The snap choices of the playlist bar: id, menu label. */
export const SNAPS = [
  {value: "bar", label: "1 bar"}, {value: "beat", label: "1 beat"}, {value: "half", label: "1/2 beat"}, {value: "step", label: "1 step"}, {value: "none", label: "None"},
];

/** Row height choices: id, menu label, fraction of one square. */
export const ROW_SCALES = [
  {value: 0.5, label: "Small"}, {value: 0.75, label: "Medium"}, {value: 1, label: "Large"},
];

/** Closest spacing between two grid lines or ruler labels, in pixels, before the grid thins out. */
export const MIN_LINE_GAP = 12;
/** Closest spacing between two bar numbers on the ruler, in pixels. */
export const MIN_LABEL_GAP = 44;
/** Zoom factor of one zoom button press or one wheel notch. */
export const ZOOM_STEP = 1.25;

/**
 * Pure function. The snap grid in ticks (0 = no snapping).
 *
 * Examples:
 *     >>> snapTicks("bar", {num: 4, den: 4})   // 384
 *     >>> snapTicks("beat", {num: 6, den: 8})  // 48
 *     >>> snapTicks("half", {num: 4, den: 4})  // 48
 *     >>> snapTicks("none", {num: 4, den: 4})  // 0
 */
export function snapTicks(snap, timeSig) {
  switch (snap) {
    case "bar": return barTicks(timeSig);
    case "beat": return beatTicks(timeSig);
    case "half": return beatTicks(timeSig) / 2;
    case "step": return STEP;
    case "none": return 0;
    default: throw new Error(`Unknown snap: ${snap}`);
  }
}

/**
 * Pure function. Pixels per tick that make `ticks` fill `width` pixels.
 *
 * Examples:
 *     >>> fitZoom(31104, 800)  // 0.0257… (81 bars of 384 ticks across 800 px)
 */
export function fitZoom(ticks, width) {
  return width / Math.max(ticks, 1);
}

/**
 * Pure function. New horizontal scroll after zooming by `factor` so the tick under the pointer stays under it
 * (scroll never goes before tick 0: there is nothing to draw there).
 *
 * Args:
 *     zoom (number): pixels per tick before; scroll (number): pixels hidden left of the view; pointerX (number): pointer x in the view; factor (number)
 *
 * Returns:
 *     {zoom, scroll}
 *
 * Examples:
 *     >>> zoomAbout(1, 100, 50, 2)   // {zoom: 2, scroll: 250}   (tick 150 stays at x = 50)
 *     >>> zoomAbout(1, 0, 0, 0.5)    // {zoom: 0.5, scroll: 0}
 */
export function zoomAbout(zoom, scroll, pointerX, factor) {
  const tick = (scroll + pointerX) / zoom, next = zoom * factor;
  return {zoom: next, scroll: Math.max(0, tick * next - pointerX)};
}

/**
 * Pure function. Grid lines between two ticks, thinned to what the zoom can show: steps, beats, bars, then groups of
 * bars. Each line says what it is so the canvas can draw bars strongest.
 *
 * Args:
 *     from (number), to (number): tick range; zoom (number): pixels per tick; timeSig ({num, den})
 *
 * Returns:
 *     [{tick, kind: "bar" | "beat" | "step"}]
 *
 * Examples:
 *     >>> gridLines(0, 768, 0.15, {num: 4, den: 4}).map(line => line.tick)  // [0, 96, 192, 288, 384, 480, 576, 672, 768]
 *     >>> gridLines(0, 768, 0.15, {num: 4, den: 4})[1].kind                  // "beat"
 *     >>> gridLines(0, 6144, 0.004, {num: 4, den: 4}).map(line => line.tick) // [0, 3072, 6144]  (a line per 8 bars)
 */
export function gridLines(from, to, zoom, timeSig) {
  const bar = barTicks(timeSig), beat = beatTicks(timeSig);
  let unit = STEP;
  if (STEP * zoom < MIN_LINE_GAP) unit = beat;
  if (unit === beat && beat * zoom < MIN_LINE_GAP) unit = bar;
  if (unit === bar) while (unit * zoom < MIN_LINE_GAP) unit *= 2;
  const lines = [];
  for (let tick = Math.max(0, Math.floor(from / unit)) * unit; tick <= to; tick += unit) {
    lines.push({tick, kind: tick % bar === 0 ? "bar" : tick % beat === 0 ? "beat" : "step"});
  }
  return lines;
}

/**
 * Pure function. Ruler labels between two ticks: the bar number (1-based) at the bars that are far enough apart.
 *
 * Returns:
 *     [{tick, text}]
 *
 * Examples:
 *     >>> rulerLabels(0, 1536, 0.2, {num: 4, den: 4}).map(label => label.text)  // ["1", "2", "3", "4", "5"]
 *     >>> rulerLabels(0, 30000, 0.01, {num: 4, den: 4}).slice(0, 3).map(label => label.text)  // ["1", "17", "33"]
 */
export function rulerLabels(from, to, zoom, timeSig) {
  const bar = barTicks(timeSig);
  let every = 1;
  while (every * bar * zoom < MIN_LABEL_GAP) every *= 2;
  const labels = [];
  for (let index = Math.max(0, Math.floor(from / bar / every)) * every; index * bar <= to; index += every) labels.push({tick: index * bar, text: String(index + 1)});
  return labels;
}

/**
 * Pure function. The start ticks of a run of copies painted by dragging: the first copy at `start`, more at multiples of
 * `length` towards the pointer, on either side.
 *
 * Examples:
 *     >>> paintStarts(384, 384, 1000, 0)   // [384, 768]
 *     >>> paintStarts(768, 384, 100, 0)    // [768, 384, 0]
 *     >>> paintStarts(0, 384, 10, 0)       // [0]
 */
export function paintStarts(start, length, pointerTick, minStart) {
  const starts = [], direction = pointerTick >= start ? 1 : -1;
  for (let tick = start; direction > 0 ? tick <= pointerTick : tick + length > pointerTick; tick += direction * length) {
    if (tick >= minStart) starts.push(tick);
  }
  return starts;
}

/**
 * Pure function. Split a clip at a tick inside it: the left part keeps the start, the right part starts at the tick and, for
 * a pattern clip, keeps its place in the repeating pattern (offset). Returns null when the tick is not inside the clip.
 *
 * Examples:
 *     >>> splitClip({start: 0, length: 768, type: "pattern", offset: 0}, 192)
 *     >>> // {left: {length: 192}, right: {start: 192, length: 576, offset: 192}}
 *     >>> splitClip({start: 0, length: 768}, 768)   // null
 */
export function splitClip(clip, tick) {
  if (tick <= clip.start || tick >= clip.start + clip.length) return null;
  const cut = tick - clip.start;
  return {left: {length: cut}, right: {start: tick, length: clip.length - cut, offset: (clip.offset ?? 0) + cut}};
}

/**
 * Pure function. Whether two rectangles {x, y, w, h} overlap (touching edges do not count).
 *
 * Examples:
 *     >>> rectsOverlap({x: 0, y: 0, w: 10, h: 10}, {x: 5, y: 5, w: 10, h: 10})  // true
 *     >>> rectsOverlap({x: 0, y: 0, w: 10, h: 10}, {x: 10, y: 0, w: 5, h: 5})    // false
 */
export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * Pure function. The rectangle between two corner points, whichever way it was dragged.
 *
 * Examples:
 *     >>> cornerRect({x: 10, y: 20}, {x: 4, y: 30})  // {x: 4, y: 20, w: 6, h: 10}
 */
export function cornerRect(a, b) {
  return {x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y)};
}

/**
 * Pure function. Notes of one pattern as small rectangles inside a box: x in ticks of the pattern, y by pitch (high pitch
 * on top). A pattern with one pitch gets a centred band.
 *
 * Args:
 *     notes ([{tick, dur, pitch}]): all notes of the pattern; length (number): pattern length in ticks
 *
 * Returns:
 *     [{tick, dur, y}] with y 0 (lowest pitch) .. 1 (highest pitch)
 *
 * Examples:
 *     >>> previewNotes([{tick: 0, dur: 24, pitch: 36}, {tick: 96, dur: 24, pitch: 48}]).map(note => note.y)  // [0, 1]
 *     >>> previewNotes([{tick: 0, dur: 24, pitch: 36}])[0].y  // 0.5
 */
export function previewNotes(notes) {
  if (!notes.length) return [];
  const pitches = notes.map(note => note.pitch), low = Math.min(...pitches), span = Math.max(...pitches) - low;
  return notes.map(note => ({tick: note.tick, dur: note.dur, y: span ? (note.pitch - low) / span : 0.5}));
}

/**
 * Pure function. All notes of a pattern (every channel) as one flat list.
 *
 * Examples:
 *     >>> allNotes({notes: {a: [{tick: 0}], b: [{tick: 4}]}}).length  // 2
 */
export function allNotes(pattern) {
  return Object.values(pattern.notes).flat();
}
