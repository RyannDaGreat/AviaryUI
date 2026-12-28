/**
 * Footprint library: every footprint is generated from its id, so the library is a function, not a pile of data.
 * A footprint is plain JSON, so the footprint editor and the project file store it the same way:
 *   {id, name, desc, family, kind: 'smd'|'tht', pads, silk, courtyard, body, ref}
 *   pads    [{n, x, y, shape: 'rect'|'roundrect'|'circle'|'oval', w, h, rot?, drill?, drillH?, side: 'top'|'through', paste?: false, npth?: true}]
 *           Pad numbers (n) are strings and match the symbol's pin numbers. Several pads may share a number (a tab, a shield).
 *           drill is the hole diameter (round); with drillH the hole is a slot drill x by drillH. x, y are mm, y down.
 *   silk    [{t: 'line', x1, y1, x2, y2} | {t: 'circle', cx, cy, r} | {t: 'text', x, y, s, size}] on the front silkscreen, stroke --silkWidth
 *   courtyard  {x1, y1, x2, y2} the space the part needs around it
 *   body    {w, l, h, color, shape: 'box'|'cyl', z?} the 3D body: w along x, l along y, h up, in mm
 *   family  3D look: chip, sot, soic, qfp, qfn, dip, axial, radial, header, to92, to220, led5, usbc, switch, crystal, pot, terminal, jack, buzzer, tactile
 * Footprint-local coordinates: mm, y down, origin at the part's centre, seen from above.
 */
import {round} from "./geom.js";

export const SILK_WIDTH = 0.15;  // front silkscreen stroke, mm: the common minimum a board house prints
const COURTYARD_MARGIN = 0.25;  // courtyard excess around the body, mm (IPC-7351 nominal)

/** Pure function. A pad record with defaults. @example pad('1', 0, 0, 'rect', 1, 2) // {n: '1', x: 0, y: 0, shape: 'rect', w: 1, h: 2, side: 'top'} */
const pad = (n, x, y, shape, w, h, extra = {}) => ({n: String(n), x: round(x), y: round(y), shape, w, h, side: "top", ...extra});
/** Pure function. A through-hole pad. @example thPad('1', 0, 0, 'circle', 1.6, 0.8).drill // 0.8 */
const thPad = (n, x, y, shape, w, h, drill, extra = {}) => pad(n, x, y, shape, w, h, {side: "through", drill, ...extra});
/** Pure function. A silkscreen line. */
const line = (x1, y1, x2, y2) => ({t: "line", x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2)});
/** Pure function. Silk rectangle as four lines. @example rectSilk(-1, -1, 1, 1).length // 4 */
const rectSilk = (x1, y1, x2, y2) => [line(x1, y1, x2, y1), line(x2, y1, x2, y2), line(x2, y2, x1, y2), line(x1, y2, x1, y1)];
/** Pure function. Courtyard from the extremes of pads and the body. */
const courtyardOf = (pads, body, margin = COURTYARD_MARGIN) => {
  const xs = [], ys = [];
  for (const p of pads) { xs.push(p.x - p.w / 2, p.x + p.w / 2); ys.push(p.y - p.h / 2, p.y + p.h / 2); }
  xs.push(-body.w / 2, body.w / 2); ys.push(-body.l / 2, body.l / 2);
  return {x1: round(Math.min(...xs) - margin), y1: round(Math.min(...ys) - margin), x2: round(Math.max(...xs) + margin), y2: round(Math.max(...ys) + margin)};
};
/** Pure function. Assemble a footprint and derive its kind and courtyard. */
const make = (id, name, desc, family, pads, silk, body, extra = {}) => ({
  id, name, desc, family, kind: pads.some(p => p.side === "through") ? "tht" : "smd", pads, silk, body,
  courtyard: courtyardOf(pads, body), ref: {x: 0, y: round(-(Math.max(body.l, ...pads.map(p => Math.abs(p.y) + p.h / 2)) / 2) - 0.9)}, ...extra,
});

/* ---------- chip passives and diodes ---------- */
// size code -> [pad centre offset, pad w, pad h, body l, body w, body h] in mm (IPC-7351 nominal density)
const CHIP = {
  "0402": [0.51, 0.54, 0.64, 1.0, 0.5, 0.35],
  "0603": [0.825, 0.8, 0.95, 1.6, 0.8, 0.45],
  "0805": [0.95, 1.0, 1.45, 2.0, 1.25, 0.55],
  "1206": [1.5, 1.2, 1.75, 3.2, 1.6, 0.6],
  "1210": [1.5, 1.2, 2.7, 3.2, 2.5, 0.6],
};
const CHIP_COLOR = {R: "#1c1c1c", C: "#a8814f", L: "#6b6b6b", LED: "#ddd8c0", D: "#1c1c1c", FB: "#1c1c1c"};

/** Pure function. A two-pad chip footprint such as R_0603 or LED_0805. @example chipFootprint('R', '0603').pads.length // 2 */
function chipFootprint(prefix, size) {
  const spec = CHIP[size];
  if (!spec) throw new Error(`Unknown chip size ${size}`);
  const [off, w, h, bl, bw, bh] = spec;
  const pads = [pad(1, -off, 0, "roundrect", w, h), pad(2, off, 0, "roundrect", w, h)];
  const gap = off - w / 2 - 0.2;  // silk stays clear of the pads
  const silk = size === "0402" ? [] : [line(-gap, -bw / 2 - 0.1, gap, -bw / 2 - 0.1), line(-gap, bw / 2 + 0.1, gap, bw / 2 + 0.1)];
  if (prefix === "LED" || prefix === "D") silk.push(line(-off - w / 2 - 0.25, -h / 2, -off - w / 2 - 0.25, h / 2));  // bar on the cathode side (pad 1)
  const names = {R: "Resistor", C: "Capacitor", L: "Inductor", LED: "LED", D: "Diode", FB: "Ferrite bead"};
  return make(`${prefix}_${size}`, `${names[prefix]} ${size}`, `${names[prefix]}, ${size} chip, surface mount`, "chip", pads, silk, {w: bl, l: bw, h: bh, color: CHIP_COLOR[prefix], shape: "box"});
}

/** Pure function. SMD diode packages. @example smdDiode('SOD-123').pads.length // 2 */
function smdDiode(id) {
  const spec = {"SOD-123": [1.65, 0.9, 1.2, 2.7, 1.6, 1.0], "SOD-323": [1.05, 0.6, 0.9, 1.7, 1.25, 0.9], "SMA": [2.0, 1.5, 1.8, 4.3, 2.6, 2.1]}[id];
  if (!spec) throw new Error(`Unknown diode package ${id}`);
  const [off, w, h, bl, bw, bh] = spec;
  const silk = [line(-off + w / 2 + 0.1, -bw / 2 - 0.15, off - w / 2 - 0.1, -bw / 2 - 0.15), line(-off + w / 2 + 0.1, bw / 2 + 0.15, off - w / 2 - 0.1, bw / 2 + 0.15), line(-off - w / 2 - 0.2, -h / 2, -off - w / 2 - 0.2, h / 2)];
  return make(id, `Diode ${id}`, `Diode, ${id} package, surface mount. Pad 1 is the cathode (the bar).`, "chip", [pad(1, -off, 0, "rect", w, h), pad(2, off, 0, "rect", w, h)], silk, {w: bl, l: bw, h: bh, color: "#1c1c1c", shape: "box"});
}

/** Pure function. SOT-23 family. @example sot23(3).pads.map(p => p.n) // ['1', '2', '3'] */
function sot23(count) {
  const pads = count === 3
    ? [pad(1, -1.1, -0.95, "rect", 1.0, 0.6), pad(2, -1.1, 0.95, "rect", 1.0, 0.6), pad(3, 1.1, 0, "rect", 1.0, 0.6)]
    : [pad(1, -1.1, -0.95, "rect", 1.1, 0.6), pad(2, -1.1, 0, "rect", 1.1, 0.6), pad(3, -1.1, 0.95, "rect", 1.1, 0.6), pad(4, 1.1, 0.95, "rect", 1.1, 0.6), pad(5, 1.1, -0.95, "rect", 1.1, 0.6)];
  const silk = [line(-1.9, -1.55, 1.0, -1.55), line(-1.0, 1.55, 1.0, 1.55)];  // lines sit beyond the pad rows; the longer top line marks pin 1
  return make(count === 3 ? "SOT-23" : "SOT-23-5", `SOT-23-${count}`, `Small outline transistor package, ${count} pins`, "sot", pads, silk, {w: 1.3, l: 2.9, h: 1.0, color: "#1c1c1c", shape: "box"});
}

/** Pure function. SOT-223 with its tab (pad 2 appears twice: pin and tab). @example sot223().pads.length // 4 */
function sot223() {
  const pads = [pad(1, -2.3, 3.15, "rect", 1.5, 2.0), pad(2, 0, 3.15, "rect", 1.5, 2.0), pad(3, 2.3, 3.15, "rect", 1.5, 2.0), pad(2, 0, -3.15, "rect", 3.4, 2.2)];
  return make("SOT-223", "SOT-223", "Power transistor / regulator package with a heat tab (the tab is pin 2)", "sot", pads, rectSilk(-3.3, -1.7, 3.3, 1.7), {w: 6.5, l: 3.5, h: 1.6, color: "#1c1c1c", shape: "box"});
}

/** Pure function. Dual-row SMD packages SOIC-N and TSSOP-N. @example smdDual('SOIC', 8).pads.length // 8 */
function smdDual(kind, count) {
  const spec = {SOIC: {pitch: 1.27, cx: 2.475, w: 1.975, h: 0.6, bodyW: 3.9, family: "soic"}, TSSOP: {pitch: 0.65, cx: 2.8, w: 1.5, h: 0.4, bodyW: 4.4, family: "soic"}}[kind];
  const rows = count / 2, bodyL = (rows - 1) * spec.pitch + (kind === "SOIC" ? 1.6 : 1.0);
  const pads = [];
  for (let i = 0; i < rows; i++) {
    const y = (i - (rows - 1) / 2) * spec.pitch;
    pads.push(pad(i + 1, -spec.cx, y, "roundrect", spec.w, spec.h), pad(count - i, spec.cx, y, "roundrect", spec.w, spec.h));
  }
  const silk = [line(-spec.bodyW / 2 + 0.1, -bodyL / 2, spec.bodyW / 2 - 0.1, -bodyL / 2), line(-spec.bodyW / 2 + 0.1, bodyL / 2, spec.bodyW / 2 - 0.1, bodyL / 2), {t: "circle", cx: -spec.bodyW / 2 + 0.5, cy: -bodyL / 2 + 0.55, r: 0.2}];
  return make(`${kind}-${count}`, `${kind}-${count}`, `${kind === "SOIC" ? "Small outline IC" : "Thin shrink small outline IC"}, ${count} pins, ${spec.pitch} mm pitch`, spec.family, pads, silk, {w: spec.bodyW, l: bodyL, h: 1.6, color: "#1c1c1c", shape: "box"});
}

/** Pure function. Quad flat packages (TQFP-N, 4 sides, counter-clockwise from the top-left like every datasheet). @example qfp(32).pads.length // 32 */
function qfp(count) {
  const spec = {32: {pitch: 0.8, body: 7, ring: 4.25, w: 1.5, h: 0.55}, 44: {pitch: 0.8, body: 10, ring: 5.7, w: 1.5, h: 0.55}, 48: {pitch: 0.5, body: 7, ring: 4.25, w: 1.5, h: 0.3}, 64: {pitch: 0.5, body: 10, ring: 5.7, w: 1.5, h: 0.3}}[count];
  if (!spec) throw new Error(`Unknown TQFP size ${count}`);
  const per = count / 4, pads = [];
  for (let i = 0; i < per; i++) {
    const o = (i - (per - 1) / 2) * spec.pitch;
    pads.push(pad(i + 1, -spec.ring, o, "roundrect", spec.w, spec.h));  // left side, top to bottom
    pads.push(pad(per + i + 1, o, spec.ring, "roundrect", spec.h, spec.w));  // bottom, left to right
    pads.push(pad(2 * per + i + 1, spec.ring, -o, "roundrect", spec.w, spec.h));  // right side, bottom to top
    pads.push(pad(3 * per + i + 1, -o, -spec.ring, "roundrect", spec.h, spec.w));  // top, right to left
  }
  const e = spec.body / 2;
  const k = 0.3;  // corner marks stay short so they never reach a pad
  const silk = [line(-e, -e + k, -e, -e), line(-e, -e, -e + k, -e), line(e, -e, e, -e + k), line(e - k, -e, e, -e), line(e, e - k, e, e), line(e - k, e, e, e), line(-e, e - k, -e, e), line(-e, e, -e + k, e), {t: "circle", cx: -e + 1.0, cy: -e + 1.0, r: 0.3}];
  return make(`TQFP-${count}`, `TQFP-${count}`, `Thin quad flat pack, ${count} pins, ${spec.pitch} mm pitch, ${spec.body} mm body`, "qfp", pads.sort((a, b) => Number(a.n) - Number(b.n)), silk, {w: spec.body, l: spec.body, h: 1.2, color: "#1c1c1c", shape: "box"});
}

/** Pure function. Quad flat no-lead packages with an exposed pad (pad N+1). @example qfn(24).pads.length // 25 */
function qfn(count) {
  const spec = {16: {pitch: 0.5, body: 3, ep: 1.7}, 24: {pitch: 0.5, body: 4, ep: 2.6}, 32: {pitch: 0.5, body: 5, ep: 3.4}}[count];
  if (!spec) throw new Error(`Unknown QFN size ${count}`);
  const per = count / 4, ring = spec.body / 2 + 0.05, pads = [], len = 0.8, wid = 0.28;
  for (let i = 0; i < per; i++) {
    const o = (i - (per - 1) / 2) * spec.pitch;
    pads.push(pad(i + 1, -ring, o, "roundrect", len, wid), pad(per + i + 1, o, ring, "roundrect", wid, len), pad(2 * per + i + 1, ring, -o, "roundrect", len, wid), pad(3 * per + i + 1, -o, -ring, "roundrect", wid, len));
  }
  pads.sort((a, b) => Number(a.n) - Number(b.n));
  pads.push(pad(count + 1, 0, 0, "rect", spec.ep, spec.ep));
  const e = spec.body / 2 + 0.1;
  return make(`QFN-${count}`, `QFN-${count}`, `Quad flat no-lead, ${count} pins plus an exposed pad under the body, ${spec.pitch} mm pitch`, "qfn", pads,
    [line(-e, -e + 0.5, -e, -e), line(-e, -e, -e + 0.5, -e), line(e, -e, e, -e + 0.5), line(e, e, e - 0.5, e), line(-e, e, -e, e - 0.5)], {w: spec.body, l: spec.body, h: 0.9, color: "#1c1c1c", shape: "box"});
}

/** Pure function. Through-hole dual in-line package. @example dip(8).pads[0].shape // 'rect' */
function dip(count, wide = false) {
  const rows = count / 2, span = wide ? 15.24 : 7.62, pads = [];
  for (let i = 0; i < rows; i++) {
    const y = (i - (rows - 1) / 2) * 2.54;
    pads.push(thPad(i + 1, -span / 2, y, i === 0 ? "rect" : "circle", 1.6, 1.6, 0.8), thPad(count - i, span / 2, y, "circle", 1.6, 1.6, 0.8));
  }
  const bl = rows * 2.54, bw = wide ? 13.6 : 6.4;
  const sw = span - 2.2;  // silk body sits between the two pad rows, clear of the copper
  const silk = [line(-sw / 2, -bl / 2, -1.2, -bl / 2), line(1.2, -bl / 2, sw / 2, -bl / 2), line(sw / 2, -bl / 2, sw / 2, bl / 2), line(sw / 2, bl / 2, -sw / 2, bl / 2), line(-sw / 2, bl / 2, -sw / 2, -bl / 2), {t: "circle", cx: 0, cy: -bl / 2, r: 1.2}];
  const suffix = wide ? "W15.24mm" : "W7.62mm";
  return make(`DIP-${count}_${suffix}`, `DIP-${count}${wide ? " wide" : ""}`, `Dual in-line package, ${count} pins, 2.54 mm pitch, rows ${span} mm apart. Fits a breadboard.`, "dip", pads, silk, {w: bw, l: bl, h: 4.5, color: "#1c1c1c", shape: "box"});
}

/* ---------- through-hole parts ---------- */
/** Pure function. Axial lead part lying flat (resistor, diode). @example axial('R', 10.16).pads.length // 2 */
function axial(prefix, pitch) {
  const bodyL = prefix === "R" ? Math.min(pitch - 3, 6.3) : Math.min(pitch - 2.5, 5.0), bodyW = prefix === "R" ? 2.4 : 2.7;
  const pads = [thPad(1, -pitch / 2, 0, "rect", 1.8, 1.8, 0.9), thPad(2, pitch / 2, 0, "circle", 1.8, 1.8, 0.9)];
  const silk = [...rectSilk(-bodyL / 2, -bodyW / 2, bodyL / 2, bodyW / 2), line(-pitch / 2 + 1, 0, -bodyL / 2, 0), line(bodyL / 2, 0, pitch / 2 - 1, 0)];
  if (prefix === "D") silk.push(line(-bodyL / 2 + 0.8, -bodyW / 2, -bodyL / 2 + 0.8, bodyW / 2));
  return make(`${prefix}_Axial_P${pitch}mm`, prefix === "R" ? `Resistor, axial ${pitch} mm` : `Diode, axial ${pitch} mm`, prefix === "R" ? "Through-hole resistor lying flat, leads bent to the pitch" : "Through-hole diode lying flat. Pad 1 is the cathode (the bar).",
    "axial", pads, silk, {w: bodyL, l: bodyW, h: bodyW, color: prefix === "R" ? "#d6b98c" : "#222222", shape: "cyl", axis: "x"});
}

/** Pure function. Radial capacitor standing on end. @example radial(5, 2).pads[0].n // '1' */
function radial(d, pitch, polar = true) {
  const pads = [thPad(1, -pitch / 2, 0, "rect", 1.6, 1.6, 0.8), thPad(2, pitch / 2, 0, "circle", 1.6, 1.6, 0.8)];
  const silk = [{t: "circle", cx: 0, cy: 0, r: d / 2 + 0.1}];
  if (polar) silk.push(line(-pitch / 2 - 1.3, -0.7, -pitch / 2 - 1.3, 0.7), line(-pitch / 2 - 1.65, 0, -pitch / 2 - 0.95, 0));  // plus sign beside pad 1 (the + lead)
  return make(`CP_Radial_D${d}mm_P${pitch}mm`, `Capacitor, radial D${d}`, `Electrolytic capacitor standing up, ${d} mm wide, leads ${pitch} mm apart. Pad 1 is the + lead.`, "radial", pads, silk, {w: d, l: d, h: d * 1.6, color: "#1f3a7a", shape: "cyl"});
}

/** Pure function. Ceramic disc capacitor, two pads. @example disc(5).id // 'C_Disc_P5.0mm' */
function disc(pitch) {
  return make(`C_Disc_P${pitch.toFixed(1)}mm`, `Capacitor, disc ${pitch} mm`, "Ceramic disc capacitor, leads standing in two holes", "radial",
    [thPad(1, -pitch / 2, 0, "circle", 1.6, 1.6, 0.8), thPad(2, pitch / 2, 0, "circle", 1.6, 1.6, 0.8)], [line(-pitch / 2 + 0.4, -2.2, pitch / 2 - 0.4, -2.2), line(-pitch / 2 + 0.4, 2.2, pitch / 2 - 0.4, 2.2), line(-pitch / 2 + 0.4, -2.2, -pitch / 2 + 0.4, -1.0), line(pitch / 2 - 0.4, -2.2, pitch / 2 - 0.4, -1.0), line(-pitch / 2 + 0.4, 1.0, -pitch / 2 + 0.4, 2.2), line(pitch / 2 - 0.4, 1.0, pitch / 2 - 0.4, 2.2)], {w: pitch - 0.6, l: 4, h: 5, color: "#d8a548", shape: "box"});
}

/** Pure function. 5 mm LED. Pad 1 is the cathode (flat side). @example led5().pads[0].n // '1' */
function led5() {
  const r = 2.7;
  return make("LED_D5mm", "LED 5 mm", "5 mm through-hole LED. Pad 1 is the cathode (short leg, flat side), pad 2 the anode.", "led5",
    [thPad(1, -1.27, 0, "rect", 1.8, 1.8, 0.9), thPad(2, 1.27, 0, "circle", 1.8, 1.8, 0.9)], [{t: "circle", cx: 0, cy: 0, r}, line(-r, -1.3, -r, 1.3)], {w: 5, l: 5, h: 8.6, color: "#e8412f", shape: "cyl"});
}

/** Pure function. Single or double row pin header. @example pinHeader(1, 4).pads.length // 4 */
function pinHeader(rows, count) {
  const pads = [];
  for (let c = 0; c < count; c++) for (let r = 0; r < rows; r++) {
    const n = rows === 1 ? c + 1 : c * 2 + r + 1;
    pads.push(thPad(n, (r - (rows - 1) / 2) * 2.54, (c - (count - 1) / 2) * 2.54, n === 1 ? "rect" : "circle", 1.7, 1.7, 1.0));
  }
  const w = rows * 2.54, l = count * 2.54;
  return make(`PinHeader_${rows}x${String(count).padStart(2, "0")}_P2.54mm`, `Pin header ${rows}x${count}`, `Pin header, ${rows} row${rows > 1 ? "s" : ""} of ${count}, 2.54 mm pitch`, "header", pads,
    [...rectSilk(-w / 2, -l / 2, w / 2, l / 2), line(-w / 2 - 0.3, -l / 2 - 0.3, w / 2 + 0.3, -l / 2 - 0.3), line(-w / 2 - 0.3, -l / 2 - 0.3, -w / 2 - 0.3, -l / 2 + 1.1)], {w, l, h: 2.5, color: "#1c1c1c", shape: "box", pins: {rows, count}});
}

/** Pure function. Screw terminal block, one row. @example terminal(2, 5.08).pads.length // 2 */
function terminal(count, pitch) {
  const pads = Array.from({length: count}, (_, i) => thPad(i + 1, (i - (count - 1) / 2) * pitch, 0, i === 0 ? "rect" : "circle", 2.4, 2.4, 1.3));
  const w = count * pitch, h = pitch === 5.08 ? 8.2 : 7.2;
  return make(`TerminalBlock_${count}P_P${pitch}mm`, `Screw terminal ${count}P`, `Screw terminal block, ${count} positions, ${pitch} mm pitch`, "terminal", pads, rectSilk(-w / 2, -h / 2 + 1.5, w / 2, h / 2 + 1.5), {w, l: h, h: 9, color: "#2f9a4d", shape: "box"});
}

/** Pure function. TO-92 transistor, flat side down in the drawing. Pads 1, 2, 3 left to right. @example to92().pads.length // 3 */
function to92() {
  return make("TO-92_Inline", "TO-92", "Small three-lead transistor with a half-round body. Pins left to right with the flat side facing you: 1, 2, 3.", "to92",
    [thPad(1, -2.54, 0, "rect", 1.5, 1.5, 0.8), thPad(2, 0, 0, "circle", 1.5, 1.5, 0.8), thPad(3, 2.54, 0, "circle", 1.5, 1.5, 0.8)],
    [line(-2.4, -1.4, 2.4, -1.4), {t: "arc", cx: 0, cy: 0, r: 2.6, a1: 195, a2: 345, flip: true}], {w: 4.8, l: 3.7, h: 4.6, color: "#1c1c1c", shape: "cyl"});
}

/** Pure function. TO-220 vertical power package. @example to220().pads.length // 3 */
function to220() {
  return make("TO-220-3_Vertical", "TO-220", "Power package with a metal tab and three leads. Pins left to right facing the printed side: 1, 2, 3.", "to220",
    [thPad(1, -2.54, 0, "rect", 1.9, 1.9, 1.1), thPad(2, 0, 0, "circle", 1.9, 1.9, 1.1), thPad(3, 2.54, 0, "circle", 1.9, 1.9, 1.1)], rectSilk(-5.1, -3.4, 5.1, 1.5), {w: 10.2, l: 4.4, h: 9, color: "#1c1c1c", shape: "box"});
}

/** Pure function. 6 mm tactile push button (four legs, left pair is pin 1, right pair is pin 2). @example tactile().pads.length // 4 */
function tactile() {
  const pads = [thPad(1, -3.25, -2.25, "circle", 2.0, 2.0, 1.1), thPad(2, 3.25, -2.25, "circle", 2.0, 2.0, 1.1), thPad(1, -3.25, 2.25, "circle", 2.0, 2.0, 1.1), thPad(2, 3.25, 2.25, "circle", 2.0, 2.0, 1.1)];
  return make("SW_Tactile_6x6mm", "Tactile button 6 mm", "Push button, 6 mm. Legs on the same side are joined; pressing joins left to right.", "tactile", pads, [line(-2, -3, 2, -3), line(-2, 3, 2, 3), line(-3, -1.1, -3, 1.1), line(3, -1.1, 3, 1.1)], {w: 6, l: 6, h: 5, color: "#303030", shape: "box"});
}

/** Pure function. Key switch, 1 unit keycap pitch (19.05 mm), two solder pins and a centre post. @example keySwitch().pads.length // 4 */
function keySwitch() {
  const pads = [thPad(1, -3.81, -2.54, "circle", 2.2, 2.2, 1.5), thPad(2, 2.54, -5.08, "circle", 2.2, 2.2, 1.5),
    {n: "", x: 0, y: 0, shape: "circle", w: 4, h: 4, side: "through", drill: 4, npth: true},
    {n: "", x: -5.08, y: 0, shape: "circle", w: 1.7, h: 1.7, side: "through", drill: 1.7, npth: true}, {n: "", x: 5.08, y: 0, shape: "circle", w: 1.7, h: 1.7, side: "through", drill: 1.7, npth: true}];
  return make("Switch_Key_1u", "Key switch 1u", "Mechanical key switch for a 19.05 mm keycap spacing: two solder pins, a centre post and two small posts.", "switch", pads,
    [...rectSilk(-7, -7, 7, 7)], {w: 14, l: 14, h: 6, color: "#2d2d33", shape: "box"}, {courtyard: {x1: -9.525, y1: -9.525, x2: 9.525, y2: 9.525}});
}

/** Pure function. HC49 crystal (through-hole). @example crystalTht().pads.length // 2 */
function crystalTht() {
  return make("Crystal_HC49_THT", "Crystal HC49", "Metal-can quartz crystal, two leads", "crystal", [thPad(1, -2.44, 0, "circle", 1.5, 1.5, 0.8), thPad(2, 2.44, 0, "circle", 1.5, 1.5, 0.8)],
    [...rectSilk(-5.5, -2.5, 5.5, 2.5)], {w: 11, l: 4.8, h: 3.6, color: "#c9ccd3", shape: "box"});
}

/** Pure function. SMD crystal with two end pads. @example crystalSmd().pads.length // 2 */
function crystalSmd() {
  return make("Crystal_SMD_5032", "Crystal 5.0x3.2", "Quartz crystal, 5.0 x 3.2 mm, two pads", "crystal", [pad(1, -2.05, 0, "rect", 1.9, 2.4), pad(2, 2.05, 0, "rect", 1.9, 2.4)],
    [line(-1.1, -1.8, 1.1, -1.8), line(-1.1, 1.8, 1.1, 1.8), line(-3.4, -1.3, -3.4, 1.3)], {w: 5.0, l: 3.2, h: 1.2, color: "#c9ccd3", shape: "box"});
}

/** Pure function. USB-C receptacle, 8 contacts in a row at 1 mm plus four shell tabs (pad 7). Original layout, not a copy of any maker's part. @example usbC().pads.length // 12 */
function usbC() {
  const xs = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5];
  const pads = xs.map((x, i) => pad(i + 1, x, 3.1, "roundrect", 0.6, 1.4));
  pads.push(thPad(9, -4.32, 0, "oval", 1.0, 2.0, 0.6, {drillH: 1.6}), thPad(9, 4.32, 0, "oval", 1.0, 2.0, 0.6, {drillH: 1.6}), thPad(9, -4.32, -3.6, "oval", 1.0, 1.8, 0.6, {drillH: 1.4}), thPad(9, 4.32, -3.6, "oval", 1.0, 1.8, 0.6, {drillH: 1.4}));
  return make("USB-C_Receptacle_8P", "USB-C receptacle", "USB Type-C receptacle, USB 2.0 contacts: 1 GND, 2 VBUS, 3 CC1, 4 D+, 5 D-, 6 CC2, 7 VBUS, 8 GND; pad 9 is the metal shell.", "usbc",
    pads, [line(-5.4, -4.8, 5.4, -4.8), line(-5.4, -4.8, -5.4, 2.0), line(5.4, -4.8, 5.4, 2.0)], {w: 9.0, l: 7.3, h: 3.2, color: "#c9ccd3", shape: "box"}, {courtyard: {x1: -5.2, y1: -5.5, x2: 5.2, y2: 4.2}});
}

/** Pure function. 3.5 mm audio jack (tip, ring, sleeve). @example jack().pads.length // 3 */
function jack() {
  return make("Jack_3.5mm_THT", "Audio jack 3.5 mm", "3.5 mm audio socket: pad 1 sleeve (ground), pad 2 tip, pad 3 ring", "jack",
    [thPad(1, 0, -4.7, "oval", 2.2, 2.0, 1.2), thPad(2, -3.0, 2.3, "oval", 2.2, 2.0, 1.2), thPad(3, 3.0, 2.3, "oval", 2.2, 2.0, 1.2)], rectSilk(-4.7, -6.3, 4.7, 6.3), {w: 7, l: 12, h: 5, color: "#303030", shape: "box"});
}

/** Pure function. Trimmer potentiometer, three pads in a row. @example pot().pads.length // 3 */
function pot() {
  return make("Pot_Trimmer_THT", "Potentiometer", "Trimmer potentiometer: pads 1 and 3 are the ends of the track, pad 2 is the wiper", "pot",
    [thPad(1, -2.5, 0, "rect", 1.8, 1.8, 1.0), thPad(2, 0, 2.5, "circle", 1.8, 1.8, 1.0), thPad(3, 2.5, 0, "circle", 1.8, 1.8, 1.0)], rectSilk(-4.5, -4.5, 4.5, 4.5), {w: 9, l: 9, h: 5, color: "#2c64b8", shape: "box"});
}

/** Pure function. Slide switch, three pins. @example slideSwitch().pads.length // 3 */
function slideSwitch() {
  return make("SW_Slide_SPDT", "Slide switch", "Slide switch, one common pin (2) and two throws (1, 3)", "switch",
    [thPad(1, -2, 0, "rect", 1.5, 1.5, 0.9), thPad(2, 0, 0, "circle", 1.5, 1.5, 0.9), thPad(3, 2, 0, "circle", 1.5, 1.5, 0.9)], rectSilk(-4.5, -2.2, 4.5, 2.2), {w: 9, l: 4.4, h: 3.5, color: "#a7a7a7", shape: "box"});
}

/** Pure function. Piezo buzzer, two pads. @example buzzer().pads.length // 2 */
function buzzer() {
  return make("Buzzer_12mm", "Buzzer 12 mm", "Round piezo buzzer, leads 6.5 mm apart. Pad 1 is +.", "buzzer", [thPad(1, -3.25, 0, "rect", 1.8, 1.8, 0.9), thPad(2, 3.25, 0, "circle", 1.8, 1.8, 0.9)], [{t: "circle", cx: 0, cy: 0, r: 6.2}], {w: 12, l: 12, h: 8, color: "#222222", shape: "cyl"});
}

/** Pure function. SMD tactile button. @example tactileSmd().pads.length // 4 */
function tactileSmd() {
  const pads = [pad(1, -3.1, -1.85, "rect", 1.8, 1.1), pad(2, 3.1, -1.85, "rect", 1.8, 1.1), pad(1, -3.1, 1.85, "rect", 1.8, 1.1), pad(2, 3.1, 1.85, "rect", 1.8, 1.1)];
  return make("SW_Tactile_SMD_6x3.5mm", "Tactile button SMD", "Surface-mount push button, 6 x 3.5 mm. Legs on the same side are joined.", "tactile", pads, [line(-2.1, -1.75, 2.1, -1.75), line(-2.1, 1.75, 2.1, 1.75), line(-3, -1.2, -3, 1.2), line(3, -1.2, 3, 1.2)], {w: 6, l: 3.5, h: 3.1, color: "#303030", shape: "box"});
}

/** Pure function. Mounting hole (no electrical pad). @example mountingHole(3.2).pads[0].npth // true */
function mountingHole(d) {
  return make(`MountingHole_${d}mm`, `Mounting hole ${d} mm`, `Plain hole for a ${d === 3.2 ? "M3" : "M2"} screw, no copper`, "hole",
    [{n: "", x: 0, y: 0, shape: "circle", w: d, h: d, side: "through", drill: d, npth: true}], [{t: "circle", cx: 0, cy: 0, r: d / 2 + 0.6}], {w: d, l: d, h: 0.1, color: "#000000", shape: "cyl"});
}

/** Pure function. SMD test point. @example testPoint().pads.length // 1 */
function testPoint() {
  return make("TestPoint_Pad_D1.5mm", "Test point", "Bare copper pad to touch with a probe", "chip", [pad(1, 0, 0, "circle", 1.5, 1.5)], [], {w: 1.5, l: 1.5, h: 0.05, color: "#d4a84b", shape: "box"});
}

/* ---------- the catalogue ---------- */
const CHIP_SIZES = Object.keys(CHIP);
const FACTORIES = [
  ...["R", "C", "L", "LED", "D", "FB"].flatMap(prefix => CHIP_SIZES.map(size => [`${prefix}_${size}`, () => chipFootprint(prefix, size)])),
  ...["SOD-123", "SOD-323", "SMA"].map(id => [id, () => smdDiode(id)]),
  ["SOT-23", () => sot23(3)], ["SOT-23-5", () => sot23(5)], ["SOT-223", sot223],
  ...[8, 14, 16, 20].map(n => [`SOIC-${n}`, () => smdDual("SOIC", n)]), ...[14, 16, 20].map(n => [`TSSOP-${n}`, () => smdDual("TSSOP", n)]),
  ...[32, 44, 48, 64].map(n => [`TQFP-${n}`, () => qfp(n)]), ...[16, 24, 32].map(n => [`QFN-${n}`, () => qfn(n)]),
  ...[8, 14, 16, 18, 20].map(n => [`DIP-${n}_W7.62mm`, () => dip(n)]), ...[28].map(n => [`DIP-${n}_W7.62mm`, () => dip(n)]), ["DIP-40_W15.24mm", () => dip(40, true)],
  ...[7.62, 10.16, 12.7].map(p => [`R_Axial_P${p}mm`, () => axial("R", p)]), ...[7.62, 10.16].map(p => [`D_Axial_P${p}mm`, () => axial("D", p)]),
  ...[[5, 2], [6.3, 2.5], [8, 3.5], [10, 5]].map(([d, p]) => [`CP_Radial_D${d}mm_P${p}mm`, () => radial(d, p)]), ["C_Disc_P5.0mm", () => disc(5)],
  ["LED_D5mm", led5],
  ...[[1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [1, 8], [1, 10], [1, 12], [1, 16], [1, 20], [2, 3], [2, 4], [2, 5], [2, 6], [2, 8], [2, 10], [2, 20]].map(([r, c]) => [`PinHeader_${r}x${String(c).padStart(2, "0")}_P2.54mm`, () => pinHeader(r, c)]),
  ...[[2, 5.08], [3, 5.08], [2, 3.5]].map(([n, p]) => [`TerminalBlock_${n}P_P${p}mm`, () => terminal(n, p)]),
  ["TO-92_Inline", to92], ["TO-220-3_Vertical", to220], ["SW_Tactile_6x6mm", tactile], ["SW_Tactile_SMD_6x3.5mm", tactileSmd], ["Switch_Key_1u", keySwitch], ["SW_Slide_SPDT", slideSwitch],
  ["Crystal_HC49_THT", crystalTht], ["Crystal_SMD_5032", crystalSmd], ["USB-C_Receptacle_8P", usbC], ["Jack_3.5mm_THT", jack], ["Pot_Trimmer_THT", pot], ["Buzzer_12mm", buzzer],
  ["MountingHole_3.2mm", () => mountingHole(3.2)], ["MountingHole_2.2mm", () => mountingHole(2.2)], ["TestPoint_Pad_D1.5mm", testPoint],
];
const BUILDERS = new Map(FACTORIES);
const CACHE = new Map();

/**
 * Query. Make (and cache) a built-in footprint by id. Throws for an unknown id, naming it.
 * @param {string} id e.g. 'R_0603', 'SOIC-8', 'DIP-8_W7.62mm'
 * @returns {object} footprint (do not mutate; copy it first)
 * @example builtinFootprint('R_0603').pads[0].x // -0.825
 * @example builtinFootprint('SOIC-8').pads.length // 8
 */
export function builtinFootprint(id) {
  if (!BUILDERS.has(id)) throw new Error(`Unknown footprint "${id}"`);
  if (!CACHE.has(id)) CACHE.set(id, BUILDERS.get(id)());
  return CACHE.get(id);
}

/** Query. Ids of every built-in footprint. @example builtinFootprintIds().includes('SOT-23') // true */
export const builtinFootprintIds = () => FACTORIES.map(([id]) => id);

/**
 * Query. A footprint from the project's own library first, then the built-ins.
 * @param {string} id
 * @param {Record<string, object>} [custom] project.library.footprints
 * @returns {object}
 * @example footprintById('R_0402', {}).id // 'R_0402'
 */
export const footprintById = (id, custom = {}) => custom[id] ?? builtinFootprint(id);

/**
 * Pure function. Pads of a footprint in board space, with the copper layers they are on.
 * @param {object} fp footprint
 * @param {{x: number, y: number, rot?: number, side?: string}} place
 * @returns {object[]} pads: {n, x, y, w, h, shape, rot, drill, drillH, npth, layers: ['F.Cu'] | ['B.Cu'] | ['F.Cu','B.Cu'...], padRot}
 * @example boardPads(builtinFootprint('R_0603'), {x: 10, y: 5})[1].x // 10.825
 */
export function boardPads(fp, place, copperLayers = ["F.Cu", "B.Cu"]) {
  const bottom = place.side === "bottom", turn = (place.rot ?? 0);
  return fp.pads.map(p => {
    const [x, y] = [bottom ? -p.x : p.x, p.y];
    const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180);
    const swap = Math.round(turn / 90 + ((p.rot ?? 0) / 90)) % 2 !== 0;  // a quarter turn swaps width and height (pads are axis-aligned rectangles)
    const layers = p.side === "through" ? copperLayers : [bottom ? "B.Cu" : "F.Cu"];
    const [w, h] = swap ? [p.h, p.w] : [p.w, p.h];
    return {...p, x: round(x * c + y * s + place.x), y: round(-x * s + y * c + place.y), w, h, layers, ...(p.drillH && swap ? {drill: p.drillH, drillH: p.drill} : {})};
  });
}
