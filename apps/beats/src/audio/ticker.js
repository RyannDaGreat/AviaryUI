/**
 * A steady timer for the scheduler. Browsers slow setInterval to about once a second in a background tab, which would
 * starve a 120 ms look-ahead; a Web Worker's timer is not slowed, so the tick comes from a worker.
 */

/**
 * Command. Start calling `callback` every `intervalMs` milliseconds. Uses a Web Worker built from a Blob; when the
 * browser refuses one, falls back to setInterval and says so in the console (playback then stutters in a hidden tab).
 *
 * @param {number} intervalMs
 * @param {() => void} callback
 * @returns {() => void} stop function
 */
export function startTicker(intervalMs, callback) {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${intervalMs});`], {type: "text/javascript"}));
    const worker = new Worker(url);
    worker.onmessage = callback;
    return () => { worker.terminate(); URL.revokeObjectURL(url); };
  } catch (error) {
    console.warn("Audio timer: a Web Worker could not start, using setInterval (playback may stutter while the tab is hidden).", error);
    const id = setInterval(callback, intervalMs);
    return () => clearInterval(id);
  }
}
