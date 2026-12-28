// Tokens -> AST. Every node has {type, start, end} (indices into the source text).
// Node types:
//   num {value, raw}            name {name}              neg {arg}
//   add|sub|mul|div|pow {left, right}  (mul has implicit: true for juxtaposition)
//   call {name, args}           tuple {items}            list {items}
//   prime {arg}  ((x,y,z)')     eq {left, right}
// Precedence, loosest first: =, + -, unary minus, * / and juxtaposition (left-assoc), ^ (right-assoc).
import { FUNCTIONS, INVERSES, ANY_ARITY } from './names.js'
import { MathError, lex, resolveNames, wholeWords, catchMathError } from './tokenize.js'

const INEQUALITY_OPS = new Set(['<', '>', '<=', '>='])
const SQRT_OPS = new Set(['√', '∛', '\\sqrt'])

/**
 * Pure function. Parses one row of text.
 *
 * @param {string} text
 * @param {{names?: Iterable<string>, functions?: Map<string, number>}} [opts]
 *   names: multi-letter names defined by rows (kept whole); functions: user function name -> arity
 * @returns {{ast: object} | {error: string, at: number}}
 * @example parse('2x').ast                 // {type: 'mul', implicit: true, left: num 2, right: name x, ...}
 * @example parse('sin 2x').ast.args[0].type // 'mul'   (sin applies to the whole implicit product)
 * @example parse('x <= 1')                  // {error: 'Inequalities are not supported', at: 2}
 */
export function parse(text, opts = {}) {
  return catchMathError(() => {
    const tokens = resolveNames(lex(text), wholeWords(opts.names ?? []))
    return { ast: parseTokens(tokens, opts.functions ?? new Map()) }
  })
}

/**
 * Pure function. Message for a token that cannot appear where it is.
 *
 * @param {{type: string, value: string|null}} t
 * @returns {string}
 * @example unexpectedMessage({type: 'op', value: '<='}) // 'Inequalities are not supported'
 * @example unexpectedMessage({type: 'op', value: ')'})  // 'Unexpected “)”'
 */
export function unexpectedMessage(t) {
  if (t.type === 'eof') return 'Incomplete expression'
  if (INEQUALITY_OPS.has(t.value)) return 'Inequalities are not supported'
  if (t.value === '!=') return '≠ is not supported'
  if (t.value === '!') return 'Factorial is not supported'
  if (t.value === "'") return "The ' (prime) only goes after (x, y, z) in an ODE"
  return `Unexpected “${t.value}”`
}

/**
 * Pure function. Recursive-descent parser over resolved tokens (throws MathError on bad input).
 *
 * @param {object[]} tokens from `resolveNames`, ending with 'eof'
 * @param {Map<string, number>} userFunctions user function name -> arity
 * @returns {object} AST
 * @example parseTokens(resolveNames(lex('-x^2'), wholeWords([])), new Map()).type // 'neg'
 */
export function parseTokens(tokens, userFunctions) {
  let pos = 0
  let absDepth = 0 // > 0 inside |...|: there a '|' after a value closes instead of starting a new |...|
  const peek = () => tokens[pos]
  const next = () => tokens[pos++]
  const isOp = (t, v) => t.type === 'op' && t.value === v
  const fail = (message, t = peek()) => { throw new MathError(message, t.start) }
  const node = (type, props, start, end) => ({ type, ...props, start, end })
  const isFunctionName = name => name in FUNCTIONS || userFunctions.has(name)
  const isFunctionToken = t => (t.type === 'name' && isFunctionName(t.value)) || (t.type === 'op' && SQRT_OPS.has(t.value))

  function expect(v) {
    const t = peek()
    if (isOp(t, v)) return next()
    const special = t.type !== 'eof' && (INEQUALITY_OPS.has(t.value) || ['!=', '!', "'"].includes(t.value))
    fail(special ? unexpectedMessage(t) : `Missing ${v}`)
  }

  function nested(fn) {
    const saved = absDepth
    absDepth = 0
    const result = fn()
    absDepth = saved
    return result
  }

  function startsValue(t) {
    if (t.type === 'num' || t.type === 'name') return true
    if (t.type !== 'op') return false
    if (t.value === '|') return absDepth === 0
    return ['(', '[', '{', '\\frac'].includes(t.value) || SQRT_OPS.has(t.value)
  }

  function statement() {
    if (peek().type === 'eof') fail('Empty expression')
    let result = expression()
    if (isOp(peek(), '=')) {
      next()
      const right = expression()
      result = node('eq', { left: result, right }, result.start, right.end)
      if (isOp(peek(), '=')) fail('Only one = is allowed')
    }
    if (peek().type !== 'eof') fail(unexpectedMessage(peek()))
    return result
  }

  function expression() {
    let left = term()
    while (isOp(peek(), '+') || isOp(peek(), '-')) {
      const op = next()
      const right = term()
      left = node(op.value === '+' ? 'add' : 'sub', { left, right }, left.start, right.end)
    }
    return left
  }

  function signed(parseRest) {
    const t = peek()
    if (isOp(t, '-')) { next(); const arg = signed(parseRest); return node('neg', { arg }, t.start, arg.end) }
    if (isOp(t, '+')) { next(); return signed(parseRest) }
    return parseRest()
  }

  function term() {
    return signed(product)
  }

  function product() {
    let left = power()
    for (;;) {
      const t = peek()
      if (isOp(t, '*') || isOp(t, '/')) {
        next()
        const right = signed(power)
        left = node(t.value === '*' ? 'mul' : 'div', { left, right }, left.start, right.end)
      } else if (startsValue(t)) {
        const right = power()
        left = node('mul', { left, right, implicit: true }, left.start, right.end)
      } else {
        return left
      }
    }
  }

  // Argument of a function written without parentheses: an implicit product that stops at the next function,
  // so `sin 2x` = sin(2x) and `sin x cos y` = sin(x)·cos(y).
  function bareArgument() {
    return signed(() => {
      let left = power()
      while (startsValue(peek()) && !isFunctionToken(peek())) {
        const right = power()
        left = node('mul', { left, right, implicit: true }, left.start, right.end)
      }
      return left
    })
  }

  function power() {
    return exponentTail(atom())
  }

  function superscript(t) {
    const value = Number(t.value)
    if (!Number.isFinite(value)) fail('Bad superscript', t)
    const digits = node('num', { value: Math.abs(value), raw: String(Math.abs(value)) }, t.start, t.end)
    return value < 0 ? node('neg', { arg: digits }, t.start, t.end) : digits
  }

  function exponentTail(base) {
    const t = peek()
    if (isOp(t, '^')) {
      next()
      if (peek().type === 'eof') fail('Missing exponent after ^')
      const exponent = signed(power)
      return node('pow', { left: base, right: exponent }, base.start, exponent.end)
    }
    if (t.type === 'sup') { next(); return node('pow', { left: base, right: superscript(t) }, base.start, t.end) }
    return base
  }

  function braced(what) {
    if (!isOp(peek(), '{')) fail(`${what} needs braces, like \\frac{1}{2}`)
    next()
    const inner = nested(expression)
    expect('}')
    return inner
  }

  function parenItems(open, close) {
    next()
    if (isOp(peek(), close)) fail(open === '(' ? 'Empty parentheses' : 'Empty list')
    const items = nested(() => {
      const list = [expression()]
      while (isOp(peek(), ',')) { next(); list.push(expression()) }
      return list
    })
    const end = expect(close)
    return { items, end: end.end }
  }

  function atom() {
    const t = peek()
    if (t.type === 'num') { next(); return node('num', { value: Number(t.value), raw: t.value }, t.start, t.end) }
    if (t.type === 'name') {
      next()
      return isFunctionName(t.value) ? call(t.value, t) : node('name', { name: t.value }, t.start, t.end)
    }
    if (t.type !== 'op') fail(unexpectedMessage(t))
    switch (t.value) {
      case '(': {
        const { items, end } = parenItems('(', ')')
        const group = items.length === 1 ? items[0] : node('tuple', { items }, t.start, end)
        if (!isOp(peek(), "'")) return group
        if (group.type !== 'tuple') fail(unexpectedMessage(peek()))
        const prime = next()
        return node('prime', { arg: group }, t.start, prime.end)
      }
      case '[': {
        const { items, end } = parenItems('[', ']')
        return node('list', { items }, t.start, end)
      }
      case '{': {
        next()
        const inner = nested(expression)
        expect('}')
        return inner
      }
      case '|': {
        next()
        absDepth++
        const arg = expression()
        absDepth--
        const close = peek()
        if (!isOp(close, '|')) fail(close.type === 'eof' ? 'Missing closing |' : unexpectedMessage(close))
        next()
        return node('call', { name: 'abs', args: [arg] }, t.start, close.end)
      }
      case '√': case '∛':
        next()
        return call(t.value === '√' ? 'sqrt' : 'cbrt', t)
      case '\\sqrt': {
        next()
        let index = null
        if (isOp(peek(), '[')) {
          next()
          index = nested(expression)
          expect(']')
        }
        const arg = isOp(peek(), '{') ? braced('\\sqrt') : bareArgument()
        const end = arg.end
        if (!index) return node('call', { name: 'sqrt', args: [arg] }, t.start, end)
        if (index.type === 'num' && index.value === 3) return node('call', { name: 'cbrt', args: [arg] }, t.start, end)
        return node('call', { name: 'nthroot', args: [arg, index] }, t.start, end)
      }
      case '\\frac': {
        next()
        const numerator = braced('\\frac')
        const denominator = braced('\\frac')
        return node('div', { left: numerator, right: denominator }, t.start, tokens[pos - 1].end)
      }
    }
    if (['*', '/', '^', ')', ']', '}', ',', '='].includes(t.value)) fail(`Expected a value before “${t.value}”`)
    fail(unexpectedMessage(t))
  }

  // A function name was just consumed. Handles `sin^2 x`, `sin^{-1} x`, `sin(x)`, `sin x`, `max(a, b)`.
  function call(name, nameToken) {
    let exponent = null
    if (isOp(peek(), '^')) { next(); exponent = signed(power) } else if (peek().type === 'sup') exponent = superscript(next())
    const isMinusOne = exponent?.type === 'neg' && exponent.arg.type === 'num' && exponent.arg.value === 1
    if (isMinusOne && INVERSES[name]) { name = INVERSES[name]; exponent = null }
    const arity = FUNCTIONS[name]?.arity ?? userFunctions.get(name)
    let args
    let end
    if (isOp(peek(), '(')) {
      ({ items: args, end } = parenItems('(', ')'))
    } else {
      if (arity !== 1 || !(name in FUNCTIONS)) fail(`${name} needs parentheses, like ${name}(…)`)
      if (!startsValue(peek())) fail(`${name} needs an argument`)
      args = [bareArgument()]
      end = args[0].end
    }
    if (arity !== ANY_ARITY && args.length !== arity) fail(`${name} takes ${arity} argument${arity === 1 ? '' : 's'}`, nameToken)
    const result = node('call', { name, args }, nameToken.start, end)
    return exponent ? node('pow', { left: result, right: exponent }, nameToken.start, end) : result
  }

  return statement()
}
