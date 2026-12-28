// Serves the production build from a sub-folder (/hub/apps/penguin-code/) with a tiny static server
// and checks that it works there, plus the phone layout. Run AFTER `vite build`, with the dev server stopped.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { launch, sleep, check, section, track, T, shot, freshStart, openDemo, previewFrame, results, HERE } from './lib.mjs';

const DIST = path.join(HERE, '..', 'dist');
const PORT = 49650;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const requests = [];
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  requests.push(u);
  if (u === '/hub/' || u === '/hub') {
    res.setHeader('content-type', 'text/html');
    return res.end('<!doctype html><title>Penguin Suite hub</title><h1>Hub page</h1>');
  }
  const prefix = '/hub/apps/penguin-code/';
  if (!u.startsWith(prefix)) {
    res.statusCode = 404;
    return res.end('not found');
  }
  let rel = u.slice(prefix.length) || 'index.html';
  const file = path.join(DIST, rel);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.statusCode = 404;
    return res.end('not found');
  }
  res.setHeader('content-type', MIME[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, '0.0.0.0', r));
const base = `http://localhost:${PORT}/hub/apps/penguin-code/`;
const browser = await launch();
try {
  const page = await browser.newPage();
  const errors = [];
  track(page, errors);
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
  page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('/favicon.ico') && errors.push(`http ${r.status()}: ${r.url()}`));
  const external = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:' + PORT) && !r.url().startsWith('data:') && !r.url().startsWith('blob:') && !r.url().startsWith('about:')) external.push(r.url());
  });

  await section('production build from a sub-folder', async () => {
    await freshStart(page, base);
    check('app boots from /hub/apps/penguin-code/', !!(await page.$(T('start-screen'))));
    await openDemo(page, 'fishdash');
    const f = await previewFrame(page);
    check('demo runs from built bundle', !!(await f.$('canvas#game')));
    await openDemo(page, 'taskboard');
    check('another demo runs', !!(await (await previewFrame(page)).$('#board')));
    const href = await page.$eval(T('suite-link'), (a) => a.href);
    check('Penguin Suite link resolves to /hub/', href === `http://localhost:${PORT}/hub/`, href);
    const appErrors = [...errors];
    await page.click(T('suite-link'));
    await sleep(400);
    check('clicking Penguin Suite reaches the hub page', (await page.title()) === 'Penguin Suite hub', await page.title());
    check('no external (CDN/font) requests', external.length === 0, JSON.stringify(external));
    check('no failed requests or console errors in the app', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 5)));
  });

  await section('phone layout', async () => {
    await page.setViewport({ width: 390, height: 800, isMobile: true, hasTouch: true });
    await freshStart(page, base);
    await shot(page, '70-phone-start');
    await page.click(T('start-blank'));
    await sleep(900);
    await shot(page, '71-phone-editor');
    const h = await page.$eval(T('preview-frame'), (e) => e.getBoundingClientRect().height);
    check('preview has usable height on phone', h > 150, 'h=' + h);
    const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    check('no horizontal overflow on phone', !over);
    await openDemo(page, 'aurora');
    await shot(page, '72-phone-aurora');
  });
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
