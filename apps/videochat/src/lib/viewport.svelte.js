/**
 * Viewport: the window width as reactive state, and whether the window counts as narrow (a phone).
 * Why script and not a CSS media query: the split panes take their orientation and positions from script.
 */

/** A window narrower than this is a phone: panes stack or replace each other. */
export const NARROW_WIDTH_PX = 640;

export const viewport = $state({width: innerWidth});
addEventListener('resize', () => { viewport.width = innerWidth; });

/**
 * Query. True when the window is narrower than NARROW_WIDTH_PX.
 * @returns {boolean}
 * @example isNarrow() // true at 390 px wide, false at 1280 px wide
 */
export const isNarrow = () => viewport.width < NARROW_WIDTH_PX;
