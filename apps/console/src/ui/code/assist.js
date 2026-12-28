// Typing help for FLOE-8 Lua: completion (API, keywords, Lua libraries, the cart's own names), hover help on a name,
// and a signature hint while typing a call's arguments.
import {snippetCompletion} from "@codemirror/autocomplete";
import {hoverTooltip, showTooltip} from "@codemirror/view";
import {StateField} from "@codemirror/state";
import {API} from "../../machine/api.js";
import {LUA_KEYWORDS, LUA_LIBRARIES, LUA_BASE} from "./lua.js";
import {API_BY_NAME, argList, snippetFor, apiDocElement, cartDocElement} from "./docs.js";

/** Block snippets offered with the keywords that start them. */
const KEYWORD_SNIPPETS = [
  {label: "if", template: "if ${cond} then\n\t${}\nend", detail: "if … then … end"},
  {label: "elseif", template: "elseif ${cond} then\n\t${}", detail: "elseif … then"},
  {label: "for", template: "for ${i} = ${1}, ${n} do\n\t${}\nend", detail: "for i = 1, n do … end"},
  {label: "for", template: "for ${k}, ${v} in pairs(${t}) do\n\t${}\nend", detail: "for k, v in pairs(t)"},
  {label: "for", template: "for ${i}, ${v} in ipairs(${t}) do\n\t${}\nend", detail: "for i, v in ipairs(t)"},
  {label: "while", template: "while ${cond} do\n\t${}\nend", detail: "while … do … end"},
  {label: "repeat", template: "repeat\n\t${}\nuntil ${cond}", detail: "repeat … until"},
  {label: "function", template: "function ${name}(${})\n\t\nend", detail: "function … end"},
  {label: "local function", template: "local function ${name}(${})\n\t\nend", detail: "local function … end"},
];

/**
 * Pure function. The cart's own top-level names: functions (with parameters and line) and assigned globals.
 *
 * @param {string} code - The cart's Lua code
 * @returns {{functions: {name: string, params: string, line: number}[], variables: string[]}}
 *
 * @example cartSymbols("function jump(h)\n  vy = -h\nend\nscore = 0").functions[0] // {name: "jump", params: "h", line: 1}
 * @example cartSymbols("x, y = 1, 2\nlocal speed = 3").variables // ["x", "y", "speed"]
 */
export function cartSymbols(code) {
  const functions = [], variables = new Set();
  code.split("\n").forEach((text, index) => {
    const fn = /^\s*(?:local\s+)?function\s+([A-Za-z_][\w.:]*)\s*\(([^)]*)\)/.exec(text);
    if (fn) { functions.push({name: fn[1], params: fn[2].trim(), line: index + 1}); return; }
    const assign = /^\s*(?:local\s+)?([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*=(?!=)/.exec(text);
    if (assign) for (const name of assign[1].split(",")) variables.add(name.trim());
  });
  const functionNames = new Set(functions.map(fn => fn.name));
  return {functions, variables: [...variables].filter(name => !functionNames.has(name) && !LUA_KEYWORDS.includes(name))};
}

let symbolCache = {code: null, symbols: null};
/** Near-pure function (memoises the last result). cartSymbols of the editor's document. */
function symbolsOf(state) {
  const code = state.doc.toString();
  if (symbolCache.code !== code) symbolCache = {code, symbols: cartSymbols(code)};
  return symbolCache.symbols;
}

const apiOptions = API.map(entry => snippetCompletion(snippetFor(entry), {
  label: entry.name, type: entry.callback ? "callback" : "function", detail: entry.callback ? "callback" : `(${entry.args})`,
  info: () => apiDocElement(entry), boost: 2,
}));
const keywordOptions = [
  ...LUA_KEYWORDS.map(word => ({label: word, type: "keyword", detail: "keyword", boost: -1})),
  ...["true", "false", "nil"].map(word => ({label: word, type: "constant", detail: "value", boost: -1})),
  ...KEYWORD_SNIPPETS.map(({label, template, detail}) => snippetCompletion(template, {label, type: "keyword", detail, boost: -2})),
];
const libraryOptions = [
  ...Object.keys(LUA_LIBRARIES).map(name => ({label: name, type: "namespace", detail: "Lua library", boost: -3})),
  ...LUA_BASE.map(name => ({label: name, type: "function", detail: "Lua", boost: -3})),
];

/**
 * Query (reads the editor state). Completion source: after "lib." the library's members; otherwise the API, the cart's
 * own functions and globals, keywords and snippets, and the Lua libraries. Not inside strings or comments.
 */
export function floeCompletions(context) {
  const member = context.matchBefore(/\b([A-Za-z_]\w*)\.(\w*)$/);
  if (member) {
    const [, library] = /^(\w+)\./.exec(member.text);
    if (!(library in LUA_LIBRARIES)) return null;
    return {from: member.from + library.length + 1, options: LUA_LIBRARIES[library].map(name => ({label: name, type: "function", detail: library})), validFor: /^\w*$/};
  }
  const word = context.matchBefore(/[A-Za-z_]\w*$/);
  if (!word && !context.explicit) return null;
  const before = context.state.sliceDoc(context.state.doc.lineAt(context.pos).from, context.pos);
  if (/--/.test(before.replace(/"[^"]*"|'[^']*'/g, "")) || /^[^"']*(["'])(?:(?!\1).)*$/.test(before)) return null;  // in a comment or an open string
  const {functions, variables} = symbolsOf(context.state);
  const typed = word?.text ?? "";
  const own = [
    ...functions.filter(fn => fn.name !== typed).map(fn => snippetCompletion(`${fn.name}(${fn.params ? fn.params.split(",").map(param => `\${${param.trim()}}`).join(", ") : "${}"})`,
      {label: fn.name, type: "method", detail: `(${fn.params}) · line ${fn.line}`, boost: 1})),
    ...variables.filter(name => name !== typed).map(name => ({label: name, type: "variable", detail: "global", boost: 0})),
  ];
  return {from: word ? word.from : context.pos, options: [...apiOptions, ...own, ...keywordOptions, ...libraryOptions], validFor: /^\w*$/};
}

/** Hover help: an API name shows its signature, help and example; a cart function its parameters and line. */
export const floeHover = hoverTooltip((view, pos) => {
  const range = view.state.wordAt(pos);
  if (!range) return null;
  const name = view.state.sliceDoc(range.from, range.to);
  if (view.state.sliceDoc(range.from - 1, range.from) === ".") return null;  // a field (obj.rect), not the API function
  const entry = API_BY_NAME.get(name);
  const own = !entry && symbolsOf(view.state).functions.find(fn => fn.name === name);
  if (!entry && !own) return null;
  return {pos: range.from, end: range.to, above: true, create: () => ({dom: entry ? apiDocElement(entry) : cartDocElement(own)})};
});

/**
 * Pure function. The innermost call whose argument list the cursor is in, on the cursor's line: the called name and the
 * index of the argument being typed. Strings and comments are skipped. Calls spanning lines are not followed.
 *
 * @param {string} before - The line's text up to the cursor
 * @returns {{name: string, arg: number}|null}
 *
 * @example openCall("  rectf(10, y, ") // {name: "rectf", arg: 2}
 * @example openCall("spr(1, flr(x") // {name: "flr", arg: 0}
 * @example openCall("cls(1)") // null
 * @example openCall('text("a, b", ') // {name: "text", arg: 1}
 */
export function openCall(before) {
  const stack = [];
  for (let i = 0; i < before.length; i++) {
    const ch = before[i];
    if (ch === "-" && before[i + 1] === "-") break;
    if (ch === "\"" || ch === "'") { const end = before.indexOf(ch, i + 1); if (end < 0) return null; i = end; continue; }
    if (ch === "(" || ch === "{" || ch === "[") stack.push({at: i, ch, arg: 0});
    else if (ch === ")" || ch === "}" || ch === "]") stack.pop();
    else if (ch === "," && stack.length) stack.at(-1).arg++;
  }
  const open = stack.at(-1);
  if (!open || open.ch !== "(") return null;
  const name = /([A-Za-z_]\w*)\s*$/.exec(before.slice(0, open.at));
  return name ? {name: name[1], arg: open.arg} : null;
}

/** Query (reads the editor state). The signature hint tooltip for the cursor's position, or null. */
function signatureTooltip(state) {
  const range = state.selection.main;
  const line = state.doc.lineAt(range.head);
  const call = openCall(state.sliceDoc(line.from, range.head));
  if (!call) return null;
  const entry = API_BY_NAME.get(call.name);
  const own = !entry && symbolsOf(state).functions.find(fn => fn.name === call.name);
  if (!entry && !own) return null;
  if (entry && !argList(entry).length) return null;  // nothing to hint for a call with no arguments
  return {pos: range.head, above: true, strictSide: true, create: () => {
    const dom = entry ? apiDocElement(entry, Math.min(call.arg, argList(entry).length - 1)) : cartDocElement(own, call.arg);
    return {dom, mount() { dom.parentElement?.classList.add("floe-signature"); }};
  }};
}

/** The signature hint: while the cursor is in an API call's arguments, its signature shows above with the argument marked. */
export const floeSignature = StateField.define({
  create: signatureTooltip,
  update(value, transaction) { return transaction.docChanged || transaction.selection ? signatureTooltip(transaction.state) : value; },
  provide: field => showTooltip.from(field),
});

