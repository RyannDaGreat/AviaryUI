/*
  Small pure helpers of the rule editor: reordering lists, names, problems by rule, optional fields of a rule.
*/

/**
 * Pure function. A copy of a list with the item at `index` moved by `delta` places. Out of range: an unchanged copy.
 * @example moveItem(["a", "b", "c"], 0, 1) // ["b", "a", "c"]
 * @example moveItem(["a", "b", "c"], 0, -1) // ["a", "b", "c"]
 */
export function moveItem(list, index, delta) {
  const target = index + delta;
  if (target < 0 || target >= list.length) return [...list];
  const out = [...list];
  out.splice(target, 0, ...out.splice(index, 1));
  return out;
}

/**
 * Pure function. A copy of a list without the item at `index`.
 * @example removeAt(["a", "b", "c"], 1) // ["a", "c"]
 */
export function removeAt(list, index) {
  return list.filter((_, i) => i !== index);
}

/**
 * Pure function. A copy of a list with `item` inserted just after `index`.
 * @example insertAfter(["a", "c"], 0, "b") // ["a", "b", "c"]
 */
export function insertAfter(list, index, item) {
  return [...list.slice(0, index + 1), item, ...list.slice(index + 1)];
}

/**
 * Pure function. A copy of a list with the item at `index` replaced.
 * @example replaceAt(["a", "b"], 1, "x") // ["a", "x"]
 */
export function replaceAt(list, index, item) {
  return list.map((old, i) => (i === index ? item : old));
}

/**
 * Pure function. A name that is not taken: `base` plus the first number that makes it new.
 * @example uniqueName("var", ["var1", "var2"]) // "var3"
 * @example uniqueName("mode", []) // "mode1"
 */
export function uniqueName(base, taken) {
  let n = 1;
  while (taken.includes(`${base}${n}`)) n++;
  return `${base}${n}`;
}

/**
 * Pure function. Why a name cannot be used for a variable or mode ("" when it can).
 * @param {string} name
 * @param {string[]} taken  names already in use
 * @param {string[]} [reserved]  names with a fixed meaning
 * @returns {string}
 * @example nameProblem("bumps", ["hits"]) // ""
 * @example nameProblem("2fast", []) // 'A name starts with a letter or _ and holds only letters, digits and _ ("2fast")'
 * @example nameProblem("hits", ["hits"]) // '"hits" is already used'
 * @example nameProblem("score", [], ["score"]) // '"score" already means something in rules'
 */
export function nameProblem(name, taken, reserved = []) {
  if (!/^[A-Za-z_]\w*$/.test(name)) return `A name starts with a letter or _ and holds only letters, digits and _ ("${name}")`;
  if (reserved.includes(name)) return `"${name}" already means something in rules`;
  if (taken.includes(name)) return `"${name}" is already used`;
  return "";
}

/**
 * Pure function. The 1-based rule number a checkRules problem names ("Rule 3 (on ...)"), or null when it names none.
 * @example problemRule({where: "Rule 3 (on bumper:*)"}) // 3
 * @example problemRule({where: "Rule (on timer:x)"}) // null
 */
export function problemRule(problem) {
  const match = /^Rule (\d+)\b/.exec(problem.where);
  return match ? Number(match[1]) : null;
}

/**
 * Pure function. checkRules problems grouped by 0-based rule index.
 * @example problemsByRule([{where: "Rule 2 (on a)", message: "m", level: "error"}]).get(1).length // 1
 */
export function problemsByRule(problems) {
  const byRule = new Map();
  for (const problem of problems) {
    const number = problemRule(problem);
    if (number !== null) byRule.set(number - 1, [...(byRule.get(number - 1) ?? []), problem]);
  }
  return byRule;
}

/**
 * Pure function. Counts of problems by level and a spoken summary.
 * @example summarizeProblems([{level: "error"}, {level: "warning"}, {level: "warning"}]) // {errors: 1, warnings: 2, label: "1 error, 2 warnings"}
 * @example summarizeProblems([]).label // "No problems"
 */
export function summarizeProblems(problems) {
  const errors = problems.filter(p => p.level === "error").length;
  const warnings = problems.length - errors;
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const parts = [errors && plural(errors, "error"), warnings && plural(warnings, "warning")].filter(Boolean);
  return {errors, warnings, label: parts.length ? parts.join(", ") : "No problems"};
}

/**
 * Pure function. A rule with its optional `mode` or `if` set (or removed when the text is empty), keys in the order the text form uses.
 * @example withOptional({on: "a", do: []}, "if", "x > 1") // {on: "a", if: "x > 1", do: []}
 * @example withOptional({on: "a", mode: "m", do: []}, "mode", "") // {on: "a", do: []}
 */
export function withOptional(rule, key, text) {
  const {on, mode, if: condition, do: actions, ...rest} = {...rule, [key]: text};
  return {on, ...(mode ? {mode} : {}), ...(condition ? {if: condition.trim()} : {}), ...rest, do: actions};
}

/**
 * Pure function. The start and end offsets of a 1-based line of a text (end excludes the newline), to select it in a text field.
 * @example lineRange("ab\ncd\nef", 2) // [3, 5]
 * @example lineRange("ab", 1) // [0, 2]
 */
export function lineRange(text, line) {
  const lines = text.split("\n");
  const start = lines.slice(0, line - 1).reduce((total, l) => total + l.length + 1, 0);
  return [start, start + (lines[line - 1]?.length ?? 0)];
}

/**
 * Pure function. Compares two JSON-like values by content.
 * @example sameJson({a: 1}, {a: 1}) // true
 */
export function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}
