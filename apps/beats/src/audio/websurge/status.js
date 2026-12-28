/**
 * WebSurge messages for the status bar. The audio code reports here (loading, errors); the app subscribes once
 * (state/websurge.svelte.js) and shows them. A message is also written to the console, so nothing is lost when nobody listens.
 */
const listeners = new Set();

/**
 * Command. Subscribe to WebSurge messages.
 *
 * @param {(message: string, isError: boolean) => void} listener
 * @returns {() => void} unsubscribe
 */
export function onWebSurgeStatus(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Command. Say something about WebSurge (shown in the status bar and written to the console).
 *
 * @param {string} message
 * @param {boolean} [isError=false]
 */
export function webSurgeStatus(message, isError = false) {
  (isError ? console.error : console.info)(`WebSurge: ${message}`);
  for (const listener of listeners) listener(message, isError);
}
