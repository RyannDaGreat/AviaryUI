import puppeteer from 'puppeteer';
import fs from 'node:fs';

const APP = process.argv[2] || 'http://localhost:49650/';
const OUT = new URL('./shots/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  defaultViewport: { width: 1360, height: 840 },
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console.error: ' + m.text());
  });
  await page.goto(APP, { waitUntil: 'networkidle0' });
  await page.screenshot({ path: OUT + '01-start.png' });
  for (const id of ['aurora', 'fishdash', 'taskboard', 'charts', 'synth']) {
    if (!(await page.$('[data-testid=start-screen]'))) {
      await page.click('.brand');
      await sleep(200);
    }
    await page.click(`[data-testid=demo-${id}]`);
    await sleep(1800);
    await page.screenshot({ path: OUT + `02-demo-${id}.png` });
    const logs = await page.$eval('[data-testid=console-log]', (el) => el.innerText);
    console.log(id, 'console:', JSON.stringify(logs.slice(0, 300)));
  }
  console.log('errors:', errors);
} finally {
  await browser.close();
}
