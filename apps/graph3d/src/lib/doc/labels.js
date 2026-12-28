/**
 * Short human labels for what a row is, and number formatting for readouts.
 */

const SURFACE_LABELS = {explicit: "surface", parametric: "parametric surface", cylindrical: "cylindrical surface", polar: "polar surface", spherical: "spherical surface"};
const KIND_LABELS = {param: "slider", define: "definition", implicit: "implicit surface", curve: "parametric curve", point: "point", points: "point list",
  field: "vector field", ode: "trajectory (ODE)", empty: "", error: ""};
const READOUT_DIGITS = 4;  // significant digits in coordinate and slider readouts: enough to read a value, short enough to fit three squares

/**
 * Pure function. A short label for a row's kind, shown under its formula.
 *
 * @param {object|undefined} desc - Descriptor from analyzeAll
 * @returns {string}
 *
 * @example kindLabel({kind: "surface", mode: "spherical"}) // "spherical surface"
 * @example kindLabel({kind: "field"}) // "vector field"
 * @example kindLabel(undefined) // ""
 */
export function kindLabel(desc) {
  if (!desc) return "";
  if (desc.kind === "surface") return SURFACE_LABELS[desc.mode] ?? "surface";
  if (desc.kind === "define") return desc.args?.length ? `function of ${desc.args.join(", ")}` : "definition";
  return KIND_LABELS[desc.kind] ?? desc.kind;
}

/**
 * Pure function. A number for a readout: READOUT_DIGITS significant digits, no trailing zeros, a true minus sign.
 *
 * @example formatNumber(3.14159265) // "3.142"
 * @example formatNumber(-0.000123456) // "−0.0001235"
 * @example formatNumber(2) // "2"
 * @example formatNumber(NaN) // "undefined"
 */
export function formatNumber(value) {
  if (!Number.isFinite(value)) return "undefined";
  const text = Number(value.toPrecision(READOUT_DIGITS)).toString();
  return text.replace("-", "−");
}

/**
 * Pure function. A number as slider text for a row (`a = 1.25`): rounded to the step when there is one, else to READOUT_DIGITS
 * significant digits, with an ASCII minus so the parser reads it back.
 *
 * @example sliderText(1.23456, 0) // "1.235"
 * @example sliderText(2.6, 1) // "3"
 * @example sliderText(-0.5, 0.25) // "-0.5"
 */
export function sliderText(value, step) {
  const snapped = step > 0 ? Math.round(value / step) * step : value;
  return String(Number(snapped.toPrecision(READOUT_DIGITS)));
}
