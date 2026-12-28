/**
 * The editor draws the sprite on one canvas, so a sprite must fit the browser's canvas limits: 32767 px on a side and
 * 268435456 (16384 x 16384) px in all in Chrome and Safari (Firefox allows more area). Past them the canvas stays blank.
 */
export const MAX_CANVAS_SIDE = 32767;
export const MAX_CANVAS_AREA = 16384 * 16384;

/**
 * Pure function. Whether a width x height canvas can exist: whole sides from 1 up, within MAX_CANVAS_SIDE and MAX_CANVAS_AREA.
 *
 * @param {number} width - Pixels
 * @param {number} height - Pixels
 * @returns {boolean}
 *
 * @example canvasFits(32, 32) // true
 * @example canvasFits(30000, 8) // true (a long strip)
 * @example canvasFits(20000, 20000) // false (400000000 px, over MAX_CANVAS_AREA)
 * @example canvasFits(0, 16) // false
 */
export function canvasFits(width, height) {
  return [width, height].every(side => Number.isInteger(side) && side >= 1 && side <= MAX_CANVAS_SIDE) && width * height <= MAX_CANVAS_AREA;
}

/** The message for a size that does not fit. */
export const CANVAS_LIMIT_TEXT = `Sides go from 1 to ${MAX_CANVAS_SIDE} px, at most ${MAX_CANVAS_AREA} px in all (the browser's canvas limit)`;
