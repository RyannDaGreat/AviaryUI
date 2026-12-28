// Built-in function table. kinds:
//  s1   scalar -> scalar, broadcast over lists
//  s2   two scalars -> scalar, broadcast
//  list list (or scalar treated as one-element list) -> anything
//  var  any number of scalars/lists, flattened
//  raw  receives raw evaluated args

import { P, Poly, EvalError, isArr, map1, bc, factorial, gamma, powN, addS, subS, mulS } from './values.js';

const num = (v) => {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  throw new EvalError('Expected a number');
};
const nums = (a) => (isArr(a) ? a : [a]).map(num);

function gcd(a, b) { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) { [a, b] = [b, a % b]; } return a; }
function nCr(n, r) {
  if (r < 0 || r > n || !Number.isInteger(n) || !Number.isInteger(r)) return NaN;
  r = Math.min(r, n - r);
  let v = 1;
  for (let i = 1; i <= r; i++) v = (v * (n - r + i)) / i;
  return Math.round(v);
}
function nPr(n, r) {
  if (r < 0 || r > n || !Number.isInteger(n) || !Number.isInteger(r)) return NaN;
  let v = 1;
  for (let i = 0; i < r; i++) v *= n - i;
  return v;
}
const sum = (a) => a.reduce((s, v) => s + v, 0);
const mean = (a) => (a.length ? sum(a) / a.length : NaN);
function variance(a, sample) {
  const n = a.length;
  if (n < (sample ? 2 : 1)) return NaN;
  const m = mean(a);
  return sum(a.map((v) => (v - m) ** 2)) / (sample ? n - 1 : n);
}
function percentile(sorted, q) {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}
function roundTo(x, n = 0) {
  const m = Math.pow(10, n);
  const v = Math.round(x * m + (x < 0 ? -1e-12 : 1e-12) * 0) / m;
  return Number.isFinite(v) ? v : x;
}

export const S1 = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x),
  asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp, ln: Math.log,
  floor: Math.floor, ceil: Math.ceil, sign: Math.sign, trunc: Math.trunc,
  frac: (x) => x - Math.floor(x),
  factorial, gamma,
  asec: (x) => Math.acos(1 / x), acsc: (x) => Math.asin(1 / x), acot: (x) => Math.atan(1 / x),
  asech: (x) => Math.acosh(1 / x),
  sech: (x) => 1 / Math.cosh(x), csch: (x) => 1 / Math.sinh(x), coth: (x) => 1 / Math.tanh(x),
};

export const S2 = {
  atan2: Math.atan2,
  mod: (a, b) => a - b * Math.floor(a / b),
  nCr, nPr, gcd, lcm: (a, b) => (a && b ? Math.abs(Math.round(a) * Math.round(b)) / gcd(a, b) : 0),
  nthroot: (x, n) => {
    if (x < 0) return Number.isInteger(n) && Math.abs(n) % 2 === 1 ? -Math.pow(-x, 1 / n) : NaN;
    return Math.pow(x, 1 / n);
  },
  hypot: Math.hypot,
};

const ARITY = { log: [1, 2], round: [1, 2], random: [0, 1], quartile: [2, 2], corr: [2, 2], cov: [2, 2], distance: [2, 2], midpoint: [2, 2], lerp: [3, 3], clamp: [3, 3], min: [1, Infinity], max: [1, Infinity], join: [1, Infinity], polygon: [1, Infinity], sum: [1, 1], prod: [1, 1] };
const S1_ARITY = (name) => (name === 'round' ? [1, 2] : name === 'log' ? [1, 2] : [1, 1]);

export function isBuiltin(name) {
  return name in S1 || name in S2 || name in LIST || name in SPECIAL;
}

const LIST = {
  mean: (a) => mean(nums(a)),
  median: (a) => { const s = nums(a).slice().sort((x, y) => x - y); return percentile(s, 0.5); },
  stdev: (a) => Math.sqrt(variance(nums(a), true)),
  stdevp: (a) => Math.sqrt(variance(nums(a), false)),
  var: (a) => variance(nums(a), true),
  varp: (a) => variance(nums(a), false),
  length: (a) => (isArr(a) ? a.length : 1),
  sort: (a) => { const l = isArr(a) ? a.slice() : [a]; return typeof l[0] === 'number' ? l.sort((x, y) => x - y) : l; },
  rev: (a) => (isArr(a) ? a.slice().reverse() : [a]),
  unique: (a) => (isArr(a) ? [...new Set(a)] : [a]),
  shuffle: (a) => { const l = (isArr(a) ? a : [a]).slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; },
  cumsum: (a) => { let s = 0; return nums(a).map((v) => (s += v)); },
  diffs: (a) => { const l = nums(a); return l.slice(1).map((v, i) => v - l[i]); },
};

// Specials: handled with full control over args (arity checks included)
const SPECIAL = {
  sum: (args) => {
    const a = args[0];
    if (isArr(a) && a.length && a[0] instanceof P) return a.reduce((s, p) => new P(s.x + p.x, s.y + p.y), new P(0, 0));
    return sum(nums(a));
  },
  prod: (args) => nums(args[0]).reduce((s, v) => s * v, 1),
  min: (args) => { const l = args.flatMap((a) => nums(a)); return l.length ? Math.min(...l) : NaN; },
  max: (args) => { const l = args.flatMap((a) => nums(a)); return l.length ? Math.max(...l) : NaN; },
  log: (args) => {
    if (args.length === 1) return map1((x) => Math.log10(num(x)), args[0]);
    return bc((x, b) => Math.log(num(x)) / Math.log(num(b)), args[0], args[1]);
  },
  round: (args) => {
    if (args.length === 1) return map1((x) => Math.round(num(x)), args[0]);
    return bc((x, n) => roundTo(num(x), num(n)), args[0], args[1]);
  },
  random: (args) => {
    if (!args.length) return Math.random();
    const n = Math.min(100000, Math.max(0, Math.floor(num(args[0]))));
    return Array.from({ length: n }, () => Math.random());
  },
  quartile: (args) => { const s = nums(args[0]).slice().sort((x, y) => x - y); return percentile(s, num(args[1]) / 4); },
  corr: (args) => {
    const a = nums(args[0]), b = nums(args[1]);
    if (a.length !== b.length) throw new EvalError('corr needs lists of equal length');
    const ma = mean(a), mb = mean(b);
    let sab = 0, saa = 0, sbb = 0;
    for (let i = 0; i < a.length; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
    return sab / Math.sqrt(saa * sbb);
  },
  cov: (args) => {
    const a = nums(args[0]), b = nums(args[1]);
    if (a.length !== b.length) throw new EvalError('cov needs lists of equal length');
    const ma = mean(a), mb = mean(b);
    let s = 0;
    for (let i = 0; i < a.length; i++) s += (a[i] - ma) * (b[i] - mb);
    return s / (a.length - 1);
  },
  join: (args) => args.flatMap((a) => (isArr(a) ? a : [a])),
  distance: (args) => {
    const [a, b] = args;
    return bc((p, q) => {
      if (!(p instanceof P) || !(q instanceof P)) throw new EvalError('distance needs two points');
      return Math.hypot(p.x - q.x, p.y - q.y);
    }, a, b);
  },
  midpoint: (args) => bc((p, q) => {
    if (!(p instanceof P) || !(q instanceof P)) throw new EvalError('midpoint needs two points');
    return new P((p.x + q.x) / 2, (p.y + q.y) / 2);
  }, args[0], args[1]),
  polygon: (args) => {
    const pts = args.flatMap((a) => (isArr(a) ? a : [a]));
    if (!pts.every((p) => p instanceof P)) throw new EvalError('polygon needs points');
    return new Poly(pts);
  },
};
SPECIAL.lerp = (args) => bc(addS, args[0], bc(mulS, bc(subS, args[1], args[0]), args[2]));
SPECIAL.clamp = (args) => {
  const lo = bc((x, l) => Math.max(num(l), num(x)), args[0], args[1]);
  return map1((v) => Math.min(num(v), num(args[2])), lo);
};

export function makeBuiltin(name, argFns) {
  const n = argFns.length;
  if (name in S1 && !(name === 'round')) {
    if (n !== 1) throw new EvalError(`${name} takes 1 argument`);
    const f = S1[name], a = argFns[0];
    return (fr) => {
      const v = a(fr);
      if (typeof v === 'number') return f(v);
      return map1((x) => f(num(x)), v);
    };
  }
  if (name in SPECIAL) {
    const ar = ARITY[name];
    if (ar && (n < ar[0] || n > ar[1])) throw new EvalError(`${name} takes ${ar[0] === ar[1] ? ar[0] : ar[1] === Infinity ? `at least ${ar[0]}` : `${ar[0]} to ${ar[1]}`} argument${ar[1] === 1 ? '' : 's'}`);
    if (name === 'sum' && n !== 1) throw new EvalError('sum takes a list (or sum(k, from, to, expr))');
    if (name === 'prod' && n !== 1) throw new EvalError('prod takes a list (or prod(k, from, to, expr))');
    return (fr) => SPECIAL[name](argFns.map((f) => f(fr)));
  }
  if (name in S2) {
    if (n !== 2) throw new EvalError(`${name} takes 2 arguments`);
    const f = S2[name], a = argFns[0], b = argFns[1];
    return (fr) => {
      const x = a(fr), y = b(fr);
      if (typeof x === 'number' && typeof y === 'number') return f(x, y);
      return bc((p, q) => f(num(p), num(q)), x, y);
    };
  }
  if (name in LIST) {
    if (n !== 1) throw new EvalError(`${name} takes 1 list`);
    const f = LIST[name], a = argFns[0];
    return (fr) => f(a(fr));
  }
  throw new EvalError(`Unknown function '${name}'`);
}
export { S1_ARITY, powN, gamma };
