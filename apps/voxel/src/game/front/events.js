/**
 * A tiny event bus of the Front: soldiers report their deaths here (soldiers.js), the runtime listens (runtime.js) to count kills and finish `clear` steps. Plain module state
 * (the main thread only: creatures and the runtime both live there).
 */
const listeners = new Set();

export const frontEvents = {
  /** Command. Adds a listener `fn(event)`; returns the function that removes it. */
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  /** Command. Calls every listener with an event {type, ...}. */
  emit(event) { for (const fn of [...listeners]) fn(event); },
};
