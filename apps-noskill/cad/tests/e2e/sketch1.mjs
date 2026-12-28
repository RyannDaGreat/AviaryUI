import { launch, open, sleep, shot } from './lib.mjs';

const browser = await launch();
try {
  const { page, logs } = await open(browser);
  await page.evaluate(() => window.__app.newProject());
  await sleep(500);
  await page.click('[data-testid="new-sketch"]');
  await page.click('.pm button:nth-child(1)');
  await sleep(800);
  // helper to map world -> page coords
  const toPage = async (x, y) => page.evaluate((x, y) => {
    const v = window.__app.sketchView;
    const r = document.querySelector('[data-testid="sketch-canvas"]').getBoundingClientRect();
    return { x: r.left + v.w / 2 + (x - v.cx) * v.scale, y: r.top + v.h / 2 - (y - v.cy) * v.scale };
  }, x, y);
  const click = async (x, y) => { const p = await toPage(x, y); await page.mouse.click(p.x, p.y); await sleep(60); };
  const tool = async (t) => { await page.click(`[data-tool="${t}"]`); await sleep(60); };
  console.log('view', JSON.stringify(await page.evaluate(() => window.__app.sketchView)));
  await tool('rect');
  await click(0, 0);
  await click(40, 25);
  await sleep(300);
  await shot(page, 'sk-rect');
  // dimension tool
  await tool('dim');
  const sk = await page.evaluate(() => JSON.stringify(window.__app.sketch.entities.filter(e => !e.ref).map(e => [e.id, e.type, e.x, e.y, e.a, e.b])));
  console.log(sk);
  // click bottom line -> place -> type value
  await click(20, 0);
  await click(20, -8);
  await sleep(200);
  await page.keyboard.type('60');
  await page.keyboard.press('Enter');
  await sleep(400);
  await click(40, 12);
  await click(48, 12);
  await sleep(200);
  await page.keyboard.type('30');
  await page.keyboard.press('Enter');
  await sleep(400);
  await shot(page, 'sk-dims');
  console.log('solve', JSON.stringify(await page.evaluate(() => ({s: window.__app.solveInfo, c: window.__app.sketch.constraints.length})))); 
  await tool('circle');
  await click(20, 12);
  await click(26, 12);
  await sleep(200);
  await tool('select');
  await shot(page, 'sk-circle');
  console.log(logs.join('\n'));
} finally { await browser.close(); }
