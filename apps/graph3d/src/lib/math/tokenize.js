// Text -> tokens. Accepts ASCII, Unicode math symbols and LaTeX-ish input (\frac, \sqrt, \theta, \left( ...).
// Token: {type, value, start, end}; type is 'num' | 'name' | 'op' | 'sup' | 'eof'.
// 'op' values: + - * / ^ ( ) [ ] { } , = | ' < > <= >= != ! √ ∛ \frac \sqrt
import { BUILTIN_WORDS, FUNCTIONS, GREEK, CONSTANTS, canonicalName } from './names.js'

/** A user-input error with the index of the offending character. */
export class MathError extends Error {
  constructor(message, at) {
    super(message)
    this.at = at
  }
}

const NUMBER_RE = /\d+\.?\d*|\.\d+/y
const WORD_RE = /[A-Za-z][A-Za-z0-9]*/y
const LETTERS_RE = /[A-Za-z]+/y
const SUBSCRIPT_RE = /\d+|[A-Za-z0-9]+/y
const SPACE_RE = /\s/
const SUPERSCRIPTS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+' }
const CHAR_OPS = { '·': '*', '×': '*', '∗': '*', '⋅': '*', '−': '-', '–': '-', '÷': '/', '’': "'", '′': "'", '≤': '<=', '≥': '>=', '≠': '!=' }
const TWO_CHAR_OPS = { '**': '^', '<=': '<=', '>=': '>=', '!=': '!=' }
const SINGLE_OPS = new Set("+-*/^()[]{},=|'<>!√∛")
const UNICODE_NAME_CHARS = 'θϑφϕραβγδεϵκλμσωψζπτ'
const LATEX_OPS = { cdot: '*', times: '*', ast: '*', div: '/', le: '<=', leq: '<=', ge: '>=', geq: '>=', lt: '<', gt: '>', ne: '!=', neq: '!=', frac: '\\frac', dfrac: '\\frac', tfrac: '\\frac', sqrt: '\\sqrt' }
const LATEX_SKIP = new Set(['left', 'right', 'quad', 'qquad', 'displaystyle'])
const LATEX_WORD_WRAPPERS = new Set(['operatorname', 'mathrm', 'mathit', 'text', 'textrm'])
const LATEX_SYMBOL_SKIP = new Set([',', ';', ':', '!', ' '])

/**
 * Pure function. Splits raw text into tokens without splitting letter runs ("word" tokens stay whole).
 * Throws MathError on bad input; use `tokenize` for the non-throwing API.
 *
 * @param {string} text
 * @returns {Array<{type: string, value: string|null, start: number, end: number}>}
 * @example lex('2x²').map(t => t.type + ':' + t.value) // ['num:2', 'word:x', 'sup:2', 'eof:null']
 */
export function lex(text) {
  const tokens = []
  const push = (type, value, start, end) => tokens.push({ type, value, start, end })
  const match = (re, at) => { re.lastIndex = at; return re.exec(text)?.[0] ?? '' }
  let i = 0
  while (i < text.length) {
    const c = text[i]
    const two = text.slice(i, i + 2)
    if (SPACE_RE.test(c)) { i++; continue }
    if (/[0-9.]/.test(c)) {
      const m = match(NUMBER_RE, i)
      if (!m) throw new MathError('Unexpected “.”', i)
      push('num', m, i, i + m.length); i += m.length
    } else if (/[A-Za-z]/.test(c)) {
      const m = match(WORD_RE, i)
      push('word', m, i, i + m.length); i += m.length
    } else if (c === '\\') {
      i = lexCommand(text, i, push, match)
    } else if (c === '_') {
      i = lexSubscript(text, i, push, match)
    } else if (c in SUPERSCRIPTS) {
      let j = i
      while (text[j] in SUPERSCRIPTS) j++
      push('sup', [...text.slice(i, j)].map(s => SUPERSCRIPTS[s]).join(''), i, j); i = j
    } else if (UNICODE_NAME_CHARS.includes(c)) {
      push('name', canonicalName(c), i, i + 1); i++
    } else if (two in TWO_CHAR_OPS) {
      push('op', TWO_CHAR_OPS[two], i, i + 2); i += 2
    } else if (c in CHAR_OPS) {
      push('op', CHAR_OPS[c], i, i + 1); i++
    } else if (SINGLE_OPS.has(c)) {
      push('op', c, i, i + 1); i++
    } else {
      throw new MathError(`Unexpected character “${c}”`, i)
    }
  }
  push('eof', null, text.length, text.length)
  return tokens
}

/**
 * Command (appends to the token list through `push`). Lexes one LaTeX command starting at the backslash.
 *
 * @returns {number} index after the command
 */
function lexCommand(text, start, push, match) {
  const word = match(LETTERS_RE, start + 1)
  let end = start + 1 + word.length
  if (!word) {
    const c = text[start + 1]
    if (LATEX_SYMBOL_SKIP.has(c)) return start + 2
    if (c === '{' || c === '}' || c === '|') { push('op', c, start, start + 2); return start + 2 }
    throw new MathError('Unexpected “\\”', start)
  }
  if (LATEX_SKIP.has(word)) return text[end] === '.' ? end + 1 : end
  if (word in LATEX_OPS) { push('op', LATEX_OPS[word], start, end); return end }
  if (LATEX_WORD_WRAPPERS.has(word)) {
    const inner = /\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}/y
    inner.lastIndex = end
    const m = inner.exec(text)
    if (!m) throw new MathError(`\\${word} needs a name in braces, like \\${word}{sech}`, start)
    push('name', canonicalName(m[1]), start, inner.lastIndex)
    return inner.lastIndex
  }
  const name = canonicalName(word)
  if (name in FUNCTIONS || name in CONSTANTS || GREEK.includes(name)) { push('name', name, start, end); return end }
  throw new MathError(`Unknown command \\${word}`, start)
}

/**
 * Command (appends to the token list through `push`). Lexes `_1`, `_12`, `_a` or `_{12}` into a 'sub' token.
 *
 * @returns {number} index after the subscript
 */
function lexSubscript(text, start, push, match) {
  if (text[start + 1] === '{') {
    const close = text.indexOf('}', start + 2)
    if (close < 0) throw new MathError('Missing } after subscript', start)
    const content = text.slice(start + 2, close).trim()
    if (!/^[A-Za-z0-9]+$/.test(content)) throw new MathError('A subscript holds letters and digits, like a_{12}', start)
    push('sub', content, start, close + 1)
    return close + 1
  }
  const m = match(SUBSCRIPT_RE, start + 1)
  if (!m) throw new MathError('Empty subscript', start)
  push('sub', m, start, start + 1 + m.length)
  return start + 1 + m.length
}

/**
 * Pure function. Longest-first list of multi-letter names that must stay whole when splitting letter runs.
 *
 * @param {Iterable<string>} userNames multi-letter names defined by rows
 * @returns {string[]}
 * @example wholeWords(['speed']).includes('speed') // true
 * @example wholeWords([])[0]                       // 'arccosh' (a longest built-in)
 */
export function wholeWords(userNames) {
  return [...new Set([...BUILTIN_WORDS, ...userNames])].filter(w => w.length > 1).sort((a, b) => b.length - a.length)
}

/**
 * Pure function. Splits a letter run into names and numbers: known words stay whole, anything else is one letter each.
 *
 * @param {string} word letters and digits, e.g. 'sinxy2'
 * @param {number} start index of the word in the source text
 * @param {string[]} words longest-first whole words (see `wholeWords`)
 * @returns {Array<{type: string, value: string, start: number, end: number}>}
 * @example splitWord('sinxy', 0, wholeWords([])).map(t => t.value) // ['sin', 'x', 'y']
 * @example splitWord('pix2', 0, wholeWords([])).map(t => t.value)  // ['pi', 'x', '2']
 */
export function splitWord(word, start, words) {
  const out = []
  let i = 0
  while (i < word.length) {
    const digits = /^\d+/.exec(word.slice(i))?.[0]
    const piece = digits ?? words.find(w => word.startsWith(w, i)) ?? word[i]
    out.push({ type: digits ? 'num' : 'name', value: digits ?? canonicalName(piece), start: start + i, end: start + i + piece.length })
    i += piece.length
  }
  return out
}

/**
 * Pure function. Turns word tokens into names (split, or whole when `words` is null) and attaches subscripts.
 *
 * @param {object[]} tokens from `lex`
 * @param {string[]|null} words longest-first whole words, or null to keep every word whole
 * @returns {object[]} tokens with types 'num' | 'name' | 'op' | 'sup' | 'eof'
 * @example resolveNames(lex('xy_1'), wholeWords([])).map(t => t.value) // ['x', 'y_1', null]
 */
export function resolveNames(tokens, words) {
  const out = []
  for (const t of tokens) {
    if (t.type === 'word') {
      out.push(...(words ? splitWord(t.value, t.start, words) : [{ ...t, type: 'name', value: canonicalName(t.value) }]))
    } else if (t.type === 'sub') {
      const prev = out.at(-1)
      if (!prev || prev.type !== 'name' || prev.end !== t.start) throw new MathError('A subscript needs a name right before it', t.start)
      if (prev.value in FUNCTIONS) throw new MathError('Subscripts only go on variable names', t.start)
      out[out.length - 1] = { ...prev, value: `${prev.value}_${t.value}`, end: t.end }
    } else {
      out.push(t)
    }
  }
  return out
}

/**
 * Pure function. Tokenizes text, splitting unknown letter runs into single-letter names (Desmos style).
 *
 * @param {string} text
 * @param {{names?: Iterable<string>}} [opts] names: multi-letter names defined by rows (kept whole)
 * @returns {{tokens: object[]} | {error: string, at: number}}
 * @example tokenize('2sinx').tokens.map(t => t.value)          // ['2', 'sin', 'x', null]
 * @example tokenize('x ≤ 1')                                    // tokens [..., op '<=', ...] (the parser rejects it)
 * @example tokenize('2 @ 3')                                    // {error: 'Unexpected character “@”', at: 2}
 */
export function tokenize(text, opts = {}) {
  return catchMathError(() => ({ tokens: resolveNames(lex(text), wholeWords(opts.names ?? [])) }))
}

/**
 * Pure function (when `fn` is pure). Runs `fn`, turning a thrown MathError into `{error, at}`; other errors propagate.
 *
 * @param {() => object} fn
 * @returns {object}
 * @example catchMathError(() => { throw new MathError('Bad', 3) }) // {error: 'Bad', at: 3}
 * @example catchMathError(() => ({ ok: 1 }))                         // {ok: 1}
 */
export function catchMathError(fn) {
  try {
    return fn()
  } catch (e) {
    if (e instanceof MathError) return { error: e.message, at: e.at }
    throw e
  }
}
