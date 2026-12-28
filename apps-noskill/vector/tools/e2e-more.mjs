import fs from 'node:fs';
import { launch, openPage, shot, sleep, tid, helpers, reporter } from './lib.mjs';

const b = await launch();
const { ok } = reporter();
try {
  const { page, errors } = await openPage(b);
  const { W, drag, click, dbl, tool, ev, key, nodes } = helpers(page);
  await sleep(500);
  await page.click(tid('start-new')); await page.click(tid('new-create')); await sleep(400);
  const menu = async (m, act) => { await page.click(tid('menu-' + m)); await sleep(60); await page.click(tid('act-' + act)); await sleep(120); };

  /* rotate via corner zone */
  await tool('r'); await drag(200, 200, 340, 300);
  await tool('v');
  // rotate: drag just outside the SE corner
  const [cx, cy] = await W(340, 300);
  await page.mouse.move(cx + 12, cy + 12); await page.mouse.down();
  await page.mouse.move(cx + 40, cy - 20, { steps: 6 }); await page.mouse.up();
  let ns = await nodes();
  ok('rotate handle rotates rect', Math.abs(ns[0].rot) > 5 && ns[0].type === 'rect', 'rot=' + ns[0].rot);
  // resize the rotated rect: stays a rect
  const f = await ev(() => { const m = window.__pv.model; const n = window.__pv.app.doc.layers[0].children[0]; return { cx: n.x + n.w / 2, cy: n.y + n.h / 2, w: n.w, h: n.h, rot: n.rot }; });
  const r = (f.rot * Math.PI) / 180;
  const hx = f.cx + Math.cos(r) * f.w / 2, hy = f.cy + Math.sin(r) * f.w / 2; // east handle
  await drag(hx, hy, hx + Math.cos(r) * 30, hy + Math.sin(r) * 30);
  ns = await nodes();
  ok('resizing rotated rect keeps it parametric', ns[0].type === 'rect' && Math.abs(ns[0].w - (f.w + 30)) < 4, JSON.stringify([ns[0].type, ns[0].w, f.w]));
  await shot(page, 'rotated');
  // set rotation from inspector
  await page.$eval('[data-testid=inspector] input[aria-label]', () => {});
  await key('Delete');

  /* corner radius widget */
  await tool('r'); await drag(200, 120, 400, 260); await tool('v');
  const rp = await ev(() => { const n = window.__pv.app.doc.layers[0].children[0]; return [n.x, n.y]; });
  const [rx, ry] = await W(rp[0] + 14 / (await ev(() => window.__pv.app.view.z)), rp[1] + 14 / (await ev(() => window.__pv.app.view.z)));
  await page.mouse.move(rx, ry); await page.mouse.down(); await page.mouse.move(rx + 40, ry, { steps: 5 }); await page.mouse.up();
  ns = await nodes();
  ok('corner radius widget sets radius', ns[0].r > 10, 'r=' + ns[0].r);
  await shot(page, 'radius');
  await key('Delete');

  /* group isolation: double click enters group */
  await tool('r'); await drag(100, 100, 180, 180);
  await tool('e'); await drag(220, 100, 300, 180);
  await tool('v'); await key('a', ['Control']); await key('g', ['Control']);
  await dbl(140, 140);
  const entered = await ev(() => window.__pv.app.enter);
  ok('double-click enters group', !!entered);
  await click(140, 140);
  ok('inside group, child selected', (await ev(() => window.__pv.app.sel.length)) === 1 && (await ev(() => window.__pv.app.sel[0])) !== entered);
  await key('Escape'); await key('Escape');
  ok('Escape leaves group', (await ev(() => window.__pv.app.enter)) === null);

  /* clip mask + compound path */
  await key('a', ['Control']); await key('Delete');
  await tool('r'); await drag(100, 100, 300, 250);
  await tool('e'); await drag(150, 120, 260, 230);
  await tool('v'); await key('a', ['Control']);
  await menu('path', 'path.clip');
  ns = await nodes();
  ok('clipping mask makes clip group', ns.some((n) => n.type === 'group' && n.clip));
  await shot(page, 'clip');
  await menu('path', 'path.unclip');
  ns = await nodes();
  ok('release clip', !ns.some((n) => n.type === 'group'));
  await key('a', ['Control']);
  await menu('path', 'path.compound');
  ns = await nodes();
  ok('compound path made', ns.length === 1 && ns[0].subs.length === 2 && ns[0].rule === 'evenodd');
  await menu('path', 'path.release');
  ns = await nodes();
  ok('release compound', ns.length === 2);

  /* eyedropper */
  await key('Delete'); await key('a', ['Control']); await key('Delete');
  await tool('r'); await drag(60, 60, 160, 160);
  await page.click(`${tid('paint-fill')} button[aria-label="Solid"]`);
  await page.click(tid('swatch-fill')); await sleep(100);
  await page.click('[data-testid=colorpicker] .sw button[title="#ff3b30"]'); await sleep(100);
  await tool('e'); await drag(220, 60, 320, 160);
  await tool('i'); await click(110, 110); await sleep(100);
  ns = await nodes();
  ok('eyedropper copies fill', ns[1].fill.c.toLowerCase() === '#ff3b30', JSON.stringify(ns[1].fill));

  /* gradient handles on canvas */
  await page.click(`${tid('paint-fill')} button[aria-label="Linear gradient"]`); await sleep(100);
  const g0 = await ev(() => JSON.parse(JSON.stringify(window.__pv.app.doc.layers[0].children[1].fill)));
  const bnd = await ev(() => { const n = window.__pv.app.doc.layers[0].children[1]; return [n.x, n.y, n.w, n.h]; });
  await tool('g');
  await drag(bnd[0] + bnd[2] * 0.2, bnd[1] + bnd[3] / 2, bnd[0] + bnd[2] * 0.9, bnd[1] + bnd[3] * 0.5);
  const g1 = await ev(() => JSON.parse(JSON.stringify(window.__pv.app.doc.layers[0].children[1].fill)));
  ok('gradient tool drag sets direction', Math.abs(g1.x1 - 0.2) < 0.06 && Math.abs(g1.x2 - 0.9) < 0.06, JSON.stringify([g1.x1, g1.x2]));
  await drag(bnd[0] + bnd[2] * 0.9, bnd[1] + bnd[3] * 0.5, bnd[0] + bnd[2] * 0.6, bnd[1] + bnd[3] * 0.9);
  const g2 = await ev(() => JSON.parse(JSON.stringify(window.__pv.app.doc.layers[0].children[1].fill)));
  ok('dragging gradient handle changes gradient', Math.abs(g2.x2 - 0.6) < 0.06 && Math.abs(g2.y2 - 0.9) < 0.06, JSON.stringify([g2.x2, g2.y2]));
  await shot(page, 'gradhandle');

  /* layers: lock + hide + rename + drag reorder */
  await page.click(tid('tab-layers'));
  const rows = await page.$$(tid('layer-row'));
  ok('layer rows listed', rows.length >= 2, String(rows.length));
  await rows[0].click({ button: 'left' });
  await page.click('[data-testid=layer-row] button[aria-label="Hide"]'); await sleep(100);
  ns = await nodes();
  ok('hide via layers panel', ns.some((n) => n.visible === false));
  await page.click('[data-testid=layer-row] button[aria-label="Show"]'); await sleep(100);
  await page.click('[data-testid=layer-row] button[aria-label="Lock"]'); await sleep(100);
  ok('lock via layers panel', (await nodes()).some((n) => n.locked));
  await page.click('[data-testid=layer-row] button[aria-label="Unlock"]'); await sleep(100);
  // drag/drop reorder
  const before = (await nodes()).map((n) => n.id);
  const rr = await page.$$(tid('layer-row'));
  const b1 = await rr[0].boundingBox(), b2 = await rr[1].boundingBox();
  await page.mouse.move(b1.x + 80, b1.y + b1.height / 2); await page.mouse.down();
  await page.mouse.move(b2.x + 80, b2.y + b2.height * 0.9, { steps: 8 }); await page.mouse.up();
  await sleep(150);
  // HTML5 DnD may not fire from synthetic mouse in headless; fallback: dispatch via DOM
  let after = (await nodes()).map((n) => n.id);
  if (JSON.stringify(after) === JSON.stringify(before)) {
    await page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-testid=layer-row]')];
      const dt = new DataTransfer();
      const rect = rows[1].getBoundingClientRect();
      rows[0].dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true }));
      rows[1].dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true, clientY: rect.bottom - 2 }));
      rows[1].dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true, clientY: rect.bottom - 2 }));
    });
    await sleep(150);
    after = (await nodes()).map((n) => n.id);
  }
  ok('drag-drop reorders layer rows', JSON.stringify(after) !== JSON.stringify(before));
  // rename
  const nm = await page.$('[data-testid=layer-row] .nm');
  await nm.click({ count: 2 });
  await page.keyboard.type('Renamed!'); await page.keyboard.press('Enter'); await sleep(100);
  ok('rename via double click', (await nodes()).some((n) => n.name.endsWith('Renamed!') || n.name === 'Renamed!'), JSON.stringify((await nodes()).map((n) => n.name)));

  /* view: zoom/pan/minimap/outline/grid */
  const z0 = await ev(() => window.__pv.app.view.z);
  const [px, py] = await W(300, 300);
  await page.keyboard.down('Control'); await page.mouse.move(px, py); await page.mouse.wheel({ deltaY: -300 }); await page.keyboard.up('Control'); await sleep(100);
  ok('ctrl+wheel zooms in', (await ev(() => window.__pv.app.view.z)) > z0 * 1.2);
  const v0 = await ev(() => ({ ...window.__pv.app.view }));
  await page.mouse.wheel({ deltaX: 0, deltaY: 100 }); await sleep(60);
  ok('wheel pans', (await ev(() => window.__pv.app.view.y)) < v0.y - 50);
  await page.keyboard.down('Space'); await page.mouse.move(500, 500); await page.mouse.down(); await page.mouse.move(560, 540, { steps: 4 }); await page.mouse.up(); await page.keyboard.up('Space');
  ok('space-drag pans', Math.abs((await ev(() => window.__pv.app.view.x)) - v0.x) > 30);
  await page.click(tid('fit')); await sleep(100);
  const mm = await page.$(tid('minimap'));
  const mb = await mm.boundingBox();
  const vb = await ev(() => ({ ...window.__pv.app.view }));
  await page.mouse.click(mb.x + 30, mb.y + 40); await sleep(100);
  ok('minimap click pans the view', Math.abs((await ev(() => window.__pv.app.view.x)) - vb.x) > 5);
  await key('0', ['Control']);
  await page.click(tid('menu-view')); await page.click(tid('act-view.outline')); await sleep(100);
  await shot(page, 'outline');
  await page.click(tid('menu-view')); await page.click(tid('act-view.outline'));
  await page.click(tid('menu-view')); await page.click(tid('act-view.grid')); await sleep(100);
  await shot(page, 'grid');
  await page.click(tid('menu-view')); await page.click(tid('act-view.grid'));

  /* shortcuts dialog + context menu */
  await page.keyboard.press('?'); await sleep(150);
  ok('? opens shortcuts', (await ev(() => window.__pv.app.dialog)) === 'shortcuts');
  await shot(page, 'shortcuts');
  await key('Escape');
  const [qx, qy] = await W(100, 100);
  await page.mouse.click(qx, qy, { button: 'right' }); await sleep(150);
  ok('context menu opens', !!(await page.$(tid('ctxmenu'))));
  await shot(page, 'ctxmenu');
  await key('Escape');
  ok('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) { console.log('ERR', e); } finally { await b.close(); }
