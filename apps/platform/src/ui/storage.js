/* Settings and work kept in the browser (localStorage). Failures are reported, never swallowed: a full or blocked
   store means the work is not being kept, and the user should hear about it. */

/**
 * Query. A JSON value stored under a key, or the fallback when nothing is stored. A stored value that cannot be read is
 * reported to the console and replaced by the fallback.
 *
 * @example loadJson("no-such-key", 5) // 5
 */
export function loadJson(key, fallback) {
  let text;
  try { text = localStorage.getItem(key); } catch (error) { console.error(`Browser storage is blocked: ${error.message}`); return fallback; }  // reported
  if (text === null) return fallback;
  try { return JSON.parse(text); } catch (error) { console.error(`Stored "${key}" is damaged and was ignored: ${error.message}`); return fallback; }  // reported
}

/**
 * Command. Stores a JSON value; on failure (storage full or blocked) calls report(message, true).
 *
 * @param {string} key
 * @param {*} value
 * @param {(message: string, isError: boolean) => void} report
 */
export function saveJson(key, value, report) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { report(`Your browser would not keep your work: ${error.message}`, true); }  // reported to the user
}
