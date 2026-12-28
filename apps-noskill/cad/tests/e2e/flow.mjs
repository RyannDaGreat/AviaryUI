import { launch, open, sleep, shot, URL_BASE } from './lib.mjs';
import fs from 'node:fs';

const results = [];
const setField = async (page, sel, text) => { await page.click(sel); await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control'); await page.keyboard.type(text); };
const check = (name, ok, extra = '') => { results.push([name, !!ok]); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };

const browser = await launch();
try {
  const { page, logs } = await open(browser, URL_BASE);
  const A = (fn, ...a) => page.evaluate(fn, ...a);
  const toPage = (x, y) => A((x, y) => { const v = window.__app.sketchView; const r = document.querySelector('[data-testid="sketch-canvas"]').getBoundingClientRect(); return { x: r.left + v.w / 2 + (x - v.cx) * v.scale, y: r.top + v.h / 2 - (y - v.cy) * v.scale }; }, x, y);
  const click = async (x, y) => { const p = await toPage(x, y); await page.mouse.click(p.x, p.y); await sleep(70); };
  const tool = async (t) => { await page.click(`[data-tool="${t}"]`); await sleep(60); };
  const stats = () => A(() => ({ n: window.__app.result.bodies.length, v: window.__app.result.bodies.reduce((s, b) => s + b.m.volume(), 0), st: Object.entries(window.__app.result.status).filter(([, s]) => s.state !== 'ok').map(([k, s]) => k + ':' + s.state + ':' + s.msg) }));

  await A(() => window.__app.newProject());
  await sleep(300);
  // ---- sketch + extrude
  await page.click('[data-testid="new-sketch"]'); await page.click('.pm button:nth-child(1)'); await sleep(700);
  await tool('rect'); await click(-20, -10); await click(20, 10);
  await tool('dim');
  await click(0, -10); await click(0, -16); await sleep(150); await page.keyboard.type('width'); // unknown param -> error
  await page.keyboard.press('Enter'); await sleep(300);
  check('invalid dim expression rejected (toast)', await A(() => window.__app.toasts.some((t) => /Invalid value/.test(t.msg))));
  await page.keyboard.press('Escape'); await sleep(100);
  await tool('dim'); await click(0, -10); await click(0, -16); await sleep(150); await page.keyboard.type('40'); await page.keyboard.press('Enter'); await sleep(300);
  await click(20, 0); await click(28, 0); await sleep(150); await page.keyboard.type('20'); await page.keyboard.press('Enter'); await sleep(300);
  await tool('circle'); await click(0, 0); await click(5, 0); await sleep(200);
  await tool('select');
  await shot(page, 'flow-1-sketch');
  const solve = await A(() => window.__app.solveInfo);
  check('rect dims solved', solve && solve.ok, JSON.stringify(solve));
  await page.click('[data-testid="finish-sketch"]'); await sleep(500);
  check('exited sketch mode', await A(() => window.__app.mode === 'model'));
  await page.keyboard.press('e'); await sleep(900);
  let s = await stats();
  check('extrude made a body', s.n === 1 && s.v > 0, JSON.stringify(s));
  await shot(page, 'flow-2-extrude');
  // edit distance via properties
  await setField(page, '#p-dist', '15'); await sleep(600);
  s = await stats();
  const expectV = (40 * 20 - Math.PI * 25) * 15;
  check('distance edit rebuilds', Math.abs(s.v - expectV) < 12, `v=${s.v.toFixed(1)} expected ${expectV.toFixed(1)}`);
  // parameter
  await page.click('.tabs button:nth-child(2)'); await sleep(200);
  await page.click('.add'); await sleep(200);
  await A(() => window.__app.edit('t', (p) => { p.params[0].name = 'h'; p.params[0].expr = '12'; }));
  await page.click('.tabs button:nth-child(1)'); await sleep(200);
  await page.click('[data-feature]:nth-of-type(3)').catch(() => {});
  await A(() => { const a = window.__app; const f = a.features.find((x) => x.type === 'extrude'); a.selId = f.id; });
  await sleep(200);
  await setField(page, '#p-dist', 'h*2'); await sleep(700);
  s = await stats();
  check('parameter-driven distance', Math.abs(s.v - (40 * 20 - Math.PI * 25) * 24) < 12, `v=${s.v.toFixed(1)}`);
  await A(() => window.__app.edit('t2', (p) => { p.params[0].expr = '5'; })); await sleep(600);
  s = await stats();
  check('changing parameter rebuilds', Math.abs(s.v - (40 * 20 - Math.PI * 25) * 10) < 12, `v=${s.v.toFixed(1)}`);
  // undo / redo
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control'); await sleep(600);
  s = await stats();
  check('undo restores', Math.abs(s.v - (40 * 20 - Math.PI * 25) * 24) < 12, `v=${s.v.toFixed(1)}`);
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('z'); await page.keyboard.up('Shift'); await page.keyboard.up('Control'); await sleep(600);
  s = await stats();
  check('redo re-applies', Math.abs(s.v - (40 * 20 - Math.PI * 25) * 10) < 12, `v=${s.v.toFixed(1)}`);
  await A(() => window.__app.edit('t3', (p) => { p.params[0].expr = '12'; })); await sleep(500);

  // ---- sketch on face (top face) + cut
  await page.click('[data-testid="new-sketch"]'); await page.click('.pm button:nth-child(4)'); await sleep(400);
  await page.keyboard.press('7'); await sleep(500);
  // click on the top face: project a point
  const topPt = await A(() => { const a = window.__vp; const cam = a.camera; const b = a.bodies[0]; return null; });
  void topPt;
  // find screen position of a top-face point via three: use center of bbox top
  const scr = await A(() => {
    const st = window.__app.stats; const cx = (st.min[0] + st.max[0]) / 2 + 10, cy = (st.min[1] + st.max[1]) / 2 + 5, cz = st.max[2];
    const cam = window.__vp.camera; const v = { x: cx, y: cy, z: cz };
    // manual projection
    const m = cam.matrixWorldInverse.elements, p = cam.projectionMatrix.elements;
    const x = m[0] * v.x + m[4] * v.y + m[8] * v.z + m[12], y = m[1] * v.x + m[5] * v.y + m[9] * v.z + m[13], z = m[2] * v.x + m[6] * v.y + m[10] * v.z + m[14], w = m[3] * v.x + m[7] * v.y + m[11] * v.z + m[15];
    const px = p[0] * x + p[4] * y + p[8] * z + p[12] * w, py = p[1] * x + p[5] * y + p[9] * z + p[13] * w, pw = p[3] * x + p[7] * y + p[11] * z + p[15] * w;
    const r = document.querySelector('[data-testid="viewport-canvas"]').getBoundingClientRect();
    return { x: r.left + ((px / pw + 1) / 2) * r.width, y: r.top + ((1 - py / pw) / 2) * r.height };
  });
  await page.mouse.move(scr.x, scr.y); await sleep(300);
  await shot(page, 'flow-3-facepick');
  await page.mouse.click(scr.x, scr.y); await sleep(900);
  check('sketch on face entered', await A(() => window.__app.mode === 'sketch' && window.__app.sketch.plane.kind === 'face'));
  const fz = await A(() => window.__app.sketch.plane.frame.o[2]);
  check('face plane at top (z=24)', Math.abs(fz - 24) < 1e-6, 'z=' + fz);
  await tool('rrect'); await click(-12, -6); await click(12, 6); await sleep(300);
  await shot(page, 'flow-4-facesketch');
  const sk2 = await A(() => window.__app.solveInfo);
  check('rounded rect solved', sk2 && sk2.ok, JSON.stringify(sk2));
  await page.click('[data-testid="finish-sketch"]'); await sleep(500);
  await page.keyboard.press('c'); await sleep(900);
  await A(() => { const a = window.__app; const f = a.features[a.features.length - 1]; a.edit('d', () => { f.dist = '6'; f.reverse = true; }); });
  await sleep(900);
  s = await stats();
  check('cut from face reduces volume', s.v < (40 * 20 - Math.PI * 25) * 24 - 100 && s.st.length === 0, JSON.stringify(s));
  await shot(page, 'flow-5-cut');

  // ---- fillet pick
  await page.keyboard.press('f'); await sleep(800);
  check('fillet pick mode', await A(() => window.__app.pick && window.__app.pick.kind === 'edges'));
  await page.keyboard.press('5'); await sleep(600);
  await shot(page, 'flow-6-filletpick');
  console.log(logs.join('\n'));
} finally {
  await browser.close();
  const failed = results.filter((r) => !r[1]);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
}
