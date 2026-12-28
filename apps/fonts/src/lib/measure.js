/**
 * Text measuring with a canvas, for fitting words to a width.
 */
let context = null;
const MEASURE_SIZE = 100;  // measure at a round size, then scale: widths are linear in font size

/** Query. Width of `text` in a loaded font at 100 px (a canvas context is made on first use). */
function widthAt100(text, family, weight) {
  context ??= document.createElement("canvas").getContext("2d");
  context.font = `${weight} ${MEASURE_SIZE}px "${family}"`;
  return context.measureText(text).width;
}

/**
 * Query. The font size, in the unit of `width`, at which `text` is exactly `width` wide. The font must be loaded.
 * @param {string} text - The words
 * @param {string} family - CSS family name of a loaded font
 * @param {number} weight - CSS weight
 * @param {number} width - Target width (any unit)
 * @returns {number} The size in that unit; 0 for empty text
 * @example // fitFontSize("TYPE", "pt-anton", 700, 84) -> about 52 (anton is narrow); the same call for "TYPOGRAPHY" gives a smaller size
 */
export function fitFontSize(text, family, weight, width) {
  const measured = widthAt100(text, family, weight);
  return measured ? (width / measured) * MEASURE_SIZE : 0;
}
