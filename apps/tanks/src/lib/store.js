/**
 * Settings and progress kept in the browser (localStorage). A browser that blocks storage still runs the game: the failure
 * is reported in the console and the values just do not persist.
 */
const KEY = "penguin-artillery";

export const DEFAULT_SETTINGS = {family: "nocturne", theme: "dark", volume: 0.7, muted: false, shake: 1, follow: true, hint: true, solved: {}};

/**
 * Query. Reads saved settings merged over the defaults.
 *
 * @returns {typeof DEFAULT_SETTINGS}
 */
export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    return {...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {})};
  } catch (error) {
    console.error("Settings could not be read; using defaults.", error);
    return {...DEFAULT_SETTINGS};
  }
}

/** Command. Saves settings. */
export function saveSettings(settings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); }
  catch (error) { console.error("Settings could not be saved; they will not persist.", error); }
}
