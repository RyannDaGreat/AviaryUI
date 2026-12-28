/**
 * Cell styles (the Style typedef in doc.js): defaults, interning, merging and the canvas font string.
 * Styles are frozen and interned, so two cells with the same format share one object and compare with ===.
 */

/** Fonts bundled with the app (main.js imports their files). `stand-in` notes the common office face each one matches in metrics. */
export const FONTS = [
  {family: "Carlito", note: "Calibri metrics"},
  {family: "Inter", note: "Sans"},
  {family: "Arimo", note: "Arial metrics"},
  {family: "Tinos", note: "Times metrics"},
  {family: "Caladea", note: "Cambria metrics"},
  {family: "Lora", note: "Serif"},
  {family: "Playfair Display", note: "Display serif"},
  {family: "Caveat", note: "Handwriting"},
  {family: "Cousine", note: "Courier metrics"},
  {family: "JetBrains Mono", note: "Code"},
];
export const DEFAULT_FONT = "Carlito";
export const DEFAULT_SIZE = 11;  // points, as Excel's default body text
export const FONT_SIZES = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];  // Excel's size list
export const PX_PER_PT = 4 / 3;  // CSS: 96 px per inch, 72 pt per inch

const EMPTY = Object.freeze({});
const interned = new Map([["{}", EMPTY]]);

/**
 * Near-pure function (adds to the intern table). The one shared frozen object equal to `style`, with undefined, false
 * and default-valued keys dropped, so equal formats are the same object.
 *
 * @param {import('./doc.js').Style} style
 * @returns {import('./doc.js').Style}
 *
 * @example intern({bold: true, italic: false}) === intern({bold: true}) // true
 * @example intern({size: 11, hAlign: "general"}) // {} (all defaults)
 */
export function intern(style) {
  if (!style) return EMPTY;
  const clean = {};
  for (const key of Object.keys(style).sort()) {
    const value = style[key];
    if (value === undefined || value === null || value === false || value === "" || DEFAULTS[key] === value) continue;
    clean[key] = value;
  }
  const id = JSON.stringify(clean);
  let shared = interned.get(id);
  if (!shared) interned.set(id, shared = Object.freeze(clean));
  return shared;
}

const DEFAULTS = {font: DEFAULT_FONT, size: DEFAULT_SIZE, hAlign: "general", vAlign: "bottom", numFmt: "General", indent: 0};

/**
 * Near-pure function (interns). A style with `patch` applied over `base`; a patch key set to null removes it.
 *
 * @example applyPatch({bold: true, fill: "#ffeeaa"}, {fill: null, italic: true}) // {bold: true, italic: true}
 */
export function applyPatch(base, patch) {
  const next = {...base};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete next[key];
    else next[key] = value;
  }
  return intern(next);
}

/**
 * Near-pure function (interns). Layered style: later layers override earlier ones key by key (sheet, column, row, cell).
 *
 * @example layer({fill: "#eeeeee"}, undefined, {bold: true}) // {bold: true, fill: "#eeeeee"}
 */
export function layer(...styles) {
  let out = EMPTY;
  for (const style of styles) if (style && style !== EMPTY) out = out === EMPTY ? style : intern({...out, ...style});
  return out;
}

/**
 * Pure function. Canvas font string for a style at a zoom.
 *
 * @param {import('./doc.js').Style} style
 * @param {number} zoom
 * @returns {string}
 *
 * @example fontString({bold: true, size: 12}, 1) // 'bold 16px "Carlito", sans-serif'
 * @example fontString({}, 2) // '29.333333333333332px "Carlito", sans-serif'
 */
export function fontString(style, zoom) {
  const px = (style.size ?? DEFAULT_SIZE) * PX_PER_PT * zoom;
  return `${style.italic ? "italic " : ""}${style.bold ? "bold " : ""}${px}px "${style.font ?? DEFAULT_FONT}", sans-serif`;
}

/**
 * Pure function. Relative luminance (WCAG) of a "#rrggbb" colour.
 *
 * @example Math.round(luminance("#ffffff") * 100) // 100
 * @example luminance("#000000") // 0
 */
export function luminance(hex) {
  const n = parseInt(hex.slice(1, 7), 16);
  const channel = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * channel(n >> 16 & 255) + 0.7152 * channel(n >> 8 & 255) + 0.0722 * channel(n & 255);
}

const DARK_INK = "#111111", LIGHT_INK = "#f4f4f4";
const INK_SWITCH = 0.36;  // fills brighter than this luminance read better with dark text (crossover of contrast ratios is about 0.18; Excel-style pastels sit well above, saturated mid-tones like #4472c4 below)

/**
 * Pure function. Automatic text colour: the theme's text on no fill, else dark or light ink, whichever reads on the fill.
 *
 * @param {string|undefined} fill - "#rrggbb" or undefined
 * @param {string} themeText - the theme's text colour
 * @returns {string}
 *
 * @example autoInk(undefined, "#e4e8f0") // "#e4e8f0"
 * @example autoInk("#fff2cc", "#e4e8f0") // "#111111"
 * @example autoInk("#1f3864", "#1a2230") // "#f4f4f4"
 */
export function autoInk(fill, themeText) {
  if (!fill) return themeText;
  return luminance(fill) > INK_SWITCH ? DARK_INK : LIGHT_INK;
}

/** Palette for the colour pickers: Excel-like theme columns (tints down each column) plus standard colours. */
export const SWATCH_COLUMNS = [
  ["#ffffff", "#f2f2f2", "#d9d9d9", "#bfbfbf", "#a6a6a6", "#7f7f7f"],
  ["#000000", "#7f7f7f", "#595959", "#404040", "#262626", "#0d0d0d"],
  ["#e7e6e6", "#d0cece", "#aeaaaa", "#757171", "#3b3838", "#171616"],
  ["#44546a", "#d6dce4", "#adb9ca", "#8497b0", "#333f4f", "#222a35"],
  ["#4472c4", "#d9e2f3", "#b4c6e7", "#8eaadb", "#2f5496", "#1f3864"],
  ["#ed7d31", "#fbe5d5", "#f7cbac", "#f4b183", "#c55a11", "#833c0b"],
  ["#a5a5a5", "#ededed", "#dbdbdb", "#c9c9c9", "#7b7b7b", "#525252"],
  ["#ffc000", "#fff2cc", "#fee599", "#ffd965", "#bf9000", "#7f6000"],
  ["#5b9bd5", "#deebf6", "#bdd7ee", "#9cc3e5", "#2e75b5", "#1e4e79"],
  ["#70ad47", "#e2efd9", "#c5e0b3", "#a8d08d", "#538135", "#375623"],
];
export const STANDARD_COLORS = ["#c00000", "#ff0000", "#ffc000", "#ffff00", "#92d050", "#00b050", "#00b0f0", "#0070c0", "#002060", "#7030a0"];
