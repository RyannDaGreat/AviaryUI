import { launch, openPage, advance, shot, sleep } from './util.mjs';
const code = process.argv[2];
const browser = await launch();
try {
  const { page, errors } = await openPage(browser);
  await page.evaluate(() => { window.__pf.app.ui.start = false; window.__pf.app.ui.hidden = true; window.__pf.stopLoop(); });
  const out = await page.evaluate(async (code) => { const f = new Function('pf', `return (async()=>{${code}})()`); return await f(window.__pf); }, code);
  console.log(JSON.stringify(out));
  await shot(page, 'dbg');
  console.log(errors);
} finally { await browser.close(); }
