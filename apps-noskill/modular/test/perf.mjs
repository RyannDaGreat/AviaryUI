import { launch, newPage, sleep, SHOTS } from './helpers.mjs';
const BASE = process.env.APP_URL || 'http://localhost:49540/apps/penguin/';
const browser = await launch();
try {
  for (const id of ['techno', 'ambient']) {
    const page = await newPage(browser);
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    await page.click(`[data-demo="${id}"]`);
    await sleep(3000);
    const m0 = await page.metrics();
    await sleep(6000);
    const m1 = await page.metrics();
    const busy = (m1.TaskDuration - m0.TaskDuration) / 6;
    const script = (m1.ScriptDuration - m0.ScriptDuration) / 6;
    console.log(id, 'main-thread busy', (busy * 100).toFixed(1) + '%', 'script', (script * 100).toFixed(1) + '%');
    await page.close();
  }
} finally { await browser.close(); }
