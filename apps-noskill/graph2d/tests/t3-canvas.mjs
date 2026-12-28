import { launch, newPage, sleep, shot, check, summary, settled } from './lib.mjs';

const browser = await launch();
try {
  const { page, logs } = await newPage(browser);
  const client = await page.createCDPSession();
  await sleep(600);
  await page.keyboard.press('Escape');
  const pg = (fn, ...a) => page.evaluate(fn, ...a);
  const loadDemo = async (name) => {
    await page.click('[data-menu-btn="demos"]'); await sleep(150);
    const items = await page.$$('.pop .item');
    const labels = await Promise.all(items.map((h) => h.evaluate((e) => e.textContent.trim())));
    await items[labels.findIndex((l) => l.startsWith(name))].click();
    await sleep(1500);
  };
  // world -> page coordinates
  const toPage = (x, y) => pg((x, y) => {
    const v = window.__pg.doc.view;
    const r = document.querySelector('canvas.top').getBoundingClientRect();
    return [r.left + r.width / 2 + (x - v.cx) * v.sx, r.top + r.height / 2 - (y - v.cy) * v.sy];
  }, x, y);

  // ---------- tangent demo: POI ----------
  await loadDemo('Calculus');
  const f0 = await toPage(0, 3);
  await page.mouse.move(f0[0], f0[1]); await sleep(300);
  await shot(page, 't3-01-hover');
  await page.mouse.click(f0[0], f0[1]); await sleep(900);
  const poi = await pg(() => window.__pg.handles.poi);
  const kinds = poi.reduce((m, p) => { m[p.kind] = (m[p.kind] || 0) + 1; return m; }, {});
  check('click on curve finds 3 roots', kinds.root === 3, JSON.stringify(kinds));
  check('finds a max and a min', kinds.max === 1 && kinds.min === 1, JSON.stringify(kinds));
  check('finds the y-intercept', kinds.yint === 1, JSON.stringify(kinds));
  const mx = poi.find((p) => p.kind === 'max');
  check('max is at x≈-0.73, y≈3.6', mx && Math.abs(mx.x + 0.732) < 0.01 && Math.abs(mx.y - 3.6) < 0.05, JSON.stringify(mx));
  // pin a label by clicking the max
  const mp = await toPage(mx.x, mx.y);
  await page.mouse.click(mp[0], mp[1]); await sleep(300);
  await shot(page, 't3-02-poi');

  // ---------- pan ----------
  await page.mouse.click(700, 700); await sleep(200);
  const v0 = await pg(() => ({ ...window.__pg.doc.view }));
  await page.mouse.move(900, 700); await page.mouse.down();
  await page.mouse.move(950, 720, { steps: 5 }); await page.mouse.move(1000, 740, { steps: 5 });
  await sleep(250);
  await page.mouse.up();
  await sleep(400);
  const v1 = await pg(() => ({ ...window.__pg.doc.view }));
  check('drag pans the view', Math.abs((v0.cx - v1.cx) * v0.sx - 100) < 3 && Math.abs((v1.cy - v0.cy) * v0.sy - 40) < 3, JSON.stringify([v0, v1]));

  // ---------- wheel zoom ----------
  await page.mouse.move(900, 400);
  await page.mouse.wheel({ deltaY: -400 });
  await settled(page);
  const v2 = await pg(() => ({ ...window.__pg.doc.view }));
  check('wheel zooms in smoothly', v2.sx > v1.sx * 1.5, JSON.stringify([v1.sx, v2.sx]));
  await page.mouse.wheel({ deltaY: 400 });
  await settled(page);
  const v3 = await pg(() => ({ ...window.__pg.doc.view }));
  check('wheel zooms back out', Math.abs(v3.sx - v1.sx) / v1.sx < 0.05, JSON.stringify([v1.sx, v3.sx]));

  // ---------- pinch (two touches) ----------
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const cx = 900, cy = 400;
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 40, y: cy, id: 1 }, { x: cx + 40, y: cy, id: 2 }] });
  for (let i = 1; i <= 8; i++) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 40 - i * 15, y: cy, id: 1 }, { x: cx + 40 + i * 15, y: cy, id: 2 }] });
    await sleep(20);
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await settled(page);
  const v4 = await pg(() => ({ ...window.__pg.doc.view }));
  check('pinch zooms in', v4.sx > v3.sx * 2, JSON.stringify([v3.sx, v4.sx]));
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await shot(page, 't3-03-pinched');

  // reset via keyboard on canvas
  await page.click('[aria-label="Reset view"]'); await settled(page);
  const v5 = await pg(() => ({ ...window.__pg.doc.view }));
  check('reset view button', Math.abs(v5.sx - 48) < 0.5 && Math.abs(v5.cx) < 0.05, JSON.stringify(v5));

  // ---------- slider animation with Space ----------
  await loadDemo('Calculus');
  await page.mouse.click(1100, 760); await sleep(200);
  const a0 = await pg(() => window.__pg.doc.items.find((i) => /^a=/.test(i.text)).text);
  await page.keyboard.press('Space'); await sleep(900);
  const a1 = await pg(() => window.__pg.doc.items.find((i) => /^a=/.test(i.text)).text);
  check('Space plays slider animation', a1 !== a0, `${a0} -> ${a1}`);
  await shot(page, 't3-04-animating');
  await page.keyboard.press('Space'); await sleep(200);
  const a2 = await pg(() => window.__pg.doc.items.find((i) => /^a=/.test(i.text)).text);
  await sleep(400);
  const a3 = await pg(() => window.__pg.doc.items.find((i) => /^a=/.test(i.text)).text);
  check('Space pauses it again', a2 === a3, `${a2} / ${a3}`);

  // ---------- drag a point defined by literals ----------
  await loadDemo('Lists');
  const A = await toPage(2, -1);
  await page.mouse.move(A[0], A[1]); await page.mouse.down();
  const T = await toPage(1, 0.5);
  await page.mouse.move((A[0] + T[0]) / 2, (A[1] + T[1]) / 2, { steps: 4 });
  await page.mouse.move(T[0], T[1], { steps: 4 });
  await page.mouse.up(); await sleep(500);
  const aText = await pg(() => window.__pg.doc.items.find((i) => /^A=/.test(i.text)).text);
  const m = /A=\(([-\d.]+),([-\d.]+)\)/.exec(aText);
  check('dragging point A rewrites its coordinates', m && Math.abs(+m[1] - 1) < 0.05 && Math.abs(+m[2] - 0.5) < 0.05, aText);
  const area = await pg(() => Object.values(window.__pg.live.info).find((i) => i.valueText && /^[\d.]+$/.test(i.valueText) && false));
  await shot(page, 't3-05-dragged');
  // undo the drag
  await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control'); await sleep(300);
  const aText2 = await pg(() => window.__pg.doc.items.find((i) => /^A=/.test(i.text)).text);
  check('undo reverts the whole drag', aText2 === 'A=(2,-1)', aText2);

  // ---------- drag a table point ----------
  await loadDemo('Data regression');
  const P = await toPage(30, 2.7);
  const Q = await toPage(30, 6);
  await page.mouse.move(P[0], P[1]); await page.mouse.down();
  await page.mouse.move(Q[0], Q[1], { steps: 8 });
  await page.mouse.up(); await sleep(600);
  const cell = await pg(() => window.__pg.doc.items.find((i) => i.type === 'table').cols[1].cells[6]);
  check('dragging a table point edits the cell', Math.abs(parseFloat(cell) - 6) < 0.2, cell);
  const r2 = await pg(() => Object.values(window.__pg.live.info).filter((i) => i.kind === 'regression').map((i) => +i.reg.r2.toFixed(3)));
  console.log('   r² after drag', r2);
  await shot(page, 't3-06-table-drag');

  console.log('errors:', logs.errors);
  check('no page errors', logs.errors.length === 0, logs.errors.join('\n'));
} finally {
  await browser.close();
}
process.exit(summary() ? 1 : 0);
