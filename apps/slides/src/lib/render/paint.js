/**
 * Pure helpers that turn model fills, strokes and shadows into SVG / CSS values. Shared by every element renderer.
 */
import {resolveColor} from "../model/themes.js";

/** SVG dash arrays per dash style, in multiples of the stroke width. */
const DASHES = {solid: null, dash: [4, 3], dot: [1, 2], dashdot: [4, 2, 1, 2], longdash: [8, 3]};

/**
 * Pure function. The SVG stroke-dasharray for a stroke.
 *
 * @param {{dash?: string, width: number}|null} stroke
 * @returns {string|null}
 *
 * @example dashArray({dash: "dash", width: 2}) // "8 6"
 * @example dashArray({dash: "solid", width: 2}) // null
 */
export function dashArray(stroke) {
  const pattern = stroke && DASHES[stroke.dash ?? "solid"];
  return pattern ? pattern.map(v => v * stroke.width).join(" ") : null;
}

/**
 * Pure function. CSS filter for a shadow: {color, blur, dx, dy} in slide units.
 *
 * @param {object|null} shadow
 * @param {object} theme
 * @returns {string|null}
 *
 * @example shadowFilter({color: "#000000/40", blur: 10, dx: 0, dy: 6}, {colors: {}}) // "drop-shadow(0px 6px 5px #00000066)"
 */
export function shadowFilter(shadow, theme) {
  if (!shadow) return null;
  return `drop-shadow(${shadow.dx ?? 0}px ${shadow.dy ?? 0}px ${(shadow.blur ?? 0) / 2}px ${resolveColor(shadow.color ?? "#000000/35", theme)})`;
}

/**
 * Pure function. A CSS background for a fill (used for slide backgrounds and table cells).
 *
 * @param {object|null} fill
 * @param {object} theme
 * @param {object} assets - deck.assets
 * @returns {string}
 *
 * @example cssFill({type: "solid", color: "#fff"}, {colors: {}}, {}) // "#fff"
 * @example cssFill({type: "gradient", angle: 90, stops: [{pos: 0, color: "#000"}, {pos: 1, color: "#fff"}]}, {colors: {}}, {}) // "linear-gradient(90deg, #000 0%, #fff 100%)"
 */
export function cssFill(fill, theme, assets) {
  if (!fill || fill.type === "none") return "transparent";
  const stops = () => fill.stops.map(s => `${resolveColor(s.color, theme)} ${Math.round(s.pos * 100)}%`).join(", ");
  switch (fill.type) {
    case "solid": return resolveColor(fill.color, theme);
    case "gradient": return `linear-gradient(${fill.angle ?? 180}deg, ${stops()})`;
    case "radial": return `radial-gradient(circle at ${fill.cx ?? 50}% ${fill.cy ?? 50}%, ${stops()})`;
    case "image": return `center / ${fill.fit ?? "cover"} no-repeat url("${assets[fill.assetId]?.data ?? ""}")`;
    case "pattern": {
      const c = resolveColor(fill.color, theme), s = fill.spacing ?? 40;
      return `repeating-linear-gradient(0deg, ${c} 0 1px, transparent 1px ${s}px), repeating-linear-gradient(90deg, ${c} 0 1px, transparent 1px ${s}px)`;
    }
    default: throw new Error(`Unknown fill type "${fill.type}"`);
  }
}

/**
 * Pure function. Gradient stop list resolved to colours, for SVG <stop> elements.
 *
 * @param {object} fill
 * @param {object} theme
 * @returns {{offset: string, color: string}[]}
 *
 * @example svgStops({stops: [{pos: 0.5, color: "accent1"}]}, {colors: {accent1: "#f00"}}) // [{offset: "50%", color: "#f00"}]
 */
export function svgStops(fill, theme) {
  return fill.stops.map(s => ({offset: `${s.pos * 100}%`, color: resolveColor(s.color, theme)}));
}

/**
 * Pure function. The x1 y1 x2 y2 of an SVG linear gradient (objectBoundingBox units) for a CSS-style angle
 * (0 = bottom to top, 90 = left to right, 180 = top to bottom).
 *
 * @param {number} angle - degrees
 * @returns {{x1: number, y1: number, x2: number, y2: number}}
 *
 * @example gradientVector(90) // {x1: 0, y1: 0.5, x2: 1, y2: 0.5}
 */
export function gradientVector(angle) {
  const a = (angle - 90) * Math.PI / 180;
  const dx = Math.round(Math.cos(a) * 1e6) / 2e6, dy = Math.round(Math.sin(a) * 1e6) / 2e6;
  return {x1: 0.5 - dx, y1: 0.5 - dy, x2: 0.5 + dx, y2: 0.5 + dy};
}

/** A preset's detail line (a smiley's mouth, a flowchart mark) on a shape without a line of its own: a dark ink that reads on any fill. */
export const DETAIL_INK = "rgb(0 0 0 / 0.45)";

/**
 * Pure function. The overlay colour of a shaded preset detail (a cube's faces): white for shade > 0, black for shade < 0,
 * at |shade| opacity, laid over the shape's own fill.
 *
 * @param {number} shade - -1 … 1
 * @returns {string}
 *
 * @example shadeColor(0.25) // "rgb(255 255 255 / 0.25)"
 * @example shadeColor(-0.4) // "rgb(0 0 0 / 0.4)"
 */
export function shadeColor(shade) {
  return shade > 0 ? `rgb(255 255 255 / ${shade})` : `rgb(0 0 0 / ${-shade})`;
}
