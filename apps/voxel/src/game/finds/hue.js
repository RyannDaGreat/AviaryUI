/**
 * Hue towns hook. Every town has a light colour: its banners, window glow and market cloth are drawn in it. The default is the warm
 * lamp colour. The light system sets a town's colour with `setTownHue(townKey, "#rrggbb")` (the colour of the light brought to it);
 * everything that draws town colour reads `townHue(townKey)` each frame, so a change shows at once.
 */

/** Default town light: warm lamp yellow. */
export const WARM_HUE = "#ffb85c";

/** Town key to hue, for towns that have been given one. */
const hues = new Map();

/**
 * Pure function. The key of a town from its middle (stable across sessions and clients).
 *
 * @example townKeyOf(-116, 78) // "town:-116,78"
 */
export const townKeyOf = (x, z) => `town:${Math.round(x)},${Math.round(z)}`;

/**
 * Command. Sets the light colour of a town (a CSS hex colour). Call with `null` to return it to the warm default.
 *
 * @param {string} townKey - from townKeyOf
 * @param {string|null} hex
 */
export function setTownHue(townKey, hex) {
  if (hex === null) hues.delete(townKey);
  else if (/^#[0-9a-f]{6}$/i.test(hex)) hues.set(townKey, hex);
  else throw new Error(`setTownHue: "${hex}" is not a #rrggbb colour`);
}

/**
 * Query. The light colour of a town as a hex string (the warm default when none was set).
 *
 * @example townHue("town:0,0") // "#ffb85c"
 */
export const townHue = townKey => hues.get(townKey) ?? WARM_HUE;

/** Query. Every town that has been given a colour, as [[townKey, hex], ...] (for saving). */
export const townHuesJson = () => [...hues];

/** Command. Replaces the colours from a saved list (see townHuesJson). */
export function restoreTownHues(list) {
  hues.clear();
  for (const [key, hex] of list ?? []) setTownHue(key, hex);
}
