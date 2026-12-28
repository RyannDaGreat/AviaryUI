/*
  Renaming a variable or a mode inside a table's rules. A name appears in many places (the declaration, `if` expressions, the
  arguments of actions, a rule's `in`, event names), so the editor rewrites all of them in one step instead of orphaning them.
  Every function here is pure. An expression that cannot be tokenised is left as it is: checkRules already reports it as an error.
*/
import {tokenize, ExprError, WORD_FUNCTIONS} from "../../game/expr.js";
import {readAction, serializeAction} from "./actions.js";

const NOT_A_USE = "\u0001";  // a name no rule can contain: renaming to it and comparing counts the rules that use a name

/**
 * Pure function. Where the end of a quoted string that starts at `start` is (just past its closing quote).
 * @example stringEnd('a == "x"', 5) // 8
 */
function stringEnd(text, start) {
  const quote = text[start];
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === quote) return i + 1;
  }
  return text.length;
}

/**
 * Pure function. Every name and string of an expression with its position and its role:
 * "variable" (a value looked up in the scope), "word" (a bare part, mode or group name inside lit/active/drops), "call" (a function name),
 * "literal" (true/false) or "string". Returns null when the text cannot be tokenised.
 * @param {string} text
 * @returns {{role: string, name: string, start: number, end: number, index: number, fn?: string}[]|null}
 * @example exprSpans("bumps >= 3 && active(fever)").map(s => s.role + ":" + s.name) // ["variable:bumps", "call:active", "word:fever"]
 * @example exprSpans("n + lit(a1)").map(s => s.role) // ["variable", "call", "word"]
 */
export function exprSpans(text) {
  let tokens;
  try { tokens = tokenize(text); } catch (error) { if (!(error instanceof ExprError)) throw error; return null; }
  const spans = [], calls = [];
  tokens.forEach((token, index) => {
    const start = token.at + /^\s*/.exec(text.slice(token.at))[0].length;
    const prev = tokens[index - 1], next = tokens[index + 1];
    const isOp = (t, ...values) => t?.kind === "op" && values.includes(t.value);
    if (isOp(token, "(")) { calls.push(prev?.kind === "name" ? prev.value : null); return; }
    if (isOp(token, ")")) { calls.pop(); return; }
    if (token.kind === "str") { spans.push({role: "string", name: token.value, start, end: stringEnd(text, start), index}); return; }
    if (token.kind !== "name") return;
    const end = start + token.value.length;
    if (isOp(next, "(")) spans.push({role: "call", name: token.value, start, end, index});
    else if (token.value === "true" || token.value === "false") spans.push({role: "literal", name: token.value, start, end, index});
    else {
      const fn = calls.at(-1);
      const bare = fn && WORD_FUNCTIONS.has(fn) && isOp(prev, "(", ",") && isOp(next, ")", ",");
      spans.push({role: bare ? "word" : "variable", name: token.value, start, end, index, ...(bare ? {fn} : {})});
    }
  });
  return spans;
}

/**
 * Pure function. Applies replacements (start, end, text) to a string; they must not overlap.
 * @example replaceRanges("a + b", [{start: 0, end: 1, text: "x"}, {start: 4, end: 5, text: "y"}]) // "x + y"
 */
function replaceRanges(text, ranges) {
  return [...ranges].sort((a, b) => b.start - a.start).reduce((out, r) => out.slice(0, r.start) + r.text + out.slice(r.end), text);
}

/**
 * Pure function. Renames a variable in an expression. Part names inside lit(...), active(...) and drops(...) and strings are not variables.
 * @example renameVariableInExpr("bumps >= 10 && lit(bumps)", "bumps", "hits") // "hits >= 10 && lit(bumps)"
 * @example renameVariableInExpr('"bumps" + bumps', "bumps", "n") // '"bumps" + n'
 */
export function renameVariableInExpr(text, from, to) {
  const spans = exprSpans(text);
  if (!spans) return text;
  return replaceRanges(text, spans.filter(s => s.role === "variable" && s.name === from).map(s => ({start: s.start, end: s.end, text: to})));
}

/**
 * Pure function. Renames a mode in an expression: active(from), and "from" compared with the built-in `mode` (mode == "from").
 * @example renameModeInExpr("active(fever) && bumps > 2", "fever", "frenzy") // "active(frenzy) && bumps > 2"
 * @example renameModeInExpr('mode == "fever"', "fever", "frenzy") // 'mode == "frenzy"'
 */
export function renameModeInExpr(text, from, to) {
  const spans = exprSpans(text);
  if (!spans) return text;
  const byIndex = new Map(spans.map(s => [s.index, s]));
  const isModeName = span => span?.role === "variable" && span.name === "mode";
  const tokens = tokenize(text);
  const isCompare = index => tokens[index]?.kind === "op" && ["==", "!="].includes(tokens[index].value);
  const ranges = spans.flatMap(s => {
    if (s.role === "word" && s.fn === "active" && s.name === from) return [{start: s.start, end: s.end, text: to}];
    const compared = s.role === "string" && s.name === from && ((isCompare(s.index - 1) && isModeName(byIndex.get(s.index - 2))) || (isCompare(s.index + 1) && isModeName(byIndex.get(s.index + 2))));
    return compared ? [{start: s.start + 1, end: s.end - 1, text: to}] : [];
  });
  return replaceRanges(text, ranges);
}

/**
 * Pure function. Rewrites one rule's text fields with a set of rewriters:
 * `expr(text)` for every expression, `args[kind](text)` for plain-word arguments of that kind, `mode(id)` for the rule's `in`, `on(pattern)` for its event.
 * Actions that change are written again in canonical form; the others keep their text.
 * @returns {object} a new rule
 * @example rewriteRule({on: "a", if: "x > 1", do: ["add x, 2"]}, {expr: t => t.replace("x", "y"), args: {var: t => (t === "x" ? "y" : t)}}) // {on: "a", if: "y > 1", do: ["add y, 2"]}
 */
export function rewriteRule(rule, rewrite) {
  const same = value => value;
  const rewriteLine = line => {
    const action = readAction(line);
    if (!action?.spec) return line;
    const args = action.args.map((text, i) => {
      const kind = action.spec.args[i]?.kind;
      return kind === "expr" ? (rewrite.expr ?? same)(text) : (rewrite.args?.[kind] ?? same)(text);
    });
    return args.every((text, i) => text === action.args[i]) ? line : serializeAction(action.verb, args);
  };
  const out = {...rule, on: (rewrite.on ?? same)(rule.on), do: rule.do.map(rewriteLine)};
  if (rule.if !== undefined) out.if = (rewrite.expr ?? same)(rule.if);
  if (rule.mode !== undefined) out.mode = (rewrite.mode ?? same)(rule.mode);
  return out;
}

/**
 * Pure function. A copy of an object with one key renamed, at the same position.
 * @example renameKey({a: 1, b: 2, c: 3}, "b", "x") // {a: 1, x: 2, c: 3}
 */
export function renameKey(object, from, to) {
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [key === from ? to : key, value]));
}

/**
 * Pure function. The rules object with a variable renamed everywhere it is used: the declaration (game or ball variables),
 * `if` expressions, expression arguments and the variable argument of set/add. The input is not changed.
 * @param {object} rules  {vars, ballVars, modes, rules}
 * @param {string} from
 * @param {string} to
 * @returns {object}
 * @example renameVariable({vars: {bumps: 0}, ballVars: {}, modes: [], rules: [{on: "x", if: "bumps > 1", do: ["add bumps, 1"]}]}, "bumps", "hits").rules[0] // {on: "x", if: "hits > 1", do: ["add hits, 1"]}
 */
export function renameVariable(rules, from, to) {
  const rewrite = {expr: text => renameVariableInExpr(text, from, to), args: {var: text => (text === from ? to : text)}};
  return {...rules, vars: renameKey(rules.vars ?? {}, from, to), ballVars: renameKey(rules.ballVars ?? {}, from, to), rules: rules.rules.map(rule => rewriteRule(rule, rewrite))};
}

/**
 * Pure function. The rules object with a mode id renamed everywhere: the mode itself, a rule's `in`, start/end mode actions,
 * the events mode:ID:start and mode:ID:end, active(ID) and mode == "ID" in expressions.
 * @example renameMode({modes: [{id: "fever", title: "F", seconds: 5}], rules: [{on: "mode:fever:start", mode: "fever", do: ["mood mode"]}]}, "fever", "frenzy").rules[0] // {on: "mode:frenzy:start", mode: "frenzy", do: ["mood mode"]}
 */
export function renameMode(rules, from, to) {
  const rewrite = {
    expr: text => renameModeInExpr(text, from, to),
    args: {mode: text => (text === from ? to : text)},
    mode: id => (id === from ? to : id),
    on: pattern => pattern.replace(new RegExp(`^mode:${from}:(start|end)$`), `mode:${to}:$1`),
  };
  return {...rules, modes: (rules.modes ?? []).map(mode => (mode.id === from ? {...mode, id: to} : mode)), rules: rules.rules.map(rule => rewriteRule(rule, rewrite))};
}

/**
 * Pure function. How many rules use a variable (in `if`, expressions or set/add).
 * @example variableUses({vars: {n: 0}, rules: [{on: "x", do: ["add n, 1"]}, {on: "y", do: ["score 1"]}]}, "n") // 1
 */
export function variableUses(rules, name) {
  const renamed = renameVariable(rules, name, NOT_A_USE).rules;
  return rules.rules.filter((rule, i) => JSON.stringify(rule) !== JSON.stringify(renamed[i])).length;
}

/**
 * Pure function. How many rules use a mode id (in `in`, mode actions, mode events or expressions).
 * @example modeUses({modes: [{id: "m"}], rules: [{on: "mode:m:start", do: []}, {on: "y", do: ["score 1"]}]}, "m") // 1
 */
export function modeUses(rules, id) {
  const renamed = renameMode(rules, id, NOT_A_USE).rules;
  return rules.rules.filter((rule, i) => JSON.stringify(rule) !== JSON.stringify(renamed[i])).length;
}
