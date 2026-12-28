// Tokenizer + recursive-descent parser for the Penguin Graph expression language.
// Produces a plain-object AST. Missing closing brackets at the end of input are closed automatically.

import { GREEK, GREEK_CHARS, CONSTS, FUNC_NAMES, canonicalFunc, REL_OPS } from './names.js';

export class ParseError extends Error {
  constructor(msg, pos) {
    super(msg);
    this.pos = pos ?? 0;
  }
}

const SUPERS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
const NUM_RE = /^(?:\d+(?:\.(?!\.)\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;
const WORD_RE = /^[A-Za-z]+/;
const SUB_RE = /^_(\{[^}]*\}|\d+|[A-Za-z])/;
const DDX_RE = /^d\s*\/\s*d([A-Za-z])(?![A-Za-z0-9])/;

function baseKnown() {
  const s = new Set(FUNC_NAMES);
  for (const k of Object.keys(GREEK)) s.add(k);
  for (const k of Object.keys(CONSTS)) s.add(k);
  return s;
}
const BASE_KNOWN = baseKnown();

function splitWord(word, sub, known) {
  const full = sub ? `${word}_${sub}` : word;
  if (!sub && (BASE_KNOWN.has(word) || known.names.has(word) || known.funcs.has(word))) return [word];
  if (sub && known.names.has(full)) return [full];
  const isKnown = (w) => BASE_KNOWN.has(w) || known.names.has(w) || known.funcs.has(w);
  if (!sub && word.length === 1) return [word];
  const parts = [];
  let k = 0;
  while (k < word.length) {
    let best = 0;
    for (let len = word.length - k; len >= 2; len--) {
      if (isKnown(word.slice(k, k + len))) { best = len; break; }
    }
    if (!best) best = 1;
    parts.push(word.slice(k, k + best));
    k += best;
  }
  if (sub) parts[parts.length - 1] += '_' + sub;
  return parts;
}

export function tokenize(src, known) {
  const toks = [];
  const n = src.length;
  let i = 0;
  const push = (t, v, pos, extra) => toks.push({ t, v, pos, end: pos, ...extra });
  while (i < n) {
    const c = src[i];
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
    const rest = src.slice(i);
    let m;
    if (c === 'd' && (m = DDX_RE.exec(rest))) {
      push('ddx', m[1], i);
      toks[toks.length - 1].end = i + m[0].length;
      i += m[0].length;
      continue;
    }
    if ((m = NUM_RE.exec(rest))) {
      push('num', parseFloat(m[0]), i, { s: m[0] });
      toks[toks.length - 1].end = i + m[0].length;
      i += m[0].length;
      continue;
    }
    if (GREEK_CHARS[c] || /[A-Za-z]/.test(c)) {
      let word;
      const start = i;
      if (GREEK_CHARS[c]) { word = GREEK_CHARS[c]; i++; }
      else {
        word = WORD_RE.exec(rest)[0]; i += word.length;
        const dm = /^\d+/.exec(src.slice(i));
        if (dm && (BASE_KNOWN.has(word + dm[0]) || known.names.has(word + dm[0]) || known.funcs.has(word + dm[0]))) { word += dm[0]; i += dm[0].length; }
      }
      let sub = null;
      const sm = SUB_RE.exec(src.slice(i));
      if (sm) { sub = sm[1].startsWith('{') ? sm[1].slice(1, -1).replace(/\s+/g, '') : sm[1]; i += sm[0].length; }
      let primes = 0;
      while (src[i] === "'" || src[i] === '′') { primes++; i++; }
      const parts = splitWord(word, sub, known);
      parts.forEach((p, idx) => {
        push('w', p, start, { primes: idx === parts.length - 1 ? primes : 0 });
        toks[toks.length - 1].end = i;
      });
      continue;
    }
    if (c === '√') { push('w', 'sqrt', i); toks[toks.length - 1].end = i + 1; i++; continue; }
    if (c === '∞') { push('w', 'inf', i); toks[toks.length - 1].end = i + 1; i++; continue; }
    if (SUPERS[c] !== undefined || c === '⁻') {
      push('op', '^', i);
      let j = i;
      if (src[j] === '⁻') { push('op', '-', j); j++; }
      let digits = '';
      while (j < n && SUPERS[src[j]] !== undefined) { digits += SUPERS[src[j]]; j++; }
      if (!digits) throw new ParseError("Expected a superscript digit after '⁻'", i);
      push('num', Number(digits), i, { s: digits });
      i = j;
      continue;
    }
    if (rest.startsWith('...') || c === '…') {
      const len = c === '…' ? 1 : 3;
      push('op', '...', i); toks[toks.length - 1].end = i + len; i += len; continue;
    }
    const two = rest.slice(0, 2);
    if (two === '<=' || two === '>=' || two === '==') {
      push('op', two === '==' ? '=' : two, i); toks[toks.length - 1].end = i + 2; i += 2; continue;
    }
    const map = { '≤': '<=', '≥': '>=', '·': '*', '×': '*', '÷': '/', '−': '-', '–': '-', '∙': '*' };
    const op = map[c] || c;
    if ('+-*/^()[]{},:=<>!~|.°'.includes(op) || op === '<=' || op === '>=') {
      push('op', op, i); toks[toks.length - 1].end = i + 1; i++; continue;
    }
    throw new ParseError(`Unexpected character '${c}'`, i);
  }
  toks.push({ t: 'eof', v: '', pos: n, end: n });
  return toks;
}

class Parser {
  constructor(toks, known, src) {
    this.toks = toks; this.i = 0; this.known = known; this.src = src; this.absDepth = 0;
  }
  peek(k = 0) { return this.toks[Math.min(this.i + k, this.toks.length - 1)]; }
  next() { return this.toks[this.i++]; }
  isOp(v, k = 0) { const t = this.peek(k); return t.t === 'op' && t.v === v; }
  atEof() { return this.peek().t === 'eof'; }
  err(msg, tok) { throw new ParseError(msg, (tok || this.peek()).pos); }
  expectClose(v) {
    if (this.isOp(v)) { this.next(); return; }
    if (this.atEof()) return;
    const t = this.peek();
    this.err(`Expected '${v}' but found '${t.t === 'num' ? t.s : t.v}'`);
  }
  isFunc(name) {
    return FUNC_NAMES.has(name) || this.known.funcs.has(name);
  }

  parseStatement() {
    if (this.atEof()) this.err('Empty expression');
    const body = this.parseRelOrTilde();
    const restrict = [];
    while (this.isOp('{')) {
      this.next();
      restrict.push(...this.parseCondList());
      this.expectClose('}');
    }
    if (!this.atEof()) {
      const t = this.peek();
      this.err(`Unexpected '${t.t === 'num' ? t.s : t.v}'`);
    }
    return { body, restrict };
  }
  parseRelOrTilde() {
    const a = this.parseExpr();
    if (this.isOp('~')) {
      this.next();
      const b = this.parseExpr();
      return { t: 'tilde', a, b };
    }
    return this.parseRelRest(a);
  }
  parseRelation() { return this.parseRelRest(this.parseExpr()); }
  parseRelRest(first) {
    const ops = [], args = [first];
    for (;;) {
      const t = this.peek();
      if (t.t === 'op' && REL_OPS.has(t.v)) { this.next(); ops.push(t.v); args.push(this.parseExpr()); }
      else break;
    }
    if (!ops.length) return first;
    return { t: 'rel', ops, args };
  }
  parseCondList() {
    const out = [];
    for (;;) {
      out.push(this.parseRelation());
      if (this.isOp(',')) { this.next(); continue; }
      break;
    }
    return out;
  }
  parseExpr() { return this.parseAdd(); }
  parseAdd() {
    let a = this.parseMul();
    for (;;) {
      const t = this.peek();
      if (t.t === 'op' && (t.v === '+' || t.v === '-')) {
        this.next();
        const b = this.parseMul();
        a = { t: 'bin', op: t.v, a, b };
      } else break;
    }
    return a;
  }
  startsFactor(t) {
    if (t.t === 'w' || t.t === 'ddx') return true;
    if (t.t === 'op') {
      if (t.v === '(') return true;
      if (t.v === '|') return this.absDepth === 0;
    }
    return false;
  }
  parseMul() {
    let a = this.parseUnary();
    for (;;) {
      const t = this.peek();
      if (t.t === 'op' && (t.v === '*' || t.v === '/')) {
        this.next();
        const b = this.parseUnary();
        a = { t: 'bin', op: t.v, a, b };
      } else if (this.startsFactor(t)) {
        const b = this.parsePower();
        a = { t: 'bin', op: '*', a, b, imp: true };
      } else break;
    }
    return a;
  }
  parseUnary() {
    if (this.isOp('-')) { this.next(); return { t: 'neg', a: this.parseUnary() }; }
    if (this.isOp('+')) { this.next(); return this.parseUnary(); }
    return this.parsePower();
  }
  parsePower() {
    const base = this.parsePostfix();
    if (this.isOp('^')) {
      this.next();
      const e = this.parseExponent();
      return { t: 'bin', op: '^', a: base, b: e };
    }
    return base;
  }
  parseExponent() {
    if (this.isOp('-')) { this.next(); return { t: 'neg', a: this.parseExponent() }; }
    if (this.isOp('+')) { this.next(); return this.parseExponent(); }
    if (this.isOp('{')) {
      this.next();
      const e = this.parseExpr();
      this.expectClose('}');
      return { t: 'paren', a: e, brace: true };
    }
    return this.parsePower();
  }
  parseFuncOperand() {
    if (this.isOp('-')) { this.next(); return { t: 'neg', a: this.parseFuncOperand() }; }
    return this.parsePower();
  }
  parsePostfix() {
    let a = this.parsePrimary();
    for (;;) {
      const t = this.peek();
      if (t.t !== 'op') break;
      if (t.v === '!') { this.next(); a = { t: 'fact', a }; continue; }
      if (t.v === '°') { this.next(); a = { t: 'deg', a }; continue; }
      if (t.v === '[' && ['var', 'index', 'paren', 'list', 'call', 'range', 'dot'].includes(a.t)) {
        this.next();
        let idx = this.parseRelation();
        if (this.isOp('...')) {
          this.next();
          idx = { t: 'range', start: idx, next: null, end: this.parseExpr() };
        }
        this.expectClose(']');
        a = { t: 'index', a, i: idx };
        continue;
      }
      if (t.v === '.' && this.peek(1).t === 'w' && (this.peek(1).v === 'x' || this.peek(1).v === 'y')) {
        this.next();
        const k = this.next().v;
        a = { t: 'dot', a, k };
        continue;
      }
      break;
    }
    return a;
  }
  parseArgs() {
    const args = [];
    if (this.isOp(')')) { this.next(); return args; }
    for (;;) {
      args.push(this.parseRelation());
      if (this.isOp(',')) { this.next(); continue; }
      break;
    }
    this.expectClose(')');
    return args;
  }
  parsePrimary() {
    const t = this.peek();
    if (t.t === 'num') {
      this.next();
      return { t: 'num', v: t.v, s: t.s, pos: t.pos, end: t.end };
    }
    if (t.t === 'ddx') {
      this.next();
      const body = this.parsePower();
      return { t: 'deriv', v: t.v, body };
    }
    if (t.t === 'w') {
      this.next();
      const name = canonicalFunc(t.v);
      const lb = /^log_([A-Za-z0-9.]+)$/.exec(t.v);
      if (lb && this.isOp('(')) {
        this.next();
        const args = this.parseArgs();
        const base = /^\d/.test(lb[1]) ? { t: 'num', v: parseFloat(lb[1]), s: lb[1] } : { t: 'var', name: lb[1] };
        return { t: 'call', name: 'log', args: [args[0], base], logBase: true, pow: null, primes: 0 };
      }
      if (this.isFunc(t.v) || this.isFunc(name)) {
        let pow = null;
        if (this.isOp('^')) {
          this.next();
          pow = this.parseExponent();
        }
        let args;
        let cname = name;
        if (pow && pow.t === 'neg' && pow.a.t === 'num' && pow.a.v === 1 && /^(sin|cos|tan|sec|csc|cot|sinh|cosh|tanh)$/.test(name)) {
          cname = 'a' + name; pow = null;
        }
        if (this.isOp('(')) { this.next(); args = this.parseArgs(); }
        else {
          const nt = this.peek();
          const canStart = nt.t === 'num' || nt.t === 'w' || nt.t === 'ddx' ||
            (nt.t === 'op' && (nt.v === '-' || nt.v === '[' || nt.v === '|'));
          if (!canStart) this.err(`'${t.v}' needs an argument, e.g. ${t.v}(x)`, t);
          args = [this.parseFuncOperand()];
        }
        return { t: 'call', name: cname, args, pow, primes: t.primes || 0, user: this.known.funcs.has(t.v) && !FUNC_NAMES.has(t.v) };
      }
      return { t: 'var', name: t.v, pos: t.pos, end: t.end };
    }
    if (t.t === 'op') {
      if (t.v === '(') {
        this.next();
        const first = this.parseRelation();
        if (this.isOp(',')) {
          const items = [first];
          while (this.isOp(',')) { this.next(); items.push(this.parseRelation()); }
          this.expectClose(')');
          return { t: 'tuple', items };
        }
        this.expectClose(')');
        return { t: 'paren', a: first };
      }
      if (t.v === '[') {
        this.next();
        if (this.isOp(']')) { this.next(); return { t: 'list', items: [] }; }
        const items = [];
        for (;;) {
          items.push(this.parseExpr());
          if (this.isOp('...')) {
            this.next();
            const end = this.parseExpr();
            this.expectClose(']');
            if (items.length === 1) return { t: 'range', start: items[0], next: null, end };
            if (items.length === 2) return { t: 'range', start: items[0], next: items[1], end };
            this.err("A range like [1, 3 ... 11] takes at most two start values", t);
          }
          if (this.isOp(',')) { this.next(); continue; }
          break;
        }
        this.expectClose(']');
        return { t: 'list', items };
      }
      if (t.v === '{') {
        this.next();
        return this.parsePiecewise();
      }
      if (t.v === '|') {
        this.next();
        this.absDepth++;
        const a = this.parseExpr();
        this.absDepth--;
        this.expectClose('|');
        return { t: 'call', name: 'abs', args: [a], bars: true, pow: null, primes: 0 };
      }
    }
    if (t.t === 'eof') this.err('Unexpected end of expression');
    this.err(`Unexpected '${t.t === 'num' ? t.s : t.v}'`);
  }
  parsePiecewise() {
    const branches = [];
    let other = null;
    for (;;) {
      if (this.isOp('}')) break;
      const e = this.parseRelation();
      if (this.isOp(':')) {
        this.next();
        const v = this.parseExpr();
        branches.push({ c: e, v });
      } else if (e.t === 'rel') {
        branches.push({ c: e, v: { t: 'num', v: 1, s: '1' } });
      } else {
        other = e;
      }
      if (this.isOp(',')) { this.next(); continue; }
      break;
    }
    this.expectClose('}');
    return { t: 'pw', branches, other };
  }
}

export function emptyKnown() { return { names: new Set(), funcs: new Set() }; }

/** Parse a statement. Throws ParseError. */
export function parse(src, known = emptyKnown()) {
  const toks = tokenize(src, known);
  const p = new Parser(toks, known, src);
  return p.parseStatement();
}

/** Parse a bare expression (no relations); used for table cells, domain bounds. */
export function parseExpression(src, known = emptyKnown()) {
  const r = parse(src, known);
  if (r.body.t === 'rel' || r.body.t === 'tilde' || r.restrict.length) throw new ParseError('Expected a plain expression', 0);
  return r.body;
}

// Pre-scan a line's left-hand side for names it defines (so that word splitting knows them).
const LHS_RE = /^\s*([A-Za-z\u0370-\u03ff]+(?:_(?:\{[^}]*\}|\d+|[A-Za-z]))?)\s*(\(([^()]*)\))?\s*=(?!=)/;
export function scanDefinition(src) {
  const m = LHS_RE.exec(src);
  if (!m) return null;
  let name = m[1];
  name = name.replace(/_\{([^}]*)\}/, '_$1').replace(/[\u0370-\u03ff]/g, (ch) => GREEK_CHARS[ch] || ch);
  if (FUNC_NAMES.has(name) || name === 'x' || name === 'y') return null;
  if (m[2]) {
    const params = m[3].split(',').map((s) => s.trim()).filter(Boolean);
    if (params.every((p) => /^[A-Za-z]+(?:_(?:\{[^}]*\}|\d+|[A-Za-z]))?$/.test(p))) return { name, fn: true, params };
    return null;
  }
  return { name, fn: false };
}

/** Collect free variable names and called user functions of an AST. */
export function freeNames(ast, bound = new Set(), out = { vars: new Set(), fns: new Set() }) {
  const go = (n, b) => {
    if (!n || typeof n !== 'object') return;
    switch (n.t) {
      case 'var': if (!b.has(n.name) && !(n.name in CONSTS)) out.vars.add(n.name); return;
      case 'num': return;
      case 'call': {
        if (n.user || (n.primes > 0)) out.fns.add(n.name);
        if ((n.name === 'sum' || n.name === 'prod' || n.name === 'int') && n.args.length >= 3) {
          // binder forms
          if (n.name === 'int') {
            const v = n.args[3] && n.args[3].t === 'var' ? n.args[3].name : 'x';
            go(n.args[0], b); go(n.args[1], b);
            go(n.args[2], new Set([...b, v]));
            return;
          }
          if (n.args.length === 4 && n.args[0].t === 'var') {
            const v = n.args[0].name;
            go(n.args[1], b); go(n.args[2], b);
            go(n.args[3], new Set([...b, v]));
            return;
          }
        }
        if (n.name === 'deriv' && n.args.length >= 2 && n.args[1].t === 'var') {
          go(n.args[0], b);
          for (let k = 2; k < n.args.length; k++) go(n.args[k], b);
          out.vars.add(n.args[1].name);
          return;
        }
        n.args.forEach((a) => go(a, b));
        if (n.pow) go(n.pow, b);
        return;
      }
      case 'deriv': go(n.body, b); if (!b.has(n.v)) out.vars.add(n.v); return;
      case 'pw': n.branches.forEach((br) => { go(br.c, b); go(br.v, b); }); go(n.other, b); return;
      case 'rel': n.args.forEach((a) => go(a, b)); return;
      case 'tilde': go(n.a, b); go(n.b, b); return;
      case 'tuple': case 'list': n.items.forEach((a) => go(a, b)); return;
      case 'range': go(n.start, b); go(n.next, b); go(n.end, b); return;
      case 'index': go(n.a, b); go(n.i, b); return;
      case 'bin': go(n.a, b); go(n.b, b); return;
      default:
        if (n.a) go(n.a, b);
        if (n.b) go(n.b, b);
    }
  };
  go(ast, bound);
  return out;
}
