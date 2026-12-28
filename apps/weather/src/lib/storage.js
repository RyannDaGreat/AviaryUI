/**
 * Browser storage for settings, saved places and the forecast cache. localStorage can be missing or full (private
 * windows, blocked site data, the ~5 MB quota): every failure is thrown with a readable message, so the caller shows it.
 */

const PREFIX = "penguin-weather/";

/**
 * Query. Reads a JSON value; null when the key was never written.
 *
 * @param {string} key - Key without the app prefix
 * @returns {any|null}
 *
 * @example // readStored("settings") // {units: {...}, family: "tide", theme: "dark"}
 */
export function readStored(key) {
  const text = localStorage.getItem(PREFIX + key);
  return text == null ? null : JSON.parse(text);
}

/**
 * Command. Writes a JSON value. Throws "Browser storage is full" on a quota error, so the caller can say what was not
 * saved.
 *
 * @param {string} key - Key without the app prefix
 * @param {any} value - JSON-serialisable value
 *
 * @example // writeStored("places", [{name: "Oslo", latitude: 59.91, longitude: 10.75}])
 */
export function writeStored(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (error) {
    if (error.name === "QuotaExceededError") throw new Error(`Browser storage is full: ${key} was not saved`);
    throw error;
  }
}

/**
 * Command. Removes a key.
 *
 * @param {string} key - Key without the app prefix
 *
 * @example // removeStored("cache/59.910,10.750")
 */
export function removeStored(key) {
  localStorage.removeItem(PREFIX + key);
}

/**
 * Query. Every stored key under a prefix (without the app prefix).
 *
 * @param {string} prefix - e.g. "cache/"
 * @returns {string[]}
 *
 * @example // storedKeys("cache/") // ["cache/59.910,10.750", "cache/52.524,13.411"]
 */
export function storedKeys(prefix) {
  return Object.keys(localStorage).filter(key => key.startsWith(PREFIX + prefix)).map(key => key.slice(PREFIX.length));
}
