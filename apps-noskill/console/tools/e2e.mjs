// End-to-end test: drives the built/dev app like a user. usage: node tools/e2e.mjs [baseUrl]
import puppeteer from 'puppeteer';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

const nets = Object.values(os.networkInterfaces()).flat().filter((n) => n.family === 'IPv4' && !n.internal);
const BASE = process.argv[2] || `http://${nets[0]?.address || 'localhost'}:49560/`;
const OUT = 'scratch/e2e';
const DL = path.resolve(OUT, 'downloads');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });

let failures = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log('  ✓', m); } else { failures++; console.log('  ✗ FAIL:', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('  [console.error]', m.text()); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.log('  [pageerror]', e.message); });
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  const app = (fn, ...a) => page.evaluate(fn, ...a);

  console.log('A. load over', BASE);
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  const secure = await app(() => window.isSecureContext);
  console.log('  isSecureContext =', secure);
  ok(await app(() => !!document.querySelector('.start h1')), 'start screen shown');
  ok((await app(() => document.querySelectorAll('.card').length)) >= 5, 'at least 5 demo cards');
  ok(await app(() => document.querySelector('a.suite') && document.querySelector('a.suite').getAttribute('href') === '../../'), 'Penguin Suite link goes to ../../');
  await sleep(2500);
  await shot('01-start');

  console.log('B. demos');
  const ids = await app(() => [...document.querySelectorAll('[data-demo-open]')].map((b) => b.dataset.demoOpen));
  ok(ids.length >= 5, 'demo ids: ' + ids.join(','));
  for (const id of ids) {
    await app(() => { __app.modal = 'start'; });
    await page.waitForSelector(`[data-demo="${id}"]`);
    await page.click(`[data-demo="${id}"]`);
    await sleep(2200);
    // press start/A to get into gameplay and hold keys
    await page.focus('.screen');
    await page.keyboard.press('Enter');
    await sleep(200);
    await page.keyboard.down('KeyZ'); await page.keyboard.down('ArrowRight');
    await sleep(2200);
    await shot('demo-' + id);
    await page.keyboard.up('KeyZ'); await page.keyboard.up('ArrowRight');
    const st = await app(() => ({ running: __app.running, err: __app.error && __app.error.message, fps: __app.fps, frames: __app.machine && __app.machine.frames }));
    ok(st.running && !st.err, `demo ${id} runs (fps ${st.fps}, frames ${st.frames}, err ${st.err || 'none'})`);
    await app(() => __app.stop());
  }

  console.log('C. code editor');
  await app(() => { __app.modal = null; __app.newCart(); __app.tab = 'code'; });
  await page.click('textarea');
  await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('function draw()\ncls(2)\nprint("hi from test")\ntext("OK", 10, 10, 9)\nend', { delay: 5 });
  let code = await app(() => __app.cart.code);
  ok(code.includes('function draw()\n  cls(2)'), 'auto-indent works: ' + JSON.stringify(code.slice(0, 40)));
  await shot('02-code');
  await page.keyboard.press('F5');
  await sleep(600);
  ok(await app(() => __app.logs.some((l) => l.text === 'hi from test')), 'print() reached console');
  // undo / redo in editor
  await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
  const afterUndo = await app(() => __app.cart.code);
  ok(afterUndo.length < code.length, 'undo shortened the code');
  await page.keyboard.down('Control'); await page.keyboard.press('KeyY'); await page.keyboard.up('Control');
  ok((await app(() => __app.cart.code)) === code, 'redo restored the code');
  // introduce runtime error
  await app(() => { __app.cart.code = 'function update()\n  local x = nil\n  x.y = 1\nend'; __app.rev.cart++; });
  await page.keyboard.press('F5');
  await sleep(500);
  const err = await app(() => JSON.parse(JSON.stringify(__app.error)));
  ok(err && err.line === 3, 'runtime error reported with line 3: ' + JSON.stringify(err && { l: err.line, m: err.message }));
  await shot('03-error');
  // syntax error
  await app(() => { __app.cart.code = 'function draw(\n cls(1)\nend'; __app.rev.cart++; });
  await page.keyboard.press('F5');
  await sleep(300);
  const err2 = await app(() => JSON.parse(JSON.stringify(__app.error)));
  ok(err2 && err2.line > 0, 'syntax error has a line: ' + JSON.stringify(err2 && err2.message));
  // infinite loop protection
  await app(() => { __app.cart.code = 'function update() while true do end end'; __app.rev.cart++; });
  await page.keyboard.press('F5');
  await sleep(3000);
  const err3 = await app(() => JSON.parse(JSON.stringify(__app.error)));
  ok(err3 && /too long/.test(err3.message), 'infinite loop is stopped: ' + (err3 && err3.message));

  console.log('D. sprite editor');
  await app(() => { __app.newCart(); __app.tab = 'sprites'; });
  await sleep(300);
  const box = await (await page.$('canvas.edit')).boundingBox();
  await page.mouse.click(box.x + 40, box.y + 40);
  ok((await app(() => __app.cart.gfx[(0) * 128 + 8 * 1 + 0])) === 9 || (await app(() => __app.cart.gfx.some((v) => v === 9))), 'pencil drew a pixel');
  await page.mouse.move(box.x + 100, box.y + 100); await page.mouse.down(); await page.mouse.move(box.x + 300, box.y + 200, { steps: 6 }); await page.mouse.up();
  const px1 = await app(() => __app.cart.gfx.filter((v) => v === 9).length);
  ok(px1 > 3, 'drag drew a line of pixels (' + px1 + ')');
  await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
  const px2 = await app(() => __app.cart.gfx.filter((v) => v === 9).length);
  ok(px2 < px1, 'sprite undo works (' + px1 + ' -> ' + px2 + ')');
  await page.keyboard.down('Control'); await page.keyboard.press('KeyY'); await page.keyboard.up('Control');
  ok((await app(() => __app.cart.gfx.filter((v) => v === 9).length)) === px1, 'sprite redo works');
  await page.click('[data-tool="fill"]'); await page.click('[data-color="12"]'); await page.mouse.click(box.x + 440, box.y + 440);
  ok(await app(() => __app.cart.gfx.filter((v) => v === 12).length > 30), 'fill tool filled area');
  await page.click('button[title^="Flip horizontally"]');
  await page.click('.fl[aria-label="Flag 1"]');
  ok((await app(() => __app.cart.flags[1])) === 2, 'sprite flag toggled');
  await shot('04-sprites');

  console.log('E. map editor');
  await app(() => { __app.tab = 'map'; });
  await sleep(300);
  const mb = await (await page.$('canvas[aria-label="Map editor canvas"]')).boundingBox();
  await page.mouse.click(mb.x + 40, mb.y + 40);
  ok((await app(() => __app.cart.map.some((v) => v === 1))), 'map tile placed');
  await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
  ok(!(await app(() => __app.cart.map.some((v) => v === 1))), 'map undo works');
  await page.mouse.move(mb.x + 20, mb.y + 20); await page.mouse.down(); await page.mouse.move(mb.x + 200, mb.y + 20, { steps: 5 }); await page.mouse.up();
  ok((await app(() => __app.cart.map.filter((v) => v === 1).length)) > 4, 'map drag painted a row');
  await shot('05-map');

  console.log('F. sfx editor');
  await app(() => { __app.tab = 'sfx'; });
  await sleep(300);
  const pb = await (await page.$('canvas.pitch')).boundingBox();
  await page.mouse.click(pb.x + 30, pb.y + 100);
  ok((await app(() => __app.cart.sfx[0].steps[6])) > 0, 'sfx note placed');
  await page.click('[data-gen="Coin"]');
  ok((await app(() => __app.cart.sfx[0].speed)) === 3, 'Coin generator filled slot');
  await page.click('[data-slot="5"]');
  await page.click('[data-gen="Boom"]');
  ok((await app(() => __app.cart.sfx[5].steps[2])) > 0, 'generator on slot 5');
  await page.keyboard.press('Space'); await sleep(200);
  ok(await app(() => __app.audio.synth.sfxv.some((s) => s.idx === 5)), 'Space plays the sfx');
  await shot('06-sfx');

  console.log('G. music tracker');
  await app(() => { __app.tab = 'music'; });
  await sleep(300);
  await page.keyboard.press('KeyZ'); await page.keyboard.press('KeyC'); await page.keyboard.press('KeyB');
  ok((await app(() => __app.cart.song.patterns[0].cells[0])) > 0, 'tracker note entered');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Digit3');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
  await page.keyboard.press('Space'); await sleep(500);
  ok(await app(() => __app.audio.synth.music.playing), 'Space plays the song');
  await shot('07-music');
  await page.keyboard.press('Space');

  console.log('H. save / load (download fallback)');
  await app(() => { __app.cart.title = 'E2E Cart'; __app.cart.code = 'function draw() cls(5) text("saved!",20,20,9) end'; __app.touch('code'); __app.rev.cart++; });
  await app(() => { window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined; });
  await app(() => __app.savePng());
  await sleep(1500);
  const files = fs.readdirSync(DL);
  ok(files.some((f) => f.endsWith('.png')), 'PNG cart downloaded: ' + files.join(','));
  const png = files.find((f) => f.endsWith('.png'));
  if (png) {
    const bytes = fs.readFileSync(path.join(DL, png));
    ok(bytes.length > 3000 && bytes[1] === 0x50, 'PNG file size ' + bytes.length);
    await app(() => { __app.newCart(); });
    ok((await app(() => __app.cart.title)) === 'untitled', 'fresh cart');
    // load through the file chooser
    await page.click('.menus .mbtn'); await sleep(150);
    const [chooser] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), page.evaluate(() => { [...document.querySelectorAll('.drop .item')].find((b) => b.textContent.includes('Open cart')).click(); })]);
    await chooser.accept([path.join(DL, png)]);
    await sleep(1200);
    ok((await app(() => __app.cart.title)) === 'E2E Cart', 'cart title restored from PNG');
    ok((await app(() => __app.cart.code.includes('saved!'))), 'cart code restored from PNG');
    ok((await app(() => __app.cart.gfx.filter((v) => v === 9).length)) > 3, 'cart sprites restored from PNG');
    ok((await app(() => __app.cart.sfx[5].steps[2])) > 0, 'sfx restored');
  }
  await app(() => __app.saveBin());
  await sleep(800);
  ok(fs.readdirSync(DL).some((f) => f.endsWith('.pgn')), 'binary .pgn saved');
  await app(() => __app.exportLua());
  await sleep(800);
  ok(fs.readdirSync(DL).some((f) => f.endsWith('.lua')), 'lua exported');

  console.log('I. full-screen play');
  await app(() => { __app.loadDemo('hello'); });
  await page.keyboard.down('Alt'); await page.keyboard.press('Enter'); await page.keyboard.up('Alt');
  await sleep(1000);
  ok(await app(() => __app.playMode && __app.running), 'Alt+Enter enters play mode and runs');
  await shot('08-fullscreen');
  await page.keyboard.press('Escape'); await sleep(300);
  ok(await app(() => !__app.playMode), 'Esc leaves play mode');
  await page.keyboard.press('Escape'); await sleep(300);
  ok(await app(() => !__app.running), 'Esc stops the cart');

  console.log('J. menus');
  await page.click('.menus .mbtn'); await sleep(200);
  ok(await app(() => document.querySelectorAll('.drop .item').length > 5), 'File menu opens');
  await shot('09-menu');
  await page.keyboard.press('Escape');
  await app(() => { __app.modal = null; });
  await page.evaluate(() => { document.querySelectorAll('.menus .mbtn')[3].click(); });
  await sleep(200);
  ok(await app(() => document.querySelectorAll('.drop .item').length >= 5), 'Demos menu lists demos');
  await shot('10-demos-menu');
  await page.keyboard.press('F1'); await sleep(300);
  ok(await app(() => __app.modal === 'help'), 'F1 opens help');
  await shot('11-help');
} catch (e) {
  failures++;
  console.log('TEST SCRIPT ERROR', e);
} finally {
  await browser.close();
}
console.log(`\n${passes} passed, ${failures} failed, ${errors.length} page errors`);
process.exit(failures ? 1 : 0);
