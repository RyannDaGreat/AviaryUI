/**
 * Per-viewer conveniences in localStorage (favourites, theme, last view). Storage can be missing or blocked (private
 * windows, blocked site data); that is an expected condition, so it is reported once in the console and the app goes on without it.
 */
const PREFIX = "penguin-type/";
let reported = false;

/** Command. Reports a storage failure once. */
const report = (action, error) => {
  if (reported) return;
  reported = true;
  console.warn(`Penguin Type: localStorage ${action} failed (${error.message}); favourites and settings will not persist.`);
};

/** Query. Reads a JSON value; returns `fallback` when nothing is stored or storage is unavailable. */
export function readStored(key, fallback) {
  try {
    const text = localStorage.getItem(PREFIX + key);
    return text === null ? fallback : JSON.parse(text);
  } catch (error) { report("read", error); return fallback; }
}

/** Command. Writes a JSON value. */
export function writeStored(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (error) { report("write", error); }
}
