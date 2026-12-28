// Every tool: its button in the tool column, its shortcut key and its implementation.
// A tool implementation may have: cursor(ctx) → CSS cursor, down(ctx), move(ctx) (buttons held or not; ctx.buttons),
// up(ctx), hover(ctx), leave(), keydown(ctx, event) → true when handled, cancel(editor), commit(editor),
// and the Svelte components Options (the options bar) and Overlay (drawn over the canvas in screen pixels).
// ctx = {editor, p: document point, points: coalesced document points with pressure {x, y, p}, screen: point in the
// view's CSS pixels, pressure, buttons, shift, alt, ctrl (Ctrl or Cmd), event}.
import {app, activeEditor} from "../state/app.svelte.js";
import {move, hand, zoom, eyedropper} from "./basic.svelte.js";
import {brush, eraser} from "./brush.svelte.js";
import {marquee, ellipse, lasso, polygon, wand} from "./select.svelte.js";
import {crop} from "./crop.svelte.js";
import {clone, heal} from "./retouch.svelte.js";
import {gradient, bucket} from "./fill.svelte.js";
import {text} from "./text.svelte.js";
import {transform} from "./transform.svelte.js";

/** Tool column order. `key` is the shortcut; tools that share a key cycle with Shift+key. */
export const TOOLS = [
  {id: "move", label: "Move", icon: "mdi:cursor-move", key: "v", impl: move},
  {id: "marquee", label: "Rectangle select", icon: "mdi:selection", key: "m", impl: marquee},
  {id: "ellipse", label: "Ellipse select", icon: "mdi:selection-ellipse", key: "m", impl: ellipse},
  {id: "lasso", label: "Lasso", icon: "mdi:lasso", key: "l", impl: lasso},
  {id: "polygon", label: "Polygon lasso", icon: "mdi:vector-polygon", key: "l", impl: polygon},
  {id: "wand", label: "Magic wand", icon: "mdi:auto-fix", key: "w", impl: wand},
  {id: "crop", label: "Crop", icon: "mdi:crop", key: "c", impl: crop},
  {id: "eyedropper", label: "Eyedropper", icon: "mdi:eyedropper", key: "i", impl: eyedropper},
  {id: "heal", label: "Healing brush", icon: "mdi:bandage", key: "j", impl: heal},
  {id: "brush", label: "Brush", icon: "mdi:brush", key: "b", impl: brush},
  {id: "clone", label: "Clone stamp", icon: "mdi:stamper", key: "s", impl: clone},
  {id: "eraser", label: "Eraser", icon: "mdi:eraser", key: "e", impl: eraser},
  {id: "gradient", label: "Gradient", icon: "mdi:gradient-horizontal", key: "g", impl: gradient},
  {id: "bucket", label: "Paint bucket", icon: "mdi:format-color-fill", key: "g", impl: bucket},
  {id: "text", label: "Text", icon: "mdi:format-text", key: "t", impl: text},
  {id: "hand", label: "Hand", icon: "mdi:hand-back-right-outline", key: "h", impl: hand},
  {id: "zoom", label: "Zoom", icon: "mdi:magnify", key: "z", impl: zoom},
];

/** Free transform is a mode, not a column tool: Edit › Free transform (Ctrl+T) switches to it. */
export const TRANSFORM_TOOL = {id: "transform", label: "Free transform", icon: "mdi:vector-square-edit", impl: transform};

/** Query. The tool record for an id. */
export function toolById(id) {
  return id === "transform" ? TRANSFORM_TOOL : TOOLS.find(tool => tool.id === id);
}

/** Command. Select a tool; the tool being left finishes what it had open (a crop box, a transform, text being typed). */
export function selectTool(id) {
  if (app.tool === id) return;
  const editor = activeEditor();
  if (editor) toolById(app.tool)?.impl?.deactivate?.(editor);
  app.tool = id;
  if (editor) toolById(id)?.impl?.activate?.(editor);
}
