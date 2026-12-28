/**
 * Editing the document's parameters: new names and renames that keep every expression using the parameter correct.
 */
import {isParamName} from "./params.js";

/** Feature fields that hold an Expr (model.js); only these are rewritten on a rename (ids, names and axis letters are not expressions). */
const EXPR_FIELDS = new Set(["distance", "distance2", "taper", "angle", "radius", "thickness", "count", "spacing", "count2", "spacing2",
  "module", "teeth", "pressureAngle", "bore", "clearance", "backlash", "offset", "value"]);

/**
 * Pure function. A text with every whole-word use of a parameter name replaced.
 *
 * @param {string} text - an expression
 * @param {string} from
 * @param {string} to
 * @returns {string}
 *
 * @example renameInExpr("w * 2 + w_extra", "w", "width") // "width * 2 + w_extra"
 * @example renameInExpr("sin(w)", "w", "a") // "sin(a)"
 */
export function renameInExpr(text, from, to) {
  return text.replace(new RegExp(`(?<![A-Za-z0-9_.])${from}(?![A-Za-z0-9_])`, "g"), to);
}

/**
 * Pure function. The next unused parameter name: param1, param2, …
 *
 * @param {{name: string}[]} params
 * @returns {string}
 *
 * @example newParamName([{name: "param1"}, {name: "w"}]) // "param2"
 * @example newParamName([]) // "param1"
 */
export function newParamName(params) {
  const used = new Set(params.map(param => param.name));
  let index = 1;
  while (used.has(`param${index}`)) index++;
  return `param${index}`;
}

/**
 * Pure function. Why a parameter name is not usable (empty, not a name, already taken), or null when it is fine.
 *
 * @param {string} name
 * @param {{name: string}[]} params
 * @param {number} index - the parameter being named (its own current name does not count as taken)
 * @returns {string|null}
 *
 * @example paramNameProblem("w", [{name: "w"}, {name: "h"}], 1) // 'Another parameter is already called "w"'
 * @example paramNameProblem("2x", [{name: "a"}], 0) // '"2x" is not a valid name'
 * @example paramNameProblem("thickness", [{name: "a"}], 0) // null
 */
export function paramNameProblem(name, params, index) {
  if (!isParamName(name)) return `"${name}" is not a valid name`;
  if (params.some((param, i) => i !== index && param.name === name)) return `Another parameter is already called "${name}"`;
  return null;
}

/**
 * Command (mutates the draft). Renames a parameter and every expression that uses it, in parameters, features and
 * sketch dimensions.
 *
 * @param {Object} draft - a CadDoc the caller owns
 * @param {string} from
 * @param {string} to
 *
 * @example
 *   const doc = {params: [{name: "w", expr: "10"}, {name: "d", expr: "w*2"}], features: [{id: "f1", distance: "w"}]};
 *   renameParam(doc, "w", "width"); // doc.params[1].expr is "width*2" and doc.features[0].distance is "width"
 */
export function renameParam(draft, from, to) {
  const visit = (value, key) => {
    if (typeof value === "string") return EXPR_FIELDS.has(key) ? renameInExpr(value, from, to) : value;
    if (Array.isArray(value)) return value.map(item => visit(item, key));
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, visit(v, k)]));
    return value;
  };
  draft.params = draft.params.map(param => ({name: param.name === from ? to : param.name, expr: renameInExpr(String(param.expr), from, to)}));
  draft.features = draft.features.map(feature => visit(feature, ""));
}
