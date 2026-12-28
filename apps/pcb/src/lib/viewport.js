/**
 * Viewport maths shared by the schematic and board canvases. A viewport is {zoom, panX, panY}: screen = world * zoom + pan.
 */

/**
 * Pure function. The viewport that fits a world box in a canvas with a margin, centred.
 * @param {{x1: number, y1: number, x2: number, y2: number}} box world box
 * @param {number} width canvas width in px
 * @param {number} height canvas height in px
 * @param {number} margin fraction of the canvas left empty on each side
 * @returns {{zoom: number, panX: number, panY: number}}
 * @example fitViewport({x1: 0, y1: 0, x2: 100, y2: 50}, 200, 200, 0) // {zoom: 2, panX: 0, panY: 50}
 */
export function fitViewport(box, width, height, margin = 0.08) {
  const w = Math.max(box.x2 - box.x1, 1e-6), h = Math.max(box.y2 - box.y1, 1e-6);
  const zoom = Math.min((width * (1 - 2 * margin)) / w, (height * (1 - 2 * margin)) / h);
  return {zoom, panX: (width - w * zoom) / 2 - box.x1 * zoom, panY: (height - h * zoom) / 2 - box.y1 * zoom};
}

/**
 * Pure function. Screen point to world point.
 * @example toWorld({zoom: 2, panX: 10, panY: 0}, 30, 20) // [10, 10]
 */
export const toWorld = (vp, sx, sy) => [(sx - vp.panX) / vp.zoom, (sy - vp.panY) / vp.zoom];

/**
 * Pure function. The viewport after centring a world point on the canvas at the current zoom.
 * @example centerOn({zoom: 2, panX: 0, panY: 0}, [50, 50], 200, 100) // {zoom: 2, panX: 0, panY: -50}
 */
export const centerOn = (vp, [x, y], width, height) => ({zoom: vp.zoom, panX: width / 2 - x * vp.zoom, panY: height / 2 - y * vp.zoom});
