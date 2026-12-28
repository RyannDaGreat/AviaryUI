import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  launch, sleep, check, section, track, T, editorValue, chord, setEditor, toastText, shot, freshStart, TMP, results,
} from './lib.mjs';

const PORT_URL = process.argv[2] || 'http://localhost:49650/';
const LAN = process.argv[3] || '';

const STUB = () => {
  const fsx = { files: {}, picks: { save: 0, open: 0 }, abortNext: false, failWrite: false, openNames: [] };
  window.__fs = fsx;
  const handle = (name) => ({
    name,
    kind: 'file',
    async createWritable() {
      let buf = '';
      return {
        async write(t) {
          if (fsx.failWrite) throw new Error('disk full (simulated)');
          buf += t;
        },
        async close() {
          fsx.files[name] = buf;
        },
      };
    },
    async getFile() {
      return new File([fsx.files[name]], name);
    },
  });
  window.showSaveFilePicker = async (opts) => {
    fsx.picks.save++;
    if (fsx.abortNext) {
      fsx.abortNext = false;
      throw new DOMException('The user aborted a request.', 'AbortError');
    }
    return handle(opts.suggestedName);
  };
  window.showOpenFilePicker = async () => {
    fsx.picks.open++;
    return fsx.openNames.map(handle);
  };
};

const NO_FS = () => {
  delete window.showSaveFilePicker;
  delete window.showOpenFilePicker;
};

async function waitFile(dir, pattern, ms = 5000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const f = fs.readdirSync(dir).find((n) => pattern.test(n) && !n.endsWith('.crdownload'));
    if (f) return path.join(dir, f);
    await sleep(100);
  }
  return null;
}

const browser = await launch();
try {
  await section('File System Access API path (stubbed pickers)', async () => {
    const page = await browser.newPage();
    const errors = [];
    track(page, errors);
    await page.evaluateOnNewDocument(STUB);
    await freshStart(page, PORT_URL);
    check('secure context on localhost', await page.evaluate(() => window.isSecureContext));
    check('storage chip says direct access', /Direct file access/.test(await page.$eval(T('storage-chip'), (e) => e.textContent)));
    check('no insecure notice on localhost', !(await page.$(T('notice'))));
    await page.click(T('start-blank'));
    await sleep(500);
    await page.click('.tab:nth-child(3) [data-testid=tab]');
    await setEditor(page, 'console.log("saved-v1");');
    check('dirty after edit', /Unsaved/.test(await page.$eval(T('save-status'), (e) => e.textContent)));
    await chord(page, ['Control'], 's');
    await sleep(400);
    let fsState = await page.evaluate(() => JSON.parse(JSON.stringify(window.__fs)));
    check('Ctrl+S calls showSaveFilePicker first time', fsState.picks.save === 1, JSON.stringify(fsState.picks));
    const name = Object.keys(fsState.files)[0];
    check('saved file name is <project>.penguin.json', name === 'untitled.penguin.json', name);
    const saved = JSON.parse(fsState.files[name]);
    check('saved JSON has format, files and content', saved.format === 'penguin-code-project' && saved.files.length === 3 && saved.files.some((f) => f.content.includes('saved-v1')));
    check('status shows saved', /Saved/.test(await page.$eval(T('save-status'), (e) => e.textContent)), await page.$eval(T('save-status'), (e) => e.textContent));
    check('success toast shown', (await toastText(page)).some((t) => /Saved to untitled/.test(t)), JSON.stringify(await toastText(page)));
    await setEditor(page, 'console.log("saved-v2");');
    await chord(page, ['Control'], 's');
    await sleep(300);
    fsState = await page.evaluate(() => JSON.parse(JSON.stringify(window.__fs)));
    check('second Ctrl+S reuses handle (no picker)', fsState.picks.save === 1, JSON.stringify(fsState.picks));
    check('second save wrote new content', fsState.files[name].includes('saved-v2'));
    await chord(page, ['Control', 'Shift'], 's');
    await sleep(300);
    fsState = await page.evaluate(() => JSON.parse(JSON.stringify(window.__fs)));
    check('Ctrl+Shift+S always asks for a location', fsState.picks.save === 2, JSON.stringify(fsState.picks));
    await page.evaluate(() => (window.__fs.abortNext = true));
    await chord(page, ['Control', 'Shift'], 's');
    await sleep(300);
    check('cancelling the picker reports "cancelled" (no error)', (await toastText(page)).some((t) => /cancelled/i.test(t)), JSON.stringify(await toastText(page)));
    // write failure falls back to download with message
    const dl = path.join(TMP, 'dl-fail');
    fs.rmSync(dl, { recursive: true, force: true });
    fs.mkdirSync(dl, { recursive: true });
    const client = await page.createCDPSession();
    await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
    await page.evaluate(() => (window.__fs.failWrite = true));
    await chord(page, ['Control'], 's');
    await sleep(500);
    check('write failure is reported with a toast', (await toastText(page)).some((t) => /Direct save failed/.test(t)), JSON.stringify(await toastText(page)));
    check('write failure falls back to a download', !!(await waitFile(dl, /penguin\.json$/)));
    await page.evaluate(() => (window.__fs.failWrite = false));

    // open: change project, then open saved file
    await page.click('.brand');
    await page.click(T('start-blank'));
    await sleep(400);
    await page.evaluate((n) => (window.__fs.openNames = [n]), name);
    await chord(page, ['Control'], 'o');
    await sleep(600);
    check('Ctrl+O opened project via picker', (await page.$$eval('.tab', (t) => t.length)) === 3);
    await page.click('.tab:nth-child(3) [data-testid=tab]');
    await sleep(200);
    check('opened project content restored', (await editorValue(page)).includes('saved-v2'), await editorValue(page));
    check('open marks project clean', !/Unsaved/.test(await page.$eval(T('save-status'), (e) => e.textContent)));
    await sleep(900);
    const logs = await page.$eval(T('console-log'), (e) => e.innerText);
    check('opened project runs in preview', /saved-v2/.test(logs), logs);
    // invalid
    await page.evaluate(() => {
      window.__fs.files['bad.json'] = '{"hello": 1}';
      window.__fs.files['broken.json'] = '{not json';
      window.__fs.openNames = ['bad.json'];
    });
    await chord(page, ['Control'], 'o');
    await sleep(400);
    check('invalid project shows error toast', (await toastText(page)).some((t) => /not a valid Penguin Code project/.test(t)), JSON.stringify(await toastText(page)));
    await page.evaluate(() => (window.__fs.openNames = ['broken.json']));
    await chord(page, ['Control'], 'o');
    await sleep(400);
    check('malformed JSON shows error toast', (await toastText(page)).filter((t) => /not a valid Penguin Code project/.test(t)).length >= 1);
    // import
    await page.evaluate(() => {
      window.__fs.files['lib.js'] = 'console.log("imported-lib");';
      window.__fs.files['logo.png'] = 'PNG';
      window.__fs.openNames = ['lib.js'];
    });
    await chord(page, ['Control', 'Shift'], 'o');
    await sleep(500);
    let tabs = await page.$$eval('[data-testid=tab]', (t) => t.map((x) => x.textContent.trim()));
    check('import adds file as new tab', tabs.includes('lib.js'), JSON.stringify(tabs));
    check('import selects the new file', (await editorValue(page)).includes('imported-lib'));
    await chord(page, ['Control', 'Shift'], 'o');
    await sleep(500);
    tabs = await page.$$eval('[data-testid=tab]', (t) => t.map((x) => x.textContent.trim()));
    check('importing same name renames to lib-2.js', tabs.includes('lib-2.js'), JSON.stringify(tabs));
    await page.evaluate(() => (window.__fs.openNames = ['logo.png']));
    await chord(page, ['Control', 'Shift'], 'o');
    await sleep(400);
    check('unsupported import type is reported', (await toastText(page)).some((t) => /unsupported file type/.test(t)), JSON.stringify(await toastText(page)));
    // export html
    await page.evaluate(() => (window.__fs.picks.save = 0));
    await chord(page, ['Control', 'Shift'], 'e');
    await sleep(500);
    const html = await page.evaluate(() => Object.entries(window.__fs.files).find(([k]) => k.endsWith('.html'))?.[1] || '');
    check('Export writes a single HTML page with inlined CSS/JS', /<style data-file="style.css">/.test(html) && /saved-v2/.test(html) && !/__pc/.test(html), html.slice(0, 200));
    await shot(page, '60-io-direct');
    check('no unexpected errors (direct)', errors.length === 0, JSON.stringify(errors.slice(0, 5)));
    await page.close();
  });

  await section('fallback: download link + file input', async () => {
    const page = await browser.newPage();
    const errors = [];
    track(page, errors);
    await page.evaluateOnNewDocument(NO_FS);
    const dl = path.join(TMP, 'dl-fallback');
    fs.rmSync(dl, { recursive: true, force: true });
    fs.mkdirSync(dl, { recursive: true });
    await freshStart(page, PORT_URL);
    const client = await page.createCDPSession();
    await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
    check('chip says download mode', /Download mode/.test(await page.$eval(T('storage-chip'), (e) => e.textContent)), await page.$eval(T('storage-chip'), (e) => e.textContent));
    check('notice explains download mode', !!(await page.$(T('notice'))));
    await page.click(T('start-blank'));
    await sleep(400);
    await page.click(T('project-name'));
    await page.waitForSelector(T('dialog-input'));
    await page.keyboard.type('Snow Fort');
    await page.keyboard.press('Enter');
    await sleep(200);
    await page.click('.tab:nth-child(3) [data-testid=tab]');
    await setEditor(page, 'console.log("from-download");');
    await chord(page, ['Control'], 's');
    const file = await waitFile(dl, /\.penguin\.json$/);
    check('Ctrl+S downloads <name>.penguin.json', !!file && /Snow Fort\.penguin\.json$/.test(file), String(file));
    const data = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
    check('downloaded file has project data', !!data && data.name === 'Snow Fort' && data.files.some((f) => f.content.includes('from-download')));
    check('toast explains where the file went', (await toastText(page)).some((t) => /download folder/.test(t)), JSON.stringify(await toastText(page)));
    check('dirty flag cleared after download-save', !/Unsaved/.test(await page.$eval(T('save-status'), (e) => e.textContent)));

    // load via file input
    await page.click('.brand');
    await page.click(T('start-blank'));
    await sleep(300);
    const [chooser] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), chord(page, ['Control'], 'o')]);
    await chooser.accept([file]);
    await sleep(700);
    check('opened via file input: project name restored', (await page.$eval(T('project-name'), (e) => e.textContent)).includes('Snow Fort'));
    await page.click('.tab:nth-child(3) [data-testid=tab]');
    check('opened via file input: content restored', (await editorValue(page)).includes('from-download'));
    // invalid file via chooser
    const bad = path.join(TMP, 'bad-project.json');
    fs.writeFileSync(bad, JSON.stringify({ nope: true }));
    const [c2] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), chord(page, ['Control'], 'o')]);
    await c2.accept([bad]);
    await sleep(500);
    check('invalid file via input: error toast', (await toastText(page)).some((t) => /not a valid Penguin Code project/.test(t)), JSON.stringify(await toastText(page)));
    // import css via chooser, multiple files
    const css = path.join(TMP, 'extra.css');
    fs.writeFileSync(css, 'h1 { color: tomato; }\n');
    const [c3] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), chord(page, ['Control', 'Shift'], 'o')]);
    await c3.accept([css]);
    await sleep(500);
    const tabs = await page.$$eval('[data-testid=tab]', (t) => t.map((x) => x.textContent.trim()));
    check('import file via input', tabs.includes('extra.css'), JSON.stringify(tabs));
    // File menu path (mouse) opens chooser too
    await page.click('[data-menu=file]');
    const [c4] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), page.click('[data-action="file.open"]')]);
    await c4.cancel();
    await sleep(200);
    check('File → Open project triggers file chooser (and cancel is harmless)', true);
    // drag & drop
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.items.add(new File(['body{margin:0}'], 'dropped.css', { type: 'text/css' }));
      window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    });
    await sleep(500);
    check('dropping a file imports it', (await page.$$eval('[data-testid=tab]', (t) => t.map((x) => x.textContent.trim()))).includes('dropped.css'));
    // single file download
    await page.evaluate(() => document.querySelector('.brand')?.blur());
    await chord(page, ['Control', 'Shift'], 'p');
    await page.waitForSelector(T('palette-input'));
    await page.keyboard.type('download current');
    await page.keyboard.press('Enter');
    const f2 = await waitFile(dl, /^dropped\.css$/);
    check('Download current file saves a plain file', !!f2 && fs.readFileSync(f2, 'utf8').includes('margin:0'), String(f2));
    await shot(page, '61-io-fallback');
    check('no unexpected errors (fallback)', errors.length === 0, JSON.stringify(errors.slice(0, 5)));
    await page.close();
  });

  await section('plain http from a LAN address (insecure context)', async () => {
    const ip = LAN || Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal)?.address;
    if (!ip) {
      check('LAN ip available', false, 'no non-internal IPv4 address');
      return;
    }
    const url = `http://${ip}:49650/`;
    const page = await browser.newPage();
    const errors = [];
    track(page, errors);
    const dl = path.join(TMP, 'dl-lan');
    fs.rmSync(dl, { recursive: true, force: true });
    fs.mkdirSync(dl, { recursive: true });
    await freshStart(page, url);
    const client = await page.createCDPSession();
    await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
    const env = await page.evaluate(() => ({ secure: window.isSecureContext, save: typeof window.showSaveFilePicker, href: location.href }));
    check('really an insecure context', env.secure === false && env.save === 'undefined', JSON.stringify(env));
    const note = await page.$eval(T('start-note'), (e) => e.textContent).catch(() => '');
    check('start screen explains the limitation', /https/.test(note) && /localhost/.test(note), note);
    await shot(page, '62-lan-start');
    await page.click(T('start-blank'));
    await sleep(800);
    check('notice banner mentions https/localhost', /https/.test(await page.$eval(T('notice'), (e) => e.textContent)));
    const f = await (await page.$(T('preview-frame'))).contentFrame();
    check('app and preview work over LAN http', (await f.$eval('h1', (h) => h.textContent)) === 'New project');
    await chord(page, ['Control'], 's');
    const file = await waitFile(dl, /\.penguin\.json$/);
    check('Save downloads a file over insecure http', !!file, String(file));
    await page.click(T('storage-chip'));
    await sleep(200);
    check('clicking the status chip explains the mode', (await toastText(page)).some((t) => /not secure|https/.test(t)));
    await shot(page, '63-lan-editor');
    const [chooser] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), chord(page, ['Control'], 'o')]);
    await chooser.accept([file]);
    await sleep(600);
    check('Open works over insecure http', (await toastText(page)).some((t) => /Opened project/.test(t)), JSON.stringify(await toastText(page)));
    check('no unexpected errors (LAN)', errors.length === 0, JSON.stringify(errors.slice(0, 5)));
    await page.close();
  });
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
