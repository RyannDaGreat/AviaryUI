/**
 * What each visible page offers the rest of the app, registered by its PageView: page key → {markSelection(type),
 * annotScreenRect(id)}. A plain map, not state: callers ask at the moment they act (a button press, a key).
 */
export const pageApis = new Map();

/**
 * Command. Turn the selected text into a markup annotation on every page the selection touches.
 *
 * @param {string} type - "highlight" | "underline" | "strikeout"
 * @returns {boolean} Whether any text was selected
 */
export function markSelectedText(type) {
  let any = false;
  for (const api of pageApis.values()) any = api.markSelection(type) || any;
  if (any) getSelection().removeAllRanges();
  return any;
}
