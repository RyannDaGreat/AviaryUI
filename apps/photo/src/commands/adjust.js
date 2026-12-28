// Adjustment layer commands: Layer › New adjustment layer › (one per type). The layer's settings show in the Properties panel.
import {ADJUSTMENTS} from "../engine/adjustments.js";
import {adjustNode, uniqueName} from "../engine/doc.js";
import {addNode} from "./layer.js";
import {app} from "../state/app.svelte.js";

/**
 * Command. Add an adjustment layer of a type above the active layer and show its settings.
 * @param {import("../state/editor.svelte.js").Editor} editor
 * @param {string} type - A key of ADJUSTMENTS
 */
export function addAdjustment(editor, type) {
  const spec = ADJUSTMENTS[type];
  addNode(editor, adjustNode(uniqueName(editor.doc.layers, spec.label), type, spec.defaults()), `New ${spec.label.toLowerCase()} layer`, spec.icon);
  app.panel = "adjust";
}

export const ADJUST_COMMANDS = Object.fromEntries(Object.entries(ADJUSTMENTS).map(([type, spec]) => [
  `adjust.add.${type}`, {label: spec.label, icon: spec.icon, run: editor => addAdjustment(editor, type)},
]));
