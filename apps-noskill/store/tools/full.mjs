import { launch, newPage, shot, settle, sleep, BASE } from './lib.mjs';

const hashes = process.argv.slice(2);
const browser = await launch();
const logs = [];
try {
  const page = await newPage(browser, { logs, w: Number(process.env.W || 1360), h: Number(process.env.H || 900) });
  for (const h of hashes) {
    await page.goto(BASE + '#/' + h, { waitUntil: 'networkidle0' });
    // scroll through to trigger lazy images
    const height = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < height; y += 700) {
      await page.evaluate((y) => window.scrollTo(0, y), y);
      await sleep(150);
    }
    await settle(page, 60000);
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(200);
    const name = 'full-' + h.replace(/[^a-z0-9]+/gi, '_');
    await page.screenshot({ path: `/tmp/shots/${name}.png`, fullPage: true });
    console.log('saved', name);
  }
} finally {
  await browser.close();
  console.log(logs.join('\n') || 'no console issues');
}
