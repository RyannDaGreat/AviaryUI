import { launch, open, sleep, shot } from './lib.mjs';
const browser = await launch();
try {
  const { page, logs } = await open(browser);
  await page.evaluate(() => window.__app.newProject());
  await page.click('[data-testid="new-sketch"]'); await page.click('.pm button:nth-child(1)'); await sleep(600);
  const toPage = (x, y) => page.evaluate((x, y) => { const v = window.__app.sketchView; const r = document.querySelector('[data-testid="sketch-canvas"]').getBoundingClientRect(); return { x: r.left + v.w / 2 + (x - v.cx) * v.scale, y: r.top + v.h / 2 - (y - v.cy) * v.scale }; }, x, y);
  const click = async (x, y) => { const p = await toPage(x, y); await page.mouse.click(p.x, p.y); await sleep(80); };
  const dump = async (l) => console.log(l, await page.evaluate(() => JSON.stringify([window.__app.sketch.constraints.filter(c=>c.expr).map(c=>c.id+c.type+c.refs+c.expr), [...document.querySelectorAll('.toast')].map(t=>t.textContent)])));
  await page.click('[data-tool="rect"]'); await click(-20,-10); await click(20,10);
  await page.click('[data-tool="dim"]');
  await click(0,-10); console.log('pick', await page.evaluate(()=>[!!document.querySelector('.dimedit'), document.querySelector('.hint').textContent.slice(0,30), window.__app.sketchTool])); await click(0,-16); console.log('place', await page.evaluate(()=>!!document.querySelector('.dimedit'))); await sleep(150); await page.keyboard.type('width'); await page.keyboard.press('Enter'); await sleep(300);
  await dump('after width');
  await page.keyboard.press('Escape'); await sleep(100);
  await dump('after esc');
  console.log(logs.join('\n'));
} finally { await browser.close(); }
