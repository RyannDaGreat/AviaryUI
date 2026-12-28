/**
 * Note and pattern helpers shared by the channel rack and the piano roll: step cells, the playhead inside a pattern,
 * quantizing, and note-list edits. All pure: the views apply the results to the project through `edit()`.
 */
import {STEP, snapTick} from "./time.js";
import {playlistAudibility} from "./solo.js";

/**
 * Pure function. Notes that start inside a step cell [step × STEP, (step + 1) × STEP).
 *
 * Examples:
 *     >>> stepNotes([{tick: 0}, {tick: 30}, {tick: 48}], 1)  // [{tick: 30}]
 */
export function stepNotes(notes, step) {
  return notes.filter(note => note.tick >= step * STEP && note.tick < (step + 1) * STEP);
}

/**
 * Pure function. The playhead as a tick inside a pattern, or null when the pattern is not playing there. Pattern mode:
 * the position is already a pattern tick. Song mode: the position must lie inside a clip of that pattern on an
 * unmuted track; the pattern repeats from the clip's offset.
 *
 * Args:
 *     project, mode ("pattern" | "song"), patternId, position (ticks)
 *
 * Examples:
 *     >>> // pattern of 384 ticks clipped at tick 768 (offset 0): song position 800 is pattern tick 32
 *     >>> patternTickAt(project, "song", id, 800)  // 32
 *     >>> patternTickAt(project, "song", id, 0)    // null (no clip there)
 */
export function patternTickAt(project, mode, patternId, position) {
  const pattern = project.patterns.find(each => each.id === patternId);
  if (!pattern || pattern.length <= 0) return null;
  if (mode === "pattern") return ((position % pattern.length) + pattern.length) % pattern.length;
  const heard = playlistAudibility(project.tracks);
  const clip = project.clips.find(each => each.type === "pattern" && each.ref === patternId && heard[each.track] !== false
    && position >= each.start && position < each.start + each.length);
  if (!clip) return null;
  return (position - clip.start + (clip.offset ?? 0)) % pattern.length;
}

/**
 * Near-pure function (creates the channel's list when missing). The note list of a channel in a pattern. It reads the list
 * back from the pattern instead of using the value of the assignment: with a Svelte `$state` pattern, the assignment's
 * value is the raw array, and pushing to it would not notify the views.
 *
 * Examples:
 *     >>> ensureNotes({notes: {}}, "c1")  // []
 */
export function ensureNotes(pattern, channelId) {
  pattern.notes[channelId] ??= [];
  return pattern.notes[channelId];
}

/**
 * Pure function. Clamp a number to 0..1 (velocities, knob travel).
 *
 * Examples:
 *     >>> clamp01(1.4)  // 1
 */
export const clamp01 = value => Math.min(1, Math.max(0, value));

/**
 * Pure function. Quantize note starts (and optionally ends) to a grid; a note never shrinks below one grid cell. `strength`
 * 1 snaps fully, less moves the note that fraction of the way.
 *
 * Args:
 *     notes ({tick, dur}[]), grid (ticks), strength (0..1), lengths (bool): also snap lengths
 *
 * Returns:
 *     {tick, dur}[] changes by note index (plain objects: spread them over the notes)
 *
 * Examples:
 *     >>> quantizeNotes([{tick: 30, dur: 20}], 24, 1, false)  // [{tick: 24, dur: 20}]
 *     >>> quantizeNotes([{tick: 30, dur: 20}], 24, 0.5, true)  // [{tick: 27, dur: 24}]
 */
export function quantizeNotes(notes, grid, strength = 1, lengths = false) {
  return notes.map(note => {
    const tick = Math.round(note.tick + (snapTick(note.tick, grid) - note.tick) * strength);
    const dur = lengths ? Math.max(grid, snapTick(note.dur, grid)) : note.dur;
    return {tick, dur};
  });
}

/**
 * Pure function. Chord and scale helpers for the piano roll's scale highlight: pitch classes of a scale from a root.
 *
 * Examples:
 *     >>> scalePitchClasses(9, "minor")  // [9, 11, 0, 2, 4, 5, 7]
 */
export function scalePitchClasses(root, scale) {
  const intervals = SCALES[scale];
  if (!intervals) throw new Error(`Unknown scale: ${scale}`);
  return intervals.map(interval => (root + interval) % 12);
}

/** Scales the piano roll can highlight: semitone steps from the root. "chromatic" highlights nothing. */
export const SCALES = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], "harmonic minor": [0, 2, 3, 5, 7, 8, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10], "pentatonic major": [0, 2, 4, 7, 9], "pentatonic minor": [0, 3, 5, 7, 10], blues: [0, 3, 5, 6, 7, 10],
};

/** Pitch classes (0 = C) of the black keys: C#, D#, F#, G#, A#. */
const BLACK_PITCH_CLASSES = [1, 3, 6, 8, 10];

/**
 * Pure function. Whether a pitch is black on a piano keyboard.
 *
 * Examples:
 *     >>> isBlackKey(61)  // true (C#5)
 *     >>> isBlackKey(60)  // false
 */
export function isBlackKey(pitch) {
  return BLACK_PITCH_CLASSES.includes(((pitch % 12) + 12) % 12);
}
