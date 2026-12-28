import { renderPatch, stats, spectrum, writeWav } from './offline.mjs';

const m = (id, type, params = {}) => ({ id, type, params });
const c = (a, ap, b, bp) => ({ from: [a, ap], to: [b, bp] });
const patch = {
  modules: [
    m('clk', 'clock', { bpm: 120 }), m('seq', 'seq', { steps: 8 }), m('vco', 'vco', { wave: 2 }),
    m('env', 'adsr', { a: 0.003, d: 0.2, s: 0, r: 0.1 }), m('vcf', 'vcf', { cutoff: 400, res: 0.5, cv: 0.6 }), m('vca', 'vca'),
    m('out', 'out'),
  ],
  cables: [
    c('clk', 's', 'seq', 'clk'), c('seq', 'pitch', 'vco', 'pitch'), c('seq', 'gate', 'env', 'gate'),
    c('vco', 'out', 'vcf', 'in'), c('env', 'out', 'vcf', 'cut'), c('vcf', 'out', 'vca', 'in'),
    c('env', 'out', 'vca', 'cv'), c('vca', 'out', 'out', 'l'),
  ],
};
const t0 = performance.now();
const { L, R } = renderPatch(patch, 8);
const dt = performance.now() - t0;
console.log('seq bass', stats(L), 'render ms', dt.toFixed(0), 'RT factor', (8000 / dt).toFixed(1));
writeWav('/tmp/seqbass.wav', L, R);

// VCO pitch accuracy
{
  const p = { modules: [m('v', 'vco', { wave: 0 }), m('o', 'out')], cables: [c('v', 'out', 'o', 'l')] };
  const { L } = renderPatch(p, 1);
  const sp = spectrum(L, 20000, 8192);
  let mx = 0, mi = 0; for (let i = 1; i < sp.length; i++) if (sp[i] > mx) { mx = sp[i]; mi = i; }
  console.log('sine peak Hz', (mi * 48000) / 8192, 'expect 261.6');
}
// saw alias check
{
  const p = { modules: [m('v', 'vco', { wave: 2, oct: 2, semi: 7 }), m('o', 'out')], cables: [c('v', 'out', 'o', 'l')] };
  const { L } = renderPatch(p, 1);
  console.log('saw stats', stats(L));
}
// noise colours, lfo, quant, euclid, clock div
{
  const p = { modules: [m('n', 'noise'), m('o', 'out'), m('l', 'lfo', { rate: 5 }), m('q', 'quant', { scale: 8 }), m('a', 'attn', { o1: 0.3, g1: 0 }), m('r', 'rand'), m('e', 'euclid', { hits: 5 }), m('ck', 'clock'), m('cd', 'clkdiv')],
    cables: [c('n', 'pink', 'o', 'l'), c('a', 'out1', 'q', 'in'), c('ck', 's', 'e', 'clk'), c('ck', 'q', 'cd', 'clk')] };
  const { L, eng } = renderPatch(p, 3);
  console.log('pink', stats(L));
  const q = eng.mods.get('q').outs[0][0];
  console.log('quant out of 0.3V (3.6 semis) in maj pent ->', q * 12);
  console.log('lfo', eng.mods.get('l').getState(), 'rand', eng.mods.get('r').getState());
}
