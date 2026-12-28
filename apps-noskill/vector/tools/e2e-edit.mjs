import { launch, openPage, shot, sleep, tid, helpers, reporter } from './lib.mjs';

const b = await launch();
const { ok } = reporter();
try {
  const { page, errors } = await openPage(b);
  const { W, drag, click, dbl, tool, ev, key, nodes } = helpers(page);
  await sleep(600);
  await page.click(tid('start-new')); await page.click(tid('new-create')); await sleep(400);
  const menu = async (m, act) => { await page.click(tid('menu-' + m)); await sleep(60); await page.click(tid('act-' + act)); await sleep(120); };

  /* ---- booleans ---- */
  await tool('r'); await drag(100, 100, 300, 260);
  await tool('e'); await drag(220, 150, 420, 320);
  await tool('v'); await key('a', ['Control']);
  ok('select all selects 2', (await ev(() => window.__pv.app.sel.length)) === 2);
  for (const op of ['unite', 'subtract', 'intersect', 'exclude']) {
    await menu('path', 'path.' + op);
    const ns = await nodes();
    const p = ns[0];
    const bb = await ev(() => { const s = window.__pv.store.selBounds(); return s; });
    ok(`boolean ${op} -> one path`, ns.length === 1 && p.type === 'path' && p.subs.length >= 1, JSON.stringify(ns.map((n) => n.type)));
    console.log('   ', op, 'bounds', JSON.stringify(bb), 'subs', p.subs.length, 'pts', p.subs.map((s) => s.pts.length).join(','));
    if (op === 'unite') await shot(page, 'bool-unite');
    if (op === 'subtract') await shot(page, 'bool-subtract');
    await key('z', ['Control']);
    ok(`undo ${op} -> 2 nodes`, (await nodes()).length === 2);
    await key('a', ['Control']);
  }
  await key('Delete'); await key('Delete');
  await tool('v'); await key('a', ['Control']); await key('Delete');
  ok('deleted all', (await nodes()).length === 0);

  /* ---- node editing ---- */
  await tool('p');
  await click(150, 300); await click(350, 300); await click(250, 160);
  await click(150, 300);   // close
  await sleep(100);
  let ns = await nodes();
  ok('pen triangle closed', ns.length === 1 && ns[0].subs[0].closed === true && ns[0].subs[0].pts.length === 3, JSON.stringify(ns[0]?.subs[0]));
  await tool('a');
  await click(250, 160);                      // select path via direct tool (click inside? triangle has fill none) - click on anchor
  await drag(250, 160, 280, 120);
  ns = await nodes();
  const apex = ns[0].subs[0].pts[2];
  ok('anchor dragged', Math.abs(apex.x - 280) < 4 && Math.abs(apex.y - 120) < 4, JSON.stringify(apex));
  await dbl(280, 120);                         // toggle smooth
  ns = await nodes();
  ok('double-click anchor makes it smooth', Math.hypot(ns[0].subs[0].pts[2].ox, ns[0].subs[0].pts[2].oy) > 5, JSON.stringify(ns[0].subs[0].pts[2]));
  // drag the out handle
  const apex2 = ns[0].subs[0].pts[2];
  await drag(apex2.x + apex2.ox, apex2.y + apex2.oy, apex2.x + apex2.ox + 40, apex2.y + apex2.oy - 30);
  ns = await nodes();
  ok('handle dragged', Math.abs(ns[0].subs[0].pts[2].ox - (apex2.ox + 40)) < 5, JSON.stringify(ns[0].subs[0].pts[2]));
  await shot(page, 'nodeedit');
  // delete a point
  await click(150, 300);
  await key('Delete');
  ns = await nodes();
  ok('anchor deleted', ns[0].subs[0].pts.length === 2, String(ns[0]?.subs[0]?.pts.length));
  await key('z', ['Control']);
  ns = await nodes();
  ok('undo delete point', ns[0].subs[0].pts.length === 3);
  // double-click segment adds point
  await dbl(250, 300);
  ns = await nodes();
  ok('double-click segment adds anchor', ns[0].subs[0].pts.length === 4, String(ns[0].subs[0].pts.length));
  await tool('v'); await key('a', ['Control']); await key('Delete');

  /* ---- gradients and strokes via inspector ---- */
  await tool('r'); await drag(100, 100, 300, 240);
  await tool('v');
  await page.click(`${tid('paint-fill')} button[aria-label="Linear gradient"]`); await sleep(100);
  ns = await nodes();
  ok('fill switched to linear gradient', ns[0].fill.t === 'linear' && ns[0].fill.stops.length === 2);
  const gb = await page.$(tid('gradient-bar'));
  const gbb = await gb.boundingBox();
  await page.mouse.click(gbb.x + gbb.width * 0.5, gbb.y + 8); await sleep(100);
  ns = await nodes();
  ok('click adds a gradient stop', ns[0].fill.stops.length === 3);
  await page.click(`${tid('paint-fill')} button[aria-label="Radial gradient"]`); await sleep(100);
  ns = await nodes();
  ok('fill switched to radial', ns[0].fill.t === 'radial');
  await shot(page, 'gradient');
  await page.click(tid('add-stroke')); await sleep(100);
  ns = await nodes();
  ok('stroke added', !!ns[0].stroke && ns[0].stroke.w === 2);
  await page.click(`${tid('cap-seg')} button[aria-label="round cap"]`);
  await page.click(`${tid('join-seg')} button[aria-label="bevel join"]`);
  await page.select(tid('dash-select'), '1');
  await page.select(tid('arrow-end'), 'arrow');
  await sleep(100);
  ns = await nodes();
  ok('stroke cap/join/dash/arrow set', ns[0].stroke.cap === 'round' && ns[0].stroke.join === 'bevel' && ns[0].stroke.dash.length === 2 && ns[0].stroke.end === 'arrow', JSON.stringify(ns[0].stroke));
  await page.click(tid('shadow-toggle')); await sleep(100);
  ns = await nodes();
  ok('shadow enabled', !!ns[0].shadow);
  await shot(page, 'stroke-ui');
  await tool('v'); await key('a', ['Control']); await key('Delete');

  /* ---- groups / align / distribute / z-order ---- */
  const colors = [];
  await tool('r'); await drag(100, 100, 160, 160);
  await tool('r'); await drag(240, 140, 320, 200);
  await tool('r'); await drag(420, 120, 470, 170);
  await tool('v'); await key('a', ['Control']);
  await page.click(tid('align.top')); await sleep(100);
  ns = await nodes();
  ok('align top', ns.every((n) => Math.abs(n.y - ns[0].y) < 0.5), JSON.stringify(ns.map((n) => n.y)));
  await page.click(tid('dist.h')); await sleep(100);
  ns = await nodes();
  const cx = ns.map((n) => n.x + n.w / 2);
  ok('distribute centers evenly', Math.abs((cx[1] - cx[0]) - (cx[2] - cx[1])) < 1, JSON.stringify(cx));
  await key('g', ['Control']);
  ns = await nodes();
  ok('group created', ns.filter((n) => n.type === 'group').length === 1 && (await ev(() => window.__pv.app.sel.length)) === 1);
  await key('g', ['Control', 'Shift']);
  ns = await nodes();
  ok('ungroup', ns.filter((n) => n.type === 'group').length === 0 && ns.length === 3);
  await key('a', ['Control']);
  await key(']', ['Control', 'Shift']);
  await key('d', ['Control']);
  ns = await nodes();
  ok('duplicate -> 6', ns.length === 6, String(ns.length));
  await key('Delete');
  ok('delete duplicates -> 3', (await nodes()).length === 3);
  await shot(page, 'align');

  /* ---- smart guides ---- */
  await tool('v'); await key('Escape');
  const r0 = (await nodes())[0];
  // drag rect[2] near rect[0]'s top edge and check guides during drag
  const target = (await nodes())[2];
  const [sx, sy] = await W(target.x + target.w / 2, target.y + target.h / 2);
  await page.mouse.move(sx, sy); await page.mouse.down();
  const [ex, ey] = await W(target.x + target.w / 2 + 3, target.y + target.h / 2 + 3);
  await page.mouse.move((sx + ex) / 2, (sy + ey) / 2, { steps: 3 });
  await page.mouse.move(ex, ey, { steps: 3 });
  const gd = await ev(() => window.__pv.interact.ix.guides.length);
  await page.mouse.up();
  ok('smart guides appear while dragging near alignment', gd > 0, String(gd));
  await shot(page, 'guides');
  await key('a', ['Control']); await key('Delete');

  /* ---- text + font + text on path ---- */
  await tool('t'); await click(100, 200); await page.keyboard.type('Waves'); await key('Escape');
  await tool('v');
  ns = await nodes();
  ok('text node', ns.length === 1 && ns[0].type === 'text');
  await click(120, 190);
  await page.select(tid('font-select'), 'Pacifico'); await sleep(100);
  ns = await nodes();
  ok('font changed', ns[0].font === 'Pacifico');
  await tool('p'); await click(100, 330); await drag(300, 330, 340, 250); await page.keyboard.press('Enter');
  await tool('v'); await key('a', ['Control']);
  await menu('type', 'type.onpath');
  ns = await nodes();
  ok('text put on path', ns.length === 1 && ns[0].type === 'text' && ns[0].tpath && ns[0].tpath.length === 1, JSON.stringify(ns.map((n) => n.type)));
  await shot(page, 'textpath');
  await menu('type', 'type.outline');
  ns = await nodes();
  ok('text converted to outlines', ns.length === 1 && ns[0].type === 'path' && ns[0].subs.length > 3, JSON.stringify(ns.map((n) => n.type + ':' + (n.subs ? n.subs.length : ''))));
  await key('a', ['Control']); await key('Delete');

  /* ---- layers & artboards ---- */
  await page.click(tid('add-layer')); await sleep(80);
  ok('layer added', (await ev(() => window.__pv.app.doc.layers.length)) === 2);
  await page.click(tid('tab-artboards')); await sleep(60);
  await page.click(tid('add-artboard')); await sleep(100);
  ok('artboard added', (await ev(() => window.__pv.app.doc.artboards.length)) === 2);
  await tool('b'); await drag(1500, 100, 1800, 300);
  ok('artboard tool draws artboard', (await ev(() => window.__pv.app.doc.artboards.length)) === 3);
  await page.click(tid('tab-layers'));
  ok('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) { console.log('ERR', e); } finally { await b.close(); }
