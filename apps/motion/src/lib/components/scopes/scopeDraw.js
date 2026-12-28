// Canvas drawing of the four video scopes (Scopes.svelte): graticules, glowing density traces and labels. The maths
// lives in scopeMath.js; this file only lays out and paints. Every size here is in device pixels.
import {CHANNEL, LEVELS, colourBarTargets, densityPixels, histogramBins, skinToneDegrees, vectorGrid, vectorPixels, waveformGrid, binHeights} from "./scopeMath.js";

/** Graticule levels of the waveform, parade and histogram, in percent of full code value (IRE-like). */
export const IRE_LINES = [0, 25, 50, 75, 100];
/** Chroma at the vectorscope's outer circle: 100% magenta and green, the farthest legal colours, reach 0.596. */
export const CHROMA_EXTENT = 0.6;
/** Cells per side of the vectorscope density grid: about one cell per device pixel of a sidebar-sized scope. */
export const VECTOR_GRID = 256;
/** Amplitude of the colour bars whose targets the vectorscope marks (75% bars, the usual test signal). */
export const TARGET_LEVEL = 0.75;
/** Half the side of a target box, in chroma units: about the box size of a hardware vectorscope's 75% targets. */
export const TARGET_HALF = 0.025;
/** Share of a waveform column's pixels that, on one level, reads at full brightness: a flat area a quarter of the frame tall. */
export const WAVE_REFERENCE = 0.25;
/** Share of all pixels that, in one vectorscope cell, reads at full brightness: a flat colour patch of 1/64 of the frame. */
export const VECTOR_REFERENCE = 1 / 64;
/** Trace brightness gain of Boost (the histogram switches to a log scale instead): faint detail doubles, solid areas saturate. */
export const BOOST_GAIN = 2;
/** Opacity of each histogram channel's fill: overlapping channels stay readable (the outline shows each shape). */
export const HISTOGRAM_FILL = 0.55;

const layers = new Map();  // "cols x rows" -> OffscreenCanvas reused for density images

/**
 * Query. The scope colours and sizes from the scope root's tokens. Colours come back as [r, g, b] bytes (a 1x1 canvas
 * resolves any CSS colour); lengths are measured on the probe element, whose CSS sets them from the tokens.
 *
 * @param {HTMLElement} root - element carrying the --scope-* tokens
 * @param {HTMLElement} probe - hidden element: width --scope-gutter, height --scope-inset, the label font
 * @returns {object} style in device pixels
 */
export function readScopeStyle(root, probe) {
  const css = getComputedStyle(root);
  const token = name => css.getPropertyValue(name).trim();
  const ratio = devicePixelRatio;
  const box = probe.getBoundingClientRect();
  const probeStyle = getComputedStyle(probe);
  const colour = name => ({css: token(name), rgb: colourBytes(token(name))});
  return {
    ratio,
    background: colour("--scope-background"), grid: colour("--scope-grid"), label: colour("--scope-label"),
    trace: colour("--scope-trace"), red: colour("--scope-red"), green: colour("--scope-green"), blue: colour("--scope-blue"),
    skin: colour("--scope-skin"), target: colour("--scope-target"), outline: colour("--scope-outline"),
    blend: token("--scope-blend"),
    line: Math.max(1, Math.round(ratio)),  // a one-CSS-pixel line on whole device pixels (at least one: a zero-width line vanishes)
    gutter: Math.round(box.width * ratio), inset: Math.round(box.height * ratio),
    font: `${parseFloat(probeStyle.fontSize) * ratio}px ${probeStyle.fontFamily}`, fontSize: parseFloat(probeStyle.fontSize) * ratio,
  };
}

let swatch;
/**
 * Query. A CSS colour as [r, g, b] bytes, resolved by painting it on a 1x1 canvas. Throws on an invalid colour (a
 * canvas would silently keep its previous colour).
 *
 * @param {string} css
 * @returns {number[]}
 *
 * @example colourBytes("#ff8000") // [255, 128, 0]
 */
export function colourBytes(css) {
  if (!CSS.supports("color", css)) throw new Error(`Scopes: "${css}" is not a CSS colour (check the --scope-* tokens)`);
  swatch ??= new OffscreenCanvas(1, 1).getContext("2d", {willReadFrequently: true});
  swatch.clearRect(0, 0, 1, 1);
  swatch.fillStyle = css;
  swatch.fillRect(0, 0, 1, 1);
  return Array.from(swatch.getImageData(0, 0, 1, 1).data.slice(0, 3));
}

/**
 * Pure function. A coordinate moved to the centre of a device pixel, so a line of odd width lands on whole pixels.
 *
 * @param {number} value
 * @param {number} width - line width in device pixels
 * @returns {number}
 *
 * @example crisp(10.3, 1) // 10.5
 * @example crisp(10.3, 2) // 10
 */
export function crisp(value, width) {
  return Math.round(value) + (width % 2) / 2;
}

/**
 * Pure function. The plot rectangle of a scope inside a canvas of the given size, leaving room for its labels.
 *
 * @param {string} scope - "waveform" | "parade" | "vectorscope" | "histogram"
 * @param {number} width - canvas device pixels
 * @param {number} height
 * @param {{gutter: number, inset: number, fontSize: number}} style
 * @returns {{x: number, y: number, w: number, h: number}}
 *
 * @example plotRect("waveform", 400, 300, {gutter: 30, inset: 10, fontSize: 11}) // {x: 30, y: 10, w: 360, h: 280}
 * @example plotRect("vectorscope", 400, 300, {gutter: 30, inset: 10, fontSize: 11}) // {x: 60, y: 10, w: 280, h: 280}
 */
export function plotRect(scope, width, height, {gutter, inset, fontSize}) {
  if (scope === "vectorscope") {
    const side = Math.min(width, height) - 2 * inset;
    return {x: Math.round((width - side) / 2), y: Math.round((height - side) / 2), w: side, h: side};
  }
  if (scope === "histogram") return {x: inset, y: inset, w: width - 2 * inset, h: height - 2 * inset - Math.ceil(fontSize)};
  return {x: gutter, y: inset, w: width - gutter - inset, h: height - 2 * inset};
}

/**
 * Command. Draws one scope of a frame (or only its graticule when rgba is null) onto a 2D canvas context.
 *
 * @param {CanvasRenderingContext2D} ctx - context of a canvas sized in device pixels
 * @param {{scope: string, colour: boolean, boost: boolean}} view
 * @param {{rgba: Uint8Array, width: number, height: number}|null} frame - RGBA bytes, rows in any order
 * @param {object} style - from readScopeStyle
 */
export function drawScope(ctx, view, frame, style) {
  const {width, height} = ctx.canvas;
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = style.background.css;
  ctx.fillRect(0, 0, width, height);
  const plot = plotRect(view.scope, width, height, style);
  if (plot.w > 0 && plot.h > 0) {
    ctx.font = style.font;
    ctx.lineWidth = style.line;
    const gain = view.boost ? BOOST_GAIN : 1;
    if (view.scope === "vectorscope") drawVectorscope(ctx, plot, view, frame, style, gain);
    else if (view.scope === "histogram") drawHistogram(ctx, plot, view, frame, style);
    else drawWaveform(ctx, plot, view, frame, style, gain);
  }
  ctx.restore();
}

/** Command. Paints RGBA pixels of a (rows, cols) grid scaled into a rectangle, blended with the scope's blend mode. */
function paintLayer(ctx, pixels, cols, rows, rect, blend) {
  const key = `${cols}x${rows}`;
  if (!layers.has(key)) layers.set(key, new OffscreenCanvas(cols, rows));
  const layer = layers.get(key);
  layer.getContext("2d").putImageData(new ImageData(pixels, cols, rows), 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = blend;
  ctx.imageSmoothingEnabled = true;  // the grid is coarser than the plot: smoothing turns code-value steps into a continuous trace
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(layer, rect.x, rect.y, rect.w, rect.h);
  ctx.restore();
}

/** Command. Strokes a horizontal or vertical one-pixel graticule line on whole device pixels. */
function gridLine(ctx, x0, y0, x1, y1, style) {
  ctx.beginPath();
  if (y0 === y1) { ctx.moveTo(x0, crisp(y0, style.line)); ctx.lineTo(x1, crisp(y1, style.line)); }
  else { ctx.moveTo(crisp(x0, style.line), y0); ctx.lineTo(crisp(x1, style.line), y1); }
  ctx.stroke();
}

/** Command. Waveform (one plot) or RGB parade (three side by side): levels up, frame columns across. */
function drawWaveform(ctx, plot, view, frame, style, gain) {
  const parade = view.scope === "parade";
  const sections = parade ? 3 : 1;
  ctx.strokeStyle = style.grid.css;
  ctx.fillStyle = style.label.css;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const level of IRE_LINES) {
    const y = plot.y + plot.h * (1 - level / 100);
    gridLine(ctx, plot.x, y, plot.x + plot.w, y, style);
    ctx.fillText(String(level), plot.x - style.inset / 2, y);
  }
  for (let i = 0; i <= sections; i++) gridLine(ctx, plot.x + plot.w * i / sections, plot.y, plot.x + plot.w * i / sections, plot.y + plot.h, style);
  if (!frame) return;
  const reference = frame.height * WAVE_REFERENCE;
  const channels = [[CHANNEL.red, style.red.rgb], [CHANNEL.green, style.green.rgb], [CHANNEL.blue, style.blue.rgb]];
  const section = plot.w / sections;
  if (parade) channels.forEach(([channel, rgb], i) => paintChannel(channel, view.colour ? rgb : style.trace.rgb, {...plot, x: plot.x + section * i, w: section}));
  else if (view.colour) channels.forEach(([channel, rgb]) => paintChannel(channel, rgb, plot));
  else paintChannel(CHANNEL.luma, style.trace.rgb, plot);

  function paintChannel(channel, rgb, rect) {
    const grid = waveformGrid(frame.rgba, frame.width, frame.height, channel);
    paintLayer(ctx, densityPixels(grid, rgb, reference, gain), frame.width, LEVELS, rect, style.blend);
  }
}

/** Command. Vectorscope: Cb across, Cr up, 75% colour-bar target boxes and the skin-tone line. */
function drawVectorscope(ctx, plot, view, frame, style, gain) {
  const radius = plot.w / 2;
  const cx = plot.x + radius, cy = plot.y + radius;
  const toCanvas = (cb, cr) => [cx + cb / CHROMA_EXTENT * radius, cy - cr / CHROMA_EXTENT * radius];
  ctx.strokeStyle = style.grid.css;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - style.line / 2, 0, 2 * Math.PI);
  ctx.stroke();
  gridLine(ctx, plot.x, cy, plot.x + plot.w, cy, style);
  gridLine(ctx, cx, plot.y, cx, plot.y + plot.h, style);
  const skin = skinToneDegrees() * Math.PI / 180;
  ctx.strokeStyle = style.skin.css;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(skin) * radius, cy - Math.sin(skin) * radius);
  ctx.stroke();
  if (frame) {
    const grid = vectorGrid(frame.rgba, VECTOR_GRID, CHROMA_EXTENT);
    const reference = frame.width * frame.height * VECTOR_REFERENCE;
    paintLayer(ctx, vectorPixels(grid, reference, gain, view.colour ? null : style.trace.rgb), VECTOR_GRID, VECTOR_GRID, plot, style.blend);
  }
  const half = TARGET_HALF / CHROMA_EXTENT * radius;
  ctx.strokeStyle = style.target.css;
  ctx.fillStyle = style.label.css;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const {label, cb, cr} of colourBarTargets(TARGET_LEVEL)) {
    const [x, y] = toCanvas(cb, cr);
    ctx.strokeRect(crisp(x - half, style.line), crisp(y - half, style.line), Math.round(2 * half), Math.round(2 * half));
    const outward = Math.hypot(x - cx, y - cy);
    const reach = half + style.fontSize;  // the letter sits beyond the box on the target's own spoke, clear of the trace inside
    ctx.fillText(label, x + (x - cx) / outward * reach, y + (y - cy) / outward * reach);
  }
}

/** Command. Histogram: code values across, counts up; R, G, B filled and overlaid, luma as an outline. */
function drawHistogram(ctx, plot, view, frame, style) {
  ctx.strokeStyle = style.grid.css;
  ctx.fillStyle = style.label.css;
  ctx.textBaseline = "top";
  const bottom = plot.y + plot.h;
  IRE_LINES.forEach((level, i) => {
    const x = plot.x + plot.w * level / 100;
    gridLine(ctx, x, plot.y, x, bottom, style);
    ctx.textAlign = i === 0 ? "left" : i === IRE_LINES.length - 1 ? "right" : "center";  // the end labels stay inside the canvas
    ctx.fillText(String(level), x, bottom + style.inset / 2);
  });
  gridLine(ctx, plot.x, plot.y, plot.x + plot.w, plot.y, style);
  gridLine(ctx, plot.x, bottom, plot.x + plot.w, bottom, style);
  if (!frame) return;
  const [red, green, blue, luma] = histogramBins(frame.rgba);
  const shown = view.colour ? [red, green, blue, luma] : [luma];
  const tallest = Math.max(...shown.map(bins => Math.max(...bins)));
  const curve = bins => binHeights(bins, tallest, view.boost);
  const path = heights => {
    const shape = new Path2D();
    shape.moveTo(plot.x, bottom);
    heights.forEach((h, i) => shape.lineTo(plot.x + plot.w * (i + 0.5) / LEVELS, bottom - h * plot.h));
    shape.lineTo(plot.x + plot.w, bottom);
    shape.closePath();
    return shape;
  };
  ctx.save();
  ctx.globalCompositeOperation = style.blend;
  ctx.globalAlpha = HISTOGRAM_FILL;
  const fills = view.colour ? [[red, style.red], [green, style.green], [blue, style.blue]] : [[luma, style.trace]];
  for (const [bins, colour] of fills) {
    ctx.fillStyle = colour.css;
    ctx.fill(path(curve(bins)));
  }
  ctx.restore();
  ctx.strokeStyle = style.outline.css;
  ctx.lineJoin = "round";
  ctx.stroke(path(curve(luma)));
}
