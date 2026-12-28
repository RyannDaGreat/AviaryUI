// Small display formatters for the bars.

const BYTE_UNITS = ["B", "KB", "MB", "GB"];
const BYTE_STEP = 1000;  // decimal units, as file managers and the model card show sizes

/**
 * Pure function. A byte count in the largest unit that keeps it at least 1 (decimal units).
 *
 * @param {number} bytes - Byte count
 * @returns {string}
 *
 * @example formatBytes(118000000) // "118 MB"
 * @example formatBytes(5300) // "5.3 KB"
 * @example formatBytes(12) // "12 B"
 */
export function formatBytes(bytes) {
  let value = bytes, unit = 0;
  while (value >= BYTE_STEP && unit < BYTE_UNITS.length - 1) { value /= BYTE_STEP; unit++; }
  return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${BYTE_UNITS[unit]}`;
}

/**
 * Pure function. A playhead time with tenths: m:ss.t, or h:mm:ss.t past an hour.
 *
 * @param {number} seconds - Time in seconds
 * @returns {string}
 *
 * @example formatPlayhead(83.27) // "1:23.2"
 * @example formatPlayhead(3725.5) // "1:02:05.5"
 * @example formatPlayhead(0) // "0:00.0"
 */
export function formatPlayhead(seconds) {
  const tenths = Math.floor(Math.max(0, seconds || 0) * 10);
  const hours = Math.floor(tenths / 36000), minutes = Math.floor(tenths / 600) % 60, secs = Math.floor(tenths / 10) % 60;
  const tail = `${String(secs).padStart(2, "0")}.${tenths % 10}`;
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${tail}` : `${minutes}:${tail}`;
}
