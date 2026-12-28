import { Engine } from '../src/lib/engine/engine.js';

const cases = [
  ['a sin(b x_1)', Array.from({ length: 20 }, (_, i) => i), (x) => 3 * Math.sin(2 * x)],
  ['a sin(b x_1)', Array.from({ length: 20 }, (_, i) => i * 0.1), (x) => 3 * Math.sin(5 * x)],
  ['a sin(b x_1+c)+d', Array.from({ length: 40 }, (_, i) => i * 0.25), (x) => 1.5 * Math.sin(2.1 * x + 0.4) - 1],
];
let bad = 0;
for (const [model, xs, f] of cases) {
  const items = [
    { id: 't', type: 'table', cols: [{ name: 'x_1', cells: xs.map(String) }, { name: 'y_1', cells: xs.map((x) => f(x).toFixed(5)) }] },
    { id: 'r', type: 'expr', text: `y_1~${model}` },
  ];
  const eng = new Engine();
  const t0 = performance.now();
  eng.update(items);
  const n = eng.byId.get('r');
  const ok = n.reg && n.reg.r2 > 0.99 && n.reg.params.every((p) => Math.abs(p.value) < 40);
  if (!ok) bad++;
  console.log(model.padEnd(18), ok ? 'ok  ' : 'FAIL', n.reg ? `R²=${n.reg.r2.toFixed(4)} ${n.reg.params.map((p) => p.value.toFixed(3))}` : n.runError, `${(performance.now() - t0).toFixed(0)}ms`);
}
console.log(bad ? 'FAILURES' : 'ALL OK');
