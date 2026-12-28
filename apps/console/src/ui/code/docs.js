// API documentation helpers shared by completion, hover help, the signature hint and the API help pane.
import {highlightCode} from "@lezer/highlight";
import {API, signature} from "../../machine/api.js";
import {floeLua} from "./lua.js";
import {floeHighlight} from "./theme.js";

/** API entries by name. */
export const API_BY_NAME = new Map(API.map(entry => [entry.name, entry]));

/**
 * Pure function. The arguments of an API entry's first call form, one string each ("[c]" marks an optional one).
 *
 * @param {{args: string}} entry
 * @returns {string[]}
 *
 * @example argList({args: "x, y, [c]"}) // ["x", "y", "[c]"]
 * @example argList({args: "n, bit, value | n, flags"}) // ["n", "bit", "value"]
 * @example argList({args: ""}) // []
 */
export function argList(entry) {
  const first = entry.args.split("|")[0].trim();
  return first ? first.split(",").map(arg => arg.trim()) : [];
}

/**
 * Pure function. A completion snippet for an API call: required arguments become fields to fill (Tab moves between
 * them), optional ones are left out; a callback becomes its whole function definition.
 *
 * @param {{name: string, args: string, callback?: boolean}} entry
 * @returns {string} @codemirror/autocomplete snippet template
 *
 * @example snippetFor({name: "rect", args: "x, y, w, h, c"}) // "rect(${x}, ${y}, ${w}, ${h}, ${c})"
 * @example snippetFor({name: "cls", args: "[c]"}) // "cls(${})"
 * @example snippetFor({name: "draw", args: "", callback: true}) // "function draw()\n\t${}\nend"
 */
export function snippetFor(entry) {
  if (entry.callback) return `function ${entry.name}()\n\t\${}\nend`;
  const required = argList(entry).filter(arg => !arg.startsWith("[") && arg !== "...");
  return `${entry.name}(${required.length ? required.map(arg => `\${${arg}}`).join(", ") : "${}"})`;
}

/**
 * Pure function. Lua source split into lines of highlighted pieces, with the editor's syntax classes.
 *
 * @param {string} text - Lua code
 * @returns {{text: string, cls: string}[][]} one array of pieces per line
 *
 * @example highlightLua("x = 1").flat().map(piece => piece.text).join("") // "x = 1"
 * @example highlightLua("a\nb").length // 2
 */
export function highlightLua(text) {
  const lines = [[]];
  const tree = floeLua.parser.parse(text);
  highlightCode(text, tree, floeHighlight, (piece, cls) => lines.at(-1).push({text: piece, cls}), () => lines.push([]));
  return lines;
}

/** Command (builds DOM). Appends highlighted Lua code to an element. */
function appendCode(parent, text) {
  highlightLua(text).forEach((line, index) => {
    if (index) parent.append("\n");
    for (const piece of line) parent.append(piece.cls ? Object.assign(document.createElement("span"), {className: piece.cls, textContent: piece.text}) : piece.text);
  });
}

/**
 * Query (builds DOM). The help card of an API entry for an editor tooltip: signature (the active argument marked), help
 * and example.
 *
 * @param {object} entry - API entry
 * @param {number} [activeArg] - Index of the argument being typed, or -1
 * @returns {HTMLElement}
 */
export function apiDocElement(entry, activeArg = -1) {
  const card = Object.assign(document.createElement("div"), {className: "floe-doc"});
  const sig = Object.assign(document.createElement("div"), {className: "floe-doc-sig"});
  if (activeArg < 0) sig.textContent = signature(entry);
  else {
    const args = argList(entry);
    sig.append(entry.name + "(");
    args.forEach((arg, index) => {
      if (index) sig.append(", ");
      sig.append(index === activeArg ? Object.assign(document.createElement("b"), {textContent: arg}) : arg);
    });
    sig.append(")" + (entry.returns ? " → " + entry.returns : ""));
  }
  const help = Object.assign(document.createElement("div"), {className: "floe-doc-help", textContent: entry.help});
  card.append(sig, help);
  if (entry.example && activeArg < 0) {
    const example = Object.assign(document.createElement("pre"), {className: "floe-doc-example"});
    appendCode(example, entry.example);
    card.append(example);
  }
  return card;
}

/**
 * Query (builds DOM). The help card of one of the cart's own functions.
 *
 * @param {{name: string, params: string, line: number}} symbol
 * @param {number} [activeArg]
 * @returns {HTMLElement}
 */
export function cartDocElement(symbol, activeArg = -1) {
  const card = Object.assign(document.createElement("div"), {className: "floe-doc"});
  const sig = Object.assign(document.createElement("div"), {className: "floe-doc-sig"});
  const params = symbol.params ? symbol.params.split(",").map(param => param.trim()) : [];
  sig.append(symbol.name + "(");
  params.forEach((param, index) => {
    if (index) sig.append(", ");
    sig.append(index === activeArg ? Object.assign(document.createElement("b"), {textContent: param}) : param);
  });
  sig.append(")");
  card.append(sig, Object.assign(document.createElement("div"), {className: "floe-doc-help", textContent: `Your function, line ${symbol.line}.`}));
  return card;
}
