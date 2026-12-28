const mkCanvas = () => { const c = { width: 0, height: 0, _img: null, getContext: () => ({ createImageData: (w, h) => (c._img = { w, h, data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }; return c; };
globalThis.document = { createElement: mkCanvas };
const { Engine } = await import('../../src/lib/engine/engine.js');
const { buildNodePrims, makeView } = await import('../../src/lib/engine/plot.js');
const W = 900, H = 600;
const cases = [
  ['y>x^2', (x, y) => y > x * x],
  ['y<=x {x>0}', (x, y) => y <= x && x > 0],
  ['x^2+y^2<1', (x, y) => x * x + y * y < 1],
  ['1<x<3', (x, y) => x > 1 && x < 3],
  ['1<x^2+y^2<4', (x, y) => { const r = x * x + y * y; return r > 1 && r < 4; }],
  ['y>x>0', (x, y) => y > x && x > 0],
  ['x>y>x^2', (x, y) => x > y && y > x * x],
  ['y>sin(x)', (x, y) => y > Math.sin(x)],
  ['y>tan(x)', (x, y) => y > Math.tan(x)],
  ['y>1/x', (x, y) => y > 1 / x],
  ['|x|+|y|<3', (x, y) => Math.abs(x) + Math.abs(y) < 3],
  ['y<x^2 {y>-2}', (x, y) => y < x * x && y > -2],
  ['x^2+y^2>=4', (x, y) => x * x + y * y >= 4],
  ['0<y<1', (x, y) => y > 0 && y < 1],
  ['y>floor(x)', (x, y) => y > Math.floor(x)],
  ['x^2+y^2<0.0004', (x, y) => x * x + y * y < 0.0004],
  ['sin(x)>sin(y)', (x, y) => Math.sin(x) > Math.sin(y)],
  ['y>x^2 {x>0} {x<2}', (x, y) => y > x * x && x > 0 && x < 2],
  ['x^2+y^2<4 {y>0}', (x, y) => x * x + y * y < 4 && y > 0],
  ['y<=0.5', (x, y) => y <= 0.5],
  ['x>=y', (x, y) => x >= y],
  ['y>ln(x)', (x, y) => y > Math.log(x)],
];
let id = 0;
for (const [src, pred] of cases) {
  const eng = new Engine();
  eng.update([{ id: 'a', type: 'expr', text: src, color: '#2d70b3', style: {} }]);
  const node = eng.nodes[0];
  const view = makeView(0, 0, 50, 50, W, H);
  const t0 = performance.now();
  const { prims, error } = buildNodePrims(node, node.item, view, 1);
  const dt = performance.now() - t0;
  const rs = prims.find((p) => p.k === 'raster');
  let bad = 0, tot = 0; const ex = [];
  const img = rs && rs.canvas._img;
  for (let py = 1; py < H; py += 3) for (let px = 1; px < W; px += 3) {
    const x = (px - W / 2) / 50, y = -(py - H / 2) / 50;
    // skip points close to boundary (within 2px) to avoid AA noise: test the 4 neighbours agree
    const p0 = pred(x, y), pn = [pred(x + 2 / 50, y), pred(x - 2 / 50, y), pred(x, y + 2 / 50), pred(x, y - 2 / 50)];
    if (pn.some((q) => q !== p0)) continue;
    let a = 0;
    if (rs) { const ix = px - rs.rx, iy = py - rs.ry; if (ix >= 0 && iy >= 0 && ix < rs.rw && iy < rs.rh) a = img.data[(iy * img.w + ix) * 4 + 3]; }
    const got = a >= 128;
    tot++;
    if (got !== p0) { bad++; if (ex.length < 3) ex.push([px, py, a]); }
  }
  console.log(src.padEnd(22), node.kind, node.error || '', error || '', `raster=${rs ? rs.rw + 'x' + rs.rh : 'none'} mismatch=${bad}/${tot}`, ex.length ? JSON.stringify(ex) : '', 'boundaries=' + prims.filter((p) => p.k === 'poly').length, dt.toFixed(0) + 'ms');
}
