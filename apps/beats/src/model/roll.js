/**
 * Piano roll geometry: the mapping between musical positions (ticks, MIDI pitches) and content pixels, and hit tests on
 * notes. Content pixels are measured from the top-left of the note grid, before scrolling. All pure.
 */

/** MIDI pitches run 0..127 (7 bits in a MIDI message), so the roll has exactly 128 rows. */
export const MIDI_PITCH_COUNT = 128;

/**
 * Pure function. Content y of the top edge of a pitch's row (high pitches at the top).
 *
 * Examples:
 *     >>> pitchToY(127, 20)  // 0
 *     >>> pitchToY(60, 20)   // 1340
 */
export const pitchToY = (pitch, rowHeight) => (MIDI_PITCH_COUNT - 1 - pitch) * rowHeight;

/**
 * Pure function. The pitch whose row holds a content y (clamped to 0..127).
 *
 * Examples:
 *     >>> yToPitch(1345, 20)  // 60
 *     >>> yToPitch(-50, 20)   // 127
 */
export const yToPitch = (y, rowHeight) => Math.min(MIDI_PITCH_COUNT - 1, Math.max(0, MIDI_PITCH_COUNT - 1 - Math.floor(y / rowHeight)));

/** Pure function. Content x of a tick. @example tickToX(96, 1.5) // 144 */
export const tickToX = (tick, pixelsPerTick) => tick * pixelsPerTick;
/** Pure function. Tick (fractional) at a content x. @example xToTick(144, 1.5) // 96 */
export const xToTick = (x, pixelsPerTick) => x / pixelsPerTick;

/**
 * Pure function. The note under a content point, topmost (last in the list) first. `zone` is "edge" within `edgePixels`
 * of the note's right end (resize handle), else "body".
 *
 * Args:
 *     notes ({tick, dur, pitch}[]), x, y (content pixels), view ({pixelsPerTick, rowHeight}), edgePixels (grab width)
 *
 * Returns:
 *     {note, zone} | null
 *
 * Examples:
 *     >>> hitNote([{tick: 0, dur: 96, pitch: 127}], 100, 5, {pixelsPerTick: 1, rowHeight: 20}, 6)  // {note, zone: "edge"}
 *     >>> hitNote([{tick: 0, dur: 96, pitch: 127}], 30, 5, {pixelsPerTick: 1, rowHeight: 20}, 6)   // {note, zone: "body"}
 */
export function hitNote(notes, x, y, view, edgePixels) {
  for (let index = notes.length - 1; index >= 0; index--) {
    const note = notes[index];
    const left = tickToX(note.tick, view.pixelsPerTick), right = tickToX(note.tick + note.dur, view.pixelsPerTick), top = pitchToY(note.pitch, view.rowHeight);
    if (x < left || x > right || y < top || y >= top + view.rowHeight) continue;
    const grab = Math.min(edgePixels, (right - left) / 2);
    return {note, zone: x >= right - grab ? "edge" : "body"};
  }
  return null;
}

/**
 * Pure function. Notes whose rectangle touches a content rectangle (rubber-band selection).
 *
 * Args:
 *     notes, rect ({x0, y0, x1, y1} any corner order), view ({pixelsPerTick, rowHeight})
 *
 * Examples:
 *     >>> notesInRect([{tick: 0, dur: 24, pitch: 127}], {x0: 10, y0: 0, x1: 5, y1: 30}, {pixelsPerTick: 1, rowHeight: 20}).length  // 1
 */
export function notesInRect(notes, rect, view) {
  const left = Math.min(rect.x0, rect.x1), right = Math.max(rect.x0, rect.x1), top = Math.min(rect.y0, rect.y1), bottom = Math.max(rect.y0, rect.y1);
  return notes.filter(note => {
    const noteLeft = tickToX(note.tick, view.pixelsPerTick), noteRight = tickToX(note.tick + note.dur, view.pixelsPerTick);
    const noteTop = pitchToY(note.pitch, view.rowHeight);
    return noteRight >= left && noteLeft <= right && noteTop + view.rowHeight >= top && noteTop <= bottom;
  });
}

/**
 * Pure function. The pattern length (ticks) needed to hold a note ending at `end`: the pattern's length, or the next whole
 * bar past `end` when the note runs beyond it.
 *
 * Examples:
 *     >>> lengthToHold(384, 400, 384)  // 768
 *     >>> lengthToHold(384, 384, 384)  // 384
 */
export const lengthToHold = (length, end, bar) => (end > length ? Math.ceil(end / bar) * bar : length);

/**
 * Pure function. Grid lines between two ticks: every `step` ticks, each tagged "bar", "beat" or "step".
 *
 * Examples:
 *     >>> gridLines(0, 192, 24, 96, 384).map(line => line.kind)  // ["bar", "step", "step", "step", "beat", "step", "step", "step"]
 */
export function gridLines(from, to, step, beat, bar) {
  const lines = [];
  for (let tick = Math.ceil(from / step) * step; tick < to; tick += step) lines.push({tick, kind: tick % bar === 0 ? "bar" : tick % beat === 0 ? "beat" : "step"});
  return lines;
}
