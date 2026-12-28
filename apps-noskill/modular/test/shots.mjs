// Visit every demo, let it run, take a screenshot and report engine state.
import { launch, newPage, sleep, URL, SHOTS } from './helpers.mjs';

const only = process.argv[2];
const browser = await launch();
try {
  const page = await newPage(browser);
  await page.goto(URL, { waitUntil: 'networkidle0' });
  const ids = await page.$$eval('[data-demo]', (els) => els.map((e) => e.dataset.demo));
  for (const id of ids) {
    if (only && only !== id) continue;
    await page.goto(URL, { waitUntil: 'networkidle0' });
    await page.click(`[data-demo="${id}"]`);
    await sleep(4500);
    await page.screenshot({ path: `${SHOTS}/demo-${id}.png` });
    const info = await page.evaluate(() => ({ mode: window.__penguin.UI.audioMode, state: window.__penguin.UI.audioState }));
    console.log(id, info, 'errors:', page.errors.length ? page.errors.slice(0, 3) : 'none');
    page.errors.length = 0;
  }
} finally {
  await browser.close();
}
