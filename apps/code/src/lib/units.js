/*
 * The chrome unit in pixels, for the few places JavaScript must snap a size to whole squares (resize handles).
 */

/**
 * Query. The width of one square step in pixels: --toolbar-step as the browser resolves it right now.
 *
 * @returns {number} e.g. 39 at a 40px toolbar height
 */
export function stepPx() {
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;width:var(--toolbar-step);height:var(--line-width)";
  document.body.append(probe);
  const {width} = probe.getBoundingClientRect();
  probe.remove();
  return width;
}

/**
 * Pure function. The whole squares nearest a pixel distance.
 *
 * @example squaresFor(120, 39) // 3
 * @example squaresFor(5, 39) // 0
 */
export const squaresFor = (pixels, step) => Math.round(pixels / step);
