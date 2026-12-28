/**
 * Helpers for procedural SVG product art: seeded randomness, colour maths and small SVG builders.
 * Every function here is pure and returns numbers or SVG markup strings.
 */

/**
 * Pure function. A 32-bit hash of a string (FNV-1a), for seeding.
 *
 * Examples:
 *     hashString("moss")  // 4132641107 (same input, same number)
 */
export function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}

/**
 * Near-pure function (each call advances the returned generator's state). A seeded random generator (mulberry32):
 * returns a function giving floats in [0, 1).
 *
 * Examples:
 *     const rng = seeded(42); rng()  // 0.6011037519201636 (always, for seed 42)
 */
export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. Parse "#rgb" or "#rrggbb" into [r, g, b] (0..255).
 *
 * Examples:
 *     hexToRgb("#ff8000")  // [255, 128, 0]
 *     hexToRgb("#f80")  // [255, 136, 0]
 */
export function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? [...clean].map(c => c + c).join("") : clean.slice(0, 6);
  if (!/^[0-9a-fA-F]{6}$/.test(full)) throw new Error(`Not a hex colour: "${hex}"`);
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
}

/**
 * Pure function. [r, g, b] (0..255, clamped and rounded) to "#rrggbb".
 *
 * Examples:
 *     rgbToHex([255, 128, 0])  // "#ff8000"
 */
export function rgbToHex(rgb) {
  return "#" + rgb.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");
}

/**
 * Pure function. Mix two hex colours; t=0 gives a, t=1 gives b.
 *
 * Examples:
 *     mix("#000000", "#ffffff", 0.5)  // "#808080"
 */
export function mix(a, b, t) {
  const [x, y] = [hexToRgb(a), hexToRgb(b)];
  return rgbToHex(x.map((v, i) => v + (y[i] - v) * t));
}

/**
 * Pure function. Lighten (amount > 0, towards white) or darken (amount < 0, towards black) a hex colour.
 *
 * Examples:
 *     shade("#808080", 0.5)  // "#c0c0c0"
 *     shade("#808080", -0.5)  // "#404040"
 */
export function shade(hex, amount) {
  return amount >= 0 ? mix(hex, "#ffffff", amount) : mix(hex, "#000000", -amount);
}

/**
 * Pure function. Relative luminance (0 black .. 1 white), for picking readable label ink.
 *
 * Examples:
 *     luminance("#ffffff")  // 1
 *     luminance("#000000")  // 0
 */
export function luminance(hex) {
  const lin = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = hexToRgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Pure function. Ink that reads on a background: dark ink on light colours, light ink on dark ones.
 *
 * Examples:
 *     inkOn("#f5e9c8")  // "#1d1a16"
 *     inkOn("#1b2a3a")  // "#fbf8f2"
 */
export function inkOn(hex, dark = "#1d1a16", light = "#fbf8f2") {
  return luminance(hex) > 0.36 ? dark : light;
}

/**
 * Pure function. Rotate a colour's hue by degrees (HSL), keeping saturation and lightness.
 *
 * Examples:
 *     hueShift("#ff0000", 120)  // "#00ff00"
 */
export function hueShift(hex, degrees) {
  const [r, g, b] = hexToRgb(hex).map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  let h = 0;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + degrees + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [rr, gg, bb] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgbToHex([rr + m, gg + m, bb + m].map(v => v * 255));
}

/**
 * Pure function. Round to 2 decimals, for compact SVG numbers.
 *
 * Examples:
 *     n(3.14159)  // 3.14
 */
export function n(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Pure function. A <linearGradient> def. Stops are [offset 0..1, colour, opacity?].
 *
 * Examples:
 *     linear("g1", [[0, "#fff"], [1, "#000"]], 0, 0, 0, 1)
 *     // '<linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/>…</linearGradient>'
 */
export function linear(id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) {
  return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a === 1 ? "" : ` stop-opacity="${a}"`}/>`).join("")}</linearGradient>`;
}

/**
 * Pure function. A <radialGradient> def centred at (cx, cy) in bounding-box units.
 *
 * Examples:
 *     radial("r1", [[0, "#fff"], [1, "#000", 0]], 0.5, 0.4, 0.6)
 */
export function radial(id, stops, cx = 0.5, cy = 0.5, r = 0.5) {
  return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a === 1 ? "" : ` stop-opacity="${a}"`}/>`).join("")}</radialGradient>`;
}

/**
 * Pure function. A soft contact shadow: a blurred ellipse under an object. Needs a unique id prefix.
 *
 * Examples:
 *     softShadow("p1", 400, 690, 230, 26)  // '<defs>…</defs><ellipse … filter="url(#p1-shadow)"/>'
 */
export function softShadow(id, cx, cy, rx, ry, opacity = 0.32) {
  return `<defs><filter id="${id}-shadow" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="${n(ry * 0.7)}"/></filter></defs>` +
    `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="#000" opacity="${opacity}" filter="url(#${id}-shadow)"/>`;
}

/**
 * Pure function. A paper/fabric grain filter def (feTurbulence). Apply with filter="url(#<id>)".
 *
 * Examples:
 *     grainFilter("p1-grain", 0.9, 0.08)  // '<filter id="p1-grain">…</filter>'
 */
export function grainFilter(id, frequency = 0.9, strength = 0.08, seed = 3) {
  return `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="2" seed="${seed}" result="noise"/>` +
    `<feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${strength} 0" result="grain"/><feComposite in="grain" in2="SourceGraphic" operator="in" result="g2"/>` +
    `<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="g2"/></feMerge></filter>`;
}

/**
 * Pure function. A studio backdrop for an 800x800 product shot: a lit wall fading to a floor, in the given tint.
 *
 * Examples:
 *     studio("p1", "#e9e4da")  // '<defs>…</defs><rect width="800" height="800" fill="url(#p1-wall)"/>…'
 */
export function studio(id, tint, size = 800) {
  const wall = linear(`${id}-wall`, [[0, shade(tint, 0.35)], [0.62, tint], [1, shade(tint, -0.12)]]);
  const glow = radial(`${id}-glow`, [[0, "#ffffff", 0.55], [1, "#ffffff", 0]], 0.5, 0.34, 0.62);
  return `<defs>${wall}${glow}</defs><rect width="${size}" height="${size}" fill="url(#${id}-wall)"/><rect width="${size}" height="${size}" fill="url(#${id}-glow)"/>`;
}

/**
 * Pure function. Escape text for SVG <text> content.
 *
 * Examples:
 *     esc("Salt & Pepper <b>")  // "Salt &amp; Pepper &lt;b&gt;"
 */
export function esc(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Pure function. Points of a regular polygon or star as an SVG points string.
 *
 * Examples:
 *     polygon(0, 0, 10, 4)  // "0,-10 10,0 0,10 -10,0"
 */
export function polygon(cx, cy, r, sides, inner = null, rotation = -Math.PI / 2) {
  const count = inner === null ? sides : sides * 2;
  return Array.from({length: count}, (_, i) => {
    const radius = inner !== null && i % 2 ? inner : r, angle = rotation + (i / count) * Math.PI * 2;
    return `${n(cx + Math.cos(angle) * radius)},${n(cy + Math.sin(angle) * radius)}`;
  }).join(" ");
}
