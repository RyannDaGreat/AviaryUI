// Tiny safe expression evaluator for parameters and dimensions.
// Supports + - * / % ^ ( ) numbers, names, and functions. Trig uses DEGREES (CAD style).

const FUNCS = {
  sin: (x) => Math.sin((x * Math.PI) / 180),
  cos: (x) => Math.cos((x * Math.PI) / 180),
  tan: (x) => Math.tan((x * Math.PI) / 180),
  asin: (x) => (Math.asin(x) * 180) / Math.PI,
  acos: (x) => (Math.acos(x) * 180) / Math.PI,
  atan: (x) => (Math.atan(x) * 180) / Math.PI,
  atan2: (y, x) => (Math.atan2(y, x) * 180) / Math.PI,
  sqrt: Math.sqrt,
  abs: Math.abs,
  min: Math.min,
  max: Math.max,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  pow: Math.pow,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  sign: Math.sign,
  hypot: Math.hypot,
  rad: (x) => (x * Math.PI) / 180,
  deg: (x) => (x * 180) / Math.PI,
  mix: (a, b, t) => a + (b - a) * t,
  clamp: (x, a, b) => Math.min(b, Math.max(a, x)),
  if: (c, a, b) => (c ? a : b),
};
const CONSTS = { pi: Math.PI, PI: Math.PI, tau: Math.PI * 2, e: Math.E };

function tokenize(src) {
  const toks = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
      if (!m) throw new Error('Bad number at ' + i);
      toks.push({ t: 'num', v: parseFloat(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      const m = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(src.slice(i));
      toks.push({ t: 'id', v: m[0] });
      i += m[0].length;
      continue;
    }
    if ('+-*/%^(),<>=!'.includes(c)) {
      const two = src.substr(i, 2);
      if (['<=', '>=', '==', '!='].includes(two)) { toks.push({ t: 'op', v: two }); i += 2; continue; }
      toks.push({ t: 'op', v: c });
      i++;
      continue;
    }
    throw new Error(`Unexpected "${c}"`);
  }
  return toks;
}

export function evalExpr(src, scope = {}) {
  if (typeof src === 'number') return src;
  if (src == null) throw new Error('Empty expression');
  const s = String(src).trim().replace(/,(?=\d{3}\b)/g, '');
  if (!s) throw new Error('Empty expression');
  // fast path for plain numbers
  if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return parseFloat(s);
  const toks = tokenize(s);
  let p = 0;
  const peek = () => toks[p];
  const eat = (v) => {
    const t = toks[p];
    if (t && t.t === 'op' && t.v === v) { p++; return true; }
    return false;
  };
  function cmp() {
    let a = add();
    for (;;) {
      const t = peek();
      if (t && t.t === 'op' && ['<', '>', '<=', '>=', '==', '!='].includes(t.v)) {
        p++;
        const b = add();
        a = t.v === '<' ? +(a < b) : t.v === '>' ? +(a > b) : t.v === '<=' ? +(a <= b) : t.v === '>=' ? +(a >= b) : t.v === '==' ? +(a === b) : +(a !== b);
      } else return a;
    }
  }
  function add() {
    let a = mul();
    for (;;) {
      if (eat('+')) a += mul();
      else if (eat('-')) a -= mul();
      else return a;
    }
  }
  function mul() {
    let a = unary();
    for (;;) {
      if (eat('*')) a *= unary();
      else if (eat('/')) {
        const b = unary();
        if (b === 0) throw new Error('Division by zero');
        a /= b;
      } else if (eat('%')) a %= unary();
      else return a;
    }
  }
  function unary() {
    if (eat('-')) return -unary();
    if (eat('+')) return unary();
    return pow();
  }
  function pow() {
    const a = atom();
    if (eat('^')) return Math.pow(a, unary());
    return a;
  }
  function atom() {
    const t = toks[p++];
    if (!t) throw new Error('Unexpected end');
    if (t.t === 'num') return t.v;
    if (t.t === 'id') {
      if (eat('(')) {
        const args = [];
        if (!eat(')')) {
          do args.push(cmp()); while (eat(','));
          if (!eat(')')) throw new Error('Missing )');
        }
        const f = FUNCS[t.v];
        if (!f) throw new Error(`Unknown function ${t.v}`);
        return f(...args);
      }
      if (Object.prototype.hasOwnProperty.call(scope, t.v)) return scope[t.v];
      if (t.v in CONSTS) return CONSTS[t.v];
      throw new Error(`Unknown name "${t.v}"`);
    }
    if (t.t === 'op' && t.v === '(') {
      const v = cmp();
      if (!eat(')')) throw new Error('Missing )');
      return v;
    }
    throw new Error(`Unexpected "${t.v}"`);
  }
  const v = cmp();
  if (p < toks.length) throw new Error(`Unexpected "${toks[p].v}"`);
  if (!Number.isFinite(v)) throw new Error('Not a finite number');
  return v;
}

/** Evaluate project parameter list in order. Returns {scope, errors:{name:msg}} */
export function evalParams(params) {
  const scope = {};
  const errors = {};
  for (const p of params || []) {
    if (!p.name || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(p.name)) { errors[p.name || '?'] = 'Invalid name'; continue; }
    try {
      scope[p.name] = evalExpr(p.expr, scope);
    } catch (e) {
      errors[p.name] = e.message;
      scope[p.name] = 0;
    }
  }
  return { scope, errors };
}

/** Safe evaluate with fallback; records error via cb */
export function num(expr, scope, fallback = 0, onErr) {
  try {
    return evalExpr(expr, scope);
  } catch (e) {
    if (onErr) onErr(e.message);
    return fallback;
  }
}
