import { run, makeView } from './h.mjs';
// usage: node t5-geom.mjs "<expr>[;;pre]" [view=cx,cy,sx,sy]
const args = process.argv.slice(2);
let vw = [0, 0, 50, 50];
const exprs = [];
for (const a of args) { if (a.startsWith('view=')) vw = a.slice(5).split(',').map(Number); else exprs.push(a); }
const W = 900, H = 600;
const view = makeView(vw[0], vw[1], vw[2], vw[3], W, H);
const f = (n) => Math.round(n);
for (const e of exprs) {
  const lines = e.split(';;');
  const t0 = performance.now();
  const { rows } = run(lines, view, true);
  const r = rows[rows.length - 1];
  const dt = performance.now() - t0;
  console.log('==', e, '|', r.kind, r.error || '', r.derr || '', dt.toFixed(0) + 'ms');
  for (const p of r.prims) {
    if (p.k === 'poly') {
      console.log('  poly lines=' + p.lines.length);
      p.lines.forEach((l, i) => {
        const n = l.length / 2;
        let maxSeg = 0, bad = 0, mn = 1e9, mx = -1e9;
        for (let k = 2; k < l.length; k += 2) {
          const d = Math.hypot(l[k] - l[k - 2], l[k + 1] - l[k - 1]);
          if (d > maxSeg) maxSeg = d;
          const a = l[k - 1], b = l[k + 1]; mn = Math.min(mn, a, b); mx = Math.max(mx, a, b);
          if ((a < 0 && b > H) || (a > H && b < 0)) bad++;
        }
        if (i < 14) console.log(`    #${i} n=${n} first=(${f(l[0])},${f(l[1])}) last=(${f(l[l.length - 2])},${f(l[l.length - 1])}) maxSeg=${f(maxSeg)} fullHeightJumps=${bad} py[${f(mn)},${f(mx)}]`);
      });
      if (p.lines.length > 14) console.log('    ...');
    } else if (p.k === 'dots') console.log('  dots n=' + p.pts.length / 2);
    else console.log('  ' + p.k, p.rw ? `${p.rw}x${p.rh}@${p.rx},${p.ry}` : '');
  }
}
