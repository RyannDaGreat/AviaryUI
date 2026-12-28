/**
 * Voltage Garden Instruments: procedural 3D models (three.js r188; THREE is passed in, never imported).
 *
 * Units are millimetres. Front faces +Z, Y is up. Kind names and params match the 2D art (art.js).
 * Every control panel is laid out once in "panel millimetres" (x right from the left edge, y down from the
 * top edge). The same item list draws the legend texture and places the 3D knobs, jacks, pads and keys,
 * so legends always sit next to their controls.
 */

// ---------------------------------------------------------------- palette
const AMBER = "#ffb347";
const MINT = "#8fd3b6";
const CORAL = "#ef7f6c";
const SKY = "#7aa7ff";
const MOONLIGHT = "#cfd6e4";
const CREAM = "#f3efe6";
const INDIGO = "#2c3166";
const INK_DARK = "#1b1d24";
const INK_LIGHT = "#f3efe6";
const RUBBER = "#1d1e23";
const RUBBER_GREY = "#4a4d55";
const METAL = "#c9cdd4";
const WOOD = "#8a5530";
const KEY_WHITE = "#f4f1e8";
const KEY_BLACK = "#16171b";
const SCREEN_GLASS = "#07080b";
const PCB_GREEN = "#2f5d40";
const CASE_INTERIOR = "#101115";
const RAIL_METAL = "#9aa0a8";
const LEATHER = "#2b1d16";

// ---------------------------------------------------------------- textures and lights
const PX_PER_MM = 6;                // legend texture resolution: crisp at gallery size
const MAX_TEXTURE_PX = 4096;        // hard limit: largest texture size WebGL guarantees on common GPUs
const SCREEN_PX_PER_MM = 10;        // display texture resolution
const WOOD_TEXTURE_PX = 512;
const WOOD_TILE_MM = 240;           // one wood texture tile covers this many mm
const WOOD_GRAIN_LINES = 70;
const LEGEND_FONT = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
const LEGEND_MM = 2.7;              // legend text height
const TITLE_MM = 4.6;               // product name / module title height
const LINE_MM = 0.35;               // printed rule width
const LED_GLOW = 2.4;               // emissive intensity of a lit LED
const PAD_GLOW = 0.85;              // emissive intensity of a lit drum pad
const SCREEN_GLOW = 1.7;            // emissive intensity of a display
const PANEL_LIFT = 0.12;            // legend plane floats this far above its body (avoids z-fighting)

// ---------------------------------------------------------------- controls
const KNOB_SEGMENTS = 28;
const CASE_KNOB_SEGMENTS = 14;      // a full case has hundreds of knobs: keep it under the triangle budget
const KNOB_HEIGHT_RATIO = 1.05;     // knob height / radius
const KNOB_SKIRT = 1.24;            // skirt radius / knob radius
const KNOB_SWEEP = (135 * Math.PI) / 180;   // pointer travel either side of 12 o'clock
const KNOB_TICKS = 11;
const TICK_MIN_R = 6;               // knobs smaller than this get no printed scale
const JACK = {nutR: 4.2, nutH: 1.4, bushR: 3, bushH: 3, holeR: 1.9, ring: 5.4, labelUp: 6.6};
const LED_R = 1.6;
const BUTTON_H = 3.6;
const SLIDER = {slotW: 2.6, capW: 8, capH: 7, capL: 11};
const PAD_H = 5;
const BEVEL = 2;                    // edge rounding of bodies
const MIN_INSTANCES = 6;            // identical meshes merged into one InstancedMesh from this count up

// ---------------------------------------------------------------- cables and plugs (3.5 mm patch plugs)
const PLUG_LEN = 34;                // tip to the end of the strain-relief boot
const PLUG_INSERT = 9;              // how deep a plug sits in a jack
const CABLE_R = 1.6;

// ---------------------------------------------------------------- eurorack standard
const HP_MM = 5.08;                 // 1 HP
const PANEL_3U_MM = 128.5;          // 3U panel height
const ROW_3U_MM = 133.35;           // rail-to-rail row pitch in a case
const MOUNT_HOLE_X_MM = 7.5;        // first mounting hole from the panel's left edge
const MOUNT_HOLE_Y_MM = 3;          // mounting holes from the top and bottom edges
const PANEL_MM = 1.6;               // aluminium panel thickness

// ---------------------------------------------------------------- keyboard (full-size keys)
const KEY = {whiteW: 23.5, whiteL: 148, whiteH: 15, gap: 1.1, blackW: 13, blackL: 92, blackRise: 10};
/** Semitone in the octave -> black key centre shift from its white-key boundary, in white-key widths. */
const BLACK_SHIFT = {1: -0.1, 3: 0.1, 6: -0.13, 8: 0, 10: 0.13};

// ---------------------------------------------------------------- legend vocabulary
const KNOB_LABELS = ["CUTOFF", "RES", "ENV", "DRIVE", "LFO", "RATE", "DEPTH", "TUNE", "FM", "PW", "WAVE", "MIX",
  "ATK", "DEC", "SUS", "REL", "GLIDE", "SPREAD", "NOISE", "SUB"];
const SECTION_LABELS = ["OSC", "FILTER", "ENV"];
const SLIDER_LABELS = ["ATK", "DEC", "SUS", "REL", "MIX", "NOISE", "SUB", "VCA"];
const BUTTON_LABELS = ["ARP", "HOLD", "OCT-", "OCT+"];
const JACK_LABELS = ["CV", "GATE", "CLK", "OUT"];
const DRUM_LABELS = ["TEMPO", "SWING", "PITCH", "DECAY", "TONE", "DRIVE", "LEVEL", "FX", "RATE", "MIX"];
const TRANSPORT_LABELS = ["PLAY", "STOP", "REC", "SHIFT"];
const CASE_LEGENDS = ["TUNE", "FM", "PW", "WAVE", "CUTOFF", "RES", "ENV", "LFO", "RATE", "DEPTH", "MIX", "GATE", "CV",
  "IN", "CLK", "RST", "GRAIN", "SIZE", "DENS", "ATK", "DEC", "SUS", "REL", "LEVEL", "SWING", "SYNC"];
const CASE_TITLES = ["ROOT", "SPORE", "BLOOM", "MOSS", "FERN", "THORN", "PETAL", "DRIFT", "SAP", "STEM", "POLLEN",
  "BRAMBLE", "SEED", "VINE", "LICHEN", "DEW"];
const MODULE_PANELS = ["#1d1f26", "#cfd6e4", "#f3efe6", "#2c3166", "#3b4049", "#e7e2d6", "#14161c", "#3a3f7a"];
const MODULE_HP_CHOICES = [4, 6, 8, 8, 10, 10, 12, 14, 16, 20];

// =====================================================================================================
// Pure helpers
// =====================================================================================================

/**
 * Pure function. Converts degrees to radians.
 *
 * @param {number} d - Angle in degrees
 * @returns {number}
 *
 * @example deg(180) // 3.14159…
 */
function deg(d) { return (d * Math.PI) / 180; }

/**
 * Pure function. Returns list[i] cycling past the end.
 *
 * @param {Array} list
 * @param {number} i
 * @returns {*}
 *
 * @example cycle(["IN", "OUT"], 3) // "OUT"
 */
function cycle(list, i) { return list[i % list.length]; }

/**
 * Pure function. Parses "#rrggbb" into [r, g, b] in 0..255.
 *
 * @param {string} hex
 * @returns {number[]}
 *
 * @example hexToRgb("#ff8000") // [255, 128, 0]
 */
function hexToRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/**
 * Pure function. Mixes two hex colours; t = 0 gives a, t = 1 gives b.
 *
 * @param {string} a
 * @param {string} b
 * @param {number} t
 * @returns {string}
 *
 * @example mix("#000000", "#ffffff", 0.5) // "#808080"
 */
function mix(a, b, t) {
  const ca = hexToRgb(a), cb = hexToRgb(b);
  return "#" + ca.map((v, i) => Math.round(v + (cb[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

/**
 * Pure function. Lightens (amount > 0) or darkens (amount < 0) a hex colour.
 *
 * @param {string} hex
 * @param {number} amount - -1 (black) .. 1 (white)
 * @returns {string}
 *
 * @example shade("#808080", -0.5) // "#404040"
 */
function shade(hex, amount) { return amount >= 0 ? mix(hex, "#ffffff", amount) : mix(hex, "#000000", -amount); }

/**
 * Pure function. Perceived brightness of a hex colour in 0..1.
 *
 * @param {string} hex
 * @returns {number}
 *
 * @example luminance("#ffffff") // 1
 */
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Pure function. Legend ink that reads on a background colour.
 *
 * @param {string} bg
 * @returns {string}
 *
 * @example inkOn("#cfd6e4") // "#1b1d24" (dark ink on a light panel)
 */
function inkOn(bg) { return luminance(bg) > 0.55 ? INK_DARK : INK_LIGHT; }

/**
 * Pure function. The point at distance r from p towards q, never past the middle of the edge.
 *
 * @param {number[]} p - [x, y]
 * @param {number[]} q - [x, y]
 * @param {number} r
 * @returns {number[]}
 *
 * @example towards([0, 0], [10, 0], 3) // [3, 0]
 */
function towards(p, q, r) {
  const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy);
  const t = Math.min(r, len / 2) / len;
  return [p[0] + dx * t, p[1] + dy * t];
}

/**
 * Pure function. Centres of count equal cells spanning x0..x1.
 *
 * @param {number} count
 * @param {number} x0
 * @param {number} x1
 * @returns {number[]}
 *
 * @example spread(2, 0, 100) // [25, 75]
 */
function spread(count, x0, x1) { return Array.from({length: count}, (_, i) => x0 + ((i + 0.5) * (x1 - x0)) / count); }

/**
 * Pure function. Key positions for a keyboard starting on C. White centres and black centres are in
 * white-key widths from the left edge; any key count works (25/37/49/61 end on C).
 *
 * @param {number} keys
 * @returns {{whites: number[], blacks: number[], whiteCount: number}}
 *
 * @example keyboardLayout(25) // {whites: [0.5, 1.5, …15 items], blacks: [0.9, 2.1, 3.87, 5, 6.13, …10 items], whiteCount: 15}
 */
function keyboardLayout(keys) {
  const whites = [], blacks = [];
  let white = 0;
  for (let note = 0; note < keys; note++) {
    const shift = BLACK_SHIFT[note % 12];
    if (shift === undefined) whites.push(white++ + 0.5);
    else blacks.push(white + shift);
  }
  return {whites, blacks, whiteCount: white};
}

/**
 * Pure function. Shifts panel items by (dx, dy) panel millimetres.
 *
 * @param {object[]} items - Panel items ({type, x, y, …})
 * @param {number} dx
 * @param {number} dy
 * @returns {object[]}
 *
 * @example offsetItems([{type: "jack", x: 5, y: 10}], 100, 2) // [{type: "jack", x: 105, y: 12}]
 */
function offsetItems(items, dx, dy) {
  return items.map((it) => ({...it, x: it.x + dx, y: it.y + dy, ...(it.x2 === undefined ? {} : {x2: it.x2 + dx, y2: it.y2 + dy})}));
}

/**
 * Pure function. Lays out a eurorack module panel (panel mm, origin top-left). Controls flow top to bottom
 * in groups: big knobs, small knobs, sliders, jacks; spare height is shared between groups and everything
 * shrinks when a narrow panel cannot hold its controls. Legends cycle through spec.labels in that order.
 *
 * @param {number} hp - Width in HP
 * @param {{colour: string, accent: string, legend: string, knobs: number, smallKnobs: number, sliders: number,
 *          jacks: number, labels: string[], title: string}} spec
 * @returns {{w: number, h: number, items: object[]}}
 *
 * @example moduleLayout(10, {colour: "#1d1f26", accent: "#cfd6e4", legend: "#f3efe6", knobs: 2, smallKnobs: 0,
 *   sliders: 0, jacks: 2, labels: ["TUNE", "FM", "IN", "OUT"], title: "ROOT"}).items.filter(i => i.label)
 *   // [{type: "knob", label: "TUNE", …}, {type: "knob", label: "FM", …}, {type: "jack", label: "IN", …}, {type: "jack", label: "OUT", …}]
 */
function moduleLayout(hp, spec) {
  const w = hp * HP_MM, h = PANEL_3U_MM, inner = w - 4, ink = spec.legend;
  const bigR = Math.min(9.5, inner * 0.3), smallR = Math.min(5.5, inner * 0.2);
  const groups = [
    {type: "knob", n: spec.knobs, cellW: bigR * 2 + 9, cellH: bigR * 2 + 13, r: bigR},
    {type: "knob", n: spec.smallKnobs, cellW: smallR * 2 + 8, cellH: smallR * 2 + 12, r: smallR},
    {type: "slider", n: spec.sliders, cellW: 11, cellH: 50, length: 36},
    {type: "jack", n: spec.jacks, cellW: 11.5, cellH: 15},
  ].filter((g) => g.n > 0);
  for (const g of groups) {
    g.cols = Math.max(1, Math.min(g.n, Math.floor(inner / g.cellW)));
    g.rows = Math.ceil(g.n / g.cols);
  }
  const top = 21, bottom = h - 9;   // below the title, above the bottom screws
  const natural = groups.reduce((s, g) => s + g.rows * g.cellH, 0);
  const scale = Math.min(1, (bottom - top) / natural);
  const gapY = Math.max(0, bottom - top - natural) / (groups.length + 1);
  const items = [
    {type: "fill", x: 0, y: 0, w, h, colour: spec.colour},
    {type: "frame", x: 0, y: 0, w, h, colour: shade(spec.colour, -0.35)},
    {type: "text", x: w / 2, y: 11, text: spec.title, size: Math.min(6, w * 0.15), weight: 800, ink, maxWidth: w - 4},
  ];
  let y = top + gapY, labelIndex = 0;
  for (const g of groups) {
    const cellH = g.cellH * scale;
    for (let i = 0; i < g.n; i++) {
      const row = Math.floor(i / g.cols), col = i % g.cols, inRow = Math.min(g.cols, g.n - row * g.cols);
      const x = 2 + ((col + 0.5) * inner) / inRow, cellTop = y + row * cellH;
      const label = cycle(spec.labels, labelIndex++);
      if (g.type === "knob") items.push({type: "knob", x, y: cellTop + cellH * 0.42, r: g.r * scale, label, cap: spec.accent, ink});
      if (g.type === "slider") items.push({type: "slider", x, y: cellTop + cellH * 0.45, length: g.length * scale, label, cap: spec.accent, ink});
      if (g.type === "jack") {
        const isOut = i === g.n - 1 && g.n > 1;
        const jy = cellTop + cellH * 0.62;
        if (isOut) items.push({type: "box", x: x - 5.2, y: jy - 11.2, w: 10.4, h: 17, colour: ink});
        items.push({type: "jack", x, y: jy, label, ink: isOut ? spec.colour : ink});
      }
    }
    y += g.rows * cellH + gapY;
  }
  const holeXs = hp >= 10 ? [MOUNT_HOLE_X_MM, MOUNT_HOLE_X_MM + (hp - 3) * HP_MM] : [MOUNT_HOLE_X_MM];
  for (const hx of holeXs) for (const hy of [MOUNT_HOLE_Y_MM, h - MOUNT_HOLE_Y_MM]) items.push({type: "screw", x: Math.min(hx, w - 3), y: hy});
  return {w, h, items};
}

/**
 * Pure function. Lays out a synth top panel (panel mm, origin top-left = back-left corner): a left zone
 * (display, buttons, name), a knob grid with section rules, optional faders on the right and an optional
 * bottom strip with jacks and the name.
 *
 * @param {number} w
 * @param {number} h
 * @param {{screen: string, cols: number, rows: number, sliders: number, leftZone: number, sliderZone: number,
 *          bottomStrip: number, name: string, accent: string, led: string}} s
 * @returns {object[]}
 *
 * @example synthPanelLayout(300, 90, {screen: "oled", cols: 4, rows: 2, sliders: 0, leftZone: 90, sliderZone: 0,
 *   bottomStrip: 0, name: "Moth", accent: "#ef7f6c", led: "#ffb347"}).filter(i => i.type === "knob").length // 8
 */
function synthPanelLayout(w, h, s) {
  const m = 7, items = [];
  const nameInLeft = s.bottomStrip === 0;
  if (s.leftZone > 40) {
    const sw = s.leftZone - 2 * m;
    if (s.screen === "oled") items.push({type: "screen", style: "oled", x: m + sw / 2, y: m + 12, w: sw, h: 22, text: s.name});
    if (s.screen === "leds") {
      items.push({type: "screen", style: "leds", x: m + sw * 0.32, y: m + 10, w: sw * 0.6, h: 16, text: "042"});
      spread(3, m + sw * 0.66, m + sw).forEach((x, i) => items.push({type: "led", x, y: m + 10, label: ["A", "B", "C"][i]}));
    }
    const by = s.screen === "none" ? m + 6 : m + 34;
    if (by + 16 < h - (nameInLeft ? 10 : 0)) {
      spread(4, m, m + sw).forEach((x, i) => {
        items.push({type: "led", x, y: by - 4.5});
        items.push({type: "button", x, y: by + 2, w: 9, h: 6, label: BUTTON_LABELS[i]});
      });
    }
    if (nameInLeft) items.push({type: "text", x: m, y: h - 6, text: s.name, size: TITLE_MM, weight: 800, align: "left", maxWidth: sw});
    items.push({type: "line", x: s.leftZone - 1, y: m, x2: s.leftZone - 1, y2: h - m - s.bottomStrip});
  }
  const kx0 = s.leftZone, kx1 = w - s.sliderZone, ky0 = 3, ky1 = h - s.bottomStrip;
  const cellW = (kx1 - kx0) / s.cols, cellH = (ky1 - ky0) / s.rows;
  const r = Math.min(cellW * 0.27, cellH * 0.24, 10);
  for (let row = 0; row < s.rows; row++) {
    const top = ky0 + row * cellH;
    if (row > 0) items.push({type: "line", x: kx0 + 4, y: top, x2: kx1 - 4, y2: top});
    if (s.rows > 1) items.push({type: "text", x: kx0 + 3, y: top + 3.2, text: cycle(SECTION_LABELS, row), size: 2.2, align: "left", weight: 800});
    spread(s.cols, kx0, kx1).forEach((x, col) =>
      items.push({type: "knob", x, y: top + cellH * 0.46, r, label: cycle(KNOB_LABELS, row * s.cols + col)}));
  }
  if (s.sliders > 0) {
    items.push({type: "line", x: kx1 + 1, y: m, x2: kx1 + 1, y2: ky1 - m});
    const len = ky1 - ky0 - 20;
    spread(s.sliders, kx1 + 3, w - 3).forEach((x, i) =>
      items.push({type: "slider", x, y: ky0 + 6 + len / 2, length: len, label: cycle(SLIDER_LABELS, i)}));
  }
  if (s.bottomStrip > 0) {
    const y = h - s.bottomStrip / 2;
    items.push({type: "line", x: m, y: h - s.bottomStrip, x2: w - m, y2: h - s.bottomStrip});
    items.push({type: "text", x: m, y: y - 1.6, text: s.name, size: TITLE_MM, weight: 800, align: "left", maxWidth: w * 0.45});
    items.push({type: "text", x: m, y: y + 3.6, text: "VOLTAGE GARDEN INSTRUMENTS", size: 1.9, align: "left", maxWidth: w * 0.45});
    JACK_LABELS.forEach((label, i) => items.push({type: "jack", x: w - m - 4 - (JACK_LABELS.length - 1 - i) * 15, y: y + 2.5, label}));
  }
  return items;
}

/**
 * Pure function. Lays out a drum machine panel: display and a knob row on top, transport buttons on the
 * left, the pad grid (4 columns) in the middle, name strip at the bottom. Returns the panel size too.
 *
 * @param {{padRows: number, padColours: string[], knobs: number, screen: string, name: string, lit: boolean[]}} s
 * @returns {{w: number, h: number, items: object[]}}
 *
 * @example drumPanelLayout({padRows: 2, padColours: ["#ef7f6c"], knobs: 4, screen: "leds", name: "Cricket",
 *   lit: []}).items.filter(i => i.type === "pad").length // 8
 */
function drumPanelLayout(s) {
  const m = 9, pad = 30, gap = 6, cols = 4, screenW = 58, knobPitch = 24, transportW = 46, topZone = 42, nameStrip = 16;
  const padsW = cols * pad + (cols - 1) * gap, padsH = s.padRows * pad + (s.padRows - 1) * gap;
  const w = Math.max(m + screenW + m + s.knobs * knobPitch + m, m + transportW + padsW + m);
  const h = topZone + padsH + nameStrip + 4;
  const items = [{type: "screen", style: s.screen, x: m + screenW / 2, y: m + 12, w: screenW, h: 22, text: s.screen === "leds" ? "128" : s.name}];
  spread(s.knobs, m + screenW + m, w - m).forEach((x, i) => items.push({type: "knob", x, y: m + 10, r: 7, label: cycle(DRUM_LABELS, i)}));
  items.push({type: "line", x: m, y: topZone - 3, x2: w - m, y2: topZone - 3});
  const px0 = m + transportW + (w - 2 * m - transportW - padsW) / 2, py0 = topZone + 2;
  for (let row = 0; row < s.padRows; row++) for (let col = 0; col < cols; col++) {
    const i = row * cols + col;
    items.push({type: "pad", x: px0 + col * (pad + gap) + pad / 2, y: py0 + row * (pad + gap) + pad / 2, size: pad,
      colour: cycle(s.padColours, row), lit: s.lit[i] ?? false});
  }
  spread(TRANSPORT_LABELS.length, py0, py0 + padsH).forEach((y, i) => {
    items.push({type: "button", x: m + 14, y: y - 2.5, w: 18, h: 7, label: TRANSPORT_LABELS[i]});
    items.push({type: "led", x: m + 30, y: y - 2.5, lit: i === 0});
  });
  items.push({type: "text", x: m, y: h - 8, text: s.name, size: TITLE_MM, weight: 800, align: "left", maxWidth: w * 0.6});
  items.push({type: "text", x: w - m, y: h - 8, text: "VOLTAGE GARDEN", size: 2, align: "right"});
  return {w, h, items};
}

/**
 * Pure function. Lays out a step sequencer panel: tempo section on the left, then rows of step buttons with
 * LEDs (grouped in fours), an optional knob above each step of the first row, name at the bottom left.
 *
 * @param {{steps: number, rows: number, stepKnobs: number, name: string, accent: string, pattern: boolean[]}} s
 * @returns {{w: number, h: number, items: object[]}}
 *
 * @example sequencerLayout({steps: 8, rows: 1, stepKnobs: 1, name: "Trellis", accent: "#8fd3b6", pattern: []})
 *   .items.filter(i => i.type === "button" && i.step).length // 8
 */
function sequencerLayout(s) {
  const m = 8, leftZone = 78, pitch = 21, rowPitch = 27, knobRow = s.stepKnobs ? 28 : 0, nameStrip = 14;
  const w = leftZone + s.steps * pitch + m;
  const h = Math.max(104, m + knobRow + s.rows * rowPitch + nameStrip);
  const items = [];
  const gy0 = m + knobRow, gy1 = gy0 + s.rows * rowPitch;
  for (let g = 0; g < s.steps / 4; g++) {
    items.push({type: "fill", x: leftZone + g * 4 * pitch + 1, y: m - 3, w: 4 * pitch - 2, h: gy1 - m + 4, radius: 2,
      colour: "rgba(255,255,255,0.06)"});
  }
  items.push({type: "screen", style: "leds", x: leftZone / 2, y: m + 10, w: leftZone - 2 * m, h: 18, text: "120"});
  items.push({type: "knob", x: m + 16, y: m + 42, r: 9, label: "TEMPO"});
  items.push({type: "knob", x: leftZone - m - 14, y: m + 44, r: 6, label: "SWING"});
  ["PLAY", "STOP"].forEach((label, i) => {
    const x = m + 13 + i * 30;
    items.push({type: "button", x, y: m + 70, w: 18, h: 8, label, colour: i === 0 ? s.accent : RUBBER_GREY});
  });
  items.push({type: "line", x: leftZone - 2, y: m, x2: leftZone - 2, y2: h - nameStrip});
  for (let step = 0; step < s.steps; step++) {
    const x = leftZone + (step + 0.5) * pitch;
    if (s.stepKnobs) items.push({type: "knob", x, y: m + 9, r: 5.6, label: String(step + 1)});
    for (let row = 0; row < s.rows; row++) {
      const on = s.pattern[row * s.steps + step] ?? false, y = gy0 + row * rowPitch;
      items.push({type: "led", x, y: y + 3, lit: on});
      items.push({type: "button", x, y: y + 13, w: 13, h: 13, step: true, colour: on ? s.accent : RUBBER_GREY});
    }
  }
  for (let row = 0; row < s.rows; row++) items.push({type: "text", x: leftZone + 3, y: gy0 + row * rowPitch + 3, text: "ABCD"[row % 4], size: 2.2, weight: 800, align: "left"});
  items.push({type: "text", x: m, y: h - 7, text: s.name, size: TITLE_MM, weight: 800, align: "left", maxWidth: leftZone + 60});
  items.push({type: "text", x: w - m, y: h - 7, text: "VOLTAGE GARDEN", size: 2, align: "right"});
  return {w, h, items};
}

// =====================================================================================================
// Random content (deterministic: ctx.rng is seeded per product)
// =====================================================================================================

/**
 * Near-pure function (advances rng). Picks a random module for a case: width, panel colour and controls.
 *
 * @param {number} maxHp - Space left on the rail
 * @param {string} accent - Case accent, used for some knob caps
 * @param {function(): number} rng
 * @returns {{hp: number, spec: object}}
 *
 * @example randomModule(84, "#ffb347", rng) // {hp: 10, spec: {colour: "#1d1f26", knobs: 2, jacks: 5, title: "MOSS", …}}
 */
function randomModule(maxHp, accent, rng) {
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const hp = Math.min(maxHp, pick(MODULE_HP_CHOICES));
  const colour = pick(MODULE_PANELS);
  const sliders = hp >= 8 && rng() < 0.2 ? Math.floor(hp / 3) : 0;
  const labels = Array.from({length: 12}, () => pick(CASE_LEGENDS));
  return {hp, spec: {
    colour, legend: inkOn(colour), accent: rng() < 0.45 ? accent : pick([MOONLIGHT, "#1d1f26", CORAL, MINT, CREAM]),
    knobs: sliders ? 0 : Math.round((rng() * hp) / 4), smallKnobs: Math.round((rng() * hp) / 5), sliders,
    jacks: 2 + Math.round((rng() * hp) / 2.5), labels, title: pick(CASE_TITLES),
  }};
}

/**
 * Near-pure function (advances rng). Paths of a loosely coiled hank of patch cables, pinched together by a
 * strap at strapAngle. Each path is a list of [x, y, z] points; both tails fan out towards the front (+Z).
 *
 * @param {number} count
 * @param {function(): number} rng
 * @param {{radius: number, turns: number, strapAngle: number}} shape
 * @returns {number[][][]}
 *
 * @example coilPaths(3, rng, {radius: 70, turns: 1, strapAngle: Math.PI}).length // 3
 */
function coilPaths(count, rng, shape) {
  const startAngle = Math.PI / 2 + 0.45, sweep = shape.turns * 2 * Math.PI - 0.9, samples = 40;
  return Array.from({length: count}, (_, i) => {
    const r = shape.radius + (i - count / 2) * 2.2 + (rng() - 0.5) * 6;
    const tiltX = (rng() - 0.5) * 0.22, tiltZ = (rng() - 0.5) * 0.22;
    const offR = Math.cos(i * 2.4) * Math.sqrt(i) * 2.2, offY = Math.sin(i * 2.4) * Math.sqrt(i) * 2.2;
    const loop = [];
    for (let k = 0; k <= samples; k++) {
      const a = startAngle + (sweep * k) / samples;
      const free = [r * Math.cos(a), 6 + i * 1.1 + r * (Math.cos(a) * tiltZ + Math.sin(a) * tiltX), r * Math.sin(a)];
      const tight = [(shape.radius + offR) * Math.cos(a), 8 + offY, (shape.radius + offR) * Math.sin(a)];
      const da = Math.atan2(Math.sin(a - shape.strapAngle), Math.cos(a - shape.strapAngle));
      const pinch = Math.exp(-((da / 0.55) ** 2));
      loop.push(free.map((v, j) => v + (tight[j] - v) * pinch));
    }
    const tail = (p, a, sign) => {
      const out = [Math.cos(a) * 0.8 + Math.sin(a) * sign * 0.3, 0, Math.sin(a) * 0.8 + 0.5];
      const len = 55 + rng() * 45, norm = Math.hypot(out[0], out[2]);
      const dir = [out[0] / norm, 0, out[2] / norm];
      return [[p[0] + dir[0] * len * 0.45, p[1] * 0.5 + 2, p[2] + dir[2] * len * 0.45], [p[0] + dir[0] * len, 4, p[2] + dir[2] * len]];
    };
    const head = tail(loop[0], startAngle, 1).reverse();
    return [...head, ...loop, ...tail(loop[loop.length - 1], startAngle + sweep, -1)];
  });
}

// =====================================================================================================
// three.js building blocks
// =====================================================================================================

/**
 * Pure function. A per-model cache so meshes inside one model share geometries and materials
 * (models are built fresh each time, so the viewer may dispose them freely).
 *
 * @returns {{get: function(string, function(): *): *}}
 *
 * @example makeKit().get("knob", () => new Geo()) === makeKit… // same object for the same key within one kit
 */
function makeKit() {
  const cache = new Map();
  return {
    /** Near-pure function (memoizes into this kit). Returns the cached value for key, making it once. */
    get(key, make) {
      if (!cache.has(key)) cache.set(key, make());
      return cache.get(key);
    },
  };
}

/**
 * Near-pure function (creates a detached DOM canvas). An offscreen canvas of the given pixel size.
 *
 * @param {number} w
 * @param {number} h
 * @returns {HTMLCanvasElement}
 *
 * @example makeCanvas(512, 256).width // 512
 */
function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/**
 * Pure function. Wraps a canvas as an sRGB texture.
 *
 * @param {object} THREE
 * @param {HTMLCanvasElement} canvas
 * @returns {THREE.CanvasTexture}
 *
 * @example canvasTexture(THREE, makeCanvas(64, 64)).colorSpace // "srgb"
 */
function canvasTexture(THREE, canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Near-pure function (advances rng, draws a canvas). Wood grain texture, tiled every WOOD_TILE_MM (extrude
 * UVs are in millimetres).
 *
 * @param {object} THREE
 * @param {function(): number} rng
 * @returns {THREE.CanvasTexture}
 *
 * @example woodTexture(THREE, rng).repeat.x // 1 / 240
 */
function woodTexture(THREE, rng) {
  const size = WOOD_TEXTURE_PX, c = makeCanvas(size, size), g = c.getContext("2d");
  g.fillStyle = WOOD;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < WOOD_GRAIN_LINES; i++) {
    const y0 = rng() * size, amp = 2 + rng() * 9, waves = 1 + Math.floor(rng() * 3), phase = rng() * 2 * Math.PI;
    g.strokeStyle = rng() < 0.6 ? "rgba(58,28,10,0.32)" : "rgba(214,160,108,0.2)";
    g.lineWidth = 0.6 + rng() * 2.6;
    g.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const y = y0 + amp * Math.sin((x / size) * waves * 2 * Math.PI + phase);
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }
  const tex = canvasTexture(THREE, c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / WOOD_TILE_MM, 1 / WOOD_TILE_MM);
  return tex;
}

/**
 * Pure function. The material palette for one model, memoized in kit (same colour -> same material).
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {function(): number} rng - Only used once, for the wood grain
 * @returns {object} {paint, plastic, rubber, metal, glass, led, pad, wood, cable, fabric}: colour -> material
 *
 * @example materialSet(THREE, kit, rng).paint("#cfd6e4") // MeshStandardMaterial, metalness 0.28
 */
function materialSet(THREE, kit, rng) {
  const std = (key, opts) => kit.get("mat:" + key, () => new THREE.MeshStandardMaterial(opts));
  const phys = (key, opts) => kit.get("mat:" + key, () => new THREE.MeshPhysicalMaterial(opts));
  return {
    /** Pure function. Painted metal body, e.g. paint("#3b4049"). */
    paint: (hex) => std("paint" + hex, {color: hex, roughness: 0.42, metalness: 0.28}),
    /** Pure function. Glossy plastic (knob caps, keys), e.g. plastic("#ef7f6c"). */
    plastic: (hex) => phys("plastic" + hex, {color: hex, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2}),
    /** Pure function. Matte rubber, e.g. rubber("#1d1e23"). */
    rubber: (hex) => std("rubber" + hex, {color: hex, roughness: 0.82}),
    /** Pure function. Polished metal, e.g. metal("#c9cdd4"). */
    metal: (hex) => std("metal" + hex, {color: hex, metalness: 1, roughness: 0.3}),
    /** Pure function. Black display glass. */
    glass: () => phys("glass", {color: SCREEN_GLASS, roughness: 0.1, clearcoat: 1}),
    /** Pure function. LED dome, lit or dark, e.g. led("#ffb347", true). */
    led: (hex, lit) => std("led" + hex + lit, lit
      ? {color: hex, emissive: hex, emissiveIntensity: LED_GLOW, roughness: 0.3}
      : {color: shade(hex, -0.55), emissive: hex, emissiveIntensity: 0.05, roughness: 0.3}),
    /** Pure function. Soft silicone drum pad, e.g. pad("#8fd3b6", false). */
    pad: (hex, lit) => phys("pad" + hex + lit, {color: lit ? shade(hex, 0.25) : shade(hex, -0.1), roughness: 0.6,
      emissive: hex, emissiveIntensity: lit ? PAD_GLOW : 0.04, sheen: 0.5}),
    /** Near-pure function (first call draws the grain with rng). Wood end cheeks. */
    wood: () => std("wood", {map: woodTexture(THREE, rng), roughness: 0.58, color: "#ffffff"}),
    /** Pure function. Glossy PVC cable, e.g. cable("#ef7f6c"). */
    cable: (hex) => phys("cable" + hex, {color: hex, roughness: 0.38, clearcoat: 0.3}),
    /** Pure function. Leather or fabric, e.g. fabric("#1c1d22"). */
    fabric: (hex) => std("fabric" + hex, {color: hex, roughness: 0.92}),
  };
}

/**
 * Pure function. A shadow-casting mesh at a position.
 *
 * @param {object} THREE
 * @param {THREE.BufferGeometry} geo
 * @param {THREE.Material} mat
 * @param {number} [x]
 * @param {number} [y]
 * @param {number} [z]
 * @returns {THREE.Mesh}
 *
 * @example place(THREE, geo, mat, 0, 5, 0).position.y // 5
 */
function place(THREE, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Pure function. A Shape through pts with every corner rounded; a point may carry its own radius as [x, y, r].
 *
 * @param {object} THREE
 * @param {number[][]} pts - [[x, y] or [x, y, r], …]
 * @param {number} radius - Default corner radius
 * @returns {THREE.Shape}
 *
 * @example roundedShape(THREE, [[0, 0], [10, 0], [10, 10], [0, 10]], 2) // a 10 mm square with 2 mm corners
 */
function roundedShape(THREE, pts, radius) {
  const shape = new THREE.Shape(), n = pts.length;
  pts.forEach(([x, y, r = radius], i) => {
    const a = towards([x, y], pts[(i - 1 + n) % n], r), b = towards([x, y], pts[(i + 1) % n], r);
    if (i === 0) shape.moveTo(a[0], a[1]); else shape.lineTo(a[0], a[1]);
    shape.quadraticCurveTo(x, y, b[0], b[1]);
  });
  shape.closePath();
  return shape;
}

/**
 * Pure function. Rounded box w × h × d centred on the origin (corners radius r in XY, bevelled Z edges).
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {number} w
 * @param {number} h
 * @param {number} d
 * @param {number} r
 * @returns {THREE.ExtrudeGeometry}
 *
 * @example roundedBox(THREE, kit, 20, 4, 20, 3) // a 20 × 4 × 20 mm pad with soft edges
 */
function roundedBox(THREE, kit, w, h, d, r) {
  return kit.get(`rbox:${w.toFixed(2)}:${h.toFixed(2)}:${d.toFixed(2)}:${r}`, () => {
    const b = Math.min(r, d / 2, w / 2, h / 2) * 0.5;
    const shape = roundedShape(THREE, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r);
    const geo = new THREE.ExtrudeGeometry(shape, {depth: d - 2 * b, bevelEnabled: b > 0, bevelThickness: b,
      bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 3});
    geo.translate(0, 0, -(d - 2 * b) / 2);
    return geo;
  });
}

/**
 * Pure function. A side profile extruded across the width: profile points are [back, up] in mm (back = 0 is
 * the front edge). Result spans x in ±width/2, front at z = 0, back towards -Z; corners rounded, edges bevelled.
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {number[][]} profile
 * @param {number} width
 * @param {number} radius
 * @returns {THREE.ExtrudeGeometry}
 *
 * @example profileSlab(THREE, kit, [[0, 0], [0, 40], [200, 40], [200, 0]], 300, 6) // a 300 × 40 × 200 mm slab
 */
function profileSlab(THREE, kit, profile, width, radius) {
  return kit.get(`slab:${JSON.stringify(profile)}:${width}:${radius}`, () => {
    const b = Math.min(BEVEL, width / 4);
    const geo = new THREE.ExtrudeGeometry(roundedShape(THREE, profile, radius), {depth: width - 2 * b, bevelEnabled: true,
      bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 6});
    geo.rotateY(Math.PI / 2);   // shape x (back) -> -Z, extrusion -> +X
    geo.translate(-(width - 2 * b) / 2, 0, 0);
    return geo;
  });
}

// ---------------------------------------------------------------- controls (built in panel space: +Y out of the panel, -Z towards the panel top)

/**
 * Near-pure function (advances rng for the pointer angle). A knob: dark skirt, coloured cap, pointer line.
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M - materialSet
 * @param {number} r - Cap radius in mm
 * @param {string} cap - Cap colour
 * @param {number} angle - Pointer angle, 0 = 12 o'clock, clockwise
 * @param {number} segs - Radial segments
 * @returns {THREE.Group}
 *
 * @example knobMesh(THREE, kit, M, 9, "#ef7f6c", 0.5, 28) // Group: skirt, cap, pointer
 */
function knobMesh(THREE, kit, M, r, cap, angle, segs) {
  const h = r * KNOB_HEIGHT_RATIO, skirtH = h * 0.2, key = `${r.toFixed(2)}:${segs}`;
  const skirt = kit.get("skirt:" + key, () => new THREE.CylinderGeometry(r * KNOB_SKIRT * 0.95, r * KNOB_SKIRT, skirtH, segs).translate(0, skirtH / 2, 0));
  const body = kit.get("cap:" + key, () => new THREE.LatheGeometry(
    [[r * 0.97, skirtH * 0.9], [r, h * 0.8], [r * 0.95, h * 0.95], [r * 0.82, h], [0.001, h]].map(([x, y]) => new THREE.Vector2(x, y)), segs));
  const pointer = kit.get("ptr:" + key, () => new THREE.BoxGeometry(r * 0.15, 0.5, r * 0.62).translate(0, h + 0.05, -r * 0.45));
  const g = new THREE.Group();
  g.add(place(THREE, skirt, M.plastic(RUBBER)), place(THREE, body, M.plastic(cap)), place(THREE, pointer, M.plastic(inkOn(cap) === INK_DARK ? INK_DARK : CREAM)));
  g.rotation.y = -angle;
  return g;
}

/**
 * Pure function. A 3.5 mm jack: hex nut, threaded bushing, dark hole.
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @param {number} segs
 * @returns {THREE.Group}
 *
 * @example jackMesh(THREE, kit, M, 16).children.length // 3
 */
function jackMesh(THREE, kit, M, segs) {
  const nut = kit.get("jnut", () => new THREE.CylinderGeometry(JACK.nutR, JACK.nutR, JACK.nutH, 6).translate(0, JACK.nutH / 2, 0));
  const bush = kit.get("jbush" + segs, () => new THREE.CylinderGeometry(JACK.bushR, JACK.bushR, JACK.bushH, segs).translate(0, JACK.nutH + JACK.bushH / 2 - 0.6, 0));
  const hole = kit.get("jhole" + segs, () => new THREE.CylinderGeometry(JACK.holeR, JACK.holeR, 0.3, segs).translate(0, JACK.nutH + JACK.bushH - 0.45, 0));
  const g = new THREE.Group();
  g.add(place(THREE, nut, M.metal(METAL)), place(THREE, bush, M.metal(shade(METAL, -0.1))), place(THREE, hole, M.rubber("#050506")));
  return g;
}

/**
 * Pure function. An LED dome.
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @param {string} colour
 * @param {boolean} lit
 * @returns {THREE.Mesh}
 *
 * @example ledMesh(THREE, kit, M, "#ffb347", true).material.emissiveIntensity // 2.4
 */
function ledMesh(THREE, kit, M, colour, lit) {
  const dome = kit.get("led", () => new THREE.SphereGeometry(LED_R, 12, 6, 0, 2 * Math.PI, 0, Math.PI / 2));
  return place(THREE, dome, M.led(colour, lit));
}

/**
 * Pure function. A soft rubber or plastic push button.
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @param {number} w
 * @param {number} d
 * @param {string} colour
 * @returns {THREE.Mesh}
 *
 * @example buttonMesh(THREE, kit, M, 13, 13, "#8fd3b6").position.y // 1.8
 */
function buttonMesh(THREE, kit, M, w, d, colour) {
  return place(THREE, roundedBox(THREE, kit, w, BUTTON_H, d, Math.min(2, w / 3)), M.rubber(colour), 0, BUTTON_H / 2, 0);
}

/**
 * Pure function. A fader: dark slot and a cap with a white index line at value (0 bottom .. 1 top).
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @param {number} length
 * @param {string} cap
 * @param {number} value
 * @returns {THREE.Group}
 *
 * @example sliderMesh(THREE, kit, M, 40, "#8fd3b6", 1) // cap at the top end of a 40 mm slot
 */
function sliderMesh(THREE, kit, M, length, cap, value) {
  const g = new THREE.Group(), z = (0.5 - value) * length * 0.9;
  g.add(place(THREE, roundedBox(THREE, kit, SLIDER.slotW, 0.6, length, 1), M.rubber("#050506"), 0, 0.2, 0));
  g.add(place(THREE, roundedBox(THREE, kit, SLIDER.capW, SLIDER.capH, SLIDER.capL, 1.6), M.plastic(cap), 0, SLIDER.capH / 2, z));
  g.add(place(THREE, kit.get("sline", () => new THREE.BoxGeometry(SLIDER.capW + 0.1, 0.3, 1)), M.plastic(inkOn(cap) === INK_DARK ? INK_DARK : CREAM), 0, SLIDER.capH + 0.05, z));
  return g;
}

/**
 * Pure function. A square silicone drum pad.
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @param {number} size
 * @param {string} colour
 * @param {boolean} lit
 * @returns {THREE.Mesh}
 *
 * @example padMesh(THREE, kit, M, 30, "#ef7f6c", true) // glowing coral pad
 */
function padMesh(THREE, kit, M, size, colour, lit) {
  return place(THREE, roundedBox(THREE, kit, size, PAD_H, size, 3.5), M.pad(colour, lit), 0, PAD_H / 2, 0);
}

/**
 * Pure function. A Phillips panel screw.
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @returns {THREE.Group}
 *
 * @example screwMesh(THREE, kit, M).children.length // 3
 */
function screwMesh(THREE, kit, M) {
  const head = kit.get("screw", () => new THREE.CylinderGeometry(2.5, 2.7, 1.2, 14).translate(0, 0.6, 0));
  const slot = kit.get("screwslot", () => new THREE.BoxGeometry(3.4, 0.4, 0.6).translate(0, 1.25, 0));
  const g = new THREE.Group(), cross = place(THREE, slot, M.rubber("#2a2b30"));
  cross.rotation.y = Math.PI / 2;
  g.add(place(THREE, head, M.metal(METAL)), place(THREE, slot, M.rubber("#2a2b30")), cross);
  return g;
}

/**
 * Near-pure function (advances rng, draws a canvas). A display: OLED with a waveform, or a 7-segment LED readout.
 *
 * @param {object} THREE
 * @param {{w: number, h: number, style: string, text: string}} it
 * @param {string} led - Display colour
 * @param {function(): number} rng
 * @returns {HTMLCanvasElement}
 *
 * @example drawScreen(THREE, {w: 58, h: 22, style: "leds", text: "128"}, "#ffb347", rng) // amber "128" on dark red
 */
function drawScreen(THREE, it, led, rng) {
  const c = makeCanvas(it.w * SCREEN_PX_PER_MM, it.h * SCREEN_PX_PER_MM), g = c.getContext("2d");
  g.scale(SCREEN_PX_PER_MM, SCREEN_PX_PER_MM);
  g.textBaseline = "middle";
  if (it.style === "leds") {
    g.fillStyle = "#1a0b08";
    g.fillRect(0, 0, it.w, it.h);
    g.font = `700 ${it.h * 0.72}px ${LEGEND_FONT}`;
    g.textAlign = "center";
    g.fillStyle = "rgba(255,255,255,0.06)";
    g.fillText("8".repeat(it.text.length), it.w / 2, it.h * 0.54);
    g.fillStyle = led;
    g.shadowColor = led;
    g.shadowBlur = 1.2;
    g.fillText(it.text, it.w / 2, it.h * 0.54);
    return c;
  }
  g.fillStyle = "#030405";
  g.fillRect(0, 0, it.w, it.h);
  g.fillStyle = led;
  g.font = `700 ${it.h * 0.17}px ${LEGEND_FONT}`;
  g.textAlign = "left";
  g.fillText(it.text.toUpperCase(), it.w * 0.05, it.h * 0.18, it.w * 0.62);  // maxWidth squeezes a long name to fit
  g.textAlign = "right";
  g.fillText("P" + String(1 + Math.floor(rng() * 99)).padStart(2, "0"), it.w * 0.95, it.h * 0.18);
  const f1 = 1 + Math.floor(rng() * 3), f2 = 3 + Math.floor(rng() * 5), mixAmount = 0.2 + rng() * 0.5;
  g.strokeStyle = led;
  g.lineWidth = 0.35;
  g.beginPath();
  for (let i = 0; i <= 80; i++) {
    const t = i / 80, x = it.w * (0.05 + 0.9 * t);
    const y = it.h * 0.6 - it.h * 0.25 * ((1 - mixAmount) * Math.sin(t * f1 * 2 * Math.PI) + mixAmount * Math.sin(t * f2 * 2 * Math.PI));
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  for (let i = 0; i < 6; i++) g.fillRect(it.w * (0.05 + i * 0.155), it.h * 0.9, it.w * 0.13 * (0.3 + 0.7 * rng()), it.h * 0.05);
  return c;
}

/**
 * Near-pure function (advances rng). A display module: glossy bezel plus a glowing screen face.
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @param {object} it - {w, h, style, text}
 * @param {string} led
 * @param {function(): number} rng
 * @returns {THREE.Group}
 *
 * @example screenMesh(THREE, kit, M, {w: 60, h: 22, style: "oled", text: "Moth"}, "#8fd3b6", rng)
 */
function screenMesh(THREE, kit, M, it, led, rng) {
  const g = new THREE.Group();
  g.add(place(THREE, roundedBox(THREE, kit, it.w + 3, 1.6, it.h + 3, 1.6), M.glass(), 0, 0.8, 0));
  const face = new THREE.PlaneGeometry(it.w, it.h).rotateX(-Math.PI / 2);
  const tex = canvasTexture(THREE, drawScreen(THREE, it, led, rng));
  g.add(place(THREE, face, new THREE.MeshStandardMaterial({color: "#000000", emissive: "#ffffff", emissiveMap: tex,
    emissiveIntensity: SCREEN_GLOW, roughness: 0.15}), 0, 1.62, 0));
  return g;
}

// ---------------------------------------------------------------- panels

/**
 * Command (draws on the canvas context). Prints one item's legend marks: labels, knob scales, jack rings,
 * fader scales, screw slots, rules and filled boxes. Context units are panel millimetres.
 *
 * @param {CanvasRenderingContext2D} g
 * @param {object} it - Panel item
 * @param {string} ink - Default ink colour
 */
function drawMark(g, it, ink) {
  const colour = it.ink ?? ink;
  const label = (text, x, y, size = LEGEND_MM, align = "center", weight = 600, maxWidth) => {
    g.fillStyle = colour;
    g.font = `${weight} ${size}px ${LEGEND_FONT}`;
    g.textAlign = align;
    g.fillText(text, x, y, maxWidth);
  };
  g.strokeStyle = colour;
  g.lineWidth = LINE_MM;
  if (it.type === "fill" || it.type === "box") {
    g.fillStyle = it.colour;
    g.beginPath();
    g.roundRect(it.x, it.y, it.w, it.h, it.radius ?? (it.type === "box" ? 1.2 : 0));
    g.fill();
  } else if (it.type === "frame") {
    g.strokeStyle = it.colour;
    g.strokeRect(it.x + 0.2, it.y + 0.2, it.w - 0.4, it.h - 0.4);
  } else if (it.type === "line") {
    g.globalAlpha = 0.45;
    g.beginPath();
    g.moveTo(it.x, it.y);
    g.lineTo(it.x2, it.y2);
    g.stroke();
    g.globalAlpha = 1;
  } else if (it.type === "text") {
    label(it.text, it.x, it.y, it.size, it.align, it.weight, it.maxWidth);
  } else if (it.type === "knob") {
    if (it.r >= TICK_MIN_R) {
      for (let k = 0; k < KNOB_TICKS; k++) {
        const a = -KNOB_SWEEP + (2 * KNOB_SWEEP * k) / (KNOB_TICKS - 1), r0 = it.r * 1.42, r1 = it.r * (k % 5 === 0 ? 1.68 : 1.56);
        g.beginPath();
        g.moveTo(it.x + Math.sin(a) * r0, it.y - Math.cos(a) * r0);
        g.lineTo(it.x + Math.sin(a) * r1, it.y - Math.cos(a) * r1);
        g.stroke();
      }
    }
    if (it.label) label(it.label, it.x, it.y + it.r * 1.5 + LEGEND_MM * 0.55, Math.min(LEGEND_MM, it.r * 0.75));
  } else if (it.type === "jack") {
    g.beginPath();
    g.arc(it.x, it.y, JACK.ring, 0, 2 * Math.PI);
    g.stroke();
    if (it.label) label(it.label, it.x, it.y - JACK.labelUp, 2.3, "center", 700);
  } else if (it.type === "slider") {
    for (let k = 0; k <= 10; k++) {
      const y = it.y - it.length / 2 + (it.length * k) / 10, half = k % 5 === 0 ? 4.6 : 3.4;
      g.beginPath();
      g.moveTo(it.x - half, y);
      g.lineTo(it.x - 2.6, y);
      g.moveTo(it.x + 2.6, y);
      g.lineTo(it.x + half, y);
      g.stroke();
    }
    if (it.label) label(it.label, it.x, it.y + it.length / 2 + 4.6, 2.3);
  } else if (it.type === "button") {
    if (it.label) label(it.label, it.x, it.y + it.h / 2 + LEGEND_MM * 0.85, 2.2);
  } else if (it.type === "led") {
    if (it.label) label(it.label, it.x, it.y + 4.2, 2.2);
  } else if (it.type === "screw") {
    g.fillStyle = "#08090b";
    g.beginPath();
    g.ellipse(it.x, it.y, 3.4, 1.8, 0, 0, 2 * Math.PI);
    g.fill();
  }
}

/** Panel item types that are printed only (no 3D part). */
const PRINTED_ONLY = new Set(["fill", "frame", "box", "line", "text"]);

/**
 * Near-pure function (advances rng). The 3D part of one panel item, or null for printed-only items.
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @param {object} it
 * @param {{accent: string, led: string, segments: number}} look
 * @param {function(): number} rng
 * @returns {THREE.Object3D|null}
 *
 * @example panelPart(THREE, kit, M, {type: "jack", x: 5, y: 5}, look, rng) // jack Group
 */
function panelPart(THREE, kit, M, it, look, rng) {
  if (PRINTED_ONLY.has(it.type)) return null;
  if (it.type === "knob") return knobMesh(THREE, kit, M, it.r, it.cap ?? look.accent, (rng() * 2 - 1) * KNOB_SWEEP, look.segments);
  if (it.type === "jack") return jackMesh(THREE, kit, M, look.segments);
  if (it.type === "led") return ledMesh(THREE, kit, M, it.colour ?? look.led, it.lit ?? rng() < 0.4);
  if (it.type === "button") return buttonMesh(THREE, kit, M, it.w, it.h, it.colour ?? RUBBER_GREY);
  if (it.type === "slider") return sliderMesh(THREE, kit, M, it.length, it.cap ?? look.accent, 0.15 + rng() * 0.7);
  if (it.type === "pad") return padMesh(THREE, kit, M, it.size, it.colour, it.lit);
  if (it.type === "screen") return screenMesh(THREE, kit, M, it, look.led, rng);
  if (it.type === "screw") return screwMesh(THREE, kit, M);
  throw new Error(`voltage models: unknown panel item type "${it.type}"`);
}

/**
 * Near-pure function (advances rng, draws a canvas). A complete control panel in panel space: a printed plane
 * (legends baked into its texture) plus every control. Panel space: x across, +Y out of the panel, the panel's
 * top edge towards -Z. Panel item (x, y) lands at (x - w/2, 0, y - h/2).
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @param {{w: number, h: number, bg: string, ink: string, accent: string, led: string, segments: number,
 *          metalness: number, roughness: number}} look
 * @param {object[]} items
 * @param {function(): number} rng
 * @returns {THREE.Group}
 *
 * @example buildPanel(THREE, kit, M, {w: 200, h: 80, bg: "#cfd6e4", ink: "#1b1d24", …}, items, rng)
 */
function buildPanel(THREE, kit, M, look, items, rng) {
  const px = Math.min(PX_PER_MM, MAX_TEXTURE_PX / Math.max(look.w, look.h));
  const canvas = makeCanvas(look.w * px, look.h * px), g = canvas.getContext("2d");
  g.scale(canvas.width / look.w, canvas.height / look.h);
  g.textBaseline = "middle";
  g.fillStyle = look.bg;
  g.fillRect(0, 0, look.w, look.h);
  for (const it of items) drawMark(g, it, look.ink);
  const group = new THREE.Group();
  const plane = new THREE.PlaneGeometry(look.w, look.h).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({map: canvasTexture(THREE, canvas), roughness: look.roughness, metalness: look.metalness});
  group.add(place(THREE, plane, mat));
  for (const it of items) {
    const part = panelPart(THREE, kit, M, it, look, rng);
    if (part === null) continue;
    part.position.set(it.x - look.w / 2, 0, it.y - look.h / 2);
    group.add(part);
  }
  return group;
}

/**
 * Pure function. A cable as a tube along pts, with a 3.5 mm plug on each end. By default the plugs point
 * along the cable's end tangents; endDirs ([dir0, dir1], unit [x, y, z] the plug tip points to) overrides.
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @param {number[][]} pts - [[x, y, z], …]
 * @param {string} colour
 * @param {{endDirs?: number[][], plugScale?: number, radius?: number, segments?: number, radial?: number}} [opts]
 * @returns {THREE.Group}
 *
 * @example cableMesh(THREE, kit, M, [[0, 0, 0], [50, 20, 0], [100, 0, 0]], "#ef7f6c") // arched coral cable
 */
function cableMesh(THREE, kit, M, pts, colour, opts = {}) {
  const scale = opts.plugScale ?? 1, radius = opts.radius ?? CABLE_R;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "centripetal");
  const segments = opts.segments ?? Math.max(24, Math.round(curve.getLength() / 6));
  const g = new THREE.Group();
  g.add(place(THREE, new THREE.TubeGeometry(curve, segments, radius, opts.radial ?? 8, false), M.cable(colour)));
  const metal = kit.get("plugmetal", () => new THREE.LatheGeometry([[0.001, 0], [1.1, 0.3], [1.6, 1.4], [1.15, 2.6], [1.75, 3.2],
    [1.75, 12], [2.7, 12.2], [2.7, 14.6]].map(([x, y]) => new THREE.Vector2(x, y)), 14));
  const boot = kit.get("plugboot", () => new THREE.LatheGeometry([[2.7, 14.4], [3.8, 14.6], [4, 17], [3.7, 26], [2.6, 31], [1.9, PLUG_LEN]]
    .map(([x, y]) => new THREE.Vector2(x, y)), 16));
  [0, 1].forEach((end) => {
    const tangent = curve.getTangentAt(end);
    const dir = opts.endDirs ? new THREE.Vector3(...opts.endDirs[end]).normalize() : (end === 0 ? tangent.negate() : tangent);
    const plug = new THREE.Group();
    plug.add(place(THREE, metal, M.metal(METAL)), place(THREE, boot, M.plastic(colour)));
    plug.scale.setScalar(scale);
    plug.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().negate());
    plug.position.copy(curve.getPointAt(end)).addScaledVector(dir, PLUG_LEN * scale);
    g.add(plug);
  });
  return g;
}

/**
 * Command (mutates root). Replaces groups of identical meshes (same geometry and material, at least
 * minCount of them) with one InstancedMesh each: same picture, far fewer draw calls.
 *
 * @param {object} THREE
 * @param {THREE.Object3D} root
 * @param {number} minCount
 * @returns {THREE.Object3D} root
 */
function instanceRepeats(THREE, root, minCount) {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert(), buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const key = o.geometry.uuid + "|" + o.material.uuid;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(o);
  });
  for (const meshes of buckets.values()) {
    if (meshes.length < minCount) continue;
    const inst = new THREE.InstancedMesh(meshes[0].geometry, meshes[0].material, meshes.length);
    meshes.forEach((m, i) => {
      inst.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(toRoot, m.matrixWorld));
      m.removeFromParent();
    });
    inst.castShadow = inst.receiveShadow = true;
    inst.computeBoundingBox();
    inst.computeBoundingSphere();
    root.add(inst);
  }
  return root;
}

/**
 * Pure function. A desk unit body (box or wedge) with feet and optional wood cheeks, plus an empty panel
 * group already sloped and placed on its top surface (add a buildPanel result to it).
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @param {{w: number, h: number, colour: string, frontH: number, slopeDeg: number, radius: number, cheeks: number}} s
 *   w × h is the flat top panel; the body adds its corner radius around it
 * @returns {{root: THREE.Group, panel: THREE.Group}}
 *
 * @example deskBody(THREE, kit, M, {w: 260, h: 90, colour: "#3b4049", frontH: 40, slopeDeg: 0, radius: 7, cheeks: 0})
 */
function deskBody(THREE, kit, M, s) {
  const slope = deg(s.slopeDeg), len = s.h + 2 * s.radius;
  const depth = len * Math.cos(slope), backH = s.frontH + len * Math.sin(slope), W = s.w + 2 * s.radius;
  const root = new THREE.Group();
  root.add(place(THREE, profileSlab(THREE, kit, [[0, 0], [0, s.frontH], [depth, backH], [depth, 0]], W, s.radius), M.paint(shade(s.colour, -0.06))));
  const foot = kit.get("foot", () => new THREE.CylinderGeometry(7, 7, 3, 20));
  for (const x of [-W / 2 + 20, W / 2 - 20]) for (const z of [-18, -depth + 18]) root.add(place(THREE, foot, M.rubber(RUBBER), x, -1.5, z));
  if (s.cheeks) {
    const t = 14, lip = 5;
    const cheek = profileSlab(THREE, kit, [[-1, 0], [-1, s.frontH + lip], [depth + 1, backH + lip], [depth + 1, 0]], t, 8);
    for (const sign of [-1, 1]) root.add(place(THREE, cheek, M.wood(), sign * (W / 2 + t / 2), 0, 0));
  }
  const panel = new THREE.Group();
  panel.position.set(0, (s.frontH + backH) / 2 + PANEL_LIFT, -depth / 2);
  panel.rotation.x = slope;
  root.add(panel);
  return {root, panel};
}

/**
 * Pure function. Look (colours and finish) of a painted panel.
 *
 * @param {number} w
 * @param {number} h
 * @param {string} bg
 * @param {string} accent
 * @param {string} led
 * @param {number} [segments]
 * @returns {object}
 *
 * @example panelLook(200, 80, "#cfd6e4", "#ef7f6c", "#ffb347").ink // "#1b1d24"
 */
function panelLook(w, h, bg, accent, led, segments = KNOB_SEGMENTS) {
  return {w, h, bg, ink: inkOn(bg), accent, led, segments, metalness: 0.25, roughness: 0.5};
}

// =====================================================================================================
// Kinds
// =====================================================================================================

const KEYBOARD_DEFAULTS = {colour: MOONLIGHT, accent: CORAL, led: AMBER, keys: 37, knobRows: 2, knobsPerRow: 6, cheeks: 1, screen: "oled", wheels: 1};
const KEYBOARD = {leftWheels: 66, leftPlain: 24, right: 24, shelfH: 14, panelAboveKeys: 15, blockAboveKeys: 9, slopeDeg: 9,
  panelBase: 46, panelRow: 32, leftZone: 100, radius: 6, cheekT: 15, cheekLip: 7, wheelR: 22, wheelT: 10, wheelUp: 7};

/**
 * Near-pure function (advances ctx.rng). Keyboard synth: sloped control panel behind a real keybed (C to C,
 * correct black-key layout), pitch and mod wheels, optional wood end cheeks.
 *
 * @param {object} THREE
 * @param {object} params - See KEYBOARD_DEFAULTS
 * @param {{colour: string|null, rng: function, product: {name: string}}} ctx
 * @returns {THREE.Group}
 *
 * @example buildKeyboardSynth(THREE, {keys: 25, wheels: 0}, ctx) // compact 25-key synth
 */
function buildKeyboardSynth(THREE, params, ctx) {
  const p = {...KEYBOARD_DEFAULTS, ...params}, K = KEYBOARD, colour = ctx.colour || p.colour;
  const kit = makeKit(), M = materialSet(THREE, kit, ctx.rng), root = new THREE.Group();
  const keys = keyboardLayout(p.keys);
  const leftW = p.wheels ? K.leftWheels : K.leftPlain, W = leftW + keys.whiteCount * KEY.whiteW + K.right;
  const keyTop = K.shelfH + KEY.whiteH, keyBack = KEY.whiteL + 4, blockH = keyTop + K.blockAboveKeys;
  const frontH = keyTop + KEY.blackRise + K.panelAboveKeys, slope = deg(K.slopeDeg);
  const panelLen = K.panelBase + p.knobRows * K.panelRow;
  const depth = keyBack + panelLen * Math.cos(slope), backH = frontH + panelLen * Math.sin(slope);
  const body = M.paint(shade(colour, -0.06));

  root.add(place(THREE, profileSlab(THREE, kit, [[0, 0], [0, K.shelfH], [keyBack, K.shelfH, 1.5], [keyBack, frontH], [depth, backH], [depth, 0]], W, K.radius), body));
  for (const [w, x] of [[leftW, -W / 2 + leftW / 2], [K.right, W / 2 - K.right / 2]]) {
    root.add(place(THREE, roundedBox(THREE, kit, w, blockH, keyBack, 5), body, x, blockH / 2, -keyBack / 2));
  }

  const x0 = -W / 2 + leftW, front = 1;
  const white = roundedBox(THREE, kit, KEY.whiteW - KEY.gap, KEY.whiteH, KEY.whiteL, 1.2);
  const black = roundedBox(THREE, kit, KEY.blackW, KEY.whiteH + KEY.blackRise, KEY.blackL, 1.2);
  for (const c of keys.whites) root.add(place(THREE, white, M.plastic(KEY_WHITE), x0 + c * KEY.whiteW, K.shelfH + KEY.whiteH / 2, front - KEY.whiteL / 2));
  for (const c of keys.blacks) {
    root.add(place(THREE, black, M.plastic(KEY_BLACK), x0 + c * KEY.whiteW, K.shelfH + (KEY.whiteH + KEY.blackRise) / 2, front - KEY.whiteL + KEY.blackL / 2));
  }

  if (p.wheels) {
    const wheel = kit.get("wheel", () => new THREE.CylinderGeometry(K.wheelR, K.wheelR, K.wheelT, 40).rotateZ(Math.PI / 2));
    const marker = kit.get("wheelmark", () => new THREE.BoxGeometry(K.wheelT + 0.4, 1.2, 3));
    [0.3, 0.7].forEach((share, i) => {
      const x = -W / 2 + leftW * share, z = -keyBack * 0.42, cy = blockH + K.wheelUp - K.wheelR;
      root.add(place(THREE, roundedBox(THREE, kit, K.wheelT + 5, 2, K.wheelR * 1.7, 1), M.rubber("#050506"), x, blockH - 0.6, z));
      const g = new THREE.Group();
      g.position.set(x, cy, z);
      g.rotation.x = i === 0 ? 0 : -0.35;
      g.add(place(THREE, wheel, M.rubber(RUBBER_GREY)), place(THREE, marker, M.plastic(CREAM), 0, K.wheelR, 0));
      root.add(g);
    });
  }

  if (p.cheeks) {
    const L = K.cheekLip;
    const cheek = profileSlab(THREE, kit, [[-3, 0], [-3, blockH + L], [keyBack - 12, frontH + L], [depth + 2, backH + L], [depth + 2, 0]], K.cheekT, 10);
    for (const sign of [-1, 1]) root.add(place(THREE, cheek, M.wood(), sign * (W / 2 + K.cheekT / 2), 0, 0));
  }

  const pw = W - 2 * K.radius, ph = panelLen - 2 * K.radius;
  const items = synthPanelLayout(pw, ph, {screen: p.screen, cols: p.knobsPerRow, rows: p.knobRows, sliders: 0,
    leftZone: Math.max(K.leftZone, leftW + 30), sliderZone: 0, bottomStrip: 0, name: ctx.product.name});
  const panel = buildPanel(THREE, kit, M, panelLook(pw, ph, colour, p.accent, p.led), items, ctx.rng);
  panel.position.set(0, (frontH + backH) / 2 + PANEL_LIFT, -(keyBack + depth) / 2);
  panel.rotation.x = slope;
  root.add(panel);
  return instanceRepeats(THREE, root, MIN_INSTANCES);
}

const DESKTOP_DEFAULTS = {colour: "#3b4049", accent: MINT, led: AMBER, knobCols: 5, knobRows: 2, sliders: 0, screen: "oled", wedge: 0, cheeks: 0};
const DESKTOP = {knobPitch: 34, rowPitch: 36, sliderPitch: 15, screenZone: 84, plainZone: 6, bottomStrip: 20, margin: 8,
  flatH: 42, wedgeFrontH: 30, wedgeSlopeDeg: 13, radius: 7};

/**
 * Near-pure function (advances ctx.rng). Desktop synth: flat box or angled wedge, knob grid, optional faders,
 * display and wood cheeks, jack strip along the front.
 *
 * @param {object} THREE
 * @param {object} params - See DESKTOP_DEFAULTS
 * @param {object} ctx
 * @returns {THREE.Group}
 *
 * @example buildDesktopSynth(THREE, {knobCols: 6, knobRows: 3, wedge: 1, cheeks: 1}, ctx) // big wooden wedge
 */
function buildDesktopSynth(THREE, params, ctx) {
  const p = {...DESKTOP_DEFAULTS, ...params}, D = DESKTOP, colour = ctx.colour || p.colour;
  const kit = makeKit(), M = materialSet(THREE, kit, ctx.rng);
  const leftZone = p.screen === "none" ? D.plainZone : D.screenZone;
  const sliderZone = p.sliders > 0 ? p.sliders * D.sliderPitch + D.margin : 0;
  const w = leftZone + p.knobCols * D.knobPitch + sliderZone + D.margin;
  const h = D.margin + p.knobRows * D.rowPitch + D.bottomStrip;
  const {root, panel} = deskBody(THREE, kit, M, {w, h, colour, frontH: p.wedge ? D.wedgeFrontH : D.flatH,
    slopeDeg: p.wedge ? D.wedgeSlopeDeg : 0, radius: D.radius, cheeks: p.cheeks});
  const items = synthPanelLayout(w, h, {screen: p.screen, cols: p.knobCols, rows: p.knobRows, sliders: p.sliders,
    leftZone, sliderZone, bottomStrip: D.bottomStrip, name: ctx.product.name});
  panel.add(buildPanel(THREE, kit, M, panelLook(w, h, colour, p.accent, p.led), items, ctx.rng));
  return instanceRepeats(THREE, root, MIN_INSTANCES);
}

const DRUM_DEFAULTS = {colour: INDIGO, accent: AMBER, led: AMBER, padRows: 4, padColours: [CORAL, AMBER, MINT, SKY], knobs: 6, screen: "oled"};
const DRUM = {frontH: 28, slopeDeg: 6, radius: 8, litShare: 0.28};

/**
 * Near-pure function (advances ctx.rng). Drum machine: 4-column pad grid (row colours cycle through
 * padColours, some pads lit), knob row, display, transport buttons.
 *
 * @param {object} THREE
 * @param {object} params - See DRUM_DEFAULTS
 * @param {object} ctx
 * @returns {THREE.Group}
 *
 * @example buildDrumMachine(THREE, {padRows: 2, knobs: 4, screen: "leds"}, ctx) // pocket drum box
 */
function buildDrumMachine(THREE, params, ctx) {
  const p = {...DRUM_DEFAULTS, ...params}, colour = ctx.colour || p.colour;
  const kit = makeKit(), M = materialSet(THREE, kit, ctx.rng);
  const lit = Array.from({length: p.padRows * 4}, () => ctx.rng() < DRUM.litShare);
  const {w, h, items} = drumPanelLayout({...p, name: ctx.product.name, lit});
  const {root, panel} = deskBody(THREE, kit, M, {w, h, colour, frontH: DRUM.frontH, slopeDeg: DRUM.slopeDeg, radius: DRUM.radius, cheeks: 0});
  panel.add(buildPanel(THREE, kit, M, panelLook(w, h, colour, p.accent, p.led), items, ctx.rng));
  return instanceRepeats(THREE, root, MIN_INSTANCES);
}

const SEQUENCER_DEFAULTS = {colour: "#3a3f7a", accent: MINT, led: AMBER, steps: 16, rows: 2, stepKnobs: 1};
const SEQUENCER = {frontH: 26, slopeDeg: 5, radius: 7, onShare: 0.38};

/**
 * Near-pure function (advances ctx.rng). Step sequencer: rows of step buttons with LEDs (a random beat
 * pattern lit in the accent colour), optional knob per step, tempo section with LED readout.
 *
 * @param {object} THREE
 * @param {object} params - See SEQUENCER_DEFAULTS
 * @param {object} ctx
 * @returns {THREE.Group}
 *
 * @example buildSequencer(THREE, {steps: 8, rows: 4, stepKnobs: 0}, ctx) // 8 × 4 grid
 */
function buildSequencer(THREE, params, ctx) {
  const p = {...SEQUENCER_DEFAULTS, ...params}, colour = ctx.colour || p.colour;
  const kit = makeKit(), M = materialSet(THREE, kit, ctx.rng);
  const pattern = Array.from({length: p.steps * p.rows}, (_, i) => i % 4 === 0 || ctx.rng() < SEQUENCER.onShare);
  const {w, h, items} = sequencerLayout({...p, name: ctx.product.name, pattern});
  const {root, panel} = deskBody(THREE, kit, M, {w, h, colour, frontH: SEQUENCER.frontH, slopeDeg: SEQUENCER.slopeDeg, radius: SEQUENCER.radius, cheeks: 0});
  panel.add(buildPanel(THREE, kit, M, panelLook(w, h, colour, p.accent, p.led), items, ctx.rng));
  return instanceRepeats(THREE, root, MIN_INSTANCES);
}

const MODULE_DEFAULTS = {colour: "#1d1f26", accent: MOONLIGHT, legend: CREAM, hp: 10, knobs: 3, smallKnobs: 2, sliders: 0, jacks: 6,
  labels: ["TUNE", "FM", "PW", "WAVE"], title: "ROOT"};
const MODULE = {pcbGap: 14, pcbH: 108, pcbT: 1.6, partsPerHp: 1.6};

/**
 * Near-pure function (advances rng). The back of a module: PCB behind the panel, pot and jack bodies,
 * a few components and the power header with its ribbon cable. Module space: x across, y up from the panel
 * bottom, panel front face at z = 0.
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @param {{w: number, h: number, items: object[]}} layout - moduleLayout result
 * @param {function(): number} rng
 * @returns {THREE.Group}
 *
 * @example moduleInnards(THREE, kit, M, moduleLayout(10, spec), rng) // PCB with parts
 */
function moduleInnards(THREE, kit, M, layout, rng) {
  const g = new THREE.Group(), {w, h} = layout, pcbZ = -PANEL_MM - MODULE.pcbGap, gapMid = (-PANEL_MM + pcbZ) / 2;
  g.add(place(THREE, roundedBox(THREE, kit, w - 3, MODULE.pcbH, MODULE.pcbT, 1), M.paint(PCB_GREEN), 0, h / 2, pcbZ - MODULE.pcbT / 2));
  for (const it of layout.items) {
    const x = it.x - w / 2, y = h - it.y;
    if (it.type === "knob") g.add(place(THREE, roundedBox(THREE, kit, 9.5, 9.5, MODULE.pcbGap, 0.5), M.metal("#8d939c"), x, y, gapMid));
    if (it.type === "jack") g.add(place(THREE, roundedBox(THREE, kit, 8, 9, MODULE.pcbGap, 0.5), M.rubber(RUBBER), x, y, gapMid));
    if (it.type === "slider") g.add(place(THREE, roundedBox(THREE, kit, 8, it.length + 8, MODULE.pcbGap * 0.6, 0.5), M.metal("#8d939c"), x, y, gapMid));
  }
  const back = pcbZ - MODULE.pcbT;
  const parts = Math.round(MODULE.partsPerHp * w / HP_MM);
  for (let i = 0; i < parts; i++) {
    const x = (rng() - 0.5) * (w - 8), y = h / 2 + (rng() - 0.25) * MODULE.pcbH * 0.7;
    if (rng() < 0.4) {
      const r = 2 + rng() * 2, len = 5 + rng() * 6;
      const cap = kit.get(`ecap:${r.toFixed(1)}:${len.toFixed(1)}`, () => new THREE.CylinderGeometry(r, r, len, 14).rotateX(Math.PI / 2));
      g.add(place(THREE, cap, M.plastic(rng() < 0.5 ? "#2b3f8a" : "#141518"), x, y, back - len / 2));
    } else {
      g.add(place(THREE, roundedBox(THREE, kit, 6, 9, 2.4, 0.4), M.rubber("#111214"), x, y, back - 1.2));
    }
  }
  g.add(place(THREE, roundedBox(THREE, kit, 14, 6, 9, 0.6), M.rubber("#111214"), 0, 20, back - 4.5));
  const ribbon = place(THREE, roundedBox(THREE, kit, 15, 1, 46, 0.4), M.rubber("#a7abb3"), 0, 14, back - 26);
  ribbon.rotation.x = -0.35;
  const stripe = place(THREE, new THREE.BoxGeometry(1.4, 1.1, 46), M.rubber("#c8453c"), -6.6, 0, 0);
  ribbon.add(stripe);
  g.add(ribbon);
  return g;
}

/**
 * Near-pure function (advances ctx.rng). Eurorack module standing upright: aluminium 3U panel (width hp × 5.08 mm)
 * with title, knobs, faders and jacks (the last jack boxed as the output), screws in the mounting slots, PCB behind.
 *
 * @param {object} THREE
 * @param {object} params - See MODULE_DEFAULTS
 * @param {object} ctx
 * @returns {THREE.Group}
 *
 * @example buildEurorackModule(THREE, {hp: 4, knobs: 1, jacks: 4, title: "SEED"}, ctx) // skinny utility module
 */
function buildEurorackModule(THREE, params, ctx) {
  const p = {...MODULE_DEFAULTS, ...params}, colour = ctx.colour || p.colour;
  const kit = makeKit(), M = materialSet(THREE, kit, ctx.rng), root = new THREE.Group();
  const layout = moduleLayout(p.hp, {...p, colour});
  root.add(place(THREE, roundedBox(THREE, kit, layout.w - 0.3, layout.h, PANEL_MM, 0.6), M.paint(colour), 0, layout.h / 2, -PANEL_MM / 2));
  const panel = buildPanel(THREE, kit, M, {...panelLook(layout.w - 0.3, layout.h, colour, p.accent, AMBER), ink: p.legend}, layout.items, ctx.rng);
  panel.rotation.x = Math.PI / 2;
  panel.position.set(0, layout.h / 2, PANEL_LIFT);
  root.add(panel, moduleInnards(THREE, kit, M, layout, ctx.rng));
  return instanceRepeats(THREE, root, MIN_INSTANCES);
}

const CASE_DEFAULTS = {colour: "#2a2c33", accent: AMBER, hp: 84, rows: 2, cheeks: 1, fill: 0.85};
const CASE = {sideClear: 2, shell: 10, side: 12, cheek: 16, depth: 100, lip: 7, railH: 9, cablesPerRow: 2.5,
  cableColours: [CORAL, AMBER, MINT, SKY, MOONLIGHT], handleRise: 34, handleSpan: 0.4};

/**
 * Near-pure function (advances rng). One case row: random modules packed from the left until fill, as a
 * single printed panel (rails show where the row is empty) and the list of jack positions for patching.
 *
 * @param {object} THREE
 * @param {{get: function}} kit
 * @param {object} M
 * @param {{hp: number, fill: number, accent: string}} p
 * @param {function(): number} rng
 * @returns {{group: THREE.Group, jacks: {x: number, y: number}[], w: number, h: number}}
 *
 * @example caseRow(THREE, kit, M, {hp: 84, fill: 0.85, accent: "#ffb347"}, rng).jacks.length // e.g. 31
 */
function caseRow(THREE, kit, M, p, rng) {
  const w = p.hp * HP_MM + 2 * CASE.sideClear, h = ROW_3U_MM, rail = CASE.railH;
  const items = [
    {type: "fill", x: 0, y: 0, w, h: rail, colour: RAIL_METAL},
    {type: "fill", x: 0, y: h - rail, w, h: rail, colour: RAIL_METAL},
  ];
  let used = 0;
  while (used < p.hp * p.fill) {
    const {hp, spec} = randomModule(p.hp - used, p.accent, rng);
    items.push(...offsetItems(moduleLayout(hp, spec).items, CASE.sideClear + used * HP_MM, (ROW_3U_MM - PANEL_3U_MM) / 2));
    used += hp;
  }
  const look = {...panelLook(w, h, CASE_INTERIOR, p.accent, p.accent, CASE_KNOB_SEGMENTS), ink: INK_LIGHT};
  const group = buildPanel(THREE, kit, M, look, items, rng);
  const jacks = items.filter((it) => it.type === "jack").map((it) => ({x: it.x - w / 2, y: h / 2 - it.y}));
  return {group, jacks, w, h};
}

/**
 * Near-pure function (advances rng). Eurorack case: tolex shell (or wood cheeks), carry handle, rows of
 * random modules filled to `fill`, and a few drooping patch cables between jacks.
 *
 * @param {object} THREE
 * @param {object} params - See CASE_DEFAULTS
 * @param {object} ctx
 * @returns {THREE.Group}
 *
 * @example buildCase(THREE, {hp: 104, rows: 3, fill: 0.6}, ctx) // big half-filled case
 */
function buildCase(THREE, params, ctx) {
  const p = {...CASE_DEFAULTS, ...params}, colour = ctx.colour || p.colour, rng = ctx.rng;
  const kit = makeKit(), M = materialSet(THREE, kit, rng), root = new THREE.Group(), C = CASE;
  const Wi = p.hp * HP_MM + 2 * C.sideClear, Hi = p.rows * ROW_3U_MM, H = Hi + 2 * C.shell;
  const tolex = M.fabric(colour), zMid = (C.lip - C.depth) / 2;
  root.add(place(THREE, roundedBox(THREE, kit, Wi, C.shell, C.depth + C.lip, 3), tolex, 0, C.shell / 2, zMid));
  root.add(place(THREE, roundedBox(THREE, kit, Wi, C.shell, C.depth + C.lip, 3), tolex, 0, H - C.shell / 2, zMid));
  root.add(place(THREE, roundedBox(THREE, kit, Wi, Hi, C.shell, 2), tolex, 0, H / 2, -C.depth + C.shell / 2));
  const sideT = p.cheeks ? C.cheek : C.side;
  const sideGeo = p.cheeks
    ? profileSlab(THREE, kit, [[-C.lip - 2, -2], [-C.lip - 2, H + 4], [C.depth + 2, H + 4], [C.depth + 2, -2]], sideT, 12)
    : profileSlab(THREE, kit, [[-C.lip, 0], [-C.lip, H], [C.depth, H], [C.depth, 0]], sideT, 5);
  for (const sign of [-1, 1]) root.add(place(THREE, sideGeo, p.cheeks ? M.wood() : tolex, sign * (Wi / 2 + sideT / 2), 0, 0));

  const jacks = [];
  for (let r = 0; r < p.rows; r++) {
    const row = caseRow(THREE, kit, M, p, rng), cy = H - C.shell - (r + 0.5) * ROW_3U_MM;
    row.group.rotation.x = Math.PI / 2;
    row.group.position.set(0, cy, 0);
    root.add(row.group);
    jacks.push(...row.jacks.map((j) => ({x: j.x, y: cy + j.y})));
  }

  const cables = Math.round(p.rows * C.cablesPerRow), jackTop = JACK.nutH + JACK.bushH, out = PLUG_LEN - PLUG_INSERT + jackTop;
  for (let i = 0; i < cables && jacks.length > 1; i++) {
    const a = jacks.splice(Math.floor(rng() * jacks.length), 1)[0];
    const b = jacks.splice(Math.floor(rng() * jacks.length), 1)[0];
    const dist = Math.hypot(a.x - b.x, a.y - b.y), sag = 12 + dist * 0.28;
    const pts = [[a.x, a.y, out], [a.x, a.y - sag * 0.3, out + 10], [(a.x + b.x) / 2, Math.min(a.y, b.y) - sag, out + 18],
      [b.x, b.y - sag * 0.3, out + 10], [b.x, b.y, out]];
    root.add(cableMesh(THREE, kit, M, pts, cycle(C.cableColours, i), {endDirs: [[0, 0, -1], [0, 0, -1]], radial: 6}));
  }

  const span = Wi * C.handleSpan, handlePts = Array.from({length: 9}, (_, i) => {
    const t = i / 8;
    return [-span / 2 + span * t, H + 3 + C.handleRise * Math.sin(Math.PI * t) ** 0.6, -C.depth / 2];
  });
  root.add(place(THREE, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(handlePts.map((q) => new THREE.Vector3(...q))), 48, 5, 10), M.fabric(LEATHER)));
  for (const sign of [-1, 1]) root.add(place(THREE, roundedBox(THREE, kit, 18, 8, 24, 2), M.metal(METAL), sign * span / 2, H + 3, -C.depth / 2));
  const foot = kit.get("foot", () => new THREE.CylinderGeometry(9, 9, 4, 20));
  for (const x of [-Wi / 2 + 25, Wi / 2 - 25]) for (const z of [-15, -C.depth + 20]) root.add(place(THREE, foot, M.rubber(RUBBER), x, -2, z));
  return instanceRepeats(THREE, root, MIN_INSTANCES);
}

const CABLES_DEFAULTS = {colour: CORAL, colours: [MINT, AMBER, SKY, MOONLIGHT], count: 8};
const CABLES = {radius: 52, turns: 1, strapAngle: Math.PI + 0.5, strapColour: INDIGO, thickness: 2.4, plugScale: 1.5, hang: Math.PI * 0.42};  // a tight hank of bold cables: the viewer scales the whole hank to its frame, so thin long cables read as threads

/**
 * Near-pure function (advances ctx.rng). A coiled hank of patch cables with plugs on both ends fanned out at
 * the front, held by a hook-and-loop strap. The first cable uses the main colour, the rest cycle through colours.
 *
 * @param {object} THREE
 * @param {object} params - See CABLES_DEFAULTS
 * @param {object} ctx
 * @returns {THREE.Group}
 *
 * @example buildPatchCables(THREE, {count: 3}, ctx) // three-cable hank
 */
function buildPatchCables(THREE, params, ctx) {
  const p = {...CABLES_DEFAULTS, ...params}, colour = ctx.colour || p.colour;
  const kit = makeKit(), M = materialSet(THREE, kit, ctx.rng), root = new THREE.Group();
  const paths = coilPaths(p.count, ctx.rng, CABLES);
  paths.forEach((pts, i) => root.add(cableMesh(THREE, kit, M, pts, i % 2 === 0 ? colour : cycle(p.colours, Math.floor(i / 2)), {radius: CABLE_R * CABLES.thickness, plugScale: CABLES.plugScale})));
  const a = CABLES.strapAngle, spread = Math.sqrt(p.count) * 2.2 + CABLE_R * CABLES.thickness + 2;
  const strap = place(THREE, new THREE.TorusGeometry(spread, 2.2, 10, 32).scale(1, 1, 3), M.fabric(CABLES.strapColour),
    CABLES.radius * Math.cos(a), 8, CABLES.radius * Math.sin(a));
  strap.rotation.y = -a;
  const tab = place(THREE, roundedBox(THREE, kit, 14, 1.6, 12, 0.6), M.fabric(shade(CABLES.strapColour, 0.15)), spread + 6, 0, 0);
  strap.add(tab);
  root.add(strap);
  root.rotation.x = CABLES.hang;  // stood up facing the camera, tails and plugs hanging below, like the drawn hank
  return new THREE.Group().add(root);
}

const HEADPHONE_DEFAULTS = {colour: "#3b4049", accent: AMBER, cushion: "#1c1d22", cable: 1};
const PHONES = {headHalf: 75, cushionT: 22, cushionR: 50, cushionHole: 24, cupR: 46, cupDepth: 30, yokeR: 55, yokeTube: 3.6,
  sliderLen: 26, bandRy: 105, bandW: 34, bandT: 7, coilR: 5.5, coilTurns: 16, coilLen: 120, cableR: 1.7, plugScale: 1.35};

/**
 * Pure function. A ring (lathe) whose cross-section is a rounded rectangle: the ear cushion.
 * Axis along Y, spanning y = 0..t.
 *
 * @param {object} THREE
 * @param {number} r0 - Inner radius
 * @param {number} r1 - Outer radius
 * @param {number} t - Thickness
 * @returns {THREE.LatheGeometry}
 *
 * @example cushionGeometry(THREE, 24, 50, 22) // plush ring 100 mm across
 */
function cushionGeometry(THREE, r0, r1, t) {
  const cx = (r0 + r1) / 2, hx = (r1 - r0) / 2, hy = t / 2, pts = [];
  for (let i = 0; i <= 32; i++) {
    const a = -Math.PI / 2 + (i / 32) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    pts.push(new THREE.Vector2(cx + hx * Math.sign(c) * Math.abs(c) ** 0.5, hy + hy * Math.sign(s) * Math.abs(s) ** 0.6));
  }
  return new THREE.LatheGeometry(pts, 48);
}

/**
 * Near-pure function (advances ctx.rng via the plug). Closed-back studio headphones: plush cushions, domed
 * cups with an accent trim ring, forked yokes, sliding headband with padding, optional coiled cable.
 *
 * @param {object} THREE
 * @param {object} params - See HEADPHONE_DEFAULTS
 * @param {object} ctx
 * @returns {THREE.Group}
 *
 * @example buildHeadphones(THREE, {cable: 0}, ctx) // headphones without the cable
 */
function buildHeadphones(THREE, params, ctx) {
  const p = {...HEADPHONE_DEFAULTS, ...params}, colour = ctx.colour || p.colour, P = PHONES;
  const kit = makeKit(), M = materialSet(THREE, kit, ctx.rng), root = new THREE.Group();
  const cupStart = P.headHalf + P.cushionT, cupMid = cupStart + P.cupDepth / 2;
  const cushion = cushionGeometry(THREE, P.cushionHole, P.cushionR, P.cushionT);
  const cup = new THREE.LatheGeometry([[0.001, 0], [P.cupR, 0], [P.cupR, P.cupDepth * 0.5], [P.cupR * 0.93, P.cupDepth * 0.88],
    [P.cupR * 0.72, P.cupDepth], [0.001, P.cupDepth]].map(([x, y]) => new THREE.Vector2(x, y)), 56);
  const ring = new THREE.TorusGeometry(P.cupR * 0.99, 1.8, 10, 56);
  const plate = new THREE.CylinderGeometry(P.cupR * 0.6, P.cupR * 0.6, 1.2, 48);
  const yokeCurve = new THREE.CatmullRomCurve3(Array.from({length: 13}, (_, i) => {
    const a = (i / 12) * Math.PI;
    return new THREE.Vector3(0, P.yokeR * Math.sin(a), P.yokeR * Math.cos(a));
  }));
  const yoke = new THREE.TubeGeometry(yokeCurve, 48, P.yokeTube, 10);
  const pivot = new THREE.CylinderGeometry(3.4, 3.4, P.yokeR - P.cupR, 16).rotateX(Math.PI / 2);
  const slider = roundedBox(THREE, kit, 9, P.sliderLen, 3.4, 1.2);
  const shell = M.plastic(colour), trim = M.plastic(p.accent), steel = M.metal(METAL);
  for (const sign of [-1, 1]) {
    const side = new THREE.Group();
    side.rotation.z = -sign * Math.PI / 2;   // lathe axis (+Y) -> outward (±X)
    side.position.x = sign * P.headHalf;
    side.add(place(THREE, cushion, M.fabric(p.cushion)));
    side.add(place(THREE, cup, shell, 0, P.cushionT, 0));
    const rim = place(THREE, ring, trim, 0, P.cushionT + P.cupDepth * 0.5, 0);
    rim.rotation.x = Math.PI / 2;
    side.add(rim, place(THREE, plate, steel, 0, P.cushionT + P.cupDepth + 0.3, 0));
    root.add(side);
    const fork = new THREE.Group();
    fork.position.x = sign * cupMid;
    fork.add(place(THREE, yoke, M.paint(shade(colour, -0.2))));
    for (const z of [-1, 1]) fork.add(place(THREE, pivot, steel, 0, 0, z * (P.cupR + P.yokeR) / 2));
    fork.add(place(THREE, slider, steel, 0, P.yokeR + P.sliderLen / 2 - 2, 0));
    root.add(fork);
  }
  const baseY = P.yokeR + P.sliderLen - 4;
  const arch = (rx, ry, from, to) => new THREE.CatmullRomCurve3(Array.from({length: 25}, (_, i) => {
    const a = from + ((to - from) * i) / 24;
    return new THREE.Vector3(rx * Math.cos(a), baseY + ry * Math.sin(a), 0);
  }));
  const bandShape = roundedShape(THREE, [[-P.bandW / 2, -P.bandT / 2], [P.bandW / 2, -P.bandT / 2], [P.bandW / 2, P.bandT / 2], [-P.bandW / 2, P.bandT / 2]], 3);
  root.add(place(THREE, new THREE.ExtrudeGeometry(bandShape, {steps: 72, bevelEnabled: false, extrudePath: arch(cupMid, P.bandRy, Math.PI, 0)}), shell));
  const padShape = roundedShape(THREE, [[-P.bandW * 0.4, -5], [P.bandW * 0.4, -5], [P.bandW * 0.4, 5], [-P.bandW * 0.4, 5]], 4.5);
  const pad = arch(cupMid - P.bandT, P.bandRy - P.bandT, Math.PI - 0.55, 0.55);
  root.add(place(THREE, new THREE.ExtrudeGeometry(padShape, {steps: 48, bevelEnabled: false, extrudePath: pad}), M.fabric(p.cushion)));
  if (p.cable) {
    const floor = -P.cushionR + P.cableR, x0 = -cupMid, coilY = floor + P.coilR, coilZ = 75, coilX0 = x0 + 30;
    const pts = [[x0, -P.cupR * 0.85, 6], [x0 + 2, floor + 4, 30], [x0 + 12, coilY, coilZ - 6]];
    const n = P.coilTurns * 10;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = t * P.coilTurns * 2 * Math.PI;
      pts.push([coilX0 + t * P.coilLen, coilY - P.coilR * Math.cos(a), coilZ + P.coilR * Math.sin(a)]);
    }
    const end = coilX0 + P.coilLen;
    pts.push([end + 22, floor + 1, coilZ + 4], [end + 50, floor, coilZ + 2]);
    root.add(cableMesh(THREE, kit, M, pts, shade(colour, -0.45), {plugScale: P.plugScale, radius: P.cableR, segments: n * 3 + 40}));
  }
  return root;
}

// =====================================================================================================
// Export
// =====================================================================================================

/**
 * Albedo scale for dielectric (non-metal) materials. The shop's viewer lights products brightly (ACES tone mapping, a room
 * environment, key and hemisphere lights), which lifts swatch-coloured paint and plastic to pastel; scaling the albedo
 * brings the lit side back to about the swatch colour (the value the Cairn & Crest models use).
 */
const STUDIO_ALBEDO = 0.55;

/**
 * Command (mutates the materials of object). Scales every dielectric material's colour by STUDIO_ALBEDO, once per material.
 * Metals, emissive LEDs and pads keep their colour.
 *
 * @example toneForStudio(group) // the same group, its paint and plastic colours at 55 %
 */
function toneForStudio(object) {
  const seen = new Set();
  object.traverse(node => {
    if (!node.isMesh) return;
    for (const material of [node.material].flat()) {
      if (seen.has(material) || material.metalness >= 1 || (material.emissiveIntensity > 0.05 && material.emissive?.getHex())) continue;
      seen.add(material);
      material.color?.multiplyScalar(STUDIO_ALBEDO);
    }
  });
  return object;
}

export const kinds = {
  "keyboard-synth": {label: "Keyboard synth", defaults: KEYBOARD_DEFAULTS, build: buildKeyboardSynth},
  "desktop-synth": {label: "Desktop synth", defaults: DESKTOP_DEFAULTS, build: buildDesktopSynth},
  "drum-machine": {label: "Drum machine", defaults: DRUM_DEFAULTS, build: buildDrumMachine},
  "eurorack-module": {label: "Eurorack module", defaults: MODULE_DEFAULTS, build: buildEurorackModule},
  sequencer: {label: "Step sequencer", defaults: SEQUENCER_DEFAULTS, build: buildSequencer},
  "patch-cables": {label: "Patch cables", defaults: CABLES_DEFAULTS, build: buildPatchCables},
  headphones: {label: "Headphones", defaults: HEADPHONE_DEFAULTS, build: buildHeadphones},
  case: {label: "Eurorack case", defaults: CASE_DEFAULTS, build: buildCase},
};

for (const kind of Object.values(kinds)) {  // every model is toned for the studio lighting
  const build = kind.build;
  kind.build = (THREE, params, ctx) => toneForStudio(build(THREE, params, ctx));
}
