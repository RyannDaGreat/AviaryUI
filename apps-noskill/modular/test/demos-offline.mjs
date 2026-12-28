import { renderPatch, stats, spectrum, writeWav } from './offline.mjs';
import { DEMOS } from '../src/lib/demos.js';

const secs = +(process.argv[2] || 24);
for (const d of DEMOS) {
  const patch = d.build();
  const t0 = performance.now();
  const hooks = {};
  if (d.id === 'keys') {
    hooks.each = (eng, t) => {
      // play a little phrase on the keyboard
      const notes = [60, 64, 67, 72];
      const k = Math.floor(t / 1.5);
      if (hooks.last !== k) { hooks.last = k; eng.handle({ t: 'note', on: false, note: notes[(k + 3) % 4] }); eng.handle({ t: 'note', on: true, note: notes[k % 4], vel: 0.8 }); }
    };
  }
  const { L, R, eng, msgs } = renderPatch(patch, secs, 48000, hooks);
  const dt = performance.now() - t0;
  const sL = stats(L), sR = stats(R);
  // loudness by 4-second windows
  const win = 48000 * 4, rms = [];
  for (let i = 0; i + win <= L.length; i += win) rms.push(stats(L.subarray(i, i + win)).rmsDb.toFixed(1));
  let clip = 0;
  for (let i = 0; i < L.length; i++) if (Math.abs(L[i]) > 0.98) clip++;
  const sp = spectrum(L, 48000 * 8, 8192);
  const band = (f0, f1) => { let s = 0; for (let i = Math.floor((f0 * 8192) / 48000); i < Math.floor((f1 * 8192) / 48000); i++) s += Math.pow(10, sp[i] / 10); return (10 * Math.log10(s + 1e-15)).toFixed(0); };
  console.log(`\n== ${d.name}  rt x${((secs * 1000) / dt).toFixed(1)}  peak ${sL.peakDb.toFixed(1)} dB  rms ${sL.rmsDb.toFixed(1)}/${sR.rmsDb.toFixed(1)} dB  nan ${sL.nan + sR.nan}  clip ${clip}`);
  console.log('   rms/4s:', rms.join(' '), '| bands <120:', band(20, 120), '120-1k:', band(120, 1000), '1-5k:', band(1000, 5000), '5k+:', band(5000, 20000));
  const silent = [];
  for (const m of eng.mods.values()) if (m.outs.length && m.peak.every((p) => p === 0) && !['out'].includes(m.type)) {
    // peak resets on publish; inspect last buffers instead
    if (m.outs.every((o) => o.every((v) => v === 0))) silent.push(m.id);
  }
  console.log('   quiet modules at end:', silent.join(',') || 'none');
  writeWav(`/tmp/demo-${d.id}.wav`, L, R);
}
