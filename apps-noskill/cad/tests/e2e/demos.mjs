import { launch, open, sleep, shot } from './lib.mjs';
const browser = await launch();
try {
  const { page, logs } = await open(browser);
  for (const id of ['bracket','gear','enclosure','bishop','flange']) {
    await page.evaluate((id) => window.__app.loadDemo(id), id);
    await sleep(1800);
    await shot(page, 'demo-' + id);
    const st = await page.evaluate(() => Object.entries(window.__app.result.status).filter(([,v]) => v.state !== 'ok').map(([k,v]) => k + ':' + v.state + ':' + v.msg));
    console.log(id, st.join(' | ') || 'all ok');
  }
  console.log(logs.join('\n'));
} finally { await browser.close(); }
