// review.pdf: a short manuscript-style draft that already carries a full set of markup annotations.
import { rgb, StandardFonts } from 'pdf-lib';
import { C, createDocument, embedFonts, drawText, line, rect, phraseBoxes } from './pdfkit.mjs';
import { makeRng } from './noise.mjs';
import { addHighlight, addStickyNote, addTextMarkupLine, addFreeText, addInk, addSquare, addArrow, boundsOf, wrapLines } from './structure.mjs';
import { createFlow, flowParagraph, phraseRange } from './layout.mjs';
import { ARTICLE } from './review-content.mjs';

export const META = {
  id: 'review',
  file: 'review.pdf',
  title: 'The Edge of the Ice (draft with comments)',
  description: (pages) => `A ${pages}-page article draft with markup already on it: four highlight colours, an underline, a strike-out, three sticky notes, a text box, a scribble, a rectangle and an arrow.`,
};

const PAGE_SIZE = [612, 792]; // US Letter
const MARGINS = { left: 90, right: 90, top: 96, bottom: 72 };
const TEXT = { size: 12, leading: 24, indent: 24 }; // manuscript: double spaced, indented paragraphs, ragged right
const FONT_KEYS = ['serif', 'serifItalic', 'serifBold', 'sans', 'sansSemi'];
const NOTE_X_OFFSET = 52; // sticky notes sit in the right margin, this far from the page edge
const MARK_COLOURS = {
  yellow: rgb(1, 0.93, 0.3), pink: rgb(1, 0.66, 0.82), blue: rgb(0.62, 0.82, 1), green: rgb(0.56, 0.92, 0.6),
};
const NOTE_COLOUR = rgb(1, 0.84, 0.25);
const PEN_RED = rgb(0.85, 0.15, 0.15);
const PEN_BLUE = rgb(0.1, 0.3, 0.85);
const PEN_CORAL = rgb(0.91, 0.36, 0.24);
const CALLOUT_FILL = rgb(1, 0.97, 0.82);
const CALLOUT = { width: 230, size: 10, pad: 5, lineHeight: 1.25, gapBelow: 46 };
const CIRCLE = { points: 72, overshoot: 0.7, wobble: 1.4, padX: 8, padY: 5, seed: 12 }; // hand-drawn loop around a phrase
const BOX_PAD = 3;
const ASCENT = 0.92, DESCENT = 0.28; // fractions of the font size above and below the baseline that a mark covers

/**
 * Pure function. Rectangle that covers the text boxes of a phrase.
 *
 * @param {Array<{x1: number, x2: number, y: number}>} boxes - From phraseBoxes()
 * @param {number} size - Font size
 * @returns {number[]} [x1, y1, x2, y2]
 *
 * @example textBounds([{x1: 10, x2: 50, y: 100}], 10) // [10, 97.2, 50, 109.2]
 */
export function textBounds(boxes, size) {
  return boundsOf(boxes.flatMap((b) => [[b.x1, b.y - size * DESCENT], [b.x2, b.y + size * ASCENT]]), 0);
}

/**
 * Near-pure function (seeded random wobble, same output for the same input). Points of a hand-drawn loop around a rectangle,
 * starting at the left, going clockwise past the start point so the ends cross like a real pen circle.
 *
 * @param {number[]} r - [x1, y1, x2, y2] rectangle to circle
 * @returns {Array<[number, number]>}
 *
 * @example // scribbleLoop([0, 0, 100, 20]).length // 73
 */
export function scribbleLoop(r) {
  const rng = makeRng(CIRCLE.seed);
  const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
  const rx = (r[2] - r[0]) / 2 + CIRCLE.padX, ry = (r[3] - r[1]) / 2 + CIRCLE.padY;
  return Array.from({ length: CIRCLE.points + 1 }, (_, i) => {
    const t = Math.PI - (i / CIRCLE.points) * (Math.PI * 2 + CIRCLE.overshoot);
    const grow = 1 + (i / CIRCLE.points) * 0.08; // the loop drifts outward a little as the pen goes round
    return [cx + Math.cos(t) * rx * grow + (rng() - 0.5) * CIRCLE.wobble, cy + Math.sin(t) * ry * grow + (rng() - 0.5) * CIRCLE.wobble];
  });
}

/**
 * Command. Draws the page header: running title left, page number right, hairline below.
 */
function drawHeader(page, F, number) {
  const right = PAGE_SIZE[0] - MARGINS.right, y = PAGE_SIZE[1] - 56;
  drawText(page, ARTICLE.running, { x: MARGINS.left, y, font: F.serif, size: 9.5, color: C.muted });
  drawText(page, `Page ${number}`, { x: right, y, font: F.serif, size: 9.5, color: C.muted, align: 'right' });
  line(page, MARGINS.left, y - 8, right, y - 8, C.rule, 0.5);
}

/**
 * Command. Draws the title block at the top of page 1 and returns the y where text starts.
 */
function drawTitleBlock(page, F) {
  const centre = PAGE_SIZE[0] / 2, top = PAGE_SIZE[1] - 112;
  rect(page, PAGE_SIZE[0] - MARGINS.right - 62, top - 4, 62, 18, C.coral);
  drawText(page, 'DRAFT 2', { x: PAGE_SIZE[0] - MARGINS.right - 31, y: top + 2, font: F.sansSemi, size: 8, color: C.white, align: 'center', tracking: 1.4 });
  drawText(page, ARTICLE.title, { x: centre, y: top - 34, font: F.serifBold, size: 26, color: C.ink, align: 'center' });
  drawText(page, ARTICLE.subtitle, { x: centre, y: top - 58, font: F.serifItalic, size: 13.5, color: C.slate, align: 'center' });
  drawText(page, ARTICLE.byline, { x: centre, y: top - 82, font: F.serif, size: 11, color: C.ink, align: 'center' });
  drawText(page, ARTICLE.status.toUpperCase(), { x: centre, y: top - 98, font: F.sans, size: 6.8, color: C.muted, align: 'center', tracking: 1.2 });
  line(page, centre - 40, top - 112, centre + 40, top - 112, C.rule, 0.8);
  return top - 132;
}

/**
 * Command. Applies one mark to a chunk of laid-out text on a page.
 *
 * @param {object} ctx - Shared state: F, size, nextId, boxTarget
 * @param {{kind: string, colour?: string, phrase: string, author: string, note: string, callout?: string, range: [number, number], done?: boolean}} mark
 * @param {{page: any, lines: any[], x: number, y: number}} chunk
 */
function applyMark(ctx, mark, { page, lines, x, y }) {
  const { F } = ctx;
  const size = TEXT.size;
  const boxes = phraseBoxes(lines, mark.range[0], mark.range[1], { x, y, font: F.serif, size });
  if (!boxes.length || mark.done) return;
  const id = `review-${ctx.nextId++}`;
  const base = { contents: mark.note, author: mark.author, id };
  switch (mark.kind) {
    case 'highlight':
      addHighlight(page, boxes, { size, color: MARK_COLOURS[mark.colour], ...base });
      return;
    case 'underline':
      addTextMarkupLine(page, 'Underline', boxes, { size, color: PEN_RED, ...base });
      return;
    case 'strike':
      addTextMarkupLine(page, 'StrikeOut', boxes, { size, color: PEN_RED, ...base });
      return;
    case 'note':
      mark.done = true;
      addStickyNote(page, { x: PAGE_SIZE[0] - NOTE_X_OFFSET, y: boxes[0].y - 8, color: NOTE_COLOUR, ink: C.slate, ...base });
      return;
    case 'circle':
      mark.done = true;
      addInk(page, { strokes: [scribbleLoop(textBounds(boxes, size))], color: PEN_BLUE, width: 1.4, ...base });
      return;
    case 'box': {
      mark.done = true;
      const r = boundsOf(boxes.flatMap((b) => [[b.x1, b.y - size * DESCENT], [b.x2, b.y + size * ASCENT]]), BOX_PAD);
      addSquare(page, { rect: r, color: PEN_CORAL, width: 1.5, ...base });
      ctx.boxTarget = { page, rect: r, mark };
      return;
    }
    default:
      throw new Error(`unknown mark kind: ${mark.kind}`);
  }
}

/**
 * Command. Adds the text box and arrow that point at the rectangle, in the free space below the last paragraph.
 */
function addCallout(ctx, flow) {
  const { F, helvetica } = ctx;
  const target = ctx.boxTarget;
  if (!target) throw new Error('no box mark was placed, so there is nothing to point at');
  if (target.page !== flow.page) throw new Error('the boxed phrase is not on the last page');
  const { width, size, pad, lineHeight, gapBelow } = CALLOUT;
  const lineCount = wrapLines(helvetica, target.mark.callout, size, width - pad * 2).length;
  const height = lineCount * size * lineHeight + pad * 2 + size * 0.3;
  const x1 = Math.max(flow.left, (target.rect[0] + target.rect[2]) / 2 - width / 2), yTop = target.rect[1] - gapBelow;
  if (yTop - height < flow.bottom) throw new Error('not enough room below the text for the callout');
  addFreeText(flow.page, { rect: [x1, yTop - height, x1 + width, yTop], text: target.mark.callout, font: helvetica, size, textColor: C.ink, fill: CALLOUT_FILL, border: PEN_CORAL, author: target.mark.author, id: `review-${ctx.nextId++}` });
  const tip = [(target.rect[0] + target.rect[2]) / 2, target.rect[1] - 2];
  addArrow(flow.page, { from: [tip[0] + 6, yTop], to: tip, color: PEN_CORAL, width: 1.6, contents: 'Arrow from the text box to the rectangle.', author: target.mark.author, id: `review-${ctx.nextId++}` });
}

/**
 * Command. Builds the manuscript and its markup.
 *
 * @returns {Promise<import('pdf-lib').PDFDocument>}
 */
export async function build() {
  const doc = await createDocument({
    title: `${ARTICLE.title} (draft 2)`, author: 'A. Strand', subject: ARTICLE.subtitle,
    keywords: ['draft', 'review', 'markup', 'annotations', 'sea ice'],
  });
  const F = await embedFonts(doc, FONT_KEYS);
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const ctx = { F, helvetica, nextId: 1, boxTarget: null };
  const flow = createFlow({
    doc, pageSize: PAGE_SIZE, margins: MARGINS,
    onNewPage: (f) => {
      drawHeader(f.page, F, f.pageIndex + 1);
      if (f.pageIndex === 0) f.y = drawTitleBlock(f.page, F);
    },
  });
  flow.newPage();
  for (const paragraph of ARTICLE.paragraphs) {
    const marks = (paragraph.marks ?? []).map((m) => ({ ...m, range: phraseRange(paragraph.text, m.phrase) }));
    flowParagraph(flow, paragraph.text, {
      font: F.serif, size: TEXT.size, leading: TEXT.leading, indent: TEXT.indent, justify: false, color: C.ink,
      onChunk: (chunk) => marks.forEach((m) => applyMark(ctx, m, chunk)),
    });
  }
  addCallout(ctx, flow);
  return doc;
}
