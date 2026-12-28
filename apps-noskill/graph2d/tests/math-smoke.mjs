import { parse, emptyKnown } from '../src/lib/math/parser.js';
import { compile, newCtx, Registry } from '../src/lib/math/compile.js';
import { toHTML } from '../src/lib/math/pretty.js';

const reg = new Registry();
function ev(src, vars = {}, known = emptyKnown()) {
  const { body } = parse(src, known);
  const scope = new Map(Object.keys(vars).map((k, i) => [k, i]));
  const ctx = newCtx(reg, scope);
  const f = compile(body, ctx);
  const fr = new Array(ctx.nslots.n + 4);
  Object.values(vars).forEach((v, i) => (fr[i] = v));
  return f(fr);
}
let fails = 0;
function eq(src, expected, vars) {
  let got;
  try { got = ev(src, vars); } catch (e) { got = 'ERR ' + e.message; }
  const s = JSON.stringify(got), t = JSON.stringify(expected);
  const ok = typeof expected === 'number' && typeof got === 'number' ? Math.abs(got - expected) < 1e-6 * Math.max(1, Math.abs(expected)) : s === t;
  if (!ok) { fails++; console.log('FAIL', src, '=>', s, 'expected', t); }
}
eq('1+2*3', 7);
eq('2x', 6, { x: 3 });
eq('-x^2', -9, { x: 3 });
eq('2^3^2', 512);
eq('sin(pi/2)', 1);
eq('sin pi/2', 0);
eq('2pi', Math.PI * 2);
eq('sqrt(16)+abs(-3)', 7);
eq('|x-5|', 2, { x: 3 });
eq('3!', 6);
eq('(-8)^(1/3)', -2);
eq('sum([1...10])', 55);
eq('sum(k,1,10,k^2)', 385);
eq('prod(k,1,5,k)', 120);
eq('int(0,pi,sin(x))', 2);
eq('int(0,1,x^2,x)', 1 / 3);
eq('int(-inf,inf,e^(-x^2))', Math.sqrt(Math.PI));
eq('d/dx x^3', 12, { x: 2 });
eq('mean([1,2,3,4])', 2.5);
eq('[1,2,3]*2', [2, 4, 6]);
eq('[1,3...9]', [1, 3, 5, 7, 9]);
eq('[10,20,30][2]', 20);
eq('[1,2,3,4,5][[1,2,3,4,5]>2]', [3, 4, 5]);
eq('{x<0: -x, x}', 3, { x: -3 });
eq('{x<0: -x, x}', 4, { x: 4 });
eq('{0<x<2: 1}', null, { x: 5 });
eq('sin^2(x)+cos^2(x)', 1, { x: 1.234 });
eq('sin^-1(1)', Math.PI / 2);
eq('log(100)', 2);
eq('log(8,2)', 3);
eq('2e', Math.E * 2);
eq('max(1,5,3)', 5);
eq('nCr(5,2)', 10);
eq('(1,2).x', 1);
eq('median([5,1,3])', 3);
eq('stdev([2,4,4,4,5,5,7,9])', 2.138089935);
eq('mod(-1,5)', 4);
eq('floor(2.7)+round(2.5)', 5);
eq('90°', Math.PI / 2);
eq('x_1+2', 5, { x_1: 3 });
eq('1/2x', 1.5, { x: 3 });
eq('e^-x', Math.exp(-1), { x: 1 });
eq('(x+1)(x-1)', 8, { x: 3 });
eq('a b', 6, { a: 2, b: 3 });
eq('ab', 6, { a: 2, b: 3 });
eq('xy+1', 7, { x: 2, y: 3 });
eq('[1...5][2...4]', [2, 3, 4]);

for (const s of ['y=x^2', 'x^2+y^2<=4 {y>0}', '(cos(t), sin(t))', 'f(x)=x^2+1', 'y_1~mx_1+b', 'sum(k,1,n,sin((2k-1)x)/(2k-1))', 'r=1+2cos(theta)', 'y={x<0:-x,x}', 'int(0,a,f(x))', 'sqrt(x^2+1)/(x+1)', 'd/dx sin(x)', '[1...10]', 'x^{2}', 'L[L>2]', 'sin^2(x)', '√(x)', 'x²', "f'(x)"]) {
  try {
    const known = emptyKnown();
    known.funcs.add('f');
    const r = parse(s, known);
    const h = toHTML(r);
    if (!h) { fails++; console.log('empty html', s); }
  } catch (e) { fails++; console.log('PARSE FAIL', s, e.message); }
}
for (const s of ['1+', '(1,2', 'sin', '2 3', '3 $ 4']) {
  try { parse(s); console.log('parsed (ok if lenient):', s); } catch (e) { console.log('error as expected:', s, '->', e.message); }
}
console.log(fails ? `${fails} FAILURES` : 'ALL OK');
