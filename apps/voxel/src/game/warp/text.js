/**
 * Text for matching in the Warp search (rank.js, tags.js).
 */

/**
 * Pure function. Text for matching: lower case, letters and digits only, one space between words. An apostrophe joins ("d'ni" is "dni"), anything else splits.
 *
 * @example normalize("Brightpick Mine: the Old-Shaft") // "brightpick mine the old shaft"
 * @example normalize("D'ni Cleft!") // "dni cleft"
 */
export const normalize = text => text.toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
