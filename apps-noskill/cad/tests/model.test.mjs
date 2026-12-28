import Module from 'manifold-3d';
import { setKernel } from '../src/lib/kernel.js';
import { rebuild, bodyStats, disposeResult } from '../src/lib/model.js';
import { DEMOS } from '../src/lib/demos.js';

const wasm = await Module();
wasm.setup();
setKernel(wasm);

const only = process.argv[2];
for (const d of DEMOS) {
  if (only && d.id !== only) continue;
  const p = d.make();
  const res = rebuild(p);
  const st = bodyStats(res);
  console.log(`\n== ${d.title}: ${res.bodies.length} bodies, vol=${st.vol.toFixed(1)} area=${st.area.toFixed(1)} bbox=${st.min.map((v) => v.toFixed(1))}..${st.max.map((v) => v.toFixed(1))} ${res.ms.toFixed(0)}ms`);
  for (const f of p.features) {
    const s = res.status[f.id];
    const sk = res.sk[f.id];
    const extra = sk ? ` solve=${sk.solve.status} dof=${sk.solve.dof} regions=${sk.regions.length}${sk.open.length ? ' OPEN:' + sk.open.length : ''}${sk.solve.conflicts?.length ? ' conf=' + sk.solve.conflicts : ''}` : '';
    if (s.state !== 'ok' || sk) console.log(`  ${f.id}: ${s.state} ${s.msg}${extra}`);
  }
  for (const b of res.bodies) console.log(`  body ${b.id}: vol=${b.m.volume().toFixed(1)} tris=${b.m.numTri()}`);
  disposeResult(res);
}
