// Lua 5.3 for CodeMirror, tuned for FLOE-8 carts: a stream tokenizer (based on @codemirror/legacy-modes' Lua mode, which
// reads "x-1" and "a.b" as one name and has no operators) that tells the machine's API names, function definitions and
// calls, Lua library names, booleans, nil, numbers (hex too) and operators apart, plus indentation and comment tokens.
import {StreamLanguage} from "@codemirror/language";
import {API} from "../../machine/api.js";

/** Lua 5.3 keywords (true, false and nil are tokenized as atoms). */
export const LUA_KEYWORDS = ["and", "break", "do", "else", "elseif", "end", "for", "function", "goto", "if", "in", "local", "not", "or", "repeat", "return", "then", "until", "while"];
/** The Lua libraries a cart can use (README "Language"), with their members, for highlighting and completion. */
export const LUA_LIBRARIES = {
  string: ["byte", "char", "find", "format", "gmatch", "gsub", "len", "lower", "match", "rep", "reverse", "sub", "upper", "pack", "unpack", "packsize"],
  table: ["concat", "insert", "move", "pack", "remove", "sort", "unpack"],
  math: ["abs", "acos", "asin", "atan", "ceil", "cos", "deg", "exp", "floor", "fmod", "huge", "log", "max", "maxinteger", "min", "mininteger", "modf", "pi", "rad", "random", "randomseed", "sin", "sqrt", "tan", "tointeger", "type", "ult"],
  utf8: ["char", "charpattern", "codepoint", "codes", "len", "offset"],
  coroutine: ["create", "isyieldable", "resume", "running", "status", "wrap", "yield"],
};
/** Lua base functions available to a cart. */
export const LUA_BASE = ["assert", "error", "getmetatable", "ipairs", "next", "pairs", "pcall", "print", "rawequal", "rawget", "rawlen", "rawset", "select", "setmetatable", "tonumber", "tostring", "type", "xpcall", "_G", "_VERSION"];

const API_NAMES = new Set(API.map(entry => entry.name));
const KEYWORDS = new Set(LUA_KEYWORDS);
const BASE = new Set(LUA_BASE);
const INDENT_WORDS = new Set(["function", "do", "then", "repeat"]);  // open a block ("then" for if/elseif; "else" closes and reopens)
const DEDENT_WORDS = new Set(["end", "until", "elseif"]);  // "elseif" closes the branch its "then" reopens; "else" closes and reopens, so it counts neither way
const DEDENT_START = /^\s*(end|until|else|elseif|\)|\}|\])/;  // a line starting with these sits one level out

/**
 * Pure function. Classifies a Lua name for highlighting.
 *
 * @param {string} word - The name
 * @param {string} next - The rest of the line after it
 * @param {string|null} previous - The previous significant token's text ("function", ".", ...)
 * @returns {string} a CodeMirror token name (lezer highlight tags)
 *
 * @example nameStyle("rectf", "(0, 0, 8, 8, 1)", null) // "variableName.standard"
 * @example nameStyle("jump", "()", "function") // "variableName.definition"
 * @example nameStyle("math", ".floor(x)", null) // "namespace"
 * @example nameStyle("score", " = 0", null) // "variableName"
 */
export function nameStyle(word, next, previous) {
  if (KEYWORDS.has(word)) return "keyword";
  if (word === "true" || word === "false") return "bool";
  if (word === "nil") return "null";
  if (previous === "function") return "variableName.definition";
  if (previous === "." || previous === ":") return /^\s*\(/.test(next) ? "propertyName.function" : "propertyName";
  if (API_NAMES.has(word)) return "variableName.standard";
  if (word in LUA_LIBRARIES || word === "self") return "namespace";
  if (BASE.has(word)) return "variableName.standard";
  if (/^\s*[({"']/.test(next)) return "variableName.function";
  return "variableName";
}

/** Near-pure function (advances the stream). Reads the level of a long bracket "[==[" after its first "[". */
function bracketLevel(stream) {
  let level = 0;
  while (stream.eat("=")) level++;
  stream.eat("[");
  return level;
}

/** Pure function. A tokenizer for the inside of a long string or comment of a given level. @example longBracket(1, "comment") // reads up to "]=]", returns "comment" */
function longBracket(level, style) {
  const close = "]" + "=".repeat(level) + "]";
  return (stream, state) => {
    const at = stream.string.indexOf(close, stream.pos);
    if (at < 0) stream.skipToEnd();
    else { stream.pos = at + close.length; state.inside = null; }
    return style;
  };
}

/** Pure function. A tokenizer for the rest of a quoted string. @example quoted("\"") // reads up to the closing quote (escapes skipped), returns "string" */
function quoted(quote) {
  return (stream, state) => {
    let escaped = false, ch;
    while ((ch = stream.next()) != null) {
      if (ch === quote && !escaped) { state.inside = null; return "string"; }
      escaped = !escaped && ch === "\\";
    }
    if (!escaped) state.inside = null;  // an unclosed string ends with its line (a "\" at the end continues it)
    return "string";
  };
}

/** Near-pure function (advances the stream and the tokenizer state). Reads one token. */
function token(stream, state) {
  if (state.inside) return state.inside(stream, state);
  if (stream.eatSpace()) return null;
  const ch = stream.next();
  if (ch === "-" && stream.eat("-")) {
    if (stream.match(/^\[=*\[/, false)) { stream.next(); state.inside = longBracket(bracketLevel(stream), "comment"); return state.inside(stream, state); }
    stream.skipToEnd();
    return "comment";
  }
  if (ch === "\"" || ch === "'") { state.inside = quoted(ch); return state.inside(stream, state); }
  if (ch === "[" && /[[=]/.test(stream.peek() ?? "")) { state.inside = longBracket(bracketLevel(stream), "string"); return state.inside(stream, state); }
  if (/\d/.test(ch) || (ch === "." && /\d/.test(stream.peek() ?? ""))) {
    if (ch === "0" && stream.eat(/[xX]/)) stream.eatWhile(/[\da-fA-F.]/);
    else { stream.eatWhile(/[\d.]/); if (stream.eat(/[eE]/)) { stream.eat(/[+-]/); stream.eatWhile(/\d/); } }
    state.previous = "number";
    return "number";
  }
  if (/[A-Za-z_]/.test(ch)) {
    stream.eatWhile(/\w/);
    const word = stream.current();
    const style = nameStyle(word, stream.string.slice(stream.pos), state.previous);
    if (INDENT_WORDS.has(word)) state.depth++;
    else if (DEDENT_WORDS.has(word)) state.depth--;
    state.previous = word;
    return style;
  }
  if ("({[".includes(ch)) { state.depth++; state.previous = ch; return ch === "(" ? "paren" : ch === "{" ? "brace" : "squareBracket"; }
  if (")}]".includes(ch)) { state.depth--; state.previous = ch; return ch === ")" ? "paren" : ch === "}" ? "brace" : "squareBracket"; }
  if (ch === "." && stream.eat(".")) { stream.eat("."); state.previous = ".."; return "operator"; }
  if (ch === "." || ch === ":") { if (ch === ":") stream.eat(":"); state.previous = ch; return "punctuation"; }
  if (ch === "," || ch === ";") { state.previous = ch; return "punctuation"; }
  stream.eatWhile(/[=<>~/*+\-%^#&|]/);
  state.previous = stream.current();
  return "operator";
}

/** The FLOE-8 Lua language for CodeMirror. Indentation follows block depth; "--" comments (Ctrl+/ toggles them). */
export const floeLua = StreamLanguage.define({
  name: "lua",
  startState: () => ({depth: 0, inside: null, previous: null}),
  copyState: state => ({...state}),
  token,
  indent(state, textAfter, context) {
    if (state.inside) return null;  // inside a long string: keep the line as typed
    return Math.max(0, context.unit * (state.depth - (DEDENT_START.test(textAfter) ? 1 : 0)));
  },
  languageData: {
    indentOnInput: /^\s*(end|until|else|elseif|\)|\}|\])$/,
    commentTokens: {line: "--", block: {open: "--[[", close: "]]"}},
    closeBrackets: {brackets: ["(", "[", "{", "\"", "'"]},
  },
});
