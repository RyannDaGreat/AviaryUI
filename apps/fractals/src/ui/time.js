/**
 * Time text and ruler spacing for the timeline.
 */

/**
 * Pure function. Seconds as m:ss.s (decimals only when a step finer than a second asks for them).
 *
 * @param {number} seconds - Time
 * @param {number} [step] - Ruler step; below 1 second shows tenths
 * @returns {string}
 *
 * @example formatTime(5) // "0:05.0"
 * @example formatTime(65.25) // "1:05.3"
 * @example formatTime(30, 10) // "0:30"
 */
export function formatTime(seconds, step = 0) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const rest = total - minutes * 60;
  const text = step >= 1 ? String(Math.round(rest)).padStart(2, "0") : rest.toFixed(1).padStart(4, "0");
  return `${minutes}:${text}`;
}

/** Step sizes in seconds a ruler may use. */
const STEPS = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];

/**
 * Pure function. The smallest ruler step, from a fixed list, that keeps labels at least `gapPx` apart.
 *
 * @param {number} duration - Length of the animation in seconds
 * @param {number} widthPx - Track width in pixels
 * @param {number} gapPx - Smallest distance between labels
 * @returns {number} step in seconds
 *
 * @example tickStep(10, 800, 72) // 1
 * @example tickStep(120, 400, 72) // 30
 */
export function tickStep(duration, widthPx, gapPx) {
  if (!widthPx || !duration) return 1;
  const wanted = duration / (widthPx / gapPx);
  return STEPS.find(step => step >= wanted) ?? STEPS[STEPS.length - 1];
}
