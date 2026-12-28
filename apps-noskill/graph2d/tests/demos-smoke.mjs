globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }) };
import { DEMOS } from '../src/lib/demos.js';
import { Engine } from '../src/lib/engine/engine.js';
import { buildNodePrims, makeView } from '../src/lib/engine/plot.js';

let bad = 0;
for (const d of DEMOS) {
  const made = d.make();
  const items = made.items.map((it, i) => ({ id: 'd' + i, color: '#2d70b3', style: {}, ...it }));
  const eng = new Engine();
  eng.update(items);
  const view = makeView(made.view.cx, made.view.cy, made.view.sx, made.view.sy, 900, 650);
  let total = 0;
  const problems = [];
  for (const node of eng.nodes) {
    const inf = eng.info(node);
    if (inf.error) problems.push(`${node.item.text}: ${inf.error}`);
    if (inf.undef.length) problems.push(`${node.item.text}: undefined ${inf.undef}`);
    const t0 = performance.now();
    const r = buildNodePrims(node, node.item, view, 1);
    total += performance.now() - t0;
    if (r.error) problems.push(`${node.item.text}: draw error ${r.error}`);
  }
  console.log(`${d.id.padEnd(12)} ${eng.nodes.length} items, draw ${total.toFixed(0)}ms`, problems.length ? '\n   ' + problems.join('\n   ') : 'OK');
  bad += problems.length;
}
console.log(bad ? `${bad} problems` : 'ALL DEMOS OK');
