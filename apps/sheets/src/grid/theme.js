/**
 * The grid's colours, read from the page's theme tokens (colour family and mode), so the canvas matches the chrome.
 */
import {ICON_COLORS} from "../lib/cf-icons.js";
import {mixHex} from "../charts/palette.js";
import {NEGATIVE_BAR} from "../lib/cf.js";

const LIGHT_SHEET_WHITE = 0.7;  // share of white mixed into the light panel colour: a clean page that still belongs to the family
const GRID_FADE = 0.55;  // share of the line colour kept for gridlines (the rest is the sheet colour): quiet lines, as a spreadsheet's
const HEADER_FULL = 0.3;  // share of accent mixed into the header of a fully selected row or column
const SELECTION_ALPHA = 0.16;  // selection tint over cells
const DARK_ICON_INK = {ink: "#b9c2cf", faint: "#4a5360"};  // CF icon marks that are grey, lightened for a dark sheet

let probe;

/**
 * Query. A CSS colour (any syntax the browser reads: hex, rgb(), color-mix()) as "#rrggbb".
 *
 * @param {string} css
 * @returns {string}
 *
 * @example resolveColor("rgb(255, 0, 0)") // "#ff0000"
 */
export function resolveColor(css) {
  probe ??= document.createElement("canvas").getContext("2d");
  probe.fillStyle = "#000000";
  probe.fillStyle = css;
  const out = probe.fillStyle;
  if (out.startsWith("#")) return out;
  const [r, g, b] = out.match(/[\d.]+/g).map(Number);
  return "#" + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
}

/**
 * Query. The grid theme for the page's current family and mode.
 *
 * @returns {object} colours: sheetBg, gridline, borderInk, text, muted, headerBg, headerLine, headerText, headerSel, headerFull, headerSelText, accent, accentContrast, selectionFill, findInk, errorInk, freezeLine, negativeBar, iconColors, mode, panel, line
 */
export function readGridTheme() {
  const root = document.documentElement, style = getComputedStyle(root);
  const token = name => resolveColor(style.getPropertyValue(name).trim());
  const mode = root.dataset.theme === "dark" ? "dark" : "light";
  const panel = token("--panel"), accent = token("--accent");
  const sheetBg = mode === "light" ? mixHex("#ffffff", panel, LIGHT_SHEET_WHITE) : panel;
  const line = token("--line"), text = token("--text");
  const headerBg = token("--background");
  const [ar, ag, ab] = [1, 3, 5].map(i => parseInt(accent.slice(i, i + 2), 16));
  return {
    mode, panel, line, text, accent, sheetBg,
    muted: token("--muted"), accentContrast: token("--accent-contrast"),
    gridline: mixHex(line, sheetBg, GRID_FADE),
    borderInk: mode === "light" ? "#000000" : "#e8ebf0",
    headerBg, headerLine: line, headerText: token("--muted"), headerSel: token("--selection"),
    headerFull: mixHex(accent, headerBg, HEADER_FULL), headerSelText: text,
    selectionFill: `rgba(${ar}, ${ag}, ${ab}, ${SELECTION_ALPHA})`,
    findInk: "#f59e0b", errorInk: token("--color-error"), freezeLine: token("--strong-line"),
    negativeBar: NEGATIVE_BAR, iconColors: mode === "dark" ? {...ICON_COLORS, ...DARK_ICON_INK} : ICON_COLORS,
  };
}
