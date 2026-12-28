/**
 * Page layout in world coordinates (CSS px at 100% zoom, y down), for the viewer's modes.
 */

export const MODES = [
  {value: "continuous", label: "Continuous"},
  {value: "single", label: "Single page"},
  {value: "spread", label: "Two pages"},
  {value: "cover", label: "Two pages, cover"},
];

/**
 * Pure function. The rows of page indices for a mode: one page per row, or two side by side ("cover" keeps page 1 alone,
 * as a book's cover). "single" lays out like continuous; the viewer shows only the current row.
 *
 * @param {number} count - Page count
 * @param {string} mode - "continuous" | "single" | "spread" | "cover"
 * @returns {number[][]}
 *
 * @example layoutRows(3, "continuous") // [[0], [1], [2]]
 * @example layoutRows(5, "spread") // [[0, 1], [2, 3], [4]]
 * @example layoutRows(5, "cover") // [[0], [1, 2], [3, 4]]
 */
export function layoutRows(count, mode) {
  const rows = [];
  let i = 0;
  if (mode === "cover" && count) rows.push([i++]);
  const perRow = mode === "spread" || mode === "cover" ? 2 : 1;
  while (i < count) {
    rows.push(Array.from({length: Math.min(perRow, count - i)}, (_, k) => i + k));
    i += perRow;
  }
  return rows;
}

/**
 * Pure function. Place pages in world space: rows stacked down with `gap` between them, each row centred on x = 0, the two
 * pages of a spread meeting at the centre line `spreadGap` apart.
 *
 * @param {{w: number, h: number}[]} sizes - Each page's displayed size (rotation applied)
 * @param {string} mode - Layout mode
 * @param {number} gap - Space between rows
 * @param {number} spreadGap - Space between the two pages of a spread
 * @returns {{boxes: {x: number, y: number, w: number, h: number, row: number}[], rows: number[][], bounds: {x, y, w, h}}}
 *
 * @example layoutPages([{w: 100, h: 200}, {w: 100, h: 200}], "continuous", 10, 4).boxes
 * // [{x: -50, y: 0, w: 100, h: 200, row: 0}, {x: -50, y: 210, w: 100, h: 200, row: 1}]
 * @example layoutPages([{w: 100, h: 200}, {w: 100, h: 200}], "spread", 10, 4).boxes
 * // [{x: -102, y: 0, w: 100, h: 200, row: 0}, {x: 2, y: 0, w: 100, h: 200, row: 0}]
 */
export function layoutPages(sizes, mode, gap, spreadGap) {
  const rows = layoutRows(sizes.length, mode);
  const boxes = [];
  let y = 0, minX = 0, maxX = 0;
  rows.forEach((row, r) => {
    const height = Math.max(...row.map(i => sizes[i].h));
    const placed = row.length === 2
      ? [-spreadGap / 2 - sizes[row[0]].w, spreadGap / 2]
      : [-sizes[row[0]].w / 2];
    row.forEach((i, k) => {
      const box = {x: placed[k], y: y + (height - sizes[i].h) / 2, w: sizes[i].w, h: sizes[i].h, row: r};
      boxes[i] = box;
      minX = Math.min(minX, box.x);
      maxX = Math.max(maxX, box.x + box.w);
    });
    y += height + gap;
  });
  return {boxes, rows, bounds: {x: minX, y: 0, w: maxX - minX, h: Math.max(0, y - gap)}};
}

/**
 * Pure function. The bounds of one row of boxes.
 *
 * @param {{x, y, w, h}[]} boxes - Page boxes
 * @param {number[]} row - Indices in the row
 * @returns {{x, y, w, h}}
 *
 * @example rowBounds([{x: -102, y: 0, w: 100, h: 200}, {x: 2, y: 0, w: 100, h: 200}], [0, 1]) // {x: -102, y: 0, w: 204, h: 200}
 */
export function rowBounds(boxes, row) {
  const parts = row.map(i => boxes[i]);
  const x = Math.min(...parts.map(b => b.x)), y = Math.min(...parts.map(b => b.y));
  return {x, y, w: Math.max(...parts.map(b => b.x + b.w)) - x, h: Math.max(...parts.map(b => b.y + b.h)) - y};
}

/**
 * Pure function. Keep a viewport over the content: an axis whose content is narrower than the view is centred, a wider one
 * may pan only until the content's edge (plus margin) meets the view's edge.
 *
 * @param {{zoom: number, panX: number, panY: number}} vp - Viewport (screen = world × zoom + pan)
 * @param {{x, y, w, h}} bounds - Content bounds in world space
 * @param {number} viewW - View width in px
 * @param {number} viewH - View height in px
 * @param {number} margin - Screen px allowed past each content edge
 * @returns {{zoom: number, panX: number, panY: number}}
 *
 * @example clampViewport({zoom: 1, panX: 900, panY: 0}, {x: -50, y: 0, w: 100, h: 1000}, 400, 300, 20)
 * // {zoom: 1, panX: 200, panY: 0}  (narrow content: centred)
 * @example clampViewport({zoom: 1, panX: 200, panY: -5000}, {x: -50, y: 0, w: 100, h: 1000}, 400, 300, 20)
 * // {zoom: 1, panX: 200, panY: -720}  (bottom edge + margin meets the view's bottom)
 */
export function clampViewport(vp, bounds, viewW, viewH, margin) {
  const axis = (pan, start, size, view) => {
    const lo = view - margin - (start + size) * vp.zoom, hi = margin - start * vp.zoom;
    return size * vp.zoom + 2 * margin <= view ? (view - size * vp.zoom) / 2 - start * vp.zoom : Math.min(hi, Math.max(lo, pan));
  };
  return {zoom: vp.zoom, panX: axis(vp.panX, bounds.x, bounds.w, viewW), panY: axis(vp.panY, bounds.y, bounds.h, viewH)};
}

/**
 * Pure function. The index of the page that best represents the view: the one whose box covers the view's upper-middle
 * reading line, else the nearest one.
 *
 * @param {{x, y, w, h}[]} boxes - Page boxes in world space
 * @param {number} worldY - World y of the reading line
 * @returns {number} Page index (0 when there are no pages)
 *
 * @example pageAt([{y: 0, h: 100}, {y: 110, h: 100}], 150) // 1
 * @example pageAt([{y: 0, h: 100}, {y: 110, h: 100}], 105) // 0
 */
export function pageAt(boxes, worldY) {
  let best = 0, bestDistance = Infinity;
  boxes.forEach((box, i) => {
    const distance = worldY < box.y ? box.y - worldY : worldY > box.y + box.h ? worldY - box.y - box.h : 0;
    if (distance < bestDistance) { best = i; bestDistance = distance; }
  });
  return best;
}

/**
 * Pure function. The size a page is shown at, in world px (CSS px at 100%), after its rotation.
 *
 * @param {{w: number, h: number}} size - The page's unrotated view box in points
 * @param {number} rotation - Total clockwise rotation in degrees (the file's own plus the user's)
 * @param {number} cssUnits - CSS px per point at 100% (96 / 72)
 * @returns {{w: number, h: number}}
 *
 * @example displayedSize({w: 612, h: 792}, 0, 4 / 3) // {w: 816, h: 1056}
 * @example displayedSize({w: 612, h: 792}, 90, 4 / 3) // {w: 1056, h: 816}
 */
export function displayedSize(size, rotation, cssUnits) {
  const turned = rotation % 180 !== 0;
  return {w: (turned ? size.h : size.w) * cssUnits, h: (turned ? size.w : size.h) * cssUnits};
}

/**
 * Pure function. Where a point in a page's PDF user space lands on the shown page, in world px from the page's top-left.
 *
 * @param {number[]} point - [x, y] in points, y up
 * @param {{w: number, h: number, x: number, y: number}} size - The page's unrotated view box (x, y: its origin)
 * @param {number} rotation - Total clockwise rotation in degrees
 * @param {number} cssUnits - CSS px per point at 100%
 * @returns {number[]} [x, y] in px, y down
 *
 * @example pdfToPage([0, 792], {w: 612, h: 792, x: 0, y: 0}, 0, 1) // [0, 0]  (top-left of an upright page)
 * @example pdfToPage([0, 792], {w: 612, h: 792, x: 0, y: 0}, 90, 1) // [792, 0]  (the top-left corner turns to the top-right)
 * @example pdfToPage([0, 0], {w: 612, h: 792, x: 0, y: 0}, 90, 1) // [0, 0]  (the bottom-left corner turns to the top-left)
 */
export function pdfToPage(point, size, rotation, cssUnits) {
  const u = (point[0] - size.x) * cssUnits, v = (size.y + size.h - point[1]) * cssUnits;
  const W = size.w * cssUnits, H = size.h * cssUnits;
  switch (rotation % 360) {
    case 90: return [H - v, u];
    case 180: return [W - u, H - v];
    case 270: return [v, W - u];
    default: return [u, v];
  }
}

/**
 * Pure function. The zoom that fits a rectangle in a view with a margin around it.
 *
 * @param {{w: number, h: number}} content - Size to fit, in world px
 * @param {number} viewW - View width in px
 * @param {number} viewH - View height in px
 * @param {string} kind - "width" fits the width only; "page" fits the whole rectangle
 * @param {number} margin - Px kept free on each side
 * @returns {number}
 *
 * @example fitZoom({w: 800, h: 1000}, 600, 500, "width", 0) // 0.75
 * @example fitZoom({w: 800, h: 1000}, 600, 500, "page", 0) // 0.5
 * @example fitZoom({w: 800, h: 1000}, 640, 500, "width", 20) // 0.75
 */
export function fitZoom(content, viewW, viewH, kind, margin) {
  const byWidth = (viewW - 2 * margin) / content.w;
  return kind === "page" ? Math.min(byWidth, (viewH - 2 * margin) / content.h) : byWidth;
}
