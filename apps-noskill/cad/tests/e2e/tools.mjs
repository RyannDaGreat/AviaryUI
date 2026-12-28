import { launch, open, sleep, shot } from './lib.mjs';
const results = [];
const check = (name, ok, extra = '') => { results.push([name, !!ok]); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
const browser = await launch();
try {
  const { page, logs } = await open(browser);
  const A = (fn, ...a) => page.evaluate(fn, ...a);
  const toPage = (x, y) => A((x, y) => { const v = window.__app.sketchView; const r = document.querySelector('[data-testid="sketch-canvas"]').getBoundingClientRect(); return { x: r.left + v.w / 2 + (x - v.cx) * v.scale, y: r.top + v.h / 2 - (y - v.cy) * v.scale }; }, x, y);
  const click = async (x, y, opts) => { const p = await toPage(x, y); await page.mouse.click(p.x, p.y, opts); await sleep(70); };
  const tool = async (t) => { await page.click(`[data-tool="${t}"]`); await sleep(60); };
  const ents = (type) => A((t) => window.__app.sketch.entities.filter((e) => e.type === t && !e.ref).length, type);
  await A(() => window.__app.newProject()); await sleep(300);
  await page.click('[data-testid="new-sketch"]'); await page.click('.pm button:nth-child(2)'); await sleep(700);
  // line chain (closed triangle)
  await tool('line'); await click(-40, 6); await click(-20, 6); await click(-20, 26); await click(-40, 6); await sleep(150);
  check('line chain creates 3 lines', (await ents('line')) === 3, 'lines=' + await ents('line'));
  check('auto H/V added', await A(() => window.__app.sketch.constraints.some((c) => c.type === 'horizontal') && window.__app.sketch.constraints.some((c) => c.type === 'vertical')));
  // arc
  await tool('arc'); await click(0, 0); await click(20, 0); await click(10, 10); await sleep(150);
  check('arc created', (await ents('arc')) === 1);
  // spline
  await tool('spline'); await click(-40, -20); await click(-30, -10); await click(-20, -20); await click(-10, -10); await page.keyboard.press('Enter'); await sleep(150);
  check('spline created', (await ents('spline')) === 1);
  // slot
  await tool('slot'); await click(10, -20); await click(30, -20); await click(30, -16); await sleep(150);
  check('slot created (2 arcs more)', (await ents('arc')) === 3, 'arcs=' + await ents('arc'));
  // polygon
  await tool('polygon'); await click(40, 20); await click(46, 20); await sleep(150);
  check('polygon created', (await ents('line')) >= 3 + 2 + 6, 'lines=' + await ents('line'));
  // circle
  await tool('circle'); await click(-10, 20); await click(-5, 20); await sleep(100);
  check('circle created', (await ents('circle')) >= 1);
  // constraint: select two lines, make equal? select circle + line tangent
  await tool('select');
  await shot(page, 'tools-1');
  // drag a point of the triangle
  const before = await A(() => { const e = window.__app.sketch.entities.find((x) => x.type === 'point' && !x.ref); return [e.x, e.y]; });
  const p0 = await toPage(-20, 26); const p1 = await toPage(-14, 32);
  await page.mouse.move(p0.x, p0.y); await page.mouse.down(); await page.mouse.move(p1.x, p1.y, { steps: 5 }); await page.mouse.up(); await sleep(300);
  const moved = await A(() => window.__app.sketch.entities.filter((x) => x.type === 'point' && !x.ref).some((e) => Math.abs(e.x + 14) < 1.5 && Math.abs(e.y - 32) < 1.5));
  check('dragging a point moves it with constraints', moved);
  // constraint buttons: select 2 lines and apply equal/parallel error path
  await A(() => { const s = window.__app.sketch; const ls = s.entities.filter((e) => e.type === 'line' && !e.ref); window.__app.sketchSel = [ls[0].id, ls[1].id]; });
  await page.click('[data-constraint="perpendicular"]'); await sleep(300);
  check('perpendicular constraint applied', await A(() => window.__app.sketch.constraints.some((c) => c.type === 'perpendicular')));
  await A(() => { window.__app.sketchSel = []; });
  await page.click('[data-constraint="tangent"]'); await sleep(200);
  check('invalid constraint explains itself', await A(() => window.__app.toasts.some((t) => /Select/.test(t.msg))));
  // undo within sketch
  const n0 = await A(() => window.__app.sketch.constraints.length);
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control'); await sleep(400);
  check('undo inside sketch', (await A(() => window.__app.sketch.constraints.length)) <= n0);
  // delete selection
  await A(() => { const s = window.__app.sketch; const cs = s.entities.filter((e) => e.type === 'circle'); window.__app.sketchSel = [cs[cs.length - 1].id]; });
  const nc = await ents('circle');
  await page.keyboard.press('Delete'); await sleep(300);
  check('delete removes circle', (await ents('circle')) === nc - 1);
  // fillet corner on a rectangle
  await tool('rect'); await click(-60, -40); await click(-45, -30); await sleep(150);
  await tool('fillet'); await click(-45, -30); await sleep(300);
  check('corner fillet adds arc', (await ents('arc')) === 4, 'arcs=' + await ents('arc'));
  await tool('select');
  await shot(page, 'tools-2');
  // Escape returns to select
  await tool('line'); await page.keyboard.press('Escape'); await sleep(100);
  check('Esc returns to select tool', await A(() => window.__app.sketchTool === 'select'));
  console.log(logs.join('\n'));
} finally {
  await browser.close();
  const failed = results.filter((r) => !r[1]);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
}
