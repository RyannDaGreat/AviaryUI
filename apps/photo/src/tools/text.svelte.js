// Text tool. Click on the photo to type a new text layer; click on an existing text layer to edit it. The layer keeps its
// words and style (node.text), so it stays editable and sharp when resized evenly; the options bar restyles the text being
// edited. Escape or a click elsewhere finishes (one history step); empty new text is dropped.
import {app, notify} from "../state/app.svelte.js";
import {insertAbove, textNode, uniqueName} from "../engine/doc.js";
import {ensureFont, renderText} from "../engine/text.js";
import TextOverlay from "./TextOverlay.svelte";

const NAME_LENGTH = 24;  // a text layer is named after its first words; this many characters of them
const STYLE_KEYS = ["font", "size", "weight", "italic", "align", "lineHeight", "tracking"];  // options that restyle the text being edited

/** What the overlay edits: {open, editorId, id (the layer), x, y (document pixels), text (the description)}. */
export const edit = $state({open: false, editorId: null, id: null, x: 0, y: 0, text: null});
let before = null, created = false;  // the document before editing started; whether the layer is new

/**
 * Pure function. A layer name from the words typed: the first line, shortened.
 *
 * @example layerName("Hello world\nsecond line") // "Hello world"
 * @example layerName("   ") // "Text"
 */
export function layerName(content) {
  const first = content.split("\n")[0].trim();
  return first ? first.slice(0, NAME_LENGTH) : "Text";
}

/**
 * Query. The topmost visible text layer whose box holds a document point, or null. The whole box counts (not only the
 * glyph pixels), so a click between letters still edits the words; other layers over the text do not matter.
 *
 * @param {object[]} nodes - Layer tree, bottom to top
 * @param {number} x
 * @param {number} y
 * @example textLayerAt(doc.layers, 640, 330) // the "Title" text layer, even with a grain layer above it
 */
export function textLayerAt(nodes, x, y) {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    if (!node.visible) continue;
    if (node.children) {
      const hit = textLayerAt(node.children, x, y);
      if (hit) return hit;
    } else if (node.kind === "text" && node.surface && x >= node.surface.x && y >= node.surface.y && x < node.surface.x + node.surface.width && y < node.surface.y + node.surface.height) return node;
  }
  return null;
}

/** Command (reads options). A text description from the current options and colour at a point. */
function describe(content, x, y) {
  const o = app.options.text;
  return {content, font: o.font, size: o.size, weight: o.weight, italic: o.italic, color: app.fg, align: o.align, lineHeight: o.lineHeight, tracking: o.tracking, x, y, width: null};
}

/** Command. Show the layer with the new description (live, no history). */
function show(editor, text) {
  edit.text = text;
  editor.setNode(edit.id, n => ({...n, name: layerName(text.content), text, surface: renderText(text)}));
}

/** Command (async, loads the font). Start typing a new text layer at a point, or editing the layer `node`. */
async function begin(editor, p, node) {
  finish(editor);
  const text = node ? {...node.text} : describe("", Math.round(p.x), Math.round(p.y));
  await ensureFont({...text, content: text.content || "Ag"});
  before = editor.doc;
  created = !node;
  if (node) {
    Object.assign(edit, {open: true, editorId: editor.id, id: node.id, x: text.x, y: text.y, text});
    editor.set({...editor.doc, activeId: node.id});
  } else {
    const layer = textNode(uniqueName(editor.doc.layers, "Text"), text, renderText(text));
    editor.set({...editor.doc, layers: insertAbove(editor.doc.layers, layer, editor.doc.activeId), activeId: layer.id});
    Object.assign(edit, {open: true, editorId: editor.id, id: layer.id, x: text.x, y: text.y, text});
  }
}

/** Command. End editing: keep the text as one history step, or drop a new layer that stayed empty. */
function finish(editor) {
  if (!edit.open) return;
  const empty = edit.text.content.trim() === "";
  edit.open = false;
  if (created && empty) { editor.set(before); return; }
  if (editor.doc !== before) editor.commit(created ? "Add text" : "Edit text", editor.doc, {before, icon: "mdi:format-text"});
}

export const text = {
  overlay: TextOverlay,
  cursor: () => "text",
  down(ctx) {
    const {editor, p} = ctx;
    const hit = textLayerAt(editor.doc.layers, p.x, p.y);
    begin(editor, p, hit && !hit.locked ? hit : null).catch(error => { notify(error.message, "error"); throw error; });
  },
  /** Command. The text typed in the overlay's field. */
  input(editor, content) { show(editor, {...edit.text, content}); },
  /** Command. Restyle the text being edited from the options bar. */
  optionChanged(editor, key) {
    if (!edit.open || edit.editorId !== editor.id || !STYLE_KEYS.includes(key)) return;
    const text = {...edit.text, [key]: app.options.text[key]};
    ensureFont({...text, content: text.content || "Ag"}).then(() => show(editor, text)).catch(error => { notify(error.message, "error"); throw error; });
  },
  commit(editor) { finish(editor); },
  cancel(editor) { finish(editor); },
  deactivate(editor) { finish(editor); },
};
