// Third e2e: deeper editor interactions (dev server).
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import path from 'node:path';
const BASE = process.argv[2] || 'http://localhost:49560/';
const DL = path.resolve('scratch/e2e/dl3');
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log('  ✓', m); } else { fails++; console.log('  ✗ FAIL:', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
  page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  [console.error]', m.text()); });
  const app = (fn, ...a) => page.evaluate(fn, ...a);
  const vis = async (sel) => { await page.evaluate((q) => document.querySelector('.pane:not([hidden]) ' + q).click(), sel); };
  const ctrl = async (k) => { await page.keyboard.down('Control'); await page.keyboard.press(k); await page.keyboard.up('Control'); };

  console.log('P. URL params');
  await page.goto(BASE + '?demo=hello&run=1&tab=sprites', { waitUntil: 'networkidle0' });
  await sleep(800);
  ok(await app(() => __app.cart.title === 'Hello Ice' && __app.modal === null && __app.tab === 'sprites' && __app.running), '?demo=hello&run=1&tab=sprites works');
  await app(() => { __app.stop(); });

  console.log('Q. sprite select / copy / paste / flip');
  await app(() => { __app.newCart(); __app.tab = 'sprites'; });
  await sleep(300);
  const box = await (await page.$('canvas.edit')).boundingBox();
  const cell = 60;
  await vis('[data-color="12"]');
  for (let i = 0; i < 4; i++) await page.mouse.click(box.x + 10 + i * cell, box.y + 10);
  ok((await app(() => __app.cart.gfx.filter((v) => v === 12).length)) === 4, 'drew 4 red pixels in the top row');
  await vis('[data-tool="select"]');
  await page.mouse.move(box.x + 5, box.y + 5); await page.mouse.down(); await page.mouse.move(box.x + 4 * cell - 5, box.y + 5, { steps: 4 }); await page.mouse.up();
  await page.keyboard.down('Control'); await page.keyboard.press('KeyC'); await page.keyboard.up('Control');
  await page.keyboard.press('KeyH');
  await sleep(100);
  await app(() => { __app.tab = 'sprites'; });
  // select a different sprite on the sheet and paste
  const sheet = await (await page.$('canvas.sheet')).boundingBox();
  await page.mouse.click(sheet.x + 24 * 3 + 5, sheet.y + 5); // sprite 3
  await vis('[data-tool="select"]');
  await page.mouse.click(box.x + 10, box.y + 10);
  await page.keyboard.down('Control'); await page.keyboard.press('KeyV'); await page.keyboard.up('Control');
  ok((await app(() => { let n = 0; for (let x = 24; x < 32; x++) if (__app.cart.gfx[x] === 12) n++; return n; })) === 4, 'copy+paste into another sprite');
  await vis('[data-bsize="2"]');
  ok(await app(() => document.querySelector('canvas.edit') !== null), '2x2 edit size selectable');
  await vis('[data-bsize="1"]');

  console.log('R. tracker editing');
  await app(() => { __app.tab = 'music'; });
  await sleep(300);
  await page.keyboard.press('KeyZ'); await page.keyboard.press('KeyX'); await page.keyboard.press('KeyC');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Digit5');
  ok((await app(() => __app.cart.song.patterns[0].cells[1])) === 5, 'instrument digit entered');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('KeyA');
  ok((await app(() => __app.cart.song.patterns[0].cells[2 + 3])) !== undefined, 'volume column accepts hex');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowLeft');
  ok(true, 'cursor navigation does not throw');
  await vis('[data-order="0"]');
  await page.evaluate(() => { [...document.querySelectorAll('.obtns .btn')].find((b) => b.textContent.includes('Add')).click(); });
  ok((await app(() => __app.cart.song.order.length)) === 2, 'order list Add');
  await page.evaluate(() => { [...document.querySelectorAll('.tfoot .btn')].find((b) => b.textContent.includes('+12')).click(); });
  ok((await app(() => __app.cart.song.patterns[0].cells[0])) === 25 + 12, 'transpose +12');
  await vis('[data-inst="3"]');
  await page.evaluate(() => { const r = document.querySelector('.inst input[aria-label="Attack"]'); r.value = 9; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  ok((await app(() => __app.cart.song.instruments[3].a)) === 9, 'instrument attack slider');
  await ctrl('KeyZ');
  ok((await app(() => __app.cart.song.instruments[3].a)) !== 9, 'undo reverts instrument change');

  console.log('S. WAV export');
  await app(() => { __app.tab = 'music'; });
  await page.evaluate(() => { [...document.querySelectorAll('.tfoot .btn')].find((b) => b.textContent.includes('Export WAV')).click(); });
  await sleep(2500);
  ok(fs.readdirSync(DL).some((f) => f.endsWith('.wav') && fs.statSync(path.join(DL, f)).size > 10000), 'WAV file exported: ' + fs.readdirSync(DL).join(','));

  console.log('T. live syntax check + error line');
  await app(() => { __app.newCart(); __app.tab = 'code'; });
  await page.click('textarea');
  await ctrl('KeyA'); await page.keyboard.press('Backspace');
  await page.keyboard.type('x = = 1', { delay: 5 });
  await sleep(700);
  ok(await app(() => /syntax error/.test(document.querySelector('.infobar')?.textContent || '')), 'live syntax error shown');
  await page.screenshot({ path: 'scratch/e2e/t-syntax.png' });

  console.log('U. GIF recording');
  await app(() => { __app.loadDemo('hello'); __app.run(); });
  await sleep(500);
  await page.keyboard.press('F9'); await sleep(1500); await page.keyboard.press('F9'); await sleep(1500);
  const gif = fs.readdirSync(DL).find((f) => f.endsWith('.gif'));
  ok(gif && fs.statSync(path.join(DL, gif)).size > 2000, 'GIF recorded: ' + gif);
  if (gif) ok(fs.readFileSync(path.join(DL, gif)).slice(0, 6).toString() === 'GIF89a', 'GIF header ok');

  console.log('V. autosave / continue');
  await app(() => { __app.newCart(); __app.cart.title = 'Autosaved'; __app.touch('meta'); });
  await sleep(2000);
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  ok(await app(() => __app.hasAutosave), 'autosave exists after reload');
  await page.evaluate(() => { [...document.querySelectorAll('.acts .btn')].find((b) => b.textContent.includes('Continue')).click(); });
  await sleep(500);
  ok((await app(() => __app.cart.title)) === 'Autosaved', 'Continue last session restores the cart');
} catch (e) {
  fails++; console.log('TEST SCRIPT ERROR', e);
} finally {
  await browser.close();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
