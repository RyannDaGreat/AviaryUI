/**
 * Keyboard shortcuts: one table that both the key handler and the Help dialog read.
 * `mod` = Ctrl (Cmd on a Mac). `plain` shortcuts only fire when no text field has focus.
 */
export const SHORTCUTS = [
  {action: 'undo', keys: 'Mod+Z', label: 'Undo'},
  {action: 'redo', keys: 'Mod+Shift+Z', label: 'Redo', alt: 'Mod+Y'},
  {action: 'save', keys: 'Mod+S', label: 'Save graph'},
  {action: 'saveAs', keys: 'Mod+Shift+S', label: 'Save as'},
  {action: 'open', keys: 'Mod+O', label: 'Open graph'},
  {action: 'exportPng', keys: 'Mod+Shift+E', label: 'Export PNG'},
  {action: 'newRow', keys: 'Alt+N', label: 'New expression'},
  {action: 'help', keys: '?', label: 'This help', plain: true},
  {action: 'zoomIn', keys: '+', label: 'Zoom in', plain: true, alt: '='},
  {action: 'zoomOut', keys: '-', label: 'Zoom out', plain: true},
  {action: 'fit', keys: '0', label: 'Show the whole graph again', plain: true},
  {action: 'play', keys: 'Space', label: 'Play or pause all sliders', plain: true},
  {action: 'deselect', keys: 'Escape', label: 'Deselect', plain: true},
];

/**
 * Pure function. The shortcut string of a key event, in the form used by SHORTCUTS.
 *
 * @param {{key: string, ctrlKey: boolean, metaKey: boolean, altKey: boolean, shiftKey: boolean}} event
 * @returns {string}
 * @example keyString({key: 'z', ctrlKey: true, metaKey: false, altKey: false, shiftKey: true}) // 'Mod+Shift+Z'
 * @example keyString({key: ' ', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false}) // 'Space'
 * @example keyString({key: '?', ctrlKey: false, metaKey: false, altKey: false, shiftKey: true}) // '?'
 */
export function keyString(event) {
  const letter = event.key === ' ' ? 'Space' : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  const parts = [];
  if (event.ctrlKey || event.metaKey) parts.push('Mod');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey && (letter.length > 1 || parts.length)) parts.push('Shift');  // a typed symbol like ? already carries its shift
  return [...parts, letter].join('+');
}

/**
 * Pure function. The action a key event triggers, or null.
 *
 * @param {object} event - a keydown event
 * @param {boolean} typing - whether a text field has focus
 * @returns {string|null}
 * @example shortcutAction({key: 'z', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false}, true) // 'undo'
 * @example shortcutAction({key: '0', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false}, true) // null
 * @example shortcutAction({key: '0', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false}, false) // 'fit'
 */
export function shortcutAction(event, typing) {
  const pressed = keyString(event);
  const hit = SHORTCUTS.find(s => (s.keys === pressed || s.alt === pressed) && !(s.plain && typing));
  return hit?.action ?? null;
}

/**
 * Pure function. A shortcut for display: Mod becomes Ctrl or Cmd.
 *
 * @param {string} keys
 * @param {boolean} mac
 * @returns {string}
 * @example displayKeys('Mod+Shift+Z', false) // 'Ctrl+Shift+Z'
 * @example displayKeys('Mod+S', true) // '⌘S'
 */
export function displayKeys(keys, mac) {
  return mac ? keys.replace('Mod+', '⌘').replace('Shift+', '⇧').replace('Alt+', '⌥') : keys.replace('Mod', 'Ctrl');
}
