/**
 * Musical time. All positions and lengths in a project are integer ticks; PPQ ticks make one quarter note.
 * A step is a sixteenth note (the step sequencer's cell), whatever the time signature.
 */

export const PPQ = 96;  // ticks per quarter note: divisible by 2, 3, 4, 8, 16, 32 and triplets of each
export const STEP = PPQ / 4;  // one sixteenth note
export const SWING_MAX_TICKS = STEP / 2;  // full swing moves an off-beat sixteenth half a step late (a hard shuffle)

/**
 * Pure function. Ticks in one bar of a time signature.
 *
 * Args:
 *     timeSig ({num: number, den: number}): e.g. {num: 4, den: 4}
 *
 * Returns:
 *     number
 *
 * Examples:
 *     >>> barTicks({num: 4, den: 4})  // 384
 *     >>> barTicks({num: 6, den: 8})  // 288
 */
export function barTicks(timeSig) {
  return timeSig.num * PPQ * 4 / timeSig.den;
}

/**
 * Pure function. Ticks in one beat (the time signature's denominator note).
 *
 * Examples:
 *     >>> beatTicks({num: 4, den: 4})  // 96
 *     >>> beatTicks({num: 6, den: 8})  // 48
 */
export function beatTicks(timeSig) {
  return PPQ * 4 / timeSig.den;
}

/**
 * Pure function. Seconds per tick at a tempo in quarter notes per minute.
 *
 * Examples:
 *     >>> secondsPerTick(120)  // 0.005208333 (0.5 s per quarter / 96)
 */
export function secondsPerTick(bpm) {
  return 60 / bpm / PPQ;
}

/**
 * Pure function. Swing offset in ticks for a note starting at `tick`: off-beat sixteenths (the 2nd and 4th of each
 * beat) move late by swing × SWING_MAX_TICKS; everything else stays.
 *
 * Args:
 *     tick (number): note start in ticks
 *     swing (number): 0 (straight) .. 1 (hard shuffle)
 *
 * Examples:
 *     >>> swingOffset(24, 0.5)  // 6
 *     >>> swingOffset(48, 0.5)  // 0
 *     >>> swingOffset(72, 1)    // 12
 */
export function swingOffset(tick, swing) {
  return tick % (2 * STEP) === STEP ? swing * SWING_MAX_TICKS : 0;
}

/**
 * Pure function. Bar:beat:tick text for a tick position (1-based bar and beat, as musicians count).
 *
 * Examples:
 *     >>> formatPosition(0, {num: 4, den: 4})    // "1:1:00"
 *     >>> formatPosition(408, {num: 4, den: 4})  // "2:1:24"
 */
export function formatPosition(tick, timeSig) {
  const bar = barTicks(timeSig), beat = beatTicks(timeSig);
  const t = Math.max(0, Math.floor(tick));
  return `${Math.floor(t / bar) + 1}:${Math.floor((t % bar) / beat) + 1}:${String(t % beat).padStart(2, "0")}`;
}

/**
 * Pure function. Snap a tick to the nearest multiple of a grid (grid 0 or 1 = no snap).
 *
 * Examples:
 *     >>> snapTick(30, 24)  // 24
 *     >>> snapTick(37, 24)  // 48
 *     >>> snapTick(37, 0)   // 37
 */
export function snapTick(tick, grid) {
  return grid > 1 ? Math.round(tick / grid) * grid : Math.round(tick);
}

/**
 * Pure function. Snap a tick down to the grid line at or before it.
 *
 * Examples:
 *     >>> floorTick(47, 24)  // 24
 */
export function floorTick(tick, grid) {
  return grid > 1 ? Math.floor(tick / grid) * grid : Math.floor(tick);
}

/** Note names for pitch labels, sharps only. */
export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/**
 * Pure function. MIDI pitch to a note name with octave (MIDI 60 = C5, as in many pattern-based studios).
 *
 * Examples:
 *     >>> pitchName(60)  // "C5"
 *     >>> pitchName(69)  // "A5"
 */
export function pitchName(pitch) {
  return `${NOTE_NAMES[((pitch % 12) + 12) % 12]}${Math.floor(pitch / 12)}`;
}

/**
 * Pure function. Frequency in Hz of a MIDI pitch (A = 440 Hz at MIDI 69).
 *
 * Examples:
 *     >>> pitchHz(69)  // 440
 *     >>> pitchHz(57)  // 220
 */
export function pitchHz(pitch) {
  return 440 * 2 ** ((pitch - 69) / 12);
}
