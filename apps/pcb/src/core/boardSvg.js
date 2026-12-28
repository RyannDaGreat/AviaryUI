/**
 * Board to SVG text. Used for the on-screen editor, the SVG and PDF prints, the 3D textures and the Gerber comparison.
 * Drawn from layerPrimitives, so it matches the files exactly.
 */
import {layerPrimitives, ROUND_RECT_RATIO} from "./primitives.js";
import {placedPads} from "./board.js";
import {copperLayers} from "./model.js";
import {bbox, round} from "./geom.js";

/** Default layer look in the editor (KiCad-like). `color` is the fill/stroke, `opacity` how much shows through. */
export const LAYER_STYLE = Object.freeze({
  "F.Cu": {color: "#c83434", opacity: 0.85}, "In1.Cu": {color: "#c2a600", opacity: 0.8}, "In2.Cu": {color: "#b248b2", opacity: 0.8}, "B.Cu": {color: "#4d7fc4", opacity: 0.85},
  "F.Mask": {color: "#7d1fb3", opacity: 0.35}, "B.Mask": {color: "#2f8f2f", opacity: 0.35}, "F.Paste": {color: "#a8a8a8", opacity: 0.6}, "B.Paste": {color: "#5a8f9a", opacity: 0.6},
  "F.SilkS": {color: "#ece9a8", opacity: 1}, "B.SilkS": {color: "#e6a9c3", opacity: 1}, "Edge.Cuts": {color: "#e6e24a", opacity: 1}, Board: {color: "#1d3a2c", opacity: 1},
});
const HOLE_COLOR = "#0b0d10";
const RATSNEST_COLOR = "#d8d8d8";
const DIM_OPACITY = 0.25;  // other nets while one is highlighted

/** Pure function. Number to short text for SVG attributes. @example n(1.23456789) // '1.2346' */
const n = v => String(round(v, 4));
/** Pure function. XML-escape text. @example esc('a<b') // 'a&lt;b' */
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));

/** Pure function. One primitive as SVG markup in the given colour. */
function primitiveSvg(p, color, extra = "") {
  if (p.t === "flash") {
    if (p.shape === "circle" && Math.abs(p.w - p.h) < 1e-9) return `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(p.w / 2)}" fill="${color}"${extra}/>`;
    const rx = p.shape === "oval" || p.shape === "circle" ? Math.min(p.w, p.h) / 2 : p.shape === "roundrect" ? Math.min(p.w, p.h) * ROUND_RECT_RATIO : 0;
    return `<rect x="${n(p.x - p.w / 2)}" y="${n(p.y - p.h / 2)}" width="${n(p.w)}" height="${n(p.h)}" rx="${n(rx)}" fill="${color}"${extra}/>`;
  }
  if (p.t === "draw") return `<polyline points="${p.pts.map(q => `${n(q[0])},${n(q[1])}`).join(" ")}" fill="none" stroke="${color}" stroke-width="${n(p.w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
  const ring = pts => `M${pts.map(q => `${n(q[0])} ${n(q[1])}`).join("L")}Z`;
  return `<path d="${ring(p.outer)}${p.holes.map(ring).join("")}" fill="${color}" fill-rule="evenodd"${extra}/>`;
}

/**
 * Pure function. Board as SVG.
 * @param {object} board
 * @param {Record<string, object>} custom project.library.footprints
 * @param {object} [options]
 * @param {object[]} [options.fills] from fillZones
 * @param {object[]} [options.pads] from placedPads
 * @param {string[]} [options.layers] draw these, in this order (default: copper bottom to top, silk, edge). Pseudo-layer "Board" fills the outline.
 * @param {'top'|'bottom'} [options.view] bottom mirrors left to right, as if the board were turned over
 * @param {Record<string, {color?: string, opacity?: number}>} [options.style] per-layer overrides of LAYER_STYLE
 * @param {string|null} [options.highlightNet] draw this net bright and dim the rest
 * @param {boolean} [options.holes] draw drill holes (default true)
 * @param {boolean} [options.padNumbers] write pad numbers
 * @param {object[]} [options.ratsnest] lines [{net, a, b}] to draw
 * @param {number} [options.margin] mm around the board in the viewBox
 * @param {string|null} [options.background] page colour for the standalone file (null: transparent)
 * @param {number} [options.pxPerMm] when set, width and height attributes are written (standalone image); otherwise the SVG scales to its box
 * @returns {{svg: string, body: string, viewBox: {x: number, y: number, w: number, h: number}}} body is the inner markup without the svg tag
 * @example renderBoardSvg({layers: 2, outline: [[0, 0], [10, 0], [10, 5], [0, 5]], footprints: [], tracks: [], vias: [], zones: [], texts: [], lines: [], rules: {maskExpansion: 0.05, silkWidth: 0.15}}, {}).viewBox // {x: -2, y: -2, w: 14, h: 9}
 */
export function renderBoardSvg(board, custom = {}, options = {}) {
  const {fills = [], view = "top", highlightNet = null, holes = true, padNumbers = false, ratsnest = [], margin = 2, background = null, pxPerMm = null} = options;
  const pads = options.pads ?? placedPads(board, custom);
  const prims = layerPrimitives(board, custom, {pads, fills});
  const copper = copperLayers(board);
  const bottomUp = [...copper].reverse(), order = view === "bottom" ? [...copper] : bottomUp;
  const layers = options.layers ?? [...order, "F.SilkS", "B.SilkS", "Edge.Cuts"];
  const style = l => ({...LAYER_STYLE[l], ...options.style?.[l]});
  const box = bbox(board.outline);
  const viewBox = {x: round(box.x1 - margin, 3), y: round(box.y1 - margin, 3), w: round(box.x2 - box.x1 + 2 * margin, 3), h: round(box.y2 - box.y1 + 2 * margin, 3)};
  const parts = [];
  for (const layer of layers) {
    const {color, opacity} = style(layer);
    let body;
    if (layer === "Board") body = `<polygon points="${board.outline.map(q => `${n(q[0])},${n(q[1])}`).join(" ")}" fill="${color}"/>`;
    else {
      body = (prims.get(layer) ?? []).map(p => {
        const dim = highlightNet !== null && p.net !== highlightNet && layer.endsWith(".Cu") ? ` opacity="${DIM_OPACITY}"` : "";
        return primitiveSvg(p, color, dim);
      }).join("");
    }
    if (body) parts.push(`<g class="layer" data-layer="${layer}" opacity="${opacity}">${body}</g>`);
  }
  if (holes) {
    const drillMarks = [];
    for (const v of board.vias) drillMarks.push(`<circle cx="${n(v.x)}" cy="${n(v.y)}" r="${n(v.drill / 2)}"/>`);
    for (const p of pads.filter(q => q.drill)) {
      const slot = p.drillH && p.drillH !== p.drill;
      drillMarks.push(slot ? `<rect x="${n(p.x - p.drill / 2)}" y="${n(p.y - p.drillH / 2)}" width="${n(p.drill)}" height="${n(p.drillH)}" rx="${n(Math.min(p.drill, p.drillH) / 2)}"/>` : `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(p.drill / 2)}"/>`);
    }
    parts.push(`<g class="holes" fill="${HOLE_COLOR}">${drillMarks.join("")}</g>`);
  }
  if (padNumbers) {
    parts.push(`<g class="pad-numbers" fill="#ffffff" font-family="sans-serif" text-anchor="middle" dominant-baseline="central" pointer-events="none">${pads.filter(p => p.n && p.layers.includes(view === "bottom" ? "B.Cu" : "F.Cu")).map(p => `<text x="${n(p.x)}" y="${n(p.y)}" font-size="${n(Math.min(p.w, p.h, 1) * 0.7)}"${view === "bottom" ? ` transform="scale(-1 1)" transform-origin="${n(p.x)} ${n(p.y)}"` : ""}>${esc(p.n)}</text>`).join("")}</g>`);
  }
  if (ratsnest.length) parts.push(`<g class="ratsnest" stroke="${RATSNEST_COLOR}" stroke-width="0.08" stroke-dasharray="0.3 0.2" opacity="0.8">${ratsnest.map(r => `<line x1="${n(r.a[0])}" y1="${n(r.a[1])}" x2="${n(r.b[0])}" y2="${n(r.b[1])}"/>`).join("")}</g>`);
  const flipped = view === "bottom" ? `<g transform="translate(${n(box.x1 + box.x2)} 0) scale(-1 1)">${parts.join("")}</g>` : parts.join("");
  const size = pxPerMm ? ` width="${n(viewBox.w * pxPerMm)}" height="${n(viewBox.h * pxPerMm)}"` : "";
  const bg = background ? `<rect x="${viewBox.x}" y="${viewBox.y}" width="${viewBox.w}" height="${viewBox.h}" fill="${background}"/>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}"${size}>${bg}${flipped}</svg>`;
  return {svg, body: flipped, viewBox};
}
