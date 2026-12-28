// Loads a voxel demo and prints every console message / page error / crash as it happens, plus JS heap size every 5 s. No screenshots.
// Usage: node probe_demo.cjs <base url> <demo> [seconds]
const puppeteer = require('puppeteer');
const [BASE, DEMO, SECONDS = '40'] = process.argv.slice(2);
const t0 = Date.now(), ts = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
(async () => {
  const browser = await puppeteer.launch({headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox']});
  const page = await browser.newPage();
  await page.setViewport({width: 1280, height: 720});
  page.on('pageerror', e => console.log(ts(), 'PAGEERROR', e.message.slice(0, 300)));
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log(ts(), m.type().toUpperCase(), m.text().slice(0, 300)); });
  page.on('error', e => console.log(ts(), 'PAGE CRASHED', e.message));
  page.on('workercreated', w => console.log(ts(), 'worker', w.url().split('/').pop()));
  page.on('workerdestroyed', w => console.log(ts(), 'worker gone', w.url().split('/').pop()));
  await page.goto(BASE + '?demo=' + DEMO + '&scripted=1', {waitUntil: 'domcontentloaded', timeout: 120000});
  console.log(ts(), 'url', page.url(), 'title', await page.title());
  for (let i = 0; i < Number(SECONDS) / 5; i++) {
    await new Promise(r => setTimeout(r, 5000));
    try { const m = await page.metrics(); console.log(ts(), 'heap MB', (m.JSHeapUsedSize / 1e6).toFixed(0), 'canvases', await page.$$eval('canvas', c => c.length), 'text', (await page.evaluate(() => document.body.innerText)).slice(0, 80).replace(/\n/g, ' ')); }
    catch (e) { console.log(ts(), 'metrics failed:', e.message.slice(0, 120)); break; }
  }
  await browser.close();
})().catch(e => { console.log(ts(), 'SCRIPT ERROR', e.message.slice(0, 300)); process.exit(1); });
