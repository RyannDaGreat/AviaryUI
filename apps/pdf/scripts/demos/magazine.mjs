// magazine.pdf: FIRN, a fictional quarterly. Cover, contents, full-bleed opener, columns with a drop cap, sidebar, pull quote, table, back page.
import {
  C, createDocument, embedFonts, drawText, drawLines, layoutParagraph, wrapWords, rect, line, roundedRect,
  drawImageCover, drawPenguin,
} from './pdfkit.mjs';
import { embedScene, fadeBottom, dimAll } from './images.mjs';
import { makeAuroraScene, makeIcebergScene, makeSunsetScene, makeIceMacroScene, makeMarbleScene } from './scenes.mjs';
import { writeOutline, addInternalLink } from './structure.mjs';
import { flowColumns, drawPullQuote, layoutQuote, drawTable, layoutCaption, drawCaption } from './layout.mjs';
import { MAGAZINE, COVER_LINES, CONTENTS, EDITORS_LETTER, CONTRIBUTORS, FEATURE, SNOW, BACK } from './magazine-content.mjs';

export const META = {
  id: 'magazine',
  file: 'magazine.pdf',
  title: 'FIRN magazine, winter issue',
  description: (pages) => `A ${pages}-page magazine with a cover, large photographs, a full-bleed opener, three-column text with a drop cap, a sidebar, a pull quote, a table and a clickable contents page.`,
};

const PAGE_SIZE = [612, 792]; // US Letter
const MARGIN = 44;
const GUTTER = 16;
const COLUMNS = 3;
const COL_W = (PAGE_SIZE[0] - MARGIN * 2 - GUTTER * (COLUMNS - 1)) / COLUMNS;
const MEASURE = PAGE_SIZE[0] - MARGIN * 2; // full text width
const BODY = { size: 9, leading: 13.2, indent: 10 };
const BOTTOM = 56; // lowest point of body content
const DROP_CAP = { lines: 3, capHeightRatio: 0.7, gap: 5 }; // Playfair cap height is about 0.7 em
const FONT_KEYS = ['display', 'displayBlack', 'displayItalic', 'serif', 'serifItalic', 'sans', 'sansMedium', 'sansSemi', 'sansBold'];
const ART_PIXELS_PER_POINT = 1.5; // 108 dpi for full-page art keeps render time and file size in check
const NIGHT = '#02050f', NAVY = '#0b1f3a', DUSK = '#101733';

/**
 * Pure function. X of a column of the three-column grid.
 *
 * @param {number} i - Zero-based column
 * @returns {number}
 *
 * @example colX(0) // 44
 */
const colX = (i) => MARGIN + i * (COL_W + GUTTER);

/**
 * Pure function. Sizes a drop cap so its top lines up with the first line's cap height and its base with the last
 * line it spans, and returns the per-line inset that keeps the body text clear of it.
 *
 * @param {{widthOfTextAtSize: Function}} font - The drop cap font
 * @param {string} letter
 * @param {{size: number, leading: number}} body - Body text size and leading
 * @returns {{capSize: number, insets: (lineIndex: number) => number, drop: number}} drop is how far below the first baseline the cap sits
 *
 * @example dropCap({widthOfTextAtSize: () => 30}, 'T', {size: 9, leading: 13}).drop // 26
 */
export function dropCap(font, letter, { size, leading }) {
  const { lines, capHeightRatio, gap } = DROP_CAP;
  const drop = (lines - 1) * leading;
  const capSize = (drop + size * capHeightRatio) / capHeightRatio;
  const inset = font.widthOfTextAtSize(letter, capSize) + gap;
  return { capSize, drop, insets: (i) => (i < lines ? inset : 0) };
}

/**
 * Command. Draws a small running header: magazine name and section left, page number right.
 */
function drawFolio(page, F, number, section) {
  const y = PAGE_SIZE[1] - 34;
  drawText(page, MAGAZINE.name, { x: MARGIN, y, font: F.displayBlack, size: 10, color: C.navy, tracking: 2 });
  drawText(page, section.toUpperCase(), { x: MARGIN + 46, y: y + 0.5, font: F.sansSemi, size: 6.8, color: C.muted, tracking: 1.4 });
  drawText(page, String(number), { x: PAGE_SIZE[0] - MARGIN, y, font: F.sansBold, size: 8, color: C.navy, align: 'right' });
  line(page, MARGIN, y - 9, PAGE_SIZE[0] - MARGIN, y - 9, C.rule, 0.5);
}

/**
 * Command. Draws centred lines of wrapped text.
 *
 * @returns {number} y of the baseline after the last line
 */
function drawCentered(page, text, { x, y, width, font, size, leading, color }) {
  const lines = wrapWords(text, (s) => font.widthOfTextAtSize(s, size), () => width).map((l) => l.text);
  lines.forEach((t, i) => drawText(page, t, { x, y: y - i * leading, font, size, color, align: 'center' }));
  return y - lines.length * leading;
}

// ---------------------------------------------------------------- pages

/**
 * Command. Page 1: the cover.
 */
function buildCover(doc, F, art) {
  const page = doc.addPage(PAGE_SIZE);
  const [w, h] = PAGE_SIZE;
  page.drawImage(art, { x: 0, y: 0, width: w, height: h });
  drawText(page, MAGAZINE.issue.toUpperCase(), { x: w / 2, y: h - 38, font: F.sansSemi, size: 8, color: C.glacier, align: 'center', tracking: 2.6 });
  drawText(page, MAGAZINE.name, { x: w / 2 + 5, y: h - 196, font: F.displayBlack, size: 176, color: C.white, align: 'center', tracking: 10 });
  drawCentered(page, MAGAZINE.tagline, { x: w / 2, y: h - 232, width: 420, font: F.displayItalic, size: 13, leading: 18, color: C.glacier });
  let y = 208;
  for (const cl of COVER_LINES) {
    drawText(page, cl.kicker, { x: MARGIN, y, font: F.sansBold, size: 7.5, color: C.amber, tracking: 2.2 });
    drawText(page, cl.title, { x: MARGIN, y: y - 26, font: F.displayBlack, size: 27, color: C.white });
    drawText(page, cl.deck, { x: MARGIN, y: y - 43, font: F.serif, size: 10.5, color: C.glacier });
    y -= 68;
  }
  drawPenguin(page, { x: w - MARGIN - 40, yTop: 112, height: 58, body: C.glacier, belly: C.white });
}

/**
 * Command. Page 2: contents with clickable rows, the editors' letter, and a tall photograph.
 *
 * @param {import('pdf-lib').PDFPage} page - The (empty) page to draw on
 * @param {Record<number, import('pdf-lib').PDFPage>} targets - Page number to the page its row links to
 */
function buildContents(page, F, art, targets) {
  const [w, h] = PAGE_SIZE;
  const STRIP_X = 340; // the photograph fills everything right of this x
  drawImageCover(page, art, { x: STRIP_X, y: 0, w: w - STRIP_X, h });
  const colW = STRIP_X - MARGIN - 28;
  drawText(page, MAGAZINE.name, { x: MARGIN, y: h - 34, font: F.displayBlack, size: 10, color: C.navy, tracking: 2 });
  drawText(page, 'Inside', { x: MARGIN, y: h - 104, font: F.displayBlack, size: 58, color: C.navy });
  rect(page, MARGIN, h - 120, 44, 4, C.coral);
  let y = h - 158;
  const NUMBER_WIDTH = 46, DECK = { size: 9, leading: 12.5 };
  for (const entry of CONTENTS) {
    const deck = layoutParagraph(entry.deck, { font: F.serif, size: DECK.size, width: colW - NUMBER_WIDTH, leading: DECK.leading, justify: false });
    const rowH = 24 + deck.length * DECK.leading;
    drawText(page, String(entry.page).padStart(2, '0'), { x: MARGIN, y: y - 18, font: F.displayBlack, size: 24, color: C.coral });
    drawText(page, entry.title, { x: MARGIN + NUMBER_WIDTH, y: y - 14, font: F.display, size: 16, color: C.navy });
    drawLines(page, deck, { x: MARGIN + NUMBER_WIDTH, y: y - 28, font: F.serif, size: DECK.size, color: C.slate });
    addInternalLink(page, [MARGIN, y - rowH + 8, MARGIN + colW, y + 2], targets[entry.page]);
    y -= rowH + 12;
  }
  line(page, MARGIN, y + 2, MARGIN + colW, y + 2, C.rule, 0.8);
  y -= 22;
  drawText(page, EDITORS_LETTER.heading, { x: MARGIN, y, font: F.display, size: 14, color: C.navy });
  y -= 18;
  const lines = layoutParagraph(EDITORS_LETTER.paragraphs.join(' '), { font: F.serif, size: BODY.size, width: colW, leading: BODY.leading, justify: true });
  drawLines(page, lines, { x: MARGIN, y, font: F.serif, size: BODY.size, color: C.ink });
  y -= lines.length * BODY.leading;
  drawText(page, `\u2014 ${EDITORS_LETTER.signature}`, { x: MARGIN, y, font: F.serifItalic, size: BODY.size, color: C.slate });
  y -= 34;
  line(page, MARGIN, y + 14, MARGIN + colW, y + 14, C.rule, 0.8);
  drawText(page, 'In this issue', { x: MARGIN, y: y - 6, font: F.display, size: 14, color: C.navy });
  y -= 26;
  for (const person of CONTRIBUTORS) {
    drawText(page, person.name, { x: MARGIN, y: y - 8, font: F.sansSemi, size: 8.5, color: C.ink });
    const bio = layoutParagraph(person.bio, { font: F.serif, size: 8.5, width: colW, leading: 12, justify: false });
    drawLines(page, bio, { x: MARGIN, y: y - 21, font: F.serif, size: 8.5, color: C.slate });
    y -= 21 + bio.length * 12 + 6;
  }
  if (y < BOTTOM) throw new Error(`contents page overflows: last baseline ${y.toFixed(1)}`);
}

/**
 * Command. Page 3: full-bleed photograph with very large display type.
 */
function buildOpener(doc, F, art) {
  const page = doc.addPage(PAGE_SIZE);
  const [w, h] = PAGE_SIZE;
  page.drawImage(art, { x: 0, y: 0, width: w, height: h });
  drawText(page, FEATURE.kicker, { x: MARGIN, y: h - 56, font: F.sansBold, size: 8.5, color: C.amber, tracking: 3 });
  const deck = layoutParagraph(FEATURE.deck, { font: F.displayItalic, size: 17, width: 400, leading: 24, justify: false });
  drawLines(page, deck, { x: MARGIN, y: h - 84, font: F.displayItalic, size: 17, color: C.white });
  const TITLE = { size: 118, leading: 118, firstBaseline: 350 };
  FEATURE.title.split(' ').forEach((word, i) => drawText(page, word, { x: MARGIN - 4, y: TITLE.firstBaseline - i * TITLE.leading, font: F.displayBlack, size: TITLE.size, color: C.white }));
  rect(page, MARGIN, 66, 54, 4, C.coral);
  drawText(page, FEATURE.byline.toUpperCase(), { x: MARGIN, y: 46, font: F.sansSemi, size: 8, color: C.glacier, tracking: 2 });
}

/**
 * Command. Page 4: photograph, drop cap, three columns, pull quote across the last two.
 *
 * @returns {number} lines of unused column space
 */
function buildFeatureOne(doc, F, photo) {
  const page = doc.addPage(PAGE_SIZE);
  drawFolio(page, F, 4, 'Feature');
  const PHOTO = { top: PAGE_SIZE[1] - 62, h: 225 };
  drawImageCover(page, photo, { x: MARGIN, y: PHOTO.top - PHOTO.h, w: MEASURE, h: PHOTO.h });
  const caption = layoutCaption(F, '', FEATURE.captions.aurora, MEASURE);
  drawCaption(page, F, { x: MARGIN, yTop: PHOTO.top - PHOTO.h - 6, label: '', layout: caption });
  const top = PHOTO.top - PHOTO.h - 6 - caption.height - 14;
  const quote = layoutQuote(F, FEATURE.quote, COL_W * 2 + GUTTER);
  const full = top - BOTTOM, short = full - quote.height - 14;
  const boxes = [
    { x: colX(0), yTop: top, w: COL_W, h: full },
    { x: colX(1), yTop: top, w: COL_W, h: short },
    { x: colX(2), yTop: top, w: COL_W, h: short },
  ];
  drawPullQuote(page, F, { x: colX(1), yTop: BOTTOM + quote.height, w: COL_W * 2 + GUTTER, quote: FEATURE.quote, layout: quote });
  const [first, ...rest] = FEATURE.firstPage;
  const cap = dropCap(F.displayBlack, first[0], BODY);
  const result = flowColumns(page, boxes, [{ text: first.slice(1), insets: cap.insets, indent: 0 }, ...rest], { font: F.serif, size: BODY.size, leading: BODY.leading, indent: BODY.indent });
  const start = result.placements[0];
  drawText(page, first[0], { x: colX(0), y: start.y - cap.drop, font: F.displayBlack, size: cap.capSize, color: C.coral });
  return result.spareLines;
}

/**
 * Command. Page 5: full-bleed photograph, two text columns and a "Hut notes" sidebar.
 *
 * @returns {{spareLines: number, sidebarTop: number}}
 */
function buildFeatureTwo(doc, F, photo) {
  const page = doc.addPage(PAGE_SIZE);
  const [w, h] = PAGE_SIZE;
  const PHOTO_H = 262;
  drawImageCover(page, photo, { x: 0, y: h - PHOTO_H, w, h: PHOTO_H });
  drawText(page, String(5), { x: w - MARGIN, y: h - 34, font: F.sansBold, size: 8, color: C.white, align: 'right' });
  drawText(page, MAGAZINE.name, { x: MARGIN, y: h - 34, font: F.displayBlack, size: 10, color: C.white, tracking: 2 });
  const caption = layoutCaption(F, '', FEATURE.captions.iceberg, MEASURE);
  drawCaption(page, F, { x: MARGIN, yTop: h - PHOTO_H - 8, label: '', layout: caption });
  const top = h - PHOTO_H - 8 - caption.height - 16;
  const boxes = [0, 1].map((i) => ({ x: colX(i), yTop: top, w: COL_W, h: top - BOTTOM }));
  const result = flowColumns(page, boxes, FEATURE.secondPage.map((text, i) => ({ text, indent: i === 0 ? 0 : BODY.indent })), { font: F.serif, size: BODY.size, leading: BODY.leading, indent: BODY.indent });
  drawSidebar(page, F, { x: colX(2), yTop: top, w: COL_W, h: top - BOTTOM });
  return { spareLines: result.spareLines, sidebarTop: top };
}

/**
 * Command. Draws the navy "Hut notes" sidebar: a heading, label and value pairs, and a penguin at the foot.
 */
function drawSidebar(page, F, { x, yTop, w, h }) {
  const PAD = 14, VALUE = { size: 9, leading: 12 };
  roundedRect(page, x, yTop - h, w, h, 4, C.navy);
  drawText(page, FEATURE.sidebar.title, { x: x + PAD, y: yTop - 30, font: F.displayBlack, size: 21, color: C.white });
  rect(page, x + PAD, yTop - 40, 30, 3, C.coral);
  let y = yTop - 58;
  for (const [label, value] of FEATURE.sidebar.items) {
    drawText(page, label.toUpperCase(), { x: x + PAD, y, font: F.sansBold, size: 6.6, color: C.amber, tracking: 1.3 });
    const lines = layoutParagraph(value, { font: F.serif, size: VALUE.size, width: w - PAD * 2, leading: VALUE.leading, justify: false });
    drawLines(page, lines, { x: x + PAD, y: y - 13, font: F.serif, size: VALUE.size, color: C.mist });
    y -= 13 + lines.length * VALUE.leading + 9;
  }
  if (y < yTop - h + 56) throw new Error('sidebar overflows its box');
  drawPenguin(page, { x: x + w - PAD - 30, yTop: yTop - h + 52, height: 40, body: C.glacier, belly: C.white });
}

/**
 * Command. Page 6: banner, two wide columns, three numbers and a table.
 *
 * @returns {{spare: number, tableTop: number}}
 */
function buildSnow(doc, F, art) {
  const page = doc.addPage(PAGE_SIZE);
  const [w, h] = PAGE_SIZE;
  const BANNER_H = 190;
  page.drawImage(art, { x: 0, y: h - BANNER_H, width: w, height: BANNER_H });
  drawText(page, SNOW.kicker, { x: MARGIN, y: h - 112, font: F.sansBold, size: 8, color: C.amber, tracking: 2.6 });
  drawText(page, SNOW.title, { x: MARGIN, y: h - 152, font: F.displayBlack, size: 48, color: C.white });
  drawText(page, SNOW.deck, { x: MARGIN, y: h - 174, font: F.displayItalic, size: 12.5, color: C.glacier });
  drawText(page, String(6), { x: w - MARGIN, y: h - 34, font: F.sansBold, size: 8, color: C.white, align: 'right' });
  drawText(page, MAGAZINE.name, { x: MARGIN, y: h - 34, font: F.displayBlack, size: 10, color: C.white, tracking: 2 });
  const wide = (MEASURE - 24) / 2;
  const top = h - BANNER_H - 26, LINES = 22;
  const SNOW_BODY = { size: 10, leading: 14 };
  const boxes = [0, 1].map((i) => ({ x: MARGIN + i * (wide + 24), yTop: top, w: wide, h: LINES * SNOW_BODY.leading }));
  const result = flowColumns(page, boxes, SNOW.paragraphs.map((text, i) => ({ text, indent: i === 0 ? 0 : BODY.indent })), { font: F.serif, size: SNOW_BODY.size, leading: SNOW_BODY.leading, indent: BODY.indent });
  let y = top - LINES * SNOW_BODY.leading - 22;
  line(page, MARGIN, y + 8, w - MARGIN, y + 8, C.navy, 1.2);
  const colW = MEASURE / SNOW.stats.length;
  SNOW.stats.forEach((s, i) => {
    drawText(page, s.value, { x: MARGIN + colW * i, y: y - 24, font: F.displayBlack, size: 30, color: C.navy });
    drawText(page, s.label.toUpperCase(), { x: MARGIN + colW * i, y: y - 38, font: F.sansSemi, size: 6.6, color: C.muted, tracking: 0.9 });
  });
  y -= 62;
  const caption = layoutCaption(F, 'Table 1', SNOW.table.caption, MEASURE);
  drawCaption(page, F, { x: MARGIN, yTop: y, label: 'Table 1', layout: caption });
  y -= caption.height + 6;
  const bottom = drawTable(page, F, { x: MARGIN, yTop: y, w: MEASURE, columns: SNOW.table.columns, rows: SNOW.table.rows });
  if (bottom < BOTTOM - 10) throw new Error(`table runs past the bottom margin: ${bottom.toFixed(1)}`);
  return { spare: result.spareLines, tableTop: y };
}

/**
 * Command. Page 7: back page with art, a teaser for the next issue, a subscribe box and a colophon.
 */
function buildBack(doc, F, art) {
  const page = doc.addPage(PAGE_SIZE);
  const [w, h] = PAGE_SIZE;
  page.drawImage(art, { x: 0, y: 0, width: w, height: h });
  drawPenguin(page, { x: w / 2 - 28, yTop: h - 90, height: 84, body: C.glacier, belly: C.white });
  drawText(page, BACK.kicker, { x: w / 2, y: h - 236, font: F.sansBold, size: 8.5, color: C.amber, align: 'center', tracking: 3 });
  drawText(page, 'The Quiet', { x: w / 2, y: h - 300, font: F.displayBlack, size: 62, color: C.white, align: 'center' });
  drawText(page, 'Season', { x: w / 2, y: h - 362, font: F.displayBlack, size: 62, color: C.white, align: 'center' });
  drawCentered(page, BACK.deck, { x: w / 2, y: h - 398, width: 340, font: F.displayItalic, size: 14, leading: 20, color: C.glacier });
  const BOX = { w: 360, h: 112, y: 150 };
  const bx = (w - BOX.w) / 2;
  roundedRect(page, bx, BOX.y, BOX.w, BOX.h, 6, C.white);
  drawText(page, BACK.subscribe.title, { x: w / 2, y: BOX.y + BOX.h - 34, font: F.display, size: 20, color: C.navy, align: 'center' });
  drawCentered(page, BACK.subscribe.text, { x: w / 2, y: BOX.y + BOX.h - 56, width: BOX.w - 40, font: F.serif, size: 10.5, leading: 14, color: C.slate });
  drawText(page, BACK.subscribe.address, { x: w / 2, y: BOX.y + 18, font: F.sansBold, size: 11, color: C.coral, align: 'center' });
  drawCentered(page, BACK.colophon, { x: w / 2, y: 100, width: 380, font: F.sans, size: 7.5, leading: 10.5, color: C.glacier });
}

// ---------------------------------------------------------------- build

/**
 * Command. Builds the magazine. The contents page is created last, inserted as page 2, so its links can point at real pages.
 *
 * @returns {Promise<import('pdf-lib').PDFDocument>}
 */
export async function build() {
  const doc = await createDocument({
    title: 'FIRN, winter issue', author: 'FIRN editors', subject: MAGAZINE.tagline,
    keywords: ['magazine', 'layout', 'ice', 'weather', 'fiction'],
  });
  const F = await embedFonts(doc, FONT_KEYS);
  const px = (pts) => Math.round(pts * ART_PIXELS_PER_POINT);
  const FULL = { width: px(PAGE_SIZE[0]), height: px(PAGE_SIZE[1]) };
  const art = {
    cover: await embedScene(doc, 'mag-cover-aurora', makeAuroraScene, { ...FULL, seed: 14, wrap: fadeBottom(NIGHT, 0.66, 0.97) }),
    strip: await embedScene(doc, 'mag-strip-macro', makeIceMacroScene, { width: 480, height: 1347, seed: 5 }),
    opener: await embedScene(doc, 'mag-opener-sunset', makeSunsetScene, { ...FULL, seed: 12, wrap: fadeBottom(DUSK, 0.5, 0.97) }),
    band: await embedScene(doc, 'mag-band-aurora', makeAuroraScene, { width: 1000, height: 430, seed: 21 }),
    berg: await embedScene(doc, 'mag-berg', makeIcebergScene, { width: 1000, height: 430, seed: 8 }),
    snow: await embedScene(doc, 'mag-snow-marble', makeMarbleScene, { width: 1000, height: 311, seed: 9, wrap: fadeBottom(NAVY, 0.05, 0.9) }),
    back: await embedScene(doc, 'mag-back-marble', makeMarbleScene, { ...FULL, seed: 15, wrap: (scene) => fadeBottom('#071427', 0.3, 0.92)(dimAll('#071427', 0.45)(scene)) }),
  };
  buildCover(doc, F, art.cover);
  buildOpener(doc, F, art.opener);
  buildFeatureOne(doc, F, art.band);
  const featureTwo = buildFeatureTwo(doc, F, art.berg);
  const snow = buildSnow(doc, F, art.snow);
  buildBack(doc, F, art.back);
  const [, opener, , two, snowPage, back] = doc.getPages();
  buildContents(doc.insertPage(1, PAGE_SIZE), F, art.strip, { 3: opener, 5: two, 6: snowPage, 7: back });
  writeOutline(doc, [
    { title: 'Cover', pageIndex: 0 },
    { title: 'Contents and editors\u2019 letter', pageIndex: 1 },
    { title: FEATURE.title, pageIndex: 2, children: [
      { title: 'The first week', pageIndex: 3 },
      { title: 'The long nights', pageIndex: 4 },
      { title: FEATURE.sidebar.title, pageIndex: 4, top: featureTwo.sidebarTop },
    ] },
    { title: SNOW.title, pageIndex: 5, children: [{ title: SNOW.table.caption.replace(/\.$/, ''), pageIndex: 5, top: snow.tableTop }] },
    { title: BACK.kicker.charAt(0) + BACK.kicker.slice(1).toLowerCase(), pageIndex: 6 },
  ]);
  return doc;
}
