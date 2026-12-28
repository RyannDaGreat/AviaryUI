import { launch, openPage, shot, sleep, APP } from './lib.mjs';

let pass = 0, failN = 0;
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); } else { failN++; console.log('  FAIL', name, extra); } };

const browser = await launch();
try {
  const page = await browser.newPage();
  page.logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) page.logs.push(m.text()); });
  page.on('pageerror', (e) => page.logs.push('pageerror ' + e.message));
  await page.evaluateOnNewDocument(() => {
    window.__saved = [];
    window.showSaveFilePicker = async (opts) => ({
      name: opts.suggestedName, kind: 'file',
      createWritable: async () => { const chunks = []; return { write: async (b) => { chunks.push(b); }, close: async () => { window.__saved.push(new Blob(chunks)); window.__savedName = opts.suggestedName; } }; },
    });
    window.showOpenFilePicker = async () => [{ name: 'picked.pmotion', kind: 'file', getFile: async () => new File([window.__saved[window.__saved.length - 1]], 'picked.pmotion') }];
  });
  await page.goto(APP, { waitUntil: 'load' });
  await sleep(800);
  const S = (fn, ...a) => page.evaluate(fn, ...a);
  check('FSA mock active', await S(() => window.__S && 'showSaveFilePicker' in window));

  // --- open demo, modify, save via FSA, reload via FSA
  await S(() => document.querySelectorAll('.dcard')[4].click());
  await sleep(2000);
  await S(() => { const c = window.__S.project.clips.find((c) => c.type === 'title'); window.__S.selection = [c.id]; });
  await page.keyboard.press('Delete');
  await sleep(200);
  const n1 = await S(() => window.__S.project.clips.length);
  await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control');
  await sleep(800);
  check('FSA save wrote a blob', (await S(() => window.__saved.length)) === 1 && (await S(() => window.__saved[0].size)) > 1000);
  check('FSA filename', (await S(() => window.__savedName)).endsWith('.pmotion'));
  check('title bar shows file name', (await S(() => document.querySelector('.pname').textContent)).includes('.pmotion'));
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await sleep(200);
  check('undo delete', (await S(() => window.__S.project.clips.length)) === n1 + 1);
  await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control');
  await sleep(600);
  check('second save reuses handle (no picker)', (await S(() => window.__saved.length)) === 2);
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('S'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
  await sleep(600);
  check('save as asks picker again', (await S(() => window.__saved.length)) === 3);
  // new + open via picker
  await S(() => { window.confirm = () => true; [...document.querySelectorAll('.mbtn')].find((b) => b.textContent.trim() === 'File').click(); });
  await S(() => { [...document.querySelectorAll('.dd .mi')].find((b) => b.textContent.includes('New project')).click(); });
  await sleep(300);
  await page.keyboard.down('Control'); await page.keyboard.press('o'); await page.keyboard.up('Control');
  await sleep(1500);
  check('FSA open restored project', (await S(() => window.__S.project.clips.length)) === n1 + 1 && (await S(() => window.__S.project.name)).includes('Easing'));

  // --- synthetic HTML5 drag & drop from bin onto lane
  await S(() => { window.__S.leftTab = 'scenes'; });
  await sleep(300);
  const before = await S(() => window.__S.project.clips.length);
  await S(() => {
    const card = document.querySelectorAll('.card')[2];
    const dt = new DataTransfer();
    card.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    const lane = document.querySelector('.lane[data-track]');
    const r = lane.getBoundingClientRect();
    lane.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + 500, clientY: r.y + 10 }));
    lane.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + 500, clientY: r.y + 10 }));
  });
  await sleep(400);
  check('drag scene from bin to lane adds clip', (await S(() => window.__S.project.clips.length)) === before + 1);
  // drop an effect onto a clip
  await S(() => { window.__S.leftTab = 'fx'; });
  await sleep(200);
  await S(() => {
    const it = [...document.querySelectorAll('.item')].find((x) => x.textContent.includes('Gaussian Blur'));
    const dt = new DataTransfer();
    it.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    const clip = document.querySelector('[data-clip]');
    clip.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    clip.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  });
  await sleep(300);
  check('drop effect onto clip', await S(() => window.__S.project.clips.some((c) => c.fx.some((f) => f.type === 'blur'))));

  // --- file drop on timeline (OS files)
  await S(async () => {
    const lane = document.querySelectorAll('.lane[data-track]')[0];
    const resp = await fetch('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
    const blob = await resp.blob();
    const file = new File([blob], 'dot.png', { type: 'image/png' });
    const dt = new DataTransfer();
    dt.items.add(file);
    lane.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: 600, clientY: 700 }));
  });
  await sleep(1000);
  check('OS file drop imports', await S(() => window.__S.project.media.some((m) => m.name === 'dot.png')));

  // --- context menu on a clip
  const crect = await S(() => { const r = document.querySelector('[data-clip]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.click(crect.x, crect.y, { button: 'right' });
  await sleep(300);
  check('context menu opens', await S(() => !!document.querySelector('.ctx')));
  await shot(page, 'misc-1-ctx');
  await S(() => { [...document.querySelectorAll('.ctx .mi')].find((b) => b.textContent.includes('Duplicate')).click(); });
  await sleep(300);
  check('context menu duplicate works', (await S(() => window.__S.project.clips.length)) > before + 1);
  // track context menu: add video track
  const trk = await S(() => { const r = document.querySelector('.head').getBoundingClientRect(); return { x: r.x + 40, y: r.y + 10 }; });
  const tcount = await S(() => window.__S.project.tracks.length);
  await page.mouse.click(trk.x, trk.y, { button: 'right' });
  await sleep(200);
  await S(() => { [...document.querySelectorAll('.ctx .mi')].find((b) => b.textContent.includes('Add video track')).click(); });
  await sleep(200);
  check('track menu add track', (await S(() => window.__S.project.tracks.length)) === tcount + 1);

  // --- project settings
  await S(() => { window.__S.selection = []; });
  await sleep(200);
  await S(() => { const sel = [...document.querySelectorAll('.insp select')][0]; sel.value = '1920x1080'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(800);
  check('resolution change applies', (await S(() => window.__S.project.width)) === 1920);
  check('preview canvas resized', (await S(() => document.querySelector('canvas.cv').width)) === 1600 || (await S(() => document.querySelector('canvas.cv').width)) === 1920);
  await S(() => { window.__S.previewScale = 0.5; });
  await sleep(600);
  check('preview 1/2 res', (await S(() => document.querySelector('canvas.cv').width)) === 960, String(await S(() => document.querySelector('canvas.cv').width)));
  await S(() => window.__player.seek(5));
  await sleep(800);
  await shot(page, 'misc-2-1080p-half');
  // undo project setting
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await sleep(300);
  check('undo resolution', (await S(() => window.__S.project.width)) === 1280);

  // --- narrow viewport layout
  await page.setViewport({ width: 1100, height: 700 });
  await sleep(600);
  await shot(page, 'misc-3-narrow');
  await page.setViewport({ width: 1600, height: 950 });

  // --- speed change
  await S(() => { const c = window.__S.project.clips.find((c) => c.type === 'gen'); window.__S.selection = [c.id]; window.__S.rightTab = 'clip'; });
  await sleep(300);
  const d0 = await S(() => window.__S.project.clips.find((c) => c.id === window.__S.selection[0]).dur);
  await S(() => { const r = [...document.querySelectorAll('.insp input[type=range]')].find((x) => x.max === '4'); r.value = '2'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(300);
  const d1 = await S(() => window.__S.project.clips.find((c) => c.id === window.__S.selection[0]).dur);
  check('speed 2x halves duration', Math.abs(d1 - d0 / 2) < 0.02, `${d0} -> ${d1}`);

  console.log('problems:', page.logs);
  check('no console errors', page.logs.length === 0);
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
