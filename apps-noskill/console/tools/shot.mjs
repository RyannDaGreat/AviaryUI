// usage: node tools/shot.mjs out.png [--js "code to eval in page before shot"] [--wait ms] [--w 1440 --h 900] [--url ...]
import puppeteer from 'puppeteer';
const a = process.argv.slice(2);
const out = a[0] || 'scratch/shot.png';
const opt = (n, d) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : d; };
const url = opt('--url', 'http://localhost:49560/');
const js = opt('--js', '');
const wait = +opt('--wait', '800');
const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: +opt('--w', 1440), height: +opt('--h', 900) });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.type(), m.text()); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(url, { waitUntil: 'networkidle0' });
  if (js) { const r = await page.evaluate(`(async()=>{${js}})()`); if (r !== undefined) console.log('eval:', JSON.stringify(r)); }
  await new Promise((r) => setTimeout(r, wait));
  await page.screenshot({ path: out });
} finally { await browser.close(); }
