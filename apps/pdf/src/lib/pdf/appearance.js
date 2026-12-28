/**
 * Annotation appearance streams for Penguin PDF: pure functions that turn a model Annot (see ../model.js) into the
 * PDF content-stream operators of its /AP /N form XObject, plus the layout numbers the on-screen editor reuses so the
 * screen preview matches the saved file.
 *
 * Every appearance is drawn directly in page user space: the form XObject's /BBox equals the annotation's /Rect and its
 * /Matrix is the identity, so the PDF's BBox-to-Rect mapping is the identity and no coordinate is transformed.
 *
 * Text uses the standard 14 fonts Helvetica / Helvetica-Bold with WinAnsiEncoding (no font file embedded). Characters
 * WinAnsi cannot encode are drawn as "?" (the annotation's /Contents keeps the real text).
 */
import {Font, FontNames, Encodings} from "@pdf-lib/standard-fonts";
import {NOTE_SIZE} from "../model.js";

const HELVETICA = Font.load(FontNames.Helvetica);
const HELVETICA_BOLD = Font.load(FontNames.HelveticaBold);
const FONTS = {Helvetica: HELVETICA, "Helvetica-Bold": HELVETICA_BOLD};
const GLYPH_UNITS = 1000;          // AFM metrics are in 1/1000 of the font size
const REPLACEMENT_CHAR = "?";      // drawn in place of characters WinAnsi cannot encode
const NUMBER_DECIMALS = 3;         // 0.001 pt / 0.001 colour step: far below what a viewer or a printer can show
const KAPPA = 0.5522847498;        // cubic Bezier control distance (x radius) that best approximates a quarter circle

/** Resource names the appearance streams use; write.js binds them in each XObject's /Resources. */
export const FONT_RESOURCE = {Helvetica: "Helv", "Helvetica-Bold": "HeBo"};
export const GSTATE_RESOURCE = "GS0";

export const HELVETICA_ASCENT = HELVETICA.Ascender / GLYPH_UNITS;       // 0.718: top of tall letters above the baseline, in font sizes
export const HELVETICA_BOLD_CAP_HEIGHT = HELVETICA_BOLD.CapHeight / GLYPH_UNITS;  // 0.718: height of capitals (stamp labels are all caps)

export const FREETEXT_PADDING = 4;          // pt between a text box's edge and its text, so glyphs never touch the frame
export const FREETEXT_LINE_HEIGHT = 1.2;    // baseline-to-baseline distance in font sizes (the usual CSS "normal" for Helvetica)

export const UNDERLINE_POSITION = 0.1;      // underline centre, as a fraction of the quad height from its bottom (just under the baseline region)
export const STRIKEOUT_POSITION = 0.45;     // strike-out centre fraction: middle of lower-case letters in a text quad that includes descenders
export const DECORATION_THICKNESS = 0.07;   // underline / strike-out thickness as a fraction of quad height (about a font's rule thickness)

export const ARROW_ANGLE = Math.PI / 6;     // each wing of an open arrow head is 30 degrees off the line, the common drafting arrow
export const ARROW_MIN_LENGTH = 8;          // pt: a wing never gets shorter than this, so thin lines still show a readable head
export const ARROW_LENGTH_PER_WIDTH = 4.5;  // wing length per point of line width, so the head scales with thick lines

export const STAMP_FONT = "Helvetica-Bold";
export const STAMP_BORDER_RATIO = 0.07;     // frame stroke width as a fraction of the stamp height
export const STAMP_RADIUS_RATIO = 0.2;      // frame corner radius as a fraction of the stamp height
export const STAMP_TEXT_RATIO = 0.5;        // label font size as a fraction of the stamp height (before shrinking to fit the width)
export const STAMP_SIDE_PAD_RATIO = 0.25;   // free space left and right of the label, as a fraction of the stamp height

export const NOTE_ICON_STROKE = 0.05;       // outline width as a fraction of NOTE_SIZE (1 pt at 20 pt)
export const NOTE_OUTLINE_SHADE = 0.55;     // outline colour = fill colour times this (a darker shade of the note colour)
export const NOTE_LINES_SHADE = 0.35;       // colour factor of the three "text" lines inside the bubble
const NOTE_BODY = {x1: 0.1, y1: 0.1, x2: 0.9, y2: 0.7, r: 0.12};   // bubble body in the unit icon box, y down
const NOTE_TAIL = [[0.45, 0.7], [0.24, 0.92], [0.3, 0.7]];          // tail on the bottom edge: leave, tip, return (unit box, y down)

/**
 * Pure function. The speech-bubble outline of the sticky-note icon as path commands in a unit box with y pointing down
 * (SVG convention): 0,0 is the icon's top-left, 1,1 its bottom-right. Scale by NOTE_SIZE for points.
 *
 * @returns {Array<Array<string|number>>} commands ["M", x, y] | ["L", x, y] | ["C", x1, y1, x2, y2, x, y] | ["Z"]
 *
 * @example noteIconPath()[0] // ["M", 0.22, 0.1]
 * @example noteIconPath().at(-1) // ["Z"]
 */
export function noteIconPath() {
  const {x1, y1, x2, y2, r} = NOTE_BODY, k = r * KAPPA;
  const [leave, tip, back] = NOTE_TAIL;
  return [
    ["M", x1 + r, y1], ["L", x2 - r, y1], ["C", x2 - r + k, y1, x2, y1 + r - k, x2, y1 + r],
    ["L", x2, y2 - r], ["C", x2, y2 - r + k, x2 - r + k, y2, x2 - r, y2],
    ["L", ...leave], ["L", ...tip], ["L", ...back],
    ["L", x1 + r, y2], ["C", x1 + r - k, y2, x1, y2 - r + k, x1, y2 - r],
    ["L", x1, y1 + r], ["C", x1, y1 + r - k, x1 + r - k, y1, x1 + r, y1], ["Z"],
  ];
}

/** The three "text" lines inside the bubble as [x1, y, x2] in the unit icon box, y down. */
export const NOTE_ICON_LINES = [[0.25, 0.27, 0.75], [0.25, 0.41, 0.75], [0.25, 0.55, 0.6]];

/**
 * Pure function. A number as a short PDF operand: at most NUMBER_DECIMALS decimals, no trailing zeros, never "-0".
 *
 * @param {number} n - Value
 * @returns {string}
 *
 * @example fmt(1.23456) // "1.235"
 * @example fmt(2) // "2"
 * @example fmt(-0.0001) // "0"
 */
export function fmt(n) {
  if (!Number.isFinite(n)) throw new Error(`appearance: cannot write the non-finite number ${n}`);
  const s = n.toFixed(NUMBER_DECIMALS).replace(/\.?0+$/, "");
  return s === "-0" ? "0" : s;
}

/**
 * Pure function. The operator that sets a DeviceRGB colour.
 *
 * @param {number[]} color - [r, g, b] in 0..1
 * @param {boolean} stroke - true for the stroking colour (RG), false for the fill colour (rg)
 * @returns {string}
 *
 * @example colorOp([1, 0.5, 0], false) // "1 0.5 0 rg"
 * @example colorOp([0, 0, 1], true) // "0 0 1 RG"
 */
export function colorOp(color, stroke) {
  return `${color.map(fmt).join(" ")} ${stroke ? "RG" : "rg"}`;
}

/**
 * Pure function. A colour multiplied by a factor (factor < 1 darkens).
 *
 * @param {number[]} color - [r, g, b] in 0..1
 * @param {number} factor - Multiplier
 * @returns {number[]}
 *
 * @example shade([1, 0.8, 0], 0.5) // [0.5, 0.4, 0]
 */
export function shade(color, factor) {
  return color.map(c => c * factor);
}

/**
 * Pure function. The text as WinAnsi codes for a Helvetica-family font, with unencodable characters replaced.
 *
 * @param {string} text - Unicode text
 * @returns {{codes: number[], glyphs: string[], replaced: number}} char codes, AFM glyph names, count of replaced chars
 *
 * @example winAnsi("Ab").codes // [65, 98]
 * @example winAnsi("€→").codes // [128, 63]
 * @example winAnsi("€→").replaced // 1
 */
export function winAnsi(text) {
  const codes = [], glyphs = [];
  let replaced = 0;
  for (const ch of text) {
    let cp = ch.codePointAt(0);
    if (!Encodings.WinAnsi.canEncodeUnicodeCodePoint(cp)) { cp = REPLACEMENT_CHAR.codePointAt(0); replaced += 1; }
    const {code, name} = Encodings.WinAnsi.encodeUnicodeCodePoint(cp);
    codes.push(code);
    glyphs.push(name);
  }
  return {codes, glyphs, replaced};
}

/**
 * Pure function. The text as a PDF hex string operand in WinAnsi encoding.
 *
 * @param {string} text - Unicode text
 * @returns {string}
 *
 * @example hexText("Hi!") // "<486921>"
 */
export function hexText(text) {
  return `<${winAnsi(text).codes.map(c => c.toString(16).padStart(2, "0")).join("")}>`;
}

/**
 * Pure function. The advance width of a text in a standard Helvetica font, as drawn by Tj (no kerning).
 *
 * @param {string} text - Unicode text (unencodable characters are measured as "?")
 * @param {number} fontSize - Font size in points
 * @param {string} [font] - "Helvetica" or "Helvetica-Bold"
 * @returns {number} width in points
 *
 * @example textWidth("A", 10) // 6.67
 * @example textWidth("APPROVED", 10, "Helvetica-Bold") // 56.12
 */
export function textWidth(text, fontSize, font = "Helvetica") {
  const metrics = FONTS[font];
  if (!metrics) throw new Error(`appearance: unknown font "${font}"`);
  const units = winAnsi(text).glyphs.reduce((sum, g) => sum + (metrics.getWidthOfGlyph(g) ?? 0), 0);
  return units * fontSize / GLYPH_UNITS;
}

/**
 * Pure function. Breaks one paragraph (no newlines) into lines no wider than maxWidth, at spaces when possible and
 * inside a word only when the word alone is too wide.
 *
 * @param {string} para - Paragraph
 * @param {number} fontSize - Font size in points
 * @param {number} maxWidth - Line width limit in points
 * @param {string} font - Font name
 * @returns {string[]}
 *
 * @example wrapParagraph("aaa bbb", 10, 25, "Helvetica") // ["aaa", "bbb"]
 */
function wrapParagraph(para, fontSize, maxWidth, font) {
  const fits = s => textWidth(s, fontSize, font) <= maxWidth;
  const lines = [];
  let line = "";
  for (const token of para.split(/(\s+)/)) {
    if (token === "") continue;
    if (fits(line + token)) { line += token; continue; }
    if (/^\s+$/.test(token)) { lines.push(line); line = ""; continue; }
    if (line.trim() !== "") lines.push(line.trimEnd());
    line = "";
    for (const ch of token) {
      if (line !== "" && !fits(line + ch)) { lines.push(line); line = ""; }
      line += ch;
    }
  }
  lines.push(line.trimEnd());
  return lines;
}

/**
 * Pure function. Word-wraps text into lines that fit maxWidth in Helvetica at fontSize, honouring explicit "\n".
 * The on-screen editor uses this so its preview breaks lines exactly where the saved appearance does.
 *
 * @param {string} text - Text, may contain "\n" (or "\r\n")
 * @param {number} fontSize - Font size in points
 * @param {number} maxWidth - Line width limit in points
 * @param {string} [font] - "Helvetica" (default) or "Helvetica-Bold"
 * @returns {string[]} lines (an empty paragraph gives an empty line)
 *
 * @example wrapText("The quick brown fox", 12, 60) // ["The quick", "brown fox"]
 * @example wrapText("one\n\ntwo", 12, 100) // ["one", "", "two"]
 * @example wrapText("Supercalifragilistic", 12, 50) // ["Supercal", "ifragilistic"]
 */
export function wrapText(text, fontSize, maxWidth, font = "Helvetica") {
  return text.split(/\r\n?|\n/).flatMap(p => wrapParagraph(p, fontSize, maxWidth, font));
}

/**
 * Pure function. Where each line of a FreeText box goes: left-aligned at FREETEXT_PADDING, first baseline one ascent
 * below the padded top, FREETEXT_LINE_HEIGHT between baselines. Lines past the bottom are kept (the appearance clips).
 *
 * @param {number[]} rect - [x1, y1, x2, y2] PDF user space
 * @param {string} text - Text
 * @param {number} fontSize - Font size in points
 * @returns {Array<{text: string, x: number, y: number}>} baseline origin of each line, PDF user space (y up)
 *
 * @example freetextLayout([0, 0, 100, 50], "Hi", 10) // [{text: "Hi", x: 4, y: 38.82}]
 */
export function freetextLayout(rect, text, fontSize) {
  const [x1, , x2, y2] = rect;
  const top = y2 - FREETEXT_PADDING - fontSize * HELVETICA_ASCENT;
  return wrapText(text, fontSize, x2 - x1 - 2 * FREETEXT_PADDING)
    .map((line, i) => ({text: line, x: x1 + FREETEXT_PADDING, y: top - i * fontSize * FREETEXT_LINE_HEIGHT}));
}

/**
 * Pure function. The geometry of a stamp: frame stroke width and corner radius, label font size (shrunk to fit the
 * width) and the label's baseline origin, all in PDF user space.
 *
 * @param {number[]} rect - [x1, y1, x2, y2]
 * @param {string} label - Stamp word (drawn upper-case)
 * @returns {{text: string, borderWidth: number, radius: number, fontSize: number, x: number, y: number}}
 *
 * @example stampLayout([0, 0, 200, 50], "approved") // {text: "APPROVED", borderWidth: 3.5, radius: 10, fontSize: 25, x: 29.85, y: 16.03}
 */
export function stampLayout(rect, label) {
  const [x1, y1, x2, y2] = rect, w = x2 - x1, h = y2 - y1;
  const text = label.toUpperCase();
  const unitWidth = textWidth(text, 1, STAMP_FONT);
  const room = w - 2 * h * STAMP_SIDE_PAD_RATIO;
  const fontSize = Math.max(0, Math.min(h * STAMP_TEXT_RATIO, unitWidth > 0 ? room / unitWidth : Infinity));
  return {
    text, fontSize,
    borderWidth: h * STAMP_BORDER_RATIO,
    radius: h * STAMP_RADIUS_RATIO,
    x: x1 + (w - unitWidth * fontSize) / 2,
    y: y1 + (h - fontSize * HELVETICA_BOLD_CAP_HEIGHT) / 2,
  };
}

/**
 * Pure function. The three points of an open arrow head at the end (x2, y2) of a line: one wing end, the tip, the
 * other wing end. Wing length = max(ARROW_MIN_LENGTH, width * ARROW_LENGTH_PER_WIDTH), ARROW_ANGLE off the line.
 *
 * @param {number[]} points - [x1, y1, x2, y2]
 * @param {number} width - Line width in points
 * @returns {number[]} [ax, ay, tipX, tipY, bx, by]
 *
 * @example arrowHead([0, 0, 100, 0], 1) // [93.07, 4, 100, 0, 93.07, -4]
 */
export function arrowHead(points, width) {
  const [x1, y1, x2, y2] = points;
  const len = Math.max(ARROW_MIN_LENGTH, width * ARROW_LENGTH_PER_WIDTH);
  const back = Math.atan2(y1 - y2, x1 - x2);
  const wing = a => [x2 + len * Math.cos(a), y2 + len * Math.sin(a)];
  return [...wing(back - ARROW_ANGLE), x2, y2, ...wing(back + ARROW_ANGLE)];
}

/**
 * Pure function. Cubic Bezier segments through a polyline (uniform Catmull-Rom spline), so freehand ink looks smooth.
 *
 * @param {number[]} flat - [x0, y0, x1, y1, ...]
 * @returns {number[][]} one [c1x, c1y, c2x, c2y, x, y] per segment, starting from (x0, y0)
 *
 * @example smoothSegments([0, 0, 10, 0]) // [[1.667, 0, 8.333, 0, 10, 0]] (rounded)
 * @example smoothSegments([0, 0]) // []
 */
export function smoothSegments(flat) {
  const n = flat.length / 2;
  const p = i => { const j = Math.min(Math.max(i, 0), n - 1); return [flat[2 * j], flat[2 * j + 1]]; };
  const segs = [];
  for (let i = 0; i < n - 1; i++) {
    const [ax, ay] = p(i - 1), [bx, by] = p(i), [cx, cy] = p(i + 1), [dx, dy] = p(i + 2);
    segs.push([bx + (cx - ax) / 6, by + (cy - ay) / 6, cx - (dx - bx) / 6, cy - (dy - by) / 6, cx, cy]);
  }
  return segs;
}

/**
 * Pure function. The bounds [x1, y1, x2, y2] of a flat list of points.
 *
 * @param {number[]} flat - [x0, y0, x1, y1, ...]
 * @returns {number[]}
 *
 * @example pointBounds([5, 1, 2, 8]) // [2, 1, 5, 8]
 */
export function pointBounds(flat) {
  const xs = flat.filter((_, i) => i % 2 === 0), ys = flat.filter((_, i) => i % 2 === 1);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/**
 * Pure function. Rectangle grown by d on every side.
 *
 * @param {number[]} r - [x1, y1, x2, y2]
 * @param {number} d - Points (negative shrinks)
 * @returns {number[]}
 *
 * @example padRect([0, 0, 10, 10], 2) // [-2, -2, 12, 12]
 */
export function padRect(r, d) {
  return [r[0] - d, r[1] - d, r[2] + d, r[3] + d];
}

/**
 * Pure function. How far a centred stroke of this width reaches past its path: half the width. Square and Circle
 * /Rect are the shape padded by this, the convention Acrobat uses, so importers can undo it.
 *
 * @param {number} width - Line width
 * @returns {number}
 *
 * @example strokePad(3) // 1.5
 */
export function strokePad(width) {
  return width / 2;
}

/**
 * Pure function. The control points of a smoothed ink path; the curve lies inside their bounds (convex hull property).
 *
 * @param {number[]} flat - [x0, y0, ...]
 * @returns {number[]} flat control and end points including the start
 *
 * @example inkHull([0, 0, 10, 0]).length // 8
 */
function inkHull(flat) {
  return [flat[0], flat[1], ...smoothSegments(flat).flat()];
}

/**
 * Pure function. An annotation's /Rect: its geometry padded by everything its appearance draws outside it (line width,
 * round caps, arrow head, spline overshoot), so no viewer clips the drawing.
 *
 * @param {object} annot - Annot
 * @returns {number[]} [x1, y1, x2, y2]
 *
 * @example annotRect({type: "rect", rect: [10, 10, 50, 30], width: 2}) // [9, 9, 51, 31]
 * @example annotRect({type: "note", x: 100, y: 700}) // [100, 680, 120, 700]
 * @example annotRect({type: "line", points: [0, 0, 100, 0], width: 2, arrow: false}) // [-1, -1, 101, 1]
 */
export function annotRect(annot) {
  switch (annot.type) {
    case "highlight": case "underline": case "strikeout":
      return pointBounds(annot.quads.flat());
    case "note":
      return [annot.x, annot.y - NOTE_SIZE, annot.x + NOTE_SIZE, annot.y];
    case "freetext": case "stamp":
      return [...annot.rect];
    case "rect": case "ellipse":
      return padRect(annot.rect, strokePad(annot.width));
    case "ink":
      return padRect(pointBounds(annot.paths.flatMap(inkHull)), strokePad(annot.width));
    case "line": {
      const pts = annot.arrow ? [...annot.points, ...arrowHead(annot.points, annot.width)] : annot.points;
      return padRect(pointBounds(pts), strokePad(annot.width));
    }
    default:
      throw new Error(`appearance: unknown annotation type "${annot.type}"`);
  }
}

/**
 * Pure function. Path operators (m/l/c/h) for commands in a unit box with y down, placed in a size x size box whose
 * top-left is (x, y) in PDF space (y up).
 *
 * @param {Array<Array<string|number>>} cmds - From noteIconPath()
 * @param {number} x - Box left
 * @param {number} y - Box top
 * @param {number} size - Box edge
 * @returns {string}
 *
 * @example unitPathOps([["M", 0, 0], ["L", 1, 1], ["Z"]], 10, 100, 20) // "10 100 m\n30 80 l\nh"
 */
export function unitPathOps(cmds, x, y, size) {
  const pt = (u, v) => `${fmt(x + u * size)} ${fmt(y - v * size)}`;
  return cmds.map(([op, ...a]) =>
    op === "M" ? `${pt(a[0], a[1])} m` :
    op === "L" ? `${pt(a[0], a[1])} l` :
    op === "C" ? `${pt(a[0], a[1])} ${pt(a[2], a[3])} ${pt(a[4], a[5])} c` : "h").join("\n");
}

/**
 * Pure function. A rounded rectangle path (closed, not painted).
 *
 * @param {number[]} rect - [x1, y1, x2, y2]
 * @param {number} r - Corner radius (clamped to half the shorter side, the largest radius that is still a rectangle)
 * @returns {string}
 *
 * @example roundedRectOps([0, 0, 10, 10], 0) // "0 0 m\n10 0 l\n10 0 10 0 10 0 c\n10 10 l\n10 10 10 10 10 10 c\n0 10 l\n0 10 0 10 0 10 c\n0 0 l\n0 0 0 0 0 0 c\nh"
 */
export function roundedRectOps(rect, r) {
  const [x1, y1, x2, y2] = rect;
  const rr = Math.min(r, (x2 - x1) / 2, (y2 - y1) / 2), k = rr * KAPPA;
  const P = (x, y) => `${fmt(x)} ${fmt(y)}`;
  return [
    `${P(x1 + rr, y1)} m`, `${P(x2 - rr, y1)} l`, `${P(x2 - rr + k, y1)} ${P(x2, y1 + rr - k)} ${P(x2, y1 + rr)} c`,
    `${P(x2, y2 - rr)} l`, `${P(x2, y2 - rr + k)} ${P(x2 - rr + k, y2)} ${P(x2 - rr, y2)} c`,
    `${P(x1 + rr, y2)} l`, `${P(x1 + rr - k, y2)} ${P(x1, y2 - rr + k)} ${P(x1, y2 - rr)} c`,
    `${P(x1, y1 + rr)} l`, `${P(x1, y1 + rr - k)} ${P(x1 + rr - k, y1)} ${P(x1 + rr, y1)} c`, "h",
  ].join("\n");
}

/**
 * Pure function. An ellipse inscribed in a rectangle, as four Bezier arcs (closed, not painted).
 *
 * @param {number[]} rect - [x1, y1, x2, y2]
 * @returns {string}
 *
 * @example ellipseOps([0, 0, 20, 10]).split("\n")[0] // "20 5 m"
 */
export function ellipseOps(rect) {
  const [x1, y1, x2, y2] = rect;
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rx = (x2 - x1) / 2, ry = (y2 - y1) / 2, kx = rx * KAPPA, ky = ry * KAPPA;
  const P = (x, y) => `${fmt(x)} ${fmt(y)}`;
  return [
    `${P(cx + rx, cy)} m`,
    `${P(cx + rx, cy + ky)} ${P(cx + kx, cy + ry)} ${P(cx, cy + ry)} c`,
    `${P(cx - kx, cy + ry)} ${P(cx - rx, cy + ky)} ${P(cx - rx, cy)} c`,
    `${P(cx - rx, cy - ky)} ${P(cx - kx, cy - ry)} ${P(cx, cy - ry)} c`,
    `${P(cx + kx, cy - ry)} ${P(cx + rx, cy - ky)} ${P(cx + rx, cy)} c`, "h",
  ].join("\n");
}

/**
 * Pure function. Path operators of a smoothed ink stroke; a single point becomes a zero-length segment, which round
 * caps draw as a dot.
 *
 * @param {number[]} flat - [x0, y0, x1, y1, ...]
 * @returns {string}
 *
 * @example inkPathOps([1, 2]) // "1 2 m\n1 2 l"
 * @example inkPathOps([0, 0, 10, 0]) // "0 0 m\n1.667 0 8.333 0 10 0 c"
 */
export function inkPathOps(flat) {
  const start = `${fmt(flat[0])} ${fmt(flat[1])} m`;
  if (flat.length === 2) return `${start}\n${fmt(flat[0])} ${fmt(flat[1])} l`;
  return [start, ...smoothSegments(flat).map(s => `${s.map(fmt).join(" ")} c`)].join("\n");
}

/**
 * Pure function. The segment [x1, y1, x2, y2] across a text quad at a height fraction t (0 bottom, 1 top), and the
 * quad's height; works for rotated quads.
 *
 * @param {number[]} q - [ulx, uly, urx, ury, llx, lly, lrx, lry]
 * @param {number} t - Height fraction
 * @returns {{seg: number[], height: number}}
 *
 * @example quadSegment([0, 10, 50, 10, 0, 0, 50, 0], 0.5) // {seg: [0, 5, 50, 5], height: 10}
 */
export function quadSegment(q, t) {
  const [ulx, uly, urx, ury, llx, lly, lrx, lry] = q;
  return {
    seg: [llx + (ulx - llx) * t, lly + (uly - lly) * t, lrx + (urx - lrx) * t, lry + (ury - lry) * t],
    height: Math.hypot(ulx - llx, uly - lly),
  };
}

/**
 * Pure function. Text drawing operators (BT…ET) for positioned lines; Td moves keep pdf.js's appearance parser reading
 * the true font size.
 *
 * @param {Array<{text: string, x: number, y: number}>} lines - Baseline origins
 * @param {string} font - "Helvetica" or "Helvetica-Bold"
 * @param {number} fontSize - Points
 * @param {number[]} color - Text colour
 * @returns {string}
 *
 * @example textOps([{text: "A", x: 1, y: 2}], "Helvetica", 10, [0, 0, 0]) // "BT\n0 0 0 rg\n/Helv 10 Tf\n1 2 Td\n<41> Tj\nET"
 */
export function textOps(lines, font, fontSize, color) {
  const out = ["BT", colorOp(color, false), `/${FONT_RESOURCE[font]} ${fmt(fontSize)} Tf`];
  let px = 0, py = 0;
  for (const {text, x, y} of lines) {
    out.push(`${fmt(x - px)} ${fmt(y - py)} Td`, `${hexText(text)} Tj`);
    px = x; py = y;
  }
  out.push("ET");
  return out.join("\n");
}

/**
 * Pure function. The body of an annotation's normal appearance (without the graphics-state prologue).
 *
 * @param {object} annot - Annot
 * @returns {{ops: string, fonts: string[], multiply: boolean}} operators, fonts used, whether to blend with Multiply
 */
function appearanceBody(annot) {
  const {color} = annot;
  const none = {fonts: [], multiply: false};
  switch (annot.type) {
    case "highlight": {
      const quad = q => `${fmt(q[4])} ${fmt(q[5])} m\n${fmt(q[6])} ${fmt(q[7])} l\n${fmt(q[2])} ${fmt(q[3])} l\n${fmt(q[0])} ${fmt(q[1])} l\nh`;
      return {...none, multiply: true, ops: [colorOp(color, false), ...annot.quads.map(quad), "f"].join("\n")};
    }
    case "underline": case "strikeout": {
      const t = annot.type === "underline" ? UNDERLINE_POSITION : STRIKEOUT_POSITION;
      const ops = annot.quads.map(q => {
        const {seg, height} = quadSegment(q, t);
        return `${fmt(height * DECORATION_THICKNESS)} w\n${fmt(seg[0])} ${fmt(seg[1])} m\n${fmt(seg[2])} ${fmt(seg[3])} l\nS`;
      });
      return {...none, ops: [colorOp(color, true), "0 J", ...ops].join("\n")};
    }
    case "note": {
      const lines = NOTE_ICON_LINES.map(([a, v, b]) => unitPathOps([["M", a, v], ["L", b, v]], annot.x, annot.y, NOTE_SIZE));
      return {...none, ops: [
        colorOp(color, false), colorOp(shade(color, NOTE_OUTLINE_SHADE), true), `${fmt(NOTE_ICON_STROKE * NOTE_SIZE)} w`, "1 j",
        unitPathOps(noteIconPath(), annot.x, annot.y, NOTE_SIZE), "B",
        colorOp(shade(color, NOTE_LINES_SHADE), true), "1 J", ...lines, "S",
      ].join("\n")};
    }
    case "freetext": {
      const [x1, y1, x2, y2] = annot.rect;
      const box = `${fmt(x1)} ${fmt(y1)} ${fmt(x2 - x1)} ${fmt(y2 - y1)} re`;
      const fill = annot.fill ? `q\n${colorOp(annot.fill, false)}\n${box}\nf\nQ\n` : "";
      const text = textOps(freetextLayout(annot.rect, annot.text, annot.fontSize), "Helvetica", annot.fontSize, color);
      return {...none, fonts: ["Helvetica"], ops: `${fill}q\n${box}\nW\nn\n${text}\nQ`};
    }
    case "ink":
      return {...none, ops: [colorOp(color, true), `${fmt(annot.width)} w`, "1 J", "1 j", ...annot.paths.map(inkPathOps), "S"].join("\n")};
    case "rect": case "ellipse": {
      const path = annot.type === "rect" ? `${annot.rect.map((v, i) => fmt(i < 2 ? v : v - annot.rect[i - 2])).join(" ")} re` : ellipseOps(annot.rect);
      const stroke = annot.width > 0, fill = !!annot.fill;
      if (!stroke && !fill) return {...none, ops: ""};
      const paint = stroke && fill ? "B" : stroke ? "S" : "f";
      const setup = [stroke ? colorOp(color, true) : "", fill ? colorOp(annot.fill, false) : "", stroke ? `${fmt(annot.width)} w` : ""];
      return {...none, ops: [...setup.filter(Boolean), "1 j", path, paint].join("\n")};
    }
    case "line": {
      const [x1, y1, x2, y2] = annot.points;
      const ops = [colorOp(color, true), `${fmt(annot.width)} w`, "1 J", "1 j", `${fmt(x1)} ${fmt(y1)} m`, `${fmt(x2)} ${fmt(y2)} l`, "S"];
      if (annot.arrow) {
        const h = arrowHead(annot.points, annot.width);
        ops.push(`${fmt(h[0])} ${fmt(h[1])} m`, `${fmt(h[2])} ${fmt(h[3])} l`, `${fmt(h[4])} ${fmt(h[5])} l`, "S");
      }
      return {...none, ops: ops.join("\n")};
    }
    case "stamp": {
      const L = stampLayout(annot.rect, annot.label);
      const frame = roundedRectOps(padRect(annot.rect, -L.borderWidth / 2), L.radius);
      return {...none, fonts: [STAMP_FONT], ops: [
        colorOp(color, true), `${fmt(L.borderWidth)} w`, frame, "S",
        textOps([{text: L.text, x: L.x, y: L.y}], STAMP_FONT, L.fontSize, color),
      ].join("\n")};
    }
    default:
      throw new Error(`appearance: unknown annotation type "${annot.type}"`);
  }
}

/**
 * Pure function. The complete normal appearance of an annotation: operators drawn in page user space, the /BBox
 * (= the annotation /Rect), the fonts to bind under FONT_RESOURCE names and the ExtGState to bind as GSTATE_RESOURCE
 * (opacity, and Multiply blending for highlights so text under them stays readable).
 *
 * @param {object} annot - Annot (model.js)
 * @returns {{ops: string, bbox: number[], fonts: string[], gstate: {CA: number, ca: number, BM: string|null}}}
 *
 * @example annotAppearance({type: "line", points: [0, 0, 10, 0], width: 1, arrow: false, color: [1, 0, 0], opacity: 1}).ops
 * // "/GS0 gs\n1 0 0 RG\n1 w\n1 J\n1 j\n0 0 m\n10 0 l\nS"
 * @example annotAppearance({type: "highlight", quads: [[0, 10, 50, 10, 0, 0, 50, 0]], color: [1, 1, 0], opacity: 0.5}).gstate
 * // {CA: 0.5, ca: 0.5, BM: "Multiply"}
 */
export function annotAppearance(annot) {
  const body = appearanceBody(annot);
  return {
    ops: `/${GSTATE_RESOURCE} gs\n${body.ops}`,
    bbox: annotRect(annot),
    fonts: body.fonts,
    gstate: {CA: annot.opacity, ca: annot.opacity, BM: body.multiply ? "Multiply" : null},
  };
}
