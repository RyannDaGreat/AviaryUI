import { run, makeView } from './h.mjs';
const W = 900, H = 600;
const cases = [
  ['x^2+y^2=4', (x, y) => x * x + y * y - 4],
  ['x^2+y^2=0.001', (x, y) => x * x + y * y - 0.001],
  ['x^3+y^3=6xy', (x, y) => x ** 3 + y ** 3 - 6 * x * y],
  ['y^2=x^3-x', (x, y) => y * y - x ** 3 + x],
  ['sin(x)=sin(y)', (x, y) => Math.sin(x) - Math.sin(y)],
  ['x^2=y^2', (x, y) => x * x - y * y],
  ['x*y=1', (x, y) => x * y - 1],
  ['x^2+y^2=4 {x>0}', (x, y) => (x > 0 ? x * x + y * y - 4 : NaN)],
  ['(x^2+y^2)^2=4(x^2-y^2)', (x, y) => (x * x + y * y) ** 2 - 4 * (x * x - y * y)],
  ['y^2=x^2(x+1)', (x, y) => y * y - x * x * (x + 1)],
  ['x^4+y^4=1', (x, y) => x ** 4 + y ** 4 - 1],
  ['|x|+|y|=3', (x, y) => Math.abs(x) + Math.abs(y) - 3],
  ['sin(x)*cos(y)=0.5', (x, y) => Math.sin(x) * Math.cos(y) - 0.5],
  ['y=tan(x)', (x, y) => y - Math.tan(x)],
  ['x*y=0', (x, y) => x * y],
  ['y^2=x^3', (x, y) => y * y - x ** 3],
  ['x^2+y^2=1/(x^2+y^2)', (x, y) => x * x + y * y - 1 / (x * x + y * y)],
  ['floor(x)=floor(y)', (x, y) => Math.floor(x) - Math.floor(y)],
  ['sin(x^2+y^2)=0', (x, y) => Math.sin(x * x + y * y)],
  ['x^2+y^2=100', (x, y) => x * x + y * y - 100],
  ['(x-1)^2+y^2=0', (x, y) => (x - 1) ** 2 + y * y],
  ['x^2+y^2=-1', (x, y) => x * x + y * y + 1],
  ['y=x^2 {y<4}', (x, y) => (y < 4 ? y - x * x : NaN)],
  ['x^2/y=1', (x, y) => x * x / y - 1],
  ['ln(x)=ln(y)', (x, y) => Math.log(x) - Math.log(y)],
  ['sqrt(x)=sqrt(y)', (x, y) => Math.sqrt(x) - Math.sqrt(y)],
];
const only = process.argv[2];
for (const [src, g] of cases) {
  if (only && !src.includes(only)) continue;
  const t0 = performance.now();
  const view = makeView(0, 0, 50, 50, W, H);
  const { rows } = run([src], view, true);
  const r = rows[0];
  const dt = performance.now() - t0;
  const lines = r.prims.filter((p) => p.k === 'poly').flatMap((p) => p.lines);
  const verts = [];
  lines.forEach((l, li) => { for (let k = 0; k < l.length; k += 2) verts.push([l[k], l[k + 1], li]); });
  const toWx = (px) => (px - W / 2) / 50, toWy = (py) => -(py - H / 2) / 50;
  // precision: pixel distance estimate
  let maxErr = 0;
  for (const [px, py] of verts) {
    const x = toWx(px), y = toWy(py);
    const v = g(x, y);
    if (!Number.isFinite(v)) continue;
    const e = 1e-4;
    const gx = (g(x + e, y) - g(x - e, y)) / (2 * e), gy = (g(x, y + e) - g(x, y - e)) / (2 * e);
    const gr = Math.hypot(gx, gy) * 50; // per px
    if (gr > 0) maxErr = Math.max(maxErr, Math.abs(v) / gr);
  }
  // coverage: grid of 2px; sign change -> need vertex within 4px
  const bins = new Map();
  for (const [px, py] of verts) { const k = Math.floor(px / 6) + ',' + Math.floor(py / 6); (bins.get(k) || bins.set(k, []).get(k)).push([px, py]); }
  const near = (px, py, d) => {
    for (let i = Math.floor((px - d) / 6); i <= Math.floor((px + d) / 6); i++) for (let j = Math.floor((py - d) / 6); j <= Math.floor((py + d) / 6); j++) {
      const l = bins.get(i + ',' + j); if (l) for (const [qx, qy] of l) if (Math.hypot(qx - px, qy - py) <= d) return true;
    }
    return false;
  };
  let miss = 0, total = 0; const missEx = [];
  const step = 2;
  const prev = [];
  for (let py = 0; py <= H; py += step) {
    const row = [];
    for (let px = 0; px <= W; px += step) {
      const v = g(toWx(px), toWy(py));
      row.push(v);
      const l = px > 0 ? row[row.length - 2] : NaN, u = py > 0 ? prev[row.length - 1] : NaN;
      const chk = (a, b) => Number.isFinite(a) && Number.isFinite(b) && (a > 0) !== (b > 0) && Math.abs(a - b) < 50;
      if (chk(v, l) || chk(v, u)) { total++; if (!near(px, py, 5)) { miss++; if (missEx.length < 4) missEx.push([px, py]); } }
    }
    prev.length = 0; prev.push(...row);
  }
  // duplicates: vertices from different polylines at (near) identical position
  let dup = 0;
  for (const [px, py, li] of verts) {
    const l = bins.get(Math.floor(px / 6) + ',' + Math.floor(py / 6));
    if (l && l.some(([qx, qy, ql]) => 0)) dup++;
  }
  const grid = new Map(); let dups = 0;
  for (const [px, py, li] of verts) {
    const k = Math.round(px / 1.5) + ',' + Math.round(py / 1.5);
    const o = grid.get(k);
    if (o !== undefined && o !== li) dups++;
    grid.set(k, li);
  }
  console.log(src.padEnd(28), r.kind, r.error || '', r.derr || '', `lines=${lines.length} verts=${verts.length} maxErrPx=${maxErr.toFixed(2)} cov miss=${miss}/${total}`, missEx.length ? JSON.stringify(missEx) : '', `crossLineDupVerts=${dups}`, dt.toFixed(0) + 'ms');
}
