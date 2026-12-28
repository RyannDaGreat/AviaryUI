/**
 * Preview decks for the theme and variant galleries, built once per look and kept (a gallery redraws them on every
 * open; building masters for twelve themes each time would waste work).
 */
import {previewDeckFor} from "./theme-ops.js";

const cache = new Map();

/**
 * Near-pure function (memoised: the first call builds the deck with new ids). A one-slide deck showing a theme.
 *
 * @param {object} theme - {id, decor, name, colors, fonts}
 * @param {string} title
 * @param {string} subtitle
 * @returns {object}
 *
 * @example // themePreview(themeById("noir"), "Noir", "Gold") === themePreview(themeById("noir"), "Noir", "Gold")
 */
export function themePreview(theme, title, subtitle) {
  const key = JSON.stringify([theme.decor, theme.colors, theme.fonts, title, subtitle]);
  if (!cache.has(key)) cache.set(key, previewDeckFor(structuredClone(theme), title, subtitle));
  return cache.get(key);
}
