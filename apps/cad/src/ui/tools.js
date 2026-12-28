/**
 * The sketch tools and constraint commands the bars show, with their icons. Their shortcuts, palette rows and bar hints
 * are in commandlist.js (ids "sketch-tool-<id>" and "constraint-<type>").
 */

/** Drawing tools in bar order. */
export const SKETCH_TOOLS = [
  {id: "select", icon: "mdi:cursor-default-outline", label: "Select"},
  {id: "line", icon: "mdi:vector-line", label: "Line"},
  {id: "rect", icon: "mdi:rectangle-outline", label: "Rectangle"},
  {id: "rectCenter", icon: "cad:rect-centre", label: "Centre rectangle"},
  {id: "circle", icon: "mdi:circle-outline", label: "Circle"},
  {id: "arc", icon: "cad:arc-three", label: "3-point arc"},
  {id: "arcCenter", icon: "cad:arc-centre", label: "Centre arc"},
  {id: "spline", icon: "mdi:vector-curve", label: "Spline"},
  {id: "point", icon: "cad:point", label: "Point"},
  {id: "dimension", icon: "mdi:ruler", label: "Dimension"},
];

/** Constraint commands in bar order; type is what SketchCanvas.applyConstraint takes. */
export const CONSTRAINTS = [
  {type: "horizontal", icon: "cad:horizontal", label: "Horizontal"},
  {type: "vertical", icon: "cad:vertical", label: "Vertical"},
  {type: "coincident", icon: "cad:coincident", label: "Coincident"},
  {type: "parallel", icon: "cad:parallel", label: "Parallel"},
  {type: "perpendicular", icon: "cad:perpendicular", label: "Perpendicular"},
  {type: "tangent", icon: "cad:tangent", label: "Tangent"},
  {type: "equal", icon: "mdi:equal", label: "Equal"},
  {type: "symmetric", icon: "cad:symmetric", label: "Symmetric"},
  {type: "midpoint", icon: "cad:midpoint", label: "Midpoint"},
  {type: "fix", icon: "mdi:lock-outline", label: "Fix"},
];
