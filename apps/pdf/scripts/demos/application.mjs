// application.pdf: a fillable two-page AcroForm (US Letter) built with pdf-lib's form API.
import { StandardFonts, PDFName } from 'pdf-lib';
import {
  C, createDocument, embedFonts, drawText, drawLines, layoutParagraph, rect, line, roundedRect, linearGradientRect,
  drawPenguin, withClipRect,
} from './pdfkit.mjs';

export const META = {
  id: 'application',
  file: 'application.pdf',
  title: 'Station Volunteer Application',
  description: (pages) => `A ${pages}-page fillable form with text boxes, a multi-line box, a comb box, checkboxes, radio buttons, a dropdown, a list box, a read-only field and a signature line.`,
};

const PAGE_SIZE = [612, 792]; // US Letter
const MARGIN = 40;
const CONTENT_W = PAGE_SIZE[0] - MARGIN * 2;
const CARD = { pad: 16, radius: 6, headerHeight: 34, gap: 14 };
const GRID = { columns: 12, gutter: 10, x0: MARGIN + CARD.pad, width: CONTENT_W - CARD.pad * 2 };
const FIELD = { height: 24, labelRise: 6, rowPitch: 54, fontSize: 10, border: 1 };
const BAND_HEIGHT = 118;
const CHECK = { size: 13, pitch: 22 };
const TEXT_PAD = 6; // inset of text inside field boxes
const COMB_CELLS = 5; // a US ZIP code; comb fields need a maximum length, which the PDF spec ties to the number of cells
const DATE_LENGTH = 10; // MM/DD/YYYY
const FONT_KEYS = ['display', 'displayItalic', 'sans', 'sansMedium', 'sansSemi', 'sansBold'];
const FOOTER_Y = 34;
const PAGE_COUNT = 2;

// ---------------------------------------------------------------- grid helpers

/**
 * Pure function. X position and width of a span of grid columns inside a card.
 *
 * @param {number} start - Zero-based first column (0 to 11)
 * @param {number} count - Number of columns
 * @returns {{x: number, w: number}}
 *
 * @example span(0, 12) // { x: 56, w: 500 }
 * @example span(6, 3).x > span(0, 6).x // true
 */
export function span(start, count) {
  const col = (GRID.width - GRID.gutter * (GRID.columns - 1)) / GRID.columns;
  return { x: GRID.x0 + start * (col + GRID.gutter), w: count * col + (count - 1) * GRID.gutter };
}

// ---------------------------------------------------------------- page furniture

/**
 * Command. Draws a rounded section card with a numbered header and returns the y where its content starts.
 *
 * @param {number} yTop
 * @param {number} height
 * @returns {number}
 */
function drawCard(page, F, { yTop, height, number, title }) {
  roundedRect(page, MARGIN, yTop - height, CONTENT_W, height, CARD.radius, C.frost, { borderColor: C.mist, borderWidth: 0.8 });
  const cy = yTop - CARD.pad - 8;
  page.drawCircle({ x: GRID.x0 + 9, y: cy + 3, size: 9, color: C.coral });
  drawText(page, String(number), { x: GRID.x0 + 9, y: cy, font: F.sansBold, size: 9.5, color: C.white, align: 'center' });
  drawText(page, title, { x: GRID.x0 + 26, y: cy - 1, font: F.display, size: 14, color: C.navy });
  line(page, GRID.x0, yTop - CARD.headerHeight, GRID.x0 + GRID.width, yTop - CARD.headerHeight, C.mist, 0.8);
  return yTop - CARD.headerHeight - 12;
}

/**
 * Command. Draws the field label above a box, with a coral asterisk for required fields.
 */
function drawLabel(page, F, text, x, fieldTop, required = false) {
  const y = fieldTop + FIELD.labelRise;
  const w = F.sansMedium.widthOfTextAtSize(text, 8);
  drawText(page, text, { x, y, font: F.sansMedium, size: 8, color: C.slate });
  if (required) drawText(page, '*', { x: x + w + 2.5, y: y - 0.5, font: F.sansBold, size: 9, color: C.coral });
}

/**
 * Command. Page 1 header band: gradient, penguin, title, subtitle and the legend of required fields.
 */
function drawBand(page, F) {
  const [w, h] = PAGE_SIZE;
  const y = h - BAND_HEIGHT;
  linearGradientRect(page, { x: 0, y, w, h: BAND_HEIGHT }, [[0, C.night], [0.55, C.deep], [1, C.ocean]], { angle: 0 });
  withClipRect(page, 0, y, w, BAND_HEIGHT, () => {
    page.drawCircle({ x: w - 70, y: h - 20, size: 120, color: C.sky, opacity: 0.1 });
    page.drawCircle({ x: w - 190, y: y - 30, size: 90, color: C.glacier, opacity: 0.08 });
  });
  drawPenguin(page, { x: MARGIN, yTop: h - 26, height: 66, body: C.glacier, belly: C.white });
  drawText(page, 'Station Volunteer Application', { x: MARGIN + 66, y: h - 56, font: F.display, size: 26, color: C.white });
  drawText(page, 'Halvorsen Ridge Station  ·  Season 15  ·  Form SV-15', { x: MARGIN + 66, y: h - 78, font: F.sans, size: 9.5, color: C.glacier });
  drawText(page, 'Application no.', { x: w - MARGIN - 112, y: h - 56 - 38 + FIELD.labelRise, font: F.sansMedium, size: 7.5, color: C.glacier });
  const legendY = y - 20;
  drawText(page, '*', { x: MARGIN, y: legendY - 1, font: F.sansBold, size: 10, color: C.coral });
  drawText(page, 'Required field', { x: MARGIN + 9, y: legendY, font: F.sans, size: 8, color: C.slate });
  rect(page, MARGIN + 92, legendY - 2, 12, 9, C.ice, { borderColor: C.rule, borderWidth: 0.8 });
  drawText(page, 'Shaded fields are filled in by the programme office', { x: MARGIN + 110, y: legendY, font: F.sans, size: 8, color: C.slate });
}

/**
 * Command. Slim header on page 2.
 */
function drawSlimBand(page, F) {
  const [w, h] = PAGE_SIZE;
  const bandH = 52;
  linearGradientRect(page, { x: 0, y: h - bandH, w, h: bandH }, [[0, C.night], [1, C.ocean]], { angle: 0 });
  drawPenguin(page, { x: MARGIN, yTop: h - 11, height: 30, body: C.glacier, belly: C.white });
  drawText(page, 'Station Volunteer Application', { x: MARGIN + 30, y: h - 32, font: F.display, size: 15, color: C.white });
  drawText(page, 'Continued', { x: w - MARGIN, y: h - 31, font: F.sans, size: 9, color: C.glacier, align: 'right' });
}

/**
 * Command. Footer with form code, return address and page number.
 */
function drawFooter(page, F, number) {
  line(page, MARGIN, FOOTER_Y + 14, PAGE_SIZE[0] - MARGIN, FOOTER_Y + 14, C.rule, 0.6);
  drawText(page, 'Return the completed form to volunteers@halvorsen.example', { x: MARGIN, y: FOOTER_Y, font: F.sans, size: 8, color: C.muted });
  drawText(page, `Page ${number} of ${PAGE_COUNT}`, { x: PAGE_SIZE[0] - MARGIN, y: FOOTER_Y, font: F.sansSemi, size: 8, color: C.navy, align: 'right' });
}

// ---------------------------------------------------------------- field helpers

/**
 * Pure function. Visual options shared by every input box, so all fields look like one family.
 *
 * @param {boolean} [readOnly]
 * @returns {{textColor: any, backgroundColor: any, borderColor: any, borderWidth: number}}
 *
 * @example fieldStyle(true).borderWidth // 1
 */
function fieldStyle(readOnly = false) {
  return readOnly
    ? { textColor: C.slate, backgroundColor: C.ice, borderColor: C.rule, borderWidth: FIELD.border }
    : { textColor: C.ink, backgroundColor: C.white, borderColor: C.glacier, borderWidth: FIELD.border };
}

/**
 * Command. Adds a text field with a label above it.
 *
 * @param {{page: any, F: any, form: any, helvetica: any}} ui
 * @param {string} name - Unique field name
 * @param {{x: number, w: number}} cols - From span()
 * @param {number} top - Top edge of the box
 * @param {{label?: string, required?: boolean, value?: string, multiline?: boolean, height?: number, maxLength?: number, readOnly?: boolean, comb?: boolean, bare?: boolean}} o
 *   bare draws no background or border (used on top of a custom box).
 */
function addText(ui, name, cols, top, { label, required = false, value, multiline = false, height = FIELD.height, maxLength, readOnly = false, comb = false, bare = false }) {
  const { page, F, form, helvetica } = ui;
  if (label) drawLabel(page, F, label, cols.x, top, required);
  const field = form.createTextField(name);
  if (maxLength) field.setMaxLength(maxLength);
  if (comb) field.enableCombing();
  if (multiline) field.enableMultiline();
  if (value) field.setText(value);
  if (required) field.enableRequired();
  if (readOnly) field.enableReadOnly();
  const style = bare ? { textColor: C.ink, borderWidth: 0 } : fieldStyle(readOnly);
  field.addToPage(page, { x: cols.x, y: top - height, width: cols.w, height, font: helvetica, ...style });
  field.setFontSize(FIELD.fontSize); // needs the default-appearance entry that addToPage creates
  if (bare) makeTransparent(field);
}

/**
 * Command. Makes a field transparent: pdf-lib gives every field a white background and a black border entry by default, so
 * both are removed and the field is marked dirty, which makes pdf-lib redraw its appearance without them when the document is saved.
 *
 * @param {import('pdf-lib').PDFTextField} field
 */
function makeTransparent(field) {
  for (const widget of field.acroField.getWidgets()) {
    for (const key of ['BG', 'BC']) widget.getAppearanceCharacteristics().dict.delete(PDFName.of(key));
  }
  field.markAsDirty();
}

/**
 * Command. Adds a checkbox with its label to the right.
 *
 * @param {string} name
 * @param {number} x
 * @param {number} top
 * @param {{label: string, checked?: boolean, required?: boolean, width?: number}} o
 */
function addCheck(ui, name, x, top, { label, checked = false, required = false, width }) {
  const { page, F, form } = ui;
  const box = form.createCheckBox(name);
  box.addToPage(page, { x, y: top - CHECK.size, width: CHECK.size, height: CHECK.size, textColor: C.navy, backgroundColor: C.white, borderColor: C.ocean, borderWidth: 1.2 });
  if (checked) box.check();
  if (required) box.enableRequired();
  const lines = layoutParagraph(label, { font: F.sans, size: 9, width: width ?? 220, leading: 11.5, justify: false });
  drawLines(page, lines, { x: x + CHECK.size + 8, y: top - 9.2, font: F.sans, size: 9, color: C.ink });
}

/**
 * Command. Adds a radio group: one circle per option, stacked, each with its label.
 *
 * @param {string} name
 * @param {number} x
 * @param {number} top
 * @param {Array<{value: string, label: string}>} options
 * @param {string} selected - value of the preselected option
 */
function addRadioGroup(ui, name, x, top, options, selected) {
  const { page, F, form } = ui;
  const group = form.createRadioGroup(name);
  options.forEach((opt, i) => {
    const y = top - i * CHECK.pitch;
    group.addOptionToPage(opt.value, page, { x, y: y - CHECK.size, width: CHECK.size, height: CHECK.size, textColor: C.navy, backgroundColor: C.white, borderColor: C.ocean, borderWidth: 1.2 });
    drawText(page, opt.label, { x: x + CHECK.size + 8, y: y - 9.5, font: F.sans, size: 9, color: C.ink });
  });
  group.select(selected);
}

/**
 * Command. Adds a dropdown (combo box) with a label above it.
 *
 * @param {string} name
 * @param {{x: number, w: number}} cols
 * @param {number} top
 * @param {{label: string, options: string[], selected?: string, required?: boolean, editable?: boolean}} o
 */
function addDropdown(ui, name, cols, top, { label, options, selected, required = false, editable = false }) {
  const { page, F, form, helvetica } = ui;
  drawLabel(page, F, label, cols.x, top, required);
  const dd = form.createDropdown(name);
  dd.addOptions(options);
  if (editable) dd.enableEditing();
  if (selected) dd.select(selected);
  if (required) dd.enableRequired();
  dd.addToPage(page, { x: cols.x, y: top - FIELD.height, width: cols.w, height: FIELD.height, font: helvetica, ...fieldStyle() });
  dd.setFontSize(FIELD.fontSize);
}

/**
 * Command. Adds a multi-select list box with a label above it.
 *
 * @param {string} name
 * @param {{x: number, w: number}} cols
 * @param {number} top
 * @param {{label: string, options: string[], selected: string[], height: number}} o
 */
function addListBox(ui, name, cols, top, { label, options, selected, height }) {
  const { page, F, form, helvetica } = ui;
  drawLabel(page, F, label, cols.x, top);
  const list = form.createOptionList(name);
  list.addOptions(options);
  list.enableMultiselect();
  list.select(selected);
  list.addToPage(page, { x: cols.x, y: top - height, width: cols.w, height, font: helvetica, ...fieldStyle() });
  list.setFontSize(FIELD.fontSize - 1);
}

/**
 * Command. A white box with cell dividers, drawn on the page under a comb field so the cells are visible.
 */
function drawCombBox(page, cols, top, cells) {
  rect(page, cols.x, top - FIELD.height, cols.w, FIELD.height, C.white, { borderColor: C.glacier, borderWidth: FIELD.border });
  for (let i = 1; i < cells; i++) {
    const x = cols.x + (cols.w / cells) * i;
    line(page, x, top - FIELD.height + 4, x, top - 4, C.mist, 0.8);
  }
}

// ---------------------------------------------------------------- pages

const ROLES = ['Cook', 'Electrician', 'Field assistant', 'Mechanic', 'Medic', 'Radio operator'];
const LANGUAGES = ['English', 'Spanish', 'French', 'Norwegian', 'Russian', 'Mandarin', 'Arabic'];
const SEASONS = [
  { value: 'summer', label: 'Summer (November to March)' },
  { value: 'winter', label: 'Winter-over (April to October)' },
  { value: 'fullYear', label: 'Full year (twelve months)' },
];
const PORTS = ['Hobart', 'Christchurch', 'Punta Arenas', 'Cape Town'];

/**
 * Command. Page 1: header, "About you" and "Availability" cards, and a short note on what happens next.
 */
function buildPageOne(doc, F, form, helvetica) {
  const page = doc.addPage(PAGE_SIZE);
  const ui = { page, F, form, helvetica };
  drawBand(page, F);
  addText(ui, 'applicationNumber', { x: PAGE_SIZE[0] - MARGIN - 112, w: 112 }, PAGE_SIZE[1] - 56 - 38, { value: 'SV-15-0427', readOnly: true });

  // card 1: about you
  const card1Top = PAGE_SIZE[1] - BAND_HEIGHT - 38;
  const LIST_HEIGHT = 64;
  const card1Height = CARD.headerHeight + 12 + FIELD.rowPitch * 3 + FIELD.labelRise + LIST_HEIGHT + CARD.pad + 8;
  let y = drawCard(page, F, { yTop: card1Top, height: card1Height, number: 1, title: 'About you' });
  y -= FIELD.labelRise + 4;
  addText(ui, 'fullName', span(0, 6), y, { label: 'Full legal name', required: true, value: 'Marit Solheim' });
  addText(ui, 'preferredName', span(6, 3), y, { label: 'Preferred name', value: 'Mari' });
  addText(ui, 'dateOfBirth', span(9, 3), y, { label: 'Date of birth (MM/DD/YYYY)', required: true, maxLength: DATE_LENGTH });
  y -= FIELD.rowPitch;
  addText(ui, 'email', span(0, 6), y, { label: 'Email address', required: true, value: 'marit.solheim@example.org' });
  addText(ui, 'phone', span(6, 3), y, { label: 'Phone, with country code' });
  drawCombBox(page, span(9, 3), y, COMB_CELLS);
  addText(ui, 'postalCode', span(9, 3), y, { label: 'ZIP or postal code', maxLength: COMB_CELLS, comb: true, bare: true });
  y -= FIELD.rowPitch;
  addText(ui, 'streetAddress', span(0, 6), y, { label: 'Street address' });
  addText(ui, 'city', span(6, 3), y, { label: 'City' });
  addText(ui, 'region', span(9, 3), y, { label: 'State or region' });
  y -= FIELD.rowPitch;
  addDropdown(ui, 'role', span(0, 5), y, { label: 'Role you are applying for', options: ROLES, selected: 'Field assistant', required: true });
  addListBox(ui, 'languages', span(5, 4), y, { label: 'Languages spoken (hold Ctrl or Cmd to pick several)', options: LANGUAGES, selected: ['English', 'Norwegian'], height: LIST_HEIGHT });
  drawText(page, 'Pick every language you can', { x: span(9, 3).x, y: y - 10, font: F.sans, size: 8, color: C.muted });
  drawText(page, 'use in daily conversation.', { x: span(9, 3).x, y: y - 21, font: F.sans, size: 8, color: C.muted });

  // card 2: availability
  const card2Top = card1Top - card1Height - CARD.gap;
  const card2Height = CARD.headerHeight + 12 + FIELD.rowPitch * 2 + CARD.pad;
  y = drawCard(page, F, { yTop: card2Top, height: card2Height, number: 2, title: 'Availability' });
  y -= FIELD.labelRise + 4;
  drawText(page, 'Which season can you join?', { x: span(0, 4).x, y: y + FIELD.labelRise, font: F.sansMedium, size: 8, color: C.slate });
  drawText(page, '*', { x: span(0, 4).x + 112, y: y + FIELD.labelRise - 0.5, font: F.sansBold, size: 9, color: C.coral });
  addRadioGroup(ui, 'seasonPreference', span(0, 4).x, y - 2, SEASONS, 'summer');
  drawText(page, 'I can say yes to all of these', { x: span(4, 5).x, y: y + FIELD.labelRise, font: F.sansMedium, size: 8, color: C.slate });
  const checks = [
    { name: 'hasPassport', label: 'I hold a passport valid for 18 months', checked: true },
    { name: 'hasFirstAid', label: 'I have current first-aid training', checked: true },
    { name: 'canLift', label: 'I can carry 25 kg over rough ground' },
    { name: 'hasRemoteExperience', label: 'I have lived at a remote site before' },
  ];
  checks.forEach((c, i) => addCheck(ui, c.name, span(4, 5).x, y - 2 - i * CHECK.pitch, { label: c.label, checked: c.checked, width: span(4, 5).w - CHECK.size - 8 }));
  addText(ui, 'startDate', span(9, 3), y, { label: 'Earliest start (MM/DD/YYYY)', maxLength: DATE_LENGTH });
  y -= FIELD.rowPitch;
  addDropdown(ui, 'departurePort', span(9, 3), y, { label: 'Departure port', options: PORTS, editable: true });

  // note: what happens next
  const noteTop = card2Top - card2Height - CARD.gap - 6;
  drawText(page, 'What happens next', { x: MARGIN, y: noteTop - 12, font: F.display, size: 12, color: C.navy });
  const steps = [
    ['1', 'We read every application in the order it arrives and reply within three weeks.'],
    ['2', 'Short-listed applicants have a video call with the station manager.'],
    ['3', 'Medical and dental checks come before any travel is booked.'],
  ];
  steps.forEach(([n, text], i) => {
    const sx = MARGIN + i * (CONTENT_W / 3);
    page.drawCircle({ x: sx + 7, y: noteTop - 36, size: 7, color: C.ocean });
    drawText(page, n, { x: sx + 7, y: noteTop - 38.5, font: F.sansBold, size: 8, color: C.white, align: 'center' });
    const lines = layoutParagraph(text, { font: F.sans, size: 8.5, width: CONTENT_W / 3 - 28, leading: 11.5, justify: false });
    drawLines(page, lines, { x: sx + 20, y: noteTop - 34, font: F.sans, size: 8.5, color: C.slate });
  });
  drawFooter(page, F, 1);
}

/**
 * Command. Page 2: experience, emergency contact, declaration with signature lines, office strip.
 */
function buildPageTwo(doc, F, form, helvetica) {
  const page = doc.addPage(PAGE_SIZE);
  const ui = { page, F, form, helvetica };
  drawSlimBand(page, F);
  const BOX_HEIGHT = 78;

  const card3Top = PAGE_SIZE[1] - 52 - 24;
  const card3Height = CARD.headerHeight + 12 + (FIELD.labelRise + 4 + BOX_HEIGHT + 14) * 2 + CARD.pad - 6;
  let y = drawCard(page, F, { yTop: card3Top, height: card3Height, number: 3, title: 'Experience' });
  y -= FIELD.labelRise + 4;
  addText(ui, 'experience', span(0, 12), y, { label: 'Work and field experience that fits this role', multiline: true, height: BOX_HEIGHT });
  y -= BOX_HEIGHT + 14 + FIELD.labelRise + 4;
  addText(ui, 'motivation', span(0, 12), y, { label: 'Why do you want to spend a season at the station?', required: true, multiline: true, height: BOX_HEIGHT });

  const card4Top = card3Top - card3Height - CARD.gap;
  const card4Height = CARD.headerHeight + 12 + FIELD.rowPitch + CARD.pad - 4;
  y = drawCard(page, F, { yTop: card4Top, height: card4Height, number: 4, title: 'Emergency contact' });
  y -= FIELD.labelRise + 4;
  addText(ui, 'emergencyName', span(0, 6), y, { label: 'Contact name', required: true });
  addText(ui, 'emergencyRelationship', span(6, 3), y, { label: 'Relationship' });
  addText(ui, 'emergencyPhone', span(9, 3), y, { label: 'Phone', required: true });

  const card5Top = card4Top - card4Height - CARD.gap;
  const CONFIRM_ROW = 34, SIGNATURE_RISE = 44, SIGNATURE_LABELS = 24; // checkbox row, space above the signature line, space for captions
  const card5Height = CARD.headerHeight + 12 + CONFIRM_ROW + SIGNATURE_RISE + SIGNATURE_LABELS + CARD.pad;
  y = drawCard(page, F, { yTop: card5Top, height: card5Height, number: 5, title: 'Declaration' });
  y -= 6;
  addCheck(ui, 'confirmTrue', span(0, 12).x, y, { label: 'I confirm that everything on this form is true, and I understand that a false statement ends my application.', required: true, width: span(0, 12).w - 40 });
  drawText(page, '*', { x: span(0, 12).x + span(0, 12).w - 14, y: y - 9, font: F.sansBold, size: 10, color: C.coral });
  const sigLineY = y - CONFIRM_ROW - SIGNATURE_RISE;
  const sig = span(0, 8), date = span(8, 4);
  line(page, sig.x, sigLineY, sig.x + sig.w, sigLineY, C.slate, 0.9);
  line(page, date.x, sigLineY, date.x + date.w, sigLineY, C.slate, 0.9);
  line(page, sig.x + 4, sigLineY + 12, sig.x + 14, sigLineY + 22, C.coral, 1.4);
  line(page, sig.x + 4, sigLineY + 22, sig.x + 14, sigLineY + 12, C.coral, 1.4);
  drawText(page, 'Applicant signature', { x: sig.x, y: sigLineY - 12, font: F.sans, size: 8, color: C.muted });
  drawText(page, 'Date (MM/DD/YYYY)', { x: date.x, y: sigLineY - 12, font: F.sans, size: 8, color: C.muted });
  addText(ui, 'signatureDate', { x: date.x, w: date.w }, sigLineY + 24, { height: 24, maxLength: DATE_LENGTH, bare: true });

  // office strip
  const officeTop = card5Top - card5Height - CARD.gap - 4;
  roundedRect(page, MARGIN, officeTop - 46, CONTENT_W, 46, CARD.radius, C.ice, { borderColor: C.rule, borderWidth: 0.8 });
  drawText(page, 'For office use only', { x: GRID.x0, y: officeTop - 19, font: F.sansBold, size: 8.5, color: C.navy });
  drawText(page, 'Leave blank. The programme office fills in this part.', { x: GRID.x0, y: officeTop - 33, font: F.sans, size: 8, color: C.muted });
  const status = span(8, 4);
  addText(ui, 'officeStatus', status, officeTop - 12, { value: 'Not yet received', readOnly: true, height: 22 });
  drawFooter(page, F, 2);
}

// ---------------------------------------------------------------- build

/**
 * Command. Builds the application form.
 *
 * @returns {Promise<import('pdf-lib').PDFDocument>}
 */
export async function build() {
  const doc = await createDocument({
    title: META.title, author: 'Halvorsen Ridge Station volunteer programme', subject: 'Season 15 volunteer application form',
    keywords: ['form', 'application', 'volunteer', 'AcroForm', 'fillable'],
  });
  const F = await embedFonts(doc, FONT_KEYS);
  const helvetica = await doc.embedFont(StandardFonts.Helvetica); // standard font: every viewer can edit text typed into the fields
  const form = doc.getForm();
  buildPageOne(doc, F, form, helvetica);
  buildPageTwo(doc, F, form, helvetica);
  return doc;
}
