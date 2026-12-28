import puppeteer from 'puppeteer';
const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('[page]', m.type(), m.text()); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto('http://localhost:49560/', { waitUntil: 'networkidle0' });
  await page.evaluate(() => { __app.modal = null; __app.loadDemo('shmup'); });
  for (const t of ['code', 'sprites', 'map', 'sfx', 'music']) {
    await page.evaluate((t) => { __app.tab = t; }, t);
    await new Promise((r) => setTimeout(r, 500));
    await page.screenshot({ path: `scratch/tab-${t}.png` });
  }
} finally { await browser.close(); }
