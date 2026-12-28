import { launch, openPage, shot, sleep, tid, helpers } from './lib.mjs';
const b = await launch();
try {
  const { page, errors } = await openPage(b);
  const h = helpers(page);
  await sleep(500);
  await page.click(tid('start-demo-scene')); await sleep(1500);
  // select the big hero group by clicking a penguin
  await h.tool('v');
  const pos = await h.W(800, 800);
  await page.mouse.click(pos[0], pos[1]); await sleep(200);
  console.log('selected', await h.ev(() => window.__pv.app.sel.length));
  const t0 = Date.now();
  const [x, y] = pos;
  await page.mouse.move(x, y); await page.mouse.down();
  const steps = 40;
  for (let i = 1; i <= steps; i++) await page.mouse.move(x + i * 3, y + i * 2);
  await page.mouse.up();
  const ms = Date.now() - t0;
  console.log(`drag of ${steps} moves took ${ms}ms (${Math.round(ms / steps)}ms/move)`);
  // hover cost
  const t1 = Date.now();
  for (let i = 0; i < 60; i++) await page.mouse.move(300 + i * 8, 400 + (i % 7) * 10);
  console.log(`60 hover moves ${Date.now() - t1}ms`);
  // wheel zoom
  const t2 = Date.now();
  await page.keyboard.down('Control');
  for (let i = 0; i < 20; i++) await page.mouse.wheel({ deltaY: -40 });
  await page.keyboard.up('Control');
  console.log(`20 zoom steps ${Date.now() - t2}ms`);
  await shot(page, 'perf');
  console.log(errors);
} finally { await b.close(); }
