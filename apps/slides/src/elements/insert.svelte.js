/**
 * Insert commands for the Insert tab and the element dialogs: tables, charts, icons, symbols, slide number and date
 * footers. Each is one undo step and selects what it inserted. Also which element dialog is open.
 */
import mdi from "@iconify-json/mdi/icons.json";
import {app, currentSlide} from "../lib/state/app.svelte.js";
import {table, chart, shape, textBox, textBody, para, run} from "../lib/model/deck.js";
import {sampleData} from "../lib/model/chart.js";
import {insertElements} from "../canvas/commands.svelte.js";
import {textSession} from "../lib/text/session.svelte.js";
import {starterGrid} from "./table-model.js";

const TABLE_COL = 180;  // slide units per column of a new table (it is scaled down to fit the slide when wide)
const TABLE_ROW = 52;  // slide units per row: one line of 20-unit text with the cell padding
const TABLE_MAX_W = 1120;  // a new table stays inside the slide's margins (1280 wide)
const ICON_SIDE = 160;  // slide units: a new icon is this big, about the size of a shape inserted by a click
const FOOTER_H = 40;  // slide units: a footer text box's height, one line of the 18-unit footer text
const FOOTER_MARGIN = 32;  // slide units from the slide's bottom and side edges to a footer box
const FOOTER_SIZE = 18;  // footer text size, smaller than body text, as presentation footers are

/** Which element dialog is open: chart (the chart element id whose data is edited), icons (the icon picker). */
export const elementDialogs = $state({chart: null, icons: false});

/**
 * Command. Arm a drawing tool (the canvas draws with it, then clears it), or disarm it when it is already the armed one.
 *
 * @param {object} tool - {type: "shape", geom} | {type: "textbox"} | {type: "connector", route, headEnd, tailEnd}
 */
export function armTool(tool) {
  app.tool = toolIs(tool) ? null : tool;
}

/**
 * Query. Whether this drawing tool is the armed one.
 *
 * @param {object} tool
 * @returns {boolean}
 */
export function toolIs(tool) {
  return Boolean(app.tool) && JSON.stringify($state.snapshot(app.tool)) === JSON.stringify(tool);
}

/**
 * Pure function. A box of size w x h centred on the slide.
 *
 * @example centered({w: 1280, h: 720}, 200, 100) // {x: 540, y: 310, w: 200, h: 100}
 */
export function centered(slide, w, h) {
  return {x: Math.round((slide.w - w) / 2), y: Math.round((slide.h - h) / 2), w, h};
}

/**
 * Command. Insert a table of rows x cols in the middle of the slide (header row of column names).
 *
 * @param {number} rows
 * @param {number} cols
 */
export function insertTable(rows, cols) {
  if (!currentSlide()) return;
  const w = Math.min(TABLE_MAX_W, cols * TABLE_COL), h = rows * TABLE_ROW;
  const el = table(starterGrid(rows, cols), {...centered(app.deck.size, w, h), style: {preset: "banded", header: true, banded: true, firstCol: false, accent: "accent1", border: "muted/40"}});
  for (const row of el.rows) for (const cell of row.cells) cell.text.defaults.size = 20;
  insertElements([el], "Insert table");
}

/**
 * Command. Insert a chart of a type with sample data in the middle of the slide and open its data editor.
 *
 * @param {string} type - a CHART_TYPES value
 */
export function insertChart(type) {
  if (!currentSlide()) return;
  const CHART_TEXT = 18;  // slide units: chart labels read from the back of a room at this size
  const el = chart(type, sampleData(type), {...centered(app.deck.size, 800, 460), name: "Chart"});
  el.options.fontSize = CHART_TEXT;
  insertElements([el], "Insert chart");
  elementDialogs.chart = el.id;
}

/** Every mdi icon name, sorted (the picker searches them). */
export const ICON_NAMES = Object.keys(mdi.icons).sort();

/**
 * Query (reads the bundled icon set). The SVG path data of an mdi icon (its 24 x 24 box).
 *
 * @param {string} name - e.g. "rocket-launch"
 * @returns {string}
 *
 * @example // iconPath("plus") === "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z"
 */
export function iconPath(name) {
  const body = mdi.icons[name]?.body;
  if (!body) throw new Error(`No icon named "${name}" in the bundled set`);
  return [...body.matchAll(/\sd="([^"]+)"/g)].map(m => m[1]).join(" ");
}

/**
 * Command. Insert an icon as a vector shape (it scales and takes any fill) in the middle of the slide.
 *
 * @param {string} name - mdi icon name
 */
export function insertIcon(name) {
  if (!currentSlide()) return;
  const el = shape({geom: "icon", icon: name, iconPath: iconPath(name), name: name.replaceAll("-", " "), ...centered(app.deck.size, ICON_SIDE, ICON_SIDE),
    fill: {type: "solid", color: "accent1"}, lockAspect: true});
  insertElements([el], "Insert icon");
}

/**
 * Command. Insert a symbol: typed at the caret while text is being edited, else as a new text box.
 *
 * @param {string} symbol
 */
export function insertSymbol(symbol) {
  if (textSession.editor) { textSession.editor.insert(symbol); textSession.editor.focus(); return; }
  if (!currentSlide()) return;
  const SYMBOL_SIZE = 72;  // a lone symbol is inserted large, as a graphic
  const box = textBox(textBody([para(symbol, {align: "center"})], {autofit: "resize", defaults: {size: SYMBOL_SIZE}}), centered(app.deck.size, 160, 100));
  insertElements([box], "Insert symbol");
}

/**
 * Pure function. Today's date as a footer shows it.
 *
 * @param {Date} date
 * @returns {string}
 *
 * @example footerDate(new Date(2026, 11, 21)) // "21 December 2026"
 */
export function footerDate(date) {
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/**
 * Command. Insert a footer text box: the slide's number (bottom right) or today's date (bottom left).
 *
 * @param {"number"|"date"} kind
 */
export function insertFooter(kind) {
  if (!currentSlide()) return;
  const W = 320;  // slide units: a footer box's width, room for a long date
  const {w, h} = app.deck.size;
  const runs = kind === "number" ? [run(String(app.slideIndex + 1), {field: "slideNumber"})] : [run(footerDate(new Date()))];  // (lead) the number is a live field
  const box = textBox(textBody([para(runs, {align: kind === "number" ? "right" : "left"})], {autofit: "resize", defaults: {size: FOOTER_SIZE, color: "muted"}}),
    {x: kind === "number" ? w - FOOTER_MARGIN - W : FOOTER_MARGIN, y: h - FOOTER_MARGIN - FOOTER_H, w: W, h: FOOTER_H, name: kind === "number" ? "Slide number" : "Date"});
  insertElements([box], kind === "number" ? "Insert slide number" : "Insert date");
}

/** Symbols the Symbols menu offers, by group. */
export const SYMBOLS = [
  {group: "Arrows", chars: "→←↑↓↔↕⇒⇐⇔↗↘↩↪➜➤"},
  {group: "Marks", chars: "✓✔✗✘★☆●○■□▲△◆◇•·…¶§†‡"},
  {group: "Math", chars: "±×÷≠≈≤≥∞√∑∏∫∂∆πΩµ°‰½¼¾"},
  {group: "Currency and signs", chars: "€£¥¢$₹₩©®™℗№@&#%"},
  {group: "Greek", chars: "αβγδεζηθλμσφψωΓΘΛΣΦΨ"},
];
