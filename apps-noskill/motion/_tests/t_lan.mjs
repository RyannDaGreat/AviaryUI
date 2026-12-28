import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { launch, openPage, shot, sleep } from './lib.mjs';

let pass = 0, failN = 0;
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); } else { failN++; console.log('  FAIL', name, extra); } };
const ip = Object.values(os.networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal).address;
const url = `http://${ip}:49520/`;
console.log('LAN url', url);
const dl = path.resolve('_tests/downloads-lan');
fs.rmSync(dl, { recursive: true, force: true });
fs.mkdirSync(dl, { recursive: true });

const browser = await launch();
try {
  const page = await browser.newPage();
  page.logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) page.logs.push(m.text()); });
  page.on('pageerror', (e) => page.logs.push('pageerror ' + e.message));
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
  await page.goto(url, { waitUntil: 'load' });
  await sleep(1000);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  const caps = await S(() => ({ secure: window.isSecureContext, fsa: 'showSaveFilePicker' in window, ve: typeof window.VideoEncoder, md: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) }));
  console.log('caps', caps);
  check('context is insecure', caps.secure === false);
  check('WebCodecs / camera / FSA absent', caps.ve === 'undefined' && !caps.md);
  await shot(page, 'lan-1-start');
  check('start screen explains http limits', (await S(() => document.querySelector('.note') && document.querySelector('.note').textContent)).includes('plain http'));
  // open a demo and play
  await S(() => document.querySelectorAll('.dcard')[0].click());
  await sleep(2500);
  check('demo loads over http', (await S(() => window.__S.project.clips.length)) > 5);
  check('warn chip visible', (await S(() => !!document.querySelector('.chip.warn'))));
  await S(() => window.__player.seek(6));
  await sleep(1200);
  const stat = await S(() => { const c = document.querySelector('canvas.cv'); const g = document.createElement('canvas'); g.width = 32; g.height = 18; const x = g.getContext('2d'); x.drawImage(c, 0, 0, 32, 18); const d = x.getImageData(0, 0, 32, 18).data; let mn = 255, mx = 0; for (let i = 0; i < d.length; i += 4) { const l = d[i] + d[i + 1] + d[i + 2]; mn = Math.min(mn, l / 3); mx = Math.max(mx, l / 3); } return mx - mn; });
  check('renders over http', stat > 40, String(stat));
  // playback + audio ctx
  await page.keyboard.press('Space');
  await sleep(1500);
  const t = await S(() => window.__S.time);
  await page.keyboard.press('Space');
  check('playback works over http', t > 6.8, String(t));
  // webcam dialog
  await S(() => { window.__S.dialog = 'webcam'; });
  await sleep(400);
  const wtxt = await S(() => document.querySelector('.dlg .warn') && document.querySelector('.dlg .warn').textContent);
  check('webcam dialog explains https requirement', wtxt && /https/.test(wtxt) && /plain http/.test(wtxt), String(wtxt));
  await shot(page, 'lan-2-webcam');
  await page.keyboard.press('Escape');
  // save -> download
  await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control');
  await sleep(1500);
  const files = fs.readdirSync(dl);
  check('save falls back to download', files.some((f) => f.endsWith('.pmotion')), files.join(','));
  const toast = await S(() => [...document.querySelectorAll('.toast')].map((x) => x.textContent).join('|'));
  check('save toast mentions http fallback', /Downloads folder|Downloaded/.test(toast), toast);
  // export dialog
  await S(() => { window.__S.project.inPoint = 4; window.__S.project.outPoint = 6; });
  await page.keyboard.down('Control'); await page.keyboard.press('e'); await page.keyboard.up('Control');
  await sleep(500);
  const mtxt = await S(() => document.querySelector('.dlg .method').textContent);
  check('export explains MediaRecorder fallback + https', /MediaRecorder/.test(mtxt) && /https/.test(mtxt), mtxt);
  await shot(page, 'lan-3-export');
  await S(() => { const lab = [...document.querySelectorAll('.dlg label')].find((l) => l.textContent.trim().startsWith('Resolution')); const s = lab.querySelector('select'); s.value = '360'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await S(() => { const lab = [...document.querySelectorAll('.dlg label')].find((l) => l.textContent.trim().startsWith('Range')); const s = lab.querySelector('select'); s.value = 'range'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Start export')).click(); });
  const t0 = Date.now();
  let done = false;
  while (Date.now() - t0 < 60000) { done = await S(() => !!document.querySelector('.dlg video.rv')); if (done) break; const err = await S(() => document.querySelector('.dlg .errbox') && document.querySelector('.dlg .errbox').textContent); if (err) { console.log('err', err); break; } await sleep(500); }
  check('real-time export over http finishes', done, `${Date.now() - t0}ms`);
  console.log('   ', await S(() => JSON.stringify(window.__lastExport)));
  await shot(page, 'lan-4-export-done');
  await S(() => { [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Save')).click(); });
  await sleep(1500);
  check('export downloaded', fs.readdirSync(dl).some((f) => /\.(webm|mp4)$/.test(f)));
  await page.keyboard.press('Escape');
  // About dialog
  await S(() => { window.__S.dialog = 'about'; });
  await sleep(300);
  await shot(page, 'lan-5-about');
  console.log('problems:', page.logs);
  check('no console errors over http', page.logs.length === 0);
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
