/**
 * Meteogram panel scenes. Each builder is a pure function from the shared frame (time window and pixel geometry) to a
 * scene: y ticks, mark layers (SVG path data in px), a readout of one hour, and the cursor markers. HourPanel.svelte
 * draws any scene, so every panel shares one renderer.
 *
 * Data stay canonical in the model; builders convert to the user's units (units.js) only to place and label marks.
 */
import {scaleLinear} from "d3-scale";
import {convert, format, unitOption, compass} from "../../lib/units.js";
import {crisp, niceDomain, dailyExtremes, placeLabels, linePath, bandPath, barPath, precipitationParts, arrowIndices} from "../../lib/chartMath.js";
import {uvCategory, UV_CATEGORIES} from "../../lib/chartScales.js";

/** Panel ids in their default order, with the title and height (in squares) of each. */
export const PANELS = {
  temperature: {title: "Temperature", squares: 4},
  probability: {title: "Precip. chance", squares: 2},
  amount: {title: "Precipitation", squares: 3},
  wind: {title: "Wind", squares: 3},
  uv: {title: "UV index", squares: 2},
  humidity: {title: "Humidity", squares: 2},
  pressure: {title: "Pressure", squares: 2},
  clouds: {title: "Clouds", squares: 3},
};
export const PANEL_IDS = Object.keys(PANELS);
/** Panel ids a caller may also pass: "precipitation" is the chance and amount panels (% and mm never share an axis). */
const PANEL_ALIASES = {precipitation: ["probability", "amount"]};

const LABEL_ROOM = 0.45;  // squares above/below a line panel for its direct labels (one small text line plus its gap)
const LINE_ROOM = 0.15;  // squares kept clear above/below a line so a 2 px stroke and its cursor dot never touch the frame
const ARROW_ROW = 0.5;  // squares at the top of the wind panel for direction arrows
const ARROW_SPACING = 0.6;  // squares between neighbouring wind arrows, so arrows never touch
const LABEL_CHAR = 0.18;  // squares per character of a small label: Futura PT at --font-size-small, measured on screenshots
const LABEL_HEIGHT = 0.3;  // squares: height of a small label line, for collision boxes
const MIN_LABEL_HOURS = 6;  // a day needs this many hours in the window before its high/low is labelled (else it is the window's edge, not the day's)
const TICK_PITCH = 0.9;  // squares between y ticks at least, so tick labels never crowd
const TEMPERATURE_MIN_SPAN_C = 6;  // °C: a near-flat day still shows as near-flat, not as a cliff
const AMOUNT_MIN_MM = 1;  // mm per hour: the axis reaches at least this, so drizzle never fills the panel like a downpour
const WIND_MIN_KMH = 20;  // km/h: calm air stays low in the panel
const PRESSURE_MIN_HPA = 10;  // hPa: everyday pressure drift stays a gentle slope
const PERCENT_DOMAIN = [0, 100];
const CLOUD_ROWS = [["cloudHigh", "High"], ["cloudMid", "Mid"], ["cloudLow", "Low"], ["cloudCover", "Total"]];

/**
 * Pure function. Expands panel ids and aliases to known panel ids, in the given order, without repeats.
 *
 * @param {string[]} ids
 * @returns {string[]}
 *
 * @example resolvePanels(["temperature", "precipitation"]) // ["temperature", "probability", "amount"]
 * @example resolvePanels(["wind", "wind"])                 // ["wind"]
 */
export function resolvePanels(ids) {
  const out = ids.flatMap(id => PANEL_ALIASES[id] ?? [id]);
  const unknown = out.filter(id => !PANELS[id]);
  if (unknown.length) throw new Error(`Unknown meteogram panel(s): ${unknown.join(", ")}`);
  return [...new Set(out)];
}

/**
 * Pure function. Y ticks of a scale, in px, labelled by `label`, at least TICK_PITCH squares apart.
 *
 * @param {Function} y - d3 linear scale (display units -> px)
 * @param {number} height - Plot height px
 * @param {number} unit - Square px
 * @param {(v: number) => string} label
 * @param {number[]} [values] - Fixed tick values instead of the scale's own
 * @returns {Array<{y: number, label: string}>}
 *
 * @example yTicks(scaleLinear([0, 100], [100, 0]), 100, 40, v => `${v}%`) // [{y: 100.5?..}] (0%, 50%, 100% at crisp rows)
 */
function yTicks(y, height, unit, label, values) {
  const count = Math.max(2, Math.floor(height / (unit * TICK_PITCH)));
  return (values ?? y.ticks(count)).map(v => ({y: crisp(y(v)), label: label(v)}));
}

/**
 * Pure function. One series converted to the user's unit (nulls kept).
 *
 * @param {Array<number|null>} values - Canonical values
 * @param {string} quantity - units.js quantity
 * @param {object} units
 * @returns {Array<number|null>}
 *
 * @example converted([0, null, 100], "temperature", {temperature: "f"}) // [32, null, 212]
 */
function converted(values, quantity, units) {
  return values.map(v => convert(quantity, v, units));
}

/**
 * Pure function. Cursor markers on line series at hour `i` (skipping missing readings).
 *
 * @param {object} frame
 * @param {Array<{ys: Array<number|null>, color: string}>} series - px y per hour
 * @param {number} i - Hour index in the window
 * @returns {Array<{x: number, y: number, color: string}>}
 *
 * @example lineDots({xs: [5]}, [{ys: [20], color: "red"}], 0) // [{x: 5, y: 20, color: "red"}]
 */
function lineDots(frame, series, i) {
  return series.filter(s => s.ys[i] != null).map(s => ({x: frame.xs[i], y: s.ys[i], color: s.color}));
}

/**
 * Pure function. Left edge and width of the bar of hour `i`: centred on the hour, a surface gap from its neighbours,
 * capped at the dataviz bar width. Whole pixels, so bar edges are crisp.
 *
 * @param {object} frame - {xs, hourWidth, barMax, gap}
 * @param {number} i
 * @returns {{x: number, w: number}}
 *
 * @example barSlot({xs: [10], hourWidth: 20, barMax: 24, gap: 2}, 0) // {x: 1, w: 18}
 */
function barSlot(frame, i) {
  const w = Math.max(1, Math.floor(Math.min(frame.hourWidth - frame.gap, frame.barMax)));
  return {x: Math.round(frame.xs[i] - w / 2), w};
}

/**
 * Pure function. Direct labels at each day's high and low of a series, dropping any that would collide.
 *
 * @param {object} frame
 * @param {Array<number|null>} values - Display values
 * @param {Array<number|null>} ys - px
 * @param {(v: number) => string} text
 * @returns {Array<{x: number, y: number, text: string, anchor: string, baseline: string}>}
 *
 * @example // extremeLabels(frame, temps, ys, v => `${v}°`) -> [{x: 120, y: 14, text: "12°", anchor: "middle", baseline: "text-after-edge"}, ...]
 */
function extremeLabels(frame, values, ys, text) {
  const {unit, width, labelGap} = frame;
  const candidates = dailyExtremes(frame.times, values, MIN_LABEL_HOURS).flatMap(({max, min}) => [
    {i: max, high: true}, ...(min === max ? [] : [{i: min, high: false}])]);
  const items = candidates.map(({i, high}) => {
    const label = text(values[i]);
    const halfWidth = (label.length * LABEL_CHAR * unit) / 2;
    const x = Math.min(width - halfWidth, Math.max(halfWidth, frame.xs[i]));  // keep the whole label inside the plot
    const y = high ? ys[i] - labelGap : ys[i] + labelGap;
    const box = {x0: x - halfWidth, x1: x + halfWidth, y0: high ? y - LABEL_HEIGHT * unit : y, y1: high ? y : y + LABEL_HEIGHT * unit};
    return {x, y, text: label, anchor: "middle", baseline: high ? "text-after-edge" : "text-before-edge", box};
  });
  const kept = placeLabels(items.map(item => item.box));
  return items.filter((_, k) => kept[k]).map(({box, ...item}) => item);
}

/**
 * Pure function. Scene of the temperature panel: air temperature, feels-like and dew point (all in one unit, one axis),
 * with each day's high and low labelled on the air temperature.
 *
 * @param {object} frame - Shared window geometry (see Meteogram.svelte `frame`)
 * @returns {object} Scene
 *
 * @example // temperatureScene(frame).readout(0) -> [{value: "-3°C", name: "Temp", key: "line", color: "var(--chart-temperature)"}, ...]
 */
function temperatureScene(frame) {
  const {units, unit, height} = frame;
  const temp = converted(frame.slice("temperature"), "temperature", units);
  const feels = converted(frame.slice("apparent"), "temperature", units);
  const dew = converted(frame.slice("dewPoint"), "temperature", units);
  const span = convert("temperature", TEMPERATURE_MIN_SPAN_C, units) - convert("temperature", 0, units);
  const y = scaleLinear(niceDomain([...temp, ...feels, ...dew], {minSpan: span}), [height - LABEL_ROOM * unit, LABEL_ROOM * unit]);
  const py = vs => vs.map(v => (v == null ? null : y(v)));
  const [tempY, feelsY, dewY] = [py(temp), py(feels), py(dew)];
  const degrees = v => `${Math.round(v)}°`;
  const series = [
    {ys: dewY, color: "var(--chart-dewpoint)"}, {ys: feelsY, color: "var(--chart-apparent)"}, {ys: tempY, color: "var(--chart-temperature)"}];
  return {
    ticks: yTicks(y, height, unit, degrees),
    layers: [
      {type: "line", d: linePath(frame.xs, dewY), color: "var(--chart-dewpoint)", width: "var(--chart-line-thin)"},
      {type: "line", d: linePath(frame.xs, feelsY), color: "var(--chart-apparent)", width: "var(--chart-line-data)"},
      {type: "line", d: linePath(frame.xs, tempY), color: "var(--chart-temperature)", width: "var(--chart-line-data)"},
      {type: "labels", items: extremeLabels(frame, temp, tempY, degrees)},
    ],
    readout: i => [
      {value: format("temperature", frame.slice("temperature")[i], units), name: "Temp", key: "line", color: "var(--chart-temperature)"},
      {value: format("temperature", frame.slice("apparent")[i], units), name: "Feels like", key: "line", color: "var(--chart-apparent)"},
      {value: format("temperature", frame.slice("dewPoint")[i], units), name: "Dew point", key: "thin", color: "var(--chart-dewpoint)"},
    ],
    dots: i => lineDots(frame, series, i),
  };
}

/**
 * Pure function. Scene of a 0-100 % line panel with a wash under the line (precipitation chance, humidity).
 *
 * @param {object} frame
 * @param {string} key - Hourly variable
 * @param {string} color - Series colour token
 * @param {string} name - Readout name
 * @returns {object} Scene
 *
 * @example // percentScene(frame, "humidity", "var(--chart-humidity)", "Humidity").readout(0) -> [{value: "81 %", ...}]
 */
function percentScene(frame, key, color, name) {
  const {unit, height} = frame;
  const values = frame.slice(key);
  const y = scaleLinear(PERCENT_DOMAIN, [height - LINE_ROOM * unit, LINE_ROOM * unit]);
  const ys = values.map(v => (v == null ? null : y(v)));
  const base = values.map(v => (v == null ? null : y(0)));
  return {
    ticks: yTicks(y, height, unit, v => `${v}%`, height >= 3 * TICK_PITCH * unit ? [0, 50, 100] : [0, 100]),
    layers: [
      {type: "area", d: bandPath(frame.xs, base, ys), color, opacity: "var(--chart-wash)"},
      {type: "line", d: linePath(frame.xs, ys), color, width: "var(--chart-line-data)"},
    ],
    readout: i => [{value: values[i] == null ? "—" : `${Math.round(values[i])} %`, name, key: "line", color}],
    dots: i => lineDots(frame, [{ys, color}], i),
  };
}

/**
 * Pure function. Scene of the precipitation amount panel: one bar per hour, liquid (rain + showers) at the base and the
 * water of the snowfall stacked on top, a surface gap between them. One axis: water depth in the user's unit. The
 * readout also gives the snowfall itself (cm or in of snow), which is not the same number as its water.
 *
 * @param {object} frame
 * @returns {object} Scene
 *
 * @example // amountScene(frame).readout(5) -> [{value: "1.2 mm", name: "Rain"}, {value: "0.4 mm", name: "Snow (water)"}, {value: "0.6 cm", name: "Snowfall"}]
 */
function amountScene(frame) {
  const {units, unit, height, gap} = frame;
  const parts = frame.times.map((_, i) => precipitationParts(frame.slice("precipitation")[i], frame.slice("rain")[i], frame.slice("showers")[i]));
  const liquid = converted(parts.map(p => p.liquid), "precipitation", units);
  const frozen = converted(parts.map(p => p.frozen), "precipitation", units);
  const totals = liquid.map((l, i) => (l == null && frozen[i] == null ? null : (l ?? 0) + (frozen[i] ?? 0)));
  const y = scaleLinear(niceDomain(totals, {zero: true, minSpan: convert("precipitation", AMOUNT_MIN_MM, units)}), [height, LABEL_ROOM * unit]);
  const r = frame.barRadius;
  const bars = frame.times.flatMap((_, i) => {
    const {x, w} = barSlot(frame, i);
    const liquidTop = Math.round(y(liquid[i] ?? 0)), total = Math.round(y(totals[i] ?? 0));
    const hasFrozen = (frozen[i] ?? 0) > 0 && liquidTop - total > gap;
    const out = [];
    if (liquidTop < height) out.push({d: barPath(x, liquidTop, w, height - liquidTop, r, {top: !hasFrozen}), color: "var(--chart-rain)"});
    if (hasFrozen) {
      const frozenBottom = liquidTop < height ? liquidTop - gap : height;  // the surface gap separates the stacked parts
      out.push({d: barPath(x, total, w, frozenBottom - total, r), color: "var(--chart-snow)"});
    }
    return out;
  });
  const decimals = unitOption("precipitation", units).digits;
  return {
    ticks: yTicks(y, height, unit, v => `${+v.toFixed(decimals)}`),
    layers: [{type: "bars", items: bars}],
    readout: i => [
      {value: format("precipitation", parts[i].liquid, units), name: "Rain", key: "bar", color: "var(--chart-rain)"},
      {value: format("precipitation", parts[i].frozen, units), name: "Snow (water)", key: "bar", color: "var(--chart-snow)"},
      {value: format("snowfall", frame.slice("snowfall")[i], units), name: "Snowfall", key: "none"},
    ],
    dots: () => [],
  };
}

/**
 * Pure function. Scene of the wind panel: sustained speed (line), the gust range above it (band from speed to gust, with
 * a thin line at the gusts), and arrows along the top pointing where the wind blows to.
 *
 * @param {object} frame
 * @returns {object} Scene
 *
 * @example // windScene(frame).readout(0) -> [{value: "18 km/h", name: "Wind"}, {value: "31 km/h", name: "Gusts"}, {value: "SW", name: "From"}]
 */
function windScene(frame) {
  const {units, unit, height} = frame;
  const speed = converted(frame.slice("windSpeed"), "speed", units);
  const gusts = converted(frame.slice("windGusts"), "speed", units);
  const direction = frame.slice("windDirection");
  const top = ARROW_ROW * unit;
  const y = scaleLinear(niceDomain([...speed, ...gusts], {zero: true, minSpan: convert("speed", WIND_MIN_KMH, units)}), [height - LINE_ROOM * unit, top + LINE_ROOM * unit]);
  const speedY = speed.map(v => (v == null ? null : y(v)));
  const gustY = gusts.map(v => (v == null ? null : y(v)));
  const arrows = arrowIndices(frame.times, frame.hourWidth, ARROW_SPACING * unit)
    .filter(i => direction[i] != null)
    .map(i => ({x: frame.xs[i], y: top / 2, angle: (direction[i] + 180) % 360}));  // the model gives where wind comes FROM; the arrow points where it blows TO
  const label = unitOption("speed", units).label;
  return {
    ticks: yTicks(y, height - top, unit, v => `${v}`),
    layers: [
      {type: "area", d: bandPath(frame.xs, speedY, gustY), color: "var(--chart-wind)", opacity: "var(--chart-wash-strong)"},
      {type: "line", d: linePath(frame.xs, gustY), color: "var(--chart-wind)", width: "var(--chart-line-thin)"},
      {type: "line", d: linePath(frame.xs, speedY), color: "var(--chart-wind)", width: "var(--chart-line-data)"},
      {type: "arrows", items: arrows, size: top * 0.7},
    ],
    readout: i => [
      {value: format("speed", frame.slice("windSpeed")[i], units), name: "Wind", key: "line", color: "var(--chart-wind)"},
      {value: format("speed", frame.slice("windGusts")[i], units), name: "Gusts", key: "band", color: "var(--chart-wind)"},
      {value: direction[i] == null ? "—" : compass(direction[i]), name: "From", key: "none"},
    ],
    dots: i => lineDots(frame, [{ys: speedY, color: "var(--chart-wind)"}], i),
    unitLabel: label,
  };
}

/**
 * Pure function. Scene of the UV panel: one bar per hour in its WHO category colour; ticks at the category thresholds,
 * so a bar's category also reads from its height (colour is never the only channel).
 *
 * @param {object} frame
 * @returns {object} Scene
 *
 * @example // uvScene(frame).readout(12) -> [{value: "4", name: "Moderate", key: "bar", color: "var(--chart-uv-moderate)"}]
 */
function uvScene(frame) {
  const {unit, height} = frame;
  const uv = frame.slice("uv");
  const [, hi] = niceDomain(uv, {zero: true, minSpan: UV_CATEGORIES[1].min});
  const y = scaleLinear([0, hi], [height, LABEL_ROOM * unit / 2]);
  const thresholds = [0, ...UV_CATEGORIES.slice(1).map(c => c.min)].filter(v => v <= hi);
  const bars = frame.times.flatMap((_, i) => {
    if (!uv[i]) return [];
    const {x, w} = barSlot(frame, i);
    const top = Math.round(y(uv[i]));
    return top < height ? [{d: barPath(x, top, w, height - top, frame.barRadius), color: uvCategory(uv[i]).color}] : [];
  });
  return {
    ticks: yTicks(y, height, unit, v => `${v}`, thresholds),
    layers: [{type: "bars", items: bars}],
    readout: i => {
      const category = uvCategory(uv[i]);
      return [{value: uv[i] == null ? "—" : uv[i].toFixed(1), name: category?.label ?? "", key: category ? "bar" : "none", color: category?.color}];
    },
    dots: () => [],
  };
}

/**
 * Pure function. Scene of the pressure panel: one line, its lowest and highest points labelled.
 *
 * @param {object} frame
 * @returns {object} Scene
 *
 * @example // pressureScene(frame).readout(0) -> [{value: "1008 hPa", name: "Sea level", ...}]
 */
function pressureScene(frame) {
  const {units, unit, height} = frame;
  const values = converted(frame.slice("pressure"), "pressure", units);
  const span = convert("pressure", PRESSURE_MIN_HPA, units) - convert("pressure", 0, units);
  const y = scaleLinear(niceDomain(values, {minSpan: span}), [height - LABEL_ROOM * unit, LABEL_ROOM * unit]);
  const ys = values.map(v => (v == null ? null : y(v)));
  const digits = unitOption("pressure", units).digits;
  const text = v => v.toFixed(digits);
  const present = values.map((v, i) => [v, i]).filter(([v]) => v != null);
  const extremes = present.length ? [present.reduce((a, b) => (b[0] > a[0] ? b : a)), present.reduce((a, b) => (b[0] < a[0] ? b : a))] : [];
  const items = extremes.filter((e, k) => k === 0 || e[1] !== extremes[0][1]).map(([v, i], k) => {
    const half = (text(v).length * LABEL_CHAR * unit) / 2;
    return {x: Math.min(frame.width - half, Math.max(half, frame.xs[i])), y: k === 0 ? ys[i] - frame.labelGap : ys[i] + frame.labelGap,
      text: text(v), anchor: "middle", baseline: k === 0 ? "text-after-edge" : "text-before-edge"};
  });
  return {
    ticks: yTicks(y, height, unit, text),
    layers: [
      {type: "line", d: linePath(frame.xs, ys), color: "var(--chart-pressure)", width: "var(--chart-line-data)"},
      {type: "labels", items},
    ],
    readout: i => [{value: format("pressure", frame.slice("pressure")[i], units), name: "Sea level", key: "line", color: "var(--chart-pressure)"}],
    dots: i => lineDots(frame, [{ys, color: "var(--chart-pressure)"}], i),
  };
}

/**
 * Pure function. Scene of the cloud panel: a heat strip per cloud layer (high, mid, low, in sky order) and one for the
 * total cover. Each cell's ink is its cover: 0 % is the panel, 100 % the full cloud colour (one-hue sequential). Strip
 * rows are named in the gutter instead of y ticks.
 *
 * @param {object} frame
 * @returns {object} Scene
 *
 * @example // cloudScene(frame).readout(0) -> [{value: "100 %", name: "Total"}, {value: "40 %", name: "Low"}, ...]
 */
function cloudScene(frame) {
  const {height, gap} = frame;
  const rowCount = CLOUD_ROWS.length;
  const totalGap = gap * 2;  // the total strip stands apart from the layer strips: a wider surface gap
  const rowHeight = Math.floor((height - gap * (rowCount - 2) - totalGap) / rowCount);
  const rowTop = k => k * (rowHeight + gap) + (k === rowCount - 1 ? totalGap - gap : 0);
  const edges = frame.xs.map((x, i) => Math.round(i === 0 ? 0 : (frame.xs[i - 1] + x) / 2));
  const cells = CLOUD_ROWS.flatMap(([key], k) => frame.slice(key).flatMap((v, i) => {
    if (v == null || v <= 0) return [];
    const x0 = edges[i], x1 = i + 1 < edges.length ? edges[i + 1] : Math.round(frame.width);
    return [{x: x0, y: rowTop(k), w: x1 - x0, h: rowHeight, color: "var(--chart-cloud)", opacity: v / 100}];
  }));
  return {
    ticks: CLOUD_ROWS.map(([, name], k) => ({y: rowTop(k) + rowHeight / 2, label: name, grid: false})),
    layers: [{type: "cells", items: cells}],
    readout: i => [...CLOUD_ROWS].reverse().map(([key, name]) => {
      const v = frame.slice(key)[i];
      return {value: v == null ? "—" : `${Math.round(v)} %`, name, key: "none"};
    }),
    dots: () => [],
  };
}

const BUILDERS = {
  temperature: temperatureScene,
  probability: frame => percentScene(frame, "precipProbability", "var(--chart-probability)", "Chance"),
  amount: amountScene,
  wind: windScene,
  uv: uvScene,
  humidity: frame => percentScene(frame, "humidity", "var(--chart-humidity)", "Relative"),
  pressure: pressureScene,
  clouds: cloudScene,
};

/**
 * Pure function. The scene of one panel.
 *
 * @param {string} id - A PANELS id
 * @param {object} frame - Shared geometry plus this panel's `height` (plot px)
 * @returns {object} {ticks, layers, readout(i), dots(i)}
 *
 * @example // panelScene("wind", {...frame, height: 116}).layers.length // 4
 */
export function panelScene(id, frame) {
  const build = BUILDERS[id];
  if (!build) throw new Error(`No scene for panel "${id}"`);
  return build(frame);
}
