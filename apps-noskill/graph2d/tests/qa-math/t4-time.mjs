import { run, makeView } from './h.mjs';
const items = process.argv.slice(2);
const view = makeView(0, 0, 50, 50, 900, 600);
for (const it of items) {
  const lines = it.split(';;');
  const t0 = performance.now();
  const { rows } = run(lines, view, true);
  const r = rows[rows.length - 1];
  console.log(it.padEnd(50), (performance.now() - t0).toFixed(0) + 'ms', 'upd=' + r.tu.toFixed(0), 'draw=' + r.td.toFixed(0), r.kind, r.error || '', r.derr || '', 'polys=' + r.prims.filter((p) => p.k === 'poly').reduce((s, p) => s + p.lines.length, 0));
}
