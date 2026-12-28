// Gamepad via a mocked navigator.getGamepads; also checks the pause-menu status text.
import { launch, sleep, shot, watch } from './lib.mjs';
const URL = process.argv[2] || 'http://localhost:49550/';
const browser = await launch();
const errors = []; let fails = 0;
const check = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra !== '' ? ' — ' + extra : '')); if (!ok) fails++; };
try {
  const page = await browser.newPage();
  watch(page, errors);
  await page.evaluateOnNewDocument(() => {
    window.__pad = { axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [{ connected: true, id: 'Mock Pad (Vendor: 0000)', index: 0, axes: window.__pad.axes, buttons: window.__pad.buttons, mapping: 'standard' }];
  });
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await page.click('[data-testid=play-d1]'); await sleep(1000);
  const pos = () => page.evaluate(() => ({ x: window.__pp.game.p.x, y: window.__pp.game.p.y, onGround: window.__pp.game.p.onGround }));
  const a = await pos();
  await page.evaluate(() => { window.__pad.axes[0] = 1; }); await sleep(900);
  const b = await pos();
  check('gamepad stick moves the penguin', b.x > a.x + 40, `${a.x.toFixed(0)} -> ${b.x.toFixed(0)}`);
  await page.evaluate(() => { window.__pad.buttons[0] = { pressed: true, value: 1 }; }); await sleep(250);
  const c = await pos();
  check('gamepad A button jumps', c.y < b.y - 8 || !c.onGround, `${b.y.toFixed(0)} -> ${c.y.toFixed(0)}`);
  await page.evaluate(() => { window.__pad.buttons[0] = { pressed: false, value: 0 }; window.__pad.axes[0] = 0; });
  await sleep(700);
  await page.evaluate(() => { window.__pad.buttons[9] = { pressed: true, value: 1 }; }); await sleep(200);
  await page.evaluate(() => { window.__pad.buttons[9] = { pressed: false, value: 0 }; }); await sleep(300);
  check('gamepad Start pauses', !!(await page.$('[data-testid=pause-menu]')));
  const txt = await page.$eval('[data-testid=pause-menu]', (e) => e.textContent);
  check('pause menu names the connected pad', txt.includes('Mock Pad'));
  await shot(page, 'pad-pause');
} catch (e) { errors.push('script: ' + e.stack); }
await browser.close();
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails || errors.length ? 1 : 0);
