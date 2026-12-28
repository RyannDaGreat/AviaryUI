/**
 * The open text editor, shared by the editor component and the formatting commands (ribbon, Format pane, shortcuts).
 *
 * - editor: the mounted TextBodyEditor's handle, or null: {body(), view(), selection(), refit(), focus(), exit(),
 *   insert(text), endTyping()}
 *   body() is the live text body it edits; view() the body as drawn (placeholder defaults merged in);
 *   selection() the live selection (the document's while focus is in the editor, else the kept one);
 *   refit() runs inside an edit and makes the box fit the text ("resize" autofit); endTyping() closes the
 *   open typing undo step (a command then is its own step).
 * - selection: the editor's selection {anchor, focus} in model positions (model/text.js), kept while focus is in a
 *   ribbon menu, so a command still knows what to format.
 * - pending: the full run style the next typed text takes after a formatting command at a caret outside a word, or null.
 * - startPoint: where the double-click that opened the editor landed {clientX, clientY}, or null (caret at the end).
 */
import {app} from "../state/app.svelte.js";

export const textSession = $state({editor: null, selection: null, pending: null, startPoint: null});

/**
 * Command. Start editing an element's text, the caret under a screen point (or at the end when no point is given).
 * The canvas calls this on double-click; it may also just set app.editingTextId.
 *
 * @param {string} id - element id
 * @param {{clientX: number, clientY: number}|null} [point]
 *
 * @example beginTextEditing("el-1", {clientX: 640, clientY: 300})
 */
export function beginTextEditing(id, point = null) {
  textSession.startPoint = point ? {clientX: point.clientX, clientY: point.clientY} : null;
  app.selection = [id];
  app.editingTextId = id;
}
