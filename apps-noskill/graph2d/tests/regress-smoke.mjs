import { fitRegression } from '../src/lib/math/regress.js';

const xs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const lin = xs.map((x) => 2.5 * x + 1 + (x % 2 ? 0.1 : -0.1));
let r = fitRegression((p) => xs.map((x) => p[0] * x + p[1]), lin, 2);
console.log('linear', r.params.map((v) => v.toFixed(4)), r.r2.toFixed(5), r.linear);

const quad = xs.map((x) => 0.5 * x * x - 2 * x + 3);
r = fitRegression((p) => xs.map((x) => p[0] * x * x + p[1] * x + p[2]), quad, 3);
console.log('quad', r.params.map((v) => v.toFixed(4)), r.r2.toFixed(5), r.linear);

const ex = xs.map((x) => 3 * Math.exp(0.3 * x) * (1 + (x % 2 ? 0.02 : -0.02)));
r = fitRegression((p) => xs.map((x) => p[0] * Math.exp(p[1] * x)), ex, 2);
console.log('exp', r.params.map((v) => v.toFixed(4)), r.r2.toFixed(5), r.linear);

const sn = xs.map((x) => 2 * Math.sin(0.7 * x + 0.3) + 1);
r = fitRegression((p) => xs.map((x) => p[0] * Math.sin(p[1] * x + p[2]) + p[3]), sn, 4);
console.log('sin', r.params.map((v) => v.toFixed(4)), r.r2.toFixed(5), r.linear);
