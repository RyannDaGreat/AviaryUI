/**
 * Which parts of the open sky an Age shows. A world under a roof (the Backrooms levels) has no sky: no clouds, no sun or moon disc, no stars.
 * The Age row's `look.hasSky === false` says so; everything else shows the sky as before. Plain data, no three.js: the sky code, the space
 * renderer's arguments and the node tests all read it.
 */

/**
 * Pure function. Whether the cloud layer is drawn in an Age.
 *
 * @param {{hasSky?: boolean}} look - the Age row's look
 * @returns {boolean}
 * @example cloudsShown({hasSky: false}) // false
 * @example cloudsShown({}) // true
 */
export const cloudsShown = look => look?.hasSky !== false;

/**
 * Pure function. 1 when the sun, moon and stars are drawn, 0 when the Age has no sky.
 *
 * @param {{hasSky?: boolean}} look
 * @returns {number}
 * @example bodiesShare({hasSky: false}) // 0
 * @example bodiesShare({zenith: [0, 0, 0]}) // 1
 */
export const bodiesShare = look => look?.hasSky === false ? 0 : 1;
