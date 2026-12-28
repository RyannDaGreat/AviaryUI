/*
  Menus are data, so one description serves a window's own menu bar (taskbar skins) and the global menu bar (Pebble):

    menus = [{label: "File", items: [item...]}, ...]
    item  = {label, action?: () => void, shortcut?: "Ctrl+S", disabled?, checked?, radio?, items?: [item...]}  // items = submenu
          | {sep: true}

  `shortcut` is shown in the menu and also works as a key: the machine matches key presses in the focused window
  against its menus (see matchShortcut), so programs do not need their own handlers for menu commands.
  `native: true` shows the shortcut but leaves the key to the browser (Cut / Copy / Paste / Undo inside a text field).
  On Pebble, "Ctrl" shows as the command sign.
*/

/**
 * Pure function. Menus worded for a system: the classic-Mac-style one says "Quit" where the others say "Exit".
 *
 * Examples:
 *   wordForSkin([{label: "&File", items: [{label: "E&xit"}]}], "pebble")[0].items[0].label // "&Quit"
 *   wordForSkin([{label: "&File", items: [{label: "E&xit"}]}], "floe98")[0].items[0].label // "E&xit"
 */
export function wordForSkin(menus, skin) {
  if (skin !== "pebble") return menus;
  const walk = item => ({...item, ...(item.label === "E&xit" && {label: "&Quit"}), ...(item.items && {items: item.items.map(walk)})});
  return menus.map(walk);
}

/**
 * Pure function. Parses a shortcut into its parts.
 *
 * Examples:
 *   parseShortcut("Ctrl+Shift+S") // {ctrl: true, shift: true, alt: false, key: "s"}
 *   parseShortcut("F2")           // {ctrl: false, shift: false, alt: false, key: "f2"}
 *   parseShortcut("Del")          // {ctrl: false, shift: false, alt: false, key: "delete"}
 */
export function parseShortcut(text) {
  const parts = text.split("+");
  const key = parts.pop().toLowerCase();
  const mods = new Set(parts.map(part => part.toLowerCase()));
  const aliases = {del: "delete", esc: "escape", ins: "insert", space: " ", plus: "+", minus: "-", pgup: "pageup", pgdn: "pagedown"};
  return {ctrl: mods.has("ctrl"), shift: mods.has("shift"), alt: mods.has("alt"), key: aliases[key] ?? key};
}

/**
 * Pure function. True if a keyboard event (or an object with the same fields) matches a shortcut.
 * Ctrl also matches the Meta key, so Command works on a real Mac keyboard.
 *
 * Examples:
 *   matchShortcut({key: "s", ctrlKey: true, shiftKey: false, altKey: false, metaKey: false}, "Ctrl+S") // true
 *   matchShortcut({key: "S", ctrlKey: true, shiftKey: true, altKey: false, metaKey: false}, "Ctrl+S")  // false
 *   matchShortcut({key: "F2", ctrlKey: false, shiftKey: false, altKey: false, metaKey: false}, "F2")   // true
 */
export function matchShortcut(event, shortcut) {
  const want = parseShortcut(shortcut);
  return want.key === event.key.toLowerCase() && want.ctrl === (event.ctrlKey || event.metaKey)
    && want.shift === event.shiftKey && want.alt === event.altKey;
}

/**
 * Pure function. The first enabled item with an action whose shortcut matches the event, searching submenus; or null.
 *
 * Examples:
 *   const save = {label: "Save", shortcut: "Ctrl+S", action() {}};
 *   findShortcut([{label: "File", items: [save]}], {key: "s", ctrlKey: true, shiftKey: false, altKey: false, metaKey: false}) === save // true
 */
export function findShortcut(menus, event) {
  for (const item of menus.flatMap(menu => menu.items ?? [])) {
    if (item.sep || item.disabled || item.native) continue;
    if (item.items) { const found = findShortcut([item], event); if (found) return found; }
    else if (item.shortcut && item.action && matchShortcut(event, item.shortcut)) return item;
  }
  return null;
}

/**
 * Pure function. A shortcut as a skin shows it.
 *
 * Examples:
 *   shortcutLabel("Ctrl+S", "floe95") // "Ctrl+S"
 *   shortcutLabel("Ctrl+S", "pebble") // "⌘S"
 */
export function shortcutLabel(shortcut, skin) {
  if (skin !== "pebble") return shortcut;
  return shortcut.replace("Ctrl+", "⌘").replace("Shift+", "⇧").replace("Alt+", "⌥");
}
