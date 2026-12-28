/**
 * Settings: controls, audio, quality, interface. One reactive object, saved in localStorage.
 * localStorage can be missing (private window, blocked site data): the app still runs, and a failed read or write is reported on the console and in `settingsStatus`.
 */

export const STORAGE_KEY = "penguin-burrow-settings-v1";

/** Default key bindings: action -> list of `KeyboardEvent.code` values. */
export const DEFAULT_KEYS = {
  left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"], up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], jump: ["Space"],
  grapple: ["KeyG"], quickHeal: ["KeyQ"], quickMana: ["KeyR"], inventory: ["KeyI", "Tab"], crafting: ["KeyC"], map: ["KeyM"], creative: ["KeyB"], zoomIn: ["Equal"], zoomOut: ["Minus"],
  pause: ["Escape"], screenshot: ["F2"], debug: ["F3"],
};

export const KEY_LABELS = {
  left: "Move left", right: "Move right", up: "Up and climb", down: "Down and drop", jump: "Jump", grapple: "Grappling hook", quickHeal: "Quick heal", quickMana: "Quick mana",
  inventory: "Inventory", crafting: "Crafting", map: "World map", creative: "Item browser (creative)", zoomIn: "Zoom in", zoomOut: "Zoom out", pause: "Menu", screenshot: "Screenshot", debug: "Debug overlay",
};

export const DEFAULTS = {
  keys: DEFAULT_KEYS,
  audio: {master: 0.7, sfx: 0.8, music: 0.5, muted: false},
  quality: {zoom: 2, lightQuality: "smooth", particles: 1, screenShake: true, showFps: false, dprCap: 0},
  interface: {family: "nocturne", theme: "dark", damageNumbers: true, tips: true},
};

/** Pure function. Merge saved settings over the defaults, section by section, so new settings appear after an update. @example mergeSettings({audio: {master: 0.2}}).audio // {master: 0.2, sfx: 0.8, music: 0.5, muted: false} */
export function mergeSettings(saved, defaults = DEFAULTS) {
  const out = {};
  for (const [section, value] of Object.entries(defaults)) out[section] = {...value, ...(saved?.[section] ?? {})};
  return out;
}

export const settings = $state(mergeSettings(null));
export const settingsStatus = $state({message: ""});

/** Command. Read saved settings into `settings`. */
export function loadSettings() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text) Object.assign(settings, mergeSettings(JSON.parse(text)));
  } catch (e) {
    console.error("settings: could not read saved settings", e);
    settingsStatus.message = `Could not read saved settings: ${e.message}`;
  }
}

/** Command. Write `settings` to localStorage. */
export function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify($state.snapshot(settings)));
    settingsStatus.message = "";
  } catch (e) {
    console.error("settings: could not save settings", e);
    settingsStatus.message = `Could not save settings: ${e.message}`;
  }
}

/** Command. Restore every setting of a section (or all) to its default. */
export function resetSettings(section) {
  const fresh = mergeSettings(null);
  if (section) Object.assign(settings[section], fresh[section]); else Object.assign(settings, fresh);
  saveSettings();
}

/** Pure function. Which action a key code is bound to, or null. @example actionForCode({jump: ["Space"]}, "Space") // "jump" */
export function actionForCode(keys, code) {
  for (const [action, codes] of Object.entries(keys)) if (codes.includes(code)) return action;
  return null;
}
