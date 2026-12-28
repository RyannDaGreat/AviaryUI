// Low-level PDF structures pdf-lib has no high-level API for: outlines (bookmarks) and markup annotations.
import { PDFName, PDFHexString, PDFString, PDFContentStream, PDFOperator, PDFOperatorNames as Ops, PDFNumber, LineCapStyle, LineJoinStyle,
  beginText, endText, setFontAndSize, setTextMatrix, showText, setLineCap, setLineJoin,
  pushGraphicsState, popGraphicsState, setFillingColor, setStrokingColor, rectangle, fill, stroke, setLineWidth,
  moveTo, lineTo, appendBezierCurve, closePath, fillAndStroke } from 'pdf-lib';
import { FIXED_DATE } from './pdfkit.mjs';

/**
 * Pure function. Formats a Date as a PDF date string (UTC).
 *
 * @param {Date} d
 * @returns {string}
 *
 * @example pdfDate(new Date(Date.UTC(2026, 11, 1, 9, 0, 0))) // "D:20261201090000Z"
 */
export function pdfDate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

/**
 * Pure function. Counts every descendant of an outline node (what /Count holds for an open item).
 *
 * @param {{children?: any[]}} node
 * @returns {number}
 *
 * @example countDescendants({children: [{children: [{}]}, {}]}) // 3
 */
export function countDescendants(node) {
  return (node.children ?? []).reduce((n, child) => n + 1 + countDescendants(child), 0);
}

/**
 * Command. Writes a document outline (bookmarks) and sets /PageMode /UseOutlines.
 * Every item is open, so /Count is the positive number of visible descendants.
 *
 * @param {import('pdf-lib').PDFDocument} doc
 * @param {Array<{title: string, pageIndex: number, top?: number, children?: any[]}>} tree
 *   top is the y coordinate the view should scroll to (defaults to the page top).
 */
export function writeOutline(doc, tree) {
  const ctx = doc.context;
  const pages = doc.getPages();
  const rootRef = ctx.nextRef();
  const build = (items, parentRef) => {
    const refs = items.map(() => ctx.nextRef());
    items.forEach((item, i) => {
      const page = pages[item.pageIndex];
      const dict = ctx.obj({
        Title: PDFHexString.fromText(item.title),
        Parent: parentRef,
        Dest: [page.ref, PDFName.of('XYZ'), 0, item.top ?? page.getHeight(), null],
      });
      if (i > 0) dict.set(PDFName.of('Prev'), refs[i - 1]);
      if (i < items.length - 1) dict.set(PDFName.of('Next'), refs[i + 1]);
      if (item.children?.length) {
        const kids = build(item.children, refs[i]);
        dict.set(PDFName.of('First'), kids[0]);
        dict.set(PDFName.of('Last'), kids[kids.length - 1]);
        dict.set(PDFName.of('Count'), PDFNumber.of(countDescendants(item)));
      }
      ctx.assign(refs[i], dict);
    });
    return refs;
  };
  const top = build(tree, rootRef);
  ctx.assign(rootRef, ctx.obj({ Type: 'Outlines', First: top[0], Last: top[top.length - 1], Count: countDescendants({ children: tree }) }));
  doc.catalog.set(PDFName.of('Outlines'), rootRef);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
}

/**
 * Command. Registers a Form XObject appearance stream and returns its ref.
 *
 * @param {import('pdf-lib').PDFContext} ctx
 * @param {number[]} bbox - [x1, y1, x2, y2]
 * @param {PDFOperator[]} operators
 * @param {object} [resources]
 */
function appearance(ctx, bbox, operators, resources) {
  const dict = ctx.obj({ Type: 'XObject', Subtype: 'Form', FormType: 1, BBox: bbox, ...(resources ? { Resources: resources } : {}) });
  return ctx.register(PDFContentStream.of(dict, operators, true));
}

/**
 * Command. Adds a /Highlight markup annotation (with appearance stream) over text boxes on a page.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {Array<{x1: number, x2: number, y: number}>} boxes - From phraseBoxes(); y is the baseline
 * @param {{size: number, color: import('pdf-lib').RGB, contents: string, author: string, id: string}} o - size = font size
 */
export function addHighlight(page, boxes, { size, color, contents, author, id }) {
  const ctx = page.doc.context;
  const ASCENT = 0.92, DESCENT = 0.28; // fractions of the font size covered above / below the baseline
  const quads = boxes.flatMap((b) => {
    const top = b.y + size * ASCENT, bottom = b.y - size * DESCENT;
    return [b.x1, top, b.x2, top, b.x1, bottom, b.x2, bottom];
  });
  const xs = quads.filter((_, i) => i % 2 === 0), ys = quads.filter((_, i) => i % 2 === 1);
  const r = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const ops = [pushGraphicsState(), PDFOperator.of(Ops.SetGraphicsStateParams, [PDFName.of('GS0')]), setFillingColor(color)];
  for (const b of boxes) ops.push(rectangle(b.x1, b.y - size * DESCENT, b.x2 - b.x1, size * (ASCENT + DESCENT)), fill());
  ops.push(popGraphicsState());
  const ap = appearance(ctx, r, ops, { ExtGState: { GS0: { Type: 'ExtGState', BM: 'Multiply' } } });
  const annot = ctx.register(ctx.obj({
    Type: 'Annot', Subtype: 'Highlight', Rect: r, QuadPoints: quads, C: [color.red, color.green, color.blue],
    Contents: PDFHexString.fromText(contents), T: PDFHexString.fromText(author), NM: PDFString.of(id),
    M: PDFString.of(pdfDate(FIXED_DATE)), CreationDate: PDFString.of(pdfDate(FIXED_DATE)),
    Subj: PDFString.of('Highlight'), F: 4, P: page.ref, AP: { N: ap },
  }));
  page.node.addAnnot(annot);
}

/**
 * Command. Adds a /Text "sticky note" annotation with a hand-drawn note icon appearance.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {{x: number, y: number, color: import('pdf-lib').RGB, ink: import('pdf-lib').RGB, contents: string, author: string, id: string}} o
 *   (x, y) is the icon's bottom-left corner.
 */
export function addStickyNote(page, { x, y, color, ink, contents, author, id }) {
  const ctx = page.doc.context;
  const S = 20; // icon size in points, the conventional sticky-note icon size
  const fold = 6;
  const ops = [
    pushGraphicsState(), setFillingColor(color), setStrokingColor(ink), setLineWidth(0.8),
    moveTo(x + 1, y + 1), lineTo(x + S - 1 - fold, y + 1), lineTo(x + S - 1, y + 1 + fold), lineTo(x + S - 1, y + S - 1),
    lineTo(x + 1, y + S - 1), closePath(), fillAndStroke(),
    moveTo(x + S - 1 - fold, y + 1), lineTo(x + S - 1 - fold, y + 1 + fold), lineTo(x + S - 1, y + 1 + fold), stroke(),
    moveTo(x + 4.5, y + 14), lineTo(x + 15.5, y + 14), moveTo(x + 4.5, y + 10.5), lineTo(x + 15.5, y + 10.5),
    moveTo(x + 4.5, y + 7), lineTo(x + 10, y + 7), stroke(),
    popGraphicsState(),
  ];
  const r = [x, y, x + S, y + S];
  const annot = ctx.register(ctx.obj({
    Type: 'Annot', Subtype: 'Text', Rect: r, Name: 'Comment', Open: false, C: [color.red, color.green, color.blue],
    Contents: PDFHexString.fromText(contents), T: PDFHexString.fromText(author), NM: PDFString.of(id),
    M: PDFString.of(pdfDate(FIXED_DATE)), CreationDate: PDFString.of(pdfDate(FIXED_DATE)),
    Subj: PDFString.of('Comment'), F: 28, P: page.ref, AP: { N: appearance(ctx, r, ops) },
  }));
  page.node.addAnnot(annot);
}

/**
 * Command. Adds an invisible internal link (a /Link annotation with a /Dest) over a rectangle.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {number[]} r - [x1, y1, x2, y2]
 * @param {import('pdf-lib').PDFPage} target
 * @param {number} [top] - y to scroll to on the target page
 */
export function addInternalLink(page, r, target, top = target.getHeight()) {
  const ctx = page.doc.context;
  const annot = ctx.register(ctx.obj({
    Type: 'Annot', Subtype: 'Link', Rect: r, Border: [0, 0, 0], F: 4, P: page.ref,
    Dest: [target.ref, PDFName.of('XYZ'), 0, top, null],
  }));
  page.node.addAnnot(annot);
}

// ---------------------------------------------------------------- more markup: underline, strike-out, free text, ink, rectangle, arrow

/**
 * Pure function. The entries every markup annotation shares.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {{color: import('pdf-lib').RGB, contents: string, author: string, id: string, subject: string}} o
 * @returns {object} entries for ctx.obj()
 *
 * @example // markupEntries(page, {color, contents: 'x', author: 'A', id: 'n1', subject: 'Note'}).F // 4 (print)
 */
function markupEntries(page, { color, contents, author, id, subject }) {
  return {
    Type: 'Annot', C: [color.red, color.green, color.blue],
    Contents: PDFHexString.fromText(contents), T: PDFHexString.fromText(author), NM: PDFString.of(id),
    M: PDFString.of(pdfDate(FIXED_DATE)), CreationDate: PDFString.of(pdfDate(FIXED_DATE)),
    Subj: PDFString.of(subject), F: 4, P: page.ref,
  };
}

/**
 * Pure function. Bounding rectangle of a list of points, grown by a margin.
 *
 * @param {Array<[number, number]>} points
 * @param {number} margin
 * @returns {number[]} [x1, y1, x2, y2]
 *
 * @example boundsOf([[0, 0], [10, 5]], 1) // [-1, -1, 11, 6]
 */
export function boundsOf(points, margin) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  return [Math.min(...xs) - margin, Math.min(...ys) - margin, Math.max(...xs) + margin, Math.max(...ys) + margin];
}

/**
 * Command. Adds an /Underline or /StrikeOut annotation (with appearance stream) over text boxes.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {'Underline' | 'StrikeOut'} subtype
 * @param {Array<{x1: number, x2: number, y: number}>} boxes - From phraseBoxes(); y is the baseline
 * @param {{size: number, color: import('pdf-lib').RGB, contents: string, author: string, id: string}} o - size = font size
 */
export function addTextMarkupLine(page, subtype, boxes, { size, color, contents, author, id }) {
  const ctx = page.doc.context;
  const ASCENT = 0.92, DESCENT = 0.28; // quad covers the text like a highlight does
  const UNDERLINE_DROP = 1.6, STRIKE_RISE = 0.3, LINE_WIDTH = 1.1; // underline sits below the baseline; strike-out at x-height
  const quads = boxes.flatMap((b) => {
    const top = b.y + size * ASCENT, bottom = b.y - size * DESCENT;
    return [b.x1, top, b.x2, top, b.x1, bottom, b.x2, bottom];
  });
  const r = boundsOf(boxes.flatMap((b) => [[b.x1, b.y + size * ASCENT], [b.x2, b.y - size * DESCENT]]), 0);
  const lineY = (b) => (subtype === 'Underline' ? b.y - UNDERLINE_DROP : b.y + size * STRIKE_RISE);
  const ops = [pushGraphicsState(), setStrokingColor(color), setLineWidth(LINE_WIDTH)];
  for (const b of boxes) ops.push(moveTo(b.x1, lineY(b)), lineTo(b.x2, lineY(b)), stroke());
  ops.push(popGraphicsState());
  const annot = ctx.register(ctx.obj({
    ...markupEntries(page, { color, contents, author, id, subject: subtype }),
    Subtype: subtype, Rect: r, QuadPoints: quads, AP: { N: appearance(ctx, r, ops) },
  }));
  page.node.addAnnot(annot);
}

/**
 * Pure function. Wraps text into lines that fit a width, for a font that can measure strings.
 *
 * @param {{widthOfTextAtSize: (s: string, size: number) => number}} font
 * @param {string} text
 * @param {number} size
 * @param {number} width
 * @returns {string[]}
 *
 * @example wrapLines({widthOfTextAtSize: (s) => s.length}, 'aa bb cc', 1, 5) // ['aa bb', 'cc']
 */
export function wrapLines(font, text, size, width) {
  const lines = [];
  let current = '';
  for (const word of text.split(' ')) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && font.widthOfTextAtSize(candidate, size) > width) { lines.push(current); current = word; } else current = candidate;
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Command. Adds a /FreeText annotation: a text box drawn on the page, with fill, border and wrapped text in its appearance.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {{rect: number[], text: string, font: import('pdf-lib').PDFFont, size: number, textColor: import('pdf-lib').RGB,
 *   fill: import('pdf-lib').RGB, border: import('pdf-lib').RGB, author: string, id: string}} o
 *   rect is [x1, y1, x2, y2]; font must be a standard Helvetica (the appearance refers to it as /Helv, WinAnsi text only).
 */
export function addFreeText(page, { rect, text, font, size, textColor, fill, border, author, id }) {
  const ctx = page.doc.context;
  const PAD = 5, BORDER = 1, LEADING = 1.25;
  const [x1, y1, x2, y2] = rect;
  const lines = wrapLines(font, text, size, x2 - x1 - PAD * 2);
  const ops = [
    pushGraphicsState(), setFillingColor(fill), setStrokingColor(border), setLineWidth(BORDER),
    rectangle(x1 + BORDER / 2, y1 + BORDER / 2, x2 - x1 - BORDER, y2 - y1 - BORDER), fillAndStroke(),
    beginText(), setFillingColor(textColor), setFontAndSize(PDFName.of('Helv'), size),
  ];
  lines.forEach((ln, i) => ops.push(setTextMatrix(1, 0, 0, 1, x1 + PAD, y2 - PAD - size * 0.9 - i * size * LEADING), showText(font.encodeText(ln))));
  ops.push(endText(), popGraphicsState());
  const da = `${textColor.red} ${textColor.green} ${textColor.blue} rg /Helv ${size} Tf`;
  const annot = ctx.register(ctx.obj({
    ...markupEntries(page, { color: border, contents: text, author, id, subject: 'Text Box' }),
    Subtype: 'FreeText', Rect: rect, DA: PDFString.of(da), Q: 0, IT: 'FreeText',
    AP: { N: appearance(ctx, rect, ops, { Font: { Helv: font.ref } }) },
  }));
  page.node.addAnnot(annot);
}

/**
 * Command. Adds an /Ink annotation (a freehand scribble) with a round-capped stroke appearance.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {{strokes: Array<Array<[number, number]>>, color: import('pdf-lib').RGB, width: number, contents: string, author: string, id: string}} o
 *   strokes are lists of (x, y) page points, one list per pen stroke.
 */
export function addInk(page, { strokes, color, width, contents, author, id }) {
  const ctx = page.doc.context;
  const r = boundsOf(strokes.flat(), width);
  const ops = [pushGraphicsState(), setStrokingColor(color), setLineWidth(width), setLineCap(LineCapStyle.Round), setLineJoin(LineJoinStyle.Round)];
  for (const s of strokes) {
    ops.push(moveTo(s[0][0], s[0][1]));
    for (const [x, y] of s.slice(1)) ops.push(lineTo(x, y));
    ops.push(stroke());
  }
  ops.push(popGraphicsState());
  const annot = ctx.register(ctx.obj({
    ...markupEntries(page, { color, contents, author, id, subject: 'Pencil' }),
    Subtype: 'Ink', Rect: r, InkList: strokes.map((s) => s.flat()), BS: { W: width, S: 'S' }, AP: { N: appearance(ctx, r, ops) },
  }));
  page.node.addAnnot(annot);
}

/**
 * Command. Adds a /Square annotation (an outlined rectangle) with appearance stream.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {{rect: number[], color: import('pdf-lib').RGB, width: number, contents: string, author: string, id: string}} o - rect is [x1, y1, x2, y2]
 */
export function addSquare(page, { rect, color, width, contents, author, id }) {
  const ctx = page.doc.context;
  const [x1, y1, x2, y2] = rect;
  const ops = [pushGraphicsState(), setStrokingColor(color), setLineWidth(width), rectangle(x1 + width / 2, y1 + width / 2, x2 - x1 - width, y2 - y1 - width), stroke(), popGraphicsState()];
  const annot = ctx.register(ctx.obj({
    ...markupEntries(page, { color, contents, author, id, subject: 'Rectangle' }),
    Subtype: 'Square', Rect: rect, BS: { W: width, S: 'S' }, AP: { N: appearance(ctx, rect, ops) },
  }));
  page.node.addAnnot(annot);
}

/**
 * Pure function. The two barbs of an open arrowhead at the end of a line.
 *
 * @param {[number, number]} from - Line start
 * @param {[number, number]} to - Arrow tip
 * @param {number} length - Barb length in points
 * @param {number} spread - Half-angle between the barbs, radians
 * @returns {Array<[number, number]>} the two barb end points
 *
 * @example arrowBarbs([0, 0], [10, 0], 4, Math.PI / 6).map((p) => p.map(Math.round)) // [[7, 2], [7, -2]]
 */
export function arrowBarbs(from, to, length, spread) {
  const back = Math.atan2(from[1] - to[1], from[0] - to[0]);
  return [back + spread, back - spread].map((a) => [to[0] + length * Math.cos(a), to[1] + length * Math.sin(a)]);
}

/**
 * Command. Adds a /Line annotation drawn as an arrow (open arrowhead at the end) with appearance stream.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {{from: [number, number], to: [number, number], color: import('pdf-lib').RGB, width: number, contents: string, author: string, id: string}} o
 */
export function addArrow(page, { from, to, color, width, contents, author, id }) {
  const ctx = page.doc.context;
  const HEAD_LENGTH = 11, HEAD_SPREAD = Math.PI / 7;
  const barbs = arrowBarbs(from, to, HEAD_LENGTH, HEAD_SPREAD);
  const r = boundsOf([from, to, ...barbs], width);
  const ops = [
    pushGraphicsState(), setStrokingColor(color), setLineWidth(width), setLineCap(LineCapStyle.Round), setLineJoin(LineJoinStyle.Round),
    moveTo(...from), lineTo(...to), stroke(),
    moveTo(...barbs[0]), lineTo(...to), lineTo(...barbs[1]), stroke(), popGraphicsState(),
  ];
  const annot = ctx.register(ctx.obj({
    ...markupEntries(page, { color, contents, author, id, subject: 'Arrow' }),
    Subtype: 'Line', Rect: r, L: [...from, ...to], LE: ['None', 'OpenArrow'], BS: { W: width, S: 'S' }, AP: { N: appearance(ctx, r, ops) },
  }));
  page.node.addAnnot(annot);
}
