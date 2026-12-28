// Shared pdf-lib helpers for the demo documents: palette, fonts, text layout, shapes, gradients, images.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import fontkit from '@pdf-lib/fontkit';
import {
  PDFDocument, PDFName, PDFArray, PDFNumber, PDFOperator, PDFOperatorNames as Ops, rgb,
  pushGraphicsState, popGraphicsState, beginText, endText, setFontAndSize, setTextMatrix, showText,
  setCharacterSpacing, setFillingColor, rectangle, clip, endPath, moveTo, closePath, appendBezierCurve,
  concatTransformationMatrix,
} from 'pdf-lib';

const require = createRequire(import.meta.url);

// ---------------------------------------------------------------- palette

/**
 * Pure function. "#rrggbb" to a pdf-lib RGB colour.
 *
 * @param {string} hex
 * @returns {import('pdf-lib').RGB}
 *
 * @example hex('#ff0000') // { type: 'RGB', red: 1, green: 0, blue: 0 }
 */
export function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Cohesive icy palette shared by every demo: deep navy, glacier blues, one warm accent. */
export const C = {
  night: hex('#071427'),
  navy: hex('#0b1f3a'),
  deep: hex('#13315c'),
  ocean: hex('#1f5f8b'),
  sky: hex('#5da9e9'),
  glacier: hex('#a9cce3'),
  mist: hex('#d4e5f1'),
  ice: hex('#e8f1f8'),
  frost: hex('#f4f8fb'),
  paper: hex('#fbfcfd'),
  ink: hex('#1b2430'),
  slate: hex('#3d4b5c'),
  muted: hex('#6b7a8c'),
  rule: hex('#c9d6e2'),
  coral: hex('#e76f51'),
  amber: hex('#f4a261'),
  sand: hex('#f6e7d3'),
  teal: hex('#2a9d8f'),
  white: hex('#ffffff'),
};

// ---------------------------------------------------------------- document

export const FIXED_DATE = new Date(Date.UTC(2026, 11, 1, 9, 0, 0)); // fixed so output bytes never depend on the clock

/**
 * Command. Creates a pdf-lib document with fontkit registered and deterministic metadata.
 *
 * @param {{title: string, author: string, subject: string, keywords: string[]}} info
 * @returns {Promise<PDFDocument>}
 */
export async function createDocument({ title, author, subject, keywords }) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.registerFontkit(fontkit);
  doc.setTitle(title, { showInWindowTitleBar: true });
  doc.setAuthor(author);
  doc.setSubject(subject);
  doc.setKeywords(keywords);
  doc.setCreator('Penguin PDF demo generator');
  doc.setProducer('pdf-lib');
  doc.setCreationDate(FIXED_DATE);
  doc.setModificationDate(FIXED_DATE);
  doc.setLanguage('en-GB');
  return doc;
}

/**
 * Command. Serializes a document to disk.
 *
 * @param {PDFDocument} doc
 * @param {string} filePath
 * @returns {Promise<number>} byte length written
 */
export async function saveDocument(doc, filePath) {
  const bytes = await doc.save({ useObjectStreams: true });
  fs.writeFileSync(filePath, bytes);
  return bytes.length;
}

// ---------------------------------------------------------------- fonts

const FONT_FILES = {
  serif: '@expo-google-fonts/source-serif-4/400Regular/SourceSerif4_400Regular.ttf',
  serifItalic: '@expo-google-fonts/source-serif-4/400Regular_Italic/SourceSerif4_400Regular_Italic.ttf',
  serifSemi: '@expo-google-fonts/source-serif-4/600SemiBold/SourceSerif4_600SemiBold.ttf',
  serifBold: '@expo-google-fonts/source-serif-4/700Bold/SourceSerif4_700Bold.ttf',
  display: '@expo-google-fonts/playfair-display/700Bold/PlayfairDisplay_700Bold.ttf',
  displayBlack: '@expo-google-fonts/playfair-display/900Black/PlayfairDisplay_900Black.ttf',
  displayItalic: '@expo-google-fonts/playfair-display/400Regular_Italic/PlayfairDisplay_400Regular_Italic.ttf',
  displayBoldItalic: '@expo-google-fonts/playfair-display/700Bold_Italic/PlayfairDisplay_700Bold_Italic.ttf',
  sans: '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf',
  sansMedium: '@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf',
  sansSemi: '@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf',
  sansBold: '@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf',
  sansBlack: '@expo-google-fonts/inter/900Black/Inter_900Black.ttf',
};

/**
 * Command. Embeds the demo font families. Serif and display fonts are subsets, so only the glyphs drawn ship.
 * Inter is embedded whole: pdf-lib's (fontkit's) subset of these Inter files makes pdf.js drop many glyphs
 * (verified: "Southern Ice Research Consortium" renders as "S ut rn c s arc C ns rtiu").
 *
 * @param {PDFDocument} doc
 * @param {Array<keyof FONT_FILES>} [keys] - Fonts to embed; every embedded font costs bytes even when unused
 * @returns {Promise<Record<keyof FONT_FILES, import('pdf-lib').PDFFont>>}
 */
export async function embedFonts(doc, keys = Object.keys(FONT_FILES)) {
  const entries = await Promise.all(keys.map(async (key) => {
    const bytes = fs.readFileSync(require.resolve(FONT_FILES[key]));
    return [key, await doc.embedFont(bytes, { subset: !key.startsWith('sans') })];
  }));
  return Object.fromEntries(entries);
}

// ---------------------------------------------------------------- text

const fontKeys = new WeakMap();

/**
 * Command. Returns the resource name of a font on a page, registering it once.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {import('pdf-lib').PDFFont} font
 * @returns {PDFName}
 */
function fontKey(page, font) {
  if (!fontKeys.has(page)) fontKeys.set(page, new Map());
  const keys = fontKeys.get(page);
  if (!keys.has(font)) keys.set(font, page.node.newFontDictionary(font.name, font.ref));
  return keys.get(font);
}

/**
 * Pure function. Width of a string in points, including letter-spacing (tracking).
 *
 * @param {import('pdf-lib').PDFFont} font
 * @param {string} text
 * @param {number} size
 * @param {number} [tracking=0] - Extra points after each character
 * @returns {number}
 *
 * @example // textWidth(fonts.sans, 'Hi', 10) // ~10.6
 */
export function textWidth(font, text, size, tracking = 0) {
  return font.widthOfTextAtSize(text, size) + tracking * text.length;
}

/**
 * Command. Draws one run of real, extractable text. When wordExtra is set, each space is widened
 * with a TJ adjustment (used for justified lines) while the space glyphs stay in the text, so
 * copy/paste and search still see normal words.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {string} text
 * @param {{x: number, y: number, font: any, size: number, color?: any, wordExtra?: number, tracking?: number}} o - y is the baseline
 */
export function drawRun(page, text, { x, y, font, size, color = C.ink, wordExtra = 0, tracking = 0 }) {
  const ops = [pushGraphicsState(), setFillingColor(color), beginText(), setFontAndSize(fontKey(page, font), size)];
  if (tracking) ops.push(setCharacterSpacing(tracking));
  ops.push(setTextMatrix(1, 0, 0, 1, x, y));
  if (wordExtra && text.includes(' ')) {
    const arr = PDFArray.withContext(page.doc.context);
    const words = text.split(' ');
    words.forEach((w, i) => {
      const last = i === words.length - 1;
      arr.push(font.encodeText(last ? w : w + ' '));
      if (!last) arr.push(PDFNumber.of(-(wordExtra * 1000) / size));
    });
    ops.push(PDFOperator.of(Ops.ShowTextAdjusted, [arr]));
  } else {
    ops.push(showText(font.encodeText(text)));
  }
  ops.push(endText(), popGraphicsState());
  page.pushOperators(...ops);
}

/**
 * Command. Draws text aligned left, centre or right of x.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {string} text
 * @param {{x: number, y: number, font: any, size: number, color?: any, align?: 'left'|'center'|'right', tracking?: number}} o
 * @returns {number} width of the drawn text
 */
export function drawText(page, text, o) {
  const w = textWidth(o.font, text, o.size, o.tracking ?? 0);
  const dx = o.align === 'center' ? -w / 2 : o.align === 'right' ? -w : 0;
  drawRun(page, text, { ...o, x: o.x + dx });
  return w;
}

/**
 * Pure function. Greedy word wrap. Each line records its character range in the source so callers
 * can locate phrases (for highlight annotations) after layout.
 *
 * @param {string} text - Single paragraph, words separated by single spaces
 * @param {(s: string) => number} measure - Width of a string in points
 * @param {(lineIndex: number) => number} widthAt - Available width for each line
 * @returns {Array<{text: string, start: number, end: number, width: number}>}
 *
 * @example wrapWords('aa bb cc', (s) => s.length, () => 5)
 * // [{text: 'aa bb', start: 0, end: 5, width: 5}, {text: 'cc', start: 6, end: 8, width: 2}]
 */
export function wrapWords(text, measure, widthAt) {
  const lines = [];
  let start = 0, current = '';
  let pos = 0;
  for (const word of text.split(' ')) {
    const candidate = current ? current + ' ' + word : word;
    if (current && measure(candidate) > widthAt(lines.length)) {
      lines.push({ text: current, start, end: start + current.length, width: measure(current) });
      start = pos;
      current = word;
    } else {
      current = candidate;
    }
    pos += word.length + 1;
  }
  if (current) lines.push({ text: current, start, end: start + current.length, width: measure(current) });
  return lines;
}

/**
 * Pure function. Lays out a paragraph into positioned lines (no drawing).
 *
 * @param {string} text
 * @param {{font: any, size: number, width: number, leading: number, indent?: number, justify?: boolean, insets?: (i: number) => number}} o
 *   insets(i) gives extra left inset for line i (drop caps, wrap-arounds).
 * @returns {Array<{text: string, start: number, end: number, width: number, dx: number, dy: number, wordExtra: number}>}
 *   dx, dy are offsets from the paragraph's first baseline origin (dy grows downward).
 *
 * @example // layoutParagraph('Penguins ...', {font, size: 10, width: 200, leading: 14}).length // 3
 */
export function layoutParagraph(text, { font, size, width, leading, indent = 0, justify = true, insets = () => 0 }) {
  const measure = (s) => font.widthOfTextAtSize(s, size);
  const startInset = (i) => (i === 0 ? indent : 0) + insets(i);
  const lines = wrapWords(text, measure, (i) => width - startInset(i));
  return lines.map((ln, i) => {
    const avail = width - startInset(i);
    const spaces = ln.text.split(' ').length - 1;
    const isLast = i === lines.length - 1;
    const wordExtra = justify && !isLast && spaces > 0 ? (avail - ln.width) / spaces : 0;
    return { ...ln, dx: startInset(i), dy: i * leading, wordExtra };
  });
}

/**
 * Command. Draws lines produced by layoutParagraph.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {ReturnType<typeof layoutParagraph>} lines
 * @param {{x: number, y: number, font: any, size: number, color?: any}} o - (x, y) is the first baseline
 */
export function drawLines(page, lines, { x, y, font, size, color = C.ink }) {
  for (const ln of lines) drawRun(page, ln.text, { x: x + ln.dx, y: y - ln.dy, font, size, color, wordExtra: ln.wordExtra });
}

/**
 * Command. Lays out and draws a paragraph, returning the y just below it.
 *
 * @returns {{lines: ReturnType<typeof layoutParagraph>, bottom: number}}
 */
export function drawParagraph(page, text, o) {
  const lines = layoutParagraph(text, o);
  drawLines(page, lines, o);
  return { lines, bottom: o.y - (lines.length - 1) * o.leading };
}

/**
 * Pure function. Finds the rectangles covering a character range of laid-out text, one per line.
 *
 * @param {ReturnType<typeof layoutParagraph>} lines
 * @param {number} from - Start char index in the paragraph
 * @param {number} to - End char index (exclusive)
 * @param {{x: number, y: number, font: any, size: number}} o - Paragraph origin used when drawing
 * @returns {Array<{x1: number, x2: number, y: number}>} x range and baseline y of each covered line
 *
 * @example // phraseBoxes(lines, 10, 42, {...}) // [{x1: 120.3, x2: 340, y: 612}, {x1: 72, x2: 98.1, y: 598}]
 */
export function phraseBoxes(lines, from, to, { x, y, font, size }) {
  const boxes = [];
  for (const ln of lines) {
    const a = Math.max(from, ln.start), b = Math.min(to, ln.end);
    if (a >= b) continue;
    const offset = (s) => font.widthOfTextAtSize(s, size) + (s.split(' ').length - 1) * ln.wordExtra;
    const pre = ln.text.slice(0, a - ln.start), mid = ln.text.slice(0, b - ln.start);
    boxes.push({ x1: x + ln.dx + offset(pre), x2: x + ln.dx + offset(mid), y: y - ln.dy });
  }
  return boxes;
}

// ---------------------------------------------------------------- shapes

/**
 * Command. Fills (and optionally strokes) a rectangle; thin wrapper for readability.
 */
export function rect(page, x, y, w, h, color, extra = {}) {
  page.drawRectangle({ x, y, width: w, height: h, color, borderWidth: 0, ...extra });
}

/**
 * Command. Draws a straight line.
 */
export function line(page, x1, y1, x2, y2, color, thickness = 0.5, extra = {}) {
  page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, color, thickness, ...extra });
}

/**
 * Pure function. SVG path for a rounded rectangle with its top-left at (0, 0) in SVG coordinates.
 *
 * @example roundedRectPath(10, 10, 2).startsWith('M 2 0') // true
 */
export function roundedRectPath(w, h, r) {
  return `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;
}

/**
 * Command. Rounded rectangle; (x, y) is the bottom-left like other pdf-lib shapes.
 */
export function roundedRect(page, x, y, w, h, r, color, extra = {}) {
  page.drawSvgPath(roundedRectPath(w, h, r), { x, y: y + h, color, borderWidth: 0, ...extra });
}

/**
 * Pure function. SVG path of an annular sector (donut slice) centred at (0, 0), angles in radians,
 * measured clockwise from 12 o'clock in SVG (y-down) space.
 *
 * @example arcPath(10, 5, 0, Math.PI / 2).startsWith('M 0 -10') // true
 */
export function arcPath(rOuter, rInner, a0, a1) {
  const p = (r, a) => `${(r * Math.sin(a)).toFixed(3)} ${(-r * Math.cos(a)).toFixed(3)}`.replace(/-0\.000/g, '0').replace(/(^|\s)0\.000/g, '$10');
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${p(rOuter, a0)} A ${rOuter} ${rOuter} 0 ${large} 1 ${p(rOuter, a1)} L ${p(rInner, a1)} A ${rInner} ${rInner} 0 ${large} 0 ${p(rInner, a0)} Z`;
}

// ---------------------------------------------------------------- gradients and clipping

let shadingCounter = 0;

/**
 * Command. Fills a rectangle with a linear gradient (a real PDF axial shading, so it stays vector).
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {{x: number, y: number, w: number, h: number}} box - bottom-left origin
 * @param {Array<[number, import('pdf-lib').RGB]>} stops - [position 0..1, colour]
 * @param {{angle?: number}} [o] - degrees; 90 = bottom to top, 0 = left to right
 */
export function linearGradientRect(page, { x, y, w, h }, stops, { angle = 90 } = {}) {
  const ctx = page.doc.context;
  const rad = (angle * Math.PI) / 180;
  const cx = x + w / 2, cy = y + h / 2;
  const half = (Math.abs(Math.cos(rad)) * w + Math.abs(Math.sin(rad)) * h) / 2;
  const coords = [cx - Math.cos(rad) * half, cy - Math.sin(rad) * half, cx + Math.cos(rad) * half, cy + Math.sin(rad) * half];
  const comps = (col) => [col.red, col.green, col.blue];
  const segment = (a, b) => ctx.obj({ FunctionType: 2, Domain: [0, 1], C0: comps(a), C1: comps(b), N: 1 });
  const fn = stops.length === 2
    ? segment(stops[0][1], stops[1][1])
    : ctx.obj({
      FunctionType: 3, Domain: [0, 1],
      Functions: stops.slice(1).map((s, i) => segment(stops[i][1], s[1])),
      Bounds: stops.slice(1, -1).map((s) => s[0]),
      Encode: stops.slice(1).flatMap(() => [0, 1]),
    });
  const shading = ctx.register(ctx.obj({ ShadingType: 2, ColorSpace: 'DeviceRGB', Coords: coords, Function: fn, Extend: [true, true] }));
  const resources = page.node.Resources();
  let shDict = resources.lookup(PDFName.of('Shading'));
  if (!shDict) { shDict = ctx.obj({}); resources.set(PDFName.of('Shading'), shDict); }
  const name = `Sh${++shadingCounter}`;
  shDict.set(PDFName.of(name), shading);
  page.pushOperators(pushGraphicsState(), rectangle(x, y, w, h), clip(), endPath(),
    PDFOperator.of(Ops.ShadingFill, [PDFName.of(name)]), popGraphicsState());
}

/**
 * Command. Runs draw() with drawing clipped to a rectangle.
 */
export function withClipRect(page, x, y, w, h, draw) {
  page.pushOperators(pushGraphicsState(), rectangle(x, y, w, h), clip(), endPath());
  draw();
  page.pushOperators(popGraphicsState());
}

/**
 * Command. Runs draw() clipped to an ellipse centred at (cx, cy).
 */
export function withClipEllipse(page, cx, cy, rx, ry, draw) {
  const k = 0.5523; // cubic Bezier circle constant
  page.pushOperators(pushGraphicsState(), moveTo(cx + rx, cy),
    appendBezierCurve(cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry),
    appendBezierCurve(cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy),
    appendBezierCurve(cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry),
    appendBezierCurve(cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy),
    closePath(), clip(), endPath());
  draw();
  page.pushOperators(popGraphicsState());
}

/**
 * Command. Draws an image so it covers the box completely (CSS object-fit: cover), cropping overflow.
 *
 * @param {{x: number, y: number, w: number, h: number}} box
 * @param {{fx?: number, fy?: number}} [focus] - 0..1 focal point kept in view (0.5, 0.5 = centre)
 */
export function drawImageCover(page, image, { x, y, w, h }, { fx = 0.5, fy = 0.5 } = {}) {
  const s = Math.max(w / image.width, h / image.height);
  const iw = image.width * s, ih = image.height * s;
  withClipRect(page, x, y, w, h, () => {
    page.drawImage(image, { x: x - (iw - w) * fx, y: y - (ih - h) * (1 - fy), width: iw, height: ih });
  });
}

// ---------------------------------------------------------------- emblem

/**
 * Pure function. SVG path data for a stylised penguin facing right, in a 100 x 140 box (y down).
 * Returns separate parts so they can be coloured independently.
 *
 * @returns {{body: string, belly: string, beak: string, eye: string, feet: string}}
 *
 * @example penguinPaths().body.startsWith('M') // true
 */
export function penguinPaths() {
  return {
    body: 'M 50 6 C 30 6 20 22 21 40 C 22 52 16 62 12 78 C 6 100 14 126 34 134 C 44 138 58 138 68 134 C 88 126 94 100 88 78 C 84 62 78 52 79 40 C 80 22 70 6 50 6 Z',
    belly: 'M 52 40 C 40 42 34 56 32 74 C 29 98 36 124 50 128 C 64 124 72 100 70 76 C 68 58 64 44 58 40 Z',
    beak: 'M 74 30 L 94 35 L 74 40 Z',
    eye: 'M 63 27 m -3.5 0 a 3.5 3.5 0 1 0 7 0 a 3.5 3.5 0 1 0 -7 0 Z',
    feet: 'M 30 132 L 46 132 L 42 140 L 26 140 Z M 56 132 L 72 132 L 76 140 L 60 140 Z',
  };
}

/**
 * Command. Draws the stylised penguin with its top-left at (x, yTop) scaled to the given height.
 *
 * @param {{x: number, yTop: number, height: number, body?: any, belly?: any, accent?: any, flip?: boolean}} o
 */
export function drawPenguin(page, { x, yTop, height, body = C.navy, belly = C.white, accent = C.amber, flip = false }) {
  const s = height / 140;
  const p = penguinPaths();
  if (flip) page.pushOperators(pushGraphicsState(), concatTransformationMatrix(-1, 0, 0, 1, 2 * x + 100 * s, 0));
  for (const [path, color] of [[p.feet, accent], [p.body, body], [p.belly, belly], [p.beak, accent], [p.eye, belly]]) {
    page.drawSvgPath(path, { x, y: yTop, scale: s, color, borderWidth: 0 });
  }
  if (flip) page.pushOperators(popGraphicsState());
}
