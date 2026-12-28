/**
 * PPTX export, the pure part: deck elements to pptxgenjs calls ("ops"), and the XML patches applied to the written file
 * for what pptxgenjs cannot express (gradient fills, text columns, bullet colours, rounded or outlined pictures, slide
 * transitions, gradient backgrounds, and its duplicate paragraph properties). pptx.js runs the ops and patches.
 *
 * An op is {kind, ...}: "shape" (geometry with optional text: {shape, points?, text, options}), "image" ({options}),
 * "table" ({rows, options}), "chart" ({type, data, options}) or "raster" ({el, fill}: a pattern or picture fill that
 * pptx.js paints on a canvas and places as a picture). An op may carry `patch` (applied to its XML element, see
 * patchElement).
 *
 * Units: slide units are 96 per inch; pptxgenjs takes inches for boxes and points for sizes.
 */
import svgpath from "svgpath";
import {resolveFont} from "../lib/model/themes.js";
import {ICON_BOX, geomOf, geomPath, adjOf} from "../lib/model/shapes.js";
import {listMarkers, effectiveRun, hangEms, isEmptyBody, geomInsets, DEFAULT_LINE_HEIGHT, COLUMN_GAP} from "../lib/model/text.js";
import {seriesColor} from "../lib/model/chart.js";
import {connectorPath} from "../lib/model/connectors.js";
import {ungroupChildren} from "../lib/model/geometry.js";
import {cellLook, styledBody, spanMap, edges, tableStyleOf} from "../elements/table-model.js";
import {solidHex} from "../design/theme-ops.js";

export const UNITS_PER_INCH = 96;
const PT_PER_UNIT = 72 / UNITS_PER_INCH;  // a point is 1/72 inch
const EMU_PER_UNIT = 914400 / UNITS_PER_INCH;  // OOXML measures in EMU, 914400 per inch
const OPEN_LINE = 4;  // slide units: an open preset (arc) without a line draws one this wide in its fill colour, as ShapeView does
const INSCRIBED = Math.SQRT1_2;  // a shape's radial gradient ends at the box's inscribed ellipse; OOXML's circle path ends at the corners, √½ further out
const PRESET_NAMES = {folderCorner: "foldedCorner"};  // pptxgenjs ShapeType keys whose value is not the OOXML preset name
const DASHES = {solid: "solid", dash: "dash", dot: "sysDot", dashdot: "dashDot", longdash: "lgDash"};
const ARROWS = {none: undefined, arrow: "arrow", triangle: "triangle", oval: "oval", diamond: "diamond"};
const NUMBER_STYLES = ["arabicPeriod", "alphaLcPeriod", "romanLcPeriod"];  // list levels cycle 1. a. i. as listMarkers does
const LEGEND = {bottom: "b", top: "t", right: "r", left: "l"};
const CHART_TYPES = {bar: ["bar", "bar"], column: ["bar", "col"], line: ["line"], area: ["area"], pie: ["pie"], donut: ["doughnut"]};
const DONUT_HOLE = 56;  // percent: the donut hole the editor draws (chart.js DONUT_HOLE)
const TINY = 0.001;  // pptxgenjs replaces a zero shadow blur or offset by its default; this rounds to nothing instead

/**
 * Pure function. Slide units to inches, rounded to a thousandth (finer than an EMU matters nowhere).
 *
 * @param {number} v
 * @returns {number}
 *
 * @example inch(96) // 1
 * @example inch(1280) // 13.333
 */
export function inch(v) {
  return Math.round(v / UNITS_PER_INCH * 1000) / 1000;
}

/**
 * Pure function. Slide units (CSS pixels) to points, rounded to a hundredth.
 *
 * @param {number} v
 * @returns {number}
 *
 * @example pt(24) // 18
 */
export function pt(v) {
  return Math.round(v * PT_PER_UNIT * 100) / 100;
}

/**
 * Pure function. A model colour as pptxgenjs wants it: six hex digits without "#", and transparency in percent. Theme
 * slots resolve through the theme, "slot/NN" carries NN percent opacity, `opacity` multiplies in.
 *
 * @param {string|null|undefined} color - "#rrggbb", "#rgb", "#rrggbbaa", "accent1", "accent1/40", "transparent"
 * @param {{colors: object}} theme
 * @param {number} [opacity] - 0–1, e.g. the element's opacity
 * @returns {{color: string, transparency: number}|null}
 *
 * @example colorOf("accent1/40", {colors: {accent1: "#FF8800"}}) // {color: "FF8800", transparency: 60}
 * @example colorOf("#abc", {colors: {}}, 0.5) // {color: "AABBCC", transparency: 50}
 * @example colorOf(null, {colors: {}}) // null
 */
export function colorOf(color, theme, opacity = 1) {
  if (!color) return null;
  if (color === "transparent") return {color: "000000", transparency: 100};
  const [name, alpha] = color.split("/");
  const base = (theme.colors[name] ?? name).toLowerCase();
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(base);
  if (!m) throw new Error(`PPTX export: cannot write the colour "${color}" (resolved to "${base}")`);
  const hex = m[1].length === 3 ? [...m[1]].map(c => c + c).join("") : m[1];
  const own = hex.length === 8 ? parseInt(hex.slice(6), 16) / 255 : 1;
  const a = own * (alpha === undefined ? 1 : Number(alpha) / 100) * opacity;
  return {color: hex.slice(0, 6).toUpperCase(), transparency: Math.round((1 - a) * 100)};
}

/**
 * Pure function. The OOXML colour element for a colour (with its alpha).
 *
 * @param {string} color
 * @param {object} theme
 * @param {number} [opacity]
 * @returns {string}
 *
 * @example colorXml("#ff0000/50", {colors: {}}) // '<a:srgbClr val="FF0000"><a:alpha val="50000"/></a:srgbClr>'
 * @example colorXml("text", {colors: {text: "#000000"}}) // '<a:srgbClr val="000000"/>'
 */
export function colorXml(color, theme, opacity = 1) {
  const c = colorOf(color, theme, opacity);
  return c.transparency ? `<a:srgbClr val="${c.color}"><a:alpha val="${(100 - c.transparency) * 1000}"/></a:srgbClr>` : `<a:srgbClr val="${c.color}"/>`;
}

/**
 * Pure function. A gradient fill (linear or radial) as an OOXML <a:gradFill>.
 * Linear angles are CSS angles (90 = left to right); OOXML's 0 is left to right, clockwise. `scaled` makes the angle
 * follow the box's proportions, as an SVG gradient in bounding-box units does (shapes); backgrounds use true angles.
 * `inscribed` (shapes) maps radial stops from the box's inscribed ellipse (SVG r = 50%) to OOXML's corner-reaching circle.
 *
 * @param {object} fill - {type: "gradient", angle, stops} or {type: "radial", cx, cy, stops}
 * @param {object} theme
 * @param {{opacity?: number, scaled?: boolean, inscribed?: boolean}} [opts]
 * @returns {string}
 *
 * @example gradFillXml({type: "gradient", angle: 180, stops: [{pos: 0, color: "#000000"}, {pos: 1, color: "#ffffff"}]}, {colors: {}}) // '<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:srgbClr val="000000"/></a:gs><a:gs pos="100000"><a:srgbClr val="FFFFFF"/></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill>'
 * @example gradFillXml({type: "radial", stops: [{pos: 0, color: "#ff0000"}, {pos: 1, color: "#ff0000/0"}]}, {colors: {}}).includes('path="circle"') // true
 */
export function gradFillXml(fill, theme, {opacity = 1, scaled = false, inscribed = false} = {}) {
  const k = fill.type === "radial" && inscribed ? INSCRIBED : 1;
  const stops = [...fill.stops].sort((a, b) => a.pos - b.pos);
  const gs = stops.map(s => `<a:gs pos="${Math.round(s.pos * k * 100000)}">${colorXml(s.color, theme, opacity)}</a:gs>`).join("");
  const tail = k < 1 ? `<a:gs pos="100000">${colorXml(stops.at(-1).color, theme, opacity)}</a:gs>` : "";
  if (fill.type === "radial") {
    const cx = Math.round((fill.cx ?? 50) * 1000), cy = Math.round((fill.cy ?? 50) * 1000);
    return `<a:gradFill rotWithShape="1"><a:gsLst>${gs}${tail}</a:gsLst><a:path path="circle"><a:fillToRect l="${cx}" t="${cy}" r="${100000 - cx}" b="${100000 - cy}"/></a:path></a:gradFill>`;
  }
  const ang = ((((fill.angle ?? 180) - 90) % 360) + 360) % 360;
  return `<a:gradFill rotWithShape="1"><a:gsLst>${gs}</a:gsLst><a:lin ang="${Math.round(ang * 60000)}" scaled="${scaled ? 1 : 0}"/></a:gradFill>`;
}

/**
 * Pure function. A link (run or shape) as a pptxgenjs hyperlink, or undefined.
 *
 * @param {string|{url?: string, slide?: number}|null|undefined} link
 * @returns {{url: string}|{slide: number}|undefined}
 *
 * @example linkOf("https://example.com") // {url: "https://example.com"}
 * @example linkOf({slide: 3}) // {slide: 3}
 * @example linkOf(null) // undefined
 */
export function linkOf(link) {
  if (!link) return undefined;
  if (typeof link === "string") return {url: link};
  if (link.url) return {url: link.url};
  if (link.slide) return {slide: link.slide};
  return undefined;
}

/**
 * Pure function. A text body's paragraphs as pptxgenjs text runs: each paragraph's last run ends the line, and every
 * run carries its paragraph's options (pptxgenjs reads them per run). Field runs become their value as plain text.
 * Also returns each paragraph's bullet colour (hex or null), which pptx.js patches in.
 *
 * @param {object} body - text body
 * @param {object} theme
 * @param {{number: number, count: number, opacity?: number}} ctx - slide number and count (fields), element opacity
 * @returns {{runs: object[], bulletColors: (string|null)[]}}
 *
 * @example // runsOf(textBody("Hi"), theme, {number: 1, count: 3}).runs[0] -> {text: "Hi", options: {fontSize: 18, align: "left", ...}}
 */
export function runsOf(body, theme, ctx) {
  const markers = listMarkers(body.paragraphs);
  const runs = [], bulletColors = [];
  body.paragraphs.forEach((p, i) => {
    const own = p.runs.filter(r => r.text || r.field);
    const source = own.length ? own : [{text: ""}];
    const first = effectiveRun(source[0], body.defaults);
    const para = paragraphOptions(p, markers[i], pt(first.size ?? body.defaults.size));
    bulletColors.push(p.list && p.bulletColor ? colorOf(p.bulletColor, theme).color : null);
    source.forEach((r, j) => {
      const last = j === source.length - 1 && i < body.paragraphs.length - 1;
      runs.push({text: runText(r, effectiveRun(r, body.defaults), ctx), options: {...para, ...runOptions(effectiveRun(r, body.defaults), theme, ctx.opacity ?? 1), ...(last ? {breakLine: true} : {})}});
    });
  });
  return {runs, bulletColors};
}

/**
 * Pure function. A run's text: a field's live value, upper case when the run is in capitals.
 *
 * @example runText({text: "#", field: "slideNumber"}, {}, {number: 4, count: 9}) // "4"
 * @example runText({text: "Hi"}, {caps: true}, {number: 1, count: 1}) // "HI"
 */
function runText(r, style, ctx) {
  const text = r.field === "slideNumber" ? String(ctx.number) : r.field === "slideCount" ? String(ctx.count) : r.text;
  return style.caps ? text.toUpperCase() : text;
}

/**
 * Pure function. pptxgenjs paragraph options: alignment, list marker, level, line height and spacing.
 *
 * @example paragraphOptions({align: "center", list: null, level: 0}, null, 18).align // "center"
 * @example paragraphOptions({list: "number", level: 1}, "a.", 18).bullet.style // "alphaLcPeriod"
 */
function paragraphOptions(p, marker, sizePt) {
  const level = p.level ?? 0;
  const indent = Math.round(hangEms(marker) * sizePt * 100) / 100;
  const bullet = p.list === "bullet" ? {characterCode: marker.codePointAt(0).toString(16).toUpperCase().padStart(4, "0"), indent}
    : p.list === "number" ? {type: "number", style: NUMBER_STYLES[level % NUMBER_STYLES.length], startAt: p.start ?? 1, indent} : false;
  const out = {align: p.align ?? "left", bullet};
  if (level) out.indentLevel = level;
  if (p.lineHeight) out.lineSpacingMultiple = Math.round(p.lineHeight / DEFAULT_LINE_HEIGHT * 100) / 100;  // OOXML's 100% line is the font's natural line, about 1.2 em
  if (p.spaceBefore) out.paraSpaceBefore = pt(p.spaceBefore);
  if (p.spaceAfter) out.paraSpaceAfter = pt(p.spaceAfter);
  return out;
}

/**
 * Pure function. pptxgenjs run options from a run's effective style.
 *
 * @example runOptions({font: "heading", size: 40, color: "text", b: true}, {colors: {text: "#111111"}, fonts: {heading: "Lora", body: "Inter"}}, 1) // {fontFace: "Lora", fontSize: 30, color: "111111", bold: true}
 */
function runOptions(s, theme, opacity) {
  const out = {fontFace: resolveFont(s.font, theme), fontSize: pt(s.size)};
  const color = colorOf(s.color ?? "text", theme, opacity);
  out.color = color.color;
  if (color.transparency) out.transparency = color.transparency;
  if (s.b) out.bold = true;
  if (s.i) out.italic = true;
  if (s.u) out.underline = {style: "sng"};
  if (s.s) out.strike = "sngStrike";
  if (s.highlight) out.highlight = solidHex(s.highlight, theme).slice(1).toUpperCase();  // OOXML highlights are opaque: a tint is mixed over the theme background
  if (s.baseline === "sup") out.superscript = true;
  if (s.baseline === "sub") out.subscript = true;
  if (s.spacing) out.charSpacing = pt(s.spacing);
  if (linkOf(s.link)) out.hyperlink = linkOf(s.link);
  return out;
}

/**
 * Pure function. pptxgenjs text-box options for a body: vertical anchor, insets (points, [left, right, bottom, top]),
 * autofit and wrap. `extra` adds a geometry inset [t, r, b, l] in slide units.
 *
 * @example textOptions({vAlign: "middle", padding: [8, 12, 8, 12], autofit: "shrink"}).margin // [9, 9, 6, 6]
 */
export function textOptions(body, extra = [0, 0, 0, 0]) {
  const [t, r, b, l] = (body.padding ?? [0, 0, 0, 0]).map((v, i) => v + extra[i]);
  const fit = {shrink: "shrink", resize: "resize"}[body.autofit] ?? "none";
  return {valign: body.vAlign ?? "top", margin: [pt(l), pt(r), pt(b), pt(t)], fit, wrap: body.wrap !== false};
}

/**
 * Pure function. A stroke as pptxgenjs line options (null for none).
 *
 * @example lineOf({color: "#000000", width: 4, dash: "dot"}, {colors: {}}) // {color: "000000", width: 3, dashType: "sysDot"}
 * @example lineOf(null, {colors: {}}) // null
 */
export function lineOf(stroke, theme, opacity = 1) {
  if (!stroke || !stroke.width) return null;
  const c = colorOf(stroke.color ?? "text", theme, opacity);
  return {color: c.color, width: pt(stroke.width), dashType: DASHES[stroke.dash ?? "solid"] ?? "solid", ...(c.transparency ? {transparency: c.transparency} : {})};
}

/**
 * Pure function. A shadow {color, blur, dx, dy} (slide units) as a pptxgenjs outer shadow.
 *
 * @example shadowOf({color: "#000000/40", blur: 12, dx: 0, dy: 6}, {colors: {}}) // {type: "outer", color: "000000", opacity: 0.4, blur: 9, offset: 4.5, angle: 90}
 * @example shadowOf(null, {colors: {}}) // undefined
 */
export function shadowOf(shadow, theme) {
  if (!shadow) return undefined;
  const c = colorOf(shadow.color ?? "#000000/35", theme);
  const dx = shadow.dx ?? 0, dy = shadow.dy ?? 0;
  const angle = Math.round(((Math.atan2(dy, dx) * 180 / Math.PI) + 360) % 360);
  return {type: "outer", color: c.color, opacity: (100 - c.transparency) / 100, blur: pt(shadow.blur ?? 0) || TINY, offset: pt(Math.hypot(dx, dy)) || TINY, angle};
}

/**
 * Pure function. SVG path data as pptxgenjs custom-geometry points (inches, relative to the box), arcs and shorthand
 * curves turned into cubic Béziers. `sx`, `sy` scale the path first (an icon's 24-unit box to the shape).
 *
 * @param {string} d
 * @param {number} [sx]
 * @param {number} [sy]
 * @returns {object[]}
 *
 * @example pathPoints("M0 0H96V48Z") // [{x: 0, y: 0, moveTo: true}, {x: 1, y: 0}, {x: 1, y: 0.5}, {close: true}]
 */
export function pathPoints(d, sx = 1, sy = 1) {
  const out = [];
  let x = 0, y = 0, sub = {x: 0, y: 0};
  const p = (px, py) => ({x: inch(px), y: inch(py)});
  for (const [cmd, ...a] of svgpath(d).scale(sx, sy).abs().unshort().unarc().segments) {
    switch (cmd) {
      case "M": x = a[0]; y = a[1]; sub = {x, y}; out.push({...p(x, y), moveTo: true}); break;
      case "L": x = a[0]; y = a[1]; out.push(p(x, y)); break;
      case "H": x = a[0]; out.push(p(x, y)); break;
      case "V": y = a[0]; out.push(p(x, y)); break;
      case "C": x = a[4]; y = a[5]; out.push({...p(x, y), curve: {type: "cubic", x1: inch(a[0]), y1: inch(a[1]), x2: inch(a[2]), y2: inch(a[3])}}); break;
      case "Q": x = a[2]; y = a[3]; out.push({...p(x, y), curve: {type: "quadratic", x1: inch(a[0]), y1: inch(a[1])}}); break;
      case "Z": case "z": out.push({close: true}); x = sub.x; y = sub.y; break;
      default: throw new Error(`PPTX export: unexpected path command "${cmd}"`);
    }
  }
  return out;
}

/**
 * Pure function. The geometry a shape exports as: an OOXML preset when the shape uses its preset's default adjustment
 * (a rounded rectangle maps its radius), else its own outline as custom geometry, so it looks the same.
 *
 * @param {object} el - shape element
 * @returns {{shape: string, rectRadius?: number}|{shape: "custGeom", points: object[]}}
 *
 * @example geometryOf({geom: "ellipse", w: 96, h: 96}) // {shape: "ellipse"}
 * @example geometryOf({geom: "roundRect", w: 192, h: 96, adj: 0.5}) // {shape: "roundRect", rectRadius: 0.25}
 * @example geometryOf({geom: "star5", w: 96, h: 96, adj: 0.2}).shape // "custGeom"
 */
export function geometryOf(el) {
  const g = geomOf(el.geom);
  if (el.geom === "icon") return {shape: "custGeom", points: pathPoints(el.iconPath ?? "", el.w / ICON_BOX, el.h / ICON_BOX)};
  if (el.geom === "roundRect") return {shape: "roundRect", rectRadius: inch(adjOf(el) * Math.min(el.w, el.h) / 2)};
  if (g.pptx && (el.adj === undefined || el.adj === null || el.adj === g.adj)) return {shape: PRESET_NAMES[g.pptx] ?? g.pptx};
  return {shape: "custGeom", points: pathPoints(geomPath(el))};
}

/**
 * Pure function. The box, rotation and flips of an element as pptxgenjs options.
 *
 * @example boxOptions({x: 96, y: 48, w: 192, h: 96, rot: 30, flipH: true}) // {x: 1, y: 0.5, w: 2, h: 1, rotate: 30, flipH: true}
 */
function boxOptions(el) {
  const out = {x: inch(el.x), y: inch(el.y), w: inch(el.w), h: inch(el.h)};
  if (el.rot) out.rotate = el.rot;
  if (el.flipH) out.flipH = true;
  if (el.flipV) out.flipV = true;
  return out;
}

/**
 * Pure function. The ops that draw one element (groups expand to their children, with the group's rotation, flips and
 * opacity baked in). Hidden elements and empty placeholders draw nothing.
 *
 * @param {object} el
 * @param {{theme: object, assets: object, number: number, count: number, fits?: Map<string, number>}} ctx - fits: measured shrink-to-fit scales
 * @returns {object[]}
 *
 * @example // elementOps(shape({geom: "ellipse"}), ctx)[0].kind === "shape"
 */
export function elementOps(el, ctx) {
  if (el.hidden) return [];
  switch (el.type) {
    case "group": {
      const o = el.opacity ?? 1;
      return ungroupChildren(el).flatMap(child => elementOps({...child, opacity: (child.opacity ?? 1) * o}, ctx));
    }
    case "shape": return shapeOps(el, ctx);
    case "image": return imageOps(el, ctx);
    case "table": return [tableOp(el, ctx)];
    case "chart": return [chartOp(el, ctx)];
    case "connector": return [connectorOp(el, ctx)];
    default: throw new Error(`PPTX export: unknown element type "${el.type}"`);
  }
}

/**
 * Pure function. A shape's ops: its geometry (fill, line, shadow) and text as one shape. A pattern or picture fill is
 * painted as a picture under the shape (op "raster"); a gradient fill is patched in as an OOXML gradient. A vertically
 * flipped shape with text writes its text as a separate box (OOXML would turn the text upside down; the editor never does).
 *
 * @example // shapeOps({type: "shape", geom: "rect", x: 0, y: 0, w: 96, h: 96, fill: {type: "solid", color: "accent1"}}, ctx)
 */
function shapeOps(el, ctx) {
  const {theme} = ctx;
  const opacity = el.opacity ?? 1;
  const fill = el.fill ?? {type: "none"};
  const geom = geometryOf(el);
  const open = geomOf(el.geom).open;
  const hasText = Boolean(el.text) && !isEmptyBody(el.text);
  if (el.placeholder && !hasText && fill.type === "none" && !el.stroke) return [];
  const ops = [];
  const options = {...boxOptions(el), objectName: el.name ?? (el.placeholder ? `${el.placeholder} placeholder` : el.geom)};
  if (geom.rectRadius !== undefined) options.rectRadius = geom.rectRadius;
  if (geom.points) options.points = geom.points;
  const patch = {};
  if (fill.type === "solid" && !open) options.fill = colorOf(fill.color, theme, opacity);
  else if ((fill.type === "gradient" || fill.type === "radial") && !open) {
    options.fill = colorOf(fill.stops[0].color, theme, opacity);
    patch.fill = gradFillXml(fill, theme, {opacity, scaled: true, inscribed: true});
  } else if (fill.type === "pattern" || fill.type === "image") ops.push({kind: "raster", el, fill});
  const line = el.stroke ? lineOf(el.stroke, theme, opacity) : open && fill.type === "solid" ? lineOf({color: fill.color, width: OPEN_LINE}, theme, opacity) : null;
  if (line) options.line = line;
  if (el.shadow) options.shadow = shadowOf(el.shadow, theme);
  if (linkOf(el.link)) options.hyperlink = linkOf(el.link);
  if (el.textbox) options.isTextBox = true;
  const separateText = hasText && el.flipV;
  if (hasText && !separateText) Object.assign(options, textOptions(el.text, geom.points ? geomInsets(el) : [0, 0, 0, 0]));
  const text = hasText && !separateText ? textOf(el.text, ctx, opacity, patch) : null;
  if (text && el.text.autofit === "shrink") patch.fontScale = fontScale(el, ctx);
  const drawn = options.fill || options.line || text;
  if (drawn) ops.push({kind: "shape", shape: geom.shape, text, options, ...(Object.keys(patch).length ? {patch} : {})});
  if (separateText) {
    const textPatch = el.text.autofit === "shrink" ? {fontScale: fontScale(el, ctx)} : {};
    const box = {...boxOptions({...el, flipH: false, flipV: false}), objectName: `${options.objectName} text`, ...textOptions(el.text, geomInsets(el))};
    ops.push({kind: "shape", shape: "rect", text: textOf(el.text, ctx, opacity, textPatch), options: box, ...(Object.keys(textPatch).length ? {patch: textPatch} : {})});
  }
  return ops;
}

/**
 * Pure function. The shrink-to-fit scale of a shape's text as OOXML stores it (thousandths of a percent): the scale the
 * editor's renderer measured (ctx.fits, by element id), else full size.
 *
 * @example fontScale({id: "a"}, {fits: new Map([["a", 0.8]])}) // 80000
 * @example fontScale({id: "b"}, {}) // 100000
 */
function fontScale(el, ctx) {
  return Math.round((ctx.fits?.get(el.id) ?? 1) * 100000);
}

/**
 * Pure function (fills `patch` with the body's column and bullet colour patches). A body's pptxgenjs runs.
 *
 * @example // textOf(textBody("Hi"), ctx, 1, {}).length === 1
 */
function textOf(body, ctx, opacity, patch) {
  const {runs, bulletColors} = runsOf(body, ctx.theme, {...ctx, opacity});
  if (bulletColors.some(Boolean)) patch.bulletColors = bulletColors;
  if (body.columns > 1) patch.columns = {count: body.columns, gap: Math.round(COLUMN_GAP * EMU_PER_UNIT)};
  return runs;
}

/**
 * Pure function. An image's ops: the picture with its crop (OOXML source rectangle), opacity, flips and shadow; a corner
 * radius and a line are patched in. An SVG or other format the file cannot hold, or a missing asset, is reported.
 *
 * @example // imageOps({type: "image", assetId: "a", x: 0, y: 0, w: 96, h: 96, crop: {l: 0.1, t: 0, r: 0.1, b: 0}}, ctx)[0].options.sizing.type === "crop"
 */
function imageOps(el, ctx) {
  const asset = ctx.assets[el.assetId];
  if (!asset) return [{kind: "note", text: "a missing picture was left out"}];
  const crop = el.crop ?? {l: 0, t: 0, r: 0, b: 0};
  const options = {...boxOptions(el), objectName: el.name ?? "Picture", altText: el.alt ?? asset.name ?? "", data: asset.data};
  if (crop.l || crop.t || crop.r || crop.b) {
    const fullW = el.w / (1 - crop.l - crop.r), fullH = el.h / (1 - crop.t - crop.b);
    Object.assign(options, {w: inch(fullW), h: inch(fullH), sizing: {type: "crop", x: inch(crop.l * fullW), y: inch(crop.t * fullH), w: inch(el.w), h: inch(el.h)}});
  }
  if ((el.opacity ?? 1) < 1) options.transparency = Math.round((1 - el.opacity) * 100);
  if (el.shadow) options.shadow = shadowOf(el.shadow, ctx.theme);
  const patch = {};
  if (el.radius) patch.radius = Math.min(50000, Math.round(el.radius / Math.min(el.w, el.h) * 100000));
  if (el.stroke?.width) patch.line = `<a:ln w="${Math.round(el.stroke.width * EMU_PER_UNIT)}"><a:solidFill>${colorXml(el.stroke.color ?? "text", ctx.theme)}</a:solidFill></a:ln>`;
  return [{kind: "image", mime: asset.mime, options, ...(Object.keys(patch).length ? {patch} : {})}];
}

/**
 * Pure function. A table as a pptxgenjs table: drawn cells only (covered cells are left out, as pptxgenjs expects), each
 * with its style preset's fill, text colour and weight, its borders, alignment and insets; column widths and row
 * heights scaled to the box.
 *
 * @example // tableOp(table([["A", "B"], ["1", "2"]]), ctx).rows.length === 2
 */
function tableOp(el, ctx) {
  const {theme} = ctx;
  const style = {accent: "accent1", border: "muted/40", ...el.style};
  const lines = tableStyleOf(style).look(style).lines;
  const map = spanMap(el.rows);
  const lastRow = el.rows.length, lastCol = el.cols.length - 1;
  const xs = edges(el.cols, el.w), ys = edges(el.rows.map(r => r.h), el.h);
  const horizontal = row => (row === 0 || row === lastRow ? lines.outerH : style.header && row === 1 ? lines.header ?? lines.innerH : lines.innerH);
  const border = spec => (spec ? {type: "solid", pt: pt(spec.width), color: solidHex(spec.color, theme).slice(1).toUpperCase()} : {type: "none"});
  const rows = el.rows.map((row, r) => row.cells.flatMap((cell, c) => {
    if (map[r][c][0] !== r || map[r][c][1] !== c) return [];
    const look = cellLook(el, r, c);
    const body = styledBody(cell.text, look);
    const r1 = Math.min(el.rows.length, r + (cell.rowSpan ?? 1)) - 1, c1 = Math.min(el.cols.length, c + (cell.colSpan ?? 1)) - 1;
    const fill = cell.fill ? (cell.fill.type === "solid" ? cell.fill.color : cell.fill.stops?.[0]?.color ?? null) : look.fill;
    const options = {valign: body.vAlign ?? "middle", margin: cellMargin(body.padding ?? [0, 0, 0, 0]),
      border: [border(horizontal(r)), border(c1 === lastCol ? lines.outerV : lines.innerV), border(horizontal(r1 + 1)), border(c === 0 ? lines.outerV : lines.innerV)]};
    if (fill) options.fill = colorOf(fill, theme);
    if (cell.colSpan > 1) options.colspan = cell.colSpan;
    if (cell.rowSpan > 1) options.rowspan = cell.rowSpan;
    return [{text: runsOf(body, theme, ctx).runs, options}];
  }));
  const colW = el.cols.map((_, i) => inch(xs[i + 1] - xs[i])), rowH = el.rows.map((_, i) => inch(ys[i + 1] - ys[i]));
  return {kind: "table", rows, options: {x: inch(el.x), y: inch(el.y), w: inch(el.w), h: inch(el.h), colW, rowH, objectName: el.name ?? "Table"}};
}

/**
 * Pure function. Cell insets [t, r, b, l] for pptxgenjs, in inches (it reads values of 1 or more as points instead, so
 * insets of an inch or more go as points).
 *
 * @example cellMargin([6, 12, 6, 12]) // [0.063, 0.125, 0.063, 0.125]
 * @example cellMargin([96, 0, 0, 0]) // [72, 0, 0, 0]
 */
function cellMargin(padding) {
  return padding[0] >= UNITS_PER_INCH ? padding.map(pt) : padding.map(inch);
}

/**
 * Pure function. An Excel number format for a chart's numberFormat ("" = automatic), grouping thousands as the editor does.
 *
 * @example formatCode("0.0%") // '#,##0.0"%"'
 * @example formatCode("$0") // "$#,##0"
 * @example formatCode("k") // '[>=1000000]0.0,,"M";[>=1000]0.0,"k";0'
 * @example formatCode("") // "General"
 */
export function formatCode(format) {
  if (!format) return "General";
  if (format === "k") return '[>=1000000]0.0,,"M";[>=1000]0.0,"k";0';  // compact thousands and millions (Excel allows two conditions)
  return format.replace("0", "#,##0").replace("%", '"%"');  // the editor appends a percent sign without scaling the value
}

/**
 * Pure function. A chart as a native pptxgenjs chart: type, data, series (or slice) colours, title, legend, labels,
 * gridlines, stacking, smoothing, axis range, number format and fonts.
 *
 * @example // chartOp(chart("pie", data), ctx).type === "pie"
 */
function chartOp(el, ctx) {
  const {theme} = ctx;
  const o = el.options ?? {};
  const [type, barDir] = CHART_TYPES[el.chartType] ?? CHART_TYPES.column;
  const round = type === "pie" || type === "doughnut";
  const series = round ? el.data.series.slice(0, 1) : el.data.series;
  const colors = round ? el.data.categories.map((_, i) => seriesColor(i)) : series.map((s, i) => seriesColor(i, s.color));
  const hex = c => solidHex(c, theme).slice(1).toUpperCase();
  const fs = pt(o.fontSize ?? 16), font = resolveFont("body", theme), text = hex("text"), muted = hex("muted");
  const options = {x: inch(el.x), y: inch(el.y), w: inch(el.w), h: inch(el.h), objectName: el.name ?? "Chart", chartColors: colors.map(hex),
    showLegend: (o.legend ?? "bottom") !== "none", legendPos: LEGEND[o.legend] ?? "b", legendFontSize: fs, legendColor: text, legendFontFace: font,
    showTitle: Boolean(o.title), title: o.title || undefined, titleFontSize: Math.round(fs * 1.25 * 100) / 100, titleColor: text, titleFontFace: font,
    dataLabelFontSize: fs, dataLabelColor: text, dataLabelFontFace: font, dataLabelFormatCode: formatCode(o.numberFormat)};
  if (round) {
    Object.assign(options, {showPercent: Boolean(o.labels), showValue: false, dataBorder: {pt: 1, color: hex("background")}});
    if (type === "doughnut") options.holeSize = DONUT_HOLE;
  } else {
    Object.assign(options, {showValue: Boolean(o.labels), catAxisLabelColor: muted, valAxisLabelColor: muted, catAxisLabelFontSize: fs, valAxisLabelFontSize: fs,
      catAxisLabelFontFace: font, valAxisLabelFontFace: font, valAxisLabelFormatCode: formatCode(o.numberFormat),
      valGridLine: o.gridlines === false ? {style: "none"} : {color: hex("muted/30"), style: "solid", size: 1}, catGridLine: {style: "none"},
      catAxisLineShow: true, valAxisLineShow: false});
    if (barDir) Object.assign(options, {barDir, barGrouping: o.stacked ? "stacked" : "clustered"});
    if (type === "area" && o.stacked) options.barGrouping = "stacked";  // pptxgenjs reads an area chart's stacking from barGrouping
    if (type === "line") Object.assign(options, {lineSmooth: Boolean(o.smooth), lineDataSymbol: o.markers === false ? "none" : "circle", lineSize: 2});
    if (o.axisMin !== null && o.axisMin !== undefined) options.valAxisMinVal = o.axisMin;
    if (o.axisMax !== null && o.axisMax !== undefined) options.valAxisMaxVal = o.axisMax;
  }
  const flip = list => (barDir === "bar" ? [...list].reverse() : list);  // horizontal bars run bottom-up in OOXML; reversed, the first category is on top as in the editor (axis flags for this render differently per program)
  const data = series.map(s => ({name: s.name, labels: flip(el.data.categories), values: flip(s.values.map(v => v ?? 0))}));
  return {kind: "chart", type, data, options};
}

/**
 * Pure function. A connector as a line (straight) or an open custom path (elbow, curved) with its arrow heads.
 *
 * @example connectorOp({type: "connector", start: {x: 96, y: 96}, end: {x: 0, y: 0}, route: "straight", stroke: {color: "#000000", width: 2}, headEnd: "none", tailEnd: "triangle"}, {theme: {colors: {}}}).options.flipH // true
 */
function connectorOp(el, ctx) {
  const {start: a, end: b} = el;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
  const line = {...lineOf(el.stroke ?? {color: "text", width: 3}, ctx.theme, el.opacity ?? 1), beginArrowType: ARROWS[el.headEnd ?? "none"], endArrowType: ARROWS[el.tailEnd ?? "none"]};
  const options = {x: inch(x), y: inch(y), w: inch(w), h: inch(h), line, objectName: el.name ?? "Connector"};
  if (el.route === "elbow" || el.route === "curved") {
    const local = {...el, start: {x: a.x - x, y: a.y - y}, end: {x: b.x - x, y: b.y - y}};
    return {kind: "shape", shape: "custGeom", text: null, options: {...options, points: pathPoints(connectorPath(local))}};
  }
  if (b.x < a.x) options.flipH = true;
  if (b.y < a.y) options.flipV = true;
  return {kind: "shape", shape: "line", text: null, options};
}

/**
 * Pure function. A slide's transition and automatic advance as an OOXML <p:transition> (or "" for neither). Effects
 * OOXML 2007 lacks (flip, cube, morph) use the 2010 extensions with a fade fallback. The editor's direction is the edge
 * the new slide comes from; OOXML names the way it moves.
 *
 * @param {object} slide
 * @returns {string}
 *
 * @example transitionXml({transition: {effect: "push", duration: 0.6, direction: "right"}, advance: {onClick: true, after: null}}) // '<p:transition spd="fast"><p:push dir="l"/></p:transition>'
 * @example transitionXml({transition: {effect: "none"}, advance: {onClick: false, after: 5}}) // '<p:transition advClick="0" advTm="5000"/>'
 * @example transitionXml({transition: {effect: "none"}, advance: {onClick: true, after: null}}) // ""
 */
export function transitionXml(slide) {
  const t = slide.transition ?? {effect: "none"}, adv = slide.advance ?? {onClick: true, after: null};
  const FAST = 0.6, MEDIUM = 0.9;  // seconds: OOXML's speeds are 0.5, 0.75 and 1 s
  const spd = (t.duration ?? 0.6) <= FAST ? "fast" : (t.duration ?? 0.6) <= MEDIUM ? "med" : "slow";
  const dir = {right: "l", left: "r", up: "d", down: "u"}[t.direction ?? "right"] ?? "l";
  const attrs = `${adv.onClick === false ? ' advClick="0"' : ""}${adv.after ? ` advTm="${Math.round(adv.after * 1000)}"` : ""}`;
  const basic = {fade: "<p:fade/>", push: `<p:push dir="${dir}"/>`, wipe: `<p:wipe dir="${dir}"/>`, split: `<p:split orient="${dir === "l" || dir === "r" ? "vert" : "horz"}" dir="out"/>`,
    cover: `<p:cover dir="${dir}"/>`, uncover: `<p:pull dir="${dir}"/>`, zoom: "<p:zoom/>"}[t.effect];
  if (basic) return `<p:transition spd="${spd}"${attrs}>${basic}</p:transition>`;
  const P14 = "http://schemas.microsoft.com/office/powerpoint/2010/main", P159 = "http://schemas.microsoft.com/office/powerpoint/2015/09/main";
  const ext = {flip: ["p14", P14, `<p14:flip dir="${dir === "l" || dir === "r" ? dir : "l"}"/>`], cube: ["p14", P14, `<p14:prism dir="${dir}"/>`], morph: ["p159", P159, '<p159:morph option="byObject"/>']}[t.effect];
  if (ext) {
    const [prefix, ns, child] = ext;
    const dur = Math.round((t.duration ?? 0.6) * 1000);
    const p14 = prefix === "p14" ? "" : ` xmlns:p14="${P14}"`;  // p14:dur needs the 2010 namespace too
    return `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:${prefix}="${ns}"${p14} Requires="${prefix}">` +
      `<p:transition spd="${spd}" p14:dur="${dur}"${attrs}>${child}</p:transition></mc:Choice><mc:Fallback><p:transition spd="${spd}"${attrs}><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>`;
  }
  return attrs ? `<p:transition${attrs}/>` : "";
}

/**
 * Pure function. Keep only each paragraph's first <a:pPr>: pptxgenjs writes one per run, which is invalid OOXML.
 *
 * @param {string} xml
 * @returns {string}
 *
 * @example dedupeParagraphProps('<a:p><a:pPr algn="l"/><a:r/><a:pPr algn="l"/><a:r/></a:p>') // '<a:p><a:pPr algn="l"/><a:r/><a:r/></a:p>'
 */
export function dedupeParagraphProps(xml) {
  return xml.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (whole, inner) => {
    let seen = false;
    return `<a:p>${inner.replace(/<a:pPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:pPr>)/g, m => (seen ? "" : (seen = true, m)))}</a:p>`;
  });
}

/**
 * Pure function. Apply an op's patch to its XML element (a <p:sp> or <p:pic>): a gradient fill in place of the solid
 * one, the shrink-to-fit scale, text columns, bullet colours per paragraph, a picture's rounded corners and line.
 *
 * @param {string} block - the element's XML
 * @param {{fill?: string, fontScale?: number, columns?: {count: number, gap: number}, bulletColors?: (string|null)[], radius?: number, line?: string}} patch
 * @returns {string}
 *
 * @example patchElement('<p:sp><p:spPr><a:prstGeom prst="rect"><a:avLst></a:avLst></a:prstGeom><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></p:spPr></p:sp>', {fill: "<a:gradFill/>"}) // '<p:sp><p:spPr><a:prstGeom prst="rect"><a:avLst></a:avLst></a:prstGeom><a:gradFill/></p:spPr></p:sp>'
 * @example patchElement('<p:pic><p:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>', {radius: 10000}) // '<p:pic><p:spPr><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 10000"/></a:avLst></a:prstGeom></p:spPr></p:pic>'
 */
export function patchElement(block, patch) {
  let out = block;
  if (patch.fill) {
    const geomEnd = Math.max(out.indexOf("</a:prstGeom>"), out.indexOf("</a:custGeom>"));
    const at = out.indexOf("<a:solidFill>", geomEnd);
    if (geomEnd < 0 || at < 0) throw new Error("PPTX export: no shape fill to replace with a gradient");
    const end = out.indexOf("</a:solidFill>", at) + "</a:solidFill>".length;
    out = out.slice(0, at) + patch.fill + out.slice(end);
  }
  if (patch.fontScale) out = out.replace("<a:normAutofit/>", `<a:normAutofit fontScale="${patch.fontScale}"/>`);
  if (patch.columns) out = out.replace("<a:bodyPr", `<a:bodyPr numCol="${patch.columns.count}" spcCol="${patch.columns.gap}"`);
  if (patch.bulletColors) {
    let i = 0;
    out = out.replace(/<a:p>(<a:pPr\b[^>]*>)([\s\S]*?)(?=<\/a:p>)/g, (whole, open, rest) => {
      const color = patch.bulletColors[i++];
      return color && rest.includes("<a:buSzPct") ? `<a:p>${open}${rest.replace("<a:buSzPct", `<a:buClr><a:srgbClr val="${color}"/></a:buClr><a:buSzPct`)}` : whole;
    });
  }
  if (patch.radius) out = out.replace('<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>', `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${patch.radius}"/></a:avLst></a:prstGeom>`);
  if (patch.line) out = out.replace("</a:prstGeom>", `</a:prstGeom>${patch.line}`);
  return out;
}

/** The marker pptx.js appends to an op's object name so its patch can find the element in the slide XML. */
export const MARK = "\u00a7";

/**
 * Pure function. A slide's XML with its patches: paragraph properties de-duplicated, each marked element patched (and
 * its marker removed from the name), the background's fill set (a solid colour or gradient), and the transition added.
 *
 * @param {string} xml - ppt/slides/slideN.xml
 * @param {{patches: Map<number, object>, background?: string|null, transition?: string}} edits
 * @returns {string}
 *
 * @example patchSlideXml('<p:sld><p:clrMapOvr/></p:sld>', {patches: new Map(), transition: "<p:transition/>"}) // '<p:sld><p:clrMapOvr/><p:transition/></p:sld>'
 */
export function patchSlideXml(xml, {patches, background = null, transition = ""}) {
  let out = dedupeParagraphProps(xml);
  const name = new RegExp(`name="([^"]*?) ${MARK}(\\d+)"`, "g");
  out = out.replace(/<p:(sp|pic)>[\s\S]*?<\/p:\1>/g, block => {
    const m = new RegExp(name.source).exec(block);
    if (!m) return block;
    const patch = patches.get(Number(m[2]));
    return patchElement(block, patch ?? {}).replace(m[0], `name="${m[1]}"`);
  });
  if (background) {
    const at = out.indexOf("<p:bgPr>");
    if (at < 0) throw new Error("PPTX export: the slide has no background to patch");
    const start = at + "<p:bgPr>".length, end = out.indexOf("</p:bgPr>", start);
    out = `${out.slice(0, start)}${background}<a:effectLst/>${out.slice(end)}`;  // OOXML requires the effect list after the fill
  }
  if (transition) out = out.replace("</p:sld>", `${transition}</p:sld>`);
  return out;
}
