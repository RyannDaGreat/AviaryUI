import { run, makeView } from './h.mjs';
const view = makeView(0, 0, 50, 50, 900, 600);
for (const src of process.argv.slice(2)) {
  const { rows } = run([src], view, true);
  const lines = rows[0].prims.filter((p) => p.k === 'poly').flatMap((p) => p.lines);
  console.log('==', src, 'lines=' + lines.length);
  lines.forEach((l, i) => {
    const n = l.length / 2;
    const closed = Math.hypot(l[0] - l[l.length - 2], l[1] - l[l.length - 1]);
    console.log(`  #${i} n=${n} start=(${l[0].toFixed(1)},${l[1].toFixed(1)}) end=(${l[l.length - 2].toFixed(1)},${l[l.length - 1].toFixed(1)}) gapStartEnd=${closed.toFixed(2)}`);
  });
  // min gap between endpoints of different lines
  const ends = [];
  lines.forEach((l, i) => { ends.push([l[0], l[1], i]); ends.push([l[l.length - 2], l[l.length - 1], i]); });
  let mg = [];
  for (let a = 0; a < ends.length; a++) for (let b = a + 1; b < ends.length; b++) { const d = Math.hypot(ends[a][0] - ends[b][0], ends[a][1] - ends[b][1]); if (d < 3) mg.push([ends[a][2], ends[b][2], d.toFixed(2)]); }
  console.log('  near endpoints (<3px):', JSON.stringify(mg));
}
