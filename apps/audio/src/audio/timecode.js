/**
 * Reading and writing positions as the user types them: "1:23.456", "83.456", "90 s", or a sample count.
 */
import {formatTime} from "./model.js";

/**
 * Pure function. Parses a typed position to whole samples, or returns null when the text is not a position.
 * Accepts h:mm:ss.mmm, m:ss.mmm, plain seconds (an optional trailing "s"), and in sample units a plain integer.
 *
 * @param {string} text
 * @param {number} sampleRate - Hz
 * @param {'time'|'samples'} units - how a bare number is read: seconds or samples
 * @returns {number|null}
 * @example parseTime("1:23.5", 48000, "time") // 4008000
 * @example parseTime("2.5", 48000, "time") // 120000
 * @example parseTime("48000", 48000, "samples") // 48000
 * @example parseTime("soon", 48000, "time") // null
 */
export function parseTime(text, sampleRate, units) {
  const clean = text.trim().toLowerCase().replace(/s$/, "").replace(/\s+/g, "");
  if (!/^\d+(\.\d*)?$|^(\d+:){1,2}\d+(\.\d*)?$/.test(clean)) return null;
  if (units === "samples" && !clean.includes(":")) return Math.round(Number(clean));
  const seconds = clean.split(":").reduce((total, part) => total * 60 + Number(part), 0);
  return Math.round(seconds * sampleRate);
}

/**
 * Pure function. A position as the selection fields show it.
 *
 * @param {number} samples
 * @param {number} sampleRate - Hz
 * @param {'time'|'samples'} units
 * @example showTime(4008000, 48000, "time") // "1:23.500"
 * @example showTime(4008000, 48000, "samples") // "4008000"
 */
export function showTime(samples, sampleRate, units) {
  return units === "samples" ? String(Math.round(samples)) : formatTime(samples, sampleRate);
}
