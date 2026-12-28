// report.pdf: an illustrated A4 field report with chapters, charts, a map, photographs, tables, outline and annotations.
import { rgb } from 'pdf-lib';
import {
  C, createDocument, embedFonts, drawText, drawLines, layoutParagraph, phraseBoxes, wrapWords, textWidth,
  rect, line, drawImageCover, drawPenguin,
} from './pdfkit.mjs';
import { barChart, lineChart, donutChart, shareBar, drawFieldMap } from './charts.mjs';
import { embedScene, fadeBottom } from './images.mjs';
import {
  makeAuroraScene, makeIcebergScene, makeSunsetScene, makeIceMacroScene, makeMarbleScene,
} from './scenes.mjs';
import { writeOutline, addHighlight, addStickyNote, addInternalLink } from './structure.mjs';
import {
  createFlow, flowParagraph, phraseRange, drawTable, tableHeight, layoutQuote, drawPullQuote, layoutCallout, drawCallout,
  layoutCaption, drawCaption, drawLeader,
} from './layout.mjs';
import { REPORT, FOREWORD, GLANCE, BODY, DATA, ANNOTATIONS } from './report-content.mjs';

export const META = {
  id: 'report',
  file: 'report.pdf',
  title: 'Antarctic Field Report',
  description: (pages) => `A ${pages}-page illustrated report with six chapters, charts, a map, photographs, tables, a nested outline, highlights and a sticky note.`,
};

const PAGE_SIZE = [595.28, 841.89]; // A4 in points
const MARGINS = { left: 60, right: 60, top: 78, bottom: 70 };
const BODY_STYLE = { size: 10, leading: 14.6 };
const INTRO_STYLE = { size: 12.5, leading: 18.5 };
const PARAGRAPH_GAP = 7;
const SECTION = { size: 15, before: 16, height: 24 };
const FLOAT_GAP = 12; // space above and below figures, tables and call-outs
const BANNER_HEIGHT = 215; // chapter-opener photo
const NIGHT_FADE = [0.25, 0.8]; // where a dark banner fades into navy (fractions of its height)
const BANNER_PIXEL_WIDTH = 1000;
const PHOTO_PIXEL_WIDTH = 1190; // full-bleed photographs: about 144 dpi
const COVER_PIXELS = [900, 1274];
const FOOTER_Y = 38;
const NOTE_X_OFFSET = 44; // sticky notes sit in the right margin, this far from the page edge
const MARK_COLOURS = { yellow: rgb(1, 0.93, 0.3), green: rgb(0.55, 0.9, 0.55) };
const NOTE_COLOUR = rgb(1, 0.84, 0.25);
// One banner per chapter. Bright scenes keep their sky and horizon and fade only over the water below it.
const CHAPTER_ART = [
  { name: 'aurora', make: makeAuroraScene, seed: 3, fade: NIGHT_FADE },
  { name: 'macro', make: makeIceMacroScene, seed: 2, fade: NIGHT_FADE },
  { name: 'berg', make: makeIcebergScene, seed: 7, fade: [0.56, 0.9] },
  { name: 'marble', make: makeMarbleScene, seed: 6, fade: NIGHT_FADE },
  { name: 'aurora', make: makeAuroraScene, seed: 11, fade: NIGHT_FADE },
  { name: 'sunset', make: makeSunsetScene, seed: 4, fade: [0.5, 0.86] },
];
const PHOTO_FIGURES = { iceberg: { make: makeIcebergScene, seed: 5 }, sunset: { make: makeSunsetScene, seed: 9 } };
const CENSUS_TICK = 15000; // axis step of the census chart; other values (the highlighted bar) print in full
const FONT_KEYS = ['serif', 'serifItalic', 'display', 'displayBlack', 'displayItalic', 'sans', 'sansMedium', 'sansSemi', 'sansBold'];
const DIET_COLOURS = [C.ocean, C.sky, C.teal, C.amber];
const ENERGY_COLOURS = [C.ocean, C.amber, C.slate, C.teal];

// ---------------------------------------------------------------- small pure helpers

/**
 * Pure function. Wraps a title into lines no wider than a limit.
 *
 * @param {(s: string) => number} measure
 * @param {string} text
 * @param {number} width
 * @returns {string[]}
 *
 * @example wrapTitle((s) => s.length, 'aa bb cc', 5) // ['aa bb', 'cc']
 */
function wrapTitle(measure, text, width) {
  return wrapWords(text, measure, () => width).map((l) => l.text);
}

/**
 * Pure function. Formats a temperature axis tick with a real minus sign.
 *
 * @example degrees(-10) // '−10°'
 */
const degrees = (v) => (v < 0 ? `\u2212${-v}°` : `${v}°`);

// ---------------------------------------------------------------- pages: cover, running parts

/**
 * Command. Draws the cover: marble art fading to navy, penguin emblem, title and subtitle.
 */
function drawCover(page, F, art) {
  const [w, h] = PAGE_SIZE;
  page.drawImage(art, { x: 0, y: 0, width: w, height: h });
  drawPenguin(page, { x: MARGINS.left, yTop: h - 58, height: 58, body: C.night, belly: C.white });
  drawText(page, REPORT.org.toUpperCase(), { x: MARGINS.left + 48, y: h - 84, font: F.sansBold, size: 8.5, color: C.white, tracking: 2.2 });
  drawText(page, `${REPORT.station.toUpperCase()}  ·  SEASON 14`, { x: MARGINS.left + 48, y: h - 98, font: F.sans, size: 7.5, color: C.glacier, tracking: 1.6 });
  rect(page, MARGINS.left, 262, 54, 4, C.coral);
  const titleLines = ['Antarctic', 'Field Report'];
  titleLines.forEach((t, i) => drawText(page, t, { x: MARGINS.left, y: 214 - i * 56, font: F.displayBlack, size: 52, color: C.white }));
  const sub = layoutParagraph(REPORT.subtitle, { font: F.displayItalic, size: 15, width: 380, leading: 21, justify: false });
  drawLines(page, sub, { x: MARGINS.left, y: 92, font: F.displayItalic, size: 15, color: C.glacier });
  drawText(page, REPORT.year, { x: w - MARGINS.right, y: 48, font: F.sansBold, size: 9, color: C.amber, align: 'right', tracking: 2 });
}

/**
 * Command. Draws the running header (title left, chapter right) and the footer (organisation left, page number right).
 *
 * @param {{number: number, chapterTitle?: string, header: boolean}} o
 */
function drawRunningParts(page, F, { number, chapterTitle, header }) {
  const [w, h] = PAGE_SIZE;
  const right = w - MARGINS.right;
  if (header) {
    drawText(page, 'ANTARCTIC FIELD REPORT  ' + REPORT.year, { x: MARGINS.left, y: h - 44, font: F.sansSemi, size: 6.8, color: C.muted, tracking: 1.4 });
    if (chapterTitle) drawText(page, chapterTitle, { x: right, y: h - 44, font: F.displayItalic, size: 9, color: C.slate, align: 'right' });
    line(page, MARGINS.left, h - 52, right, h - 52, C.rule, 0.5);
  }
  line(page, MARGINS.left, FOOTER_Y + 14, right, FOOTER_Y + 14, C.rule, 0.5);
  drawText(page, REPORT.org, { x: MARGINS.left, y: FOOTER_Y, font: F.sans, size: 7.5, color: C.muted });
  drawText(page, String(number), { x: right, y: FOOTER_Y, font: F.sansBold, size: 8.5, color: C.navy, align: 'right' });
}

// ---------------------------------------------------------------- body blocks

/**
 * Command. Draws the chapter-opener page furniture: banner photo, numeral, kicker and title. Sets flow.y below the title.
 */
function drawChapterOpener(ctx, block) {
  const { flow, F } = ctx;
  const page = flow.page, w = flow.pageWidth, h = flow.pageHeight;
  drawImageCover(page, ctx.banners[block.number - 1], { x: 0, y: h - BANNER_HEIGHT, w, h: BANNER_HEIGHT });
  const baseline = h - BANNER_HEIGHT + 30, NUMERAL_SIZE = 78, GAP = 18;
  const numeral = String(block.number);
  drawText(page, numeral, { x: flow.left, y: baseline, font: F.displayBlack, size: NUMERAL_SIZE, color: C.white });
  const x2 = flow.left + textWidth(F.displayBlack, numeral, NUMERAL_SIZE) + GAP;
  drawText(page, 'CHAPTER', { x: x2, y: baseline + 36, font: F.sansBold, size: 8.5, color: C.glacier, tracking: 2.6 });
  drawText(page, block.kicker, { x: x2, y: baseline + 10, font: F.displayItalic, size: 18, color: C.white });
  const TITLE_SIZE = 28, TITLE_LEADING = 34;
  const titleLines = wrapTitle((s) => F.display.widthOfTextAtSize(s, TITLE_SIZE), block.title, flow.width);
  let y = h - BANNER_HEIGHT - 44;
  titleLines.forEach((t, i) => drawText(page, t, { x: flow.left, y: y - i * TITLE_LEADING, font: F.display, size: TITLE_SIZE, color: C.navy }));
  y -= (titleLines.length - 1) * TITLE_LEADING + 18;
  rect(page, flow.left, y, 40, 3, C.coral);
  flow.y = y - 18;
}

/**
 * Pure function. Finds the annotations (from the content file) that belong to a paragraph.
 *
 * @param {{text: string, highlight?: {phrase: string, note: string}}} block
 * @returns {Array<{kind: string, colour: string, phrase: string, author: string, note: string, range: [number, number]}>}
 *
 * @example // marksFor({text: 'x'}) // []
 */
function marksFor(block) {
  const own = block.highlight ? [{ kind: 'highlight', colour: 'yellow', phrase: block.highlight.phrase, author: ANNOTATIONS.reviewer, note: block.highlight.note }] : [];
  const extra = ANNOTATIONS.extra.filter((m) => block.text.includes(m.phrase));
  return [...own, ...extra].map((m) => ({ ...m, range: phraseRange(block.text, m.phrase) }));
}

/**
 * Command. Places a body paragraph and attaches the highlights and sticky notes that belong to it.
 */
function placeParagraph(ctx, block) {
  const { flow, F } = ctx;
  const marks = marksFor(block);
  const notedAlready = new Set();
  flowParagraph(flow, block.text, {
    font: F.serif, size: BODY_STYLE.size, leading: BODY_STYLE.leading, color: C.ink, justify: true,
    onChunk: ({ page, lines, x, y }) => {
      for (const m of marks) {
        const boxes = phraseBoxes(lines, m.range[0], m.range[1], { x, y, font: F.serif, size: BODY_STYLE.size });
        if (!boxes.length) continue;
        const id = `report-${ctx.nextMarkId++}`;
        if (m.kind === 'highlight') {
          addHighlight(page, boxes, { size: BODY_STYLE.size, color: MARK_COLOURS[m.colour], contents: m.note, author: m.author, id });
        } else if (!notedAlready.has(m)) {
          notedAlready.add(m);
          addHighlight(page, boxes, { size: BODY_STYLE.size, color: MARK_COLOURS.yellow, contents: m.note, author: m.author, id: `${id}-hl` });
          addStickyNote(page, { x: flow.pageWidth - NOTE_X_OFFSET, y: boxes[0].y - 8, color: NOTE_COLOUR, ink: C.slate, contents: m.note, author: m.author, id });
        }
      }
    },
  });
  flow.y -= PARAGRAPH_GAP;
}

/**
 * Command. Places a section heading, keeping it together with the first lines of text, and records its outline entry.
 */
function placeSection(ctx, block) {
  const { flow, F } = ctx;
  flow.ensure(SECTION.before + SECTION.height + 3 * BODY_STYLE.leading);
  if (flow.y !== flow.top) flow.y -= SECTION.before;
  drawText(flow.page, block.title, { x: flow.left, y: flow.y - SECTION.size, font: F.display, size: SECTION.size, color: C.navy });
  ctx.currentChapter.children.push({ title: block.title, pageIndex: flow.pageIndex, top: flow.y + 4 });
  flow.y -= SECTION.height;
}

/**
 * Command. Places a chapter: forces pending floats out, starts a new page with the opener, then the intro paragraph.
 */
function placeChapter(ctx, block) {
  const { flow, F } = ctx;
  flushFloats(ctx, true);
  ctx.openChapter = block;
  flow.newPage({ opener: true });
  ctx.currentChapter = { title: `${block.number}. ${block.title}`, pageIndex: flow.pageIndex, top: flow.pageHeight, children: [] };
  ctx.chapters.push(ctx.currentChapter);
  drawChapterOpener(ctx, block);
  flowParagraph(flow, block.intro, { font: F.serifItalic, size: INTRO_STYLE.size, leading: INTRO_STYLE.leading, color: C.slate, justify: false });
  flow.y -= PARAGRAPH_GAP * 2;
}

/**
 * Command. Places a pull quote, keeping it on one page.
 */
function placeQuote(ctx, block) {
  const { flow, F } = ctx;
  const layout = layoutQuote(F, block, flow.width);
  flow.ensure(layout.height + FLOAT_GAP * 2);
  flow.y -= FLOAT_GAP;
  drawPullQuote(flow.page, F, { x: flow.left, yTop: flow.y, w: flow.width, quote: block, layout });
  flow.y -= layout.height + FLOAT_GAP;
}

/**
 * Command. Places a row of big-number statistics.
 */
function placeStats(ctx, block) {
  const { flow, F } = ctx;
  const HEIGHT = 62;
  flow.ensure(HEIGHT + FLOAT_GAP);
  const page = flow.page, top = flow.y - 4;
  line(page, flow.left, top, flow.left + flow.width, top, C.navy, 1.2);
  const colW = flow.width / block.items.length;
  block.items.forEach((it, i) => {
    const x = flow.left + colW * i;
    drawText(page, it.value, { x, y: top - 34, font: F.displayBlack, size: 28, color: C.navy });
    drawText(page, it.label.toUpperCase(), { x, y: top - 50, font: F.sansSemi, size: 7, color: C.muted, tracking: 1 });
  });
  flow.y -= HEIGHT + FLOAT_GAP - 2;
}

/**
 * Command. Places the numbered recommendations.
 */
function placeList(ctx, block) {
  const { flow, F } = ctx;
  const INDENT = 28, LEADING = BODY_STYLE.leading, BADGE = 9;
  block.items.forEach((text, i) => {
    const lines = layoutParagraph(text, { font: F.serif, size: BODY_STYLE.size, width: flow.width - INDENT, leading: LEADING, justify: false });
    flow.ensure(lines.length * LEADING + PARAGRAPH_GAP);
    const page = flow.page, top = flow.y;
    page.drawCircle({ x: flow.left + BADGE, y: top - 7.5, size: BADGE, color: C.ocean });
    drawText(page, String(i + 1), { x: flow.left + BADGE, y: top - 10.8, font: F.sansBold, size: 9, color: C.white, align: 'center' });
    drawLines(page, lines, { x: flow.left + INDENT, y: top - LEADING * 0.72, font: F.serif, size: BODY_STYLE.size, color: C.ink });
    flow.y -= lines.length * LEADING + PARAGRAPH_GAP;
  });
}

// ---------------------------------------------------------------- floats: figures, tables, call-outs

/**
 * Command. Draws the artwork of a figure block at the given box.
 *
 * @param {{fig: string}} block
 * @param {{x: number, yTop: number, w: number, h: number}} box
 */
function drawFigureArt(ctx, block, box) {
  const { flow, F } = ctx;
  const page = flow.page;
  const { x, yTop, w, h } = box;
  switch (block.fig) {
    case 'map':
      return drawFieldMap(page, F, box);
    case 'census':
      return barChart(page, F, {
        ...box, labels: DATA.census.years, series: [{ name: 'Breeding pairs', color: C.ocean, values: DATA.census.pairs }],
        max: CENSUS_TICK * 3, step: CENSUS_TICK, format: (v) => (v % CENSUS_TICK ? v.toLocaleString('en-US') : v === 0 ? '0' : `${v / 1000}k`), highlight: DATA.census.years.length - 1, title: 'Breeding pairs at Cape Marrow',
      });
    case 'foraging':
      return lineChart(page, F, {
        ...box, labels: DATA.foraging.weeks, left: { min: 0, max: 80, step: 20, format: (v) => `${v} km` }, right: { min: 0, max: 48, step: 12, format: (v) => `${v} h` },
        series: [{ name: 'Distance to ice edge (km)', color: C.ocean, values: DATA.foraging.iceEdgeKm, area: true }, { name: 'Trip duration (hours)', color: C.coral, values: DATA.foraging.tripHours, axis: 'right' }],
        title: 'Foraging trips, week by week',
      });
    case 'diet': {
      const R = 54;
      return donutChart(page, F, {
        cx: x + R + 24, cy: yTop - h / 2, r: R, thickness: 20, centerValue: '214', centerLabel: 'SAMPLES', legendX: x + 2 * R + 80,
        data: DATA.diet.map((d, i) => ({ ...d, color: DIET_COLOURS[i] })),
      });
    }
    case 'temperature':
      return lineChart(page, F, {
        ...box, labels: DATA.temperature.months, left: { min: -30, max: 10, step: 10, format: degrees },
        series: [{ name: 'Monthly mean', color: C.coral, values: DATA.temperature.mean }, { name: '1991 to 2020 average', color: C.slate, values: DATA.temperature.normal, dash: true }],
        band: { lo: DATA.temperature.min, hi: DATA.temperature.max, color: C.sky, name: 'Daily range' }, title: 'Air temperature at the station mast',
      });
    case 'energy':
      return shareBar(page, F, { x, yTop, w, data: DATA.energy.map((d, i) => ({ ...d, color: ENERGY_COLOURS[i] })), title: 'Station energy supply, season 14' });
    case 'iceberg':
    case 'sunset':
      return drawImageCover(page, ctx.photos[block.fig], { x: 0, y: yTop - h, w: flow.pageWidth, h });
    default:
      throw new Error(`unknown figure: ${block.fig}`);
  }
}

/**
 * Query. Measures a float block and prepares what drawFloat needs. Numbering happens when a float is placed, not here.
 *
 * @returns {{height: number}}
 */
function measureFloat(ctx, block) {
  const { F, flow } = ctx;
  if (block.kind === 'figure') {
    const caption = layoutCaption(F, 'Figure 00', block.caption, flow.width);
    return { height: FLOAT_GAP + block.height + 8 + caption.height + FLOAT_GAP };
  }
  if (block.kind === 'table') {
    const caption = layoutCaption(F, 'Table 0', block.caption, flow.width);
    return { height: FLOAT_GAP + caption.height + 6 + tableHeight(block.rows, block.total) + FLOAT_GAP };
  }
  return { height: FLOAT_GAP + layoutCallout(F, block, flow.width).height + FLOAT_GAP };
}

/**
 * Command. Draws a float block at the current flow position and advances the flow.
 */
function drawFloat(ctx, block) {
  const { F, flow } = ctx;
  const page = flow.page;
  flow.y -= FLOAT_GAP;
  if (block.kind === 'figure') {
    const label = `Figure ${++ctx.figureNumber}`;
    const caption = layoutCaption(F, label, block.caption, flow.width);
    drawFigureArt(ctx, block, { x: flow.left, yTop: flow.y, w: flow.width, h: block.height });
    flow.y -= block.height + 8;
    drawCaption(page, F, { x: flow.left, yTop: flow.y, label, layout: caption });
    flow.y -= caption.height;
  } else if (block.kind === 'table') {
    const label = `Table ${++ctx.tableNumber}`;
    const caption = layoutCaption(F, label, block.caption, flow.width);
    drawCaption(page, F, { x: flow.left, yTop: flow.y, label, layout: caption });
    flow.y -= caption.height + 6;
    flow.y = drawTable(page, F, { x: flow.left, yTop: flow.y, w: flow.width, columns: block.columns, rows: block.rows, total: block.total });
  } else {
    flow.y -= drawCallout(page, F, { x: flow.left, yTop: flow.y, w: flow.width, callout: block });
  }
  flow.y -= FLOAT_GAP;
}

/**
 * Command. Places a float if it fits on the current page, otherwise queues it for the next page.
 */
function placeFloat(ctx, block) {
  if (ctx.pending.length === 0 && ctx.flow.room() >= measureFloat(ctx, block).height) drawFloat(ctx, block);
  else ctx.pending.push(block);
}

/**
 * Command. Draws queued floats that fit on the current page, in order. With force, opens new pages until the queue is empty.
 */
function flushFloats(ctx, force = false) {
  const { flow } = ctx;
  const drawFitting = () => {
    while (ctx.pending.length && flow.room() >= measureFloat(ctx, ctx.pending[0]).height) drawFloat(ctx, ctx.pending.shift());
  };
  drawFitting();
  while (force && ctx.pending.length) {
    const before = ctx.pending.length;
    flow.newPage(); // onNewPage already draws what fits
    if (ctx.pending.length === before) throw new Error('a queued figure is taller than a page');
  }
}

// ---------------------------------------------------------------- contents page

/**
 * Command. Draws the contents page: chapters and sections with dotted leaders and links, key numbers and the foreword.
 */
function drawContents(ctx, page) {
  const { F, doc } = ctx;
  const left = MARGINS.left, right = PAGE_SIZE[0] - MARGINS.right, h = PAGE_SIZE[1];
  drawText(page, 'Contents', { x: left, y: h - 112, font: F.displayBlack, size: 32, color: C.navy });
  rect(page, left, h - 126, 40, 3, C.coral);
  const pages = doc.getPages();
  let y = h - 158;
  const row = (text, { x, font, size, color, step, pageIndex, top }) => {
    drawText(page, text, { x, y, font, size, color });
    const label = String(pageIndex + 1);
    drawText(page, label, { x: right, y, font: F.sansSemi, size: 9, color: C.navy, align: 'right' });
    drawLeader(page, x + textWidth(font, text, size) + 6, right - textWidth(F.sansSemi, label, 9) - 6, y + 2);
    addInternalLink(page, [left, y - 4, right, y + size + 2], pages[pageIndex], top);
    y -= step;
  };
  const NUMBER_INDENT = 34;
  for (const ch of ctx.chapters) {
    const [num, ...rest] = ch.title.split('. ');
    drawText(page, num.padStart(2, '0'), { x: left, y, font: F.displayBlack, size: 13, color: C.coral });
    row(rest.join('. '), { x: left + NUMBER_INDENT, font: F.display, size: 13, color: C.navy, step: 18, pageIndex: ch.pageIndex, top: ch.top });
    for (const s of ch.children) row(s.title, { x: left + NUMBER_INDENT, font: F.serif, size: 9.5, color: C.slate, step: 14, pageIndex: s.pageIndex, top: s.top });
    y -= 8;
  }
  // key numbers
  y -= 6;
  line(page, left, y + 8, right, y + 8, C.navy, 1.2);
  const colW = (right - left) / GLANCE.length;
  GLANCE.forEach((g, i) => {
    drawText(page, g.value, { x: left + colW * i, y: y - 20, font: F.displayBlack, size: 21, color: C.navy });
    drawText(page, g.label.toUpperCase(), { x: left + colW * i, y: y - 33, font: F.sansSemi, size: 6.5, color: C.muted, tracking: 0.8 });
  });
  y -= 62;
  drawText(page, 'Foreword', { x: left, y, font: F.display, size: 13, color: C.navy });
  const lines = layoutParagraph(FOREWORD, { font: F.serif, size: 9.5, width: right - left, leading: 13.6, justify: true });
  drawLines(page, lines, { x: left, y: y - 17, font: F.serif, size: 9.5, color: C.ink });
  const last = y - 17 - (lines.length - 1) * 13.6;
  if (last < MARGINS.bottom + 6) throw new Error(`contents page overflows: last baseline ${last.toFixed(1)}`);
}

// ---------------------------------------------------------------- build

/**
 * Command. Builds the report: cover, contents, six chapters with running headers, outline and annotations.
 *
 * @returns {Promise<import('pdf-lib').PDFDocument>}
 */
export async function build() {
  const doc = await createDocument({
    title: REPORT.title, author: REPORT.org, subject: REPORT.subtitle,
    keywords: ['Antarctica', 'Adélie penguin', 'sea ice', 'field report', 'census', 'climate'],
  });
  const F = await embedFonts(doc, FONT_KEYS);

  const bannerHeightPx = Math.round((BANNER_PIXEL_WIDTH * BANNER_HEIGHT) / PAGE_SIZE[0]);
  const banners = [];
  for (const art of CHAPTER_ART) {
    banners.push(await embedScene(doc, `report-banner-${art.name}`, art.make, { width: BANNER_PIXEL_WIDTH, height: bannerHeightPx, seed: art.seed, wrap: fadeBottom('#0b1f3a', ...art.fade) }));
  }
  const photos = {};
  for (const block of BODY.filter((b) => b.kind === 'figure' && b.fig in PHOTO_FIGURES)) {
    const spec = PHOTO_FIGURES[block.fig];
    photos[block.fig] = await embedScene(doc, `report-photo-${block.fig}`, spec.make, { width: PHOTO_PIXEL_WIDTH, height: Math.round((PHOTO_PIXEL_WIDTH * block.height) / PAGE_SIZE[0]), seed: spec.seed });
  }
  const coverArt = await embedScene(doc, 'report-cover-marble', makeMarbleScene, { width: COVER_PIXELS[0], height: COVER_PIXELS[1], seed: 4, wrap: fadeBottom('#071427', 0.5, 0.84) });

  drawCover(doc.addPage(PAGE_SIZE), F, coverArt);
  const contentsPage = doc.addPage(PAGE_SIZE);
  drawRunningParts(contentsPage, F, { number: 2, chapterTitle: 'Contents', header: true });

  const ctx = { doc, F, banners, photos, pending: [], chapters: [], currentChapter: null, figureNumber: 0, tableNumber: 0, nextMarkId: 1, flow: null };
  ctx.flow = createFlow({
    doc, pageSize: PAGE_SIZE, margins: MARGINS,
    onNewPage: (flow, options) => {
      drawRunningParts(flow.page, F, { number: flow.pageIndex + 1, chapterTitle: ctx.currentChapter?.title.replace(/^\d+\. /, ''), header: !options.opener });
      if (!options.opener) flushFloats(ctx);
    },
  });

  for (const block of BODY) {
    switch (block.kind) {
      case 'chapter': placeChapter(ctx, block); break;
      case 'section': placeSection(ctx, block); break;
      case 'p': placeParagraph(ctx, block); break;
      case 'quote': placeQuote(ctx, block); break;
      case 'stats': placeStats(ctx, block); break;
      case 'list': placeList(ctx, block); break;
      case 'figure': case 'table': case 'callout': placeFloat(ctx, block); break;
      default: throw new Error(`unknown block kind: ${block.kind}`);
    }
    flushFloats(ctx);
  }
  flushFloats(ctx, true);

  drawContents(ctx, contentsPage);
  writeOutline(doc, [
    { title: 'Cover', pageIndex: 0 },
    { title: 'Contents and foreword', pageIndex: 1 },
    ...ctx.chapters,
  ]);
  return doc;
}
