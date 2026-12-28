// Second e2e: built bundle served from a sub-folder, secure-context file picker mock, gamepad, drag & drop.
import puppeteer from 'puppeteer';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png' };
const PREFIX = '/apps/penguin-console/dist/';
const missing = [];
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (!u.startsWith(PREFIX)) { res.writeHead(404); res.end('nope'); missing.push(u); return; }
  let f = path.join(DIST, u.slice(PREFIX.length) || 'index.html');
  if (f.endsWith(path.sep)) f += 'index.html';
  if (!fs.existsSync(f)) { res.writeHead(404); res.end('nf'); missing.push(u); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(49561, '0.0.0.0', r));

let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log('  ✓', m); } else { fails++; console.log('  ✗ FAIL:', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const errs = [];
  page.on('pageerror', (e) => { errs.push(e.message); console.log('  [pageerror]', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errs.push(m.text()); console.log('  [console.error]', m.text()); } });
  const app = (fn, ...a) => page.evaluate(fn, ...a);

  console.log('K. built bundle from a sub-folder (localhost = secure context)');
  await page.goto('http://localhost:49561' + PREFIX, { waitUntil: 'networkidle0' });
  ok(await app(() => window.isSecureContext), 'secure context on localhost');
  ok(await app(() => !!document.querySelector('.start')), 'app boots under /apps/penguin-console/dist/');
  ok(missing.length === 0, 'no missing assets: ' + missing.join(','));
  const fontsOk = await app(async () => { await document.fonts.ready; return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family); });
  ok(fontsOk.length >= 2, 'bundled fonts loaded: ' + [...new Set(fontsOk)].join(','));
  await sleep(2500);
  await page.screenshot({ path: 'scratch/e2e/k-start-1280.png' });
  await page.click('[data-demo-open="toy"]');
  await sleep(300);
  await app(() => __app.run());
  await sleep(1500);
  ok(await app(() => __app.running && !__app.error), 'a demo runs from the built bundle');
  await page.screenshot({ path: 'scratch/e2e/k-workspace-1280.png' });

  console.log('K2. every demo cartridge PNG shipped in ./carts loads and runs');
  for (const id of ['shmup', 'platformer', 'puzzle', 'racer', 'toy', 'hello']) {
    const r = await app(async (id) => { const b = new Uint8Array(await (await fetch('./carts/' + id + '.pgn.png')).arrayBuffer()); await __app.loadBytes(id + '.pgn.png', b); __app.run(); await new Promise((r) => setTimeout(r, 700)); return { t: __app.cart.title, run: __app.running, err: __app.error && __app.error.message, code: __app.cart.code.length, sprites: __app.cart.gfx.some((v) => v) }; }, id);
    ok(r.run && !r.err && r.code > 20, `cart PNG ${id}: "${r.t}" runs (code ${r.code} chars)`);
    await app(() => __app.stop());
  }
  console.log('L. File System Access API (mock picker)');
  await app(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    window.__saved = null;
    window.showSaveFilePicker = async (o) => ({ name: 'picked-' + o.suggestedName, createWritable: async () => ({ write: async (b) => { window.__saved = b; }, close: async () => {} }) });
    window.showOpenFilePicker = async () => [{ getFile: async () => new File([window.__saved], 'picked.png') }];
  });
  const toyTitle = await app(() => __app.cart.title);
  await app(() => __app.savePng());
  await sleep(1500);
  ok(await app(() => window.__saved && window.__saved.size > 3000), 'savePng used the picker, blob ' + (await app(() => window.__saved && window.__saved.size)));
  ok((await app(() => __app.fileName)).startsWith('picked-'), 'file name from picker: ' + (await app(() => __app.fileName)));
  await app(() => { __app.newCart(); });
  await app(() => __app.openCart());
  await sleep(1500);
  ok((await app(() => __app.cart.title)) === toyTitle, 'loaded back through picker: ' + (await app(() => __app.cart.title)));

  console.log('M. gamepad');
  await app(() => { __app.cart.code = 'function update() end function draw() cls(1) text(btn(RIGHT) and "RIGHT" or "-", 10, 10, 9) end'; __app.rev.cart++; });
  await app(() => {
    const mk = (right, a) => { const b = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })); b[15] = { pressed: right, value: right ? 1 : 0 }; b[0] = { pressed: a, value: a ? 1 : 0 }; return { buttons: b, axes: [0, 0, 0, 0], connected: true }; };
    window.__pad = { right: true, a: false };
    navigator.getGamepads = () => [mk(window.__pad.right, window.__pad.a)];
    __app.run();
  });
  await sleep(500);
  ok(await app(() => __app.machine.btnNow[0][1] === 1), 'gamepad d-pad right reaches btn(RIGHT)');
  await app(() => { window.__pad = { right: false, a: true }; });
  await sleep(300);
  ok(await app(() => __app.machine.btnNow[0][4] === 1 && __app.machine.btnNow[0][1] === 0), 'gamepad A reaches BTN_A');
  console.log('N. on-screen pad');
  await app(() => { window.__pad = { right: false, a: false }; });
  const bb = await (await page.$('button[aria-label="Left"]')).boundingBox();
  await page.mouse.move(bb.x + 10, bb.y + 10); await page.mouse.down(); await sleep(200);
  ok(await app(() => __app.machine.btnNow[0][0] === 1), 'on-screen pad Left works');
  await page.mouse.up(); await sleep(150);
  ok(await app(() => __app.machine.btnNow[0][0] === 0), 'on-screen pad release works');

  console.log('O. drag and drop');
  await app(() => { __app.cart.title = 'Dropper'; });
  // use the app itself to produce a PNG blob, then feed it back through a synthetic drop event
  await app(async () => {
    window.showSaveFilePicker = undefined;
    const orig = URL.createObjectURL; window.__blobs = [];
    URL.createObjectURL = (b) => { window.__blobs.push(b); return orig.call(URL, b); };
  });
  await app(() => __app.savePng());
  await sleep(800);
  await app(() => { __app.newCart(); });
  await app(async () => {
    const blob = window.__blobs.find((b) => b.type === 'image/png');
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'dropped.png', { type: 'image/png' }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await sleep(1200);
  ok((await app(() => __app.cart.title)) === 'Dropper', 'drag-dropping a cart PNG loads it');
  // bad file
  await app(async () => {
    const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array([1, 2, 3, 4])], 'junk.png', { type: 'image/png' }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await sleep(800);
  ok(await app(() => __app.toasts.some((t) => t.kind === 'error')), 'invalid file shows an error toast (no silent failure)');
  await page.screenshot({ path: 'scratch/e2e/o-error-toast.png' });
  ok(errs.length === 0, 'no page errors (' + errs.length + ')');
} catch (e) {
  fails++; console.log('TEST SCRIPT ERROR', e);
} finally {
  await browser.close(); server.close();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
