import { Engine, E, TB, run, buildNodePrims, makeView } from './h.mjs';
const view = makeView(0, 0, 50, 50, 900, 600);
let fails = 0;
const ck = (name, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp) || (typeof got === 'number' && typeof exp === 'number' && Math.abs(got - exp) < 1e-9); if (!ok) { fails++; console.log('FAIL', name, 'got', JSON.stringify(got), 'exp', JSON.stringify(exp)); } };
const mk = (id, text, extra) => ({ id, type: 'expr', text, color: '#000', style: {}, ...extra });
// 1. incremental edit propagation
{
  const eng = new Engine();
  const items = [mk('a', 'a=2'), mk('b', 'b=a*2'), mk('f', 'f(x)=x+b'), mk('v', 'f(1)')];
  eng.update(items);
  ck('init', eng.byId.get('v').value, 5);
  items[0] = mk('a', 'a=5'); eng.update(items);
  ck('edit a', eng.byId.get('v').value, 12);
  eng.setSlider('a', 10);
  ck('slider a', eng.byId.get('v').value, 22);
  items[1] = mk('b', 'b=a*3'); eng.update(items);
  ck('edit b', eng.byId.get('v').value, 31);
  // after text edit of a the slider value resets to parsed
  items[0] = mk('a', 'a=1'); eng.update(items);
  ck('edit a after slider', eng.byId.get('v').value, 4);
  // remove a
  eng.update(items.slice(1));
  ck('remove a', Number.isNaN(eng.byId.get('v').value), true);
  eng.update(items);
  ck('re-add a', eng.byId.get('v').value, 4);
  // reorder
  eng.update([items[3], items[2], items[1], items[0]]);
  ck('reorder', eng.byId.get('v').value, 4);
  // change fn body
  items[2] = mk('f', 'f(x)=x*b'); eng.update(items);
  ck('edit f', eng.byId.get('v').value, 3);
  // break f with parse error
  items[2] = mk('f', 'f(x)=x*'); eng.update(items);
  const v = eng.byId.get('v'); console.log('broken f -> f(1):', v.value, eng.info(v).error, eng.info(v).undefFns);
  items[2] = mk('f', 'f(x)=x*b'); eng.update(items);
  ck('fix f', eng.byId.get('v').value, 3);
  // rename function
  items[2] = mk('f', 'g(x)=x*b'); eng.update(items);
  console.log('after rename f->g, f(1):', eng.byId.get('v').value, eng.info(eng.byId.get('v')).undefFns);
}
// 2. slider over graph: plot updates
{
  const eng = new Engine();
  const items = [mk('a', 'a=1'), mk('c', 'y=a*x')];
  eng.update(items);
  const node = eng.byId.get('c');
  const pr = (n) => buildNodePrims(n, n.item, view, 1).prims[0].lines[0];
  const l1 = pr(node);
  eng.setSlider('a', 2);
  const l2 = pr(eng.byId.get('c'));
  console.log('slider plot changes:', l1[1] !== l2[1], l1[1], l2[1]);
}
// 3. slider range edge cases
for (const t of ['a=0', 'a=1e10', 'a=-5', 'a=1/3', 'a=pi', 'a=1e-10', 'a=123456', 'a=-1e300', 'a=1e308*10', 'a=0.5']) {
  const { rows } = run([t], view, false);
  const s = rows[0].inf.slider;
  console.log(t.padEnd(14), rows[0].kind, s ? `min=${s.min} max=${s.max} step=${s.step} value=${s.value}` : '', rows[0].error || '');
}
// 4. table referencing slider
{
  const { eng, rows } = run(['n=3', TB([['x_1', ['1', '2', 'n']], ['y_1', ['n', 'n^2', '1/n']]]), 'L=x_1+y_1', 'mean(x_1)']);
  console.log('table w/ slider:', rows[2].vt, rows[3].vt);
  eng.setSlider(rows[0].node.id, 4);
  console.log('after n=4:', eng.nodes[2].valueText, eng.nodes[3].valueText);
}
// 5. dup col names / table named like var
{
  const { rows } = run([TB([['x_1', ['1', '2']], ['x_1', ['3', '4']]]), 'x_1=5', 'x_1']);
  console.log('dup col:', rows.map((r) => r.kind + ':' + (r.error || '') + ':' + (r.node.cols ? JSON.stringify(r.node.cols.map((c) => c.err)) : '')));
}
// 6. domain strings for param/polar
{
  const items = [mk('p', '(cos(t),sin(t))', { domain: { min: '0', max: 'pi' } }), mk('q', 'r=theta', { domain: { min: '-pi', max: '' } }), mk('w', '(t,t)', { domain: { min: 'zzz', max: '1' } }), mk('z', '(t,t)', { domain: { min: '2', max: '1' } }), mk('k', '(t,t)', { domain: { min: '0', max: '1e9' } })];
  const eng = new Engine(); eng.update(items);
  for (const n of eng.nodes) { const t0 = performance.now(); const r = buildNodePrims(n, n.item, view, 1); console.log('domain', n.item.text, JSON.stringify(n.item.domain), 'domErr=' + (n.domain && n.domain.err), 'lines=' + (r.prims[0] ? r.prims[0].lines.length : 0), r.error || '', (performance.now() - t0).toFixed(0) + 'ms'); }
  const p = eng.nodes[0]; const lines = buildNodePrims(p, p.item, view, 1).prims[0].lines[0];
  console.log('half circle end y(px):', lines[lines.length - 1], 'x:', lines[lines.length - 2]);
}
console.log(fails ? fails + ' FAILS' : 'done');
