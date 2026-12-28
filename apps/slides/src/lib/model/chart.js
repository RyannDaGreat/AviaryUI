/**
 * Chart layout: turns a chart element's {chartType, data, options} and its box into drawing primitives (rects, lines,
 * paths, circles, texts) that ChartView draws as SVG. Pure functions only, so thumbnails and print draw the same chart.
 * Colours are theme slots ("accent1", "muted/30"…) resolved by the renderer; texts carry a size in slide units.
 *
 * Also the data grid the data editor shows (categories down, series across) and sample data for new charts.
 */

export const CHART_TYPES = [
  {value: "column", label: "Column", icon: "mdi:chart-bar"},
  {value: "bar", label: "Bar", icon: "mdi:chart-timeline"},
  {value: "line", label: "Line", icon: "mdi:chart-line"},
  {value: "area", label: "Area", icon: "mdi:chart-areaspline"},
  {value: "pie", label: "Pie", icon: "mdi:chart-pie"},
  {value: "donut", label: "Donut", icon: "mdi:chart-donut"},
];

/** Number formats for axis and data labels: value is the stored options.numberFormat. */
export const NUMBER_FORMATS = [
  {value: "", label: "Auto"}, {value: "0", label: "1,234"}, {value: "0.0", label: "1,234.5"}, {value: "0.00", label: "1,234.56"},
  {value: "0%", label: "45%"}, {value: "0.0%", label: "45.5%"}, {value: "$0", label: "$1,234"}, {value: "$0.00", label: "$1,234.56"}, {value: "k", label: "1.2k"},
];

export const LEGEND_POSITIONS = [{value: "bottom", label: "Bottom"}, {value: "top", label: "Top"}, {value: "right", label: "Right"}, {value: "left", label: "Left"}, {value: "none", label: "None"}];

const ACCENTS = 6;  // theme accent slots accent1..accent6
const CHAR_WIDTH = 0.56;  // average glyph width as a share of the font size, for laying out labels without measuring the DOM
const AUTO_DECIMALS = 2;  // "Auto" shows at most two decimals
const GROUP_SHARE = 0.72;  // share of a category's band its bars take; the rest is the gap between categories
const BAR_GAP = 0.08;  // gap between the bars of one category, as a share of a bar
const AREA_INK = 0.35;  // opacity of an area's fill under its line
const DONUT_HOLE = 0.56;  // a donut's hole radius as a share of its outer radius
const MIN_LABELLED_SLICE = 0.04;  // slices smaller than this share of the pie get no percentage (it would not fit)
const TICK_SPACING = 3.2;  // font sizes between value-axis ticks at least, so labels never crowd
const TICK_SPACING_ACROSS = 6;  // the same along a horizontal value axis, whose labels sit side by side
const FIT_SLACK = 0.5;  // slide units of rounding a label may exceed its room by and still count as fitting

/**
 * Pure function. A step of 1, 2, 2.5 or 5 times a power of ten that splits `range` into at most `count` steps.
 *
 * @param {number} range
 * @param {number} count
 * @returns {number}
 *
 * @example niceStep(100, 5) // 20
 * @example niceStep(7, 5) // 2
 * @example niceStep(0.9, 4) // 0.25
 */
export function niceStep(range, count) {
  const raw = range / Math.max(1, count), power = 10 ** Math.floor(Math.log10(raw || 1));
  return [1, 2, 2.5, 5, 10].map(m => m * power).find(step => step >= raw - 1e-12) ?? 10 * power;
}

/**
 * Pure function. An axis covering [lo, hi] in nice steps: bounds on whole steps and the ticks between them. Fixed bounds
 * (axisMin/axisMax) are kept as given.
 *
 * @param {number} lo
 * @param {number} hi
 * @param {number} count - most ticks wanted
 * @param {{min?: number|null, max?: number|null}} [fixed]
 * @returns {{min: number, max: number, step: number, ticks: number[]}}
 *
 * @example niceScale(0, 87, 5) // {min: 0, max: 100, step: 20, ticks: [0, 20, 40, 60, 80, 100]}
 * @example niceScale(-12, 30, 5).ticks // [-20, -10, 0, 10, 20, 30]
 * @example niceScale(0, 87, 5, {max: 90}).max // 90
 */
export function niceScale(lo, hi, count, fixed = {}) {
  if (hi === lo) hi = lo + 1;
  const step = niceStep(hi - lo, count);
  const min = fixed.min ?? Math.floor(lo / step + 1e-9) * step, max = fixed.max ?? Math.ceil(hi / step - 1e-9) * step;
  const ticks = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-9; v += step) ticks.push(Math.round(v / step) * step === 0 ? 0 : Number(v.toPrecision(12)));
  return {min, max, step, ticks};
}

/**
 * Pure function. Group thousands with commas: "1234567.5" -> "1,234,567.5".
 *
 * @example groupThousands("-1234567.50") // "-1,234,567.50"
 */
function groupThousands(text) {
  const [int, frac] = text.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac === undefined ? grouped : `${grouped}.${frac}`;
}

/**
 * Pure function. A number as a chart shows it, in one of NUMBER_FORMATS ("%" appends a percent sign; values are not scaled).
 *
 * @param {number} v
 * @param {string} [format]
 * @returns {string}
 *
 * @example formatNumber(1234.5) // "1,234.5"
 * @example formatNumber(0.125) // "0.13"
 * @example formatNumber(45, "0%") // "45%"
 * @example formatNumber(1234.5, "$0.00") // "$1,234.50"
 * @example formatNumber(-1500, "$0") // "-$1,500"
 * @example formatNumber(1234567, "k") // "1.2M"
 * @example formatNumber(950, "k") // "950"
 */
export function formatNumber(v, format = "") {
  if (!Number.isFinite(v)) return "";
  if (format === "k") {
    const units = [[1e9, "B"], [1e6, "M"], [1e3, "k"]].find(([size]) => Math.abs(v) >= size);
    return units ? `${Number((v / units[0]).toFixed(1))}${units[1]}` : String(Number(v.toFixed(1)));
  }
  const decimals = format ? (format.split(".")[1] ?? "").replace("%", "").length : AUTO_DECIMALS;
  const fixedText = Math.abs(v).toFixed(decimals);
  const body = groupThousands(format ? fixedText : String(Number(fixedText)));
  const sign = v < 0 && Number(fixedText) !== 0 ? "-" : "";
  return `${sign}${format.startsWith("$") ? "$" : ""}${body}${format.endsWith("%") ? "%" : ""}`;
}

/**
 * Pure function. Estimated width of a label in slide units (average glyph width; no DOM needed).
 *
 * @example Math.round(textWidth("Hello", 20)) // 56
 */
export function textWidth(text, size) {
  return String(text).length * size * CHAR_WIDTH;
}

/**
 * Pure function. A label cut with an ellipsis so it fits `maxW` at `size`.
 *
 * @example fitText("Quarterly revenue", 50, 10) // "Quarter…"
 * @example fitText("Q1", 50, 10) // "Q1"
 */
export function fitText(text, maxW, size) {
  const s = String(text);
  if (textWidth(s, size) <= maxW + FIT_SLACK) return s;
  const keep = Math.max(1, Math.floor(maxW / (size * CHAR_WIDTH)) - 1);
  return s.slice(0, keep) + "…";
}

/**
 * Pure function. The colour of series (or pie slice) i: its own colour, else the theme accents in turn (a lighter tint
 * on the second round).
 *
 * @example seriesColor(0) // "accent1"
 * @example seriesColor(7) // "accent2/60"
 * @example seriesColor(2, "#ff0000") // "#ff0000"
 */
export function seriesColor(i, own) {
  if (own) return own;
  const round = Math.floor(i / ACCENTS);
  return `accent${(i % ACCENTS) + 1}${round ? `/${Math.max(20, 100 - round * 40)}` : ""}`;
}

/**
 * Pure function. A smooth SVG path through points (Catmull-Rom turned into cubic Béziers), or straight segments.
 *
 * @param {{x: number, y: number}[]} pts
 * @param {boolean} smooth
 * @returns {string}
 *
 * @example linePath([{x: 0, y: 0}, {x: 10, y: 5}], false) // "M0 0L10 5"
 * @example linePath([{x: 0, y: 0}, {x: 10, y: 0}, {x: 20, y: 0}], true) // "M0 0C1.67 0 6.67 0 10 0C13.33 0 18.33 0 20 0"
 */
export function linePath(pts, smooth) {
  const r = v => Math.round(v * 100) / 100;
  if (!pts.length) return "";
  if (!smooth || pts.length < 3) return pts.map((p, i) => `${i ? "L" : "M"}${r(p.x)} ${r(p.y)}`).join("");
  let d = `M${r(pts[0].x)} ${r(pts[0].y)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = {x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6}, c2 = {x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6};
    d += `C${r(c1.x)} ${r(c1.y)} ${r(c2.x)} ${r(c2.y)} ${r(p2.x)} ${r(p2.y)}`;
  }
  return d;
}

/**
 * Pure function. Lay out legend entries in a box: rows across for top/bottom (wrapping), a column for left/right.
 *
 * @param {{label: string, color: string}[]} entries
 * @param {"top"|"bottom"|"left"|"right"} pos
 * @param {{x: number, y: number, w: number, h: number}} area
 * @param {number} fs - font size
 * @returns {{items: object[], size: number}} items to draw and the room taken (height across, width down)
 *
 * @example legendLayout([{label: "A", color: "accent1"}], "bottom", {x: 0, y: 0, w: 200, h: 100}, 10).size // 15
 */
export function legendLayout(entries, pos, area, fs) {
  const size = fs * 0.85, sw = fs * 0.7, gap = fs * 0.4, spacing = fs * 1.2, rowH = fs * 1.5;
  const widthOf = e => sw + gap + textWidth(e.label, size);
  const items = [];
  const entry = (e, x, y) => {
    items.push({type: "rect", x, y: y - sw / 2, w: sw, h: sw, fill: e.color, rx: sw * 0.2});
    items.push({type: "text", x: x + sw + gap, y, text: e.label, size, fill: "text", anchor: "start"});
  };
  if (pos === "left" || pos === "right") {
    const w = Math.min(area.w * 0.4, Math.max(...entries.map(widthOf)));
    const top = area.y + area.h / 2 - entries.length * rowH / 2 + rowH / 2;
    const x = pos === "left" ? area.x : area.x + area.w - w;
    entries.forEach((e, i) => entry({...e, label: fitText(e.label, w - sw - gap, size)}, x, top + i * rowH));
    return {items, size: w + fs};
  }
  const rows = [[]];
  let used = 0;
  for (const e of entries) {
    const ew = widthOf(e) + spacing;
    if (used + ew > area.w + spacing && rows.at(-1).length) { rows.push([]); used = 0; }
    rows.at(-1).push(e);
    used += ew;
  }
  const height = rows.length * rowH;
  rows.forEach((row, r) => {
    const total = row.reduce((sum, e) => sum + widthOf(e), 0) + spacing * (row.length - 1);
    let x = area.x + (area.w - total) / 2;
    const y = (pos === "top" ? area.y : area.y + area.h - height) + r * rowH + rowH / 2;
    for (const e of row) { entry(e, x, y); x += widthOf(e) + spacing; }
  });
  return {items, size: height};
}

/**
 * Pure function. The drawing primitives of a chart in a w x h box.
 *
 * @param {{chartType: string, data: {categories: string[], series: {name: string, values: number[], color?: string}[]}, options: object}} chart
 * @param {number} w
 * @param {number} h
 * @returns {object[]} items: {type: "rect"|"line"|"path"|"circle"|"text", …}
 *
 * @example chartLayout({chartType: "column", data: {categories: ["A"], series: [{name: "S", values: [3]}]}, options: {}}, 400, 300).some(i => i.type === "rect") // true
 * @example chartLayout({chartType: "pie", data: {categories: ["A", "B"], series: [{name: "S", values: [1, 3]}]}, options: {legend: "none"}}, 400, 300).filter(i => i.type === "path").length // 2
 */
export function chartLayout(chart, w, h) {
  const o = chart.options ?? {};
  const fs = o.fontSize ?? 16, pad = fs * 0.6;
  const items = [];
  const area = {x: pad, y: pad, w: w - 2 * pad, h: h - 2 * pad};
  if (o.title) {
    const size = fs * 1.35;
    items.push({type: "text", x: w / 2, y: area.y + size * 0.6, text: fitText(o.title, area.w, size), size, fill: "text", anchor: "middle", weight: 600});
    area.y += size * 1.6; area.h -= size * 1.6;
  }
  const round = chart.chartType === "pie" || chart.chartType === "donut";
  const data = chart.data ?? {categories: [], series: []};
  const legend = o.legend ?? "bottom";
  if (legend !== "none") {
    const entries = round ? data.categories.map((c, i) => ({label: c, color: seriesColor(i)})) : data.series.map((s, i) => ({label: s.name, color: seriesColor(i, s.color)}));
    const placed = legendLayout(entries, legend, area, fs);
    items.push(...placed.items);
    if (legend === "top") { area.y += placed.size + fs * 0.4; area.h -= placed.size + fs * 0.4; }
    else if (legend === "bottom") area.h -= placed.size + fs * 0.4;
    else if (legend === "left") { area.x += placed.size; area.w -= placed.size; }
    else area.w -= placed.size;
  }
  if (area.w <= 0 || area.h <= 0) return items;
  items.unshift(...(round ? pieItems(data, o, area, fs, chart.chartType === "donut") : axisItems(chart.chartType, data, o, area, fs)));
  return items;
}

/**
 * Pure function. A pie or donut of the first series' values, slices from 12 o'clock clockwise, with optional percentages.
 *
 * @example pieItems({categories: ["A"], series: [{values: [5]}]}, {}, {x: 0, y: 0, w: 100, h: 100}, 10, false).length // 1
 */
function pieItems(data, o, area, fs, donut) {
  const values = (data.series[0]?.values ?? []).map(v => Math.max(0, Number(v) || 0));
  const total = values.reduce((a, b) => a + b, 0);
  const items = [];
  if (!total) return items;
  const r = Math.min(area.w, area.h) / 2 * 0.94, cx = area.x + area.w / 2, cy = area.y + area.h / 2, ri = donut ? r * DONUT_HOLE : 0;
  const pt = (a, rad) => [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad];
  const f = v => Math.round(v * 100) / 100;
  let a0 = -Math.PI / 2;
  values.forEach((v, i) => {
    const share = v / total, a1 = a0 + share * 2 * Math.PI, large = share > 0.5 ? 1 : 0;
    let d;
    if (share >= 1 - 1e-9) {  // one slice is the whole circle: two half arcs (an arc cannot end where it starts)
      d = `M${f(cx - r)} ${f(cy)}A${f(r)} ${f(r)} 0 1 1 ${f(cx + r)} ${f(cy)}A${f(r)} ${f(r)} 0 1 1 ${f(cx - r)} ${f(cy)}Z` + (donut ? `M${f(cx - ri)} ${f(cy)}A${f(ri)} ${f(ri)} 0 1 0 ${f(cx + ri)} ${f(cy)}A${f(ri)} ${f(ri)} 0 1 0 ${f(cx - ri)} ${f(cy)}Z` : "");
    } else {
      const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r);
      d = donut
        ? `M${f(x0)} ${f(y0)}A${f(r)} ${f(r)} 0 ${large} 1 ${f(x1)} ${f(y1)}L${f(pt(a1, ri)[0])} ${f(pt(a1, ri)[1])}A${f(ri)} ${f(ri)} 0 ${large} 0 ${f(pt(a0, ri)[0])} ${f(pt(a0, ri)[1])}Z`
        : `M${f(cx)} ${f(cy)}L${f(x0)} ${f(y0)}A${f(r)} ${f(r)} 0 ${large} 1 ${f(x1)} ${f(y1)}Z`;
    }
    if (v > 0) items.push({type: "path", d, fill: seriesColor(i), stroke: "background", width: Math.max(1, fs * 0.12)});
    if (o.labels && share >= MIN_LABELLED_SLICE) {
      const [lx, ly] = pt((a0 + a1) / 2, donut ? (r + ri) / 2 : r * 0.64);
      items.push({type: "text", x: lx, y: ly, text: o.numberFormat ? formatNumber(v, o.numberFormat) : `${Math.round(share * 100)}%`, size: fs * 0.85, fill: "#ffffff", anchor: "middle", weight: 600});
    }
    a0 = a1;
  });
  if (donut && o.labels) items.push({type: "text", x: cx, y: cy, text: formatNumber(total, o.numberFormat ?? ""), size: Math.min(fs * 2, ri * 0.6), fill: "text", anchor: "middle", weight: 700});
  return items;
}

/**
 * Pure function. Bars, columns, lines or areas on a value axis and a category axis, with gridlines and labels.
 *
 * @example axisItems("line", {categories: ["A", "B"], series: [{name: "S", values: [1, 2]}]}, {}, {x: 0, y: 0, w: 300, h: 200}, 10).some(i => i.type === "path") // true
 */
function axisItems(type, data, o, area, fs) {
  const horizontal = type === "bar", stacked = Boolean(o.stacked) && type !== "line";
  const cats = data.categories, series = data.series, n = Math.max(1, cats.length);
  const num = v => Number(v) || 0;
  let lo = 0, hi = 0;
  cats.forEach((_, c) => {
    if (stacked) {
      lo = Math.min(lo, series.reduce((sum, s) => sum + Math.min(0, num(s.values[c])), 0));
      hi = Math.max(hi, series.reduce((sum, s) => sum + Math.max(0, num(s.values[c])), 0));
    } else for (const s of series) { lo = Math.min(lo, num(s.values[c])); hi = Math.max(hi, num(s.values[c])); }
  });
  const labelSize = fs * 0.8, fmt = o.numberFormat ?? "";
  const axisLen = horizontal ? area.w : area.h;
  const fixed = {min: o.axisMin ?? null, max: o.axisMax ?? null};
  const scale = niceScale(fixed.min ?? lo, fixed.max ?? hi, Math.max(2, Math.floor(axisLen / (fs * (horizontal ? TICK_SPACING_ACROSS : TICK_SPACING)))), fixed);
  const valueLabelW = Math.max(...scale.ticks.map(t => textWidth(formatNumber(t, fmt), labelSize)));
  const plot = {...area};
  if (horizontal) {
    const catW = Math.min(area.w * 0.35, Math.max(...cats.map(c => textWidth(c, labelSize)), 0) + fs * 0.6);
    plot.x += catW; plot.w -= catW; plot.h -= fs * 1.6;
  } else {
    plot.x += valueLabelW + fs * 0.6; plot.w -= valueLabelW + fs * 0.6; plot.h -= fs * 1.6;
  }
  const items = [];
  const span = scale.max - scale.min || 1;
  const toV = v => horizontal ? plot.x + (v - scale.min) / span * plot.w : plot.y + plot.h - (v - scale.min) / span * plot.h;
  const band = (horizontal ? plot.h : plot.w) / n;
  const bandStart = c => (horizontal ? plot.y : plot.x) + c * band;

  for (const t of scale.ticks) {  // gridlines and value labels
    const p = toV(t);
    if (o.gridlines !== false && t !== 0) items.push(horizontal ? {type: "line", x1: p, y1: plot.y, x2: p, y2: plot.y + plot.h, stroke: "muted/25", width: 1} : {type: "line", x1: plot.x, y1: p, x2: plot.x + plot.w, y2: p, stroke: "muted/25", width: 1});
    items.push(horizontal ? {type: "text", x: p, y: plot.y + plot.h + fs * 0.9, text: formatNumber(t, fmt), size: labelSize, fill: "muted", anchor: "middle"}
      : {type: "text", x: plot.x - fs * 0.45, y: p, text: formatNumber(t, fmt), size: labelSize, fill: "muted", anchor: "end"});
  }
  cats.forEach((c, i) => {  // category labels
    const mid = bandStart(i) + band / 2;
    items.push(horizontal ? {type: "text", x: plot.x - fs * 0.45, y: mid, text: fitText(c, plot.x - area.x - fs * 0.6, labelSize), size: labelSize, fill: "muted", anchor: "end"}
      : {type: "text", x: mid, y: plot.y + plot.h + fs * 0.9, text: fitText(c, band * 0.96, labelSize), size: labelSize, fill: "muted", anchor: "middle"});
  });

  const base = toV(Math.min(Math.max(0, scale.min), scale.max));
  if (type === "bar" || type === "column") {
    const group = band * GROUP_SHARE, count = stacked ? 1 : Math.max(1, series.length), barW = group / count;
    const pos = cats.map(() => 0), neg = cats.map(() => 0);
    series.forEach((s, si) => cats.forEach((_, c) => {
      const v = num(s.values[c]);
      let from = 0, to = v;
      if (stacked) { const acc = v >= 0 ? pos : neg; from = acc[c]; to = acc[c] + v; acc[c] = to; }
      const a = toV(Math.min(Math.max(from, scale.min), scale.max)), b = toV(Math.min(Math.max(to, scale.min), scale.max));
      const along = bandStart(c) + (band - group) / 2 + (stacked ? 0 : si * barW) + barW * BAR_GAP / 2, thick = barW * (1 - BAR_GAP);
      const rx = Math.min(thick * 0.1, fs * 0.15);
      items.push(horizontal ? {type: "rect", x: Math.min(a, b), y: along, w: Math.abs(b - a), h: thick, fill: seriesColor(si, s.color), rx}
        : {type: "rect", x: along, y: Math.min(a, b), w: thick, h: Math.abs(b - a), fill: seriesColor(si, s.color), rx});
      const roomy = !stacked || Math.abs(b - a) >= labelSize * 1.2 && (horizontal || thick >= textWidth(formatNumber(v, fmt), labelSize));  // a stacked segment too small for its label shows none
      if (o.labels && v !== 0 && roomy) {
        const text = formatNumber(v, fmt), mid = along + thick / 2;
        if (stacked) items.push(horizontal ? {type: "text", x: (a + b) / 2, y: mid, text, size: labelSize, fill: "#ffffff", anchor: "middle", weight: 600}
          : {type: "text", x: mid, y: (a + b) / 2, text, size: labelSize, fill: "#ffffff", anchor: "middle", weight: 600});
        else items.push(horizontal ? {type: "text", x: b + (v >= 0 ? fs * 0.3 : -fs * 0.3), y: mid, text, size: labelSize, fill: "text", anchor: v >= 0 ? "start" : "end"}
          : {type: "text", x: mid, y: b + (v >= 0 ? -fs * 0.55 : fs * 0.55), text, size: labelSize, fill: "text", anchor: "middle"});
      }
    }));
  } else {
    const acc = cats.map(() => 0);
    const layers = series.map((s, si) => {
      const lower = acc.slice();
      const pts = cats.map((_, c) => {
        const v = num(s.values[c]) + (stacked ? acc[c] : 0);
        if (stacked) acc[c] = v;
        return {x: bandStart(c) + band / 2, y: toV(Math.min(Math.max(v, scale.min), scale.max)), v: num(s.values[c])};
      });
      return {s, si, pts, lower: lower.map((v, c) => ({x: bandStart(c) + band / 2, y: stacked ? toV(Math.min(Math.max(v, scale.min), scale.max)) : base}))};
    });
    const lineW = Math.max(2, fs * 0.18);
    if (type === "area") for (const {s, si, pts, lower} of layers) {
      const top = linePath(pts, o.smooth), back = linePath([...lower].reverse(), o.smooth).replace(/^M/, "L");
      items.push({type: "path", d: `${top}${back}Z`, fill: seriesColor(si, s.color), opacity: stacked ? 0.85 : AREA_INK});
    }
    for (const {s, si, pts} of layers) {
      const color = seriesColor(si, s.color);
      items.push({type: "path", d: linePath(pts, o.smooth), fill: "none", stroke: color, width: lineW});
      if (type === "line" && o.markers !== false) for (const p of pts) items.push({type: "circle", cx: p.x, cy: p.y, r: fs * 0.26, fill: "background", stroke: color, width: lineW * 0.8});
      if (o.labels) for (const p of pts) items.push({type: "text", x: p.x, y: p.y - fs * 0.75, text: formatNumber(p.v, fmt), size: labelSize, fill: "text", anchor: "middle"});
    }
  }
  items.push(horizontal ? {type: "line", x1: base, y1: plot.y, x2: base, y2: plot.y + plot.h, stroke: "muted/60", width: 1.5}
    : {type: "line", x1: plot.x, y1: base, x2: plot.x + plot.w, y2: base, stroke: "muted/60", width: 1.5});
  return items;
}

// ---- the data grid of the data editor ----

/**
 * Pure function. Chart data as a grid of strings: row 0 holds series names (cell [0][0] is blank), column 0 the categories.
 *
 * @example gridFromData({categories: ["Q1"], series: [{name: "North", values: [12]}]}) // [["", "North"], ["Q1", "12"]]
 */
export function gridFromData(data) {
  return [["", ...data.series.map(s => s.name)], ...data.categories.map((c, r) => [c, ...data.series.map(s => s.values[r] === undefined || s.values[r] === null ? "" : String(s.values[r]))])];
}

/**
 * Pure function. A number typed into a grid cell ("1,234", "$12", "45%", " 7 "), or null when blank or not a number.
 *
 * @example parseNumber("1,234.5") // 1234.5
 * @example parseNumber("$12") // 12
 * @example parseNumber("abc") // null
 */
export function parseNumber(text) {
  const cleaned = String(text).replace(/[,$%\s]/g, "");
  if (!cleaned) return null;
  const v = Number(cleaned);
  return Number.isFinite(v) ? v : null;
}

/**
 * Pure function. Chart data from a grid (gridFromData's layout). Series keep their own colours by position.
 *
 * @param {string[][]} grid
 * @param {object[]} [old] - the previous series, whose colours carry over
 * @returns {{categories: string[], series: object[]}}
 *
 * @example dataFromGrid([["", "North"], ["Q1", "12"]]) // {categories: ["Q1"], series: [{name: "North", values: [12]}]}
 */
export function dataFromGrid(grid, old = []) {
  const names = grid[0].slice(1);
  return {
    categories: grid.slice(1).map(row => row[0]),
    series: names.map((name, i) => ({name, values: grid.slice(1).map(row => parseNumber(row[i + 1] ?? "") ?? 0), ...(old[i]?.color ? {color: old[i].color} : {})})),
  };
}

/**
 * Pure function. Paste tab-separated text (rows on lines, as spreadsheets copy) into the grid at row r, column c,
 * growing it as needed.
 *
 * @example pasteGrid([["", "A"], ["x", "1"]], 1, 1, "5\t6\n7\t8") // [["", "A", ""], ["x", "5", "6"], ["", "7", "8"]]
 */
export function pasteGrid(grid, r, c, text) {
  const rows = text.replace(/\r/g, "").replace(/\n$/, "").split("\n").map(line => line.split("\t"));
  const height = Math.max(grid.length, r + rows.length), width = Math.max(grid[0].length, c + Math.max(...rows.map(row => row.length)));
  const out = Array.from({length: height}, (_, i) => Array.from({length: width}, (_, j) => grid[i]?.[j] ?? ""));
  rows.forEach((row, i) => row.forEach((cell, j) => { out[r + i][c + j] = cell.trim(); }));
  return out;
}

/**
 * Pure function. Good-looking sample data for a new chart of a type.
 *
 * @param {string} type - a CHART_TYPES value
 * @returns {{categories: string[], series: object[]}}
 *
 * @example sampleData("pie").series.length // 1
 * @example sampleData("column").categories // ["Q1", "Q2", "Q3", "Q4"]
 */
export function sampleData(type) {
  if (type === "pie" || type === "donut") return {categories: ["Product", "Services", "Support", "Training"], series: [{name: "Revenue share", values: [42, 28, 18, 12]}]};
  if (type === "line" || type === "area") return {categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
    series: [{name: "Visitors", values: [32, 41, 38, 52, 61, 74]}, {name: "Sign-ups", values: [12, 15, 19, 22, 30, 37]}]};
  return {categories: ["Q1", "Q2", "Q3", "Q4"], series: [{name: "North", values: [42, 51, 47, 63]}, {name: "South", values: [35, 38, 46, 52]}, {name: "West", values: [22, 30, 37, 41]}]};
}
