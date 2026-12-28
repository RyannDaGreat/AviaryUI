/*
 * Editor settings, kept in localStorage (they belong to the person, not to a workspace).
 */
const STORAGE_KEY = "penguin-code-settings";
const DEFAULTS = {
  fontSize: 13.5,         // px: Monaco takes a number; JetBrains Mono reads well at 13.5 on 1x and 2x screens
  tabSize: 2,
  wordWrap: false,
  minimap: true,
  whitespace: false,
  stickyScroll: true,
  autoSave: false,        // save each buffer one second after typing stops
  formatOnSave: false,
  bracketColors: true,
  lineNumbers: true,
  diffInline: false,      // diff views: inline instead of side by side
};
const FONT_STEP = 1;  // px per zoom step (Ctrl+= / Ctrl+-)
const FONT_FLOOR = 6;  // px: below this Monaco's glyph measuring returns zero widths and the layout breaks

/** Query. Stored settings over the defaults. */
function load() {
  return {...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}")};
}

export const settings = $state(load());

/** Command. Store the settings (call from an $effect). */
export function saveSettings() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify($state.snapshot(settings)));
}

/** Command. Change the editor font size by whole steps (negative to shrink); 0 resets it. */
export function zoomEditor(steps) {
  settings.fontSize = steps === 0 ? DEFAULTS.fontSize : Math.max(FONT_FLOOR, settings.fontSize + steps * FONT_STEP);
}
