/** Colour helpers shared by the game modules. */

/**
 * Pure function. Hex colour "#rrggbb" to [r, g, b] in 0..1.
 *
 * @example hexRgb("#ff0000") // [1, 0, 0]
 * @example hexRgb("#808080") // [0.5019607843137255, 0.5019607843137255, 0.5019607843137255]
 */
export const hexRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
