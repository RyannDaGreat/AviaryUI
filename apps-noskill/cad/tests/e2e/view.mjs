import { launch, open, sleep, shot } from './lib.mjs';
const [,, demo, view, name] = process.argv;
const browser = await launch();
try {
  const { page, logs } = await open(browser);
  await page.evaluate((id) => window.__app.loadDemo(id), demo);
  await sleep(1200);
  await page.evaluate((v) => window.__app.view(v), view);
  await sleep(900);
  await shot(page, name);
  console.log(logs.join('\n'));
} finally { await browser.close(); }
