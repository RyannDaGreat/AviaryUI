import { run } from './h.mjs';
const list = process.argv.slice(2).length ? process.argv.slice(2) : [
  '1+', '2 3', '3 $ 4', 'sin', 'sin()', 'sin(1,2)', 'atan2(1,1)', 'atan2(1)', 'mod(1)', 'log(1,2,3)', 'mean()', 'mean(1,2)', 'sum()', 'sum(1,2)', 'sum(k,1,2)', 'prod(1,2,3,4)', 'int()', 'int(1)', 'int(1,2)',
  'x=', '=5', 'y=', 'x^2+', '(x', 'x)', 'y=)(', '{', '{x<0:', '[1,2', '[1...', '1...3', '[1,2...3,4]', 'x y z', 'f(x)=', 'f(x)=y', 'f(x,x)=x', 'f(1)=2', 'f(x+1)=2', 'f()=2', 'a=', 'a=b=c', '1=a', '2=x',
  'polygon()', 'polygon(1)', 'polygon((0,0))', '(1,2', '(1,2,3)', '()', '(,)', '(1,)', 'L[1', 'L[', '[1,2][', '[1,2][]', '[1,2]]', '|x', '|x||', '3!!!', '--x', '+-x', 'x--1', 'x-+1', 'y=--x', '2--2', '2^^2', '2**3', '2//3', 'x<<1', 'x<>1', 'x=<1', 'x=>1', 'x≠1',
  'y=x {', 'y=x {x', 'y=x {x>', 'y=x {}', 'y=x {x>0}}', 'y=x }', 'y~', 'y~x', 'y_1~m x_1+b', 'y_1~y_1', 'a~b~c', 'x~1', 'x_{1', 'x_{}', 'x_{1}{2}', 'x_1_2', 'x_', 'a_b', 'a_bc', 'a_{b c}', 'a_{bc}',
  'sqrt(-1)', 'ln(-1)', '1/0', '0^0', 'inf*0', 'inf-inf', '10^400', '10^-400', '2^1024', '2^-1075', '1e999', '1e-999', '1e309', '99999999999999999999999', '0.1+0.2', '9007199254740993', 'factorial(-1)', '(-1)!', '0.5!', '(-0.5)!', 'gamma(0)', 'gamma(-1)', 'gamma(171)', 'gamma(0.5)',
  'ln(e^709)', 'ln(e^710)', 'tan(pi/2)', 'sec(pi/2)', 'cot(0)', 'asin(1.0000001)', 'acos(1)', 'acosh(0.5)', 'atanh(1)', 'atanh(2)',
  'nCr(5,2.5)', 'nCr(-1,0)', 'nCr(1000,500)', 'nPr(5,6)', 'gcd(0,0)', 'gcd(-4,6)', 'gcd(1.5,3)', 'lcm(0,5)', 'mod(5.5,2)', 'mod(-5.5,2)', 'round(1.005,2)', 'round(2.675,2)', 'round(-0.5)', 'round(0.5)', 'round(1.5)', 'round(-1.5)', 'round(1234.5678,-2)', 'round(5,400)',
  'cbrt(27)', 'nthroot(16,4)', 'nthroot(-16,4)', 'nthroot(8,0)', 'nthroot(0,0)', 'sign(0)', 'sign(-0)', 'frac(-0.5)', 'trunc(-0.5)', 'floor(-0)', '1/(-0)', 'ceil(-0.5)', 'abs(-inf)',
  'quartile([1,2,3,4],5)', 'quartile([1,2,3,4],0)', 'quartile([1,2,3,4],4)', 'quartile([1,2,3,4],-1)', 'median([1,2,"a"])', 'sort([3,1,2,NaN])', 'unique([1,1,1])', 'random(3)', 'random()', 'random(-1)', 'random(1e9)', 'shuffle([1,2,3])',
  'cumsum([])', 'diffs([1])', 'corr([1,2],[1])', 'corr([1,1,1],[1,2,3])', 'cov([1],[1])', 'stdev([5,5,5])', 'var([1,2])',
  'lerp(0,10,[0,0.5,1])', 'clamp([1,5,10],2,8)', 'clamp(5,8,2)', 'hypot(3,4)', 'hypot([3,6],[4,8])', 'max([])', 'min(1,[])', 'sum([[1,2],[3]])', 'length([[1,2],[3]])', 'sort([(2,1),(1,2)])', 'sum([1,(2,3)])', 'sum([(1,2),3])', 'mean([(1,2),(3,4)])', 'max((1,2))', 'abs((1,2))', '(1,2)+1', '[1,2]+(1,2)', '(1,2)<(3,4)', '(1,2)=(1,2)', '1<[1,2,3]', 'sin((1,2))', '(1,2)!', '-(1,2)', '(1,2)°', '[1,2]!', '[1,2]°', '2^(1,2)', '(1,2)^2', '(1,2)/(1,2)',
  'distance(1,2)', 'distance((0,0),[(1,1),(2,2)])', 'midpoint((0,0),(1,1))', 'polygon((0,0),(1,0),(0,1))+1', 'polygon((0,0),(1,0),(0,1))*2', '[polygon((0,0),(1,0),(0,1))]', 'length(polygon((0,0),(1,0),(0,1)))',
];
for (const s of list) {
  let r;
  const t0 = performance.now();
  try { r = run([s], undefined, true).rows[0]; } catch (e) { console.log('THROW', s, e.message); continue; }
  const dt = performance.now() - t0;
  console.log(JSON.stringify(s).padEnd(40), r.kind.padEnd(8), (r.error ? 'ERR[' + r.error + ']' : '').padEnd(60), 'vt=' + String(r.vt).slice(0, 40), r.derr ? 'DRAWERR ' + r.derr : '', r.inf.undef.length ? 'undef=' + r.inf.undef : '', dt > 300 ? 'SLOW ' + dt.toFixed(0) : '');
}
