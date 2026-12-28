/**
 * A small bridge between the commands and the drawn score (ScoreView registers itself here). The commands never touch
 * the page DOM themselves; they ask through this object.
 */
export const view = {
  /** Page SVG strings of the last engraving: [{svg, width, height}]. */
  pages: [],
  fit: () => {}, zoomBy: () => {}, zoomTo: () => {},
  /** Query. Bounding box {left, top, width, height} of an event's drawing in world pixels, or null. */
  rectOf: () => null,
  /** Command. Scroll so that a world rectangle is visible. */
  reveal: () => {},
  /** Command. Re-engrave now (used before exports so the pages are current). */
  flush: async () => {},
};
