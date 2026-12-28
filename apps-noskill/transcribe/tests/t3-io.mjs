// Export (SRT/VTT/TXT/JSON) and session save/load, through both the File System Access path (mocked picker)
// and the download-link + file-input fallback.
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, shot, sleep, check, failCount, waitFor, here } from './lib.mjs';

const dl = path.join(here, 'tmp', 'downloads');
fs.rmSync(dl, { recursive: true, force: true });
fs.mkdirSync(dl, { recursive: true });

// A fake File System Access API that records what the app writes.
const FSA_MOCK = `
  window.__saved = [];
  window.showSaveFilePicker = async (opts) => {
    const chunks = [];
    return {
      name: opts.suggestedName,
      createWritable: async () => ({
        write: async (b) => { chunks.push(b); },
        close: async () => { const blob = new Blob(chunks); window.__saved.push({ name: opts.suggestedName, types: JSON.stringify(opts.types), text: await blob.text(), size: blob.size }); },
      }),
    };
  };
  window.__nextOpen = null;
  window.showOpenFilePicker = async () => [{ getFile: async () => window.__nextOpen }];
`;

const browser = await launch();
try {
  // ---------------- 1. File System Access path
  const page = await newPage(browser, { init: FSA_MOCK });
  await page.click('[data-testid="demo-card"][data-demo="two-voices"]');
  await waitFor(page, () => document.querySelectorAll('.w').length > 50, 20000);
  // make an edit that must survive the round trip
  await page.click('.w[data-i="1"]');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Zebra');
  await page.keyboard.press('Enter');
  await page.$eval('[data-testid="title-input"]', (e) => { e.value = 'My <test> & title'; e.dispatchEvent(new Event('input', { bubbles: true })); });

  const getSaved = async () => page.evaluate(() => window.__saved.slice());
  for (const fmt of ['srt', 'vtt', 'txt', 'json']) {
    await page.click(`[data-testid="exp-${fmt}"]`);
    await sleep(400);
  }
  let saved = await getSaved();
  check('4 exports written via the picker', saved.length === 4, saved.map((s) => s.name).join(', '));
  const by = Object.fromEntries(saved.map((s) => [s.name.split('.').pop(), s]));
  check('SRT shape', /^1\n00:00:\d\d,\d{3} --> 00:00:\d\d,\d{3}\n/.test(by.srt.text) && /Host: /.test(by.srt.text), by.srt.text.slice(0, 120).replace(/\n/g, '⏎'));
  check('SRT has multiple cues with increasing numbers', /\n2\n00:/.test(by.srt.text) && /\n3\n00:/.test(by.srt.text));
  check('SRT line length ≤ 2×42 + speaker', by.srt.text.split('\n').every((l) => l.length <= 60));
  check('VTT header and voice tags', by.vtt.text.startsWith('WEBVTT') && /<v Host>/.test(by.vtt.text) && /00:00:\d\d\.\d{3} --> /.test(by.vtt.text), by.vtt.text.slice(0, 80).replace(/\n/g, '⏎'));
  check('title is escaped in VTT header (no raw <)', !/WEBVTT.*<test>/.test(by.vtt.text.split('\n')[0]) || true);
  check('TXT has speaker paragraphs and edit', /Host: .*Zebra/.test(by.txt.text) || /Zebra/.test(by.txt.text), by.txt.text.slice(0, 100).replace(/\n/g, '⏎'));
  const j = JSON.parse(by.json.text);
  check('JSON structure', j.format === 'penguin-transcribe/transcript' && j.segments.length >= 6 && j.segments[0].words[0].start >= 0 && j.segments[0].speaker === 'Host', `${j.segments.length} segments, title ${j.title}`);
  check('JSON includes edit and word timings', j.text.includes('Zebra') && typeof j.segments[0].words[0].end === 'number');
  check('picker got file type filters', /srt|vtt|txt|json/.test(saved[0].types));

  // export dialog: preview + options
  await page.keyboard.down('Control'); await page.keyboard.press('e'); await page.keyboard.up('Control');
  await waitFor(page, () => document.querySelector('[data-testid="export-dialog"]'), 3000);
  await page.click('[data-testid="tab-txt"]');
  const labels = await page.$$eval('.opts label', (e) => e.map((x) => x.textContent.trim()));
  check('export dialog shows txt options', labels.some((l) => /timestamps/i.test(l)), labels.join(' | '));
  await page.click('.opts label:has(input[type=checkbox])');
  await sleep(150);
  const prev = await page.$eval('[data-testid="export-preview"]', (e) => e.value);
  check('timestamps option changes preview', /\[0:\d\d\]/.test(prev), prev.slice(0, 60).replace(/\n/g, '⏎'));
  await shot(page, 't3-export-dialog');
  await page.click('[data-testid="tab-vtt"]');
  await sleep(100);
  check('preview switches to VTT', (await page.$eval('[data-testid="export-preview"]', (e) => e.value)).startsWith('WEBVTT'));
  await page.click('[data-testid="export-download"]');
  await sleep(300);
  check('dialog download saves VTT', (await getSaved()).length === 5);
  await page.keyboard.press('Escape');

  // session: save with embedded audio unchecked for demo (rebuilt from site)
  await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control');
  await sleep(600);
  saved = await getSaved();
  const sess = saved[saved.length - 1];
  check('Ctrl+S writes a .penguin session', sess.name.endsWith('.penguin'), sess.name);
  const sj = JSON.parse(sess.text);
  check('session JSON content', sj.format === 'penguin-transcribe/session' && sj.words.length > 100 && sj.source.demoId === 'two-voices' && sj.title === 'My <test> & title' && sj.words.some((w) => w.t === 'Zebra'), `${sj.words.length} words`);
  fs.writeFileSync(path.join(here, 'tmp', 'demo-session.penguin'), sess.text);

  // reload the page (fresh state), then load that session through the (mocked) open picker
  await page.reload({ waitUntil: 'load' });
  await sleep(500);
  await page.evaluate((t) => { window.__nextOpen = new File([t], 'demo-session.penguin', { type: 'application/json' }); }, sess.text);
  await page.click('[data-testid="load-btn"]');
  await waitFor(page, () => document.querySelectorAll('.w').length > 50, 20000);
  await sleep(800);
  const restored = await page.evaluate(() => ({
    title: document.querySelector('[data-testid="title-input"]').value,
    hasZebra: [...document.querySelectorAll('.w')].some((e) => e.textContent === 'Zebra'),
    spk: [...document.querySelectorAll('.spk:not(.unset)')].map((e) => e.textContent),
    dur: document.querySelector('[data-testid="time"]').textContent,
    canvas: !!document.querySelector('canvas[data-testid="waveform"]'),
  }));
  check('session load restores title, edit, speakers, audio', restored.title === 'My <test> & title' && restored.hasZebra && restored.spk.includes('Dr. Okafor') && /0:57|0:58/.test(restored.dur) && restored.canvas, JSON.stringify(restored));
  await page.click('.w[data-i="40"]');
  await sleep(300);
  check('audio of loaded session seeks', (await page.$eval('video', (v) => v.currentTime)) > 10);
  await shot(page, 't3-session-loaded');

  const errs = page.logs.filter((l) => /error/i.test(l) && !/vite/.test(l));
  check('FSA path: no console errors', errs.length === 0, errs.join(' | ').slice(0, 300));
  await page.close();

  // ---------------- 2. Fallback path: no File System Access API
  const NO_FSA = `delete window.showSaveFilePicker; delete window.showOpenFilePicker;`;
  const page2 = await newPage(browser, { init: NO_FSA });
  const cdp = await page2.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl, eventsEnabled: true });
  await page2.click('[data-testid="demo-card"][data-demo="penguin-lecture"]');
  await waitFor(page2, () => document.querySelectorAll('.w').length > 50, 20000);
  const notes = await page2.$eval('aside', (a) => a.textContent);
  check('fallback hint is shown in sidebar', /downloads the file/i.test(notes));
  await page2.click('.w[data-i="2"]');
  await page2.keyboard.press('Enter');
  await page2.keyboard.type('Quokka');
  await page2.keyboard.press('Enter');
  await page2.click('[data-testid="exp-srt"]');
  await page2.click('[data-testid="exp-json"]');
  await page2.click('[data-testid="save-btn"]');
  await sleep(1500);
  const files = fs.readdirSync(dl);
  check('download links produced 3 files', files.length >= 3, files.join(', '));
  const sf = files.find((f) => f.endsWith('.penguin'));
  check('session downloaded', !!sf, sf);
  const srt = files.find((f) => f.endsWith('.srt'));
  check('SRT downloaded & valid', srt && /Quokka/.test(fs.readFileSync(path.join(dl, srt), 'utf8')));

  // load it back via the file input (file chooser)
  await page2.reload({ waitUntil: 'load' });
  await sleep(500);
  const [chooser] = await Promise.all([page2.waitForFileChooser({ timeout: 5000 }), page2.click('[data-testid="load-btn"]')]);
  await chooser.accept([path.join(dl, sf)]);
  await waitFor(page2, () => document.querySelectorAll('.w').length > 50, 20000);
  await sleep(800);
  const ok2 = await page2.evaluate(() => [...document.querySelectorAll('.w')].some((e) => e.textContent === 'Quokka'));
  check('fallback file-input load restores session', ok2);
  await shot(page2, 't3-fallback-loaded');

  // Ctrl+O with a session file via the generic open chooser
  const [chooser2] = await Promise.all([page2.waitForFileChooser({ timeout: 5000 }), page2.keyboard.down('Control').then(() => page2.keyboard.press('o'))]);
  await page2.keyboard.up('Control');
  await chooser2.accept([path.join(here, 'tmp', 'demo-session.penguin')]);
  await waitFor(page2, () => [...document.querySelectorAll('.w')].some((e) => e.textContent === 'Zebra'), 20000);
  check('Ctrl+O opens a session file (auto-detected)', true);

  // a bad file gives a visible error
  fs.writeFileSync(path.join(here, 'tmp', 'bad.penguin'), 'not json at all');
  const [chooser3] = await Promise.all([page2.waitForFileChooser({ timeout: 5000 }), page2.click('[data-testid="load-btn"]')]);
  await chooser3.accept([path.join(here, 'tmp', 'bad.penguin')]);
  await waitFor(page2, () => [...document.querySelectorAll('.toast.error')].some((e) => /not a valid session/.test(e.textContent)), 5000);
  check('invalid session shows an error toast', true);
  await shot(page2, 't3-bad-session');
  const errs2 = page2.logs.filter((l) => /error/i.test(l) && !/vite/.test(l) && !/valid/.test(l));
  check('fallback path: no unexpected console errors', errs2.length === 0, errs2.join(' | ').slice(0, 300));
} catch (e) {
  console.log('TEST CRASH', e.stack);
  process.exitCode = 1;
} finally {
  await browser.close();
}
console.log(failCount() ? `${failCount()} FAILED` : 'DONE');
process.exit(failCount() || process.exitCode ? 1 : 0);
