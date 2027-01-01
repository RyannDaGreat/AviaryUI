/**
 * A line of text that changes often (what a villager is doing) is held on screen for a minimum time before the next one replaces it, so a card does not flicker between two
 * states every few seconds (walking, then at work, then walking). A new subject (another villager) replaces it at once.
 */
/** Real milliseconds a line stays up before the next replaces it (not approved by owner). */
export const HOLD_MS = 4000;

/**
 * Pure function. The state after a new reading of a changing line.
 *
 * @param {{key: *, shown: string, since: number}|null} state - what was shown before (null at the start)
 * @param {*} key - who the line is about (another key shows the new text at once)
 * @param {string} text - the line as it reads now
 * @param {number} now - milliseconds, any clock
 * @param {number} [holdMs] - how long a shown line stays
 * @returns {{key: *, shown: string, since: number}} `shown` is what to display; `since` is when it went up
 * @example holdText(null, 7, "is walking", 0) // {key: 7, shown: "is walking", since: 0}
 * @example holdText({key: 7, shown: "is walking", since: 0}, 7, "works", 1000) // {key: 7, shown: "is walking", since: 0} (held)
 * @example holdText({key: 7, shown: "is walking", since: 0}, 7, "works", 5000) // {key: 7, shown: "works", since: 5000}
 * @example holdText({key: 7, shown: "is walking", since: 0}, 8, "sleeps", 1000) // {key: 8, shown: "sleeps", since: 1000} (another villager)
 */
export function holdText(state, key, text, now, holdMs = HOLD_MS) {
  if (!state || state.key !== key) return {key, shown: text, since: now};
  if (text === state.shown || now - state.since < holdMs) return state;
  return {key, shown: text, since: now};
}
