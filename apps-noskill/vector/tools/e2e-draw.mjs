import { launch, openPage, shot, sleep, tid } from './lib.mjs';

const b = await launch();
const results = [];
const ok = (name, cond, extra = '') => { results.push([cond ? 'PASS' : 'FAIL', name, extra]); console.log(cond ? 'PASS' : 'FAIL', name, extra); };
try {
  const { page, errors } = await openPage(b);
  await sleep(800);
  await page.click(tid('start-new'));
  await page.click(tid('new-create'));
  await sleep(500);
  const W = (wx, wy) => page.evaluate((wx, wy) => {
    const v = window.__pv.app.view, r = document.querySelector('[data-testid=canvas]').getBoundingClientRect();
    return [r.left + wx * v.z + v.x, r.top + wy * v.z + v.y];
  }, wx, wy);
  const count = () => page.evaluate(() => window.__pv.app.doc.layers.reduce((s, l) => s + l.children.length, 0));
  const drag = async (x0, y0, x1, y1, steps = 8, mods = []) => {
    const [a, c] = await W(x0, y0); const [d, e] = await W(x1, y1);
    for (const m of mods) await page.keyboard.down(m);
    await page.mouse.move(a, c); await page.mouse.down();
    for (let i = 1; i <= steps; i++) await page.mouse.move(a + ((d - a) * i) / steps, c + ((e - c) * i) / steps);
    await page.mouse.up();
    for (const m of mods) await page.keyboard.up(m);
  };
  const click = async (x, y, opts = {}) => { const [a, c] = await W(x, y); await page.mouse.click(a, c, opts); };
  const tool = async (k) => { await page.keyboard.press(k); await sleep(50); };

  // rect
  await tool('r'); await drag(60, 60, 260, 200);
  ok('rect created', (await count()) === 1);
  // ellipse
  await tool('e'); await drag(300, 60, 460, 200);
  ok('ellipse created', (await count()) === 2);
  // polygon
  await tool('y'); await drag(560, 130, 620, 130);
  ok('polygon created', (await count()) === 3);
  // star
  await tool('s'); await drag(740, 130, 800, 100);
  ok('star created', (await count()) === 4);
  // line
  await tool('l'); await drag(60, 260, 260, 320);
  ok('line created', (await count()) === 5);
  // pen: curve with handles
  await tool('p');
  await drag(320, 330, 380, 260, 6);     // smooth point drag
  await drag(480, 330, 540, 400, 6);
  await click(600, 280);
  await page.keyboard.press('Enter');
  await sleep(100);
  ok('pen path created', (await count()) === 6);
  const penInfo = await page.evaluate(() => { const l = window.__pv.app.doc.layers[0].children; const n = l[l.length - 1]; return { type: n.type, pts: n.subs[0].pts.length, h: n.subs[0].pts[0].ox }; });
  ok('pen path has 3 points with handles', penInfo.pts === 3 && Math.abs(penInfo.h) > 5, JSON.stringify(penInfo));
  // pencil
  await tool('n');
  const [px, py] = await W(700, 300);
  await page.mouse.move(px, py); await page.mouse.down();
  for (let i = 0; i <= 40; i++) await page.mouse.move(px + i * 4, py + Math.sin(i / 5) * 40 + (i % 2) * 2);
  await page.mouse.up();
  const pencilInfo = await page.evaluate(() => { const l = window.__pv.app.doc.layers[0].children; const n = l[l.length - 1]; return { type: n.type, pts: n.subs[0].pts.length }; });
  ok('pencil path smoothed to few points', pencilInfo.type === 'path' && pencilInfo.pts < 20 && pencilInfo.pts >= 2, JSON.stringify(pencilInfo));
  // text
  await tool('t'); await click(100, 450);
  await page.keyboard.type('Hello Penguin');
  await page.keyboard.press('Escape');
  await sleep(100);
  const txt = await page.evaluate(() => { const l = window.__pv.app.doc.layers[0].children; const n = l[l.length - 1]; return { type: n.type, text: n.text }; });
  ok('text created', txt.type === 'text' && txt.text === 'Hello Penguin', JSON.stringify(txt) + await page.evaluate(() => JSON.stringify([window.__pv.app.tool, window.__pv.app.editText, window.__pv.app.doc.layers[0].children.map((n) => n.type + ':' + (n.text || ''))])));
  await shot(page, 'draw1');

  // select & move rect
  await tool('v');
  await drag(100, 100, 160, 150);
  const rectMoved = await page.evaluate(() => { const n = window.__pv.app.doc.layers[0].children[0]; return [n.x, n.y]; });
  ok('rect moved', Math.abs(rectMoved[0] - 120) < 6 && Math.abs(rectMoved[1] - 110) < 6, JSON.stringify(rectMoved));
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  const rectUndo = await page.evaluate(() => { const n = window.__pv.app.doc.layers[0].children[0]; return [n.x, n.y]; });
  ok('undo restores rect', Math.abs(rectUndo[0] - 60) < 6, JSON.stringify(rectUndo));
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('z'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
  const rectRedo = await page.evaluate(() => { const n = window.__pv.app.doc.layers[0].children[0]; return [n.x, n.y]; });
  ok('redo re-applies move', Math.abs(rectRedo[0] - 120) < 6, JSON.stringify(rectRedo));

  await page.keyboard.down('Control'); await page.keyboard.press('y'); await page.keyboard.up('Control');
  const rectRedoY = await page.evaluate(() => { const n = window.__pv.app.doc.layers[0].children[0]; return [n.x, n.y]; });
  ok('Ctrl+Y is redo (no-op here, must not toggle outline)', !(await page.evaluate(() => window.__pv.app.opts.outline)), JSON.stringify(rectRedoY));
  // resize via handle: selected rect, drag SE handle
  const fr = await page.evaluate(() => { const n = window.__pv.app.doc.layers[0].children[0]; return [n.x + n.w, n.y + n.h, n.w]; });
  await drag(fr[0], fr[1], fr[0] + 50, fr[1] + 30);
  const w2 = await page.evaluate(() => window.__pv.app.doc.layers[0].children[0].w);
  ok('rect resized by handle', Math.abs(w2 - (fr[2] + 50)) < 6, String(w2));
  await shot(page, 'draw2');
  ok('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) { console.log('ERR', e); } finally { await b.close(); }
