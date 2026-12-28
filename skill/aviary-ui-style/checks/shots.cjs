// Screenshot each state at rest (nothing hovered or focused), for a before/after pixel diff with pixdiff.py.
// node shots.cjs <base url> <states.json> <out dir>    (run from the project, which has puppeteer installed)
const fs = require('fs');
const puppeteer = require(require.resolve('puppeteer', {paths: [process.cwd()]}));  // the project's puppeteer

const SETTLE_MS = 2500;  // data, fonts and layout settle after load or after opening a dialog
const REST_MS = 300;  // hover and focus styles clear

(async () => {
  const [base, statesFile, out] = process.argv.slice(2);
  const states = JSON.parse(fs.readFileSync(statesFile, 'utf8'));
  fs.mkdirSync(out, {recursive: true});
  const browser = await puppeteer.launch({args: ['--no-sandbox']});
  const page = await browser.newPage();
  await page.setViewport({width: 1600, height: 1000});
  for (const state of states) {
    await page.goto(base + state.url, {waitUntil: 'networkidle2', timeout: 90000});
    await new Promise(r => setTimeout(r, SETTLE_MS));
    if (state.open) { await page.click(state.open); await new Promise(r => setTimeout(r, SETTLE_MS)); }
    await page.mouse.move(2, 999);
    await page.evaluate(() => document.activeElement?.blur());
    await new Promise(r => setTimeout(r, REST_MS));
    await page.screenshot({path: `${out}/${state.id}.png`});
    console.log('saved', state.id);
  }
  await browser.close();
})();
