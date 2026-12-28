/**
 * The "Tern" icon family: 24 glyphs drawn on a 24-unit keyline grid (live area 2..22, 2-unit stroke, corner radius 2).
 *
 * Each glyph is pure data in grid units: {id, label, tint: [Spec], line: [Spec]}.
 *   tint  soft filled shapes, drawn under the line art and shifted by the family's tint offset (see draw.js)
 *   line  the stroked outline layer (round caps and joins unless a spec says otherwise)
 * Spec kinds: path {d, fillRule?}, rect {x, y, w, h, r}, circle {cx, cy, r}, star {cx, cy, r, points, inner},
 *   polygon {cx, cy, r, sides, rotate?}. Any spec may carry cap, join, or solid: true (filled with the line colour).
 */

const R = 2;  // the family's corner radius for every rounded rectangle, in grid units

// ---- Spec builders ---------------------------------------------------------------------------------------------

/** Pure function. A path spec. Examples: >>> P("M0 0H4").k → "path" */
const P = (d, opts = {}) => ({k: "path", d, ...opts});
/** Pure function. A rounded-rectangle spec. Examples: >>> box(3, 5, 18, 16).r → 2 */
const box = (x, y, w, h, r = R, opts = {}) => ({k: "rect", x, y, w, h, r, ...opts});
/** Pure function. A circle spec. Examples: >>> ring(12, 12, 9.5).r → 9.5 */
const ring = (cx, cy, r, opts = {}) => ({k: "circle", cx, cy, r, ...opts});

/**
 * Pure function. SVG path data for one full circle (two arcs), usable as a subpath or an evenodd hole.
 *
 * Examples:
 *     >>> circleD(12, 10, 2.5)
 *     "M14.5 10A2.5 2.5 0 1 0 9.5 10A2.5 2.5 0 1 0 14.5 10Z"
 */
export function circleD(cx, cy, r) {
  return `M${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}Z`;
}

/**
 * Pure function. A filled compound path of round dots (one node however many dots).
 *
 * Args:
 *     points (Array<[number, number]>): dot centres
 *     r (number): dot radius
 *
 * Returns:
 *     Spec
 *
 * Examples:
 *     >>> dots([[8, 14], [12, 14]], 1).d
 *     "M9 14A1 1 0 1 0 7 14A1 1 0 1 0 9 14ZM13 14A1 1 0 1 0 11 14A1 1 0 1 0 13 14Z"
 */
export function dots(points, r) {
  return P(points.map(([x, y]) => circleD(x, y, r)).join(""), {solid: true});
}

/**
 * Pure function. SVG path data for a gear outline: `teeth` trapezoid teeth between root radius r and tip radius R.
 *
 * Args:
 *     cx, cy (number): centre
 *     tipR, rootR (number): tooth tip and root radii
 *     teeth (number): tooth count
 *     tipFrac, baseFrac (number): angular width of a tooth's tip and base, as fractions of the tooth pitch
 *
 * Returns:
 *     string
 *
 * Examples:
 *     >>> gearD(12, 12, 9.5, 7, 8).startsWith("M")
 *     true
 *     >>> (gearD(12, 12, 9.5, 7, 8).match(/A/g) || []).length   // a tip arc and a root arc per tooth
 *     16
 */
export function gearD(cx, cy, tipR, rootR, teeth, tipFrac = 0.3, baseFrac = 0.5) {
  const pitch = 2 * Math.PI / teeth;
  /** Pure function. A point on a circle around (cx, cy) as an SVG "x y" string. @example // cx=12, cy=12: at(10, 0) // "22.000 12.000" */
  const at = (radius, angle) => `${(cx + radius * Math.cos(angle)).toFixed(3)} ${(cy + radius * Math.sin(angle)).toFixed(3)}`;
  let d = "";
  for (let i = 0; i < teeth; i++) {
    const a = -Math.PI / 2 + i * pitch;
    const baseStart = a - baseFrac * pitch / 2, baseEnd = a + baseFrac * pitch / 2;
    const tipStart = a - tipFrac * pitch / 2, tipEnd = a + tipFrac * pitch / 2;
    d += (i === 0 ? `M${at(rootR, baseStart)}` : "") + `L${at(tipR, tipStart)}A${tipR} ${tipR} 0 0 1 ${at(tipR, tipEnd)}`
      + `L${at(rootR, baseEnd)}A${rootR} ${rootR} 0 0 1 ${at(rootR, baseEnd + (1 - baseFrac) * pitch)}`;
  }
  return d + "Z";
}

/**
 * Pure function. SVG path data for `n` radial strokes from radius r1 to r2 (sun rays), first ray straight up.
 *
 * Examples:
 *     >>> raysD(12, 12, 7, 9, 4).split("M").length - 1
 *     4
 *     >>> raysD(12, 12, 7, 9, 4).slice(0, 18)
 *     "M12.000 5.000L12.0"
 */
export function raysD(cx, cy, r1, r2, n) {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + i * 2 * Math.PI / n, c = Math.cos(a), s = Math.sin(a);
    d += `M${(cx + r1 * c).toFixed(3)} ${(cy + r1 * s).toFixed(3)}L${(cx + r2 * c).toFixed(3)} ${(cy + r2 * s).toFixed(3)}`;
  }
  return d;
}

// ---- Shared outlines (used by both a glyph's tint and its line) -----------------------------------------------------

const HOUSE = "M5.5 9.5V19A2 2 0 0 0 7.5 21H16.5A2 2 0 0 0 18.5 19V9.5";
const BELL = "M6 10A6 6 0 0 1 18 10V15L19.5 17.5H4.5L6 15Z";
const CAMERA = "M3 9A2 2 0 0 1 5 7H7.5L9 4.5H15L16.5 7H19A2 2 0 0 1 21 9V18A2 2 0 0 1 19 20H5A2 2 0 0 1 3 18Z";
const BUBBLE = "M4 6A2 2 0 0 1 6 4H18A2 2 0 0 1 20 6V15A2 2 0 0 1 18 17H11L6.5 20.5V17H6A2 2 0 0 1 4 15Z";
const CLOUD_ARCS = "A4 4 0 0 1 6.5 10.03A5.5 5.5 0 0 1 17 9A4.5 4.5 0 0 1 17 18";
const PIN = "M12 21.5C9.5 19.5 5 15.3 5 10A7 7 0 0 1 19 10C19 15.3 14.5 19.5 12 21.5Z";
const HEART = "M12 20.5C7.5 17.8 4 14.2 4 9.5A4.25 4.25 0 0 1 12 7.2A4.25 4.25 0 0 1 20 9.5C20 14.2 16.5 17.8 12 20.5Z";
const BOOKMARK = "M6 5A2 2 0 0 1 8 3H16A2 2 0 0 1 18 5V21L12 16.5L6 21Z";
const MOON = "M20 14A8.5 8.5 0 1 1 10 4A6.5 6.5 0 0 0 20 14Z";
const BAG = "M5 8H19L18 19.5A2 2 0 0 1 16 21.5H8A2 2 0 0 1 6 19.5Z";
const PENCIL = "M14.5 5L19 9.5L8.5 20L3.5 20.5L4 15.5Z";
const CAN = "M5.5 6.5H18.5L17.5 19.2A2 2 0 0 1 15.5 21H8.5A2 2 0 0 1 6.5 19.2Z";
const SHOULDERS = "M4.5 20.5A7.5 7 0 0 1 19.5 20.5";
const GEAR = gearD(12, 12, 9.5, 7, 8);

// ---- The family -------------------------------------------------------------------------------------------------

export const GLYPHS = [
  {id: "home", label: "Home", tint: [P("M5.5 10L12 4.5L18.5 10V21H5.5Z")],
    line: [P("M3 11L12 3.5L21 11"), P(HOUSE), P("M10 21V17A2 2 0 0 1 14 17V21")]},
  {id: "search", label: "Search", tint: [ring(10.5, 10.5, 6.5)],
    line: [ring(10.5, 10.5, 6.5), P("M15.5 15.5L20.5 20.5"), P("M7.5 10.5A3 3 0 0 1 10.5 7.5")]},
  {id: "settings", label: "Settings", tint: [P(GEAR + circleD(12, 12, 3), {fillRule: "evenodd"})],
    line: [P(GEAR), ring(12, 12, 3)]},
  {id: "bell", label: "Notifications", tint: [P(BELL)],
    line: [P(BELL), P("M10 20.5A2 2 0 0 0 14 20.5"), P("M12 2.5V4")]},
  {id: "calendar", label: "Calendar", tint: [box(3, 5, 18, 5)],
    line: [box(3, 5, 18, 16), P("M3 10H21"), P("M8 3V7M16 3V7"), dots([[8, 14], [12, 14], [16, 14], [8, 17.5], [12, 17.5]], 1)]},
  {id: "camera", label: "Camera", tint: [P(CAMERA)],
    line: [P(CAMERA), ring(12, 13.5, 3.5), dots([[17.5, 10]], 1)]},
  {id: "chat", label: "Chat", tint: [P(BUBBLE)],
    line: [P(BUBBLE), dots([[8, 10.5], [12, 10.5], [16, 10.5]], 1)]},
  {id: "upload", label: "Cloud upload", tint: [P(`M7 18${CLOUD_ARCS}Z`)],
    line: [P(`M9 18H7${CLOUD_ARCS}H15`), P("M12 21V12.5"), P("M9 15.5L12 12.5L15 15.5")]},
  {id: "pin", label: "Location", tint: [P(PIN + circleD(12, 10, 2.5), {fillRule: "evenodd"})],
    line: [P(PIN), ring(12, 10, 2.5)]},
  {id: "heart", label: "Favourite", tint: [P(HEART)], line: [P(HEART)]},
  {id: "bookmark", label: "Bookmark", tint: [P(BOOKMARK)], line: [P(BOOKMARK, {join: "miter"})]},
  {id: "lock", label: "Lock", tint: [box(4, 10, 16, 11)],
    line: [box(4, 10, 16, 11), P("M8 10V7A4 4 0 0 1 16 7V10"), dots([[12, 14.5]], 1.5), P("M12 15V17.5")]},
  {id: "music", label: "Music", tint: [ring(6.5, 18, 2.5), ring(17.5, 16, 2.5)],
    line: [P("M9 18V5.5L20 3.5V16"), P("M9 9.5L20 7.5"), ring(6.5, 18, 2.5), ring(17.5, 16, 2.5)]},
  {id: "play", label: "Play", tint: [ring(12, 12, 9.5)],
    line: [ring(12, 12, 9.5), {k: "polygon", cx: 12.8, cy: 12, r: 3.8, sides: 3, rotate: 90}]},
  {id: "mic", label: "Microphone", tint: [box(9, 3, 6, 11, 3)],
    line: [box(9, 3, 6, 11, 3), P("M5.5 11A6.5 6.5 0 0 0 18.5 11"), P("M12 17.5V21M8.5 21H15.5")]},
  {id: "battery", label: "Battery", tint: [box(2.5, 7, 17, 10)],
    line: [box(2.5, 7, 17, 10), P("M22 10.5V13.5", {cap: "square"}), P("M11.5 9L9 12.5H13L10.5 15", {join: "miter", cap: "square"})]},
  {id: "sun", label: "Brightness", tint: [ring(12, 12, 4)],
    line: [ring(12, 12, 4), P(raysD(12, 12, 7, 9.5, 8))]},
  {id: "moon", label: "Night mode", tint: [P(MOON)],
    line: [P(MOON), {k: "star", cx: 17, cy: 6.5, r: 2.6, points: 4, inner: 0.38, solid: true}]},
  {id: "compass", label: "Explore", tint: [ring(12, 12, 9.5)],
    line: [ring(12, 12, 9.5), P("M15.5 8.5L13.5 13.5L8.5 15.5L10.5 10.5Z")]},
  {id: "gift", label: "Gift", tint: [box(4.5, 11.5, 15, 9.5)],
    line: [box(3, 7.5, 18, 4), P("M4.5 11.5V19A2 2 0 0 0 6.5 21H17.5A2 2 0 0 0 19.5 19V11.5"), P("M12 7.5V21"),
      P("M12 7.5C10.5 4 7 3.5 7 5.75C7 7 8.5 7.5 12 7.5ZM12 7.5C13.5 4 17 3.5 17 5.75C17 7 15.5 7.5 12 7.5Z")]},
  {id: "bag", label: "Shop", tint: [P(BAG)], line: [P(BAG), P("M9 10.5V7A3 3 0 0 1 15 7V10.5")]},
  {id: "pencil", label: "Edit", tint: [P(PENCIL)], line: [P(PENCIL, {join: "miter"}), P("M12.5 7L17 11.5")]},
  {id: "trash", label: "Delete", tint: [P(CAN)],
    line: [P("M3.5 6.5H20.5"), P("M9 6.5V4.5A1 1 0 0 1 10 3.5H14A1 1 0 0 1 15 4.5V6.5"), P(CAN), P("M10 10.5V17M14 10.5V17")]},
  {id: "user", label: "Profile", tint: [ring(12, 8, 4), P(SHOULDERS + "Z")], line: [ring(12, 8, 4), P(SHOULDERS)]},
];

/**
 * Pure function. The glyph with this id; throws for an unknown id.
 *
 * Examples:
 *     >>> glyph("home").label
 *     "Home"
 */
export function glyph(id) {
  const found = GLYPHS.find(g => g.id === id);
  if (!found) throw new Error(`Unknown icon "${id}".`);
  return found;
}
