/** Physical colours of the parts (they do not change with the UI theme: a red LED is red in dark mode too). */

/** LED colours: body (dome), glow (light colour), as CSS colours. */
export const LED_COLORS = {
  red: {body: "#d9463c", glow: "#ff4a3d"},
  green: {body: "#37b35a", glow: "#3dff72"},
  yellow: {body: "#e8c42e", glow: "#ffe53d"},
  blue: {body: "#3d7be0", glow: "#4d8dff"},
  white: {body: "#dcdcdc", glow: "#ffffff"},
  orange: {body: "#e8862e", glow: "#ffa03d"},
};

/** Resistor colour-code digit colours, index = digit value. */
export const BAND_COLORS = ["#161616", "#7b4a1d", "#d33a2c", "#e8832a", "#e8cf3a", "#3a9a4a", "#3a6fd6", "#8a4ad6", "#888888", "#eeeeee"];
export const GOLD_BAND = "#c9a227";

/**
 * Pure function. Colour bands of a resistor: two digits and a multiplier, then gold tolerance.
 *
 * @param {number} ohms - resistance, 10 ohm or more
 * @returns {string[]} four CSS colours
 *
 * @example resistorBands(220) // red, red, brown, gold
 * @example resistorBands(10000) // brown, black, orange, gold
 * @example resistorBands(4700) // yellow, violet, red, gold
 */
export function resistorBands(ohms) {
  const exponent = Math.max(0, Math.floor(Math.log10(ohms)) - 1);
  const digits = String(Math.round(ohms / 10 ** exponent)).padStart(2, "0");
  return [BAND_COLORS[+digits[0]], BAND_COLORS[+digits[1]], BAND_COLORS[exponent], GOLD_BAND];
}

/** Metal of legs and pins. */
export const METAL = "#b9bcc2";
export const METAL_DARK = "#7c8088";
