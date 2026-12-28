// Shared by every dialog: what happens when one closes.
import {ui, getEditor} from '../../lib/state.svelte.js';

/** Command. Marks the dialog closed and puts the caret back in the page. */
export function closeDialog() {
  ui.dialog = null;
  ui.dialogProps = null;
  getEditor()?.commands.focus();
}
