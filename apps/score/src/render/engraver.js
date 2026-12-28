/**
 * The engraver: Verovio (compiled to WebAssembly, bundled) turns MusicXML into SVG pages. It loads on first use (8 MB), so
 * the app window opens first.
 */

/** Page sizes in Verovio units: tenths of a millimetre at scale 100. */
export const PAPER = {a4: {label: 'A4', width: 2100, height: 2970}, letter: {label: 'Letter', width: 2159, height: 2794}};
export const FONTS = ['Leipzig', 'Bravura', 'Leland', 'Gootville', 'Petaluma'];
const CONTINUOUS_MARGIN = 50;  // Verovio units around a continuous strip
const PAGE_MARGIN_SIDE = 80;  // Verovio units (tenths of a mm at scale 100): 8 mm left and right
const PAGE_MARGIN_BLOCK = 100;  // 10 mm above and below
const STAFF_GAP = 10;  // space between staves of one system
const SYSTEM_GAP = 14;  // space between systems
const LYRIC_SIZE = 3.4;  // the default 4.5 makes words collide in a four-part chorale
const SPACING_LINEAR = 0.28;  // a little above the default 0.25: widens bars so syllables keep apart

let toolkitPromise = null;

/**
 * Command. Load the WebAssembly engraver once. Rejects with the loader's own error if the module cannot start.
 * @returns {Promise<object>} The Verovio toolkit
 */
export function loadEngraver() {
  toolkitPromise ??= (async () => {
    const [{default: createModule}, {VerovioToolkit}] = await Promise.all([import('verovio/wasm'), import('verovio/esm')]);
    return new VerovioToolkit(await createModule());
  })();
  return toolkitPromise;
}

/**
 * Pure function. Verovio options for a view.
 * @param {{view: 'page'|'continuous', paper: string, scale: number, font: string}} view
 * @returns {object}
 * @example engraverOptions({view: 'continuous', paper: 'a4', scale: 40, font: 'Leipzig'}).breaks // 'none'
 */
export function engraverOptions({view, paper, scale, font}) {
  const {width, height} = PAPER[paper];
  const base = {scale, font, footer: 'none', header: 'auto', pageWidth: width, pageHeight: height, svgViewBox: false, svgBoundingBoxes: false, pageMarginLeft: PAGE_MARGIN_SIDE, pageMarginRight: PAGE_MARGIN_SIDE, pageMarginTop: PAGE_MARGIN_BLOCK, pageMarginBottom: PAGE_MARGIN_BLOCK,
    spacingStaff: STAFF_GAP, spacingSystem: SYSTEM_GAP, lyricSize: LYRIC_SIZE, spacingLinear: SPACING_LINEAR, justifyVertically: false, adjustPageHeight: false, adjustPageWidth: false, svgRemoveXlink: false};
  if (view === 'continuous') return {...base, breaks: 'none', adjustPageHeight: true, adjustPageWidth: true, header: 'none', pageMarginLeft: CONTINUOUS_MARGIN, pageMarginRight: CONTINUOUS_MARGIN, pageMarginTop: CONTINUOUS_MARGIN, pageMarginBottom: CONTINUOUS_MARGIN};
  return {...base, breaks: 'auto'};
}

/**
 * Command (loads the data into the shared toolkit). Engrave MusicXML.
 * @param {object} toolkit
 * @param {string} xml
 * @param {{view: string, paper: string, scale: number, font: string}} options
 * @returns {{pages: Array<{svg: string, width: number, height: number}>, warnings: string[]}}
 */
export function engrave(toolkit, xml, options) {
  toolkit.setOptions(engraverOptions(options));
  if (!toolkit.loadData(xml)) throw new Error('The engraver could not read this score');
  const pages = Array.from({length: toolkit.getPageCount()}, (_, i) => {
    const svg = toolkit.renderToSVG(i + 1);
    const [, width, height] = /<svg width="([\d.]+)px" height="([\d.]+)px"/.exec(svg) ?? [];
    if (!width) throw new Error('The engraver returned a page without a size');
    return {svg, width: Number(width), height: Number(height)};
  });
  return {pages};
}
