/**
 * Editor completion for sketches: core API, bundled library members, #include headers, keywords, snippets and
 * words already in the file.
 */
import {snippetCompletion} from "@codemirror/autocomplete";
import {CORE_API} from "../libs/coreApi.js";
import {REGISTRY} from "../libs/registry.js";

const KEYWORDS = [
  "if", "else", "for", "while", "do", "switch", "case", "default", "break", "continue", "return", "const", "static",
  "volatile", "unsigned", "signed", "void", "char", "short", "struct", "enum", "typedef", "class", "public", "private",
  "sizeof", "bool", "auto", "nullptr", "#include", "#define", "#ifdef", "#ifndef", "#endif", "#pragma",
];
const SNIPPETS = [
  snippetCompletion("for (int ${i} = 0; ${i} < ${count}; ${i}++) {\n\t${}\n}", {label: "for loop", detail: "snippet", type: "keyword", boost: -1}),
  snippetCompletion("if (${condition}) {\n\t${}\n}", {label: "if block", detail: "snippet", type: "keyword", boost: -1}),
  snippetCompletion("while (${condition}) {\n\t${}\n}", {label: "while loop", detail: "snippet", type: "keyword", boost: -1}),
  snippetCompletion("void ${name}() {\n\t${}\n}", {label: "void function", detail: "snippet", type: "keyword", boost: -1}),
];
const WORD = /[A-Za-z_]\w*/g;
const MEMBER_BEFORE_CURSOR = /([A-Za-z_]\w*)\.(\w*)$/;
const INCLUDE_BEFORE_CURSOR = /#include\s*[<"]([\w./]*)$/;
const WORD_BEFORE_CURSOR = /#?\w*$/;
/** A document word is offered only when it has at least this many letters: short ones (i, x) are noise. */
const MIN_DOCUMENT_WORD = 3;

/**
 * Pure function. Turns an API entry into an editor completion.
 *
 * @param {{name:string, kind?:string, signature:string, doc:string}} api
 * @param {string} label - text inserted
 * @returns {{label:string, type:string, detail:string, info:string, boost:number}}
 *
 * @example toCompletion({name: "delay", kind: "function", signature: "void delay(unsigned long ms)", doc: "Pauses."}, "delay") // {label: "delay", type: "function", ...}
 */
export const toCompletion = (api, label) => ({
  label, type: api.kind ?? "function", detail: api.signature, info: api.doc, boost: api.kind === "function" ? 1 : 0,
});

const LIBRARY_BY_ID = new Map(REGISTRY.map(lib => [lib.id, lib]));
const CORE_TOP_LEVEL = CORE_API.filter(api => !api.name.includes(".")).map(api => toCompletion(api, api.name));
const CORE_MEMBERS = Map.groupBy(CORE_API.filter(api => api.name.includes(".")), api => api.name.split(".")[0]);
const LIBRARY_TYPES = REGISTRY.map(lib => ({label: lib.id, type: "class", detail: lib.name, info: lib.description, boost: 0}));
const HEADERS = REGISTRY.flatMap(lib => lib.headers.map(header => ({label: header, type: "text", detail: lib.name, info: lib.description})));

/**
 * Pure function. Names of the variables declared with a library type, mapped to that library id.
 *
 * @param {string} text - the whole sketch
 * @returns {Map<string, string>} variable name to library id
 *
 * @example libraryVariables("Servo arm;\nLiquidCrystal lcd(12, 11, 5, 4, 3, 2);") // Map {"arm" => "Servo", "lcd" => "LiquidCrystal"}
 */
export function libraryVariables(text) {
  const found = new Map();
  for (const lib of REGISTRY) {
    for (const match of text.matchAll(new RegExp(`\\b${lib.id}\\s+(\\w+)`, "g"))) found.set(match[1], lib.id);
  }
  return found;
}

/**
 * Pure function. Member completions of an object name (a core object such as Serial, a library object such as Wire,
 * or a variable declared with a library type).
 *
 * @param {string} owner - the text before the dot
 * @param {string} text - the whole sketch, to find declarations
 * @returns {object[]} completions, empty when the owner is unknown
 *
 * @example memberCompletions("Serial", "").map(c => c.label).includes("begin") // true
 * @example memberCompletions("arm", "Servo arm;").map(c => c.label).includes("attach") // true
 */
export function memberCompletions(owner, text) {
  const library = LIBRARY_BY_ID.get(libraryVariables(text).get(owner) ?? owner);
  if (library) return library.api.map(api => toCompletion({...api, kind: "function"}, api.name));
  return (CORE_MEMBERS.get(owner) ?? []).map(api => toCompletion(api, api.name.split(".")[1]));
}

/**
 * Pure function. Words of the sketch that are not in a list of known labels.
 *
 * @param {string} text
 * @param {Set<string>} known
 * @returns {{label:string, type:string}[]}
 *
 * @example documentWords("int ledPin = 3; ledPin++;", new Set(["int"])).map(c => c.label) // ["ledPin"]
 */
export function documentWords(text, known) {
  const words = new Set(text.match(WORD));
  return [...words].filter(word => word.length >= MIN_DOCUMENT_WORD && !known.has(word)).map(label => ({label, type: "variable"}));
}

const KNOWN_LABELS = new Set([...CORE_TOP_LEVEL.map(c => c.label), ...LIBRARY_TYPES.map(c => c.label), ...KEYWORDS]);
const KEYWORD_COMPLETIONS = KEYWORDS.map(label => ({label, type: "keyword"}));

/**
 * Query. CodeMirror completion source for the sketch editor. Reads the editor state only.
 *
 * @param {import("@codemirror/autocomplete").CompletionContext} context
 * @returns {import("@codemirror/autocomplete").CompletionResult | null}
 */
export function sketchCompletions(context) {
  const line = context.state.doc.lineAt(context.pos);
  const before = line.text.slice(0, context.pos - line.from);
  const text = context.state.doc.toString();

  const include = before.match(INCLUDE_BEFORE_CURSOR);
  if (include) return {from: context.pos - include[1].length, options: HEADERS, validFor: /^[\w./]*$/};

  const member = before.match(MEMBER_BEFORE_CURSOR);
  if (member) {
    const options = memberCompletions(member[1], text);
    return options.length ? {from: context.pos - member[2].length, options, validFor: /^\w*$/} : null;
  }

  const word = context.matchBefore(WORD_BEFORE_CURSOR);
  if (!word || (word.from === word.to && !context.explicit)) return null;
  const options = [...CORE_TOP_LEVEL, ...LIBRARY_TYPES, ...KEYWORD_COMPLETIONS, ...SNIPPETS, ...documentWords(text.slice(0, word.from) + text.slice(word.to), KNOWN_LABELS)];
  return {from: word.from, options, validFor: /^#?\w*$/};
}
