import { renderPatch, stats, spectrum } from './offline.mjs';
import { DEMOS } from '../src/lib/demos.js';
const d = DEMOS.find((x) => x.id === (process.argv[2] || 'techno'));
const variants = JSON.parse(process.argv[3] || '{}');
const bands = (L) => { // average power per band across windows
  const out = { low: 0, mid: 0, high: 0 }; let n = 0;
  for (let t = 4; t < 14; t += 1) {
    const sp = spectrum(L, 48000 * t, 8192);
    const b = (f0, f1) => { let s = 0; for (let i = Math.floor((f0 * 8192) / 48000); i < Math.floor((f1 * 8192) / 48000); i++) s += Math.pow(10, sp[i] / 10); return s; };
    out.low += b(20, 150); out.mid += b(150, 2000); out.high += b(2000, 20000); n++;
  }
  for (const k in out) out[k] = (10 * Math.log10(out[k] / n + 1e-15)).toFixed(1);
  return out;
};
for (const [name, mods] of Object.entries({ all: {}, ...variants })) {
  const patch = d.build();
  for (const [id, params] of Object.entries(mods)) Object.assign(patch.modules.find((m) => m.id === id).params, params);
  const { L } = renderPatch(patch, 14);
  const s = stats(L.subarray(48000 * 4));
  console.log(name.padEnd(12), 'rms', s.rmsDb.toFixed(1), 'peak', s.peakDb.toFixed(1), bands(L));
}
