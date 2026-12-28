import { run, TB } from './h.mjs';
const lin = (xs, ys) => { const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n; let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; }); const m = sxy / sxx; return [m, my - m * mx]; };
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const T = (name, xs, ys, model, exp, tol = 1e-5, lhs = 'y_1') => {
  const t0 = performance.now();
  const { rows, eng } = run([TB([['x_1', xs], ['y_1', ys]]), `${lhs}~${model}`], undefined, true);
  const dt = performance.now() - t0;
  const r = rows[1];
  const reg = r.inf.reg;
  const got = reg ? reg.params.map((p) => p.value) : null;
  let ok = true;
  if (exp === 'ERR') ok = !!r.error;
  else if (exp === 'ANY') ok = true;
  else if (exp && got) ok = exp.every((e, i) => (Number.isNaN(e) ? Number.isNaN(got[i]) : Math.abs(got[i] - e) <= tol * Math.max(1, Math.abs(e))));
  else if (exp) ok = false;
  console.log(ok ? 'ok  ' : 'FAIL', name.padEnd(34), model.padEnd(24), 'err=' + (r.error || ''), 'got=' + JSON.stringify(got && got.map((v) => +v.toPrecision(7))), 'exp=' + JSON.stringify(exp), reg ? `r2=${reg.r2 && reg.r2.toPrecision(6)} n=${reg.n}` : '', 'plots=' + r.node.plots.length, 'prims=' + r.prims.length, dt > 500 ? 'SLOW ' + dt.toFixed(0) : '');
};
const X = [1, 2, 3, 4, 5, 6, 7, 8];
T('perfect linear', X, X.map((x) => 2 * x + 1), 'm x_1+b', [2, 1]);
T('perfect linear no space', X, X.map((x) => 2 * x + 1), 'mx_1+b', [2, 1]);
T('perfect linear neg slope', X, X.map((x) => -3.5 * x + 100), 'm x_1+b', [-3.5, 100]);
T('perfect, line through origin', X, X.map((x) => 4 * x), 'm x_1', [4]);
T('reverse order b+m x', X, X.map((x) => 2 * x + 1), 'b+m x_1', [1, 2]);
const nx = X.map((x) => x + rnd() * 0.5), ny = X.map((x) => 3 * x - 2 + (rnd() - 0.5) * 3);
T('noisy linear', nx, ny, 'm x_1+b', lin(nx, ny));
T('noisy linear (large offset)', X.map((x) => 1e6 + x), X.map((x) => 5 + 2 * x), 'm x_1+b', [2, 5 - 2e6], 1e-4);
T('quadratic perfect', X, X.map((x) => 0.5 * x * x - 2 * x + 3), 'a x_1^2+b x_1+c', [0.5, -2, 3]);
T('cubic perfect', X, X.map((x) => x ** 3 - 2 * x), 'a x_1^3+b x_1^2+c x_1+d', [1, 0, -2, 0]);
T('exp perfect', X, X.map((x) => 2 * Math.exp(0.3 * x)), 'a*e^(b x_1)', [2, 0.3]);
T('exp perfect (a e^)', X, X.map((x) => 2 * Math.exp(0.3 * x)), 'a e^(b x_1)', [2, 0.3]);
T('exp decaying', X, X.map((x) => 50 * Math.exp(-0.7 * x)), 'a e^(b x_1)', [50, -0.7]);
T('exp + offset', X, X.map((x) => 50 * Math.exp(-0.7 * x) + 4), 'a e^(b x_1)+c', [50, -0.7, 4]);
T('power perfect', X, X.map((x) => 3 * x ** 1.7), 'a x_1^b', [3, 1.7]);
T('log perfect', X, X.map((x) => 2 * Math.log(x) + 1), 'a ln(x_1)+b', [2, 1]);
T('sin perfect', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((x) => 2 * Math.sin(0.5 * x + 1) + 3), 'a*sin(b*x_1+c)+d', [2, 0.5, 1, 3], 1e-4);
T('sin perfect (implicit mult)', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((x) => 2 * Math.sin(0.5 * x + 1) + 3), 'a sin(b x_1+c)+d', [2, 0.5, 1, 3], 1e-4);
const sx = Array.from({ length: 40 }, (_, i) => i * 0.25);
T('sin dense, period 3', sx, sx.map((x) => 1.5 * Math.sin(2.1 * x + 0.4) - 1), 'a*sin(b*x_1+c)+d', [1.5, 2.1, 0.4, -1], 1e-4);
T('sin dense noisy', sx, sx.map((x) => 1.5 * Math.sin(2.1 * x + 0.4) - 1 + (rnd() - 0.5) * 0.2), 'a*sin(b*x_1+c)+d', [1.5, 2.1, 0.4, -1], 0.05);
T('sin high freq', sx, sx.map((x) => Math.sin(7 * x)), 'a*sin(b*x_1+c)+d', [1, 7, 0, 0], 1e-3);
T('logistic', sx, sx.map((x) => 10 / (1 + Math.exp(-1.2 * (x - 5)))), 'L/(1+e^(-k(x_1-q)))', [10, 1.2, 5], 1e-3);
T('single point', [3], [5], 'm x_1+b', 'ANY');
T('single point const', [3], [5], 'a', [5]);
T('two points', [1, 2], [3, 5], 'm x_1+b', [2, 1]);
T('two points, quadratic (underdetermined)', [1, 2], [3, 5], 'a x_1^2+b x_1+c', 'ANY');
T('constant y', X, X.map(() => 4), 'm x_1+b', [0, 4]);
T('constant y exp', X, X.map(() => 4), 'a e^(b x_1)', 'ANY');
T('constant x', X.map(() => 2), X, 'm x_1+b', 'ANY');
T('x ~ y swap', X, X.map((x) => 2 * x + 1), 'm y_1+b', [0.5, -0.5], 1e-5, 'x_1');
T('NaN cell in y', X, ['3', '5', '', '9', 'abc', '13', '15', '17'], 'm x_1+b', [2, 1]);
T('NaN cell in x', ['1', '2', '', '4', 'zzz', '6', '7', '8'], X.map((x) => 2 * x + 1), 'm x_1+b', [2, 1]);
T('expression cells', ['1', '2', '3', '2*2', 'sqrt(25)'], ['3', '5', '7', '9', '11'], 'm x_1+b', [2, 1]);
T('all NaN', ['', '', ''], ['', '', ''], 'm x_1+b', 'ERR');
T('empty table', [], [], 'm x_1+b', 'ERR');
T('tiny values', X.map((x) => x * 1e-9), X.map((x) => (2 * x + 1) * 1e-9), 'm x_1+b', [2, 1e-9], 1e-4);
T('huge values', X.map((x) => x * 1e9), X.map((x) => (2 * x + 1) * 1e9), 'm x_1+b', [2, 1e9], 1e-4);
T('outlier', [1, 2, 3, 4, 5], [1, 2, 3, 4, 100], 'm x_1+b', lin([1, 2, 3, 4, 5], [1, 2, 3, 4, 100]));
T('model with unused param', X, X.map((x) => 2 * x), 'm x_1+b+c', 'ANY');
T('param only in nonlinear', X, X.map((x) => 2 * x), 'm^2 x_1', 'ANY');
T('sqrt model', X, X.map((x) => 3 * Math.sqrt(x)), 'a sqrt(x_1)', [3]);
T('abs model', X, X.map((x) => 3 * Math.abs(x - 4)), 'a|x_1-b|', [3, 4], 1e-4);
T('piecewise model', X, X.map((x) => (x < 4 ? 2 * x : 8)), 'a{x_1<b:x_1,4}', 'ANY');
T('lhs expression', X, X.map((x) => 2 * x + 1), 'm x_1+b', [4, 2], 1e-5, '2y_1');
T('model w/ builtins mean', X, X.map((x) => 2 * x + 1), 'm x_1+b', [2, 1]);
T('rhs w/ x (graph var)', X, X.map((x) => 2 * x + 1), 'm x+b', 'ANY');
T('param named e', X, X.map((x) => 2 * x + 1), 'e x_1+b', 'ANY');
T('param named a_1', X, X.map((x) => 2 * x + 1), 'a_1 x_1+b_1', [2, 1]);
T('lhs not list', X, X.map((x) => 2 * x + 1), 'm x_1+b', 'ERR', 1e-5, '5');
T('r2 of perfect', X, X.map((x) => 2 * x + 1), 'm x_1+b', [2, 1]);
// mismatched lengths
{
  const { rows } = run([TB([['x_1', [1, 2, 3, 4]], ['y_1', [2, 4, 6]]]), 'y_1~m x_1+b']);
  console.log('mismatched col lengths:', rows[1].error, JSON.stringify(rows[1].inf.reg && rows[1].inf.reg.params));
}
// regression with list instead of table
{
  const { rows } = run(['X=[1...8]', 'Y=2X+1', 'Y~m X+b']);
  console.log('list regression:', rows[2].error, JSON.stringify(rows[2].inf.reg && rows[2].inf.reg.params));
}
// regression updates when table changes
{
  const items = [TB([['x_1', X], ['y_1', X.map((x) => 2 * x + 1)]]), { id: 'rg', type: 'expr', text: 'y_1~m x_1+b', style: {} }];
  const { eng } = run(items, undefined, false);
  items[0] = { ...items[0], cols: items[0].cols.map((c, i) => (i === 1 ? { ...c, cells: X.map((x) => String(5 * x)) } : c)) };
  eng.update(items);
  console.log('after table edit:', JSON.stringify(eng.info(eng.nodes[1]).reg && eng.info(eng.nodes[1]).reg.params));
}
