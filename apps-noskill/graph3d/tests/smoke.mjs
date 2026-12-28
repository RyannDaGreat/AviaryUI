// Quick look at one or more demos: node tests/smoke.mjs saddle gyroid ...
import { launch, BASE, watch, sleep } from './helpers.mjs';
import fs from 'node:fs';

const demos = process.argv.slice(2);
if (!demos.length) demos.push('saddle');
fs.mkdirSync('shots', { recursive: true });
const browser = await launch();
try {
  const page = await browser.newPage();
  const log = [];
  watch(page, log);
  for (const d of demos) {
    await page.goto(BASE + '#demo=' + d, { waitUntil: 'load' });
    await page.reload({ waitUntil: 'load' });
    await sleep(d === 'gyroid' || d === 'heart' ? 6000 : 3500);
    await page.screenshot({ path: `shots/${d}.png` });
    const tris = await page.$eval('[data-testid=tri-count]', (e) => e.textContent).catch(() => '?');
    console.log(d, tris);
  }
  console.log(log.join('\n') || 'no console errors');
} finally {
  await browser.close();
}
