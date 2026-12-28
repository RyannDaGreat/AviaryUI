import { launch, open, sleep, shot } from './lib.mjs';

const browser = await launch();
try {
  const { page, logs } = await open(browser);
  await sleep(2500);
  await shot(page, 'smoke-start');
  await page.click('[data-demo="bracket"]');
  await sleep(2500);
  await shot(page, 'smoke-bracket');
  console.log(JSON.stringify(await page.evaluate(() => ({ bodies: window.__app.result.bodies.length, status: Object.fromEntries(Object.entries(window.__app.result.status).map(([k, v]) => [k, v.state])) }))));
  console.log(logs.join('\n'));
} finally {
  await browser.close();
}
