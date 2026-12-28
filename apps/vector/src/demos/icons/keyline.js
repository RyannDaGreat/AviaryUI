/**
 * The construction view: one glyph blown up on its 24-unit keyline grid, with the keyline shapes (dashed), the
 * padding zone (an evenodd frame), the glyph's centre lines and anchor points, dimension lines and callouts (markers).
 */
import {rect, ellipse, path, text, group, solid, NONE, uid} from "../../doc/model.js";
import {fromD} from "../../doc/pathdata.js";
import {nodeSubpaths} from "../../doc/geom.js";
import {drawIcon, GRID, STROKE, TINT_SHIFT} from "./draw.js";

export const INK = {grid: "#ddd6c8", keyline: "#e0559b", pad: "#f78154", skeleton: "#2f6fe4", note: "#5b6275"};
const KEYLINE_DASH = [7, 5];     // world px: dash and gap of the keyline shapes
const DIAGONAL_DASH = [0.5, 7];  // world px: near-zero dashes with round caps read as a dotted line
const HAIRLINE = 1;              // world px: grid lines
const MEASURE_WIDTH = 1.25;      // world px: dimension and callout lines (markers scale with it)
const ANCHOR = 3;                // world px: half-size of an anchor-point square
const MEASURE_GAP = [44, 20];    // world px above the grid: the full-size and live-area dimension lines
const NOTE_FONT = {font: "JetBrains Mono", size: 12, fill: solid(INK.note)};

/**
 * Pure function. SVG path data for an n × n unit grid of lines, scaled by s, top-left at (x, y).
 *
 * Examples:
 *     >>> gridD(0, 0, 2, 10)
 *     "M0 0V20M10 0V20M20 0V20M0 0H20M0 10H20M0 20H20"
 */
export function gridD(x, y, n, s) {
  const size = n * s;
  let d = "";
  for (let i = 0; i <= n; i++) d += `M${x + i * s} ${y}V${y + size}`;
  for (let i = 0; i <= n; i++) d += `M${x} ${y + i * s}H${x + size}`;
  return d;
}

/**
 * Pure function. SVG path data for small squares centred on every anchor of the subpaths.
 *
 * Examples:
 *     >>> anchorsD([{closed: false, pts: [{x: 10, y: 10}]}], 3)
 *     "M7 7h6v6h-6Z"
 */
export function anchorsD(subpaths, half) {
  return subpaths.flatMap(sp => sp.pts).map(p => `M${p.x - half} ${p.y - half}h${2 * half}v${2 * half}h${-2 * half}Z`).join("");
}

/**
 * Near-pure function (new ids). A dimension line with arrowheads at both ends and a centred label.
 *
 * Args:
 *     x1, y1, x2, y2 (number): world endpoints (horizontal or vertical)
 *     label (string)
 *
 * Returns:
 *     {line: Node, label: Node}
 *
 * Examples:
 *     >>> dimension(0, 0, 100, 0, "24").line.markerEnd
 *     "arrow"
 */
export function dimension(x1, y1, x2, y2, label) {
  const vertical = x1 === x2;
  const line = path(fromD(`M${x1} ${y1}L${x2} ${y2}`), {name: `Dimension ${label}`, fill: NONE, stroke: solid(INK.note),
    strokeWidth: MEASURE_WIDTH, markerStart: "arrow", markerEnd: "arrow"});
  const tag = vertical
    ? text(x1 - 8, (y1 + y2) / 2 + 4, label, {...NOTE_FONT, align: "end"})
    : text((x1 + x2) / 2, y1 - 7, label, {...NOTE_FONT, align: "middle"});
  return {line, label: tag};
}

/**
 * Near-pure function (new ids). A curved callout arrow from a note at (nx, ny) to a target, with the note text.
 *
 * Examples:
 *     >>> callout(0, 0, 50, 50, "r 2").line.markerEnd
 *     "arrow"
 */
export function callout(nx, ny, tx, ty, note) {
  const NOTE_CLEAR = {below: 8, above: 16};  // px from the note baseline to where the line starts, clear of the text
  const sy = ty < ny ? ny - NOTE_CLEAR.above : ny + NOTE_CLEAR.below;
  const line = path(fromD(`M${nx} ${sy}C${nx} ${ty} ${nx} ${ty} ${tx} ${ty}`), {name: `Callout ${note}`, fill: NONE,
    stroke: solid(INK.note), strokeWidth: MEASURE_WIDTH, markerEnd: "arrow", markerStart: "circle", cap: "round"});
  return {line, label: text(nx, ny, note, {...NOTE_FONT, align: "middle"})};
}

/**
 * Near-pure function (new ids). The construction view of one glyph, its grid's top-left at (gx, gy), s px per unit.
 *
 * Args:
 *     g (Glyph): the glyph to construct
 *     gx, gy (number): world top-left of the grid
 *     s (number): world px per grid unit
 *
 * Returns:
 *     {keylines: Node[], icons: Node[], labels: Node[]}   one list per document layer
 *
 * Examples:
 *     >>> construction(glyph("camera"), 0, 0, 18).icons.length
 *     2
 */
export function construction(g, gx, gy, s) {
  const size = GRID * s, X = u => gx + u * s, Y = u => gy + u * s;
  const dashed = {fill: NONE, stroke: solid(INK.keyline), strokeWidth: 1.5, dash: KEYLINE_DASH};
  const keylines = [
    path(fromD(gridD(gx, gy, GRID, s)), {name: "Grid", fill: NONE, stroke: solid(INK.grid), strokeWidth: HAIRLINE}),
    path(fromD(`M${gx} ${gy}H${gx + size}V${gy + size}H${gx}ZM${X(2)} ${Y(2)}H${X(22)}V${Y(22)}H${X(2)}Z`),
      {name: "Padding (evenodd frame)", fillRule: "evenodd", fill: solid(INK.pad, 0.14), stroke: NONE}),
    path(fromD(`M${gx} ${gy}L${gx + size} ${gy + size}M${gx + size} ${gy}L${gx} ${gy + size}M${X(12)} ${gy}V${gy + size}M${gx} ${Y(12)}H${gx + size}`),
      {name: "Diagonals and centre", fill: NONE, stroke: solid(INK.keyline), strokeWidth: 1.5, dash: DIAGONAL_DASH, cap: "round"}),
    group([
      ellipse(X(12), Y(12), 10 * s, 10 * s, {...dashed, name: "Keyline circle"}),
      rect(X(3), Y(3), 18 * s, 18 * s, {...dashed, name: "Keyline square", r: 2 * s}),
      rect(X(4), Y(2), 16 * s, 20 * s, {...dashed, name: "Keyline portrait", r: 2 * s}),
      rect(X(2), Y(4), 20 * s, 16 * s, {...dashed, name: "Keyline landscape", r: 2 * s}),
    ], {name: "Keyline shapes"}),
  ];
  const labels = [];
  /** Command. Appends a measure's line to `keylines` and its label to `labels`. */
  const add = ({line, label}) => { keylines.push(line); labels.push(label); };
  add(dimension(gx, gy - MEASURE_GAP[0], gx + size, gy - MEASURE_GAP[0], "24"));
  add(dimension(X(2), gy - MEASURE_GAP[1], X(22), gy - MEASURE_GAP[1], "20 live area"));
  add(dimension(gx - 22, gy, gx - 22, gy + size, "24"));
  add(callout(gx + size + 56, Y(5), X(21) + STROKE * s / 2, Y(12), `${STROKE}u stroke`));
  add(callout(gx + size + 56, Y(16.5), X(21.15), Y(20.15), "r 2"));
  add(callout(gx + size + 56, Y(23.5), X(21.6 + TINT_SHIFT / 2), Y(20 + TINT_SHIFT / 2), `tint +${TINT_SHIFT}`));

  const icon = drawIcon(g, gx, gy, size);
  icon.opacity = 0.82;  // lets the keyline shapes read through the line art
  const strokes = icon.children.filter(n => n.name === "Line");
  const centre = strokes.map(n => ({...n, id: uid(), name: "Centre line", stroke: solid(INK.skeleton), strokeWidth: 1.5}));
  const anchors = path(fromD(anchorsD(strokes.flatMap(nodeSubpaths), ANCHOR)),
    {name: "Anchor points", fill: solid("#ffffff"), stroke: solid(INK.skeleton), strokeWidth: 1.5});
  const icons = [icon, group([...centre, anchors], {name: "Construction / centre lines"})];
  return {keylines, icons, labels};
}
