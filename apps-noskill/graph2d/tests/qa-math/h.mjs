globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }) };
export { Engine } from '../../src/lib/engine/engine.js';
import { Engine } from '../../src/lib/engine/engine.js';
export { buildNodePrims, makeView } from '../../src/lib/engine/plot.js';
import { buildNodePrims, makeView } from '../../src/lib/engine/plot.js';
export { parse, emptyKnown } from '../../src/lib/math/parser.js';

let id = 0;
export const E = (text, extra = {}) => ({ id: 'i' + ++id, type: 'expr', text, color: '#2d70b3', style: {}, ...extra });
export const TB = (cols) => ({ id: 'i' + ++id, type: 'table', cols: cols.map(([name, cells]) => ({ name, cells: cells.map(String) })) });

/** Evaluate a doc (array of strings or items). Returns {eng, rows}. */
export function run(lines, view = makeView(0, 0, 50, 50, 900, 600), draw = true) {
  const items = lines.map((l) => (typeof l === 'string' ? E(l) : l));
  const eng = new Engine();
  const t0 = performance.now();
  eng.update(items);
  const tu = performance.now() - t0;
  const rows = eng.nodes.map((node) => {
    const inf = eng.info(node);
    let prims = [], derr = null, td = 0;
    if (draw) {
      const t1 = performance.now();
      try { const r = buildNodePrims(node, node.item, view, 1); prims = r.prims; derr = r.error; } catch (e) { derr = 'THROW ' + e.message; }
      td = performance.now() - t1;
    }
    return { text: node.item.text, node, inf, kind: inf.kind, error: inf.error, vt: inf.valueText, value: node.value, prims, derr, td, tu };
  });
  return { eng, rows };
}
export const val = (src, pre = []) => { const { rows } = run([...pre, src], undefined, false); return rows[rows.length - 1]; };
export const num = (src, pre) => { const r = val(src, pre); return r.error ? 'ERR:' + r.error : r.value; };
export const polyCount = (r) => r.prims.filter((p) => p.k === 'poly').reduce((s, p) => s + p.lines.length, 0);
export let fails = 0;
export function check(name, ok, detail = '') { if (!ok) { fails++; console.log('FAIL', name, detail); } }
export function close(name, got, exp, tol = 1e-6) {
  const ok = typeof got === 'number' && typeof exp === 'number' && (Math.abs(got - exp) <= tol * Math.max(1, Math.abs(exp)) || (Number.isNaN(got) && Number.isNaN(exp)));
  if (!ok) { fails++; console.log('FAIL', name, 'got', JSON.stringify(got), 'exp', JSON.stringify(exp)); }
}
