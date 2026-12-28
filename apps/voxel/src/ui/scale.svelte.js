/**
 * Interface size: how many device pixels one art pixel of the pixel theme takes (the --px token, set through
 * `data-ui-scale` on the page root by App.svelte). Whole numbers only: a fraction of a pixel would blur the art.
 * Kept in this browser's localStorage.
 */
const STORAGE_KEY = "penguin-voxel-ui-scale";
export const DEFAULT_UI_SCALE = 2;
/** The sizes offered in Settings; pixel.css defines --px for each. */
export const UI_SCALES = [1, 2, 3, 4, 5, 6];

/** Reactive holder: `uiScale.value` is the current size. */
export const uiScale = $state({value: Number(localStorage.getItem(STORAGE_KEY)) || DEFAULT_UI_SCALE});

/**
 * Command. Sets the interface size, remembers it, and tells size-snapping controls (use:squares) to measure again.
 *
 * @param {number} value - one of UI_SCALES
 */
export function setUiScale(value) {
  uiScale.value = value;
  localStorage.setItem(STORAGE_KEY, String(value));
  requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));  // after the new size is applied to the page
}
