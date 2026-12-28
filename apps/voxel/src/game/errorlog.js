/**
 * Error log: the last distinct errors the game hit, with stacks and the time of the first occurrence, kept in localStorage so the text
 * can be copied after the page is reloaded (the owner could not read an error banner before it went away). One entry per distinct message;
 * a repeat adds to its count. The pure functions take and return plain arrays; `loadErrors`/`saveErrors` are the only storage touch.
 */

/** localStorage key of the log. */
export const ERROR_LOG_KEY = "voxel.errorlog";
/** How many distinct errors are kept (owner request: the last 20). */
export const ERROR_LOG_SIZE = 20;

/**
 * Pure function. The log with one more occurrence of an error: a known message gets count + 1 and moves to the end; a new one is appended
 * and the oldest beyond ERROR_LOG_SIZE drop.
 *
 * @param {Array<{message: string, stack: string, first: string, last: string, count: number}>} log
 * @param {{message: string, stack?: string}} err
 * @param {string} iso - the time now, ISO 8601
 * @returns {Array<object>}
 *
 * @example
 * recordError([], {message: "boom", stack: "at a"}, "2026-12-26T20:00:00Z") // [{message: "boom", stack: "at a", first: "2026-12-26T20:00:00Z", last: "2026-12-26T20:00:00Z", count: 1}]
 * recordError(recordError([], {message: "boom"}, "t1"), {message: "boom"}, "t2")[0].count // 2 (first stays "t1")
 */
export function recordError(log, err, iso) {
  const old = log.find(e => e.message === err.message);
  const entry = old ? {...old, last: iso, count: old.count + 1} : {message: err.message, stack: err.stack ?? "(no stack)", first: iso, last: iso, count: 1};
  return [...log.filter(e => e !== old), entry].slice(-ERROR_LOG_SIZE);
}

/**
 * Pure function. The plain text of one entry for the Copy report button.
 *
 * @param {{message: string, stack: string, first: string, last: string, count: number}} e
 * @returns {string}
 *
 * @example
 * errorText({message: "boom", stack: "at a", first: "t1", last: "t2", count: 3}) // "boom\nfirst seen t1, last seen t2, 3 times\nat a"
 */
export function errorText(e) { return `${e.message}\nfirst seen ${e.first}, last seen ${e.last}, ${e.count} ${e.count === 1 ? "time" : "times"}\n${e.stack}`; }

/**
 * Pure function. The text of the whole log, newest first; "" for an empty log.
 *
 * @param {Array<object>} log
 * @returns {string}
 *
 * @example
 * errorsReport([]) // ""
 */
export function errorsReport(log) { return log.length ? `Recent errors (newest first)\n\n${[...log].reverse().map(errorText).join("\n\n")}` : ""; }

/** Query (localStorage). The saved log; [] when none is saved. A saved value that is not JSON throws (it is ours: that is a bug to see). @returns {Array<object>} */
export function loadErrors() {
  const raw = localStorage.getItem(ERROR_LOG_KEY);
  return raw ? JSON.parse(raw) : [];
}

/** Command (localStorage). Saves the log. A refused write (storage full or blocked) is reported to the console and thrown on. @param {Array<object>} log */
export function saveErrors(log) {
  try { localStorage.setItem(ERROR_LOG_KEY, JSON.stringify(log)); }
  catch (err) { console.error(`error log not saved: ${err.message}`); throw err; }
}

/** Command (localStorage). Adds an error to the saved log and returns the entry with its updated count. @param {Error} err @returns {object} */
export function logError(err) {
  const log = recordError(loadErrors(), err, new Date().toISOString());
  saveErrors(log);
  return log.at(-1);
}
