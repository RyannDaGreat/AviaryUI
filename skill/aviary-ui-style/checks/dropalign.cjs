// Open every dropdown in each state and compare the menu's edges with its trigger's.
// node dropalign.cjs <base url> <states.json> [viewport width]    (run from the project, which has puppeteer installed)
// Aligned: the menu's left or right edge equals the trigger's, and it overlaps the trigger by exactly one line (-1 px).
// Run it at the normal width and at a narrow one: menus near the window edge flip there.
const fs = require('fs');
const puppeteer = require(require.resolve('puppeteer', {paths: [process.cwd()]}));  // the project's puppeteer

const SETTLE_MS = 700;  // floating-ui places the menu after a tick and an autoUpdate frame
const LOAD_MS = 1500;  // fetches and fonts settle after load
const CLOSE_MS = 200;  // the menu's close transition

(async () => {
  const [base, statesFile, widthArg] = process.argv.slice(2);
  const states = JSON.parse(fs.readFileSync(statesFile, 'utf8'));
  const browser = await puppeteer.launch({args: ['--no-sandbox']});
  const page = await browser.newPage();
  await page.setViewport({width: Number(widthArg || 1600), height: 1000});
  let bad = 0, total = 0;
  for (const state of states) {
    await page.goto(base + state.url, {waitUntil: 'networkidle2', timeout: 90000});
    await new Promise(r => setTimeout(r, LOAD_MS));
    if (state.open) { await page.click(state.open); await new Promise(r => setTimeout(r, LOAD_MS)); }
    const selector = `${state.scope ?? (state.open ? 'dialog[open]' : '')} .dd-trigger`;
    const count = await page.$$eval(selector, list => list.length);
    for (let index = 0; index < count; index++) {
      const reachable = await page.evaluate((sel, i) => {  // not covered by a dialog or another menu
        const t = document.querySelectorAll(sel)[i], r = t.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return r.width > 0 && Boolean(hit && (t.contains(hit) || hit.contains(t)));
      }, selector, index);
      if (!reachable) continue;
      await (await page.$$(selector))[index].click();
      await new Promise(r => setTimeout(r, SETTLE_MS));
      const result = await page.evaluate((sel, i) => {
        const t = document.querySelectorAll(sel)[i], menu = t.closest('.dd')?.querySelector('.dd-menu');
        if (!menu) return null;
        const a = t.getBoundingClientRect(), m = menu.getBoundingClientRect();
        const below = m.top >= a.top;  // a flipped menu opens above and shares the trigger's top line
        return {label: (t.getAttribute('aria-label') || t.textContent).trim().slice(0, 30), dLeft: m.left - a.left, dRight: m.right - a.right, dTop: below ? m.top - a.bottom : a.top - m.bottom};
      }, selector, index);
      if (result) {
        const misaligned = (result.dLeft !== 0 && result.dRight !== 0) || result.dTop !== -1;
        total += 1; bad += misaligned;
        console.log(`${misaligned ? 'MISALIGNED' : 'ok        '} ${state.id} #${index} "${result.label}" dLeft=${result.dLeft} dRight=${result.dRight} dTop=${result.dTop}`);
      }
      await page.keyboard.press('Escape');
      await new Promise(r => setTimeout(r, CLOSE_MS));
    }
  }
  console.log(`menus ${total}  misaligned ${bad}`);
  await browser.close();
})();
