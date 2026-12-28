/**
 * The window width, reactive, for layouts that change shape on narrow screens (panes stack instead of sitting side by side).
 */
export const NARROW = 900;  // px: below this, side-by-side panes get too thin to read, so they stack
export const viewport = $state({width: innerWidth});
addEventListener("resize", () => { viewport.width = innerWidth; });

/** Query. The split direction for two panes at the current width. Examples: splitAxis() // "horizontal" on a 1600 px window */
export const splitAxis = () => viewport.width < NARROW ? "vertical" : "horizontal";
