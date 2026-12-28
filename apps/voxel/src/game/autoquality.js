/**
 * Automatic picture resolution from the measured frame time (Settings, "Auto resolution"). The governor watches the real frame times and lowers the drawing
 * buffer's scale when frames run slow; it raises it again, slower, when they run fast. The Resolution setting stays the ceiling: scale 1 is the setting itself.
 * Numbers come from agents/reports/mobile295_research.md section 5 (S28): drop at under 48 fps held 3 s, recover at 58 fps held 8 s.
 */

/** Frame time (seconds) above which the picture is too slow: 48 fps. */
export const SLOW_FRAME = 1 / 48;
/** Frame time (seconds) below which there is room to sharpen: 58 fps. */
export const FAST_FRAME = 1 / 58;
/** Seconds a slow average must hold before the scale drops, and a fast one before it rises (recovery is slower: it avoids flicker between two sizes). */
export const DROP_AFTER = 3, RISE_AFTER = 8;
/** Scale change per step: down 10%, up 6%. */
export const DROP_FACTOR = 0.9, RISE_FACTOR = 1.06;
/** A frame longer than this (seconds) is a stall (loading, a hidden tab), not the cost of drawing, and is not counted. */
export const STALL = 0.5;

/**
 * Pure function. The scale after one more measured frame. Returns the same state object shape each time (callers keep it).
 *
 * @param {{scale: number, slow: number, fast: number}} state - `scale` 0..1 now; `slow` and `fast` seconds spent over / under the thresholds
 * @param {number} dt - the frame's real time, seconds
 * @param {number} floor - smallest scale allowed; the caller sets it so the buffer never has less than one pixel (a zero-size buffer throws)
 * @returns {{scale: number, slow: number, fast: number}}
 *
 * @example nextState({scale: 1, slow: 2.99, fast: 0}, 0.05, 0.1) // {scale: 0.9, slow: 0, fast: 0}  (a slow frame at the 3 s mark: step down)
 * @example nextState({scale: 0.9, slow: 0, fast: 7.99}, 0.012, 0.1) // {scale: 0.954, slow: 0, fast: 0}  (fast for 8 s: step up)
 * @example nextState({scale: 1, slow: 0, fast: 7.99}, 0.012, 0.1) // {scale: 1, slow: 0, fast: 0}  (never above the setting)
 * @example nextState({scale: 1, slow: 1, fast: 0}, 2, 0.1) // {scale: 1, slow: 1, fast: 0}  (a stall is ignored)
 */
export function nextState({scale, slow, fast}, dt, floor) {
  if (dt > STALL) return {scale, slow, fast};
  if (dt > SLOW_FRAME) slow += dt, fast = 0;
  else if (dt < FAST_FRAME) fast += dt, slow = 0;
  else slow = fast = 0;
  if (slow >= DROP_AFTER) return {scale: Math.max(floor, scale * DROP_FACTOR), slow: 0, fast: 0};
  if (fast >= RISE_AFTER) return {scale: Math.min(1, scale * RISE_FACTOR), slow: 0, fast: 0};
  return {scale, slow, fast};
}

/** Frame by frame holder of `nextState`. `scale` is what `Game.pixelRatio` multiplies in. */
export class AutoQuality {
  constructor() { this.state = {scale: 1, slow: 0, fast: 0}; }
  get scale() { return this.state.scale; }
  /**
   * Command. Feeds one frame time; returns true when the scale changed (the caller then resizes the drawing buffer).
   * @param {number} dt - real frame time, seconds
   * @param {number} floor - see nextState
   * @returns {boolean}
   */
  update(dt, floor) {
    const was = this.state.scale;
    this.state = nextState(this.state, dt, floor);
    return this.state.scale !== was;
  }
  /** Command. Back to the Resolution setting itself (the feature was switched off). */
  reset() { this.state = {scale: 1, slow: 0, fast: 0}; }
}
