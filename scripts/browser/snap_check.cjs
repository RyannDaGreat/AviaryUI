// Loads a voxel build, lists page errors, opens a demo and takes screenshots.
const puppeteer = require('puppeteer');
const URL = process.argv[2], OUT = process.argv[3];
(async () => {
  const browser = await puppeteer.launch({headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox']});
  const page = await browser.newPage();
  await page.setViewport({width: 1280, height: 720});
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()); });
  await page.goto(URL, {waitUntil: 'networkidle0', timeout: 120000});
  await new Promise(r => setTimeout(r, 6000));
  await page.screenshot({path: OUT + '_title.png'});
  for (const demo of (process.argv[4] || 'crossing').split(',')) {
    await page.goto(URL + '?demo=' + demo + '&scripted=1', {waitUntil: 'networkidle0', timeout: 120000});
    await new Promise(r => setTimeout(r, 15000));
    await page.screenshot({path: OUT + '_' + demo + '.png'});
  }
  console.log(errors.slice(0, 15).join('\n') || 'no errors');
  await browser.close();
})();
