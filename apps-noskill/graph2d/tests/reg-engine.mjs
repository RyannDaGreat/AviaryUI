import { Engine } from '../src/lib/engine/engine.js';

const xs = Array.from({ length: 16 }, (_, i) => i * 0.5);
const f = {
  sin: (x) => 2 * Math.sin(0.9 * x + 0.4) + 1.5,
  exp: (x) => 1.5 * Math.exp(0.35 * x),
  pow: (x) => 0.8 * Math.pow(x + 0.01, 1.7),
  quad: (x) => -0.4 * x * x + 3 * x + 1,
};
let bad = 0;
for (const [kind, model] of [['sin', 'a sin(b x_1+c)+d'], ['exp', 'a e^(b x_1)'], ['pow', 'a x_1^b'], ['quad', 'a x_1^2+b x_1+c']]) {
  const items = [
    { id: 't', type: 'table', cols: [{ name: 'x_1', cells: xs.map(String) }, { name: 'y_1', cells: xs.map((x) => (f[kind](x) + 0.01 * Math.sin(37 * x)).toFixed(4)) }] },
    { id: 'r', type: 'expr', text: `y_1~${model}` },
  ];
  const eng = new Engine();
  const t0 = performance.now();
  eng.update(items);
  const n = eng.byId.get('r');
  const ok = n.reg && n.reg.r2 > 0.995;
  if (!ok) bad++;
  console.log(kind.padEnd(5), ok ? 'ok  ' : 'FAIL', n.reg ? `R²=${n.reg.r2.toFixed(5)} params=${n.reg.params.map((p) => p.value.toFixed(3))}` : n.runError, `${(performance.now() - t0).toFixed(0)}ms`);
}
console.log(bad ? 'FAILURES' : 'ALL OK');
