import { run, makeView } from './h.mjs';
// spurious segments across asymptotes: for monotone-branch functions, a segment going the "wrong way" by > thr px is spurious.
const cases = [
  ['y=tan(x)', +1, 'dec_px'], // tan increasing => py decreasing; spurious has dy_px > thr
  ['y=1/x', -1, 'inc_px'], // 1/x decreasing => py increasing; spurious has dy_px < -thr
  ['y=-tan(x)', -1, ''],
  ['y=1/(x-1)', -1, ''],
  ['y=tan(x)+x', +1, ''],
  ['y=1/sin(x)', 0, ''],
  ['y=tan(2x)', +1, ''],
  ['y=tan(x/10)', +1, ''],
  ['y=x/(x^2-1)', 0, ''],
  ['y=1/(x^2-1)', 0, ''],
  ['y=ln(abs(x))', 0, ''],
  ['y=tan(x^2)', 0, ''],
  ['y=1/x^3', -1, ''],
];
const views = [[0, 0, 50, 50], [0, 0, 50, 5], [0, 0, 5, 50], [0, 0, 2, 2], [0, 0, 500, 500], [0, 0, 1e-2, 1e-2], [3, 100, 100, 1], [1, 0, 1000, 1000], [0.0001, 0, 1e5, 1e5]];
for (const [src, dir] of cases) {
  for (const v of views) {
    const view = makeView(v[0], v[1], v[2], v[3], 900, 600);
    const t0 = performance.now();
    const { rows } = run([src], view, true);
    const dt = performance.now() - t0;
    const lines = rows[0].prims.filter((p) => p.k === 'poly').flatMap((p) => p.lines);
    let spurious = 0, ex = null;
    for (const l of lines) for (let k = 2; k < l.length; k += 2) {
      const dy = l[k + 1] - l[k - 1], dx = l[k] - l[k - 2];
      // segment must intersect viewport vertically to matter
      const ymin = Math.min(l[k + 1], l[k - 1]), ymax = Math.max(l[k + 1], l[k - 1]);
      if (ymax < 0 || ymin > 600) continue;
      if (dir !== 0 && Math.abs(dy) > 60 && Math.sign(dy) === dir * 1 && Math.abs(dx) < 2 * Math.abs(dy) + 5) { spurious++; if (!ex) ex = [l[k - 2], l[k - 1], l[k], l[k + 1]].map(Math.round); }
    }
    // generic: segments spanning > 2*H where both endpoints are far outside on opposite sides, regardless of dir
    let across = 0;
    for (const l of lines) for (let k = 2; k < l.length; k += 2) { const a = l[k - 1], b = l[k + 1]; if ((a < -50 && b > 650) || (a > 650 && b < -50)) across++; }
    console.log(src.padEnd(16), JSON.stringify(v).padEnd(24), 'lines=' + String(lines.length).padEnd(4), 'wrongDirSegs=' + spurious, ex ? JSON.stringify(ex) : '', 'acrossScreen=' + across, dt > 200 ? 'SLOW ' + dt.toFixed(0) : '');
  }
}
