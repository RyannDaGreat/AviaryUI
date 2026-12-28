/**
 * Schematic to SVG text. Used for the on-screen sheet (styled by the CSS variables below) and for the SVG/PDF print (standalone, with SCH_CSS).
 * Units: schematic units (10 per 100 mil grid square), y down. Rotation is counter-clockwise quarter turns.
 */
import {symbolById, partPoint, powerGraphics} from "./symbols.js";
import {bbox, growBox, round} from "./geom.js";
import {buildNetlist} from "./netlist.js";

const FIELD_SIZE = 6;  // reference and value text height, units
const PIN_NUMBER_SIZE = 4;  // pin number text height, units
const LABEL_SIZE = 6;
const JUNCTION_RADIUS = 1.6;
const NO_CONNECT_ARM = 2.5;
const SHEET_MARGIN = 20;  // units around the drawing in a print
const FIELD_GAP = 3;  // units between a symbol and its reference text
const ERC_RADIUS = 5;

/** Standalone styling for prints (the app overrides these variables with its theme). */
export const SCH_CSS = `
.sch{--sch-wire:#1b8a3c;--sch-body:#8a1f1f;--sch-fill:#fff8d6;--sch-text:#1a1a1a;--sch-field:#2a4f8f;--sch-pin:#8a1f1f;--sch-label:#1a6b8a;--sch-power:#8a1f1f;--sch-select:#d9791b;--sch-error:#d12;--sch-warn:#c80;--sch-hl:#e0207a}
.sch .w{stroke:var(--sch-wire);stroke-width:1.2;fill:none;stroke-linecap:round;stroke-linejoin:round}
.sch .b{stroke:var(--sch-body);stroke-width:1.1;fill:none;stroke-linecap:round;stroke-linejoin:round}
.sch .b.f{fill:var(--sch-body)}
.sch .ic .b:first-child{fill:var(--sch-fill)}
.sch .t{fill:var(--sch-text);font-family:sans-serif}
.sch .fld{fill:var(--sch-field);font-family:sans-serif}
.sch .pn{fill:var(--sch-pin);font-family:sans-serif}
.sch .lab{fill:var(--sch-label);font-family:sans-serif}
.sch .pwr .b{stroke:var(--sch-power)}
.sch .pwr .t{fill:var(--sch-power)}
.sch .j{fill:var(--sch-wire)}
.sch .nc{stroke:var(--sch-error);stroke-width:1;fill:none}
.sch .sel .b,.sch .sel.w,.sch .sel .w{stroke:var(--sch-select)}
.sch .sel .t,.sch .sel .fld,.sch .sel .lab{fill:var(--sch-select)}
.sch .hl.w,.sch .hl .w{stroke:var(--sch-hl);stroke-width:2}
.sch .erc-error{fill:none;stroke:var(--sch-error);stroke-width:1.2}
.sch .erc-warning{fill:none;stroke:var(--sch-warn);stroke-width:1.2}
`;

const n = v => String(round(v, 3));
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));

/** Pure function. The transform attribute for a symbol placed at (x, y), turned and mirrored like partPoint does. @example partTransform({x: 10, y: 20, rot: 90}) // 'translate(10 20) rotate(-90)' */
export function partTransform(part) {
  return `translate(${n(part.x)} ${n(part.y)})${part.rot ? ` rotate(${-part.rot})` : ""}${part.mirror ? " scale(-1 1)" : ""}`;
}

/** Pure function. Symbol graphics as SVG markup in symbol space. */
function graphicsSvg(g) {
  return g.map(item => {
    if (item.d) return `<path class="b${item.fill ? " f" : ""}" d="${item.d}"/>`;
    if (item.circle) { const [cx, cy, r] = item.circle; return `<circle class="b${item.fill ? " f" : ""}" cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"/>`; }
    const [x, y, s, size, anchor, rot] = item.text;
    return `<text class="t" x="${n(x)}" y="${n(y)}" font-size="${size}" text-anchor="${anchor}" dominant-baseline="central"${rot ? ` transform="rotate(${rot} ${n(x)} ${n(y)})"` : ""}>${esc(s)}</text>`;
  }).join("");
}

/**
 * Pure function. World-space box of a part's symbol (its bounds, turned and mirrored).
 * @example partBox({symbol: 'R', x: 0, y: 0}).x1 // -8
 */
export function partBox(part) {
  const b = symbolById(part.symbol).bounds;
  return bbox([[b.x1, b.y1], [b.x2, b.y1], [b.x2, b.y2], [b.x1, b.y2]].map(p => partPoint(p, part)));
}

/** Pure function. Where the reference and value texts sit and how they are anchored. */
function fieldPlaces(part) {
  const symbol = symbolById(part.symbol), box = partBox(part), body = symbol.body;
  const corners = bbox([[body.x1, body.y1], [body.x2, body.y2]].map(p => partPoint(p, part)));
  const [ox, oy] = part.fieldOffset ?? [0, 0];
  const wide = box.x2 - box.x1 > box.y2 - box.y1;
  if (symbol.ic) return {ref: {x: corners.x1 + ox, y: box.y1 - FIELD_GAP + oy, anchor: "start"}, value: {x: corners.x1 + ox, y: box.y2 + FIELD_GAP + FIELD_SIZE + oy, anchor: "start"}};
  if (wide) return {ref: {x: (box.x1 + box.x2) / 2 + ox, y: box.y1 - FIELD_GAP + oy, anchor: "middle"}, value: {x: (box.x1 + box.x2) / 2 + ox, y: box.y2 + FIELD_GAP + FIELD_SIZE + oy, anchor: "middle"}};
  return {ref: {x: box.x2 + FIELD_GAP + ox, y: (box.y1 + box.y2) / 2 - FIELD_SIZE / 2 + oy, anchor: "start"}, value: {x: box.x2 + FIELD_GAP + ox, y: (box.y1 + box.y2) / 2 + FIELD_SIZE * 0.9 + oy, anchor: "start"}};
}

/**
 * Pure function. The text position of a net label, anchored at its connection point; rot is 0 (text to the right), 90, 180 or 270 (counter-clockwise).
 * @example labelPlace({x: 10, y: 10, rot: 180}).anchor // 'end'
 */
export function labelPlace(label) {
  const rot = ((label.rot ?? 0) % 360 + 360) % 360;
  return {rot, anchor: rot === 180 ? "end" : "start", dx: rot === 180 ? -3 : 3, dy: -2};
}

/**
 * Pure function. Bounding box of everything on the sheet.
 * @param {object} schematic
 * @returns {{x1: number, y1: number, x2: number, y2: number}}
 * @example sheetBox({parts: [], wires: [], labels: [], powers: [], noconnects: [], texts: []}) // {x1: 0, y1: 0, x2: 100, y2: 100}
 */
export function sheetBox(schematic) {
  const pts = [];
  for (const part of schematic.parts) { const b = partBox(part); pts.push([b.x1, b.y1], [b.x2, b.y2]); const f = fieldPlaces(part); pts.push([f.ref.x, f.ref.y - 6], [f.value.x + 24, f.value.y + 3]); }
  schematic.wires.forEach(w => pts.push(...w.pts));
  schematic.labels.forEach(l => pts.push([l.x, l.y], [l.x + 30, l.y]));
  schematic.powers.forEach(p => pts.push([p.x, p.y - 16], [p.x, p.y + 16]));
  (schematic.texts ?? []).forEach(t => pts.push([t.x, t.y], [t.x + String(t.text).length * 4, t.y + 6]));
  return pts.length ? bbox(pts) : {x1: 0, y1: 0, x2: 100, y2: 100};
}

/**
 * Pure function. Render the sheet.
 * @param {object} schematic
 * @param {object} [options]
 * @param {Set<string>} [options.selected] uids drawn as selected
 * @param {string|null} [options.highlightNet] net name whose wires are highlighted
 * @param {object} [options.netlist] from buildNetlist
 * @param {object[]} [options.erc] ERC results to mark
 * @param {boolean} [options.standalone] wrap as a complete SVG with styling for printing
 * @returns {{svg: string, body: string, box: object}}
 * @example renderSchematicSvg({parts: [], wires: [], labels: [], powers: [], noconnects: [], texts: []}).box // {x1: 0, y1: 0, x2: 100, y2: 100}
 */
export function renderSchematicSvg(schematic, options = {}) {
  const {selected = new Set(), highlightNet = null, erc = [], standalone = false} = options;
  const netlist = options.netlist ?? buildNetlist(schematic);
  const out = [];
  const key = (x, y) => `${Math.round(x * 100) / 100},${Math.round(y * 100) / 100}`;
  for (const wire of schematic.wires) {
    const net = netlist.pointNet.get(key(...wire.pts[0]));
    const cls = `w${selected.has(wire.uid) ? " sel" : ""}${highlightNet && net === highlightNet ? " hl" : ""}`;
    out.push(`<polyline class="${cls}" data-uid="${wire.uid}" points="${wire.pts.map(p => `${n(p[0])},${n(p[1])}`).join(" ")}"/>`);
  }
  for (const [x, y] of netlist.junctions) out.push(`<circle class="j" cx="${n(x)}" cy="${n(y)}" r="${JUNCTION_RADIUS}"/>`);
  for (const part of schematic.parts) {
    const symbol = symbolById(part.symbol), sel = selected.has(part.uid) ? " sel" : "";
    out.push(`<g class="part${symbol.ic ? " ic" : ""}${sel}" data-uid="${part.uid}" transform="${partTransform(part)}">${graphicsSvg(symbol.g)}</g>`);
    if (symbol.ic) {
      for (const pin of symbol.pins) {
        const inward = {L: [1, 0], R: [-1, 0], T: [0, 1], B: [0, -1]}[pin.side];
        const [ix, iy] = [inward[0] * (part.mirror ? -1 : 1), inward[1]];
        const [rx, ry] = partPoint([pin.x + ix * 7, pin.y + iy * 7 - (pin.side === "L" || pin.side === "R" ? 2.2 : 0)], part);
        out.push(`<text class="pn" x="${n(rx)}" y="${n(ry)}" font-size="${PIN_NUMBER_SIZE}" text-anchor="middle" dominant-baseline="central">${esc(pin.num)}</text>`);
      }
    }
    const places = fieldPlaces(part);
    if (part.ref) out.push(`<text class="fld${sel}" data-uid="${part.uid}" x="${n(places.ref.x)}" y="${n(places.ref.y)}" font-size="${FIELD_SIZE}" text-anchor="${places.ref.anchor}">${esc(part.ref)}</text>`);
    if (part.value) out.push(`<text class="fld${sel}" data-uid="${part.uid}" x="${n(places.value.x)}" y="${n(places.value.y)}" font-size="${FIELD_SIZE}" text-anchor="${places.value.anchor}">${esc(part.value)}</text>`);
  }
  for (const p of schematic.powers) {
    const sel = selected.has(p.uid) ? " sel" : "";
    out.push(`<g class="pwr${sel}" data-uid="${p.uid}" transform="translate(${n(p.x)} ${n(p.y)})${p.rot ? ` rotate(${-p.rot})` : ""}">${graphicsSvg(powerGraphics(p.net))}</g>`);
  }
  for (const l of schematic.labels) {
    const place = labelPlace(l), sel = selected.has(l.uid) ? " sel" : "";
    const vertical = place.rot === 90 || place.rot === 270;
    const turn = place.rot === 90 ? -90 : place.rot === 270 ? 90 : 0;
    out.push(`<g class="${sel}" data-uid="${l.uid}"><circle class="j" cx="${n(l.x)}" cy="${n(l.y)}" r="1.1"/><text class="lab" x="${n(l.x + (vertical ? 0 : place.dx))}" y="${n(l.y + (vertical ? 0 : 0))}" font-size="${LABEL_SIZE}" text-anchor="${vertical ? (place.rot === 90 ? "start" : "end") : place.anchor}" dominant-baseline="central"${vertical ? ` transform="rotate(${turn} ${n(l.x)} ${n(l.y)}) translate(3 0)"` : ""}>${esc(l.name)}</text></g>`);
  }
  for (const c of schematic.noconnects ?? []) out.push(`<path class="nc" d="M${n(c.x - NO_CONNECT_ARM)} ${n(c.y - NO_CONNECT_ARM)} L${n(c.x + NO_CONNECT_ARM)} ${n(c.y + NO_CONNECT_ARM)} M${n(c.x + NO_CONNECT_ARM)} ${n(c.y - NO_CONNECT_ARM)} L${n(c.x - NO_CONNECT_ARM)} ${n(c.y + NO_CONNECT_ARM)}"/>`);
  for (const t of schematic.texts ?? []) out.push(`<text class="t${selected.has(t.uid) ? " sel" : ""}" data-uid="${t.uid}" x="${n(t.x)}" y="${n(t.y)}" font-size="${t.size ?? 8}" dominant-baseline="hanging">${esc(t.text)}</text>`);
  for (const e of erc.filter(item => item.x !== undefined)) out.push(`<circle class="erc-${e.severity}" cx="${n(e.x)}" cy="${n(e.y)}" r="${ERC_RADIUS}"/>`);
  const box = sheetBox(schematic), body = out.join("");
  if (!standalone) return {svg: body, body, box};
  const m = growBox(box, SHEET_MARGIN);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="sch" viewBox="${n(m.x1)} ${n(m.y1)} ${n(m.x2 - m.x1)} ${n(m.y2 - m.y1)}"><style>${SCH_CSS}</style><rect x="${n(m.x1)}" y="${n(m.y1)}" width="${n(m.x2 - m.x1)}" height="${n(m.y2 - m.y1)}" fill="#fff"/>${body}</svg>`;
  return {svg, body, box};
}
