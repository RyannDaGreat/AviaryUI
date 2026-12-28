import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');  // the app folder
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(root, u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(49552, '127.0.0.1', r));
const jobs = (process.argv[2] ? process.argv[2].split(',') : ['tiles:solid', 'tiles:decor', 'autos', 'sprites:a', 'sprites:b', 'backdrops', 'icons']);
let browser;
let failed = false;
try {
  const exe = fs.readdirSync(process.env.HOME + '/.cache/puppeteer/chrome').sort().map((d) => `${process.env.HOME}/.cache/puppeteer/chrome/${d}/chrome-linux64/chrome`).filter(fs.existsSync).pop();
  browser = await puppeteer.launch({ executablePath: exe, args: ['--no-sandbox'], headless: true });
  const page = await browser.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  for (const j of jobs) {
    const [sheet, kind, extra] = j.split(':');
    await page.goto(`http://127.0.0.1:49552/tests/art-sheet.html?sheet=${sheet}&kind=${kind || ''}${extra ? '&' + extra : ''}`, { waitUntil: 'load' });
    await page.waitForFunction('window.__done === true', { timeout: 30000 }).catch(() => logs.push('timeout ' + j));
    const el = await page.$('#c');
    await el.screenshot({ path: `${root}/tests/art-${sheet}${kind ? '-' + kind : ''}${process.env.OUT || ''}.png` });
    const errs = await page.evaluate('window.__errs');
    if (errs && errs.length) logs.push(j + ' errs: ' + errs.join('; '));
  }
  console.log(logs.length ? logs.join('\n') : 'no console errors');
  failed = logs.length > 0;
} catch (e) { console.error('FAIL', e); failed = true; }
finally { if (browser) await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);
