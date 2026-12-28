/**
 * Reading component values from the text a person typed ("4k7", "330", "red LED"). No 3D, no DOM: runs in node and the browser.
 */

const MULTIPLIER = {R: 1, K: 1e3, M: 1e6, G: 1e9};  // letter in a value -> ohms per unit ("4k7": the k is also the decimal point)
const MAX_BAND_EXPONENT = 9;  // the colour code stops at the silver/gold-to-white multipliers: x0.01 ... x1 000 000 000
const MIN_BAND_EXPONENT = -2;
const SIG_EPS = 1e-6;  // a mantissa this close to a whole number of digits counts as exact

/** The standard resistor colour code, digit 0 to 9. */
export const DIGIT_COLORS = Object.freeze(["black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white"]);
export const BAND_HEX = Object.freeze({black: "#161616", brown: "#6b3a14", red: "#c8281e", orange: "#ec7a1c", yellow: "#f2cf27", green: "#2f9a3d", blue: "#2a5cc8", violet: "#7a3fb0", grey: "#8c8c8c", white: "#f1f1ec", gold: "#d4a62c", silver: "#c4c6cc"});

/**
 * Pure function. Resistance in ohms from the text a person typed, or null when it does not look like a resistance.
 * The unit letter may stand in for the decimal point ("4k7" is 4700). "Ω", "ohm" and spaces are ignored.
 *
 * @param {string} text
 * @returns {number|null}
 * @example parseResistance('4k7') // 4700
 * @example parseResistance('330') // 330
 * @example parseResistance('0R22') // 0.22
 * @example parseResistance('2.2 kΩ') // 2200
 * @example parseResistance('1M') // 1000000
 * @example parseResistance('LM358') // null
 */
export function parseResistance(text) {
  const clean = String(text ?? "").replace(/ohms?|Ω|ω|\s/gi, "").toUpperCase().replace(",", ".");
  const match = clean.match(/^(\d*\.?\d*)([RKMG]?)(\d*)$/);
  if (!match || (match[1] === "" && match[3] === "")) return null;
  const [, whole, letter, fraction] = match;
  const number = letter && fraction ? Number(`${whole || 0}.${fraction}`) : Number(whole || fraction);
  return Number.isFinite(number) ? number * (MULTIPLIER[letter] ?? 1) : null;
}

/**
 * Pure function. Resistance as plain words for a beginner.
 * @example ohmsInWords(330) // '330 ohms'
 * @example ohmsInWords(4700) // '4.7 kilo-ohms (4700 ohms)'
 * @example ohmsInWords(1e6) // '1 mega-ohm (1000000 ohms)'
 */
export function ohmsInWords(ohms) {
  const trim = v => String(Number(v.toPrecision(3)));
  if (ohms >= 1e6) return `${trim(ohms / 1e6)} mega-ohm (${trim(ohms)} ohms)`;
  if (ohms >= 1e3) return `${trim(ohms / 1e3)} kilo-ohms (${trim(ohms)} ohms)`;
  return `${trim(ohms)} ${ohms === 1 ? "ohm" : "ohms"}`;
}

/**
 * Pure function. The colour bands of a through-hole resistor for a value text, in reading order.
 * Two significant digits give four bands (digit, digit, multiplier, gold = 5 %); three digits give five bands (the last is brown = 1 %);
 * zero ohms is one black band. Returns [] when the text is not a resistance or outside the colour code.
 *
 * @param {string} valueText e.g. '4k7', '10k', '330'
 * @returns {string[]} colour names, keys of BAND_HEX
 * @example resistorBands('4k7') // ['yellow', 'violet', 'red', 'gold']
 * @example resistorBands('10k') // ['brown', 'black', 'orange', 'gold']
 * @example resistorBands('330') // ['orange', 'orange', 'brown', 'gold']
 * @example resistorBands('0R22') // ['red', 'red', 'silver', 'gold']
 * @example resistorBands('1R') // ['brown', 'black', 'gold', 'gold']
 * @example resistorBands('4.99k') // ['yellow', 'white', 'white', 'brown', 'brown']
 * @example resistorBands('0') // ['black']
 * @example resistorBands('LM358') // []
 */
export function resistorBands(valueText) {
  const ohms = parseResistance(valueText);
  if (ohms === null) return [];
  if (ohms === 0) return ["black"];
  const exponent = Math.floor(Math.log10(ohms) + SIG_EPS);
  const mantissa = ohms / 10 ** exponent;
  const exactTwo = Math.abs(mantissa * 10 - Math.round(mantissa * 10)) < SIG_EPS * 10;
  const digits = exactTwo ? 2 : 3;
  const scaled = Math.round(mantissa * 10 ** (digits - 1));
  const multiplier = exponent - (digits - 1);
  if (multiplier < MIN_BAND_EXPONENT || multiplier > MAX_BAND_EXPONENT) return [];
  const digitBands = String(scaled).split("").map(d => DIGIT_COLORS[Number(d)]);
  const multiplierBand = multiplier === -1 ? "gold" : multiplier === -2 ? "silver" : DIGIT_COLORS[multiplier];
  return [...digitBands, multiplierBand, exactTwo ? "gold" : "brown"];
}

/** LED colour names the value text may contain, with the lens colour of each. */
export const LED_COLORS = Object.freeze({red: "#ff2a1f", green: "#25e05a", blue: "#2d6bff", yellow: "#ffd21a", white: "#fff3d6"});

/**
 * Pure function. LED colour from the value text ("red", "Green LED", "BLUE"); red when the text names none.
 * @example ledColor('Green LED') // {name: 'green', hex: '#25e05a'}
 * @example ledColor('LED') // {name: 'red', hex: '#ff2a1f'}
 */
export function ledColor(valueText) {
  const text = String(valueText ?? "").toLowerCase();
  const name = Object.keys(LED_COLORS).find(n => text.includes(n)) ?? "red";
  return {name, hex: LED_COLORS[name]};
}
