/**
 * Which app dialog is open. Dialog components watch this and open their kit Modal.
 */
export const dialogs = $state({shortcuts: false});

/** Command. Open the keyboard shortcuts dialog. */
export function showShortcuts() {
  dialogs.shortcuts = true;
}
