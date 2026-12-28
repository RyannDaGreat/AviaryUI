/** Query. The Aviary square unit (--toolbar-height) in CSS pixels. Throws when the token is missing or not in px. */
export function squareUnit() {
  const text = getComputedStyle(document.documentElement).getPropertyValue("--toolbar-height").trim();
  const value = parseFloat(text);
  if (!text.endsWith("px") || !(value > 0)) throw new Error(`--toolbar-height must be a pixel length, got "${text}"`);
  return value;
}

/**
 * Pure function. A canvas view that fits a world rectangle in a container, centred, with a margin and a largest zoom.
 *
 * @param {{x: number, y: number, w: number, h: number}} rect - World rectangle to show
 * @param {number} width - Container width in px
 * @param {number} height - Container height in px
 * @param {number} [margin] - Fraction of the container the rectangle may fill
 * @param {number} [maxZoom] - Largest zoom a fit chooses (framing, not a limit on zooming)
 * @returns {{zoom: number, panX: number, panY: number}}
 *
 * @example fitView({x: 0, y: 0, w: 100, h: 100}, 400, 200, 1, 10) // {zoom: 2, panX: 100, panY: 0}
 * @example fitView({x: 0, y: 0, w: 10, h: 10}, 400, 400, 1, 1) // {zoom: 1, panX: 195, panY: 195}
 */
export function fitView(rect, width, height, margin = 0.85, maxZoom = 1) {
  const zoom = Math.min(width / rect.w, height / rect.h, maxZoom / margin) * margin;
  return {zoom, panX: (width - rect.w * zoom) / 2 - rect.x * zoom, panY: (height - rect.h * zoom) / 2 - rect.y * zoom};
}
