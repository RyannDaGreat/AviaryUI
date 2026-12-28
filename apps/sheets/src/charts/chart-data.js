/**
 * Chart data: from a Chart spec (doc.js) and the cell values of its range to series, and from those to a Chart.js config.
 * Everything here is pure; ChartView.svelte is the thin glue that hands chartConfig() to Chart.js.
 */
import {chartPalette, withAlpha, mixHex} from "./palette.js";

/**
 * @typedef {number|string|boolean|null|undefined|{error: string}} CellValue
 * @typedef {{labels: string[], series: Array<{name: string, values: Array<number|null>}>, points?: Array<Array<{x: number, y: number}>>}} ChartData
 *          points: scatter only, one list per series (pairs where x or y is not a number are left out)
 * @typedef {{mode: 'light'|'dark', text: string, muted: string, line: string, panel: string, font: string}} ChartTheme
 */

const isNumber = v => typeof v === "number" && Number.isFinite(v);
const isText = v => typeof v === "string" && v !== "";
const isEmpty = v => v === null || v === undefined || v === "";

/**
 * Pure function. The text a cell shows as a label or series name.
 *
 * @param {CellValue} v
 * @returns {string}
 *
 * @example cellText("Jan") // "Jan"
 * @example cellText(2024) // "2024"
 * @example cellText(true) // "TRUE"
 * @example cellText({error: "#REF!"}) // "#REF!"
 * @example cellText(null) // ""
 */
export function cellText(v) {
  if (isEmpty(v)) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "object") return String(v.error);
  return String(v);
}

/**
 * Pure function. A rectangular copy of a grid without its trailing empty rows and columns: a whole-column range ("A:C")
 * would otherwise plot a million empty categories. Short rows are padded with null.
 *
 * @param {CellValue[][]} grid
 * @returns {CellValue[][]}
 *
 * @example trimGrid([["a", 1, null], [null, null, null]]) // [["a", 1]]
 * @example trimGrid([[1], [2, 3]]) // [[1, null], [2, 3]]
 */
export function trimGrid(grid) {
  const rows = grid.map(row => [...row]);
  while (rows.length && rows.at(-1).every(isEmpty)) rows.pop();
  let width = Math.max(0, ...rows.map(row => row.length));
  while (width && rows.every(row => isEmpty(row[width - 1]))) width--;
  return rows.map(row => Array.from({length: width}, (_, c) => row[c] ?? null));
}

/**
 * Pure function. Rows become columns.
 *
 * @param {CellValue[][]} grid - Rectangular
 * @returns {CellValue[][]}
 *
 * @example transpose([[1, 2, 3], [4, 5, 6]]) // [[1, 4], [2, 5], [3, 6]]
 */
export const transpose = grid => (grid[0] ?? []).map((_, c) => grid.map(row => row[c]));

/**
 * Pure function. Which headers a series-in-columns grid has. headers false: none; true: a first row of series names and (not
 * for scatter) a first column of labels, even when the labels are numbers (years). Otherwise, like Excel: an empty top-left
 * cell makes the first row and column headers; a first column of text (below the first row) holds the labels; the first
 * row holds the series names when it has text (always when headers is true). Scatter's first column is x unless it is
 * text, so an empty top-left cell alone does not make it labels.
 *
 * @param {CellValue[][]} grid - Rectangular, trimmed
 * @param {boolean|undefined} headers - Chart.headers
 * @param {boolean} scatter
 * @returns {{namesRow: boolean, labelsCol: boolean}}
 *
 * @example detectHeaders([["Month", "Sales"], ["Jan", 5], ["Feb", 7]], undefined, false) // {namesRow: true, labelsCol: true}
 * @example detectHeaders([[1, 2], [3, 4]], undefined, false) // {namesRow: false, labelsCol: false}
 * @example detectHeaders([[null, "A"], [1, 2]], undefined, true) // {namesRow: true, labelsCol: false}
 * @example detectHeaders([["Year", "Sales"], [2024, 5], [2025, 7]], true, false) // {namesRow: true, labelsCol: true}
 */
export function detectHeaders(grid, headers, scatter) {
  if (headers === false || !grid.length) return {namesRow: false, labelsCol: false};
  const cols = grid[0].length, cornerEmpty = isEmpty(grid[0][0]);
  const firstColBody = grid.slice(1).map(row => row[0]);
  const textColumn = firstColBody.some(isText) && !firstColBody.some(isNumber);
  const labelsCol = cols > 1 && (textColumn || ((cornerEmpty || headers === true) && !scatter));
  const namesRow = grid.length > 1 && (headers === true || cornerEmpty || grid[0].slice(labelsCol ? 1 : 0).some(isText));
  return {namesRow, labelsCol};
}

/**
 * Pure function. The labels and series of a chart from the cell values of its range. seriesIn 'columns' (default): each
 * column is a series; 'rows': each row. Headers as detectHeaders. Scatter: the first column (or row) is x and the others
 * are y series, giving `points`; with a single column, or a text first column, x is 1, 2, 3... Values that are not numbers
 * (text, booleans, blanks, errors) become null: a gap.
 *
 * @param {{type: string, seriesIn?: 'columns'|'rows', headers?: boolean}} spec - A Chart (doc.js); only these keys are read
 * @param {CellValue[][]} grid - Cell values of spec.range, row by row
 * @returns {ChartData}
 *
 * @example chartData({type: "column"}, [["Month", "Sales", "Costs"], ["Jan", 5, 3], ["Feb", 7, "n/a"]])
 *   // {labels: ["Jan", "Feb"], series: [{name: "Sales", values: [5, 7]}, {name: "Costs", values: [3, null]}]}
 * @example chartData({type: "line", seriesIn: "rows"}, [[null, "Q1", "Q2"], ["North", 1, 2]])
 *   // {labels: ["Q1", "Q2"], series: [{name: "North", values: [1, 2]}]}
 * @example chartData({type: "scatter"}, [["x", "y"], [1, 10], [2, 20]])
 *   // {labels: ["1", "2"], series: [{name: "y", values: [10, 20]}], points: [[{x: 1, y: 10}, {x: 2, y: 20}]]}
 */
export function chartData(spec, grid) {
  const trimmed = trimGrid(grid);
  const cells = spec.seriesIn === "rows" ? transpose(trimmed) : trimmed;
  const scatter = spec.type === "scatter";
  const {namesRow, labelsCol} = detectHeaders(cells, spec.headers, scatter);
  const body = namesRow ? cells.slice(1) : cells;
  const cols = cells[0]?.length ?? 0;
  const xFromColumn = scatter && !labelsCol && cols > 1;  // scatter's first column is x
  const firstSeries = labelsCol || xFromColumn ? 1 : 0;
  const index = body.map((_, i) => i + 1);
  const xs = xFromColumn ? body.map(row => (isNumber(row[0]) ? row[0] : null)) : index;
  const labels = labelsCol ? body.map(row => cellText(row[0])) : xs.map(cellText);
  const series = [];
  for (let c = firstSeries; c < cols; c++) {
    const name = namesRow ? cellText(cells[0][c]) : "";
    series.push({name: name || `Series ${series.length + 1}`, values: body.map(row => (isNumber(row[c]) ? row[c] : null))});
  }
  if (!scatter) return {labels, series};
  const points = series.map(s => s.values.map((y, i) => ({x: xs[i], y})).filter(p => p.x !== null && p.y !== null));
  return {labels, series, points};
}

// Mark specs from the dataviz skill (marks-and-anatomy.md), in CSS px.
const BAR_MAX_THICKNESS = 24;  // bars never fill their slot; the rest of the band is air
const BAR_RADIUS = 4;  // rounded data end, square at the baseline
const STACK_GAP = 1;  // a panel-coloured border on each stacked segment: two neighbours make the 2px surface gap
const SLICE_GAP = 2;  // pie and doughnut slices: the 2px surface gap
const LINE_WIDTH = 2;
const POINT_RADIUS = 4;  // 8px markers
const POINT_RING = 2;  // the panel-coloured ring that keeps overlapping markers apart
const HOVER_RADIUS = 5;  // the marker that shows on a line under the pointer
const AREA_ALPHA = 0.12;  // an area is a wash of its series colour, never a saturated block
const SMOOTH_TENSION = 0.4;  // scatter lines: Chart.js's usual curve (line and area use monotone curves, which need sorted x)
const REPEAT_ALPHA = 0.55;  // series past the eight palette colours reuse them, lighter (fills) or dashed (lines)
const REPEAT_DASH = [6, 4];
const ANIMATION_MS = 200;  // short: a data change glides, nothing else moves
const FONT_SIZE = 11;  // axis ticks, legend and tooltip
const TITLE_FONT_SIZE = 13;
const LEGEND_SWATCH = 8;
const PADDING = 8;  // keeps the title and tick labels off the box edge
const GRID_FADE = 0.5;  // gridlines halfway from the theme line colour to the panel: recessive, the axis line stays full
const SCATTER_GRACE = "5%";  // room past the outer points, so edge markers are not cut in half

const STACKABLE = new Set(["column", "bar", "area"]);
const SMOOTHABLE = new Set(["line", "area", "scatter"]);
const CHARTJS_TYPE = {column: "bar", bar: "bar", line: "line", area: "line", pie: "pie", doughnut: "doughnut", scatter: "scatter"};

/**
 * Pure function. Whether a chart type can stack its series / draw curved lines (the dialog disables the other toggles).
 *
 * @param {string} type - Chart.type
 * @returns {{stacked: boolean, smooth: boolean}}
 *
 * @example chartOptionsFor("area") // {stacked: true, smooth: true}
 * @example chartOptionsFor("pie") // {stacked: false, smooth: false}
 */
export const chartOptionsFor = type => ({stacked: STACKABLE.has(type), smooth: SMOOTHABLE.has(type)});

/**
 * Pure function. The colour of series (or pie slice) i: spec.colors[i], else palette slot i. Past the palette's end the
 * colours repeat, marked `repeat` so the caller adds a second cue (lighter fill, dashed line).
 *
 * @param {number} i
 * @param {string[]} palette
 * @param {string[]} [custom] - Chart.colors
 * @returns {{color: string, repeat: boolean}}
 *
 * @example seriesColor(1, ["#111111", "#222222"]) // {color: "#222222", repeat: false}
 * @example seriesColor(2, ["#111111", "#222222"]) // {color: "#111111", repeat: true}
 * @example seriesColor(0, ["#111111"], ["#ff0000"]) // {color: "#ff0000", repeat: false}
 */
export function seriesColor(i, palette, custom = []) {
  if (custom[i]) return {color: custom[i], repeat: false};
  return {color: palette[i % palette.length], repeat: i >= palette.length};
}

/**
 * Pure function. The Chart.js dataset for one series of a cartesian chart.
 *
 * @param {string} type - Chart.type (not pie/doughnut)
 * @param {{name: string, values: Array<number|null>}} s
 * @param {number} i - Series index
 * @param {{color: string, repeat: boolean}} colour
 * @param {{stacked: boolean, smooth: boolean, panel: string, points?: Array<{x: number, y: number}>}} o
 * @returns {Object}
 *
 * @example seriesDataset("line", {name: "Sales", values: [1, null, 3]}, 0, {color: "#257de0", repeat: false}, {stacked: false, smooth: false, panel: "#fff"}).borderWidth // 2
 */
function seriesDataset(type, s, i, {color, repeat}, {stacked, smooth, panel, points}) {
  const fillColor = repeat ? withAlpha(color, REPEAT_ALPHA) : color;
  if (type === "column" || type === "bar") {
    return {label: s.name, data: [...s.values], backgroundColor: fillColor, hoverBackgroundColor: fillColor, maxBarThickness: BAR_MAX_THICKNESS,
      ...(stacked ? {borderRadius: 0, borderWidth: STACK_GAP, borderColor: panel, borderSkipped: false}
                  : {borderRadius: BAR_RADIUS, borderSkipped: "start", borderWidth: 0})};
  }
  const line = {label: s.name, borderColor: color, backgroundColor: color, borderWidth: LINE_WIDTH, borderDash: repeat ? REPEAT_DASH : [],
    borderCapStyle: "round", borderJoinStyle: "round", pointBackgroundColor: color, pointBorderColor: panel, pointBorderWidth: POINT_RING,
    pointHoverRadius: HOVER_RADIUS, pointHoverBorderWidth: POINT_RING};
  if (type === "scatter") {
    return {...line, data: (points ?? []).map(p => ({...p})), pointRadius: POINT_RADIUS + POINT_RING / 2, showLine: smooth, tension: smooth ? SMOOTH_TENSION : 0};
  }
  const area = type === "area";
  return {...line, data: [...s.values], pointRadius: 0, cubicInterpolationMode: smooth ? "monotone" : "default", tension: 0,
    fill: area ? (stacked && i > 0 ? "-1" : "origin") : false, backgroundColor: area ? withAlpha(color, AREA_ALPHA) : color};
}

/**
 * Pure function. The Chart.js datasets for a pie (first series only, like Excel) or a doughnut (every series, a ring each);
 * one colour per slice, blanks counted as 0.
 *
 * @param {ChartData} data
 * @param {boolean} doughnut
 * @param {string[]} palette
 * @param {string[]|undefined} custom
 * @param {string} panel
 * @returns {Object[]}
 *
 * @example pieDatasets({labels: ["a", "b"], series: [{name: "S", values: [1, null]}]}, false, ["#111111", "#222222"], undefined, "#fff")[0].data // [1, 0]
 */
function pieDatasets(data, doughnut, palette, custom, panel) {
  const colours = data.labels.map((_, i) => {
    const {color, repeat} = seriesColor(i, palette, custom);
    return repeat ? withAlpha(color, REPEAT_ALPHA) : color;
  });
  return (doughnut ? data.series : data.series.slice(0, 1)).map(s => ({
    label: s.name, data: s.values.map(v => v ?? 0), backgroundColor: colours, hoverBackgroundColor: colours,
    borderColor: panel, hoverBorderColor: panel, borderWidth: SLICE_GAP}));
}

/**
 * Pure function. The whole Chart.js config ({type, data, options}) for a chart: marks from the dataviz specs, colours from
 * spec.colors or the palette, axis/grid/text colours and the font from the theme. A legend shows for two or more series
 * (always for pie and doughnut) unless spec.legend is 'none'. Chart.js mutates what it is given, so this returns fresh objects.
 *
 * @param {Object} spec - Chart (doc.js)
 * @param {ChartData} data - From chartData()
 * @param {ChartTheme} theme
 * @returns {{type: string, data: {labels: string[], datasets: Object[]}, options: Object}}
 *
 * @example chartConfig({type: "bar", range: "A1:B3"}, {labels: ["a", "b"], series: [{name: "S", values: [1, 2]}]},
 *   {mode: "light", text: "#111", muted: "#555", line: "#ccc", panel: "#fff", font: "Inter"}).options.indexAxis // "y"
 */
export function chartConfig(spec, data, theme) {
  const {type} = spec, palette = chartPalette(theme.mode);
  const round = type === "pie" || type === "doughnut";
  const stacked = !!spec.stacked && STACKABLE.has(type), smooth = !!spec.smooth && SMOOTHABLE.has(type);
  const font = {family: theme.font, size: FONT_SIZE};
  const datasets = round ? pieDatasets(data, type === "doughnut", palette, spec.colors, theme.panel)
    : data.series.map((s, i) => seriesDataset(type, s, i, seriesColor(i, palette, spec.colors), {stacked, smooth, panel: theme.panel, points: data.points?.[i]}));
  const legend = spec.legend ?? "bottom";
  const showLegend = legend !== "none" && (round || data.series.length > 1);
  const axis = (gridLines, extra) => ({grid: {display: gridLines, color: mixHex(theme.line, theme.panel, GRID_FADE), drawTicks: false}, border: {color: theme.line},
    ticks: {color: theme.muted, font, padding: PADDING / 2}, stacked, ...extra});
  const horizontal = type === "bar", valueFromZero = {beginAtZero: type !== "line" && type !== "scatter"};
  const scales = round ? {}
    : type === "scatter" ? {x: axis(true, {type: "linear", stacked: false, grace: SCATTER_GRACE}), y: axis(true, {type: "linear", stacked: false, grace: SCATTER_GRACE})}
    : horizontal ? {x: axis(true, valueFromZero), y: axis(false, {})}
    : {x: axis(false, {}), y: axis(true, valueFromZero)};
  return {
    type: CHARTJS_TYPE[type],
    data: {labels: [...data.labels], datasets},
    options: {
      responsive: true, maintainAspectRatio: false, animation: {duration: ANIMATION_MS}, indexAxis: horizontal ? "y" : "x",
      layout: {padding: PADDING}, scales,
      interaction: round ? {mode: "nearest", intersect: true} : type === "scatter" ? {mode: "nearest", intersect: false} : {mode: "index", intersect: false},
      plugins: {
        title: {display: !!spec.title, text: spec.title ?? "", color: theme.text, font: {family: theme.font, size: TITLE_FONT_SIZE, weight: "600"}},
        legend: {display: showLegend, position: showLegend ? legend : "bottom",
          labels: {color: theme.text, font, usePointStyle: true, pointStyle: "rectRounded", boxWidth: LEGEND_SWATCH, boxHeight: LEGEND_SWATCH}},
        tooltip: {backgroundColor: theme.panel, borderColor: theme.line, borderWidth: 1, titleColor: theme.text, bodyColor: theme.text,
          titleFont: font, bodyFont: font, usePointStyle: true, boxWidth: LEGEND_SWATCH, boxHeight: LEGEND_SWATCH, padding: PADDING},
      },
    },
  };
}
