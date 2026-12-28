// Runtime values and generic (list/point aware) arithmetic.

export class P {
  constructor(x, y) { this.x = x; this.y = y; }
}
export class Poly {
  constructor(pts) { this.pts = pts; }
}
export class EvalError extends Error {}

export const isArr = Array.isArray;

function toNum(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  throw new EvalError('Expected a number');
}

export function bc(f, a, b) {
  const aa = isArr(a), ab = isArr(b);
  if (aa && ab) {
    if (a.length !== b.length) throw new EvalError(`List lengths differ (${a.length} vs ${b.length})`);
    const out = new Array(a.length);
    for (let i = 0; i < a.length; i++) out[i] = bc(f, a[i], b[i]);
    return out;
  }
  if (aa) { const out = new Array(a.length); for (let i = 0; i < a.length; i++) out[i] = bc(f, a[i], b); return out; }
  if (ab) { const out = new Array(b.length); for (let i = 0; i < b.length; i++) out[i] = bc(f, a, b[i]); return out; }
  return f(a, b);
}

export function map1(f, a) {
  if (isArr(a)) { const out = new Array(a.length); for (let i = 0; i < a.length; i++) out[i] = map1(f, a[i]); return out; }
  return f(a);
}

export function rationalDen(b) {
  for (let q = 1; q <= 41; q++) {
    const p = b * q;
    if (Math.abs(p - Math.round(p)) < 1e-9) return [Math.round(p), q];
  }
  return null;
}

export function powN(x, y) {
  if (x < 0 && !Number.isInteger(y)) {
    const r = rationalDen(y);
    if (r && r[1] % 2 === 1) {
      const v = Math.pow(-x, y);
      return Math.abs(r[0]) % 2 === 1 ? -v : v;
    }
    return NaN;
  }
  return Math.pow(x, y);
}

export const addS = (a, b) => {
  if (typeof a === 'number' && typeof b === 'number') return a + b;
  if (a instanceof P && b instanceof P) return new P(a.x + b.x, a.y + b.y);
  if (typeof a === 'boolean' || typeof b === 'boolean') return toNum(a) + toNum(b);
  throw new EvalError('Cannot add these values');
};
export const subS = (a, b) => {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (a instanceof P && b instanceof P) return new P(a.x - b.x, a.y - b.y);
  if (typeof a === 'boolean' || typeof b === 'boolean') return toNum(a) - toNum(b);
  throw new EvalError('Cannot subtract these values');
};
export const mulS = (a, b) => {
  if (typeof a === 'number' && typeof b === 'number') return a * b;
  if (a instanceof P && typeof b === 'number') return new P(a.x * b, a.y * b);
  if (typeof a === 'number' && b instanceof P) return new P(a * b.x, a * b.y);
  if (typeof a === 'boolean' || typeof b === 'boolean') return mulS(typeof a === 'boolean' ? +a : a, typeof b === 'boolean' ? +b : b);
  throw new EvalError('Cannot multiply these values');
};
export const divS = (a, b) => {
  if (typeof a === 'number' && typeof b === 'number') return a / b;
  if (a instanceof P && typeof b === 'number') return new P(a.x / b, a.y / b);
  if (typeof a === 'boolean' || typeof b === 'boolean') return toNum(a) / toNum(b);
  throw new EvalError('Cannot divide these values');
};
export const powS = (a, b) => {
  if (typeof a === 'number' && typeof b === 'number') return powN(a, b);
  if (typeof a === 'boolean' || typeof b === 'boolean') return powN(toNum(a), toNum(b));
  throw new EvalError('Exponent needs numbers');
};
export const negS = (a) => {
  if (typeof a === 'number') return -a;
  if (a instanceof P) return new P(-a.x, -a.y);
  if (typeof a === 'boolean') return -a;
  throw new EvalError('Cannot negate this value');
};

const EPS = 1e-12;
export function cmpS(op, a, b) {
  if (a instanceof P || b instanceof P) {
    if (op === '=' && a instanceof P && b instanceof P) return a.x === b.x && a.y === b.y;
    throw new EvalError('Cannot compare points');
  }
  a = toNum(a); b = toNum(b);
  switch (op) {
    case '<': return a < b;
    case '>': return a > b;
    case '<=': return a <= b + EPS * Math.max(1, Math.abs(b));
    case '>=': return a >= b - EPS * Math.max(1, Math.abs(b));
    default: return a === b || Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b));
  }
}

export function andV(a, b) {
  if (a === true) return b;
  if (a === false) return false;
  if (isArr(a) || isArr(b)) return bc((x, y) => x && y, a, b);
  return a && b;
}

export function truthy(v) {
  if (isArr(v)) return v.every(Boolean);
  return !!v;
}

export function factorial(n) {
  if (!(n >= 0)) return NaN;
  if (Number.isInteger(n)) {
    if (n > 170) return Infinity;
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }
  return gamma(n + 1);
}

const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function gamma(z) {
  if (Number.isInteger(z) && z <= 0) return NaN;
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  z -= 1;
  let x = LG[0];
  const t = z + 7.5;
  for (let i = 1; i < 9; i++) x += LG[i] / (z + i);
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}
