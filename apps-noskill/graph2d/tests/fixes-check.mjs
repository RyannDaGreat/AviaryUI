globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }) };
import { Engine } from '../src/lib/engine/engine.js';
import { buildNodePrims, makeView } from '../src/lib/engine/plot.js';

let bad = 0;
function run(lines, probe) {
  const items = lines.map((t, i) => ({ id: 'i' + i, type: 'expr', text: t, color: '#000', style: {} }));
  const eng = new Engine();
  const t0 = performance.now();
  try { eng.update(items); } catch (e) { console.log('FAIL update threw', lines[0].slice(0, 40), e.message); bad++; return; }
  const out = eng.nodes.map((n) => eng.info(n));
  const res = probe ? probe(eng, out) : null;
  const dt = performance.now() - t0;
  return { eng, out, res, dt };
}
const expectVal = (lines, idx, want, label) => {
  const r = run(lines);
  const got = r && r.out[idx].valueText;
  const ok = got === want;
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', label.padEnd(28), `got ${got} want ${want}`);
};
expectVal(['atan2(1,1)'], 0, '0.785398', 'atan2(1,1)');
expectVal(['sech(0)'], 0, '1', 'sech(0)');
expectVal(['2¹⁰'], 0, '1024', '2¹⁰');
expectVal(['2⁻²'], 0, '0.25', '2⁻²');
expectVal(['log_2(8)'], 0, '3', 'log_2(8)');
expectVal(['sum(k,1,n,k)', 'n=zz'], 0, 'undefined', 'sum with undefined bound');
expectVal(['gamma(-1)'], 0, 'undefined', 'gamma(-1)');
{
  const r = run(['a=a+1', 'b=c', 'c=b', 'd=b+1']);
  const e = r.out.map((o) => o.error);
  const ok = e.every((x) => /ircular/.test(x));
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', 'circular definitions flagged', JSON.stringify(e));
}
{
  const long = 'y=' + Array(9000).fill('x').join('+');
  const r = run([long]);
  const ok = r && r.out[0].error;
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', '9000-term line gives an error, no crash:', r && r.out[0].error);
}
{
  const r = run(['λ(x)=2x', 'λ(3)']);
  const ok = r.out[1].valueText === '6';
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', 'greek function names', r.out.map((o) => o.valueText + '|' + (o.error || '')));
}
{
  const r = run(['r=2', 'e=3']);
  const ok = r.out[0].kind === 'polar' && /constant/.test(r.out[1].error || '');
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', 'r=2 is polar; e=3 explains itself', r.out.map((o) => o.kind + '|' + o.error));
}
{
  const r = run(['y=[1...100000]x']);
  const node = r.eng.nodes[0];
  const t0 = performance.now();
  const pr = buildNodePrims(node, node.item, makeView(0, 0, 50, 50, 900, 600), 1);
  const dt = performance.now() - t0;
  const ok = dt < 1500 && pr.error;
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', `huge list stopped in ${dt.toFixed(0)}ms:`, pr.error);
}
{
  const r = run(['y=[1...150]x/10']);
  const node = r.eng.nodes[0];
  const t0 = performance.now();
  const pr = buildNodePrims(node, node.item, makeView(0, 0, 50, 50, 900, 600), 1);
  const dt = performance.now() - t0;
  const ok = dt < 1500 && !pr.error && pr.prims[0].lines.length > 100;
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', `150-curve list in ${dt.toFixed(0)}ms`, pr.error || '');
}
{
  const r = run(['y=d/dx d/dx d/dx d/dx d/dx d/dx d/dx d/dx sin(x)']);
  const node = r.eng.nodes[0];
  const t0 = performance.now();
  const pr = buildNodePrims(node, node.item, makeView(0, 0, 50, 50, 900, 600), 1);
  const dt = performance.now() - t0;
  const ok = dt < 6000;
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', `8-deep d/dx bounded: ${dt.toFixed(0)}ms`, pr.error || '');
}
console.log(bad ? `${bad} FAILURES` : 'ALL OK');
