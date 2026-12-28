/**
 * The few settings that outlive a session (colour family, light or dark, the spectrogram colours): kept in
 * localStorage. Storage can be blocked (private windows, sandboxed frames); then the app still runs, with defaults,
 * and says so on the console.
 */
const KEY = "penguin-audio-prefs";

/**
 * Query. The saved settings, or {} when there are none or storage is blocked.
 *
 * @returns {{family?: string, mode?: string, colormap?: string}}
 */
export function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch (error) {
    console.warn("Penguin Audio: settings could not be read, using defaults.", error);
    return {};
  }
}

/**
 * Command. Saves settings (merged into what is stored).
 *
 * @param {object} fields
 */
export function savePrefs(fields) {
  try {
    localStorage.setItem(KEY, JSON.stringify({...loadPrefs(), ...fields}));
  } catch (error) {
    console.warn("Penguin Audio: settings could not be saved.", error);
  }
}
