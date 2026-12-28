/*
  Doodle's tools and their option sets: what the tool box shows (two columns, in this order), the status-bar hint of
  each tool, and which option box appears under the tools.
*/

/** Tools in tool-box order (left column, right column, row by row). `options` names the option box (or null). */
export const TOOLS = [
  {id: "select-free", name: "Free-Form Select", options: "opacity", hint: "Draw round a free-form part of the picture to select it."},
  {id: "select-rect", name: "Select", options: "opacity", hint: "Drag a box round part of the picture to select it."},
  {id: "eraser", name: "Eraser / Color Eraser", options: "eraser", hint: "Erases to the background color. Right-drag erases only the foreground color."},
  {id: "fill", name: "Fill With Color", options: null, hint: "Fills an area of one color with the drawing color or pattern."},
  {id: "picker", name: "Pick Color", options: null, hint: "Click to take a color from the picture (right-click: background)."},
  {id: "zoom", name: "Magnifier", options: "zoom", hint: "Click to magnify part of the picture; right-click to zoom back out."},
  {id: "pencil", name: "Pencil", options: null, hint: "Draws a free-form line one pixel wide."},
  {id: "brush", name: "Brush", options: "brush", hint: "Paints with the chosen brush shape and size."},
  {id: "airbrush", name: "Airbrush", options: "spray", hint: "Sprays paint; hold still for thicker paint."},
  {id: "text", name: "Text", options: "opacity", hint: "Click in the picture to type text."},
  {id: "line", name: "Line", options: "width", hint: "Draws a straight line. Shift keeps it to 45-degree steps."},
  {id: "curve", name: "Curve", options: "width", hint: "Drag a line, then drag twice to bend it."},
  {id: "rect", name: "Rectangle", options: "fill", hint: "Draws a rectangle. Shift makes a square."},
  {id: "polygon", name: "Polygon", options: "fill", hint: "Click corner after corner; double-click to close the shape."},
  {id: "ellipse", name: "Ellipse", options: "fill", hint: "Draws an ellipse. Shift makes a circle."},
  {id: "round-rect", name: "Rounded Rectangle", options: "fill", hint: "Draws a rectangle with round corners. Shift makes a square."},
];

/** Pure function. A tool by id. Example: toolById("line").name // "Line" */
export function toolById(id) {
  const tool = TOOLS.find(t => t.id === id);
  if (!tool) throw new Error(`Unknown tool "${id}"`);
  return tool;
}

/** Brush tips of the brush option box: three sizes of four shapes. */
export const BRUSHES = [
  {shape: "round", size: 7}, {shape: "round", size: 4}, {shape: "round", size: 1},
  {shape: "square", size: 8}, {shape: "square", size: 5}, {shape: "square", size: 2},
  {shape: "slash", size: 8}, {shape: "slash", size: 5}, {shape: "slash", size: 3},
  {shape: "backslash", size: 8}, {shape: "backslash", size: 5}, {shape: "backslash", size: 3},
];
export const ERASER_SIZES = [4, 6, 8, 10];   // square eraser widths in pixels
export const SPRAY_SIZES = [9, 16, 24];      // airbrush spray diameters in pixels
export const LINE_WIDTHS = [1, 2, 3, 4, 5];  // line and shape-outline widths in pixels
export const ZOOMS = [1, 2, 4, 8];           // magnifications the View menu and the magnifier offer
export const FILL_STYLES = [
  {id: "outline", name: "Outline"},
  {id: "both", name: "Outline and fill"},
  {id: "fill", name: "Fill"},
];
export const GRID_MIN_ZOOM = 4;  // the pixel grid shows from this magnification up (finer would hide the picture)
export const ROUND_RADIUS = 7;   // corner radius of the rounded rectangle, in pixels
export const DEFAULT_SIZE = {w: 320, h: 240};  // a new picture's size

/** Typefaces of the text tool: the systems' own pixel faces, then generic ones. */
export const FONTS = [
  {name: "Floe Sans", css: '"Floe Sans", sans-serif'},
  {name: "Pebble Sans", css: '"Pebble Sans", sans-serif'},
  {name: "Floe XB Sans", css: '"Floe XB Sans", sans-serif'},
  {name: "Serif", css: 'Georgia, "Times New Roman", serif'},
  {name: "Terminal", css: '"VT323", monospace'},
];
export const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72];

/**
 * Pure function. Tool options a new Doodle window starts with (sizes are indexes into the option lists above).
 *
 * Examples:
 *   BRUSHES[defaultOptions().brush] // {shape: "round", size: 4}
 *   ZOOMS[defaultOptions().magnify] // 4
 */
export function defaultOptions() {
  return {brush: 1, eraser: 2, spray: 1, width: 0, fill: "outline", transparent: false, magnify: 2,
    font: {family: 0, size: 11, bold: false, italic: false}};  // 11 px: Floe Sans' native size, so default text is crisp
}
