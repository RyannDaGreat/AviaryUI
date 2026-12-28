/*
 * Notifications: short messages shown as toasts above the status bar. Errors stay until dismissed; others fade.
 * Every caught error the user should know about goes through `reportError` (no silent failures).
 */
export const toasts = $state([]);
let nextId = 1;
const INFO_LIFETIME_MS = 4500;  // long enough to read two lines

/**
 * Command. Show a toast.
 *
 * @param {string} message
 * @param {"info" | "warn" | "error"} [kind]
 * @param {{label: string, run: () => void}[]} [actions] - Buttons on the toast
 * @returns {number} Toast id
 */
export function notify(message, kind = "info", actions = []) {
  const id = nextId++;
  toasts.push({id, message, kind, actions});
  if (kind === "info" && !actions.length) setTimeout(() => dismiss(id), INFO_LIFETIME_MS);
  return id;
}

/** Command. Remove a toast. */
export function dismiss(id) {
  const at = toasts.findIndex(toast => toast.id === id);
  if (at >= 0) toasts.splice(at, 1);
}

/**
 * Command. Show an error as a toast and log it with its stack. Use in every catch that does not re-raise.
 *
 * @param {unknown} error
 * @param {string} [context] - What was being done, e.g. "Opening the folder"
 */
export function reportError(error, context = "") {
  console.error(context, error);
  const message = error instanceof Error ? error.message : String(error);
  notify(context ? `${context}: ${message}` : message, "error");
}

/**
 * Command. Run an async action; if it fails, show the error as a toast and resolve to undefined (reported, not swallowed).
 *
 * @template T
 * @param {string} context
 * @param {() => Promise<T> | T} action
 * @returns {Promise<T | undefined>}
 */
export async function attempt(context, action) {
  try { return await action(); }
  catch (error) {
    if (error?.name === "AbortError") return undefined;  // the user closed a file picker: not an error
    reportError(error, context);
    return undefined;
  }
}
