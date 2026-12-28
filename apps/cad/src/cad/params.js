/**
 * Document parameters and expressions. A feature field or a dimension holds an Expr: a number or a string such as
 * "thickness * 2" or "pi * d / teeth". mathjs evaluates it over the document parameters (all in mm / degrees).
 */
import {create, all} from "mathjs";

const math = create(all, {});
const compiled = new Map();  // expression text -> compiled mathjs node; expressions repeat on every rebuild

/**
 * Pure function. Value of an expression over a scope of parameter values. Throws a readable error when the
 * expression is invalid, names an unknown parameter, or is not a finite number.
 *
 * @param {import("./model.js").Expr} expr
 * @param {Object<string, number>} [scope]
 * @returns {number}
 *
 * @example evalExpr(12) // 12
 * @example evalExpr("t * 2 + 1", {t: 4}) // 9
 * @example evalExpr("sqrt(16) + pi - pi") // 4
 * @example // evalExpr("w + 1", {}) throws Error('"w + 1": Undefined symbol w')
 */
export function evalExpr(expr, scope = {}) {
  if (typeof expr === "number") {
    if (!Number.isFinite(expr)) throw new Error(`${expr} is not a finite number`);
    return expr;
  }
  const text = String(expr).trim();
  if (text === "") throw new Error("Empty value");
  let node = compiled.get(text);
  let value;
  try {
    if (!node) { node = math.compile(text); compiled.set(text, node); }
    value = node.evaluate({...scope});
  } catch (error) {
    throw new Error(`"${text}": ${error.message}`);
  }
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`"${text}" is not a finite number`);
  return value;
}

/**
 * Pure function. Values of the document parameters in order; each may use the ones before it.
 * Throws naming the first parameter that fails.
 *
 * @param {import("./model.js").Param[]} params
 * @returns {Object<string, number>}
 *
 * @example evaluateParams([{name: "m", expr: "2"}, {name: "z", expr: "20"}, {name: "d", expr: "m * z"}]) // {m: 2, z: 20, d: 40}
 * @example evaluateParams([]) // {}
 */
export function evaluateParams(params) {
  const scope = {};
  for (const param of params) {
    if (!isParamName(param.name)) throw new Error(`Parameter name "${param.name}" is not a valid name`);
    try { scope[param.name] = evalExpr(param.expr, scope); } catch (error) { throw new Error(`Parameter ${param.name}: ${error.message}`); }
  }
  return scope;
}

/**
 * Pure function. Whether a string can name a parameter: a letter or underscore, then letters, digits, underscores;
 * not a mathjs constant or function name.
 *
 * @param {string} name
 * @returns {boolean}
 *
 * @example isParamName("wall_thickness") // true
 * @example isParamName("2x") // false
 * @example isParamName("pi") // false
 */
export function isParamName(name) {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !(name in math);
}

/**
 * Pure function. Whether an Expr is a plain number (no parameter or operator), as text or number.
 *
 * @param {import("./model.js").Expr} expr
 * @returns {boolean}
 *
 * @example isPlainNumber("12.5") // true
 * @example isPlainNumber("t*2") // false
 */
export function isPlainNumber(expr) {
  return typeof expr === "number" || /^\s*-?\d+(\.\d+)?\s*$/.test(String(expr));
}

/**
 * Pure function. Short text for a number in the UI: up to 3 decimals, no trailing zeros.
 *
 * @param {number} value
 * @returns {string}
 *
 * @example formatNumber(12.5) // "12.5"
 * @example formatNumber(3.14159) // "3.142"
 * @example formatNumber(-0.0001) // "0"
 */
export function formatNumber(value) {
  const text = (Math.round(value * 1000) / 1000).toFixed(3).replace(/\.?0+$/, "");
  return text === "-0" ? "0" : text;
}
