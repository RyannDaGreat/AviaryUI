/**
 * Mixer maths: the fader taper, decibel text, and the meter's decay and peak hold. All pure; the strips only draw.
 */
import {MASTER, wouldCycle} from "../model/project.js";

/** Largest fader gain (the volume spec's max): +1.9 dB of headroom above unity. */
export const FADER_MAX_GAIN = 1.25;
/** Fader marks in dB, top to bottom, drawn beside the fader. */
export const FADER_MARKS_DB = [0, -6, -12, -24, -48];
/** The meter shows this range in dB: -60 is its floor, +3 its top (peaks above 0 dB clip). */
export const METER_DB_RANGE = [-60, 3];
/** Meter fall speed: dB per second (a smooth, slow drop like a hardware meter). */
export const METER_FALL_DB_PER_SECOND = 40;
/** Peak-hold line: seconds it stays, then it falls at the meter's own speed. */
export const PEAK_HOLD_SECONDS = 1.2;
/** Linear peak at or above this is clipping (full scale). */
export const CLIP_LEVEL = 1;

/**
 * Pure function. Fader position 0..1 (bottom to top) for a linear gain. The taper is a square: gain = max × position²,
 * so the default gain 0.8 sits at position 0.8 and the lower dB marks are spread out.
 *
 * Examples:
 *     >>> faderPosition(1.25)  // 1
 *     >>> faderPosition(0.8)   // 0.8
 *     >>> faderPosition(0)     // 0
 */
export function faderPosition(gain) {
  return Math.sqrt(Math.min(FADER_MAX_GAIN, Math.max(0, gain)) / FADER_MAX_GAIN);
}

/**
 * Pure function. Linear gain for a fader position 0..1 (position is clamped to the fader's travel).
 *
 * Examples:
 *     >>> faderGain(1)    // 1.25
 *     >>> faderGain(0.8)  // 0.8
 *     >>> faderGain(-1)   // 0
 */
export function faderGain(position) {
  const clamped = Math.min(1, Math.max(0, position));
  return FADER_MAX_GAIN * clamped * clamped;
}

/**
 * Pure function. Decibels of a linear gain (-Infinity for silence).
 *
 * Examples:
 *     >>> gainDb(1)    // 0
 *     >>> gainDb(0.5)  // -6.02…
 *     >>> gainDb(0)    // -Infinity
 */
export function gainDb(gain) {
  return 20 * Math.log10(gain);
}

/**
 * Pure function. Text for a gain in dB, one decimal; silence is "-inf".
 *
 * Examples:
 *     >>> formatDb(1)     // "0.0"
 *     >>> formatDb(0.8)   // "-1.9"
 *     >>> formatDb(1.25)  // "+1.9"
 *     >>> formatDb(0)     // "-inf"
 */
export function formatDb(gain) {
  if (gain <= 0) return "-inf";
  const db = gainDb(gain);
  return `${db > 0.05 ? "+" : ""}${db.toFixed(1)}`;
}

/**
 * Pure function. Meter position 0..1 for a linear peak: its dB mapped over METER_DB_RANGE.
 *
 * Examples:
 *     >>> meterPosition(0)     // 0
 *     >>> meterPosition(1)     // 0.952…  (0 dB of the -60..+3 range)
 *     >>> meterPosition(0.001) // 0.0  (-60 dB is the floor)
 */
export function meterPosition(peak) {
  if (peak <= 0) return 0;
  const [low, high] = METER_DB_RANGE;
  return Math.min(1, Math.max(0, (gainDb(peak) - low) / (high - low)));
}

/**
 * Pure function. One meter step: the shown level jumps up to a new peak and falls smoothly otherwise; the hold line stays at
 * the highest peak for PEAK_HOLD_SECONDS, then falls. Levels are dB positions through meterPosition, in 0..1.
 *
 * Args:
 *     state ({level, hold, holdAge}): previous (all 0 at the start); peak (number): linear peak since the last step; seconds (number): time since the last step
 *
 * Returns:
 *     {level, hold, holdAge}
 *
 * Examples:
 *     >>> stepMeter({level: 0, hold: 0, holdAge: 0}, 1, 0.016).level                     // 0.952…
 *     >>> stepMeter({level: 0.9, hold: 0.9, holdAge: 0}, 0, 1).level < 0.9             // true  (falls)
 *     >>> stepMeter({level: 0.9, hold: 0.9, holdAge: 0.5}, 0, 0.1).hold                // 0.9   (still held)
 */
export function stepMeter(state, peak, seconds) {
  const [low, high] = METER_DB_RANGE, fall = METER_FALL_DB_PER_SECOND * seconds / (high - low);
  const position = meterPosition(peak);
  const level = Math.max(position, state.level - fall);
  if (position >= state.hold) return {level, hold: position, holdAge: 0};
  const holdAge = state.holdAge + seconds;
  return {level, hold: holdAge > PEAK_HOLD_SECONDS ? Math.max(level, state.hold - fall) : state.hold, holdAge};
}

/**
 * Pure function. Position 0..1 of a mark in dB on the fader.
 *
 * Examples:
 *     >>> faderMarkPosition(0)    // 0.894…
 *     >>> faderMarkPosition(-6)   // 0.632…
 */
export function faderMarkPosition(db) {
  return faderPosition(10 ** (db / 20));
}

/**
 * Pure function. The dB value of a meter position 0..1 (inverse of meterPosition; position 0 is -Infinity).
 *
 * Examples:
 *     >>> positionDb(1)    // 3
 *     >>> positionDb(0)    // -Infinity
 */
export function positionDb(position) {
  if (position <= 0) return -Infinity;
  const [low, high] = METER_DB_RANGE;
  return low + position * (high - low);
}

/**
 * Pure function. Why a send from one mixer track to another is refused, or null when it is allowed. The master cannot
 * send, a track cannot send to itself, and a send that closes a loop would be muted by Web Audio.
 *
 * Args:
 *     mixer (object[]): project.mixer; from (string), to (string): track ids
 *
 * Examples:
 *     >>> sendBlockReason([{id: "master", name: "Master", sends: []}, {id: "a", name: "A", sends: []}], "master", "a")  // "The master cannot send."
 *     >>> sendBlockReason([{id: "a", name: "A", sends: [{to: "b"}]}, {id: "b", name: "B", sends: []}], "b", "a")       // "A already feeds B, so this send would loop."
 *     >>> sendBlockReason([{id: "a", name: "A", sends: []}, {id: "b", name: "B", sends: []}], "a", "b")               // null
 */
export function sendBlockReason(mixer, from, to) {
  const name = id => mixer.find(track => track.id === id)?.name ?? id;
  if (from === MASTER) return "The master cannot send.";
  if (from === to) return "A track cannot send to itself.";
  return wouldCycle(mixer, from, to) ? `${name(to)} already feeds ${name(from)}, so this send would loop.` : null;
}
