/*
  Calculator logic, as a pure state machine: step(state, key) -> new state. The window only renders `display`.
  It behaves like the period desk calculators: operators chain left to right (2 + 3 × 4 = 20), "=" repeats the last
  operation, and % takes a percentage of the first operand.
*/

export const INITIAL = Object.freeze({display: "0", acc: null, op: null, fresh: true, repeat: null, memory: 0, error: false});
const MAX_DIGITS = 16;  // a double holds about 16 significant digits; more would show rounding noise

/**
 * Pure function. Formats a number for the display: up to MAX_DIGITS significant digits, no trailing zeros.
 *
 * Examples:
 *   format(0.1 + 0.2) // "0.3"
 *   format(1 / 3)     // "0.3333333333333333"
 *   format(1e21)      // "1e+21"
 */
export function format(value) {
  return String(Number(value.toPrecision(MAX_DIGITS)));
}

/**
 * Pure function. Applies a binary operator.
 *
 * Examples:
 *   apply(6, "×", 7)  // 42
 *   apply(1, "÷", 0)  // NaN
 */
export function apply(a, op, b) {
  if (op === "+") return a + b;
  if (op === "−") return a - b;
  if (op === "×") return a * b;
  if (op === "÷") return b === 0 ? NaN : a / b;
  if (op === "^") return a ** b;
  throw new Error(`Unknown operator ${op}`);
}

const FLOAT_DIGITS = 12;  // a double keeps about 15-17 digits; rounding trig results to 12 hides the last-bit noise (sin 30 = 0.5, not 0.4999999999999999)
const FLOAT_ZERO = 1e-12; // anything this close to zero is zero (cos 90 = 0, not 6.1e-17)

/**
 * Pure function. Removes floating-point noise from a trig result.
 *
 * Examples:
 *   tidy(0.4999999999999999)    // 0.5
 *   tidy(6.123233995736766e-17) // 0
 *   tidy(0.8660254037844386)    // 0.866025403784
 */
function tidy(value) {
  return Math.abs(value) < FLOAT_ZERO ? 0 : Number(value.toPrecision(FLOAT_DIGITS));
}

const DIVIDE_BY_ZERO = "Cannot divide by zero";
const INVALID_INPUT = "Invalid input";
const TOO_LARGE = "Result is too large";

const UNARY = {
  "√": x => (x < 0 ? NaN : Math.sqrt(x)), "1/x": x => (x === 0 ? NaN : 1 / x), "x²": x => x * x, "±": x => -x,
  sin: x => tidy(Math.sin(x * Math.PI / 180)), cos: x => tidy(Math.cos(x * Math.PI / 180)),
  tan: x => (Math.abs(x % 180) === 90 ? NaN : tidy(Math.tan(x * Math.PI / 180))),
  log: x => (x <= 0 ? NaN : Math.log10(x)), ln: x => (x <= 0 ? NaN : Math.log(x)), "n!": factorial,
};

/**
 * Pure function. Factorial of a whole number up to 170 (171! overflows a double); NaN otherwise.
 *
 * Examples:
 *   factorial(5)   // 120
 *   factorial(2.5) // NaN
 */
export function factorial(n) {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let result = 1;
  for (let i = 2; i <= n; i++) result *= i;
  return result;
}

/**
 * Pure function. The error message for a NaN result of a binary operator.
 *
 * Examples:
 *   reasonFor("÷") // "Cannot divide by zero"
 *   reasonFor("^") // "Invalid input"
 */
function reasonFor(op) {
  return op === "÷" ? DIVIDE_BY_ZERO : INVALID_INPUT;
}

/**
 * Pure function. Shows a result, or the error state for NaN / Infinity. `reason` is the message for NaN.
 */
function show(state, value, reason = INVALID_INPUT) {
  if (!Number.isFinite(value)) return {...state, display: Number.isNaN(value) ? reason : TOO_LARGE, error: true, fresh: true, acc: null, op: null};
  return {...state, display: format(value), fresh: true};
}

/**
 * Pure function. One key press. Keys: digits "0"-"9", ".", "+", "−", "×", "÷", "^", "=", "%", "C" (all clear),
 * "CE" (clear entry), "⌫" (backspace), unary keys (√ 1/x x² ± sin cos tan log ln n!), "π", memory "MC" "MR" "MS" "M+".
 *
 * Examples:
 *   const keys = (...ks) => ks.reduce(step, INITIAL).display;
 *   keys("2", "+", "3", "×", "4", "=")  // "20"
 *   keys("1", "0", "÷", "4", "=")       // "2.5"
 *   keys("5", "+", "=", "=")            // "15"
 *   keys("2", "0", "0", "+", "1", "0", "%") // "20"
 *   keys("1", "÷", "0", "=")            // "Cannot divide by zero"
 *   keys("9", "√")                      // "3"
 *   keys("4", "±", "√")                 // "Invalid input"
 *   keys("3", "0", "sin")               // "0.5"
 *   keys("9", "0", "tan")               // "Invalid input"
 */
export function step(state, key) {
  if (state.error && key !== "C" && key !== "CE") state = INITIAL;
  const value = Number(state.display);
  if (/^[0-9]$/.test(key)) {
    if (state.fresh) return {...state, display: key, fresh: false};
    if (state.display.replace(/[-.]/g, "").length >= MAX_DIGITS) return state;
    return {...state, display: state.display === "0" ? key : state.display + key};
  }
  if (key === ".") {
    if (state.fresh) return {...state, display: "0.", fresh: false};
    return state.display.includes(".") ? state : {...state, display: state.display + "."};
  }
  if (key === "⌫") {
    if (state.fresh) return state;
    const display = state.display.slice(0, -1);
    return {...state, display: display === "" || display === "-" ? "0" : display};
  }
  if (key === "C") return {...INITIAL, memory: state.memory};
  if (key === "CE") return {...state, display: "0", fresh: true, error: false};
  if (key === "π") return {...state, display: format(Math.PI), fresh: true};
  if (key in UNARY) return show(state, UNARY[key](value), key === "1/x" ? DIVIDE_BY_ZERO : INVALID_INPUT);
  if (key === "%") return show(state, state.acc === null ? 0 : state.acc * value / 100);
  if (["+", "−", "×", "÷", "^"].includes(key)) {
    if (state.op && !state.fresh) {
      const result = apply(state.acc, state.op, value);
      const shown = show(state, result, reasonFor(state.op));
      return shown.error ? shown : {...shown, acc: result, op: key, repeat: null};
    }
    return {...state, acc: value, op: key, fresh: true, repeat: null};
  }
  if (key === "=") {
    if (state.op) return {...show(state, apply(state.acc, state.op, value), reasonFor(state.op)), acc: null, op: null, repeat: {op: state.op, b: value}};
    if (state.repeat) return show(state, apply(value, state.repeat.op, state.repeat.b), reasonFor(state.repeat.op));
    return {...state, fresh: true};
  }
  if (key === "MC") return {...state, memory: 0};
  if (key === "MR") return {...state, display: format(state.memory), fresh: true};
  if (key === "MS") return {...state, memory: value, fresh: true};
  if (key === "M+") return {...state, memory: state.memory + value, fresh: true};
  throw new Error(`Unknown calculator key ${key}`);
}

/**
 * Pure function. The calculator key for a keyboard key, or null.
 *
 * Examples:
 *   keyFor("*")      // "×"
 *   keyFor("Enter")  // "="
 *   keyFor("q")      // null
 */
export function keyFor(key) {
  const map = {"*": "×", "/": "÷", "-": "−", "+": "+", Enter: "=", "=": "=", Escape: "C", Delete: "CE", Backspace: "⌫", ".": ".", ",": ".", "%": "%", "^": "^"};
  if (/^[0-9]$/.test(key)) return key;
  return map[key] ?? null;
}
