import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, sleep, shot, check, summary } from './lib.mjs';

const LAN = process.env.LAN || (() => { throw new Error("set LAN=http://<LAN address of this machine>:49620/apps/graph/ (an address other than localhost: this check needs an insecure context)"); })();
const dl = '/tmp/pg-downloads';
fs.rmSync(dl, { recursive: true, force: true });
fs.mkdirSync(dl, { recursive: true });

async function waitFile(re, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const f = fs.readdirSync(dl).find((n) => re.test(n) && !n.endsWith('.crdownload'));
    if (f) return path.join(dl, f);
    await sleep(150);
  }
  return null;
}

const browser = await launch();
try {
  // =============== A. insecure context (LAN IP): download + file input fallbacks ===============
  {
    const { page, logs } = await newPage(browser, { url: LAN });
    const client = await page.createCDPSession();
    await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl, eventsEnabled: true });
    await sleep(700);
    const secure = await page.evaluate(() => window.isSecureContext);
    check('LAN page is NOT a secure context (as intended for this test)', secure === false, String(secure));
    check('no FS Access API on insecure origin', await page.evaluate(() => typeof window.showSaveFilePicker !== 'function'));
    await page.keyboard.press('Escape'); await sleep(200);
    // load demo and save it
    await page.click('[data-menu-btn="demos"]'); await sleep(150);
    await (await page.$$('.pop .item'))[4].click(); await sleep(1200);
    await page.click('[data-menu-btn="file"]'); await sleep(200);
    const note = await page.evaluate(() => document.querySelector('.pop .note')?.textContent || '');
    check('File menu explains the insecure-context fallback', /HTTPS|download/i.test(note), note);
    const items = await page.$$('.pop .item');
    const labels = await Promise.all(items.map((h) => h.evaluate((e) => e.textContent.trim())));
    await items[labels.findIndex((l) => l.startsWith('Save'))].click();
    const saved = await waitFile(/\.penguin\.json$/);
    check('Save falls back to a download', !!saved, labels.join('|'));
    if (saved) {
      const j = JSON.parse(fs.readFileSync(saved, 'utf8'));
      check('saved file has the right format', j.format === 'penguin-graph' && j.items.length > 5 && j.name === 'Data regression', j.name);
    }
    const toast = await page.evaluate(() => [...document.querySelectorAll('.toast span')].map((e) => e.textContent).join(' | '));
    check('user is told about the download', /Downloaded/.test(toast), toast);

    // new graph, then open the downloaded file via the file chooser
    await page.click('[data-menu-btn="file"]'); await sleep(150);
    await (await page.$$('.pop .item'))[0].click(); await sleep(500);
    check('new graph is blank', (await page.evaluate(() => window.__pg.doc.items.length)) === 1);
    await page.click('[data-menu-btn="file"]'); await sleep(150);
    const [chooser] = await Promise.all([
      page.waitForFileChooser({ timeout: 5000 }),
      (async () => { const it = await page.$$('.pop .item'); const ls = await Promise.all(it.map((h) => h.evaluate((e) => e.textContent.trim()))); await it[ls.findIndex((l) => l.startsWith('Open'))].click(); })(),
    ]);
    await chooser.accept([saved]);
    await sleep(1200);
    const after = await page.evaluate(() => ({ name: window.__pg.doc.name, n: window.__pg.doc.items.length, kinds: Object.values(window.__pg.live.info).map((i) => i.kind) }));
    check('opening the file restores the graph', after.name === 'Data regression' && after.n > 5 && after.kinds.includes('regression'), JSON.stringify(after));
    await shot(page, 't4-01-reloaded');

    // invalid file → readable error, never silent
    fs.writeFileSync('/tmp/pg-bad.json', '{"hello": 1');
    await page.click('[data-menu-btn="file"]'); await sleep(150);
    const [ch2] = await Promise.all([
      page.waitForFileChooser({ timeout: 5000 }),
      (async () => { const it = await page.$$('.pop .item'); await it[1].click(); })(),
    ]);
    await ch2.accept(['/tmp/pg-bad.json']);
    await sleep(600);
    const t2 = await page.evaluate(() => [...document.querySelectorAll('.toast.error span')].map((e) => e.textContent).join(' | '));
    check('bad file produces a visible error', /Could not open|not valid JSON/i.test(t2), t2);

    // export PNG + SVG via dialog
    await page.keyboard.down('Control'); await page.keyboard.press('KeyE'); await page.keyboard.up('Control'); await sleep(400);
    check('Ctrl+E opens the export dialog', !!(await page.$('.dlg')));
    await shot(page, 't4-02-export-dialog');
    await (await page.$('.dlg .btn.primary')).click();
    const png = await waitFile(/\.png$/);
    check('PNG downloaded', !!png);
    if (png) {
      const b = fs.readFileSync(png);
      check('PNG has a valid signature and size', b.slice(1, 4).toString() === 'PNG' && b.length > 5000, `${b.length} bytes`);
    }
    await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('KeyE'); await page.keyboard.up('Shift'); await page.keyboard.up('Control'); await sleep(400);
    await (await page.$('.dlg .btn.primary')).click();
    const svg = await waitFile(/\.svg$/);
    check('SVG downloaded', !!svg);
    if (svg) {
      const s = fs.readFileSync(svg, 'utf8');
      check('SVG is well formed with paths and circles', s.startsWith('<svg') && s.trim().endsWith('</svg>') && s.includes('<path') && s.includes('<circle'), `${s.length} chars`);
    }
    // share link
    await page.click('[data-menu-btn="file"]'); await sleep(150);
    const its = await page.$$('.pop .item');
    const lbs = await Promise.all(its.map((h) => h.evaluate((e) => e.textContent.trim())));
    await its[lbs.findIndex((l) => l.startsWith('Share'))].click(); await sleep(500);
    const url = await page.evaluate(() => document.querySelector('.dlg textarea')?.value || '');
    check('share dialog shows the link (copy API unavailable here)', url.includes('#g='), url.slice(0, 80));
    console.log('   share link length', url.length);
    await page.keyboard.press('Escape'); await sleep(200);
    // open the share link in a fresh page
    const p2 = await browser.newPage();
    await p2.setViewport({ width: 1200, height: 800 });
    await p2.goto(url, { waitUntil: 'load' });
    await sleep(1500);
    const nm = await p2.evaluate(() => window.__pg && window.__pg.doc.name);
    check('share link loads the graph', nm === 'Data regression', String(nm));
    await p2.close();
    check('no page errors (LAN)', logs.errors.length === 0, logs.errors.join('\n'));
    await page.close();
  }

  // =============== B. secure context: File System Access API (stubbed pickers) ===============
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1360, height: 820 });
    await page.evaluateOnNewDocument(() => {
      window.__picks = { save: 0, open: 0, writes: [] };
      window.showSaveFilePicker = async (opts) => {
        window.__picks.save++;
        return { name: opts.suggestedName, async createWritable() { return { async write(b) { window.__picks.writes.push(await b.text()); }, async close() {} }; } };
      };
      window.showOpenFilePicker = async () => {
        window.__picks.open++;
        const text = window.__picks.writes[window.__picks.writes.length - 1] || '{}';
        return [{ name: 'chosen.penguin.json', async getFile() { return new File([text], 'chosen.penguin.json'); } }];
      };
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://127.0.0.1:49620/apps/graph/', { waitUntil: 'load' });
    await sleep(700);
    check('localhost is a secure context', await page.evaluate(() => window.isSecureContext));
    await page.keyboard.press('Escape'); await sleep(200);
    await page.click('[data-menu-btn="demos"]'); await sleep(150);
    await (await page.$$('.pop .item'))[2].click(); await sleep(1000);
    await page.keyboard.down('Control'); await page.keyboard.press('KeyS'); await page.keyboard.up('Control'); await sleep(500);
    let st = await page.evaluate(() => ({ save: window.__picks.save, w: window.__picks.writes.length }));
    check('Ctrl+S uses the file picker', st.save === 1 && st.w === 1, JSON.stringify(st));
    // second Ctrl+S re-uses the handle (no new picker)
    await page.keyboard.down('Control'); await page.keyboard.press('KeyS'); await page.keyboard.up('Control'); await sleep(500);
    st = await page.evaluate(() => ({ save: window.__picks.save, w: window.__picks.writes.length }));
    check('second Ctrl+S overwrites the same file silently', st.save === 1 && st.w === 2, JSON.stringify(st));
    await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('KeyS'); await page.keyboard.up('Shift'); await page.keyboard.up('Control'); await sleep(500);
    st = await page.evaluate(() => ({ save: window.__picks.save, w: window.__picks.writes.length }));
    check('Ctrl+Shift+S asks for a new file', st.save === 2, JSON.stringify(st));
    // change then open
    await page.click('[data-menu-btn="file"]'); await sleep(150);
    await (await page.$$('.pop .item'))[0].click(); await sleep(400);
    await page.keyboard.down('Control'); await page.keyboard.press('KeyO'); await page.keyboard.up('Control'); await sleep(900);
    const nm = await page.evaluate(() => window.__pg.doc.name);
    check('Ctrl+O opens through the picker', nm === 'Fourier square wave', nm);
    check('no page errors (secure)', errors.length === 0, errors.join('\n'));
    await page.close();
  }
} finally {
  await browser.close();
}
process.exit(summary() ? 1 : 0);
