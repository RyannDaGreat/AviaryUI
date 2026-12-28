// Vector charts and the map illustration. All drawing is real vector paths and real text.
import { C, drawText, rect, line, arcPath, roundedRect, withClipRect } from './pdfkit.mjs';
import { fbm, makeRng } from './noise.mjs';

const AXIS_FONT_SIZE = 7.5;
const PLOT_PAD = { left: 30, right: 10, top: 22, bottom: 20 }; // room for tick labels and legend

/**
 * Pure function. Evenly spaced tick values from min to max inclusive.
 *
 * @example ticks(0, 100, 25) // [0, 25, 50, 75, 100]
 */
export function ticks(min, max, step) {
  const out = [];
  for (let v = min; v <= max + step * 1e-6; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

/**
 * Pure function. Linear map from [a0, a1] to [b0, b1].
 *
 * @example remap(5, 0, 10, 100, 200) // 150
 */
export const remap = (v, a0, a1, b0, b1) => b0 + ((v - a0) / (a1 - a0)) * (b1 - b0);

/**
 * Command. Draws a legend row of colour swatches + labels, right-aligned to xRight.
 */
function legend(page, F, items, xRight, y) {
  const GAP = 12, SW = 7;
  const widths = items.map((it) => SW + 4 + F.sans.widthOfTextAtSize(it.name, AXIS_FONT_SIZE));
  let x = xRight - widths.reduce((a, b) => a + b, 0) - GAP * (items.length - 1);
  items.forEach((it, i) => {
    if (it.dash) line(page, x, y + 2.5, x + SW, y + 2.5, it.color, 1.6, { dashArray: [2, 1.5] });
    else rect(page, x, y, SW, SW * 0.72, it.color);
    drawText(page, it.name, { x: x + SW + 4, y, font: F.sans, size: AXIS_FONT_SIZE, color: C.slate });
    x += widths[i] + GAP;
  });
}

/**
 * Command. Horizontal gridlines with left tick labels.
 */
function grid(page, F, { x0, x1, y0, y1, min, max, step, format = String, side = 'left' }) {
  for (const v of ticks(min, max, step)) {
    const y = remap(v, min, max, y0, y1);
    if (side === 'left') line(page, x0, y, x1, y, v === min ? C.slate : C.rule, v === min ? 0.7 : 0.4);
    const tx = side === 'left' ? x0 - 5 : x1 + 5;
    drawText(page, format(v), { x: tx, y: y - 2.5, font: F.sans, size: AXIS_FONT_SIZE, color: C.muted, align: side === 'left' ? 'right' : 'left' });
  }
}

/**
 * Command. Grouped bar chart.
 *
 * @param {{x: number, yTop: number, w: number, h: number, labels: string[],
 *   series: Array<{name: string, color: any, values: number[]}>, min?: number, max: number, step: number,
 *   format?: (v: number) => string, highlight?: number, title?: string}} o
 */
export function barChart(page, F, o) {
  const { x, yTop, w, h, labels, series, max, step, format = String, highlight = -1 } = o;
  const x0 = x + PLOT_PAD.left, x1 = x + w - PLOT_PAD.right;
  const y0 = yTop - h + PLOT_PAD.bottom, y1 = yTop - PLOT_PAD.top;
  grid(page, F, { x0, x1, y0, y1, min: 0, max, step, format });
  const slot = (x1 - x0) / labels.length;
  const BAR_FILL = 0.68; // fraction of a slot covered by the bar group
  const bw = (slot * BAR_FILL) / series.length;
  labels.forEach((lab, i) => {
    const gx = x0 + slot * i + (slot * (1 - BAR_FILL)) / 2;
    series.forEach((s, k) => {
      const v = s.values[i];
      const top = remap(v, 0, max, y0, y1);
      const col = highlight === i && series.length === 1 ? C.coral : s.color;
      rect(page, gx + k * bw, y0, bw - (series.length > 1 ? 1 : 0), top - y0, col);
      if (highlight === i) drawText(page, format(v), { x: gx + k * bw + bw / 2, y: top + 4, font: F.sansSemi, size: AXIS_FONT_SIZE, color: C.ink, align: 'center' });
    });
    drawText(page, lab, { x: x0 + slot * (i + 0.5), y: y0 - 12, font: F.sans, size: AXIS_FONT_SIZE, color: C.muted, align: 'center' });
  });
  if (o.title) drawText(page, o.title, { x, y: yTop - 8, font: F.sansSemi, size: 8, color: C.ink });
  legend(page, F, series.map((s) => ({ name: s.name, color: s.color })), x1, yTop - 8);
}

/**
 * Command. Line chart with optional shaded band, area fill and a second (right) axis.
 *
 * @param {{x: number, yTop: number, w: number, h: number, labels: string[],
 *   left: {min: number, max: number, step: number, format?: Function}, right?: {min: number, max: number, step: number, format?: Function},
 *   series: Array<{name: string, color: any, values: number[], axis?: 'left'|'right', dash?: boolean, area?: boolean}>,
 *   band?: {lo: number[], hi: number[], color: any, name: string}, title?: string, labelEvery?: number}} o
 */
export function lineChart(page, F, o) {
  const { x, yTop, w, h, labels, left, right, series, band, labelEvery = 1 } = o;
  const x0 = x + PLOT_PAD.left, x1 = x + w - (right ? PLOT_PAD.left : PLOT_PAD.right);
  const y0 = yTop - h + PLOT_PAD.bottom, y1 = yTop - PLOT_PAD.top;
  grid(page, F, { x0, x1, y0, y1, ...left });
  if (right) grid(page, F, { x0, x1, y0, y1, ...right, side: 'right' });
  const px = (i) => remap(i, 0, labels.length - 1, x0 + 6, x1 - 6);
  const py = (v, axis) => { const a = axis === 'right' ? right : left; return remap(v, a.min, a.max, y0, y1); };
  // SVG paths are drawn with origin at (0, page top) so we can use page coordinates with a flipped y
  const H = page.getHeight();
  const svg = (pts) => pts.map(([a, b], i) => `${i ? 'L' : 'M'} ${a.toFixed(2)} ${(H - b).toFixed(2)}`).join(' ');
  if (band) {
    const top = band.hi.map((v, i) => [px(i), py(v)]);
    const bottom = band.lo.map((v, i) => [px(i), py(v)]).reverse();
    page.drawSvgPath(svg([...top, ...bottom]) + ' Z', { x: 0, y: H, color: band.color, opacity: 0.35, borderWidth: 0 });
  }
  for (const s of series) {
    const pts = s.values.map((v, i) => [px(i), py(v, s.axis)]);
    if (s.area) page.drawSvgPath(svg([[pts[0][0], y0], ...pts, [pts[pts.length - 1][0], y0]]) + ' Z', { x: 0, y: H, color: s.color, opacity: 0.12, borderWidth: 0 });
    page.drawSvgPath(svg(pts), { x: 0, y: H, borderColor: s.color, borderWidth: 1.6, borderLineCap: 1, ...(s.dash ? { borderDashArray: [3, 2] } : {}) });
    if (!s.dash) for (const [a, b] of pts) page.drawCircle({ x: a, y: b, size: 1.9, color: C.white, borderColor: s.color, borderWidth: 1.1 });
  }
  labels.forEach((lab, i) => {
    if (i % labelEvery) return;
    drawText(page, lab, { x: px(i), y: y0 - 12, font: F.sans, size: AXIS_FONT_SIZE, color: C.muted, align: 'center' });
  });
  if (o.title) drawText(page, o.title, { x, y: yTop - 8, font: F.sansSemi, size: 8, color: C.ink });
  const items = series.map((s) => ({ name: s.name, color: s.color, dash: s.dash }));
  if (band) items.push({ name: band.name, color: band.color });
  legend(page, F, items, x1, yTop - 8);
}

/**
 * Command. Donut chart with a centre label and a legend to its right.
 *
 * @param {{cx: number, cy: number, r: number, thickness: number, data: Array<{label: string, value: number, color: any}>,
 *   centerValue: string, centerLabel: string, legendX?: number, format?: (v: number, share: number) => string}} o
 */
export function donutChart(page, F, o) {
  const { cx, cy, r, thickness, data, centerValue, centerLabel, format = (v, share) => `${Math.round(share * 100)}%` } = o;
  const total = data.reduce((a, d) => a + d.value, 0);
  const GAP = 0.018; // radians of white space between slices
  let a = 0;
  for (const d of data) {
    const span = (d.value / total) * Math.PI * 2;
    page.drawSvgPath(arcPath(r, r - thickness, a + GAP / 2, a + span - GAP / 2), { x: cx, y: cy, color: d.color, borderWidth: 0 });
    a += span;
  }
  drawText(page, centerValue, { x: cx, y: cy - 2, font: F.display, size: r * 0.42, color: C.navy, align: 'center' });
  drawText(page, centerLabel, { x: cx, y: cy - r * 0.32, font: F.sans, size: 7, color: C.muted, align: 'center', tracking: 0.6 });
  if (o.legendX === undefined) return;
  const ROW = 15;
  let y = cy + (data.length * ROW) / 2 - 9;
  for (const d of data) {
    roundedRect(page, o.legendX, y - 1, 8, 8, 2, d.color);
    drawText(page, d.label, { x: o.legendX + 14, y, font: F.sans, size: 8.5, color: C.ink });
    drawText(page, format(d.value, d.value / total), { x: o.legendX + 150, y, font: F.sansSemi, size: 8.5, color: C.ink, align: 'right' });
    y -= ROW;
  }
}

/**
 * Pure function. SVG path of a closed, noisy blob (island outline) in SVG (y-down) coordinates.
 *
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {number} seed
 * @param {{wobble?: number, points?: number, stretch?: number, bumps?: Array<{angle: number, width: number, gain: number}>}} [o]
 *   bumps push the outline out around an angle (radians, 0 = east, counter-clockwise) to form capes and peninsulas.
 * @returns {string}
 *
 * @example blobPath(0, 0, 10, 1, {points: 4}).split('L').length // 4
 */
export function blobPath(cx, cy, radius, seed, { wobble = 0.22, points = 220, stretch = 1, bumps = [] } = {}) {
  const pts = [];
  for (let i = 0; i < points; i++) {
    const t = (i / points) * Math.PI * 2;
    const n = fbm(Math.cos(t) * 1.6 + 10, Math.sin(t) * 1.6 + 10, seed, 6);
    const bump = bumps.reduce((acc, b) => {
      const d = Math.atan2(Math.sin(t - b.angle), Math.cos(t - b.angle));
      return acc + b.gain * Math.exp(-(d * d) / (2 * b.width * b.width));
    }, 0);
    const r = radius * (1 + wobble * n + bump);
    pts.push(`${(cx + Math.cos(t) * r * stretch).toFixed(2)} ${(cy - Math.sin(t) * r).toFixed(2)}`);
  }
  return `M ${pts.join(' L ')} Z`;
}

/**
 * Command. Draws the fictional map of the Kestrel Coast field area.
 *
 * @param {{x: number, yTop: number, w: number, h: number}} box
 */
export function drawFieldMap(page, F, { x, yTop, w, h }) {
  const y = yTop - h;
  withClipRect(page, x, y, w, h, () => {
    rect(page, x, y, w, h, C.mist);
    // bathymetry: soft rings around the coast
    const cx = w * 0.36, cy = h * 0.58, R = h * 0.42;
    const bumps = [{ angle: -0.35, width: 0.18, gain: 0.55 }, { angle: 0.9, width: 0.25, gain: 0.25 }, { angle: 2.6, width: 0.4, gain: 0.2 }];
    for (const [k, col] of [[1.75, hexMix(0.25)], [1.45, hexMix(0.5)], [1.2, hexMix(0.75)]]) {
      page.drawSvgPath(blobPath(cx, cy, R * k, 7, { bumps, wobble: 0.18 }), { x, y: yTop, color: col, borderWidth: 0 });
    }
    // graticule
    for (let gx = 0; gx <= w; gx += w / 6) line(page, x + gx, y, x + gx, yTop, C.white, 0.5, { dashArray: [1.5, 2.5] });
    for (let gy = 0; gy <= h; gy += h / 4) line(page, x, y + gy, x + w, y + gy, C.white, 0.5, { dashArray: [1.5, 2.5] });
    // ice shelf, then land with topographic contours
    page.drawSvgPath(blobPath(cx, cy, R * 1.08, 3, { bumps, wobble: 0.16 }), { x, y: yTop, color: C.frost, borderColor: C.glacier, borderWidth: 0.6, borderDashArray: [2, 1.5] });
    page.drawSvgPath(blobPath(cx, cy, R, 3, { bumps }), { x, y: yTop, color: C.white, borderColor: C.ocean, borderWidth: 0.9 });
    for (const k of [0.78, 0.58, 0.4, 0.24]) {
      page.drawSvgPath(blobPath(cx - (1 - k) * 8, cy - (1 - k) * 6, R * k, 3 + Math.round(k * 10), { bumps: bumps.map((b) => ({ ...b, gain: b.gain * k })) }), { x, y: yTop, borderColor: C.glacier, borderWidth: 0.5 });
    }
    // rock outcrops and small islands
    const rng = makeRng(11);
    for (let i = 0; i < 7; i++) {
      const ox = cx + (rng() - 0.5) * R * 1.1, oy = cy + (rng() - 0.5) * R * 0.9;
      page.drawSvgPath(blobPath(ox, oy, 3 + rng() * 5, 20 + i, { wobble: 0.5, points: 40 }), { x, y: yTop, color: hexRock(), borderWidth: 0 });
    }
    const islands = [[w * 0.78, h * 0.3, 9], [w * 0.86, h * 0.42, 6], [w * 0.68, h * 0.5, 5], [w * 0.93, h * 0.56, 4]];
    islands.forEach(([ix, iy, r], i) => page.drawSvgPath(blobPath(ix, iy, r, 40 + i, { wobble: 0.35, points: 60 }), { x, y: yTop, color: C.white, borderColor: C.ocean, borderWidth: 0.7 }));
    // foraging transects
    const station = [cx + R * 0.95, cy + R * 0.32];
    const transects = [[w * 0.97, h * 0.92, 'T1'], [w * 0.98, h * 0.6, 'T2'], [w * 0.62, h * 0.97, 'T3']];
    for (const [tx, ty, label] of transects) {
      line(page, x + station[0], yTop - station[1], x + tx, yTop - ty, C.ocean, 0.9, { dashArray: [4, 2.5] });
      drawText(page, label, { x: x + tx - 14, y: yTop - ty + 4, font: F.sansSemi, size: 7, color: C.ocean });
    }
    // colonies
    const colonies = [[cx + R * 1.5, cy - R * 0.2, 'Cape Marrow', 6], [cx + R * 0.5, cy + R * 0.8, 'Skua Point', 4], [w * 0.78, h * 0.3, 'Gannet Is.', 3.5]];
    for (const [px, py, name, r] of colonies) {
      page.drawCircle({ x: x + px, y: yTop - py, size: r, color: C.navy, opacity: 0.85, borderColor: C.white, borderWidth: 0.8 });
      drawText(page, name, { x: x + px + r + 3, y: yTop - py - 2.5, font: F.sansMedium, size: 7, color: C.navy });
    }
    // station marker
    page.drawCircle({ x: x + station[0], y: yTop - station[1], size: 5, color: C.coral, borderColor: C.white, borderWidth: 1.2 });
    drawText(page, 'HALVORSEN RIDGE', { x: x + station[0] - 8, y: yTop - station[1] - 14, font: F.sansBold, size: 6.5, color: C.coral, tracking: 0.5, align: 'right' });
    drawText(page, 'STATION', { x: x + station[0] - 8, y: yTop - station[1] - 21.5, font: F.sansBold, size: 6.5, color: C.coral, tracking: 0.5, align: 'right' });
    drawText(page, 'Kestrel Sound', { x: x + w * 0.72, y: y + h * 0.58, font: F.displayItalic, size: 11, color: C.ocean });
    drawText(page, 'HALVORSEN ICE PIEDMONT', { x: x + cx - 20, y: yTop - cy + R * 0.72, font: F.sansSemi, size: 6.5, color: C.muted, tracking: 1.2, align: 'center' });
  });
  // north arrow, scale bar, legend and frame (outside the clip so they stay crisp)
  const nx = x + 22, ny = yTop - 40;
  page.drawSvgPath('M 0 -16 L 6 6 L 0 2 L -6 6 Z', { x: nx, y: ny, color: C.navy, borderWidth: 0 });
  drawText(page, 'N', { x: nx, y: ny + 19, font: F.sansBold, size: 8, color: C.navy, align: 'center' });
  const sx = x + 14, sy = y + 14, SEG = 22;
  for (let i = 0; i < 4; i++) rect(page, sx + i * SEG, sy, SEG, 3.5, i % 2 ? C.white : C.navy, { borderColor: C.navy, borderWidth: 0.5 });
  for (const [i, t] of [[0, '0'], [2, '5'], [4, '10 km']]) drawText(page, t, { x: sx + i * SEG, y: sy + 7, font: F.sans, size: 6.5, color: C.navy, align: i === 4 ? 'left' : 'center' });
  const lx = x + w - 118, ly = yTop - 14;
  roundedRect(page, lx - 8, ly - 50, 120, 58, 3, C.white, { opacity: 0.92 });
  const rows = [[C.coral, 'Research station'], [C.navy, 'Adélie colony'], [C.ocean, 'GPS transect'], [C.glacier, 'Ice shelf edge']];
  rows.forEach(([col, label], i) => {
    const yy = ly - 6 - i * 12;
    if (i === 2) line(page, lx, yy + 2.5, lx + 10, yy + 2.5, col, 1, { dashArray: [3, 2] });
    else if (i === 3) rect(page, lx, yy, 10, 5, C.frost, { borderColor: col, borderWidth: 0.6 });
    else page.drawCircle({ x: lx + 5, y: yy + 2.5, size: 3, color: col });
    drawText(page, label, { x: lx + 16, y: yy, font: F.sans, size: 7, color: C.ink });
  });
  page.drawRectangle({ x, y, width: w, height: h, borderColor: C.rule, borderWidth: 0.6 });
}

// Bathymetry tints between sea (mist) and deeper ocean blue.
function hexMix(t) {
  const a = C.mist, b = C.glacier;
  return { type: 'RGB', red: a.red + (b.red - a.red) * t, green: a.green + (b.green - a.green) * t, blue: a.blue + (b.blue - a.blue) * t };
}
const hexRock = () => ({ type: 'RGB', red: 0.62, green: 0.58, blue: 0.54 });

/**
 * Command. One horizontal bar split into labelled shares (a 100% stacked bar), with a value and a label under each segment.
 *
 * @param {{x: number, yTop: number, w: number, data: Array<{label: string, value: number, color: any}>, barHeight?: number, title?: string}} o
 *   Values are percentages that add up to 100.
 */
export function shareBar(page, F, { x, yTop, w, data, barHeight = 34, title }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const barTop = yTop - (title ? 26 : 12);
  if (title) drawText(page, title, { x, y: yTop - 10, font: F.sansSemi, size: 8, color: C.ink });
  let cursor = x;
  const GAP = 1.5; // white seam between segments
  for (const d of data) {
    const segW = (d.value / total) * w;
    rect(page, cursor, barTop - barHeight, segW - GAP, barHeight, d.color);
    if (segW > 40) drawText(page, `${d.value}%`, { x: cursor + 8, y: barTop - barHeight / 2 - 4, font: F.sansBold, size: 11, color: C.white });
    cursor += segW;
  }
  const colW = w / data.length;
  const LABEL_TOP = 22; // distance from the bar bottom to the swatch row
  data.forEach((d, i) => {
    const lx = x + colW * i;
    roundedRect(page, lx, barTop - barHeight - LABEL_TOP, 8, 8, 2, d.color);
    drawText(page, d.label, { x: lx + 14, y: barTop - barHeight - LABEL_TOP, font: F.sansMedium, size: 8, color: C.ink });
    drawText(page, `${d.value}% of supply`, { x: lx + 14, y: barTop - barHeight - LABEL_TOP - 11, font: F.sans, size: 7.5, color: C.muted });
  });
}
