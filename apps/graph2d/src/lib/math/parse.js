/**
 * LaTeX (from MathLive 0.111.4 math-fields or written by hand) -> AST (see ast.js), with Desmos semantics.
 *
 * Two stages: `tokenize` turns the string into flat tokens (commands resolved, letter runs split into built-in names),
 * then a recursive-descent `Parser` builds the tree. Precedence, lowest first:
 *   regression (~) < comparison (chained) < additive < multiplicative (explicit and implicit) < unary minus
 *   < power (right-assoc) < postfix (!, prime, .x, [index])
 */
import {BUILTIN_NAMES, CONSTANT_NAMES, num, sym, bin, neg, call, cmp} from './ast.js';

/** A user's expression failed to parse. `position` is the character index of the problem, or null. */
export class ParseError extends Error {
  /**
   * Pure function. Builds the error.
   *
   * @param {string} message - short and human, e.g. "Missing closing bracket"
   * @param {number|null} [position]
   * @example new ParseError("Unexpected ')'", 3).position // 3
   */
  constructor(message, position = null) {
    super(message);
    this.name = 'ParseError';
    this.position = position;
  }
}

// Each bracket level costs about ten JS stack frames. Deeper input would overflow the call stack (a RangeError)
// instead of giving a ParseError; real expressions never come close.
const MAX_NESTING = 300;

/** Greek letter commands -> sym names. The var- forms are the same letter. */
const GREEK = Object.fromEntries([
  ...'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega'
    .split(' ').map(n => [n, n]),
  ...'Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega'.split(' ').map(n => [n, n]),
  ['varepsilon', 'epsilon'], ['vartheta', 'theta'], ['varphi', 'phi'], ['varpi', 'pi'], ['varrho', 'rho'],
  ['varsigma', 'sigma'], ['varkappa', 'kappa'],
]);

/** Every sym name that prints as a backslash command (Greek letters). */
export const GREEK_NAMES = new Set(Object.values(GREEK));

const FN_ALIASES = {cosec: 'csc', tg: 'tan', ctg: 'cot', lg: 'log', arctg: 'arctan'};

const OP_COMMANDS = {
  cdot: '*', times: '*', ast: '*', div: '/',
  le: '<=', leq: '<=', leqslant: '<=', leqq: '<=', ge: '>=', geq: '>=', geqslant: '>=', geqq: '>=', lt: '<', gt: '>',
  ne: '!=', neq: '!=', sim: '~', thicksim: '~', colon: ':', prime: "'", to: '->', rightarrow: '->',
  land: 'and', wedge: 'and',  // MathLive turns a typed "and" into \land
  '~': '~',  // ... and a typed ~ into \~
};

const STRUCT_COMMANDS = {
  frac: 'frac', dfrac: 'frac', tfrac: 'frac', cfrac: 'frac', sqrt: 'sqrt', binom: 'binom', dbinom: 'binom',
  tbinom: 'binom', int: 'int', intop: 'int', sum: 'sum', prod: 'prod', circ: 'circ', degree: 'circ', infty: 'infty',
};

const SPACE_COMMANDS = new Set([',', ':', ';', '!', ' ', '>', 'quad', 'qquad', 'enspace', 'enskip', 'thinspace',
  'medspace', 'thickspace', 'negthinspace', 'negmedspace', 'negthickspace', 'space', 'nobreakspace']);

const ELLIPSIS_COMMANDS = new Set(['ldots', 'dots', 'cdots', 'dotsc', 'dotsb', 'mathellipsis', 'textellipsis']);

/** Style or sizing commands that change nothing about the math; dropped (their {group} stays as grouping). */
const IGNORED_COMMANDS = new Set(['displaystyle', 'textstyle', 'scriptstyle', 'scriptscriptstyle', 'limits', 'nolimits',
  'displaylimits', 'mathbf', 'boldsymbol', 'bm', 'mathsf', 'mathtt', 'mathnormal', 'mathcal', 'mathfrak', 'mathbb',
  'mathscr', 'textbf', 'mathbfit', 'relax', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'bigm', 'Bigl', 'Bigr',
  'Bigm', 'biggl', 'biggr', 'biggm', 'Biggl', 'Biggr', 'Biggm']);

/** Commands whose {argument} is an identifier: a function name, `d`, `for`, or letters. */
const IDENT_COMMANDS = new Set(['operatorname', 'mathrm', 'text', 'textrm', 'mathit', 'textit', 'textnormal', 'mbox',
  'mathop']);

/** An identifier command nested inside another one: \operatorname{\mathrm{abs}} (what MathLive writes for a typed function name). */
const NESTED_IDENT = /\\(?:mathrm|textrm|text|mathit|textit|textnormal|mbox)\s*\{([^{}]*)\}/g;

/** Bracket spellings (after \left / \right, or bare) -> canonical bracket kind. */
const DELIMS = {
  '(': '(', ')': '(', '\\lparen': '(', '\\rparen': '(', '[': '[', ']': '[', '\\lbrack': '[', '\\rbrack': '[',
  '\\{': '{', '\\}': '{', '\\lbrace': '{', '\\rbrace': '{', '|': '|', '\\vert': '|', '\\lvert': '|', '\\rvert': '|',
  '\\mid': '|', '\\lfloor': 'floor', '\\rfloor': 'floor', '\\lceil': 'ceil', '\\rceil': 'ceil', '.': '.',
};
const OPEN_TEXT = {'(': '(', '[': '[', '{': '{', '|': '|', floor: '⌊', ceil: '⌈', '.': '.'};
const CLOSE_TEXT = {'(': ')', '[': ']', '{': '}', '|': '|', floor: '⌋', ceil: '⌉', '.': '.'};

/** Bare bracket commands (no \left / \right): which side they are on. */
const BARE_OPEN = new Set(['lparen', 'lbrack', '{', 'lbrace', 'lvert', 'lfloor', 'lceil']);
const BARE_CLOSE = new Set(['rparen', 'rbrack', '}', 'rbrace', 'rvert', 'rfloor', 'rceil']);

const UNICODE = {
  '≤': ['op', '<='], '≥': ['op', '>='], '≠': ['op', '!='], '·': ['op', '*'], '×': ['op', '*'], '÷': ['op', '/'],
  '−': ['op', '-'], '…': ['ellipsis', '...'], '′': ['op', "'"], 'π': ['name', 'pi'], 'θ': ['name', 'theta'],
  'τ': ['name', 'tau'], 'φ': ['name', 'phi'],
};

const SINGLE_OPS = new Set(['+', '-', '*', '/', '=', '!', ',', ':', '^', '_', "'"]);
const CMP_OPS = new Set(['<', '>', '<=', '>=', '=']);
const FACTOR_COMMANDS = new Set(['frac', 'sqrt', 'binom', 'int', 'sum', 'prod', 'infty']);
const PREFIX_COMMANDS = new Set(['int', 'sum', 'prod']);
const INDEXABLE = new Set(['sym', 'call', 'list', 'index', 'member', 'comprehension']);
const BUILTINS = new Set(BUILTIN_NAMES);
const KEYWORDS = ['for'];
const RUN_WORDS = [...BUILTIN_NAMES, ...KEYWORDS].sort((a, b) => b.length - a.length);
const DEGREE = bin('/', sym('pi'), num(180));

/**
 * Pure function. Splits a run of plain letters greedily (longest first) into built-in names, `for` and single letters.
 *
 * @param {string} run - letters only
 * @returns {string[]} the pieces, in order
 * @example splitLetterRun('xsinx') // ['x', 'sin', 'x']
 * @example splitLetterRun('mean') // ['mean']
 * @example splitLetterRun('ab') // ['a', 'b']
 */
export function splitLetterRun(run) {
  const pieces = [];
  for (let i = 0; i < run.length;) {
    const word = RUN_WORDS.find(w => run.startsWith(w, i)) ?? run[i];
    pieces.push(word);
    i += word.length;
  }
  return pieces;
}

/**
 * Pure function. The index of the `}` that closes the `{` at `open`, or -1.
 *
 * @param {string} s
 * @param {number} open - index of a '{'
 * @returns {number}
 * @example matchingBrace('a{b{c}}d', 1) // 6
 */
function matchingBrace(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

/**
 * Pure function. Turns LaTeX into flat tokens {kind, value, pos, end, gap, text}. Kinds: digit, dot, ellipsis, letter,
 * name (Greek / constant), fn, kw, op, open, close, bar, lgroup, rgroup, cmd. `gap` marks an explicit space before
 * the token (it breaks letter runs). Throws ParseError on unknown commands and characters.
 *
 * @param {string} latex
 * @returns {object[]}
 * @example tokenize('2\\pi').map(t => t.kind) // ['digit', 'name']
 */
function tokenize(latex) {
  const tokens = [];
  let i = 0, gap = false;
  const push = (kind, value, pos, extra = {}) => {
    tokens.push({kind, value, pos, end: i, gap, text: latex.slice(pos, i), ...extra});
    gap = false;
  };
  const skipSpace = () => { while (i < latex.length && /\s/.test(latex[i])) i++; };
  const readCommandName = () => {
    const m = /^[a-zA-Z]+/.exec(latex.slice(i));
    const name = m ? m[0] : latex[i] ?? '';
    i += name.length;
    return name;
  };
  const pushBracket = (side, delim, pos) =>
    push(side, delim, pos, {text: side === 'open' ? OPEN_TEXT[delim] : CLOSE_TEXT[delim]});

  /** Command. Emits the tokens for an identifier written inside \operatorname{...} or \mathrm{...}. */
  const pushIdentifier = (command, ident, pos) => {
    if (ident === 'for') return push('kw', 'for', pos);
    if (ident === 'd') return push('letter', 'd', pos, {solo: true});
    if (BUILTINS.has(ident) || FN_ALIASES[ident]) return push('fn', FN_ALIASES[ident] ?? ident, pos);
    if (ident.length === 1) return push('letter', ident, pos, {solo: true});
    if (command === 'operatorname' || command === 'mathop') return push('fn', ident, pos);
    for (const ch of ident) push('letter', ch, pos);
  };

  const command = pos => {
    i++; // backslash
    const name = readCommandName();
    if (!name) throw new ParseError('Unexpected \\ at the end', pos);
    if (SPACE_COMMANDS.has(name)) { gap = true; return; }
    if (IGNORED_COMMANDS.has(name)) return;
    if (GREEK[name]) return push('name', GREEK[name], pos);
    if (name === 'exponentialE') return push('name', 'e', pos);
    if (name === 'differentialD') return push('letter', 'd', pos, {solo: true});
    if (STRUCT_COMMANDS[name]) return push('cmd', STRUCT_COMMANDS[name], pos); // before built-ins: \frac, \sqrt
    if (BUILTINS.has(name) || FN_ALIASES[name]) return push('fn', FN_ALIASES[name] ?? name, pos);
    if (OP_COMMANDS[name]) return push('op', OP_COMMANDS[name], pos);
    if (name === 'doubleprime') { push('op', "'", pos); return push('op', "'", pos); }
    if (ELLIPSIS_COMMANDS.has(name)) return push('ellipsis', '...', pos);
    if (name === 'vert' || name === 'mid') return push('bar', '|', pos);
    if (BARE_OPEN.has(name)) return pushBracket('open', DELIMS['\\' + name], pos);
    if (BARE_CLOSE.has(name)) return pushBracket('close', DELIMS['\\' + name], pos);
    if (name === 'placeholder') throw new ParseError('Incomplete expression', pos);
    if (name === 'left' || name === 'mleft' || name === 'right' || name === 'mright') {
      skipSpace();
      if (i >= latex.length) throw new ParseError(`Missing bracket after \\${name}`, pos);
      const key = latex[i] === '\\' ? (i++, '\\' + readCommandName()) : latex[i++];
      const delim = DELIMS[key];
      if (!delim) throw new ParseError(`Unsupported bracket ${key}`, pos);
      return pushBracket(name.endsWith('left') ? 'open' : 'close', delim, pos);
    }
    if (name === 'color' || name === 'textcolor') {
      skipSpace();
      const close = latex[i] === '{' ? matchingBrace(latex, i) : -1;
      if (close < 0) throw new ParseError(`Missing argument of \\${name}`, pos);
      i = close + 1;
      return;
    }
    if (IDENT_COMMANDS.has(name)) {
      if (latex[i] === '*') i++;
      skipSpace();
      const close = latex[i] === '{' ? matchingBrace(latex, i) : -1;
      if (close < 0) throw new ParseError(`Missing argument of \\${name}`, pos);
      const ident = latex.slice(i + 1, close).replace(NESTED_IDENT, '$1').replace(/\\[,:;! ]|\s/g, '');  // MathLive writes a typed "abs" as \operatorname{\mathrm{abs}}
      if (ident === '') { i = close + 1; gap = true; return; }
      if (/^[a-zA-Z]+$/.test(ident)) { i = close + 1; return pushIdentifier(name, ident, pos); }
      return; // anything else: leave the {group} to be tokenised as ordinary grouping
    }
    throw new ParseError(`Unknown command \\${name}`, pos);
  };

  while (i < latex.length) {
    const c = latex[i], pos = i;
    if (/\s/.test(c)) { i++; continue; }
    if (c === '~') { i++; gap = true; continue; }
    if (c === '\\') { command(pos); continue; }
    i++;
    if (c >= '0' && c <= '9') push('digit', c, pos);
    else if (c === '.') {
      if (latex.startsWith('..', i)) { i += 2; push('ellipsis', '...', pos); } else push('dot', '.', pos);
    } else if (/[a-zA-Z]/.test(c)) push('letter', c, pos);
    else if (c === '(' || c === '[') pushBracket('open', c, pos);
    else if (c === ')' || c === ']') pushBracket('close', DELIMS[c], pos);
    else if (c === '{') push('lgroup', '{', pos);
    else if (c === '}') push('rgroup', '}', pos);
    else if (c === '|') push('bar', '|', pos);
    else if (c === '<' || c === '>') {
      if (latex[i] === '=') i++;
      push('op', latex.slice(pos, i), pos);
    } else if (SINGLE_OPS.has(c)) push('op', c, pos);
    else if (UNICODE[c]) push(UNICODE[c][0], UNICODE[c][1], pos);
    else throw new ParseError(`Unexpected character '${c}'`, pos);
  }
  return splitRuns(tokens);
}

/**
 * Pure function. Replaces each run of adjacent plain-letter tokens by its pieces (see splitLetterRun): built-in names
 * become `fn` tokens, `for` a `kw` token, the rest stay single letters. A letter right after ^ or _ is a one-letter
 * script (TeX rule) and never joins a run; an explicit space or a \mathrm{d} also breaks runs.
 *
 * @param {object[]} tokens
 * @returns {object[]}
 * @example splitRuns(tokenize('xsinx')).map(t => t.kind) // ['letter', 'fn', 'letter']
 */
function splitRuns(tokens) {
  const out = [];
  const isRunLetter = t => t && t.kind === 'letter' && !t.solo;
  for (let i = 0; i < tokens.length;) {
    const prev = tokens[i - 1];
    if (!isRunLetter(tokens[i]) || (prev && prev.kind === 'op' && (prev.value === '^' || prev.value === '_'))) {
      out.push(tokens[i++]);
      continue;
    }
    let j = i + 1;
    while (isRunLetter(tokens[j]) && !tokens[j].gap) j++;
    let k = i;
    for (const word of splitLetterRun(tokens.slice(i, j).map(t => t.value).join(''))) {
      const first = tokens[k], last = tokens[k + word.length - 1];
      out.push(word.length === 1 ? first : {kind: KEYWORDS.includes(word) ? 'kw' : 'fn', value: word, pos: first.pos,
        end: last.end, gap: first.gap, text: word});
      k += word.length;
    }
    i = j;
  }
  return out;
}

/**
 * Pure function. True for a parsed node that is a condition (comparison, or conditions joined by commas).
 *
 * @param {object} node
 * @returns {boolean}
 * @example isCondition(cmp(['<'], [sym('x'), num(0)])) // true
 */
const isCondition = node => node.type === 'cmp' || node.type === 'and';

/**
 * Pure function. One condition, or several joined into an `and` node.
 *
 * @param {object[]} conds
 * @returns {object}
 * @example joinConditions([sym('a')]) // {type: 'sym', name: 'a'}
 */
const joinConditions = conds => conds.length === 1 ? conds[0] : {type: 'and', args: conds};

/**
 * Pure function. True when a node is the literal -1 (as in \sin^{-1}).
 *
 * @param {object} node
 * @returns {boolean}
 * @example isMinusOne(neg(num(1))) // true
 */
const isMinusOne = node => node.type === 'neg' && node.arg.type === 'num' && node.arg.value === 1;

/**
 * Recursive-descent parser over the token list. Its only state is the cursor and two context flags, all private to
 * one parseLatex call.
 */
class Parser {
  /**
   * Pure function. Sets up a parse of `tokens`.
   *
   * @param {object[]} tokens
   * @param {number} length - source length (error position at the end)
   * @example new Parser([], 0).i // 0
   */
  constructor(tokens, length) {
    this.tokens = tokens;
    this.length = length;
    this.i = 0;
    this.depth = 0;
    this.barDepth = 0; // open |...| bars: a | in operator position closes one
    this.stopAtDiff = false; // inside an integral body: stop at "d<var>"
  }

  /** Query. The token `k` ahead of the cursor. @param {number} [k] @returns {object|undefined} */
  peek(k = 0) { return this.tokens[this.i + k]; }

  /** Command (advances the cursor). The current token. @returns {object} */
  next() { return this.tokens[this.i++]; }

  /** Query. Is the token `k` ahead of this kind? @param {string} kind @param {number} [k] @returns {boolean} */
  isKind(kind, k = 0) { return this.peek(k)?.kind === kind; }

  /** Query. Is the token `k` ahead this operator? @param {string} value @param {number} [k] @returns {boolean} */
  isOp(value, k = 0) { const t = this.peek(k); return t?.kind === 'op' && t.value === value; }

  /** Query. Is the token `k` ahead the letter `ch`? @param {string} ch @param {number} [k] @returns {boolean} */
  isLetter(ch, k = 0) { const t = this.peek(k); return t?.kind === 'letter' && t.value === ch; }

  /** Query. Is the current token an opening bracket of this kind? @param {string} delim @returns {boolean} */
  isOpen(delim) { const t = this.peek(); return t?.kind === 'open' && t.value === delim; }

  /** Query. At a closing bracket or the end? @returns {boolean} */
  atClose() { return !this.peek() || this.isKind('close'); }

  /** Command (advances the cursor). Consumes the operator if present. @param {string} value @returns {boolean} */
  eatOp(value) { if (!this.isOp(value)) return false; this.i++; return true; }

  /** Query. At "d<var>" (the end of an integral)? @returns {boolean} */
  atDifferential() { return this.isLetter('d') && (this.isKind('letter', 1) || this.isKind('name', 1)); }

  /**
   * Query. Throws a ParseError at `token` (or at the end of the input).
   *
   * @param {string} message
   * @param {object} [token]
   * @returns {never}
   */
  fail(message, token = this.peek()) { throw new ParseError(message, token ? token.pos : this.length); }

  /** Query. Throws the "Unexpected ..." error for `token`. @param {object} [token] @returns {never} */
  unexpected(token = this.peek()) {
    if (!token) this.fail('Incomplete expression');
    if (token.kind === 'op' && token.value === '!=') this.fail("'≠' is not supported", token);
    if (token.kind === 'op' && token.value === '->') this.fail('Actions (→) are not supported', token);
    this.fail(`Unexpected '${token.text}'`, token);
  }

  /** Command (tracks nesting depth). Runs `fn` one level deeper. @param {() => object} fn @returns {object} */
  nested(fn) {
    if (++this.depth > MAX_NESTING) this.fail('Expression is nested too deeply');
    const result = fn();
    this.depth--;
    return result;
  }

  /** Command (saves and restores context flags). Runs `fn` for bracket contents. @param {() => *} fn @returns {*} */
  inGroup(fn) {
    const saved = [this.barDepth, this.stopAtDiff];
    this.barDepth = 0;
    this.stopAtDiff = false;
    const result = this.nested(fn);
    [this.barDepth, this.stopAtDiff] = saved;
    return result;
  }

  /** Command (advances the cursor). statement := comparison (\sim comparison)? @returns {object} */
  parseStatement() {
    const left = this.parseComparison();
    if (!this.eatOp('~')) return left;
    return {type: 'regress', left, right: this.parseComparison()};
  }

  /** Command (advances the cursor). Conditions joined by \land ("and"): 0<x<3 \land y<x. @returns {object} */
  parseComparison() {
    const first = this.parseChain();
    if (!this.isOp('and')) return first;
    const conds = [first];
    while (this.eatOp('and')) conds.push(this.parseChain());
    if (!conds.every(isCondition)) this.fail("'and' joins conditions, like x>0 and y<1");
    return joinConditions(conds);
  }

  /** Command (advances the cursor). Chained comparison: a < b <= c. @returns {object} */
  parseChain() {
    const args = [this.parseAdditive()], ops = [];
    while (this.isKind('op') && CMP_OPS.has(this.peek().value)) {
      ops.push(this.next().value);
      args.push(this.parseAdditive());
    }
    return ops.length ? cmp(ops, args) : args[0];
  }

  /** Command (advances the cursor). Terms joined by + and -. @returns {object} */
  parseAdditive() {
    let node = this.parseMultiplicative();
    while (this.isOp('+') || this.isOp('-')) node = bin(this.next().value, node, this.parseMultiplicative());
    return node;
  }

  /** Command (advances the cursor). Factors joined by * / \cdot or juxtaposition. @returns {object} */
  parseMultiplicative() {
    let node = this.parseUnary();
    for (;;) {
      if (this.isOp('*') || this.isOp('/')) node = bin(this.next().value, node, this.parseUnary());
      else if (this.startsFactor(false)) node = bin('*', node, this.parsePower());
      else return node;
    }
  }

  /** Command (advances the cursor). Leading unary minus / plus. @returns {object} */
  parseUnary() {
    if (this.eatOp('-')) return neg(this.nested(() => this.parseUnary()));
    if (this.eatOp('+')) return this.nested(() => this.parseUnary());
    return this.parsePower();
  }

  /** Command (advances the cursor). A primary with its postfix operators. @returns {object} */
  parsePower() { return this.parsePostfix(this.parsePrimary()); }

  /**
   * Query. Can the current token start a juxtaposed factor (implicit multiplication)?
   *
   * @param {boolean} stopAtFn - inside a parenthesis-free function argument: function names, sums and braces stop it
   * @returns {boolean}
   */
  startsFactor(stopAtFn) {
    const t = this.peek();
    if (!t) return false;
    switch (t.kind) {
      case 'digit': case 'name': case 'lgroup': return true;
      case 'dot': return this.isKind('digit', 1);
      case 'letter': return !(this.stopAtDiff && this.atDifferential());
      case 'fn': return !stopAtFn;
      case 'open': return !(stopAtFn && t.value === '{');
      case 'bar': return this.barDepth === 0;
      case 'cmd': return FACTOR_COMMANDS.has(t.value) && !(stopAtFn && PREFIX_COMMANDS.has(t.value));
      default: return false;
    }
  }

  /** Command (advances the cursor). Applies ^, !, .x/.y and [index] to `node`. @param {object} node @returns {object} */
  parsePostfix(node) {
    for (;;) {
      if (this.isOp('^')) node = this.parsePowerChain(node);
      else if (this.eatOp('!')) node = {type: 'factorial', arg: node};
      else if (this.isKind('cmd') && this.peek().value === 'circ') { this.i++; node = bin('*', node, DEGREE); }  // 30° (MathLive writes \degree)
      else if (this.isKind('dot') && this.isKind('letter', 1)) {
        const name = this.peek(1).value;
        if (name !== 'x' && name !== 'y') this.fail(`Unknown member .${name}`, this.peek(1));
        this.i += 2;
        node = {type: 'member', object: node, name};
      } else if (this.isOpen('[') && INDEXABLE.has(node.type)) {
        const index = this.parseList();
        node = {type: 'index', object: node, index: index.type === 'list' && index.items.length === 1 ? index.items[0] : index};
      } else return node;
    }
  }

  /**
   * Query. Matches a script at offset `k` made only of tokens satisfying `pred`: either one bare token or a {group}.
   *
   * @param {number} k
   * @param {(t: object) => boolean} pred
   * @returns {{length: number, count: number}|null} tokens spanned and tokens matched
   */
  scriptSpan(k, pred) {
    const t = this.peek(k);
    if (!t) return null;
    if (t.kind !== 'lgroup') return pred(t) ? {length: 1, count: 1} : null;
    let j = k + 1;
    while (this.peek(j) && pred(this.peek(j))) j++;
    return j > k + 1 && this.isKind('rgroup', j) ? {length: j - k + 1, count: j - k - 1} : null;
  }

  /** Command (advances the cursor). base ^ a ^ b ... (right-assoc), and ^{\circ} or \degree degrees. @param {object} base @returns {object} */
  parsePowerChain(base) {
    const isDegree = t => t.kind === 'cmd' && t.value === 'circ';
    const exponents = [];
    while (this.isOp('^') && !this.scriptSpan(1, isDegree)) {
      this.i++;
      exponents.push(this.parseScriptArg('exponent'));
    }
    let node = exponents.length ? bin('^', base, exponents.reduceRight((acc, e) => bin('^', e, acc))) : base;
    const degree = this.isOp('^') && this.scriptSpan(1, isDegree);
    if (degree) {
      if (degree.count !== 1) this.fail("Unexpected '\\circ'", this.peek(1));
      this.i += 1 + degree.length;
      node = bin('*', node, DEGREE);
    }
    return node;
  }

  /**
   * Command (advances the cursor). A TeX argument: a {group}, or one token (digit, letter, command). Also accepts a
   * leading minus (2^-1) and a bracket (e^(x+1)), generously.
   *
   * @param {string} what - for the error message, e.g. "argument of \\frac"
   * @returns {object}
   */
  parseScriptArg(what) {
    return this.nested(() => {
      const t = this.peek();
      if (!t) this.fail(`Missing ${what}`);
      if (t.kind === 'op' && t.value === '-') { this.i++; return neg(this.parseScriptArg(what)); }
      if (t.kind === 'lgroup') return this.parseGroup(what);
      if (t.kind === 'digit') { this.i++; return num(Number(t.value)); }
      if (t.kind === 'letter' || t.kind === 'name') { this.i++; return sym(t.value); }
      if (t.kind === 'cmd' || t.kind === 'fn' || t.kind === 'open') return this.parsePrimary();
      this.fail(`Missing ${what}`);
    });
  }

  /** Command (advances the cursor). A TeX {group} used as grouping. @param {string} what @returns {object} */
  parseGroup(what) {
    const open = this.next();
    if (this.isKind('rgroup')) this.fail(`Missing ${what}`);
    const node = this.inGroup(() => this.parseStatement());
    if (!this.isKind('rgroup')) this.peek() ? this.unexpected() : this.fail('Missing closing }', open);
    this.i++;
    return node;
  }

  /** Command (advances the cursor). One operand. @returns {object} */
  parsePrimary() {
    return this.nested(() => {
      const t = this.peek();
      if (!t) this.fail('Incomplete expression');
      switch (t.kind) {
        case 'digit': case 'dot': return this.parseNumber();
        case 'letter': case 'name': return this.parseName();
        case 'fn': return this.parseFunction();
        case 'open': return this.parseBracket();
        case 'bar': return this.parseBarAbs();
        case 'lgroup': return this.parseGroup('value');
        case 'cmd': return this.parseCommand();
      }
      this.unexpected(t);
    });
  }

  /** Command (advances the cursor). 3, 3.14, .5 @returns {object} */
  parseNumber() {
    let text = '';
    while (this.isKind('digit')) text += this.next().value;
    if (this.isKind('dot') && this.isKind('digit', 1)) {
      text += this.next().value;
      while (this.isKind('digit')) text += this.next().value;
    }
    if (!text) this.unexpected();
    return num(Number(text));
  }

  /** Command (advances the cursor). The text of a subscript: a_{1}, x_{12}, a_{bc}, a_1. @returns {string} */
  parseSubscriptText() {
    const piece = t => ['digit', 'letter', 'name', 'fn', 'kw'].includes(t?.kind) ? t.value : null;
    const t = this.peek();
    if (t?.kind === 'lgroup') {
      this.i++;
      let text = '';
      while (piece(this.peek()) !== null) text += piece(this.next());
      if (!this.peek()) this.fail('Missing closing }', t);
      if (!text || !this.isKind('rgroup')) this.fail('Subscripts may only contain letters and digits');
      this.i++;
      return text;
    }
    if (piece(t) === null) this.fail('Missing subscript');
    this.i++;
    return t.value;
  }

  /** Command (advances the cursor). A variable, or a user function call f(x), f'(x), f_1(x). @returns {object} */
  parseName() {
    let name = this.next().value;
    if (this.eatOp('_')) name += '_' + this.parseSubscriptText();
    const isPrime = t => t.kind === 'op' && t.value === "'";
    let prime = 0;
    for (;;) {
      if (this.eatOp("'")) { prime++; continue; }
      const span = this.isOp('^') && this.scriptSpan(1, isPrime);
      if (!span) break;
      this.i += 1 + span.length;
      prime += span.count;
    }
    if (this.isOpen('(') && !CONSTANT_NAMES.includes(name)) return call(name, this.parseArgs(name), prime ? {prime} : {});
    if (prime) this.fail(`Expected ( after ${name}${"'".repeat(prime)}`);
    return sym(name);
  }

  /** Command (advances the cursor). A parenthesised, non-empty argument list. @param {string} name @returns {object[]} */
  parseArgs(name) {
    const open = this.next();
    const args = this.inGroup(() => this.parseItems(open));
    if (!args.length) this.fail(`Missing argument of ${name}`, open);
    return args;
  }

  /** Command (advances the cursor). Comma-separated items up to the bracket closing `open`. @param {object} open @returns {object[]} */
  parseItems(open) {
    const items = [];
    if (!this.atClose()) {
      do items.push(this.parseComparison()); while (this.eatOp(','));
    }
    this.expectClose(open);
    return items;
  }

  /** Command (advances the cursor). Consumes the bracket that closes `open`, or throws. @param {object} open @returns {void} */
  expectClose(open) {
    const t = this.peek();
    if (!t) this.fail('Missing closing bracket', open);
    if (t.kind === 'bar' && open.value === '|') { this.i++; return; }
    if (t.kind !== 'close') this.unexpected(t);
    if (t.value !== open.value && t.value !== '.' && open.value !== '.') this.fail('Mismatched brackets', t);
    this.i++;
  }

  /** Command (advances the cursor). (..), [..], \{..\}, \left|..\right|, floor, ceil. @returns {object} */
  parseBracket() {
    const open = this.peek();
    switch (open.value) {
      case '[': return this.parseList();
      case '{': return this.parsePiecewise();
      case '|': return this.parseDelimitedCall('abs');
      case 'floor': return this.parseDelimitedCall('floor');
      case 'ceil': return this.parseDelimitedCall('ceil');
    }
    this.i++;
    const items = this.inGroup(() => this.parseItems(open));
    if (!items.length) this.fail('Empty parentheses', open);
    if (items.length === 1) return items[0];
    if (items.length === 2) return {type: 'point', items};
    this.fail('A point has 2 coordinates', open);
  }

  /** Command (advances the cursor). \left| x \right| -> abs(x) and the like. @param {string} name @returns {object} */
  parseDelimitedCall(name) {
    const open = this.next();
    const arg = this.inGroup(() => this.parseAdditive());
    this.expectClose(open);
    return call(name, [arg]);
  }

  /** Command (advances the cursor). Plain bars |x|, nested sensibly: ||x|-2|. @returns {object} */
  parseBarAbs() {
    const open = this.next();
    const saved = this.stopAtDiff;
    this.stopAtDiff = false;
    this.barDepth++;
    const arg = this.nested(() => this.parseAdditive());
    this.barDepth--;
    this.stopAtDiff = saved;
    if (!this.isKind('bar')) this.peek() ? this.unexpected() : this.fail('Missing closing |', open);
    this.i++;
    return call('abs', [arg]);
  }

  /** Command (advances the cursor). List, range or comprehension in [ ]. @returns {object} */
  parseList() {
    const open = this.next();
    return this.inGroup(() => {
      const items = [];
      let ellipsisAt = -1;
      while (!this.atClose()) {
        if (this.isKind('ellipsis')) {
          if (ellipsisAt >= 0) this.fail("Only one '...' is allowed");
          ellipsisAt = items.length;
          this.i++;
          this.eatOp(',');
          continue;
        }
        items.push(this.parseComparison());
        if (this.isKind('kw')) {
          if (items.length !== 1 || ellipsisAt >= 0) this.unexpected();
          return this.parseComprehension(open, items[0]);
        }
        if (!this.eatOp(',') && !this.isKind('ellipsis')) break;
      }
      this.expectClose(open);
      if (ellipsisAt < 0) return {type: 'list', items};
      if (items.length === 2 && ellipsisAt === 1) return {type: 'range', start: items[0], step: null, end: items[1]};
      if (items.length === 3 && ellipsisAt === 2) {
        return {type: 'range', start: items[0], step: bin('-', items[1], items[0]), end: items[2]};
      }
      this.fail('Ranges look like [1...10] or [1,3,...,11]', open);
    });
  }

  /** Command (advances the cursor). The "for n=L, m=M]" part of a comprehension. @param {object} open @param {object} body @returns {object} */
  parseComprehension(open, body) {
    this.i++; // for
    const bindings = [];
    do {
      const t = this.peek();
      if (t?.kind !== 'letter' && t?.kind !== 'name') this.fail("Expected a variable after 'for'");
      this.i++;
      const name = this.eatOp('_') ? t.value + '_' + this.parseSubscriptText() : t.value;
      if (!this.eatOp('=')) this.fail(`Expected '=' after ${name}`);
      bindings.push({name, list: this.parseAdditive()});
    } while (this.eatOp(','));
    this.expectClose(open);
    return {type: 'comprehension', body, bindings};
  }

  /**
   * Command (advances the cursor). \{cond: value, ..., otherwise\} or a restriction \{0<x<2\}. Bare conditions before a
   * colon join it with `and`; bare conditions elsewhere are a case with value 1.
   *
   * @returns {object}
   */
  parsePiecewise() {
    const open = this.next();
    return this.inGroup(() => {
      if (this.atClose()) this.fail('Empty braces', open);
      const cases = [];
      let pending = [], otherwise = null;
      const flush = () => { if (pending.length) cases.push({cond: joinConditions(pending), value: num(1)}); pending = []; };
      do {
        if (otherwise) this.fail('Only the last piece may omit a condition');
        const first = this.parseComparison();
        if (this.eatOp(':')) {
          cases.push({cond: joinConditions([...pending, first]), value: this.parseComparison()});
          pending = [];
        } else if (isCondition(first)) pending.push(first);
        else { flush(); otherwise = first; }
      } while (this.eatOp(','));
      this.expectClose(open);
      flush();
      if (!cases.length) this.fail('Braces need a condition, like \\{x<1\\}', open);
      return {type: 'piecewise', cases, otherwise};
    });
  }

  /** Command (advances the cursor). \sin x, \sin^{2}x, \sin^{-1}x, \log_{2}8, \max(a,b). @returns {object} */
  parseFunction() {
    const t = this.next();
    let name = t.value;
    const extra = {};
    for (;;) {
      if (this.eatOp('^')) {
        const power = this.parseScriptArg(`exponent of ${name}`);
        if (!isMinusOne(power)) extra.power = power;
        else if (BUILTINS.has('arc' + name)) name = 'arc' + name;
        else this.fail(`${name} has no inverse function`, t);
      } else if (this.eatOp('_')) extra.base = this.parseScriptArg(`base of ${name}`);
      else break;
    }
    if (extra.base && name !== 'log') this.fail('Only log takes a base', t);
    if (this.isOpen('(')) return call(name, this.parseArgs(name), extra);
    return call(name, [this.parseFnArgument(name)], extra);
  }

  /**
   * Command (advances the cursor). A function argument without parentheses: the following implicit product, stopping
   * at the next function name or explicit operator. \sin 2x -> sin(2x); \sin x\cos x -> sin(x) cos(x).
   *
   * @param {string} name - for the error message
   * @returns {object}
   */
  parseFnArgument(name) {
    return this.nested(() => {
      if (this.eatOp('-')) return neg(this.parseFnArgument(name));
      if (!this.startsFactor(false)) this.fail(`Missing argument of ${name}`);
      let node = this.parsePower();
      while (this.startsFactor(true)) node = bin('*', node, this.parsePower());
      return node;
    });
  }

  /** Command (advances the cursor). The body of a sum, product or derivative: a multiplicative term. @param {string} what @returns {object} */
  parseBody(what) {
    if (!this.startsFactor(false) && !this.isOp('-')) this.fail(`Missing body of ${what}`);
    return this.parseMultiplicative();
  }

  /** Command (advances the cursor). \frac, \sqrt, \binom, \int, \sum, \prod, \infty. @returns {object} */
  parseCommand() {
    const t = this.next();
    switch (t.value) {
      case 'frac': return this.tryDerivative() ?? bin('/', this.parseScriptArg('argument of \\frac'),
        this.parseScriptArg('argument of \\frac'));
      case 'sqrt': {
        if (!this.isOpen('[')) return call('sqrt', [this.parseScriptArg('argument of \\sqrt')]);
        const open = this.next();
        const index = this.inGroup(() => this.parseAdditive());
        this.expectClose(open);
        return call('nthroot', [this.parseScriptArg('argument of \\sqrt'), index]);
      }
      case 'binom': return call('nCr', [this.parseScriptArg('argument of \\binom'), this.parseScriptArg('argument of \\binom')]);
      case 'int': return this.parseIntegral(t);
      case 'sum': case 'prod': return this.parseSumProd(t);
      case 'infty': return num(Infinity);
    }
    this.unexpected(t);
  }

  /** Command (advances the cursor). The _{..} and ^{..} limits of \int, \sum, \prod, in either order. @returns {{lower?: object, upper?: object}} */
  parseLimits() {
    const limits = {};
    for (;;) {
      const key = this.isOp('_') ? 'lower' : this.isOp('^') ? 'upper' : null;
      if (!key) return limits;
      if (limits[key]) this.fail(key === 'lower' ? 'Double subscript' : 'Double superscript');
      this.i++;
      limits[key] = this.parseScriptArg(key === 'lower' ? 'lower limit' : 'upper limit');
    }
  }

  /** Command (advances the cursor). \sum_{n=1}^{N} body and \prod. @param {object} t - the command token @returns {object} */
  parseSumProd(t) {
    const {lower, upper} = this.parseLimits();
    if (!lower || !upper) this.fail(`\\${t.value} needs limits like _{n=1}^{10}`, t);
    if (lower.type !== 'cmp' || lower.ops.length !== 1 || lower.ops[0] !== '=' || lower.args[0].type !== 'sym') {
      this.fail(`The lower limit of \\${t.value} must look like n=1`, t);
    }
    const body = this.parseBody(`\\${t.value}`);
    return {type: t.value, var: lower.args[0].name, lower: lower.args[1], upper, body};
  }

  /** Command (advances the cursor). \int_{a}^{b} body dt; the body runs until "d<var>". @param {object} t @returns {object} */
  parseIntegral(t) {
    const {lower, upper} = this.parseLimits();
    if (!lower || !upper) this.fail('Only definite integrals are supported', t);
    let body = num(1);
    if (!this.atDifferential()) {
      const saved = this.stopAtDiff;
      this.stopAtDiff = true;
      body = this.nested(() => this.parseAdditive());
      this.stopAtDiff = saved;
    }
    if (!this.atDifferential()) this.fail('Missing dx at the end of the integral');
    this.i++;
    const v = this.next();
    const name = this.eatOp('_') ? v.value + '_' + this.parseSubscriptText() : v.value;
    return {type: 'integral', lower, upper, body, var: name};
  }

  /**
   * Command (advances the cursor only on success). Matches the operator of \frac{d}{dx} or \frac{d^{2}}{dx^{2}} and
   * parses the following body. Returns null (cursor restored) when the \frac is an ordinary fraction.
   *
   * @returns {object|null}
   */
  tryDerivative() {
    const start = this.i;
    const top = this.matchDiffNumerator();
    const bottom = top !== null && this.matchDiffDenominator();
    if (!bottom) { this.i = start; return null; }
    if (bottom.order !== top) this.fail('The orders of d and dx do not match', this.tokens[start]);
    return {type: 'deriv', body: this.parseBody('the derivative'), var: bottom.name, order: top};
  }

  /** Command (advances the cursor). Matches {d}, {d^{n}} or a bare d. @returns {number|null} the order */
  matchDiffNumerator() {
    const braced = this.isKind('lgroup');
    if (braced) this.i++;
    if (!this.isLetter('d')) return null;
    this.i++;
    let order = 1;
    if (braced && this.eatOp('^')) order = this.matchOrder();
    if (!braced) return order;
    if (order === null || !this.isKind('rgroup')) return null;
    this.i++;
    return order;
  }

  /** Command (advances the cursor). Matches {dx}, {d\theta}, {dx^{2}}. @returns {{name: string, order: number}|null} */
  matchDiffDenominator() {
    if (!this.isKind('lgroup') || !this.isLetter('d', 1) || !(this.isKind('letter', 2) || this.isKind('name', 2))) return null;
    this.i += 2;
    let name = this.next().value;
    if (this.eatOp('_')) name += '_' + this.parseSubscriptText();
    const order = this.eatOp('^') ? this.matchOrder() : 1;
    if (order === null || !this.isKind('rgroup')) return null;
    this.i++;
    return {name, order};
  }

  /** Command (advances the cursor). A positive integer script: 2 or {12}. @returns {number|null} */
  matchOrder() {
    const span = this.scriptSpan(0, t => t.kind === 'digit');
    if (!span) return null;
    const digits = this.tokens.slice(this.i, this.i + span.length).filter(t => t.kind === 'digit').map(t => t.value).join('');
    this.i += span.length;
    return Number(digits) || null;
  }
}

/**
 * Pure function. Parses one expression row of LaTeX into an AST node (ast.js). Empty or whitespace-only input gives
 * null. Invalid input throws ParseError with a short message and a character position.
 *
 * @param {string} latex
 * @returns {object|null}
 * @example parseLatex('2x') // {type: 'bin', op: '*', left: {type: 'num', value: 2}, right: {type: 'sym', name: 'x'}}
 * @example parseLatex('\\sin x\\cos x') // sin(x) * cos(x), as bin('*', call('sin', [x]), call('cos', [x]))
 * @example parseLatex('   ') // null
 */
export function parseLatex(latex) {
  const source = latex ?? '';
  const tokens = tokenize(source);
  if (!tokens.length) return null;
  const parser = new Parser(tokens, source.length);
  const node = parser.parseStatement();
  if (parser.peek()) parser.unexpected();
  return node;
}
