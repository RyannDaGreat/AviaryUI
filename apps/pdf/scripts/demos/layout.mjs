// Page flow, paragraph pagination, column flow, tables, pull quotes and call-outs shared by the demo documents.
import { C, drawText, layoutParagraph, drawLines, rect, line, roundedRect, textWidth } from './pdfkit.mjs';

/** The first baseline of a text block sits this fraction of the leading below the block's top edge. */
export const BASELINE_FRACTION = 0.72;
/** Orphan and widow control: a paragraph never leaves fewer lines than this alone at the top or bottom of a page. */
export const MIN_PARAGRAPH_LINES = 2;

// ---------------------------------------------------------------- flow

/**
 * Command. Creates a vertical flow cursor over a stack of pages. flow.y is the top edge of the next block;
 * flow.newPage() appends a page of the given size and calls onNewPage so the caller can draw headers and footers.
 *
 * @param {{doc: import('pdf-lib').PDFDocument, pageSize: [number, number], margins: {left: number, right: number, top: number, bottom: number},
 *   onNewPage: (flow: object, options: object) => void}} o
 * @returns {{page: any, y: number, left: number, width: number, top: number, bottom: number, pageWidth: number, pageHeight: number,
 *   pageIndex: number, room: () => number, ensure: (height: number) => void, newPage: (options?: object) => any}}
 */
export function createFlow({ doc, pageSize, margins, onNewPage }) {
  const [pageWidth, pageHeight] = pageSize;
  const flow = {
    pageWidth, pageHeight, left: margins.left, width: pageWidth - margins.left - margins.right,
    top: pageHeight - margins.top, bottom: margins.bottom, page: null, y: 0, pageIndex: -1,
    room: () => flow.y - flow.bottom,
    ensure: (height) => { if (flow.room() < height) flow.newPage(); },
    newPage: (options = {}) => {
      flow.page = doc.addPage(pageSize);
      flow.pageIndex = doc.getPageCount() - 1;
      flow.y = flow.top;
      onNewPage(flow, options);
      return flow.page;
    },
  };
  return flow;
}

/**
 * Command. Lays a paragraph into the flow, splitting it over pages with orphan and widow control.
 * onChunk is called once per page the paragraph touches, with that page's lines re-based to start at dy = 0,
 * so callers can find phrases with phraseBoxes() and attach annotations.
 *
 * @param {ReturnType<typeof createFlow>} flow
 * @param {string} text - One paragraph, words separated by single spaces
 * @param {{font: any, size: number, leading: number, color?: any, justify?: boolean, indent?: number,
 *   onChunk?: (chunk: {page: any, lines: any[], x: number, y: number}) => void}} o
 */
export function flowParagraph(flow, text, { font, size, leading, color = C.ink, justify = true, indent = 0, onChunk }) {
  let rest = layoutParagraph(text, { font, size, width: flow.width, leading, indent, justify });
  while (rest.length) {
    const fit = Math.floor(flow.room() / leading);
    let take = Math.min(fit, rest.length);
    if (take < rest.length && rest.length - take < MIN_PARAGRAPH_LINES) take = rest.length - MIN_PARAGRAPH_LINES; // widow
    if (take < rest.length && take < MIN_PARAGRAPH_LINES) take = 0; // orphan
    if (take <= 0) {
      if (flow.y === flow.top) throw new Error(`flowParagraph: a ${rest.length}-line paragraph cannot fit on an empty page`);
      flow.newPage();
      continue;
    }
    const lines = rest.slice(0, take).map((ln, i) => ({ ...ln, dy: i * leading }));
    const y = flow.y - leading * BASELINE_FRACTION;
    drawLines(flow.page, lines, { x: flow.left, y, font, size, color });
    onChunk?.({ page: flow.page, lines, x: flow.left, y });
    flow.y -= take * leading;
    rest = rest.slice(take);
    if (rest.length) flow.newPage();
  }
}

/**
 * Pure function. Finds a phrase inside a paragraph and returns its character range. Throws when the phrase is
 * missing, so a typo in an annotation can never silently drop the annotation.
 *
 * @param {string} text
 * @param {string} phrase
 * @returns {[number, number]} [from, to) character indexes
 *
 * @example phraseRange('the quick brown fox', 'brown') // [10, 15]
 */
export function phraseRange(text, phrase) {
  const from = text.indexOf(phrase);
  if (from < 0) throw new Error(`phrase not found in paragraph: "${phrase}"`);
  return [from, from + phrase.length];
}

// ---------------------------------------------------------------- columns

/**
 * Command. Flows paragraphs through a chain of equal-width boxes (newspaper columns), drawing real justified text.
 * Paragraphs are separated by their first-line indent only, so baselines line up across columns.
 * With balance, each box receives lines in proportion to its capacity, so the column bottoms come out level.
 * Throws if the text does not fit, so overflow is never silent.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {Array<{x: number, yTop: number, w: number, h: number}>} boxes - Same width; may differ in height
 * @param {Array<string | {text: string, insets?: (lineIndex: number) => number, indent?: number}>} paragraphs
 * @param {{font: any, size: number, leading: number, indent?: number, justify?: boolean, color?: any, balance?: boolean}} o
 * @returns {{placements: Array<{paragraphIndex: number, x: number, y: number}>, spareLines: number}}
 *   placements give the first baseline of every paragraph; spareLines is the total unused capacity over all boxes.
 */
export function flowColumns(page, boxes, paragraphs, { font, size, leading, indent = 0, justify = true, color = C.ink, balance = true }) {
  const width = boxes[0].w;
  if (boxes.some((b) => b.w !== width)) throw new Error('flowColumns: all boxes must share one width');
  const items = paragraphs.flatMap((p, paragraphIndex) => {
    const spec = typeof p === 'string' ? { text: p } : p;
    return layoutParagraph(spec.text, { font, size, width, leading, justify, indent: spec.indent ?? indent, insets: spec.insets })
      .map((ln, i) => ({ ln, paragraphIndex, first: i === 0 }));
  });
  const capacity = boxes.map((b) => Math.floor(b.h / leading));
  const totalCapacity = capacity.reduce((a, b) => a + b, 0);
  if (items.length > totalCapacity) throw new Error(`flowColumns: ${items.length} lines do not fit in ${totalCapacity} lines of column space`);
  let cumulativeCapacity = 0, assigned = 0;
  const placements = [];
  boxes.forEach((box, bi) => {
    cumulativeCapacity += capacity[bi];
    const goal = bi === boxes.length - 1 ? items.length : balance ? Math.round((items.length * cumulativeCapacity) / totalCapacity) : assigned + capacity[bi];
    const count = Math.min(goal - assigned, capacity[bi], items.length - assigned);
    items.slice(assigned, assigned + count).forEach(({ ln, paragraphIndex, first }, k) => {
      const y = box.yTop - leading * BASELINE_FRACTION - k * leading;
      drawLines(page, [{ ...ln, dy: 0 }], { x: box.x, y, font, size, color });
      if (first) placements.push({ paragraphIndex, x: box.x + ln.dx, y });
    });
    assigned += count;
  });
  return { placements, spareLines: totalCapacity - items.length };
}

// ---------------------------------------------------------------- tables

const TABLE = { head: 22, row: 19, pad: 8, size: 8.5 };

/**
 * Pure function. Height in points of a table drawn by drawTable.
 *
 * @param {string[][]} rows
 * @param {string[]} [total] - Optional summary row
 * @returns {number}
 *
 * @example tableHeight([['a'], ['b']], ['c']) // 79
 */
export function tableHeight(rows, total) {
  return TABLE.head + (rows.length + (total ? 1 : 0)) * TABLE.row;
}

/**
 * Command. Draws a table with a navy header, zebra rows, right-aligned numeric columns and an optional total row.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {Record<string, any>} F - Fonts from embedFonts
 * @param {{x: number, yTop: number, w: number, columns: Array<{title: string, width: number, align?: 'right'}>, rows: string[][], total?: string[]}} o
 * @returns {number} y of the bottom edge
 */
export function drawTable(page, F, { x, yTop, w, columns, rows, total }) {
  const edges = columns.reduce((acc, col) => [...acc, acc[acc.length - 1] + col.width * w], [x]);
  const cell = (text, ci, baseline, font, color) => {
    const right = columns[ci].align === 'right';
    drawText(page, text, { x: right ? edges[ci + 1] - TABLE.pad : edges[ci] + TABLE.pad, y: baseline, font, size: TABLE.size, color, align: right ? 'right' : 'left' });
  };
  rect(page, x, yTop - TABLE.head, w, TABLE.head, C.navy);
  columns.forEach((col, ci) => {
    const right = col.align === 'right';
    drawText(page, col.title, { x: right ? edges[ci + 1] - TABLE.pad : edges[ci] + TABLE.pad, y: yTop - TABLE.head / 2 - 2.8, font: F.sansSemi, size: 7.5, color: C.white, align: right ? 'right' : 'left' });
  });
  let y = yTop - TABLE.head;
  rows.forEach((row, ri) => {
    if (ri % 2) rect(page, x, y - TABLE.row, w, TABLE.row, C.frost);
    row.forEach((text, ci) => cell(text, ci, y - TABLE.row / 2 - 3, ci === 0 ? F.sansMedium : F.sans, C.ink));
    y -= TABLE.row;
    line(page, x, y, x + w, y, C.rule, 0.4);
  });
  if (total) {
    rect(page, x, y - TABLE.row, w, TABLE.row, C.ice);
    line(page, x, y, x + w, y, C.navy, 1);
    total.forEach((text, ci) => cell(text, ci, y - TABLE.row / 2 - 3, F.sansBold, C.navy));
    y -= TABLE.row;
  }
  line(page, x, y, x + w, y, C.navy, 1);
  return y;
}

// ---------------------------------------------------------------- pull quotes and call-outs

const QUOTE = { size: 15, leading: 21, textInset: 46, rightPad: 8, top: 10, bottom: 12, bySize: 8, byGap: 8, markSize: 50 };

/**
 * Pure function. Measures a pull quote: wrapped lines and total height.
 *
 * @param {Record<string, any>} F
 * @param {{text: string, by: string}} quote
 * @param {number} w - Total width including the left bar
 * @returns {{lines: ReturnType<typeof layoutParagraph>, height: number}}
 *
 * @example // layoutQuote(F, {text: 'Short.', by: 'A'}, 400).height // 62
 */
export function layoutQuote(F, quote, w) {
  const lines = layoutParagraph(quote.text, { font: F.displayItalic, size: QUOTE.size, width: w - QUOTE.textInset - QUOTE.rightPad, leading: QUOTE.leading, justify: false });
  return { lines, height: QUOTE.top + lines.length * QUOTE.leading + QUOTE.byGap + QUOTE.bySize + QUOTE.bottom };
}

/**
 * Command. Draws a pull quote: coral bar, large quotation mark, italic display text, attribution.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {Record<string, any>} F
 * @param {{x: number, yTop: number, w: number, quote: {text: string, by: string}, layout?: ReturnType<typeof layoutQuote>, color?: any}} o
 * @returns {number} height drawn
 */
export function drawPullQuote(page, F, { x, yTop, w, quote, layout = layoutQuote(F, quote, w), color = C.navy }) {
  rect(page, x, yTop - layout.height, 3, layout.height, C.coral);
  drawText(page, '\u201C', { x: x + 14, y: yTop - QUOTE.top - QUOTE.markSize * 0.62, font: F.displayBlack, size: QUOTE.markSize, color: C.coral });
  const textX = x + QUOTE.textInset, baseline = yTop - QUOTE.top - QUOTE.leading * BASELINE_FRACTION;
  drawLines(page, layout.lines, { x: textX, y: baseline, font: F.displayItalic, size: QUOTE.size, color });
  drawText(page, quote.by.toUpperCase(), { x: textX, y: yTop - layout.height + QUOTE.bottom, font: F.sansSemi, size: QUOTE.bySize, color: C.muted, tracking: 0.9 });
  return layout.height;
}

const CALLOUT = { size: 9.5, leading: 13.5, pad: 14, bar: 4, titleSize: 7.5, titleGap: 15 };

/**
 * Pure function. Measures a call-out box.
 *
 * @param {Record<string, any>} F
 * @param {{title: string, text: string}} callout
 * @param {number} w
 * @returns {{lines: ReturnType<typeof layoutParagraph>, height: number}}
 *
 * @example // layoutCallout(F, {title: 'T', text: 'One short line.'}, 400).height // 56.5
 */
export function layoutCallout(F, callout, w) {
  const lines = layoutParagraph(callout.text, { font: F.serif, size: CALLOUT.size, width: w - CALLOUT.pad * 2 - CALLOUT.bar, leading: CALLOUT.leading, justify: false });
  return { lines, height: CALLOUT.pad * 2 + CALLOUT.titleGap + lines.length * CALLOUT.leading };
}

/**
 * Command. Draws a tinted call-out box with a coloured edge, an uppercase title and body text.
 *
 * @returns {number} height drawn
 */
export function drawCallout(page, F, { x, yTop, w, callout, layout = layoutCallout(F, callout, w), accent = C.ocean, fill = C.ice }) {
  roundedRect(page, x, yTop - layout.height, w, layout.height, 3, fill);
  rect(page, x, yTop - layout.height, CALLOUT.bar, layout.height, accent);
  const textX = x + CALLOUT.bar + CALLOUT.pad;
  drawText(page, callout.title.toUpperCase(), { x: textX, y: yTop - CALLOUT.pad - CALLOUT.titleSize + 1, font: F.sansBold, size: CALLOUT.titleSize, color: accent, tracking: 1 });
  drawLines(page, layout.lines, { x: textX, y: yTop - CALLOUT.pad - CALLOUT.titleGap - CALLOUT.leading * BASELINE_FRACTION + 3, font: F.serif, size: CALLOUT.size, color: C.slate });
  return layout.height;
}

// ---------------------------------------------------------------- captions and leaders

const CAPTION = { size: 8.5, leading: 11.5 };

/**
 * Pure function. Measures a figure or table caption: a bold label ("Figure 3") followed by text.
 *
 * @param {Record<string, any>} F
 * @param {string} label
 * @param {string} text
 * @param {number} w
 * @returns {{lines: ReturnType<typeof layoutParagraph>, labelWidth: number, height: number}}
 *
 * @example // layoutCaption(F, 'Figure 1', 'A short caption.', 400).lines.length // 1
 */
export function layoutCaption(F, label, text, w) {
  const labelWidth = label ? textWidth(F.sansBold, label, CAPTION.size) + 5 : 0;
  const lines = layoutParagraph(text, { font: F.sans, size: CAPTION.size, width: w, leading: CAPTION.leading, justify: false, indent: labelWidth });
  return { lines, labelWidth, height: lines.length * CAPTION.leading };
}

/**
 * Command. Draws a caption laid out by layoutCaption.
 *
 * @returns {number} height drawn
 */
export function drawCaption(page, F, { x, yTop, label, layout }) {
  const baseline = yTop - CAPTION.leading * BASELINE_FRACTION;
  drawText(page, label, { x, y: baseline, font: F.sansBold, size: CAPTION.size, color: C.ocean });
  drawLines(page, layout.lines, { x, y: baseline, font: F.sans, size: CAPTION.size, color: C.slate });
  return layout.height;
}

/**
 * Command. Draws a dotted leader line between a label and a page number (table of contents rows).
 */
export function drawLeader(page, x1, x2, y, color = C.rule) {
  line(page, x1, y, x2, y, color, 0.7, { dashArray: [0.5, 3], lineCap: 1 });
}
