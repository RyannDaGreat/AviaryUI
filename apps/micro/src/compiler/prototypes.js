/**
 * Function prototype generation for the merged sketch unit, like the real IDE does, so a function may be called
 * before it is defined. A tokenizer-based scanner finds top-level function definitions; prototypes are inserted
 * just before the first one, followed by a `#line` directive so reported line numbers do not shift.
 */
import { tokenize } from './cppTokens.js';

/** First words of statements that are never a plain function definition (templates are not prototyped). */
const NON_FUNCTION_STARTERS = new Set(['namespace', 'typedef', 'using', 'template', 'friend', 'static_assert']);
const TYPE_KEYWORDS = new Set(['class', 'struct', 'union', 'enum']);
/** Words that may precede `(` without being a function name; groups after `ATTRIBUTE_WORDS` are skipped. */
const NOT_A_NAME = new Set(['if', 'while', 'for', 'switch', 'sizeof', 'catch', 'return', 'decltype', 'alignas', 'alignof', 'typeof', '__typeof__', 'noexcept', 'throw', 'asm', '__asm__']);
const ATTRIBUTE_WORDS = new Set(['__attribute__', 'alignas', '__declspec']);
const NEVER_PROTOTYPED = new Set(['main']);
const LINE_DIRECTIVE = /^#\s*line\s+(\d+)(?:\s+"((?:[^"\\]|\\.)*)")?/;
const CONDITIONAL_OPEN = /^#\s*(if|ifdef|ifndef)\b/;
const CONDITIONAL_CLOSE = /^#\s*endif\b/;
const BODY_PLACEHOLDER = { kind: 'body', text: '{}', start: 0, end: 0, line: 0 };

/**
 * Pure function. Index of the token closing the bracket opened at `openIndex`.
 *
 * @param {{text:string}[]} tokens
 * @param {number} openIndex - index of a '(' or '{' token
 * @returns {number} index of the matching closer, or the last index when unbalanced
 *
 * @example matchingIndex(tokenize('f(a, (b))'), 1) // 8
 */
function matchingIndex(tokens, openIndex) {
  const open = tokens[openIndex].text;
  const close = open === '(' ? ')' : '}';
  let depth = 0;
  for (let i = openIndex; i < tokens.length; i++) {
    if (tokens[i].kind === 'preproc') continue;
    if (tokens[i].text === open) depth++;
    else if (tokens[i].text === close && --depth === 0) return i;
  }
  return tokens.length - 1;
}

/**
 * Pure function. Splits parameter tokens at top-level commas.
 *
 * @param {{text:string}[]} tokens - tokens between the parentheses
 * @returns {{text:string, start:number, end:number}[][]} one token list per parameter ([] for no parameters)
 *
 * @example splitParams(tokenize('int a, char b')).length // 2
 * @example splitParams(tokenize('void')).length // 0
 */
export function splitParams(tokens) {
  if (tokens.length === 0 || (tokens.length === 1 && tokens[0].text === 'void')) return [];
  const params = [[]];
  let depth = 0;
  for (const token of tokens) {
    if ('([{'.includes(token.text)) depth++;
    if (')]}'.includes(token.text)) depth--;
    if (token.text === ',' && depth === 0) params.push([]);
    else params[params.length - 1].push(token);
  }
  return params;
}

/**
 * Pure function. Finds the parameter list of a statement that looks like a function head.
 *
 * @param {{text:string, kind:string}[]} stmt - tokens of one top-level statement
 * @returns {{open:number, close:number}|null} indices of '(' and ')' of the function's parameter list
 *
 * @example functionParens(tokenize('static int add(int a, int b)')) // {open: 4, close: 9}
 */
function functionParens(stmt) {
  for (let i = 0; i < stmt.length; i++) {
    if (stmt[i].text === '=' ) return null;
    if (stmt[i].text !== '(') continue;
    const before = stmt[i - 1];
    const close = matchingIndex(stmt, i);
    if (before && ATTRIBUTE_WORDS.has(before.text)) {
      i = close;
    } else if (before && before.kind === 'ident' && !NOT_A_NAME.has(before.text)) {
      return { open: i, close };
    } else {
      return null;
    }
  }
  return null;
}

/**
 * Pure function. Decides whether a statement (ended by '{') is a free function definition and describes it.
 *
 * @param {{text:string, kind:string, start:number, end:number}[]} stmt
 * @returns {{name:string, tokens:object[], arity:number, defaults:{start:number, end:number}[], idents:Set<string>}|null}
 *
 * @example asFunction(tokenize('void blink(int pin = 13)')).name // 'blink'
 */
function asFunction(stmt) {
  if (stmt.length === 0 || NON_FUNCTION_STARTERS.has(stmt[0].text) || stmt.some((t) => t.text === 'operator')) return null;
  const parens = functionParens(stmt);
  if (!parens || parens.open < 2) return null; // a return type must precede the name: `ISR(vect) {` is a macro
  const { open, close } = parens;
  if (stmt[open - 2].text === '::') return null; // out-of-class member definition
  const trailing = stmt.slice(close + 1);
  if (trailing.some((t) => t.text === '=' || t.text === ',')) return null;
  const params = splitParams(stmt.slice(open + 1, close));
  const defaults = params.flatMap((param) => {
    const equals = param.findIndex((t) => t.text === '=');
    return equals < 0 ? [] : [{ start: param[equals].start, end: param[param.length - 1].end }];
  });
  const idents = new Set(stmt.filter((t) => t.kind === 'ident').map((t) => t.text));
  return { name: stmt[open - 1].text, tokens: stmt, arity: params.length, defaults, idents };
}

/**
 * Pure function. Name of the type a `class/struct/union/enum` head or `typedef`/`using` statement declares.
 *
 * @param {{text:string, kind:string}[]} stmt - statement tokens (for `{` bodies: the tokens before the brace)
 * @param {boolean} hasBody - true when called at the '{' of a class/struct/union/enum
 * @returns {string|null}
 *
 * @example declaredTypeName(tokenize('struct Point'), true) // 'Point'
 * @example declaredTypeName(tokenize('typedef unsigned char byte'), false) // 'byte'
 * @example declaredTypeName(tokenize('using Fn = void (*)(int)'), false) // 'Fn'
 */
export function declaredTypeName(stmt, hasBody) {
  const first = stmt[0]?.text;
  if (first === 'using') return stmt[1]?.kind === 'ident' ? stmt[1].text : null;
  const keywordAt = stmt.findIndex((t, i) => TYPE_KEYWORDS.has(t.text) && i <= 1);
  if (hasBody) {
    if (keywordAt < 0) return null;
    const named = stmt.slice(keywordAt + 1).find((t) => t.kind === 'ident' && t.text !== 'class' && t.text !== 'struct');
    return named ? named.text : null;
  }
  if (first === 'typedef') {
    const idents = stmt.filter((t) => t.kind === 'ident');
    const pointerAt = stmt.findIndex((t, i) => t.text === '(' && stmt[i + 1]?.text === '*');
    if (pointerAt >= 0) return stmt[pointerAt + 2]?.text ?? null;
    return idents.length ? idents[idents.length - 1].text : null;
  }
  return TYPE_KEYWORDS.has(first) && stmt.length === 2 && stmt[1].kind === 'ident' ? stmt[1].text : null;
}

/**
 * Pure function. True when a `{...}` block after this statement head is followed by more of the same statement
 * (a type body or initialiser that ends with ';'), false when the block ends the statement.
 *
 * @param {{text:string}[]} stmt - tokens before the '{'
 * @returns {boolean}
 *
 * @example continuesAfterBody(tokenize('struct Point')) // true
 * @example continuesAfterBody(tokenize('int a[] =')) // true
 * @example continuesAfterBody(tokenize('ISR(TIMER1_COMPA_vect)')) // false
 */
function continuesAfterBody(stmt) {
  const head = stmt.slice(0, 2).map((t) => t.text);
  return head.some((w) => TYPE_KEYWORDS.has(w) || w === 'typedef') || stmt.some((t) => t.text === '=');
}

/**
 * Pure function. Scans top-level code and collects function definitions, earlier declarations and type names.
 *
 * @param {object[]} tokens - from tokenize()
 * @returns {{functions:object[], declared:Set<string>, types:{name:string, start:number}[]}}
 *   `declared` holds `name/arity` keys of function declarations ending in ';'.
 *
 * @example scanTopLevel(tokenize('void a(); void a() {}')).functions.length // 1
 */
export function scanTopLevel(tokens) {
  const functions = [];
  const declared = new Set();
  const types = [];
  let stmt = [];
  let conditionalDepth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.kind === 'preproc') {
      if (CONDITIONAL_OPEN.test(token.text)) conditionalDepth++;
      else if (CONDITIONAL_CLOSE.test(token.text)) conditionalDepth--;
    } else if (token.text === ';') {
      const typeName = declaredTypeName(stmt, false);
      if (typeName) types.push({ name: typeName, start: stmt[0].start });
      const parens = stmt[0] && !NON_FUNCTION_STARTERS.has(stmt[0].text) ? functionParens(stmt) : null;
      if (parens) declared.add(`${stmt[parens.open - 1].text}/${splitParams(stmt.slice(parens.open + 1, parens.close)).length}`);
      stmt = [];
    } else if (token.text === '{') {
      const end = matchingIndex(tokens, i);
      const fn = asFunction(stmt);
      if (fn) {
        functions.push({ ...fn, inConditional: conditionalDepth > 0 });
        stmt = [];
      } else if (stmt[0] && (stmt[0].text === 'namespace' || stmt[0].text === 'extern')) {
        stmt = [];
      } else if (continuesAfterBody(stmt)) {
        const typeName = declaredTypeName(stmt, true);
        if (typeName) types.push({ name: typeName, start: stmt[0].start });
        stmt.push(BODY_PLACEHOLDER);
      } else {
        stmt = []; // a brace block that no ';' follows (member definition, ISR(...) macro): not our business
      }
      i = end;
    } else {
      stmt.push(token);
    }
  }
  return { functions, declared, types };
}

/**
 * Pure function. Prototype source line for a function ("void f ( int a = 1 ) ;").
 *
 * @param {{tokens:{text:string}[]}} fn
 * @returns {string}
 *
 * @example prototypeText({tokens: tokenize('static int add(int a, int b)')}) // 'static int add ( int a , int b ) ;'
 */
export function prototypeText(fn) {
  return `${fn.tokens.map((t) => t.text).join(' ')} ;`;
}

/**
 * Pure function. Replaces text in [start, end) with spaces (newlines kept) so offsets and lines do not move.
 *
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @returns {string}
 *
 * @example blankRange('f(int a = 5)', 6, 11) // 'f(int a     )'
 */
export function blankRange(text, start, end) {
  return text.slice(0, start) + text.slice(start, end).replace(/[^\n]/g, ' ') + text.slice(end);
}

/**
 * Pure function. The file and line a position in the merged text came from, following `#line` directives.
 *
 * @param {object[]} tokens - from tokenize()
 * @param {number} line - 1-based line in the merged text
 * @returns {{file:string|null, line:number}}
 *
 * @example originOfLine(tokenize('#line 1 "a.ino"\nint x;'), 2) // {file: 'a.ino', line: 1}
 */
export function originOfLine(tokens, line) {
  const directive = tokens.filter((t) => t.kind === 'preproc' && t.line < line && LINE_DIRECTIVE.test(t.text)).pop();
  if (!directive) return { file: null, line };
  const [, number, file] = directive.text.match(LINE_DIRECTIVE);
  return { file: file === undefined ? null : file.replace(/\\(.)/g, '$1'), line: Number(number) + (line - directive.line - 1) };
}

/**
 * Pure function. Adds prototypes for the functions defined in the text, like the real IDE.
 * Skips: functions inside `#if` blocks, templates, members, `main`, functions already declared with the same name
 * and parameter count, and functions whose signature mentions a type declared after the insertion point.
 * Default arguments move to the prototype (blanked in the definition so columns stay put).
 *
 * @param {string} text - merged sketch text (after `#include <Arduino.h>` and `#line` directives)
 * @returns {{text:string, prototypes:string[]}}
 *
 * @example
 * addPrototypes('#line 1 "a.ino"\nvoid setup() { blink(); }\nvoid blink() {}\n').text
 * // '#line 1 "a.ino"\nvoid setup ( ) ;\nvoid blink ( ) ;\n#line 1 "a.ino"\nvoid setup() { blink(); }\nvoid blink() {}\n'
 */
export function addPrototypes(text) {
  const tokens = tokenize(text);
  const { functions, declared, types } = scanTopLevel(tokens);
  const eligible = functions.filter((f) => !f.inConditional && !NEVER_PROTOTYPED.has(f.name) && !declared.has(`${f.name}/${f.arity}`));
  if (eligible.length === 0) return { text, prototypes: [] };
  const insertAt = text.lastIndexOf('\n', eligible[0].tokens[0].start - 1) + 1;
  const lateTypes = new Set(types.filter((t) => t.start >= insertAt).map((t) => t.name));
  const chosen = eligible.filter((f) => ![...f.idents].some((id) => lateTypes.has(id)));
  const blanked = chosen.flatMap((f) => f.defaults).reduce((acc, { start, end }) => blankRange(acc, start, end), text);
  const origin = originOfLine(tokens, eligible[0].tokens[0].line);
  const prototypes = chosen.map(prototypeText);
  const fileClause = origin.file === null ? '' : ` "${origin.file.replace(/["\\]/g, '\\$&')}"`;
  const inserted = `${prototypes.join('\n')}\n#line ${origin.line}${fileClause}\n`;
  return { text: blanked.slice(0, insertAt) + inserted + blanked.slice(insertAt), prototypes };
}
