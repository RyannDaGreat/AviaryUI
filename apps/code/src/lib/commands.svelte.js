/*
 * The command registry: every action the menus, the command palette and keyboard shortcuts run. App.svelte registers
 * the commands (it owns the components they drive); this module stores them and matches key presses.
 *
 * A command: {id, title, category, keys?: ["Ctrl+Shift+P", ...], run(), enabled?(): boolean, palette?: false}
 * "Ctrl" in a key means Ctrl, or Cmd on a Mac.
 */
export const registry = $state([]);
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** Command. Add commands (replacing any with the same id). */
export function register(list) {
  for (const command of list) {
    const at = registry.findIndex(item => item.id === command.id);
    if (at >= 0) registry[at] = command; else registry.push(command);
  }
}

/** Query. A command by id; throws for an unknown id (a typo in a menu must fail loudly). */
export function command(id) {
  const found = registry.find(item => item.id === id);
  if (!found) throw new Error(`Unknown command: ${id}`);
  return found;
}

/** Command. Run a command by id if it is enabled. */
export function runCommand(id) {
  const found = command(id);
  if (found.enabled && !found.enabled()) return;
  return found.run();
}

const CODE_NAMES = {Backquote: "`", Backslash: "\\", Slash: "/", Equal: "=", Minus: "-", Comma: ",", Period: ".", Semicolon: ";",
  Quote: "'", BracketLeft: "[", BracketRight: "]", Space: "Space", Enter: "Enter", Escape: "Escape", Tab: "Tab",
  ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", NumpadAdd: "=", NumpadSubtract: "-"};

/**
 * Pure function. The key-combination string of a keyboard event ("Ctrl+Shift+P"), by physical key so it works on every
 * layout. Modifier-only presses give "".
 *
 * @param {{code: string, ctrlKey: boolean, metaKey: boolean, altKey: boolean, shiftKey: boolean}} event
 * @returns {string}
 *
 * @example comboOf({code: "KeyP", ctrlKey: true, metaKey: false, altKey: false, shiftKey: true}) // "Ctrl+Shift+P"
 * @example comboOf({code: "Backquote", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false}) // "Ctrl+`"
 * @example comboOf({code: "F5", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false}) // "F5"
 * @example comboOf({code: "ShiftLeft", ctrlKey: false, metaKey: false, altKey: false, shiftKey: true}) // ""
 */
export function comboOf(event) {
  const {code} = event;
  let key = CODE_NAMES[code];
  if (!key && /^Key[A-Z]$/.test(code)) key = code.slice(3);
  if (!key && /^Digit\d$/.test(code)) key = code.slice(5);
  if (!key && /^F\d{1,2}$/.test(code)) key = code;
  if (!key) return "";
  return [(event.ctrlKey || event.metaKey) && "Ctrl", event.altKey && "Alt", event.shiftKey && "Shift", key].filter(Boolean).join("+");
}

/**
 * Pure function. A key combination as the user's platform writes it.
 *
 * @example displayKeys("Ctrl+Shift+P", false) // "Ctrl+Shift+P"
 * @example displayKeys("Ctrl+Alt+S", true) // "⌘⌥S"
 */
export function displayKeys(combo, mac = isMac) {
  if (!mac) return combo;
  return combo.replace("Ctrl+", "⌘").replace("Alt+", "⌥").replace("Shift+", "⇧");
}

/** Query. The shortcut of a command as shown in menus: its `hint` (a key Monaco handles itself) or its first key combination ("" if none). */
export const hintOf = id => {
  const found = registry.find(item => item.id === id);
  if (found?.hint) return displayKeys(found.hint);
  return found?.keys?.length ? displayKeys(found.keys[0]) : "";
};

const CHORD_LEADER = "Ctrl+K";  // as in VS Code: Ctrl+K, then a key (Ctrl+K V opens the live preview)
const CHORD_WINDOW_MS = 1500;  // how long the second key of a chord may take
let chordSince = 0;

/**
 * Command. The window's keydown handler (capture phase, so it runs before Monaco and the terminal): runs the command
 * bound to the pressed combination, or to a "Ctrl+K <key>" chord. Returns true when it handled the key.
 */
export function handleShortcut(event) {
  const combo = comboOf(event);
  if (!combo) return false;
  const inChord = Date.now() - chordSince < CHORD_WINDOW_MS;
  chordSince = 0;
  const wanted = inChord ? [`${CHORD_LEADER} ${combo}`, `${CHORD_LEADER} ${combo.replace(/^Ctrl\+/, "")}`] : [combo];  // the second key may be pressed with Ctrl still held
  const found = registry.find(item => item.keys?.some(keys => wanted.includes(keys)) && (!item.enabled || item.enabled()));
  if (!found && !inChord && combo === CHORD_LEADER && registry.some(item => item.keys?.some(keys => keys.startsWith(CHORD_LEADER + " ")))) {
    chordSince = Date.now();
    event.preventDefault();
    event.stopPropagation();
    return true;
  }
  if (!found) return false;
  event.preventDefault();
  event.stopPropagation();
  found.run();
  return true;
}
