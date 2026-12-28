import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage, shot, sleep, tid, helpers, reporter, URL_BASE } from './lib.mjs';

const DL = path.resolve('out/dl');
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });
const b = await launch();
const { ok } = reporter();
const waitFile = async (re, ms = 15000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const f = fs.readdirSync(DL).find((x) => re.test(x) && !x.endsWith('.crdownload'));
    if (f) return path.join(DL, f);
    await sleep(150);
  }
  return null;
};
async function setup(url = URL_BASE) {
  const { page, errors } = await openPage(b, url);
  const client = await page.createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  return { page, errors };
}
try {
  /* ---------- every demo opens ---------- */
  {
    const { page, errors } = await setup();
    const h = helpers(page);
    await sleep(600);
    await page.click(tid('start-blank')); await sleep(200);
    for (const id of ['logos', 'poster', 'icons', 'scene', 'lab']) {
      await page.click(tid('menu-demos')); await sleep(80);
      await page.click(tid('demo-' + id)); await sleep(1200);
      const info = await h.ev(() => ({ name: window.__pv.app.doc.name, abs: window.__pv.app.doc.artboards.length, layers: window.__pv.app.doc.layers.length, dlg: window.__pv.app.dialog }));
      ok(`demo ${id} opens (${info.name}, ${info.abs} artboards, ${info.layers} layers)`, info.abs >= 1 && !info.dlg);
      await shot(page, 'demo-' + id);
    }
    ok('demos: no page errors', errors.length === 0, errors.join(' | '));
    await page.close();
  }

  /* ---------- save / load with File System Access API (stubbed picker) ---------- */
  {
    const { page, errors } = await setup();
    const h = helpers(page);
    await sleep(500);
    await page.click(tid('start-demo-lab')); await sleep(1200);
    await page.evaluate(() => {
      window.__saved = null; window.__picks = 0;
      window.showSaveFilePicker = async (o) => { window.__picks++; return { name: 'picked-' + o.suggestedName, createWritable: async () => ({ write: async (t) => { window.__saved = t; }, close: async () => {} }) }; };
      window.showOpenFilePicker = async () => [{ name: 'picked.pvec', getFile: async () => new File([window.__saved], 'picked.pvec') }];
    });
    await h.key('s', ['Control']); await sleep(300);
    const saved = await page.evaluate(() => window.__saved);
    ok('Ctrl+S writes through File System Access handle', !!saved && JSON.parse(saved).app === 'penguin-vector');
    const nBefore = (await h.nodes()).length;
    await h.key('s', ['Control']); await sleep(200);
    ok('second save reuses handle (one picker call)', (await page.evaluate(() => window.__picks)) === 1);
    await h.tool('r'); await h.drag(20, 20, 80, 80);
    ok('doc modified', (await h.nodes()).length === nBefore + 1);
    await h.key('o', ['Control']); await sleep(800);
    ok('open via picker restores saved doc', (await h.nodes()).length === nBefore, String((await h.nodes()).length) + ' vs ' + nBefore);
    ok('save/open: no page errors', errors.length === 0, errors.join(' | '));
    await page.close();
  }

  /* ---------- fallback: no showSaveFilePicker -> download + file input ---------- */
  {
    const { page, errors } = await setup();
    const h = helpers(page);
    await page.evaluate(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
    await sleep(300);
    await page.click(tid('start-demo-icons')); await sleep(1200);
    const n0 = (await h.nodes()).length;
    await h.key('s', ['Control']);
    const f = await waitFile(/\.pvec$/);
    ok('fallback save downloads a .pvec file', !!f, String(f));
    const toastTxt = await page.evaluate(() => document.querySelector('[data-testid=toasts]')?.innerText || '');
    ok('fallback explains itself in a toast', /download/i.test(toastTxt), toastTxt);
    await shot(page, 'fallback-toast');
    // new doc then open via chooser
    await page.evaluate(() => { window.__pv.store.newDocument(500, 500, 'Blank'); });
    await sleep(300);
    ok('blank doc empty', (await h.nodes()).length === 0);
    const [chooser] = await Promise.all([page.waitForFileChooser(), page.click(tid('menu-file')).then(() => sleep(60)).then(() => page.click(tid('act-file.open')))]);
    await chooser.accept([f]);
    await sleep(900);
    ok('open via file input restores doc', (await h.nodes()).length === n0, String((await h.nodes()).length) + ' vs ' + n0);

    /* ---------- exports ---------- */
    await page.click(tid('menu-file')); await sleep(60); await page.click(tid('act-file.export')); await sleep(300);
    await shot(page, 'export-dialog');
    for (const fmt of ['svg', 'png', 'pdf']) {
      fs.readdirSync(DL).filter((x) => !x.endsWith('.pvec')).forEach((x) => fs.rmSync(path.join(DL, x)));
      await page.click(tid('fmt-' + fmt)); await page.click(tid('which-current')); await sleep(80);
      await page.click(tid('do-export'));
      const file = await waitFile(new RegExp('\\.' + fmt + '$'), 25000);
      ok(`export ${fmt} downloads a file`, !!file, await page.evaluate(() => document.querySelector('[data-testid=toasts]')?.innerText + ' | ' + (document.querySelector('[data-testid=export-dialog] .st')?.innerText || '')));
      if (file) {
        const buf = fs.readFileSync(file);
        if (fmt === 'svg') ok('svg is well-formed', /^<\?xml/.test(buf.toString('utf8', 0, 20)) && buf.toString().includes('</svg>') && buf.length > 5000, String(buf.length));
        if (fmt === 'png') ok('png has PNG signature & size', buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG' && buf.length > 5000, String(buf.length));
        if (fmt === 'pdf') ok('pdf header/trailer', buf.toString('latin1', 0, 5) === '%PDF-' && buf.toString('latin1').includes('%%EOF'), String(buf.length));
        fs.copyFileSync(file, `out/export-test.${fmt}`);
      }
      // reopen dialog for next
      await page.waitForFunction(() => window.__pv.app.dialog === null, { timeout: 15000 });
      await page.evaluate(() => { window.__pv.app.dialog = 'export'; });
      await sleep(250);
    }
    // all artboards zipped
    fs.readdirSync(DL).filter((x) => !x.endsWith('.pvec')).forEach((x) => fs.rmSync(path.join(DL, x)));
    await page.click(tid('fmt-svg')); await page.click(tid('which-all')); await page.click(tid('zip')); await sleep(100);
    await page.click(tid('do-export'));
    const z = await waitFile(/\.zip$/);
    ok('export all artboards as ZIP', !!z && fs.readFileSync(z).toString('latin1', 0, 2) === 'PK', String(z));
    if (z) fs.copyFileSync(z, 'out/export-test.zip');
    ok('export: no page errors', errors.length === 0, errors.join(' | '));
    await page.close();
  }

  /* ---------- import SVG ---------- */
  {
    const { page, errors } = await setup();
    const h = helpers(page);
    await sleep(400);
    await page.evaluate(() => { delete window.showOpenFilePicker; window.__pv.store.newDocument(900, 700, 'Import'); });
    await sleep(300);
    const svgFile = path.resolve('out/export-test.svg');
    const [chooser] = await Promise.all([page.waitForFileChooser(), page.click(tid('menu-file')).then(() => sleep(60)).then(() => page.click(tid('act-file.import')))]);
    await chooser.accept([svgFile]);
    await sleep(1200);
    const ns = await h.nodes();
    ok('imported SVG creates nodes', ns.length > 20, String(ns.length));
    await shot(page, 'import-svg');
    ok('import: no page errors', errors.length === 0, errors.join(' | '));
    await page.close();
  }
} catch (e) { console.log('ERR', e); } finally { await b.close(); }
