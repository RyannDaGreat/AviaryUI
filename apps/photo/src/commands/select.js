// Select commands: all, deselect, reselect, inverse, refine (feather, grow, shrink, border), colour range, layer pixels, saved selections.
import {Mask} from "../engine/mask.js";
import {borderMask, blurMask, growMask, invertMask, surfaceAlphaMask} from "../engine/selection.js";
import {newId} from "../engine/doc.js";
import {notify, openDialog} from "../state/app.svelte.js";

/**
 * Command. Replace the selection as one history step (null clears it). Remembers the previous one for Reselect.
 *
 * @param {import("../state/editor.svelte.js").Editor} editor
 * @param {Mask|null} mask
 * @param {string} label - History label
 * @param {string} [icon]
 */
export function setSelection(editor, mask, label, icon = "mdi:selection") {
  if (editor.doc.selection) editor.lastSelection = editor.doc.selection;
  editor.commit(label, {...editor.doc, selection: mask && !mask.empty ? mask : null}, {icon});
}

/** Command. Apply a refine operation to the selection, or tell the user there is none. */
function refine(editor, label, fn) {
  const selection = editor.doc.selection;
  if (!selection) return notify("Make a selection first.", "error");
  setSelection(editor, fn(selection), label, "mdi:selection-ellipse");
}

/** Query. True when the document has a selection. */
const hasSelection = editor => Boolean(editor.doc.selection);

/** The refine operations the amount dialog runs, by kind: {label, verb, min, max, default, run(mask, value)}. */
export const AMOUNT_OPERATIONS = {
  feather: {title: "Feather selection", label: "Radius", unit: " px", min: 0, max: 250, step: 0.5, default: 8, history: "Feather selection", run: blurMask},
  grow: {title: "Grow selection", label: "Pixels", unit: " px", min: 1, max: 500, step: 1, default: 8, history: "Grow selection", run: growMask},
  shrink: {title: "Shrink selection", label: "Pixels", unit: " px", min: 1, max: 500, step: 1, default: 8, history: "Shrink selection", run: (mask, value) => growMask(mask, -value)},
  border: {title: "Selection border", label: "Width", unit: " px", min: 1, max: 500, step: 1, default: 8, history: "Selection border", run: borderMask},
};

export const SELECT_COMMANDS = {
  "select.all": {label: "Select all", shortcut: "Mod+A", icon: "mdi:select-all", run: editor => setSelection(editor, Mask.full(editor.doc.width, editor.doc.height), "Select all", "mdi:select-all")},
  "select.deselect": {label: "Deselect", shortcut: "Mod+D", icon: "mdi:select-off", enabled: hasSelection, bar: true, run: editor => setSelection(editor, null, "Deselect", "mdi:select-off")},
  "select.reselect": {label: "Reselect", shortcut: "Shift+Mod+D", icon: "mdi:select-search", enabled: editor => Boolean(editor.lastSelection) && !editor.doc.selection, run: editor => setSelection(editor, editor.lastSelection, "Reselect", "mdi:select-search")},
  "select.inverse": {label: "Inverse", shortcut: "Shift+Mod+I", icon: "mdi:select-inverse", enabled: hasSelection, run: editor => refine(editor, "Invert selection", invertMask)},
  "select.feather": {label: "Feather…", shortcut: "Shift+F6", icon: "mdi:blur", enabled: hasSelection, run: () => openDialog("amount", {kind: "feather"})},
  "select.grow": {label: "Grow…", icon: "mdi:arrow-expand-all", enabled: hasSelection, run: () => openDialog("amount", {kind: "grow"})},
  "select.shrink": {label: "Shrink…", icon: "mdi:arrow-collapse-all", enabled: hasSelection, run: () => openDialog("amount", {kind: "shrink"})},
  "select.border": {label: "Border…", icon: "mdi:vector-square", enabled: hasSelection, run: () => openDialog("amount", {kind: "border"})},
  "select.colorRange": {label: "Colour range…", icon: "mdi:eyedropper-variant", run: () => openDialog("colorRange")},
  "select.layerPixels": {label: "Pixels of this layer", icon: "mdi:layers-search-outline", enabled: editor => Boolean(editor.active?.surface), run: editor => setSelection(editor, surfaceAlphaMask(editor.active.surface, editor.doc.width, editor.doc.height), "Select layer pixels", "mdi:layers-search-outline")},
  "select.save": {label: "Save selection…", icon: "mdi:content-save-outline", enabled: hasSelection, run: () => openDialog("saveSelection")},
  "select.load": {label: "Load selection…", icon: "mdi:folder-open-outline", enabled: editor => editor.doc.channels.length > 0, run: () => openDialog("loadSelection")},
};

/** Command. Store the current selection under a name; returns the channel. */
export function saveSelection(editor, name) {
  const channel = {id: newId(), name, mask: editor.doc.selection};
  editor.commit("Save selection", {...editor.doc, channels: [...editor.doc.channels, channel]}, {icon: "mdi:content-save-outline"});
  return channel;
}

/** Command. Make a saved selection the current one, combined with the current one by a mode. */
export function loadSelection(editor, channelId, combine) {
  const channel = editor.doc.channels.find(c => c.id === channelId);
  if (!channel) throw new Error("That saved selection is gone.");
  setSelection(editor, combine(editor.doc.selection, channel.mask), `Load selection “${channel.name}”`, "mdi:folder-open-outline");
}
