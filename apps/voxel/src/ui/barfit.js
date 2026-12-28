/**
 * Which optional top-bar controls to hide so the bar fits the window. Sizes are in bar squares (one square is
 * 20 art pixels, so a square is 20 * Interface size device pixels wide).
 */

/** Squares taken by the controls that are always shown: hub 1, World 3, Demos 5, Settings 1. */
export const CORE_SQUARES = 10;
/** Squares the Demos menu gives up (5 down to 3) when even the core does not fit the window: a phone held upright. */
export const DEMOS_SQUEEZE = 2;
/** Art pixels along one side of a bar square. */
export const SQUARE_ART_PIXELS = 20;

/**
 * Pure function. Names of the optional controls to hide, dropped in the given order until the rest fit.
 *
 * @param {Array<[string, number]>} optional - [name, squares] in drop order (first dropped first)
 * @param {number} available - squares that fit in the window
 * @param {number} [core] - squares of the controls that are always shown (CORE_SQUARES, less DEMOS_SQUEEZE when the Demos menu is squeezed)
 * @returns {Set<string>} names to hide
 *
 * @example hiddenControls([["time", 3], ["theme", 1]], 20) // Set {}  (10 + 4 = 14 fits)
 * @example hiddenControls([["time", 3], ["theme", 1]], 12) // Set {"time"}
 * @example hiddenControls([["time", 3], ["theme", 1]], 10) // Set {"time", "theme"}
 * @example hiddenControls([["time", 3]], 9, 8) // Set {"time"}  (a squeezed core of 8: 8 + 3 = 11 > 9)
 */
export function hiddenControls(optional, available, core = CORE_SQUARES) {
  const hidden = new Set();
  let total = core + optional.reduce((sum, [, squares]) => sum + squares, 0);
  for (const [name, squares] of optional) {
    if (total <= available) break;
    hidden.add(name);
    total -= squares;
  }
  return hidden;
}

/**
 * Pure function. How many bar squares fit across a window.
 *
 * @param {number} windowWidth - device pixels
 * @param {number} uiScale - Interface size (device pixels per art pixel)
 * @returns {number} squares (fractional)
 *
 * @example squaresAcross(1600, 2) // 40
 * @example squaresAcross(1600, 6) // 13.33
 */
export function squaresAcross(windowWidth, uiScale) {
  return windowWidth / (SQUARE_ART_PIXELS * uiScale);
}
