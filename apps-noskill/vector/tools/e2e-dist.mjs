// Smoke test of the BUILT app served from a sub-folder (python static server).
import { launch, openPage, shot, sleep, tid, helpers, reporter } from './lib.mjs';
const TARGET = process.argv[2] || 'http://localhost:49630/apps/penguin/vector/';
const b = await launch();
const { ok } = reporter();
try {
  const page = await b.newPage();
  const bad = [], errors = [];
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  page.on('requestfailed', (r) => bad.push('failed ' + r.url()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const external = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (!r.url().startsWith('data:') && !r.url().startsWith('blob:') && u.origin !== new URL(TARGET).origin) external.push(r.url()); });
  await page.goto(TARGET, { waitUntil: 'networkidle0' });
  const h = helpers(page);
  await sleep(1200);
  ok('start screen renders from sub-folder', !!(await page.$(tid('start-screen'))));
  ok('no failed/404 requests', bad.length === 0, bad.join(', '));
  ok('no external (CDN) requests', external.length === 0, external.join(', '));
  await page.click(tid('start-demo-logos')); await sleep(1500);
  ok('demo opens in built app', (await h.nodes()).length > 100);
  const href = await page.$eval(tid('suite-link'), (a) => a.href);
  ok('Penguin Suite link resolves two levels up', href === new URL('../../', TARGET).href && href.endsWith('/apps/'), href);
  const label = await page.$eval(tid('suite-link'), (a) => a.textContent.trim());
  ok('link label is "Penguin Suite"', label === 'Penguin Suite');
  const fonts = await page.evaluate(async () => { await document.fonts.ready; return ['Inter', 'Playfair Display', 'Bebas Neue', 'Pacifico', 'Space Mono', 'Caveat'].map((f) => document.fonts.check(`16px "${f}"`)); });
  ok('bundled fonts available', fonts.every(Boolean), JSON.stringify(fonts));
  await h.tool('r'); await h.drag(10, 10, 90, 90);
  await page.evaluate(() => { window.__pv.app.dialog = 'export'; }); await sleep(300);
  await page.click(tid('fmt-pdf')); await page.click(tid('which-current'));
  await shot(page, 'dist-export');
  await page.evaluate(() => { window.__pv.app.dialog = null; });
  await shot(page, 'dist-logos');
  ok('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) { console.log('ERR', e); } finally { await b.close(); }
