/**
 * The colours of the references in a formula being edited: each distinct reference gets its own colour, in the text and
 * as a frame on the grid, so what a formula points at is visible while it is typed.
 */
import {formulaRefs} from "./formula-ref.js";

/** Reference colours in a fixed order (blue, orange, green, magenta, violet, teal); readable on light and dark sheets. */
export const REF_COLORS = ["#3b82f6", "#f97316", "#16a34a", "#d946ef", "#8b5cf6", "#0d9488"];

/**
 * Pure function. The references of a formula with a colour each (the same reference text twice has one colour).
 *
 * @param {string} formula
 * @returns {Array<{start: number, end: number, text: string, color: string, range: object, sheet: string}>}
 *
 * @example coloredRefs("=A1+B2+A1").map(r => r.color) // [REF_COLORS[0], REF_COLORS[1], REF_COLORS[0]]
 * @example coloredRefs("hello") // []
 */
export function coloredRefs(formula) {
  if (formula[0] !== "=") return [];
  const seen = new Map();
  return formulaRefs(formula).map(ref => {
    const key = ref.text.replace(/\$/g, "").toUpperCase();
    if (!seen.has(key)) seen.set(key, REF_COLORS[seen.size % REF_COLORS.length]);
    return {start: ref.start, end: ref.end, text: ref.text, color: seen.get(key), range: ref.range, sheet: ref.sheet};
  });
}
