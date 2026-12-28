/**
 * Turns glyph specs (24-unit grid data, see glyphs.js) into document nodes at any size and in any colour palette.
 * Geometry is baked into world coordinates (no node matrices except a polygon's rotation), and the stroke width is
 * scaled with the icon so every size keeps the family's 2-unit weight.
 */
import {rect, ellipse, polygon, star, path, group, solid, NONE} from "../../doc/model.js";
import {fromD} from "../../doc/pathdata.js";
import {transformSubpaths, rotateAbout} from "../../doc/geom.js";

export const GRID = 24;          // the keyline grid every glyph is drawn on
export const STROKE = 2;         // line weight in grid units
export const TINT_SHIFT = 1.25;  // the tint layer sits this many grid units right of and below the line art

/** The family's colourways: line colour, tint colour and tint opacity. */
export const PALETTES = {
  light: {line: "#1f2a44", tint: "#ffc94d", tintAlpha: 1},
  dark: {line: "#f4efe4", tint: "#4f86f7", tintAlpha: 0.7},
  accent: {line: "#ffffff", tint: "#ffffff", tintAlpha: 0.28},
};

/**
 * Near-pure function (new ids). One spec as a node, scaled by s and moved by (tx, ty) from grid units into the world.
 *
 * Args:
 *     spec (Spec): see glyphs.js
 *     role (string): "line" (stroked) or "tint" (soft fill)
 *     palette ({line, tint, tintAlpha})
 *     s (number): world units per grid unit (4 → a 96 px icon)
 *     tx, ty (number): world position of the grid's top-left corner
 *
 * Returns:
 *     Node
 *
 * Examples:
 *     >>> specNode({k: "circle", cx: 12, cy: 12, r: 9.5}, "line", PALETTES.light, 4, 0, 0).rx
 *     38
 *     >>> specNode({k: "circle", cx: 12, cy: 12, r: 9.5}, "line", PALETTES.light, 4, 0, 0).strokeWidth
 *     8
 */
export function specNode(spec, role, palette, s, tx, ty) {
  /** Pure function. Spec units to board units: X(v) = tx + v * s, Y(v) = ty + v * s. @example // s=4, tx=10: X(2) // 18 */
  const X = v => tx + v * s, Y = v => ty + v * s;
  const style = role === "tint" ? {name: "Tint", fill: solid(palette.tint, palette.tintAlpha), stroke: NONE}
    : spec.solid ? {name: "Line dot", fill: solid(palette.line), stroke: NONE}
    : {name: "Line", fill: NONE, stroke: solid(palette.line), strokeWidth: STROKE * s, cap: spec.cap ?? "round", join: spec.join ?? "round"};
  switch (spec.k) {
    case "path": return path(transformSubpaths(fromD(spec.d), [s, 0, 0, s, tx, ty]), {...style, fillRule: spec.fillRule ?? "nonzero"});
    case "rect": return rect(X(spec.x), Y(spec.y), spec.w * s, spec.h * s, {...style, r: spec.r * s});
    case "circle": return ellipse(X(spec.cx), Y(spec.cy), spec.r * s, spec.r * s, style);
    case "star": return star(X(spec.cx), Y(spec.cy), spec.r * s, spec.points, spec.inner, style);
    case "polygon": return polygon(X(spec.cx), Y(spec.cy), spec.r * s, spec.sides,
      {...style, m: spec.rotate ? rotateAbout(spec.rotate, X(spec.cx), Y(spec.cy)) : undefined});
    default: throw new Error(`Unknown glyph spec kind "${spec.k}".`);
  }
}

/**
 * Near-pure function (new ids). A glyph as one named group: its tint shapes (shifted) under its line art.
 *
 * Args:
 *     g ({id, label, tint, line}): a glyph
 *     x, y (number): world top-left of the icon's 24-unit square
 *     size (number): world size of that square (96 → s = 4)
 *     palette ({line, tint, tintAlpha}): defaults to the light colourway
 *
 * Returns:
 *     Node (group named "Icon / <label>")
 *
 * Examples:
 *     >>> drawIcon(glyph("home"), 0, 0, 96).name
 *     "Icon / Home"
 */
export function drawIcon(g, x, y, size, palette = PALETTES.light) {
  const s = size / GRID, shift = TINT_SHIFT * s;
  const tint = g.tint.map(spec => specNode(spec, "tint", palette, s, x + shift, y + shift));
  const line = g.line.map(spec => specNode(spec, "line", palette, s, x, y));
  return group([...tint, ...line], {name: `Icon / ${g.label}`});
}
