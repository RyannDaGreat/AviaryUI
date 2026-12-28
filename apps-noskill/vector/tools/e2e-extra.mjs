import { launch, openPage, shot, sleep, tid, helpers, reporter } from './lib.mjs';
const b = await launch();
const { ok } = reporter();
try {
  const { page, errors } = await openPage(b);
  const { W, drag, click, dbl, tool, ev, key, nodes } = helpers(page);
  await sleep(500);
  await page.click(tid('start-new')); await page.click(tid('new-create')); await sleep(400);
  const num = async (label, v) => { // set a Num field by its label text in inspector
    const h = await page.evaluateHandle((label) => [...document.querySelectorAll('[data-testid=inspector] label.num')].find((l) => l.querySelector('.l')?.textContent.trim() === label)?.querySelector('input'), label);
    const el = h.asElement();
    if (!el) throw new Error('no field ' + label);
    await el.click({ count: 3 }); await page.keyboard.type(String(v)); await page.keyboard.press('Enter'); await sleep(80);
  };

  /* alt-drag duplicate, nudge, segment drag, pen continue */
  await tool('r'); await drag(100, 100, 180, 160); await tool('v');
  await drag(140, 130, 340, 130, 8, ['Alt']);
  let n0 = await nodes();
  ok('alt-drag duplicates', n0.length === 2 && Math.abs(n0[0].x - 100) < 1 && Math.abs(n0[1].x - 300) < 6, JSON.stringify(n0.map((n) => n.x)));
  await key('ArrowRight'); await key('ArrowDown', ['Shift']);
  n0 = await nodes();
  ok('arrow keys nudge (1px / 10px with Shift)', Math.abs(n0[1].x - 301) < 6 && Math.abs(n0[1].y - 110) < 6, JSON.stringify([n0[1].x, n0[1].y]));
  await key('a', ['Control']); await key('Delete');
  await tool('p'); await click(100, 300); await click(300, 300); await key('Enter');
  await tool('a'); await click(100, 300);
  const before = (await nodes())[0].subs[0].pts[1];
  await drag(200, 300, 200, 240);
  const after = (await nodes())[0].subs[0];
  ok('dragging a segment bends it (handles appear)', Math.hypot(after.pts[0].ox, after.pts[0].oy) > 10 && after.pts.length === 2, JSON.stringify(after.pts[0]));
  await tool('p'); await click(300, 300); await click(400, 380); await key('Enter');
  const cont = await nodes();
  ok('pen continues an open path from its end', cont.length === 1 && cont[0].subs[0].pts.length === 3, JSON.stringify(cont.map((n) => n.subs?.[0].pts.length)));
  await tool('v'); await key('a', ['Control']); await key('Delete');

  /* inspector numeric edits */
  await tool('r'); await drag(100, 100, 200, 180); await tool('v');
  await num('X', 300); await num('W', 250);
  let ns = await nodes();
  ok('inspector X/W edits apply', Math.abs(ns[0].x - 300) < 0.5 && Math.abs(ns[0].w - 250) < 0.5, JSON.stringify([ns[0].x, ns[0].w]));
  await key('z', ['Control']); await key('z', ['Control']);
  ns = await nodes();
  ok('undo reverts inspector edits', Math.abs(ns[0].x - 100) < 1 && Math.abs(ns[0].w - 100) < 1, JSON.stringify([ns[0].x, ns[0].w]));
  await num('Radius', 20);
  ns = await nodes();
  ok('corner radius via inspector', ns[0].r === 20);
  await key('Delete');

  /* polygon sides / star points via inspector */
  await tool('y'); await drag(200, 200, 260, 200); await tool('v');
  await num('Sides', 8);
  ns = await nodes();
  ok('polygon sides = 8', ns[0].type === 'polygon' && ns[0].sides === 8);
  await key('Delete');
  await tool('s'); await drag(200, 200, 260, 200); await tool('v');
  await num('Points', 7); await num('Inner', 0.3);
  ns = await nodes();
  ok('star points/inner', ns[0].points === 7 && Math.abs(ns[0].inner - 0.3) < 0.01);
  await shot(page, 'star7');
  await key('Delete');

  /* align to artboard for single object */
  await tool('e'); await drag(50, 50, 130, 110); await tool('v');
  await page.click(tid('align.hcenter')); await sleep(100);
  ns = await nodes();
  ok('single object aligns to artboard centre', Math.abs(ns[0].x + ns[0].w / 2 - 600) < 1, String(ns[0].x + ns[0].w / 2));
  await key('Delete');

  /* text edit & undo */
  await tool('t'); await click(100, 100); await page.keyboard.type('One'); await key('Escape');
  await click(110, 90); // click on text with text tool -> edit
  await sleep(100);
  await page.keyboard.press('End'); await page.keyboard.type(' Two'); await key('Escape'); await sleep(100);
  ns = await nodes();
  ok('re-editing text appends', ns.length === 1 && ns[0].text === 'One Two', JSON.stringify(ns.map((n) => n.text)));
  await tool('v'); await key('z', ['Control']);
  ns = await nodes();
  ok('undo text edit', ns[0].text === 'One', JSON.stringify(ns.map((n) => n.text)));
  await key('a', ['Control']); await key('Delete');

  /* lock prevents selection, hide removes from canvas */
  await tool('r'); await drag(100, 100, 200, 200); await tool('v');
  await key('2', ['Control']);
  await click(150, 150);
  ok('locked object not selectable', (await ev(() => window.__pv.app.sel.length)) === 0);
  await key('2', ['Control', 'Alt']);
  await click(150, 150);
  ok('unlock all makes it selectable again', (await ev(() => window.__pv.app.sel.length)) === 1);
  await key('3', ['Control']);
  ok('hide selection', (await nodes())[0].visible === false);
  await key('3', ['Control', 'Alt']);
  ok('show all', (await nodes())[0].visible !== false);

  /* opacity slider + blend + undo */
  await click(150, 150);
  await page.$eval('[data-testid=opacity]', (el) => { el.value = 40; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(100);
  ns = await nodes();
  ok('opacity slider', Math.abs(ns[0].opacity - 0.4) < 0.01);
  await key('z', ['Control']);
  ok('undo opacity', (await nodes())[0].opacity === 1);
  await key('Delete');

  /* pencil closes shape */
  await tool('n');
  const pts = []; for (let i = 0; i <= 36; i++) pts.push([400 + Math.cos(i / 36 * Math.PI * 2) * 60, 300 + Math.sin(i / 36 * Math.PI * 2) * 60]);
  const [sx, sy] = await W(pts[0][0], pts[0][1]);
  await page.mouse.move(sx, sy); await page.mouse.down();
  for (const [x, y] of pts) { const [a, c] = await W(x, y); await page.mouse.move(a, c); }
  await page.mouse.up();
  ns = await nodes();
  ok('pencil circle auto-closes', ns.length === 1 && ns[0].subs[0].closed === true, JSON.stringify(ns[0]?.subs[0]?.closed));
  await key('a', ['Control']); await key('Delete');

  /* artboard rename + zoom to artboard via panel */
  await page.click(tid('tab-artboards'));
  await page.evaluate(() => { window.__pv.app.exportAb = window.__pv.app.doc.artboards[0].id; });
  await key('Escape');
  await page.$eval(tid('ab-name'), (el) => { el.value = 'Hero'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(100);
  ok('artboard rename', (await ev(() => window.__pv.app.doc.artboards[0].name)) === 'Hero');
  await key('z', ['Control']);
  ok('undo artboard rename', (await ev(() => window.__pv.app.doc.artboards[0].name)) === 'Artboard 1');

  /* autosave & resume */
  await tool('r'); await drag(100, 100, 200, 200);
  await sleep(1800);
  await page.evaluate(() => { window.__pv.app.dialog = 'start'; });
  await sleep(300);
  ok('start screen offers to resume last session', !!(await page.$(tid('start-resume'))));
  await page.click(tid('start-resume')); await sleep(500);
  ok('resume restores autosaved doc', (await nodes()).length === 1);
  ok('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) { console.log('ERR', e); } finally { await b.close(); }
