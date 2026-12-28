/*
  Floe XB icons: smooth 2000s-style vector art (rich gradients, soft shading, rounded shapes, a little perspective, a
  soft shadow underneath). Each builder writes SVG markup on a 48 x 48 view box through a Defs collector that numbers
  its gradients; xbSvg() wraps it in a standalone <svg> scaled to any size.
*/

/** Collects the gradients one icon uses and hands back url() references. */
class Defs {
  constructor() { this.items = []; }

  /** Command. A linear gradient from (x1, y1) to (x2, y2) in 0..1 box units; stops = [[offset, colour, opacity?]...]. */
  lin(stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) {
    const id = `g${this.items.length}`;
    this.items.push(`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stopTags(stops)}</linearGradient>`);
    return `url(#${id})`;
  }

  /** Command. A radial gradient centred at (cx, cy) with radius r in 0..1 box units. */
  rad(stops, cx = 0.5, cy = 0.5, r = 0.5, fx = cx, fy = cy) {
    const id = `g${this.items.length}`;
    this.items.push(`<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" fx="${fx}" fy="${fy}">${stopTags(stops)}</radialGradient>`);
    return `url(#${id})`;
  }

  /** Pure function. The <defs> element. */
  toString() { return `<defs>${this.items.join("")}</defs>`; }
}

/** Pure function. Gradient stop tags. Example: stopTags([[0, "#fff"]]) // '<stop offset="0" stop-color="#fff"/>' */
function stopTags(stops) {
  return stops.map(([offset, color, opacity]) =>
    `<stop offset="${offset}" stop-color="${color}"${opacity === undefined ? "" : ` stop-opacity="${opacity}"`}/>`).join("");
}

// ---- shared pieces (each a Command on the Defs; returns markup) --------------------------------------------------

/** Soft contact shadow under an object, centred at x, on the ground line y. */
function shadow(d, x = 24, y = 44, rx = 18, ry = 3.2) {
  return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${d.rad([[0, "#000", 0.38], [1, "#000", 0]])}"/>`;
}

/** Glossy shine over the top half of a box. */
function shine(d, x, y, w, h, r = 3) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${d.lin([[0, "#fff", 0.75], [1, "#fff", 0.05]])}"/>`;
}

/** A sheet of paper with a folded corner and a soft shadow. */
function paper(d, x = 10, y = 4, w = 28, h = 38, fold = 8) {
  const r = x + w, b = y + h;
  return shadow(d, x + w / 2 + 1, b + 1, w / 2 + 2, 2.2)
    + `<path d="M${x} ${y + 1.5}q0-1.5 1.5-1.5H${r - fold}L${r} ${y + fold}V${b - 1.5}q0 1.5-1.5 1.5H${x + 1.5}q-1.5 0-1.5-1.5Z" fill="${d.lin([[0, "#ffffff"], [1, "#e6ecf5"]], 0, 0, 1, 1)}" stroke="#8a9ab0" stroke-width="1"/>`
    + `<path d="M${r - fold} ${y}V${y + fold - 1.5}q0 1.5 1.5 1.5H${r}Z" fill="${d.lin([[0, "#ffffff"], [1, "#c8d4e4"]], 0, 0, 1, 1)}" stroke="#8a9ab0" stroke-width="1" stroke-linejoin="round"/>`;
}

/** Grey text lines on a page. */
function lines(x, y, w, n, step = 3.4, color = "#9aa8bc") {
  const lengths = [1, 0.8, 0.95, 0.6, 0.9, 1, 0.7, 0.85];
  return Array.from({length: n}, (_, i) =>
    `<rect x="${x}" y="${y + i * step}" width="${(w * lengths[i % lengths.length]).toFixed(1)}" height="1.4" rx="0.7" fill="${color}"/>`).join("");
}

const FOLDER_BACK = [[0, "#f6d36a"], [1, "#d99a1c"]];
const FOLDER_FRONT = [[0, "#ffeaa0"], [0.5, "#fbd45a"], [1, "#eaa82a"]];

/** A closed folder: back panel with tab, a sheet peeking out, a glossy front panel in slight perspective. */
function folderShape(d, {paperIn = true, front = FOLDER_FRONT, back = FOLDER_BACK, stroke = "#b07810"} = {}) {
  return shadow(d, 24, 42, 20, 3)
    + `<path d="M4 10q0-2 2-2h11l3 3h20q2 0 2 2v25H4Z" fill="${d.lin(back)}" stroke="${stroke}" stroke-width="1"/>`
    + (paperIn ? `<rect x="8" y="12" width="31" height="14" rx="1" fill="#fff" stroke="#b8c2d0" stroke-width="0.8"/>` + lines(11, 15, 24, 3) : "")
    + `<path d="M3 17q0-2 2-2h38q2 0 2 2l-2 22q-.2 2-2 2H7q-1.8 0-2-2Z" fill="${d.lin(front)}" stroke="${stroke}" stroke-width="1"/>`
    + `<path d="M5 17.5h38" stroke="#fff" stroke-opacity="0.8" stroke-width="1.2"/>`;
}

/** An open folder: back panel, paper standing in it, the front flap tilted toward the viewer. */
function openFolderShape(d) {
  return shadow(d, 24, 43, 20, 3)
    + `<path d="M4 9q0-2 2-2h11l3 3h18q2 0 2 2v28H4Z" fill="${d.lin(FOLDER_BACK)}" stroke="#b07810" stroke-width="1"/>`
    + `<path d="M9 8h22l4 4v18H9Z" fill="#fff" stroke="#b8c2d0" stroke-width="0.8"/>` + lines(12, 13, 19, 4)
    + `<path d="M9 21q.4-2 2.4-2H45q2 0 1.5 2l-4.5 18q-.5 2-2.5 2H5q-2 0-1.6-2Z" fill="${d.lin(FOLDER_FRONT)}" stroke="#b07810" stroke-width="1"/>`
    + `<path d="M11 20.5h34" stroke="#fff" stroke-opacity="0.8" stroke-width="1.2"/>`;
}

/** A flat-screen-era CRT monitor in silver with a glossy blue screen (the Glacier Bay wallpaper in miniature). */
function monitorShape(d, x = 5, y = 4, w = 38, h = 30) {
  const gx = x + 3.5, gy = y + 3.5, gw = w - 7, gh = h - 9;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${d.lin([[0, "#fbfcfe"], [1, "#b9c3d1"]])}" stroke="#6b7889" stroke-width="1"/>`
    + `<rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" rx="1" fill="${d.lin([[0, "#2c6fd6"], [0.6, "#78b5f2"], [1, "#d8ecff"]])}" stroke="#40546e" stroke-width="1"/>`
    + `<path d="M${gx} ${gy + gh * 0.7}q${gw * 0.3}-${gh * 0.28} ${gw * 0.55}-${gh * 0.08}t${gw * 0.45}-${gh * 0.1}V${gy + gh}H${gx}Z" fill="${d.lin([[0, "#ffffff"], [1, "#c4dcf0"]])}"/>`
    + `<path d="M${gx} ${gy}h${gw}l-${gw * 0.35} ${gh * 0.55}H${gx}Z" fill="#fff" fill-opacity="0.18"/>`
    + `<circle cx="${x + w - 4}" cy="${y + h - 2.8}" r="1" fill="#3fd34a"/>`;
}

/** A glossy sphere of a colour ramp [light, mid, dark] with a white highlight. */
function sphere(d, cx, cy, r, [light, mid, dark], stroke) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${d.rad([[0, light], [0.55, mid], [1, dark]], 0.4, 0.35, 0.7)}" stroke="${stroke}" stroke-width="1"/>`
    + `<ellipse cx="${cx}" cy="${cy - r * 0.5}" rx="${r * 0.62}" ry="${r * 0.38}" fill="${d.lin([[0, "#fff", 0.85], [1, "#fff", 0.05]])}"/>`;
}

/** A compact disc with an iridescent face. */
function discShape(d, cx, cy, r) {
  const sheen = d.lin([[0, "#e9eef8"], [0.25, "#bfe3ff"], [0.4, "#f8f0ff"], [0.55, "#ffe3b8"], [0.7, "#d0ffe8"], [1, "#c8d0e0"]], 0, 0, 1, 1);
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${sheen}" stroke="#7d8798" stroke-width="1"/>`
    + `<circle cx="${cx}" cy="${cy}" r="${r * 0.32}" fill="#eef2f8" stroke="#9aa4b4" stroke-width="0.8"/>`
    + `<circle cx="${cx}" cy="${cy}" r="${r * 0.13}" fill="#fff" stroke="#7d8798" stroke-width="0.8"/>`
    + `<path d="M${cx - r * 0.75} ${cy - r * 0.4}A${r * 0.85} ${r * 0.85} 0 0 1 ${cx - r * 0.1} ${cy - r * 0.84}" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.9"/>`;
}

/** A sliders panel (Control Panel): rounded silver plate, three grooves, glossy knobs. */
function slidersShape(d, x = 6, y = 5, w = 36, h = 34) {
  const knob = d.lin([[0, "#7fc1ff"], [1, "#1f5fc0"]]);
  const cols = [0.25, 0.5, 0.75], knobs = [0.62, 0.3, 0.5];
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${d.lin([[0, "#f4f7fb"], [1, "#b8c4d4"]])}" stroke="#66768c" stroke-width="1"/>`
    + cols.map((c, i) => {
      const cx = x + w * c, ky = y + 4 + (h - 8) * knobs[i];
      return `<rect x="${cx - 1.2}" y="${y + 5}" width="2.4" height="${h - 10}" rx="1.2" fill="#55627a"/>`
        + `<rect x="${cx - 4.5}" y="${ky - 2.5}" width="9" height="5" rx="2" fill="${knob}" stroke="#163f86" stroke-width="0.8"/>`
        + `<rect x="${cx - 3.5}" y="${ky - 2}" width="7" height="1.6" rx="0.8" fill="#fff" fill-opacity="0.6"/>`;
    }).join("");
}

/** A front-facing penguin, centred at cx with its feet at y = bottom, `s` = scale (1 = 22 px tall). */
function penguin(d, cx, bottom, s = 1) {
  const t = `translate(${cx} ${bottom}) scale(${s})`;
  const body = d.rad([[0, "#4a5568"], [0.6, "#1c2230"], [1, "#05070c"]], 0.35, 0.3, 0.75);
  return `<g transform="${t}">`
    + `<ellipse cx="-4" cy="-0.6" rx="3.4" ry="1.4" fill="#f59a23"/><ellipse cx="4" cy="-0.6" rx="3.4" ry="1.4" fill="#f59a23"/>`
    + `<path d="M0 -22c-6 0-9 5-9 10 0 3 -2 5 -2.5 8-.4 2 1 3.5 2.5 3.5h18c1.5 0 2.9-1.5 2.5-3.5-.5-3-2.5-5-2.5-8 0-5-3-10-9-10Z" fill="${body}"/>`
    + `<path d="M0 -16c-3.6 0-5.5 2.5-5.5 6 0 4-1.5 6-1.5 8 0 1.3 1 1.8 2 1.8h10c1 0 2-.5 2-1.8 0-2-1.5-4-1.5-8 0-3.5-1.9-6-5.5-6Z" fill="${d.lin([[0, "#ffffff"], [1, "#d6e2f0"]])}"/>`
    + `<ellipse cx="-3" cy="-17.2" rx="2.2" ry="2.6" fill="#fff"/><ellipse cx="3" cy="-17.2" rx="2.2" ry="2.6" fill="#fff"/>`
    + `<circle cx="-2.6" cy="-16.9" r="1.1" fill="#000"/><circle cx="2.6" cy="-16.9" r="1.1" fill="#000"/>`
    + `<path d="M-2.2 -14.2h4.4l-2.2 2.6Z" fill="#f59a23" stroke="#c06a00" stroke-width="0.4"/>`
    + `<ellipse cx="-2" cy="-19" rx="3" ry="1.6" fill="#fff" fill-opacity="0.18"/></g>`;
}

/** A musical eighth note in deep blue. */
function note(d, x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M6 0v16.5a4.5 3.6 -20 1 1 -2.4-3.2V0Z" fill="${d.lin([[0, "#5b8def"], [1, "#16307a"]])}" stroke="#0e2257" stroke-width="0.8"/>`
    + `<path d="M6 0c2 3 7 4 6 10 2-6-3-7-6-10Z" fill="#16307a"/></g>`;
}

/** A sheet with a picture of hills and sun (image document). */
function pictureFrame(d, x, y, w, h) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${d.lin([[0, "#3d8be0"], [1, "#bfe0ff"]])}" stroke="#4a5d78" stroke-width="0.8"/>`
    + `<circle cx="${x + w * 0.72}" cy="${y + h * 0.3}" r="${h * 0.14}" fill="#ffe46b"/>`
    + `<path d="M${x} ${y + h * 0.72}q${w * 0.3}-${h * 0.35} ${w * 0.55}-${h * 0.1}t${w * 0.45}-${h * 0.05}V${y + h}H${x}Z" fill="${d.lin([[0, "#ffffff"], [1, "#b8d4ec"]])}"/>`;
}

/** A glossy globe with ice-white continents. */
function globe(d, cx, cy, r) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${d.rad([[0, "#8fd0ff"], [0.6, "#2a7ae0"], [1, "#0b3d91"]], 0.38, 0.32, 0.75)}" stroke="#0b3478" stroke-width="1"/>`
    + `<path d="M${cx - r * 0.7} ${cy - r * 0.3}q${r * 0.3}-${r * 0.5} ${r * 0.7}-${r * 0.45}q${r * 0.2} ${r * 0.3}-${r * 0.1} ${r * 0.55}q-${r * 0.35} ${r * 0.1}-${r * 0.6}-${r * 0.1}Z" fill="#f2f8ff" fill-opacity="0.92"/>`
    + `<path d="M${cx + r * 0.1} ${cy + r * 0.2}q${r * 0.45}-${r * 0.2} ${r * 0.7} ${r * 0.05}q0 ${r * 0.45}-${r * 0.45} ${r * 0.6}q-${r * 0.3}-${r * 0.25}-${r * 0.25}-${r * 0.65}Z" fill="#e2f0ff" fill-opacity="0.9"/>`
    + `<ellipse cx="${cx - r * 0.15}" cy="${cy - r * 0.5}" rx="${r * 0.6}" ry="${r * 0.33}" fill="${d.lin([[0, "#fff", 0.7], [1, "#fff", 0]])}"/>`;
}

/** A six-armed white crystal with blue edges. */
function crystalShape(cx, cy, r, stroke = "#1d5fb8", fill = "#fff", width = 2.4) {
  const arms = Array.from({length: 6}, (_, k) => {
    const a = (k * Math.PI) / 3 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), b = r * 0.58, tw = r * 0.33;
    const bx = cx + c * b, by = cy + s * b;
    const twig = turn => { const ta = a + turn * Math.PI / 3; return `M${bx.toFixed(2)} ${by.toFixed(2)}L${(bx + Math.cos(ta) * tw).toFixed(2)} ${(by + Math.sin(ta) * tw).toFixed(2)}`; };
    return `M${cx} ${cy}L${(cx + c * r).toFixed(2)} ${(cy + s * r).toFixed(2)}${twig(-1)}${twig(1)}`;
  }).join("");
  return `<path d="${arms}" stroke="${stroke}" stroke-width="${width + 1.6}" stroke-linecap="round" fill="none"/>`
    + `<path d="${arms}" stroke="${fill}" stroke-width="${width}" stroke-linecap="round" fill="none"/>`;
}

/** The power symbol (broken ring and bar) in white. */
function powerGlyph(cx, cy, r) {
  const a = 0.7, x0 = cx - r * Math.sin(a), y0 = cy - r * Math.cos(a), x1 = cx + r * Math.sin(a);
  return `<path d="M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 1 0 ${x1.toFixed(2)} ${y0.toFixed(2)}M${cx} ${cy - r - 1.5}V${cy}" stroke="#fff" stroke-width="3.2" stroke-linecap="round" fill="none"/>`;
}

/** A blue glossy shortcut arrow badge (bottom-left corner). */
function linkBadge(d) {
  return `<rect x="2" y="30" width="15" height="15" rx="2.5" fill="#fff" stroke="#5a6d88" stroke-width="1"/>`
    + `<path d="M6 41q0-7 7-7v-2.5l4 4.2-4 4.2v-2.6q-4 0-7 3.7Z" fill="${d.lin([[0, "#5fb0ff"], [1, "#1450b8"]])}" stroke="#0e3a85" stroke-width="0.7"/>`;
}

/** A hexagonal ice floe holding a white crystal: the Floe emblem. */
function floeEmblem(d, cx = 24, cy = 24, r = 21) {
  const hex = Array.from({length: 6}, (_, k) => `${(cx + r * Math.cos((k * Math.PI) / 3)).toFixed(2)},${(cy + r * 0.93 * Math.sin((k * Math.PI) / 3)).toFixed(2)}`).join(" ");
  return `<polygon points="${hex}" fill="${d.lin([[0, "#eaf7ff"], [0.45, "#9fd4f7"], [1, "#2f7fc8"]], 0, 0, 1, 1)}" stroke="#14508f" stroke-width="1.4" stroke-linejoin="round"/>`
    + `<polygon points="${hex}" fill="${d.rad([[0, "#fff", 0.55], [1, "#fff", 0]], 0.3, 0.25, 0.6)}"/>`
    + crystalShape(cx, cy, r * 0.62, "#1d5fb8", "#fff", r * 0.1);
}

/** The smiling pebble: a smooth grey-blue stone with a face. */
function pebbleEmblem(d, cx = 24, cy = 25, rx = 21, ry = 16) {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${d.rad([[0, "#f1f3f8"], [0.55, "#a7afc2"], [1, "#5e6780"]], 0.38, 0.3, 0.75)}" stroke="#454c60" stroke-width="1.2"/>`
    + `<ellipse cx="${cx - rx * 0.25}" cy="${cy - ry * 0.55}" rx="${rx * 0.45}" ry="${ry * 0.22}" fill="#fff" fill-opacity="0.6"/>`
    + `<ellipse cx="${cx - rx * 0.32}" cy="${cy - ry * 0.12}" rx="${rx * 0.07}" ry="${ry * 0.15}" fill="#1b1e28"/>`
    + `<ellipse cx="${cx + rx * 0.32}" cy="${cy - ry * 0.12}" rx="${rx * 0.07}" ry="${ry * 0.15}" fill="#1b1e28"/>`
    + `<path d="M${cx - rx * 0.33} ${cy + ry * 0.25}q${rx * 0.33} ${ry * 0.38} ${rx * 0.66} 0" stroke="#1b1e28" stroke-width="${rx * 0.08}" stroke-linecap="round" fill="none"/>`
    + `<ellipse cx="${cx - rx * 0.55}" cy="${cy + ry * 0.2}" rx="${rx * 0.1}" ry="${ry * 0.08}" fill="#ff8a9a" fill-opacity="0.6"/>`
    + `<ellipse cx="${cx + rx * 0.55}" cy="${cy + ry * 0.2}" rx="${rx * 0.1}" ry="${ry * 0.08}" fill="#ff8a9a" fill-opacity="0.6"/>`;
}

/** A small window frame with a blue glossy title bar. */
function windowShape(d, x, y, w, h) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="#fff" stroke="#2a56a8" stroke-width="1"/>`
    + `<path d="M${x} ${y + 2.5}q0-2.5 2.5-2.5h${w - 5}q2.5 0 2.5 2.5v4.5H${x}Z" fill="${d.lin([[0, "#7fb2ff"], [0.5, "#2f6fe0"], [1, "#1d4fb8"]])}"/>`
    + `<rect x="${x + w - 6}" y="${y + 1.5}" width="4" height="4" rx="1" fill="#e9573f" stroke="#fff" stroke-width="0.6"/>`;
}

/** The drive slab used by the drive and disc icons. */
function driveShape(d, y = 22) {
  return shadow(d, 24, y + 19, 20, 3)
    + `<path d="M4 ${y}l6-6h32l-4 6Z" fill="${d.lin([[0, "#ffffff"], [1, "#cfd6e0"]])}" stroke="#6b7889" stroke-width="1" stroke-linejoin="round"/>`
    + `<path d="M38 ${y}l4-6v12l-4 6Z" fill="${d.lin([[0, "#9aa5b5"], [1, "#6d788a"]])}" stroke="#5a6576" stroke-width="1" stroke-linejoin="round"/>`
    + `<rect x="4" y="${y}" width="34" height="12" rx="1.5" fill="${d.lin([[0, "#eef1f6"], [1, "#aeb8c6"]])}" stroke="#5a6576" stroke-width="1"/>`
    + `<rect x="8" y="${y + 5}" width="16" height="2" rx="1" fill="#59647a"/><circle cx="33" cy="${y + 8}" r="1.3" fill="#36d13f"/>`;
}

/** A gear wheel in brushed steel. */
function gearShape(d, cx, cy, r, teeth) {
  const inner = r * 0.78, pts = [];
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2, rr = i % 4 < 2 ? r : inner;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return `<polygon points="${pts.join(" ")}" fill="${d.lin([[0, "#f2f4f8"], [0.5, "#aeb6c4"], [1, "#6a7487"]], 0, 0, 1, 1)}" stroke="#4d5668" stroke-width="1" stroke-linejoin="round"/>`
    + `<circle cx="${cx}" cy="${cy}" r="${r * 0.3}" fill="${d.lin([[0, "#6a7487"], [1, "#e9edf3"]])}" stroke="#4d5668" stroke-width="1"/>`;
}

/** A speaker cone, facing right. */
function speakerShape(d, x = 4, y = 14, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">`
    + `<rect x="0" y="5" width="8" height="11" rx="1.5" fill="${d.lin([[0, "#e9edf3"], [1, "#8d97a8"]])}" stroke="#4d5668" stroke-width="1"/>`
    + `<path d="M8 5l9-7v25l-9-7Z" fill="${d.lin([[0, "#f4f6fa"], [1, "#9ba5b5"]], 0, 0, 1, 1)}" stroke="#4d5668" stroke-width="1" stroke-linejoin="round"/></g>`;
}

export const XB_ICONS = {
  computer: d => shadow(d, 24, 44, 18) + `<path d="M18 34h12l2 6H16Z" fill="${d.lin([[0, "#c9d1dc"], [1, "#8792a3"]])}" stroke="#5c6779" stroke-width="1"/>`
    + `<rect x="11" y="39" width="26" height="4" rx="2" fill="${d.lin([[0, "#eef1f6"], [1, "#9aa5b5"]])}" stroke="#5c6779" stroke-width="1"/>` + monitorShape(d),
  drive: d => driveShape(d, 20),
  floppy: d => shadow(d, 24, 44, 17) + `<path d="M7 5q0-2 2-2h27l5 5v33q0 2-2 2H9q-2 0-2-2Z" fill="${d.lin([[0, "#5d7fd0"], [1, "#1e3a8a"]], 0, 0, 1, 1)}" stroke="#14275c" stroke-width="1"/>`
    + `<rect x="14" y="3" width="18" height="13" rx="1" fill="${d.lin([[0, "#f1f4f8"], [1, "#9aa5b5"]], 0, 0, 1, 0)}" stroke="#5c6779" stroke-width="0.8"/><rect x="25" y="5" width="4" height="9" rx="0.8" fill="#1e3a8a"/>`
    + `<rect x="11" y="22" width="26" height="20" rx="1.5" fill="#fff" stroke="#9aa5b5" stroke-width="0.8"/><rect x="11" y="22" width="26" height="4" fill="#ff9f43"/>` + lines(14, 30, 20, 3, 3.4, "#b8c4d8"),
  cdrom: d => driveShape(d, 28) + discShape(d, 24, 17, 14),
  network: d => globe(d, 30, 16, 13) + `<g transform="translate(1 14) scale(0.62)">${monitorShape(d)}</g>`
    + `<path d="M13 35v4h20v-4" stroke="#2a6b2f" stroke-width="2" fill="none"/>` + `<g transform="translate(19 21) scale(0.6)">${monitorShape(d)}</g>`,
  folder: d => folderShape(d),
  "folder-open": d => openFolderShape(d),
  "bin-empty": d => binShape(d, false),
  "bin-full": d => binShape(d, true),
  control: d => folderShape(d, {paperIn: false}) + `<g transform="translate(18 2) scale(0.75)">${slidersShape(d)}</g>`,
  printer: d => shadow(d, 24, 44, 20)
    + `<path d="M13 4h18l4 4v12H13Z" fill="#fff" stroke="#8a9ab0" stroke-width="1"/>` + lines(16, 9, 14, 3)
    + `<path d="M5 20q0-2 2-2h34q2 0 2 2v14H5Z" fill="${d.lin([[0, "#f4f6fa"], [1, "#a4aebd"]])}" stroke="#5c6779" stroke-width="1"/>`
    + `<rect x="10" y="21" width="28" height="3" rx="1.5" fill="#4d5668"/><circle cx="37" cy="29" r="1.4" fill="#36d13f"/>`
    + `<path d="M8 34h32l3 8H5Z" fill="${d.lin([[0, "#d9dee6"], [1, "#8792a3"]])}" stroke="#5c6779" stroke-width="1"/><path d="M12 35h24l1.5 4h-27Z" fill="#fff"/>`,
  help: d => shadow(d, 25, 44, 17) + `<path d="M12 7h25q2 0 2 2v32q0 2-2 2H12Z" fill="#fff" stroke="#8a9ab0" stroke-width="1"/>`
    + `<path d="M8 5q0-2 2-2h24q2 0 2 2v34q0 2-2 2H10q-2 0-2-2Z" fill="${d.lin([[0, "#5ea0ff"], [1, "#1a4fb5"]], 0, 0, 1, 1)}" stroke="#123b8a" stroke-width="1"/>`
    + `<rect x="8" y="3" width="5" height="38" rx="2" fill="#123b8a" fill-opacity="0.45"/>`
    + `<text x="23.5" y="31" text-anchor="middle" font-family="Georgia, serif" font-weight="bold" font-size="24" fill="#ffe27a" stroke="#8a5a00" stroke-width="0.8">?</text>`,
  run: d => shadow(d, 20, 44, 17) + windowShape(d, 3, 14, 30, 27) + lines(7, 26, 22, 4)
    + `<path d="M23 6h19v19l-6-6-9 9-7-7 9-9Z" fill="${d.lin([[0, "#8ff07a"], [1, "#1f9a2c"]], 0, 0, 1, 1)}" stroke="#0f6b1a" stroke-width="1" stroke-linejoin="round"/>`,
  find: d => paper(d, 6, 3, 26, 34) + lines(10, 13, 17, 6) + magnifierShape(d, 30, 28, 9),
  documents: d => paper(d, 16, 2, 24, 32) + lines(19, 12, 16, 5) + paper(d, 8, 10, 24, 32) + lines(11, 20, 16, 5),
  settings: d => shadow(d, 24, 44, 17) + gearShape(d, 19, 19, 15, 9) + gearShape(d, 35, 33, 9, 7),
  shutdown: d => shadow(d) + `<rect x="5" y="4" width="38" height="38" rx="9" fill="${d.lin([[0, "#ff9a6e"], [0.5, "#e8452c"], [1, "#a81d12"]], 0, 0, 1, 1)}" stroke="#7d1208" stroke-width="1"/>`
    + shine(d, 8, 6, 32, 16, 7) + powerGlyph(24, 24, 10),
  logoff: d => shadow(d) + `<rect x="9" y="4" width="22" height="38" rx="1.5" fill="${d.lin([[0, "#c08a50"], [1, "#7a4a1c"]])}" stroke="#4d2c0c" stroke-width="1"/>`
    + `<rect x="12" y="7" width="16" height="35" fill="#2a2f3a"/><path d="M12 7l8 3v34l-8-2Z" fill="${d.lin([[0, "#e7b77a"], [1, "#a8743c"]], 0, 0, 1, 0)}" stroke="#6b4214" stroke-width="0.8"/>`
    + `<path d="M22 20h9v-6l12 10-12 10v-6h-9Z" fill="${d.lin([[0, "#8ff07a"], [1, "#1f9a2c"]])}" stroke="#0f6b1a" stroke-width="1" stroke-linejoin="round"/>`,
  user: d => `<rect x="4" y="4" width="40" height="40" rx="6" fill="${d.lin([[0, "#bfe3ff"], [1, "#4a90e2"]])}" stroke="#ffffff" stroke-width="2.5"/>`
    + `<rect x="4" y="4" width="40" height="40" rx="6" fill="none" stroke="#2a5fa8" stroke-width="0.8"/>` + `<path d="M4 34q20-8 40 0v4q0 6-6 6H10q-6 0-6-6Z" fill="#fff" fill-opacity="0.8"/>` + penguin(d, 24, 41, 1.5),
  desktop: d => shadow(d, 24, 43, 20) + `<rect x="3" y="6" width="42" height="33" rx="2" fill="${d.lin([[0, "#3b82e0"], [0.65, "#8cc4f5"], [1, "#ffffff"]])}" stroke="#2a4f88" stroke-width="1"/>`
    + `<path d="M3 30q12-7 22-2t20-1v8H3Z" fill="#fff"/><rect x="3" y="35" width="42" height="4" fill="${d.lin([[0, "#4f8ef0"], [1, "#1d4fb8"]])}"/><rect x="3" y="35" width="9" height="4" rx="1.5" fill="#3fb34a"/>`
    + `<rect x="7" y="10" width="5" height="5" rx="1" fill="#ffe27a"/><rect x="7" y="18" width="5" height="5" rx="1" fill="#fff"/>`,
  "show-desktop": d => shadow(d, 24, 42, 19) + `<path d="M3 26l9-9h33l-9 9Z" fill="${d.lin([[0, "#7fb2ff"], [1, "#2557b8"]])}" stroke="#163f86" stroke-width="1" stroke-linejoin="round"/>`
    + `<path d="M3 26h33v4H3Z" fill="#2557b8" stroke="#163f86" stroke-width="1"/><path d="M14 19h22l-5 5H9Z" fill="#fff"/>`
    + `<path d="M27 23l13-19 3 2-13 19-4 1Z" fill="${d.lin([[0, "#ffe27a"], [1, "#e0a020"]])}" stroke="#8a5a00" stroke-width="0.8"/>`,
  speaker: d => shadow(d, 22, 42, 16) + speakerShape(d, 6, 13, 1.3)
    + [7, 12, 17].map(r => `<path d="M${28 + r * 0.2} ${27 - r}a${r} ${r} 0 0 1 0 ${r * 2}" stroke="#2f6fe0" stroke-width="2.2" fill="none" stroke-linecap="round"/>`).join(""),
  "doc-text": d => paper(d) + lines(14, 13, 20, 8),
  "doc-image": d => paper(d) + pictureFrame(d, 14, 14, 20, 18),
  "doc-tune": d => paper(d) + lines(14, 11, 20, 2) + note(d, 15, 17, 1.4),
  "doc-page": d => paper(d) + `<rect x="14" y="10" width="20" height="3" rx="1" fill="#2f6fe0"/>` + lines(14, 16, 10, 5) + globe(d, 30, 31, 9),
  "doc-link": d => paper(d) + globe(d, 26, 20, 9) + linkBadge(d),
  "doc-unknown": d => paper(d) + crystalShape(24, 25, 8, "#b8c4d8", "#eef2f8", 1.6),
  "msg-info": d => shadow(d, 24, 45, 15, 2.5) + sphere(d, 24, 23, 19, ["#9fd0ff", "#2f7be8", "#0d3c9a"], "#0b347e")
    + `<circle cx="24" cy="13" r="3" fill="#fff"/><path d="M20 19h6v14h3v3H19v-3h3V22h-2Z" fill="#fff"/>`,
  "msg-warning": d => shadow(d, 24, 45, 18, 2.5) + `<path d="M24 3q2 0 3 1.8l17 31q1.4 3-2 3.2H6q-3.4-.2-2-3.2l17-31Q22 3 24 3Z" fill="${d.lin([[0, "#fff6a8"], [0.5, "#ffd43a"], [1, "#e89c0c"]])}" stroke="#9a6400" stroke-width="1.2"/>`
    + `<path d="M21.5 14h5l-1 14h-3Z" fill="#2b2b2b"/><circle cx="24" cy="33" r="2.4" fill="#2b2b2b"/>`,
  "msg-error": d => shadow(d, 24, 45, 15, 2.5) + sphere(d, 24, 23, 19, ["#ff9c8a", "#e33a24", "#8a0f05"], "#6b0a02")
    + `<path d="M16 15l16 16M32 15L16 31" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>`,
  "msg-question": d => shadow(d, 24, 45, 15, 2.5) + sphere(d, 24, 23, 19, ["#9fd0ff", "#2f7be8", "#0d3c9a"], "#0b347e")
    + `<text x="24" y="33" text-anchor="middle" font-family="Georgia, serif" font-weight="bold" font-size="27" fill="#fff">?</text>`,
  "logo-floe": d => floeEmblem(d),
  "logo-pebble": d => pebbleEmblem(d),
  "app-explorer": d => folderShape(d, {paperIn: true}) + magnifierShape(d, 30, 20, 10),
  "app-jotter": d => shadow(d, 24, 44, 16) + `<rect x="9" y="6" width="28" height="37" rx="1.5" fill="${d.lin([[0, "#fffdf0"], [1, "#f1e9c0"]])}" stroke="#8a8460" stroke-width="1"/>`
    + Array.from({length: 9}, (_, i) => `<path d="M10 ${14 + i * 3.4}h26" stroke="#8fbbe8" stroke-width="0.8"/>`).join("") + `<path d="M14 7v35" stroke="#ef6b6b" stroke-width="0.9"/>`
    + `<rect x="9" y="4" width="28" height="6" rx="1.5" fill="${d.lin([[0, "#5f9dff"], [1, "#1f4fb5"]])}" stroke="#163f86" stroke-width="1"/>`
    + [12, 17, 22, 27, 32].map(x => `<rect x="${x}" y="1.5" width="2" height="5.5" rx="1" fill="#8792a3" stroke="#4d5668" stroke-width="0.5"/>`).join("")
    + `<path d="M24 36l15-17 4 3.5-15 17-5 1.5Z" fill="${d.lin([[0, "#ffe27a"], [1, "#e0a020"]])}" stroke="#8a5a00" stroke-width="0.8"/><path d="M24 36l4 3.5-5 1.5Z" fill="#f5d0a0"/><path d="M39 19l2-2.2 4 3.5-2 2.2Z" fill="#ff8a9a" stroke="#8a5a00" stroke-width="0.6"/>`,
  "app-doodle": d => shadow(d, 22, 44, 18) + `<path d="M23 7c12 0 21 7 21 16 0 6-5 7-9 6-3-.5-5 1-4 4 1 4-2 8-9 8C11 41 3 34 3 24S12 7 23 7Z" fill="${d.rad([[0, "#fbe2bd"], [1, "#c98d4c"]], 0.4, 0.35, 0.7)}" stroke="#7a4a1c" stroke-width="1"/>`
    + `<ellipse cx="13" cy="30" rx="3.2" ry="2.6" fill="#7a4a1c" fill-opacity="0.5"/>`
    + [["#e33a24", 13, 18], ["#ffd43a", 21, 13], ["#3fb34a", 30, 14], ["#2f6fe0", 36, 21], ["#a83fd0", 22, 34]].map(([c, x, y]) =>
      `<circle cx="${x}" cy="${y}" r="3.6" fill="${c}" stroke="#00000040" stroke-width="0.6"/><circle cx="${x - 1}" cy="${y - 1.2}" r="1.1" fill="#fff" fill-opacity="0.7"/>`).join("")
    + `<path d="M27 31l15-26 2.5 1.4-13 27Z" fill="${d.lin([[0, "#c08a50"], [1, "#6b3f14"]])}" stroke="#4d2c0c" stroke-width="0.6"/><path d="M26 30l3.5 2-3 5-3-1Z" fill="#c4ccd8" stroke="#4d5668" stroke-width="0.6"/><path d="M23 36l3 1-4 6-1-1Z" fill="#e33a24"/>`,
  "app-calc": d => shadow(d, 24, 45, 15) + `<rect x="9" y="3" width="30" height="40" rx="4" fill="${d.lin([[0, "#f4f6fa"], [1, "#8d97a8"]], 0, 0, 1, 1)}" stroke="#4d5668" stroke-width="1"/>`
    + `<rect x="12" y="7" width="24" height="9" rx="1.5" fill="${d.lin([[0, "#cfe8d0"], [1, "#9cc79e"]])}" stroke="#4d6b50" stroke-width="0.8"/><text x="34" y="14.5" text-anchor="end" font-family="monospace" font-size="7" fill="#22331f">128</text>`
    + [0, 1, 2, 3].flatMap(j => [0, 1, 2, 3].map(i => `<rect x="${12 + i * 6.2}" y="${19 + j * 5.8}" width="5" height="4.4" rx="1.2" fill="${i === 3 ? (j === 3 ? "#2f6fe0" : "#ff9f43") : "#fff"}" stroke="#6b7889" stroke-width="0.6"/>`)).join(""),
  "app-crevasse": d => shadow(d, 22, 44, 19) + `<path d="M3 22l10-9h31l-9 9Z" fill="${d.lin([[0, "#ffffff"], [1, "#cdeafc"]])}" stroke="#2a6aa8" stroke-width="1" stroke-linejoin="round"/>`
    + `<path d="M35 22l9-9v19l-9 10Z" fill="${d.lin([[0, "#7cbcf0"], [1, "#2f7fc8"]])}" stroke="#1d5592" stroke-width="1" stroke-linejoin="round"/>`
    + `<rect x="3" y="22" width="32" height="20" fill="${d.lin([[0, "#d8f0ff"], [1, "#8cc6f0"]], 0, 0, 1, 1)}" stroke="#1d5592" stroke-width="1"/>`
    + `<path d="M18 22l-3 6 4 4-3 6 1 4M15 28l-6 2M19 32l7 1M40 17l-1 9 2 5" stroke="#174a85" stroke-width="1.2" fill="none" stroke-linejoin="round"/>`
    + `<path d="M28 2v16" stroke="#4d5668" stroke-width="1.6"/><path d="M29 2l11 4-11 4Z" fill="${d.lin([[0, "#ff6b5a"], [1, "#c0200f"]])}" stroke="#7d1208" stroke-width="0.8"/>`,
  "app-toboggan": d => `<path d="M0 30q24 2 48 14v4H0Z" fill="${d.lin([[0, "#ffffff"], [1, "#bfe0f7"]])}"/>`
    + `<path d="M0 30q24 2 48 14" stroke="#7fb2e0" stroke-width="1" fill="none"/>`
    + `<path d="M2 14h8M0 19h9M3 24h6" stroke="#7fb2e0" stroke-width="1.4" stroke-linecap="round"/>`
    + `<path d="M8 31q16 1 32 8" stroke="#6b3f14" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M40 39q4 1 4-3" stroke="#6b3f14" stroke-width="2.4" stroke-linecap="round" fill="none"/>`
    + `<g transform="rotate(12 24 30)">${penguin(d, 24, 33, 1.25)}<path d="M15 14q9 3 18 0v2.5q-9 3-18 0Z" fill="#e33a24"/><path d="M15 15l-5 4 2 2 5-4Z" fill="#c0200f"/></g>`,
  "app-patience": d => shadow(d, 25, 44, 18) + `<g transform="rotate(-12 18 24)"><rect x="6" y="6" width="22" height="31" rx="2.5" fill="#fff" stroke="#4d5668" stroke-width="1"/>`
    + `<rect x="8.5" y="8.5" width="17" height="26" rx="1.5" fill="${d.lin([[0, "#5f9dff"], [1, "#1f4fb5"]], 0, 0, 1, 1)}"/>${crystalShape(17, 21.5, 6, "#1f4fb5", "#bfe0ff", 1.2)}</g>`
    + `<g transform="rotate(10 30 26)"><rect x="19" y="9" width="22" height="31" rx="2.5" fill="#fff" stroke="#4d5668" stroke-width="1"/>`
    + `<text x="22" y="18" font-family="Georgia, serif" font-weight="bold" font-size="8" fill="#d0201a">A</text>`
    + `<path d="M30 33c-6-4-7-7-7-9a3.2 3.2 0 0 1 7-1 3.2 3.2 0 0 1 7 1c0 2-1 5-7 9Z" fill="${d.lin([[0, "#ff6b5a"], [1, "#c0200f"]])}"/></g>`,
  "app-player": d => shadow(d, 22, 44, 17) + discShape(d, 20, 21, 17) + note(d, 30, 18, 1.4),
  "app-control": d => shadow(d, 24, 43, 18) + slidersShape(d),
  "app-prompt": d => shadow(d, 24, 44, 20) + `<rect x="3" y="6" width="42" height="35" rx="3" fill="#10141c" stroke="#2a56a8" stroke-width="1"/>`
    + `<path d="M3 9q0-3 3-3h36q3 0 3 3v3H3Z" fill="${d.lin([[0, "#7fb2ff"], [1, "#1d4fb8"]])}"/>`
    + `<text x="7" y="23" font-family="monospace" font-weight="bold" font-size="8.5" fill="#d8dee8">C:\\&gt;</text><rect x="27" y="21" width="6" height="2" fill="#d8dee8"/>`,
  "app-navigator": d => shadow(d, 24, 45, 16) + globe(d, 24, 23, 19)
    + `<path d="M24 23l13-13-9 15Z" fill="${d.lin([[0, "#ff8a7a"], [1, "#c0200f"]])}" stroke="#7d1208" stroke-width="0.8"/><path d="M24 23L11 36l9-15Z" fill="#f4f6fa" stroke="#4d5668" stroke-width="0.8"/><circle cx="24" cy="23" r="1.8" fill="#ffd43a" stroke="#8a5a00" stroke-width="0.6"/>`,
  "cpl-display": d => shadow(d, 24, 44, 18) + `<rect x="11" y="39" width="26" height="4" rx="2" fill="${d.lin([[0, "#eef1f6"], [1, "#9aa5b5"]])}" stroke="#5c6779" stroke-width="1"/><path d="M19 34h10l1 5H18Z" fill="#9aa5b5"/>`
    + `<rect x="5" y="4" width="38" height="30" rx="3" fill="${d.lin([[0, "#fbfcfe"], [1, "#b9c3d1"]])}" stroke="#6b7889" stroke-width="1"/>`
    + `<rect x="8.5" y="7.5" width="31" height="21" rx="1" fill="${d.lin([[0, "#ff4d4d"], [0.2, "#ffb84d"], [0.4, "#fff35c"], [0.6, "#5ce06b"], [0.8, "#4da3ff"], [1, "#b05cff"]], 0, 0, 1, 0)}" stroke="#40546e" stroke-width="1"/>`
    + `<rect x="8.5" y="7.5" width="31" height="10" fill="#fff" fill-opacity="0.25"/>`,
  "cpl-sound": d => shadow(d, 22, 42, 16) + speakerShape(d, 4, 15, 1.2) + note(d, 28, 8, 1.5),
  "cpl-datetime": d => shadow(d, 22, 44, 18) + `<rect x="3" y="7" width="28" height="31" rx="2.5" fill="#fff" stroke="#6b7889" stroke-width="1"/>`
    + `<path d="M3 9.5q0-2.5 2.5-2.5h23q2.5 0 2.5 2.5V15H3Z" fill="${d.lin([[0, "#ff7a6a"], [1, "#c0200f"]])}"/>`
    + [9, 17, 25].map(x => `<rect x="${x - 1}" y="4" width="2" height="6" rx="1" fill="#8792a3"/>`).join("")
    + `<text x="16" y="31" text-anchor="middle" font-family="Tahoma, Arial, sans-serif" font-weight="bold" font-size="13" fill="#3a4250">21</text>`
    + `<circle cx="34" cy="32" r="11" fill="${d.lin([[0, "#ffffff"], [1, "#cfd6e0"]])}" stroke="#2a56a8" stroke-width="2"/>`
    + `<path d="M34 25v7l5 3" stroke="#22283a" stroke-width="1.6" stroke-linecap="round" fill="none"/><circle cx="34" cy="32" r="1.2" fill="#e33a24"/>`,
  "cpl-mouse": d => shadow(d, 24, 45, 13) + `<path d="M24 12q0-6 6-8t10 0" stroke="#4d5668" stroke-width="1.6" fill="none"/>`
    + `<rect x="12" y="11" width="24" height="33" rx="12" fill="${d.rad([[0, "#ffffff"], [0.7, "#c9d1dc"], [1, "#8792a3"]], 0.35, 0.3, 0.8)}" stroke="#4d5668" stroke-width="1"/>`
    + `<path d="M12 24h24M24 11v13" stroke="#6b7889" stroke-width="1"/><path d="M13 23v-1a11 11 0 0 1 10-10h0v11Z" fill="${d.lin([[0, "#7fb2ff"], [1, "#2f6fe0"]])}"/>`,
  "cpl-system": d => shadow(d, 24, 45, 14) + `<rect x="12" y="2" width="24" height="41" rx="2.5" fill="${d.lin([[0, "#f4f6fa"], [1, "#8d97a8"]], 0, 0, 1, 0)}" stroke="#4d5668" stroke-width="1"/>`
    + `<rect x="15" y="6" width="18" height="5" rx="1" fill="#d9dee6" stroke="#6b7889" stroke-width="0.6"/><rect x="18" y="8" width="12" height="1.2" fill="#4d5668"/>`
    + `<rect x="15" y="13" width="18" height="4" rx="1" fill="#d9dee6" stroke="#6b7889" stroke-width="0.6"/>`
    + Array.from({length: 6}, (_, i) => `<rect x="16" y="${21 + i * 2.6}" width="16" height="1.2" rx="0.6" fill="#8792a3"/>`).join("")
    + `<circle cx="17" cy="39" r="1.2" fill="#36d13f"/><circle cx="21" cy="39" r="1.2" fill="#ffb02e"/>`,
  "cpl-colors": d => shadow(d, 24, 44, 19)
    + [["#2f6fe0", -24], ["#3fb34a", -8], ["#ffd43a", 8], ["#e33a24", 24]].map(([c, a]) =>
      `<g transform="rotate(${a} 24 40)"><rect x="18" y="6" width="12" height="34" rx="3" fill="${c}" stroke="#00000055" stroke-width="1"/><rect x="18" y="6" width="12" height="12" rx="3" fill="#fff" fill-opacity="0.35"/><circle cx="24" cy="36" r="1.6" fill="#fff"/></g>`).join(""),
};

/** A frosted ice-glass waste bin with ribs; `full` adds paper. */
function binShape(d, full) {
  const glass = d.lin([[0, "#eaf6ff", 0.95], [0.5, "#b8dcf5", 0.9], [1, "#7fb2d9", 0.95]], 0, 0, 1, 0);
  return shadow(d, 24, 44, 14)
    + (full ? `<path d="M12 13l6-9 8 3 6-4 4 9Z" fill="#fff" stroke="#8a9ab0" stroke-width="0.8"/><circle cx="17" cy="10" r="4.5" fill="#f4f6fa" stroke="#8a9ab0" stroke-width="0.8"/><path d="M24 4h9l1 9h-11Z" fill="#fff8d8" stroke="#a89850" stroke-width="0.8"/>` : "")
    + `<path d="M9 11h30l-3.5 31q-.3 2-2.3 2H14.8q-2 0-2.3-2Z" fill="${glass}" stroke="#3b6f9a" stroke-width="1"/>`
    + [15, 20, 24, 28, 33].map((x, i) => `<path d="M${x} 14L${x + (i - 2) * -0.6} 41" stroke="#ffffff" stroke-opacity="0.7" stroke-width="1.4"/>`).join("")
    + `<ellipse cx="24" cy="11" rx="15.5" ry="3.2" fill="${d.lin([[0, "#f4fbff"], [1, "#9cc8ea"]])}" stroke="#3b6f9a" stroke-width="1"/>`
    + `<ellipse cx="24" cy="11.3" rx="12.5" ry="1.9" fill="#5f8fb8" fill-opacity="0.55"/>`;
}

/** A magnifying glass with a steel rim and a dark handle. */
function magnifierShape(d, cx, cy, r) {
  return `<path d="M${cx + r * 0.68} ${cy + r * 0.68}l${r * 0.8} ${r * 0.8}" stroke="#2b2f3a" stroke-width="${r * 0.55}" stroke-linecap="round"/>`
    + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${d.rad([[0, "#ffffff", 0.85], [1, "#9fd4f7", 0.6]], 0.35, 0.3, 0.8)}" stroke="${d.lin([[0, "#f4f6fa"], [1, "#6a7487"]])}" stroke-width="${r * 0.28}"/>`
    + `<circle cx="${cx}" cy="${cy}" r="${r * 1.14}" fill="none" stroke="#3d4658" stroke-width="0.8"/>`;
}

/**
 * Pure function. The full SVG markup of an XB icon at a pixel size.
 *
 * Examples:
 *   xbSvg("folder", 32).startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="32"') // true
 */
export function xbSvg(name, size) {
  const builder = XB_ICONS[name];
  if (!builder) throw new Error(`No Floe XB icon "${name}"`);
  const d = new Defs(), body = builder(d);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">${d}${body}</svg>`;
}

/**
 * Pure function. SVG markup of a logo for large crisp use (boot screens): "floe" or "pebble", on a 48 x 48 view box
 * scaled to `size`.
 *
 * Examples:
 *   logoSvg("floe").includes("<polygon") // true
 */
export function logoSvg(name, size = 256) {
  const builders = {floe: floeEmblem, pebble: pebbleEmblem};
  if (!builders[name]) throw new Error(`No logo "${name}" (floe, pebble)`);
  const d = new Defs(), body = builders[name](d);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">${d}${body}</svg>`;
}
