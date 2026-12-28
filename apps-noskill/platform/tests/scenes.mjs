// Teleports into interesting spots of each demo and screenshots the running game.
import { launch, sleep, shot, watch } from './lib.mjs';
const URL = 'http://localhost:49550/';
const scenes = [
  [2, 78, 15, 'ladder'], [2, 100, 7, 'canopy'], [3, 53, 17, 'cannon'], [3, 123, 17, 'starrun', { star: true }], [4, 27, 19, 'slammers'], [4, 85, 7, 'saws'],
  [5, 28, 16, 'lavalake'], [5, 106, 18, 'beams'], [6, 25, 15, 'boss', { orb: true }], [4, 50, 18, 'dropplat'],
];
const browser = await launch();
const errors = [];
try {
  const page = await browser.newPage();
  watch(page, errors);
  await page.goto(URL, { waitUntil: 'networkidle0' });
  for (const [lv, tx, ty, name, opt] of scenes) {
    await page.click(`[data-testid=play-d${lv}]`); await sleep(700);
    await page.evaluate((tx, ty, opt) => {
      const g = window.__pp.game; g.p.x = tx * 16 + 3; g.p.y = ty * 16; g.p.vx = g.p.vy = 0; g.updateCamera(true);
      if (opt && opt.star) g.p.star = 8; if (opt && opt.orb) g.p.orb = true;
    }, tx, ty, opt);
    await sleep(1600);
    await shot(page, 'scene-' + name);
    await page.keyboard.press('Escape'); await sleep(250);
    await page.click('[data-testid=quit]'); await sleep(400);
  }
} catch (e) { errors.push(String(e.stack)); }
await browser.close();
console.log(errors.length ? errors.join('\n') : 'ok');
