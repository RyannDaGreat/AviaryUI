/** Parameter value mapping for knobs and sliders: knob position (0..1) to value and back, snapping, readout text. */

/**
 * Pure function. Knob position 0..1 of a value (exponential curve when param.curve is "exp").
 *
 * @example toNorm({min: 0, max: 10}, 5) // 0.5
 * @example toNorm({min: 20, max: 20000, curve: "exp"}, 632.46) // 0.5
 */
export function toNorm(param, value) {
  const {min, max} = param;
  if (param.curve === "exp") return Math.log(value / min) / Math.log(max / min);
  return (value - min) / (max - min);
}

/**
 * Pure function. Value at a knob position 0..1, clamped and snapped to param.step.
 *
 * @example fromNorm({min: 0, max: 10}, 0.5) // 5
 * @example fromNorm({min: 1, max: 16, step: 1}, 0.52) // 9
 * @example fromNorm({min: 20, max: 20000, curve: "exp"}, 1.2) // 20000
 */
export function fromNorm(param, norm) {
  const {min, max} = param, n = Math.min(1, Math.max(0, norm));
  let value = param.curve === "exp" ? min * Math.pow(max / min, n) : min + n * (max - min);
  if (param.step) value = Math.min(max, Math.max(min, min + Math.round((value - min) / param.step) * param.step));
  return value;
}

/**
 * Pure function. Readout text of a value: the param's format(), else the number with its unit.
 *
 * @example formatValue({unit: "Hz"}, 440) // "440 Hz"
 * @example formatValue({unit: "s"}, 0.0123) // "0.0123 s"
 * @example formatValue({options: ["SIN", "SAW"], kind: "choice"}, 1) // "SAW"
 * @example formatValue({kind: "toggle"}, 1) // "On"
 */
export function formatValue(param, value) {
  if (param.format) return param.format(value);
  if (param.kind === "choice") return param.options[value];
  if (param.kind === "toggle") return value ? "On" : "Off";
  if (param.kind === "button") return value ? "Held" : "Off";
  const digits = Math.abs(value) >= 100 ? 0 : Math.abs(value) >= 10 ? 1 : Math.abs(value) >= 1 ? 2 : 3;
  const text = param.step && Number.isInteger(param.step) ? String(Math.round(value)) : String(Number(value.toFixed(digits + (Math.abs(value) < 0.1 ? 1 : 0))));
  return param.unit ? `${text} ${param.unit}` : text;
}
