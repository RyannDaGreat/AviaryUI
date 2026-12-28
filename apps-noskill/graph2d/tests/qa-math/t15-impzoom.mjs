import { run, makeView } from './h.mjs';
const cases = ['x^2+y^2=1', 'sin(x)=sin(y)', 'sin(x*y)=0', 'x^2+y^2=1/x', 'y=sin(1/x)', 'x*y=1', 'sin(x^2+y^2)=0', 'tan(x)=tan(y)', 'x^y=y^x', 'floor(x)=floor(y)', 'x^2+y^2<1', 'sin(x)>sin(y)', 'y>tan(x)', 'sin(100x)>sin(100y)', 'abs(x)+abs(y)=1', '1/x+1/y=1', 'x^2+y^2=r', 'sin(1/(x^2+y^2))=0'];
const views = [[0, 0, 50, 50], [0, 0, 1e-2, 1e-2], [0, 0, 1e-5, 1e-5], [0, 0, 1e5, 1e5], [0, 0, 1e7, 1e7], [1e8, 1e8, 50, 50], [0, 0, 1e-9, 1e3]];
for (const src of cases) for (const v of views) {
  const view = makeView(v[0], v[1], v[2], v[3], 900, 600);
  const t0 = performance.now();
  let r;
  try { r = run([src], view, true).rows[0]; } catch (e) { console.log('THROW', src, e.message); continue; }
  const dt = performance.now() - t0;
  const lines = r.prims.filter((p) => p.k === 'poly').flatMap((p) => p.lines);
  const nv = lines.reduce((s, l) => s + l.length / 2, 0);
  const bad = lines.some((l) => l.some((n) => !Number.isFinite(n)));
  if (dt > 150 || r.derr || bad || nv > 60000) console.log(src.padEnd(22), JSON.stringify(v).padEnd(24), r.kind, `lines=${lines.length} verts=${nv}`, dt.toFixed(0) + 'ms', r.derr || '', bad ? 'NONFINITE' : '');
}
console.log('done');
