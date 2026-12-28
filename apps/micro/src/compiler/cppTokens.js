/** A small C/C++ tokenizer: skips comments and whitespace, keeps preprocessor lines whole. Pure. */

/** Multi-character operators, longest first, so `<<=` wins over `<<` and `<`. */
const OPERATORS = ['<<=', '>>=', '...', '::', '->', '==', '!=', '<=', '>=', '&&', '||', '<<', '>>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '++', '--'];
const RAW_STRING_PREFIXES = new Set(['R', 'LR', 'uR', 'UR', 'u8R']);
const IDENT_START = /[A-Za-z_$]/;
const IDENT_PART = /[A-Za-z0-9_$]/;
const DIGIT = /[0-9]/;
const NUMBER_PART = /[0-9A-Za-z_.]/;
const EXPONENT = /[eEpP]/;

/**
 * Pure function. Finds the index after a quoted literal that starts at `start` (handles backslash escapes).
 *
 * @param {string} src
 * @param {number} start - index of the opening quote
 * @returns {number} index just after the closing quote (or end of line / text when unterminated)
 *
 * @example endOfQuoted('x = "a\\"b";', 4) // 10
 */
function endOfQuoted(src, start) {
  const quote = src[start];
  let i = start + 1;
  while (i < src.length && src[i] !== quote && src[i] !== '\n') i += src[i] === '\\' ? 2 : 1;
  return src[i] === quote ? i + 1 : i;
}

/**
 * Pure function. Finds the end of a raw string literal R"delim( ... )delim".
 *
 * @param {string} src
 * @param {number} quoteAt - index of the opening quote
 * @returns {number} index just after the literal
 *
 * @example endOfRawString('R"x(a)x";', 1) // 8
 */
function endOfRawString(src, quoteAt) {
  const open = src.indexOf('(', quoteAt);
  const closing = `)${src.slice(quoteAt + 1, open)}"`;
  const close = src.indexOf(closing, open);
  return close < 0 ? src.length : close + closing.length;
}

/**
 * Pure function. Finds the end of a preprocessor directive that starts at `start`
 * (honours backslash line continuations and block comments inside the line).
 *
 * @param {string} src
 * @param {number} start - index of '#'
 * @returns {number} index of the terminating newline (or end of text)
 *
 * @example endOfDirective('#define A 1\nint x;', 0) // 11
 */
function endOfDirective(src, start) {
  let i = start;
  while (i < src.length && src[i] !== '\n') {
    if (src[i] === '\\' && src[i + 1] === '\n') i += 2;
    else if (src[i] === '\\' && src[i + 1] === '\r' && src[i + 2] === '\n') i += 3;
    else if (src[i] === '/' && src[i + 1] === '*') i = Math.max(src.indexOf('*/', i + 2) + 2, i + 2);
    else if (src[i] === '/' && src[i + 1] === '/') i = src.indexOf('\n', i) < 0 ? src.length : src.indexOf('\n', i);
    else i++;
  }
  return i;
}

/**
 * Pure function. Splits C/C++ source into code tokens. Comments and whitespace are dropped.
 *
 * @param {string} src
 * @returns {{kind:'ident'|'number'|'string'|'char'|'punct'|'preproc', text:string, start:number, end:number, line:number}[]}
 *   `start`/`end` are string offsets, `line` is the 1-based line of the token's first character.
 *
 * @example tokenize('int x = 5; // hi').map(t => t.text) // ['int', 'x', '=', '5', ';']
 * @example tokenize('#include <a.h>\nvoid f() {}')[0] // {kind: 'preproc', text: '#include <a.h>', start: 0, end: 14, line: 1}
 */
export function tokenize(src) {
  const tokens = [];
  let i = 0;
  let line = 1;
  let atLineStart = true;
  const push = (kind, start, end) => {
    tokens.push({ kind, text: src.slice(start, end), start, end, line });
    line += (src.slice(start, end).match(/\n/g) || []).length;
    i = end;
    atLineStart = false;
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') {
      line++;
      i++;
      atLineStart = true;
    } else if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v') {
      i++;
    } else if (c === '/' && src[i + 1] === '/') {
      const newline = src.indexOf('\n', i);
      i = newline < 0 ? src.length : newline;
    } else if (c === '/' && src[i + 1] === '*') {
      const close = src.indexOf('*/', i + 2);
      const end = close < 0 ? src.length : close + 2;
      line += (src.slice(i, end).match(/\n/g) || []).length;
      i = end;
    } else if (c === '#' && atLineStart) {
      push('preproc', i, endOfDirective(src, i));
    } else if (c === '"') {
      push('string', i, endOfQuoted(src, i));
    } else if (c === "'") {
      push('char', i, endOfQuoted(src, i));
    } else if (IDENT_START.test(c)) {
      let end = i + 1;
      while (end < src.length && IDENT_PART.test(src[end])) end++;
      if (src[end] === '"' && RAW_STRING_PREFIXES.has(src.slice(i, end))) push('string', i, endOfRawString(src, end));
      else push('ident', i, end);
    } else if (DIGIT.test(c) || (c === '.' && DIGIT.test(src[i + 1] || ''))) {
      let end = i + 1;
      while (end < src.length) {
        const exponentSign = (src[end] === '+' || src[end] === '-') && EXPONENT.test(src[end - 1]);
        const digitSeparator = src[end] === "'" && NUMBER_PART.test(src[end + 1] || '');
        if (!(NUMBER_PART.test(src[end]) || exponentSign || digitSeparator)) break;
        end++;
      }
      push('number', i, end);
    } else {
      const operator = OPERATORS.find((op) => src.startsWith(op, i));
      push('punct', i, i + (operator ? operator.length : 1));
    }
  }
  return tokens;
}
