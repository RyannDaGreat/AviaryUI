globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }) };
import { Engine } from '../src/lib/engine/engine.js';
import { buildNodePrims, makeView } from '../src/lib/engine/plot.js';

let id = 0;
const E = (text, extra = {}) => ({ id: 'i' + ++id, type: 'expr', text, color: '#2d70b3', style: {}, ...extra });
const items = [
  E('a=2'),
  E('y=a*x^2'),
  E('f(x)=sin(x)+a'),
  E('x^2+y^2=4'),
  E('y<x {x>0}'),
  E('(cos(t),sin(t))'),
  E('r=1+cos(theta)'),
  E('P=(1,2)'),
  E('L=[1...5]'),
  E('mean(L)+a'),
  E('y=1/x'),
  E('y=tan(x)'),
  E('y={x<0:-x,x}'),
  E('q=q+1'),
  E('y=zz*x'),
  { id: 'tb', type: 'table', cols: [{ name: 'x_1', cells: ['1', '2', '3', '4', '5'] }, { name: 'y_1', cells: ['2.1', '3.9', '6.2', '7.8', '10.1'] }] },
  E('y_1~mx_1+b'),
  E('y=[1,2,3]x'),
  E('y=sum(k,1,5,sin(kx)/k)'),
  E('d/dx x^3'),
  E('int(0,a,x^2)'),
  E('y=f\'(x)'),
  E('((x-1)/2)^2+(y/3)^2<=1'),
  E('polygon((0,0),(1,0),(0,1))'),
];
const eng = new Engine();
eng.update(items);
const view = makeView(0, 0, 40, 40, 800, 600);
for (const node of eng.nodes) {
  const inf = eng.info(node);
  let extra = '';
  const t0 = performance.now();
  const { prims, error } = buildNodePrims(node, node.item, view, 1);
  const dt = (performance.now() - t0).toFixed(1);
  const segs = prims.map((p) => p.k + (p.lines ? `[${p.lines.length}]` : ''));
  console.log(String(node.item.text ?? node.item.type).padEnd(34), inf.kind.padEnd(10), (inf.error || '').padEnd(30), (inf.valueText || '').slice(0, 24).padEnd(24), segs.join(','), dt + 'ms', error ? 'DRAWERR ' + error : '');
  if (node.reg) console.log('   reg', JSON.stringify(node.reg.params), node.reg.r2);
  if (inf.undef.length) console.log('   undefined:', inf.undef);
}
// slider change
const s = eng.nodes[0];
eng.setSlider(s.id, 3);
console.log('after slider a=3: mean(L)+a =', eng.nodes[9].valueText);
