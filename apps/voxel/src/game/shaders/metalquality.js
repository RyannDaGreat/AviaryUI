/**
 * The frame-time governor of metal reflections (setting "Reflections: Screen-space"). The screen-space march (shaders/material.js metalReflection)
 * is a per-pixel cost on the metal pixels only, in four qualities: 0 off (the sky tier), 1 four steps, 2 eight steps and one blur tap, 3 sixteen steps
 * and three blur taps. The renderer averages the frame time over a window and calls `nextQuality`: slow frames step it down, fast frames up.
 * It is not a GPU timer (a GPU timer query is not available everywhere and is read a frame late): a slow frame for any reason lowers it, and it
 * climbs back when the machine is fast again. Reflections are the first extra to give up because they only decorate.
 */

/** The highest quality level (shaders/material.js SSR_STEPS_BY_QUALITY has one entry per level, 0 included). */
export const MAX_SSR_QUALITY = 3;
/**
 * Step down when the average frame is slower than DROP_MS (25 ms is below 40 fps: the game feels slow and a per-pixel extra should go first); step up
 * only when it is faster than RISE_MS (16 ms: a 60 fps machine with room to spare). The gap is wider than one quality step costs, so it does not flip
 * between two levels. WINDOW_S averages the hitches of one second; a frame longer than STALL_S (a hidden tab, a pause) is not counted.
 */
export const DROP_MS = 25, RISE_MS = 16, WINDOW_S = 1, STALL_S = 0.5;

/**
 * Pure function. The quality after one window.
 *
 * @param {number} quality - current level, 0..MAX_SSR_QUALITY
 * @param {number} avgMs - average frame time of the window in milliseconds
 * @returns {number} the next level
 *
 * @example nextQuality(3, 40) // 2 (slow: step down)
 * @example nextQuality(0, 40) // 0 (nothing left to give up)
 * @example nextQuality(1, 12) // 2 (fast: step up)
 * @example nextQuality(3, 12) // 3 (already the best)
 * @example nextQuality(2, 20) // 2 (between the two limits: stay)
 */
export function nextQuality(quality, avgMs) {
  if (avgMs > DROP_MS) return Math.max(0, quality - 1);
  if (avgMs < RISE_MS) return Math.min(MAX_SSR_QUALITY, quality + 1);
  return quality;
}

/** The governor with its window. A fixed quality (tests, benchmarks) overrides it. */
export class MetalQuality {
  /** Command. @param {number} [start] - the level to begin at */
  constructor(start = MAX_SSR_QUALITY) { this.quality = start; this.sum = 0; this.count = 0; this.elapsed = 0; this.fixed = null; }

  /**
   * Command (advances the window). Feeds one frame.
   *
   * @param {number} dt - seconds of the frame
   * @returns {number} the quality to draw this frame with
   */
  frame(dt) {
    if (this.fixed !== null) return this.fixed;
    if (dt > STALL_S) return this.quality;
    this.sum += dt; this.count++; this.elapsed += dt;
    if (this.elapsed >= WINDOW_S) {
      this.quality = nextQuality(this.quality, (this.sum / this.count) * 1000);
      this.sum = 0; this.count = 0; this.elapsed = 0;
    }
    return this.quality;
  }
}
