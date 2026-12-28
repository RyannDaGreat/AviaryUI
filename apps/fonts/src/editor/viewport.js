/**
 * Viewport maths for the glyph canvas. A viewport is `{zoom, panX, panY}`: screen = world * zoom + pan. The canvas world
 * is font space with y flipped (world y = -font y), so a point (x, y) of a glyph is at screen (x * zoom + panX, -y * zoom + panY).
 */

const FIT_MARGIN_EM = 0.1;  // margin around the fitted glyph, as a fraction of the em
const FIT_FILL = 0.9;  // the fitted rectangle fills 90% of the shorter side, leaving a margin

/**
 * Pure function. The world rectangle ("zoom to fit") to show for a glyph: from the baseline (or the glyph's lowest point) up to the cap height (or its highest point),
 * and from the origin to the advance (or the glyph's widest point), plus a margin. An empty glyph shows the whole ascender to descender range.
 * @param {{ascender: number, descender: number, capHeight: number, unitsPerEm: number}} meta
 * @param {{xMin: number, yMin: number, xMax: number, yMax: number}|null} box - Bounds of the outline in font units, null when empty
 * @param {number} advance
 * @returns {{x: number, y: number, w: number, h: number}} world rectangle (world y = -font y)
 * @example glyphFitRect({ascender: 800, descender: -200, capHeight: 700, unitsPerEm: 1000}, {xMin: 50, yMin: 0, xMax: 450, yMax: 500}, 500) // {x: -100, y: -800, w: 700, h: 900}
 */
export function glyphFitRect(meta, box, advance) {
  const margin = meta.unitsPerEm * FIT_MARGIN_EM;
  const left = Math.min(0, box?.xMin ?? 0), right = Math.max(advance, box?.xMax ?? 0);
  const bottom = box ? Math.min(0, box.yMin) : meta.descender, top = box ? Math.max(meta.capHeight, box.yMax) : meta.ascender;
  return {x: left - margin, y: -(top + margin), w: right - left + 2 * margin, h: top - bottom + 2 * margin};
}

/**
 * Pure function. Viewport that shows a world rectangle centred and as large as fits.
 * @param {{width: number, height: number}} size - Canvas size in screen px
 * @param {{x: number, y: number, w: number, h: number}} rect - World rectangle to show
 * @returns {{zoom: number, panX: number, panY: number}}
 * @example fitViewport({width: 200, height: 100}, {x: 0, y: 0, w: 100, h: 100}) // {zoom: 0.9, panX: 55, panY: 5}
 */
export function fitViewport(size, rect) {
  const zoom = Math.min(size.width / rect.w, size.height / rect.h) * FIT_FILL;
  return {zoom, panX: (size.width - rect.w * zoom) / 2 - rect.x * zoom, panY: (size.height - rect.h * zoom) / 2 - rect.y * zoom};
}

/**
 * Pure function. Viewport zoomed by `factor` about a screen point (that point stays under the pointer).
 * @example zoomAbout({zoom: 1, panX: 0, panY: 0}, 100, 100, 2) // {zoom: 2, panX: -100, panY: -100}
 */
export function zoomAbout(view, sx, sy, factor) {
  const zoom = view.zoom * factor;
  return {zoom, panX: sx - (sx - view.panX) / view.zoom * zoom, panY: sy - (sy - view.panY) / view.zoom * zoom};
}

/** Pure function. Screen point of a font-space point. @example fontToScreen({zoom: 2, panX: 10, panY: 100}, {x: 5, y: 20}) // {x: 20, y: 60} */
export const fontToScreen = (view, point) => ({x: point.x * view.zoom + view.panX, y: -point.y * view.zoom + view.panY});

/** Pure function. Font-space point of a screen point. @example screenToFont({zoom: 2, panX: 10, panY: 100}, {x: 20, y: 60}) // {x: 5, y: 20} */
export const screenToFont = (view, point) => ({x: (point.x - view.panX) / view.zoom, y: -(point.y - view.panY) / view.zoom});
