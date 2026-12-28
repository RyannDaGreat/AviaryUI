// Page geometry: paper sizes, margin presets and the conversion to screen pixels. All lengths in a document are inches.

export const PX_PER_INCH = 96;  // CSS px are defined as 1/96 inch, in print too, so a page prints at its true size
export const PAGE_GAP_PX = 24;  // the grey band between page sheets on screen; 0 when printing

/** Paper sizes, portrait width × height in inches. */
export const PAPER_SIZES = [
  {id: 'letter', label: 'Letter', width: 8.5, height: 11},
  {id: 'legal', label: 'Legal', width: 8.5, height: 14},
  {id: 'a4', label: 'A4', width: 8.27, height: 11.69},
  {id: 'a5', label: 'A5', width: 5.83, height: 8.27},
  {id: 'b5', label: 'B5', width: 6.93, height: 9.84},
  {id: 'executive', label: 'Executive', width: 7.25, height: 10.5},
  {id: 'tabloid', label: 'Tabloid', width: 11, height: 17},
  {id: 'trade', label: 'Trade paperback', width: 6, height: 9},
];

/** Margin presets in inches. */
export const MARGIN_PRESETS = [
  {id: 'normal', label: 'Normal', margins: {top: 1, right: 1, bottom: 1, left: 1}},
  {id: 'narrow', label: 'Narrow', margins: {top: 0.5, right: 0.5, bottom: 0.5, left: 0.5}},
  {id: 'moderate', label: 'Moderate', margins: {top: 1, right: 0.75, bottom: 1, left: 0.75}},
  {id: 'wide', label: 'Wide', margins: {top: 1, right: 2, bottom: 1, left: 2}},
  {id: 'book', label: 'Book', margins: {top: 0.9, right: 0.8, bottom: 0.9, left: 0.8}},
];

/** A new document's page: Letter, portrait, 1 inch margins, header and footer half an inch from the edge. */
export const DEFAULT_PAGE = {size: 'letter', width: 8.5, height: 11, orientation: 'portrait', margins: {top: 1, right: 1, bottom: 1, left: 1}, header: 0.5, footer: 0.5};

/**
 * Pure function. Screen geometry of a page in CSS px: size after orientation, margins, the content box and the
 * vertical pitch from one sheet's top to the next.
 *
 * Args:
 *   page (object): {width, height, orientation, margins: {top, right, bottom, left}, header, footer} in inches
 *   gap (number): px between sheets
 *
 * Returns:
 *   {width, height, top, right, bottom, left, header, footer, contentWidth, contentHeight, pitch}
 *
 * @example pageGeometry(DEFAULT_PAGE, 24)
 * // {width: 816, height: 1056, top: 96, right: 96, bottom: 96, left: 96, header: 48, footer: 48, contentWidth: 624, contentHeight: 864, pitch: 1080}
 * @example pageGeometry({...DEFAULT_PAGE, orientation: 'landscape'}, 0).width // 1056
 */
export function pageGeometry(page, gap) {
  const landscape = page.orientation === 'landscape';
  const width = Math.round((landscape ? page.height : page.width) * PX_PER_INCH);
  const height = Math.round((landscape ? page.width : page.height) * PX_PER_INCH);
  const [top, right, bottom, left] = ['top', 'right', 'bottom', 'left'].map(side => Math.round(page.margins[side] * PX_PER_INCH));
  return {width, height, top, right, bottom, left, header: Math.round(page.header * PX_PER_INCH), footer: Math.round(page.footer * PX_PER_INCH),
    contentWidth: width - left - right, contentHeight: height - top - bottom, pitch: height + gap};
}

/**
 * Pure function. The id of the paper size matching a page's width and height, or 'custom'.
 *
 * @example paperId({width: 8.27, height: 11.69}) // 'a4'
 * @example paperId({width: 7, height: 7}) // 'custom'
 */
export function paperId(page) {
  return PAPER_SIZES.find(paper => paper.width === page.width && paper.height === page.height)?.id ?? 'custom';
}

/**
 * Pure function. The id of the margin preset equal to these margins, or 'custom'.
 *
 * @example marginId({top: 1, right: 1, bottom: 1, left: 1}) // 'normal'
 * @example marginId({top: 1, right: 1.5, bottom: 1, left: 1.5}) // 'custom'
 */
export function marginId(margins) {
  return MARGIN_PRESETS.find(preset => ['top', 'right', 'bottom', 'left'].every(side => preset.margins[side] === margins[side]))?.id ?? 'custom';
}

/**
 * Pure function. Fills a header or footer template: {page}, {pages}, {title}, {date}, {author}.
 *
 * @example fillFields('Page {page} of {pages}', {page: 2, pages: 9}) // 'Page 2 of 9'
 * @example fillFields('{title}', {title: 'Field Notes'}) // 'Field Notes'
 */
export function fillFields(template, values) {
  return (template ?? '').replace(/\{(page|pages|title|date|author)\}/g, (_, key) => String(values[key] ?? ''));
}
