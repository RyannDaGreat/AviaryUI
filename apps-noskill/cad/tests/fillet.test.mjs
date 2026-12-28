import Module from 'manifold-3d';
import { setKernel } from '../src/lib/kernel.js';
import { rebuild, disposeResult } from '../src/lib/model.js';
import { DEMOS } from '../src/lib/demos.js';

const wasm = await Module();
wasm.setup();
setKernel(wasm);
const vols = (p) => {
  const r = rebuild(p);
  const v = r.bodies.map((b) => `${b.id}:${b.m.volume().toFixed(1)}`);
  const w = Object.entries(r.status).filter(([, s]) => s.state !== 'ok').map(([k, s]) => `${k}:${s.state}:${s.msg}`);
  disposeResult(r);
  return v.join(' ') + (w.length ? '  WARN ' + w.join(' | ') : '');
};
for (const d of DEMOS) {
  const p = d.make();
  const fil = p.features.filter((f) => f.type === 'fillet');
  if (!fil.length) continue;
  console.log(d.title);
  console.log('  with   ', vols(p));
  for (const f of fil) {
    f.suppressed = true;
    console.log('  w/o', f.id, vols(p));
    f.suppressed = false;
  }
}
