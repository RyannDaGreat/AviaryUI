// Fuzz: random patches (all module types, random cables incl. feedback loops, random params) must never throw,
// never output NaN/Infinity and must stay bounded.
import { renderPatch } from './offline.mjs';
import { MODULES, defaultParams } from '../src/lib/defs.js';

let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const types = Object.keys(MODULES).filter((t) => !MODULES[t].noDsp);

function randParams(type) {
  const p = defaultParams(type);
  for (const [k, d] of Object.entries(MODULES[type].params)) {
    if (d.type === 'knob') {
      const t = rnd();
      p[k] = d.curve === 'exp' ? d.min * Math.pow(d.max / d.min, t) : d.min + (d.max - d.min) * t;
      if (d.step) p[k] = Math.round(p[k]);
    } else if (d.type === 'choice') p[k] = Math.floor(rnd() * d.options.length);
    else if (d.type === 'toggle') p[k] = rnd() < 0.5 ? 1 : 0;
  }
  return p;
}

let bad = 0;
const N = +(process.argv[2] || 40);
for (let n = 0; n < N; n++) {
  const modules = [], cables = [];
  const count = 8 + Math.floor(rnd() * 22);
  for (let i = 0; i < count; i++) { const t = pick(types); modules.push({ id: 'm' + i, type: t, params: randParams(t) }); }
  modules.push({ id: 'out', type: 'out', params: defaultParams('out') });
  const ccount = count * 2;
  for (let i = 0; i < ccount; i++) {
    const a = pick(modules.filter((m) => MODULES[m.type].outputs.length)), b = pick(modules.filter((m) => MODULES[m.type].inputs.length));
    cables.push({ id: 'c' + i, from: [a.id, pick(MODULES[a.type].outputs).id], to: [b.id, pick(MODULES[b.type].inputs).id] });
  }
  for (const m of modules) if (m.type === 'out') cables.push({ id: 'cc' + m.id, from: [pick(modules.filter((x) => MODULES[x.type].outputs.length)).id, 'out'], to: ['out', 'l'] });
  const valid = cables.filter((c) => { const a = modules.find((m) => m.id === c.from[0]), b = modules.find((m) => m.id === c.to[0]); return MODULES[a.type].outputs.some((p) => p.id === c.from[1]) && MODULES[b.type].inputs.some((p) => p.id === c.to[1]); });
  try {
    const { L, R } = renderPatch({ modules, cables: valid }, 4, 48000, {
      each: (eng, t) => { if (rnd() < 0.3) { const m = pick(modules); const d = MODULES[m.type]; const ks = Object.keys(d.params).filter((k) => d.params[k].type === 'knob'); if (ks.length) { const k = pick(ks), pd = d.params[k]; eng.handle({ t: 'param', id: m.id, k, v: pd.min + (pd.max - pd.min) * rnd() }); } } },
    });
    let pk = 0, nan = 0;
    for (let i = 0; i < L.length; i++) { const a = Math.abs(L[i]), b = Math.abs(R[i]); if (!(a === a) || !(b === b) || !isFinite(a) || !isFinite(b)) nan++; else pk = Math.max(pk, a, b); }
    if (nan || pk > 1.01) { bad++; console.log(`patch ${n}: nan=${nan} peak=${pk}`); }
  } catch (e) { bad++; console.log(`patch ${n} THREW`, e.stack.split('\n').slice(0, 3).join(' | ')); }
}
console.log(bad ? `${bad}/${N} fuzz patches had problems` : `fuzz OK: ${N} random patches, all finite and bounded`);
process.exitCode = bad ? 1 : 0;
