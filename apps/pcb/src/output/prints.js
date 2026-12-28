/**
 * Prints: the schematic and the two board sides as standalone SVG on a white page, and a 3 page wide A4 PDF of them.
 * The SVG functions work in node. buildPdf needs a browser (svg2pdf.js reads the computed styles of a real DOM).
 */
import {renderSchematicSvg} from "../core/schematicSvg.js";
import {renderBoardSvg} from "../core/boardSvg.js";
import {placedPads} from "../core/board.js";

const PAGE = {w: 297, h: 210};  // A4 wide, mm
const PDF_WIDE = "l";  // jsPDF orientation code for a page wider than tall
const PAGE_MARGIN = 10;  // mm
const TITLE_BAND = 12;  // mm reserved above the drawing for the title line
const TITLE_SIZE = 14;  // pt
const FOOTER_SIZE = 8;  // pt
const PRINT_BOARD_MARGIN = 3;  // mm of white around the board in a print
const WHITE = "#ffffff";

/** Colours that read on white paper: bare board pale, copper dark red, silkscreen and outline black. */
const PRINT_STYLE = Object.freeze({
  Board: {color: "#ecebe4", opacity: 1},
  "F.Cu": {color: "#b03030", opacity: 1}, "B.Cu": {color: "#2f5fa8", opacity: 1},
  "F.SilkS": {color: "#111111", opacity: 1}, "B.SilkS": {color: "#111111", opacity: 1},
  "Edge.Cuts": {color: "#000000", opacity: 1},
});

/**
 * Pure function. Replace every `var(--name)` by the value declared for `--name` in the same text. Print programs and the PDF writer
 * do not all resolve CSS variables, so a print carries plain colours.
 * @param {string} text SVG text with a stylesheet that declares the variables
 * @returns {string}
 * @example inlineCssVariables('.a{--c:#f00}.b{fill:var(--c)}') // '.a{--c:#f00}.b{fill:#f00}'
 */
export function inlineCssVariables(text) {
  const values = new Map([...text.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].map(m => [m[1], m[2].trim()]));
  return text.replace(/var\(\s*(--[\w-]+)\s*\)/g, (_, name) => {
    if (!values.has(name)) throw new Error(`CSS variable ${name} is used but never declared`);
    return values.get(name);
  });
}

/**
 * Query. The schematic as a standalone SVG on white (all sheet content, plain colours).
 * @param {object} project
 * @returns {string} SVG text
 * @example schematicPrintSvg({schematic: {parts: [], wires: [], labels: [], powers: [], noconnects: [], texts: []}}).startsWith('<svg') // true
 */
export const schematicPrintSvg = project => inlineCssVariables(renderSchematicSvg(project.schematic, {standalone: true}).svg);

/**
 * Query. One side of the board as a standalone SVG on white: bare board, that side's copper and silkscreen, the outline and the holes.
 * The bottom side is mirrored, as if the board were turned over.
 * @param {object} project
 * @param {{side?: 'top'|'bottom', fills?: object[], pads?: object[]}} [options] fills from fillZones, pads from placedPads
 * @returns {string} SVG text
 * @example boardPrintSvg({board: {layers: 2, outline: [[0, 0], [10, 0], [10, 5], [0, 5]], footprints: [], tracks: [], vias: [], zones: [], texts: [], lines: [], rules: {maskExpansion: 0.05, silkWidth: 0.15}}, library: {footprints: {}}}, {side: 'bottom'}).includes('scale(-1 1)') // true
 */
export function boardPrintSvg(project, options = {}) {
  const {side = "top", fills = []} = options;
  const custom = project.library?.footprints ?? {};
  const pads = options.pads ?? placedPads(project.board, custom);
  const top = side === "top";
  return renderBoardSvg(project.board, custom, {
    fills, pads, view: side, margin: PRINT_BOARD_MARGIN, background: WHITE, style: PRINT_STYLE,
    layers: ["Board", top ? "F.Cu" : "B.Cu", top ? "F.SilkS" : "B.SilkS", "Edge.Cuts"],
  }).svg;
}

/**
 * Pure function. Fit a w x h drawing into a box, keeping its shape, centred.
 * @param {number} w drawing width
 * @param {number} h drawing height
 * @param {{x: number, y: number, w: number, h: number}} box
 * @returns {{x: number, y: number, width: number, height: number}}
 * @example fitInto(200, 100, {x: 10, y: 20, w: 100, h: 100}) // {x: 10, y: 45, width: 100, height: 50}
 */
export function fitInto(w, h, box) {
  const scale = Math.min(box.w / w, box.h / h);
  return {x: box.x + (box.w - w * scale) / 2, y: box.y + (box.h - h * scale) / 2, width: w * scale, height: h * scale};
}

/**
 * Pure function. The viewBox size of an SVG text.
 * @example viewBoxSize('<svg viewBox="0 0 30 20">') // {w: 30, h: 20}
 */
export function viewBoxSize(svg) {
  const match = /viewBox="\s*(-?[\d.]+)[ ,]+(-?[\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)"/.exec(svg);
  if (!match) throw new Error("SVG has no viewBox");
  return {w: Number(match[3]), h: Number(match[4])};
}

/**
 * Command. Draw one SVG on the current page of a jsPDF document (adds elements to document.body for the call, then removes them).
 * @param {object} doc jsPDF
 * @param {Function} svg2pdf the svg2pdf function
 * @param {string} svgText
 * @param {{x: number, y: number, width: number, height: number}} place mm on the page
 */
async function drawSvg(doc, svg2pdf, svgText, place) {
  const host = document.createElement("div");
  host.style.cssText = "position:absolute;left:-10000px;top:0";
  host.innerHTML = svgText;
  document.body.appendChild(host);
  try {
    await svg2pdf(host.firstElementChild, doc, place);
  } finally {
    host.remove();
  }
}

/**
 * Command (browser only). A 3 page wide A4 PDF: the schematic, the board top, the board bottom, each with the project name,
 * a page title and the date.
 * @param {object} project
 * @param {{fills?: object[], pads?: object[], date?: string}} [options] date as YYYY-MM-DD (default today)
 * @returns {Promise<Uint8Array>}
 */
export async function buildPdf(project, options = {}) {
  const {date = new Date().toISOString().slice(0, 10)} = options;
  const [{jsPDF}, {svg2pdf}] = await Promise.all([import("jspdf"), import("svg2pdf.js")]);
  const doc = new jsPDF({orientation: PDF_WIDE, unit: "mm", format: "a4"});
  const pages = [
    {title: "Schematic", svg: schematicPrintSvg(project)},
    {title: "Board, top side", svg: boardPrintSvg(project, {...options, side: "top"})},
    {title: "Board, bottom side (mirrored)", svg: boardPrintSvg(project, {...options, side: "bottom"})},
  ];
  const area = {x: PAGE_MARGIN, y: PAGE_MARGIN + TITLE_BAND, w: PAGE.w - 2 * PAGE_MARGIN, h: PAGE.h - 2 * PAGE_MARGIN - TITLE_BAND};
  for (const [index, page] of pages.entries()) {
    if (index > 0) doc.addPage("a4", PDF_WIDE);
    doc.setFontSize(TITLE_SIZE);
    doc.text(`${project.name ?? "Untitled"} - ${page.title}`, PAGE_MARGIN, PAGE_MARGIN + TITLE_BAND / 2);
    doc.setFontSize(FOOTER_SIZE);
    doc.text(`${date}   page ${index + 1} of ${pages.length}`, PAGE.w - PAGE_MARGIN, PAGE.h - PAGE_MARGIN / 2, {align: "right"});
    const {w, h} = viewBoxSize(page.svg);
    await drawSvg(doc, svg2pdf, page.svg, fitInto(w, h, area));
  }
  return new Uint8Array(doc.output("arraybuffer"));
}
