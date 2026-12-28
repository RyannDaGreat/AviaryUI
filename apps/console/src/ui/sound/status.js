// Fan-out for the chip's status messages. audio.onstatus is a single slot, so this module takes it over once and calls
// every subscriber (any handler that was already in the slot stays subscribed). Views subscribe here instead of
// assigning audio.onstatus, so the SFX editor, the tracker and the runner can all listen at the same time.
import {audio} from "../../sound.js";

const listeners = new Set();
let installed = false;

/**
 * Command. Calls `listener(status)` on every chip status message (about 30 times a second while audio runs).
 *
 * @param {(status: {song: object|null, channels: object[], scope: Float32Array[]}) => void} listener
 * @returns {() => void} unsubscribes
 */
export function onStatus(listener) {
  if (!installed) {
    const previous = audio.onstatus;
    if (previous) listeners.add(previous);
    audio.onstatus = status => { for (const each of listeners) each(status); };
    installed = true;
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}
