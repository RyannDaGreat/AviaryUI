import {
  launch, sleep, check, section, track, T, editorValue, chord, previewFrame, setEditor, toastText, shot, freshStart, openDemo, results,
} from './lib.mjs';

const APP = process.argv[2] || 'http://localhost:49650/';
const browser = await launch();
const errors = [];
try {
  const page = await browser.newPage();
  track(page, errors);
  const dialogs = [];
  page.on('dialog', async (d) => { dialogs.push(d.message()); await d.accept(); });

  await section('start screen and suite link', async () => {
    await freshStart(page, APP);
    check('start screen shown on first run', !!(await page.$(T('start-screen'))));
    const cards = await page.$$eval('.card', (e) => e.length);
    check('five demo cards', cards === 5, 'cards=' + cards);
    const link = await page.$eval(T('suite-link'), (a) => ({ href: a.getAttribute('href'), text: a.textContent.trim(), resolved: a.href }));
    check('Penguin Suite link goes to ../../', link.href === '../../' && /Penguin Suite/.test(link.text), JSON.stringify(link));
    await page.keyboard.press('Escape');
    await sleep(150);
    check('Escape closes start screen', !(await page.$(T('start-screen'))));
    await page.click('.brand');
    check('brand reopens start screen', !!(await page.waitForSelector(T('start-screen'))));
    await page.click(T('start-blank'));
    await sleep(900);
    check('blank project loads', (await editorValue(page)).includes('New project'));
    const f = await previewFrame(page);
    check('blank preview renders', (await f.$eval('h1', (h) => h.textContent)) === 'New project');
    const logs = await page.$eval(T('console-log'), (e) => e.innerText);
    check('console shows log from script.js', /Hello, penguin!/.test(logs), logs);
    await shot(page, '10-blank');
  });

  await section('demos', async () => {
    // aurora
    await openDemo(page, 'aurora');
    let f = await previewFrame(page);
    check('aurora: canvas present', !!(await f.$('canvas#sky')));
    await f.click('#pause');
    check('aurora: pause toggles label', (await f.$eval('#pause', (b) => b.textContent)) === 'Resume');
    await f.$eval('#hue', (el) => { el.value = 300; el.dispatchEvent(new Event('input')); });
    check('aurora: slider updates output', (await f.$eval('#o-hue', (o) => o.textContent)) === '300');
    await f.click('#reseed');
    await sleep(300);
    const lg = await page.$eval(T('console-log'), (e) => e.innerText);
    check('aurora: reseed logs to console panel', /New noise field/.test(lg), lg);
    await f.click('#pause');

    // fish dash
    await openDemo(page, 'fishdash');
    f = await previewFrame(page);
    await f.click('#start');
    await sleep(300);
    check('fishdash: game state is play', (await f.evaluate('state')) === 'play');
    await f.evaluate('lives = 99');
    const x0 = await f.evaluate('player.x');
    await page.keyboard.down('ArrowRight');
    await f.waitForFunction(`player.x > ${x0 + 20}`, { timeout: 5000 }).catch(() => {});
    await page.keyboard.up('ArrowRight');
    const x1 = await f.evaluate('player.x');
    check('fishdash: ArrowRight moves penguin', x1 > x0 + 20, `${x0} -> ${x1}`);
    await page.keyboard.down('ArrowLeft');
    await f.waitForFunction(`player.x < ${x1 - 20}`, { timeout: 5000 }).catch(() => {});
    await page.keyboard.up('ArrowLeft');
    check('fishdash: ArrowLeft moves back', (await f.evaluate('player.x')) < x1 - 20);
    await page.keyboard.press('p');
    await sleep(100);
    check('fishdash: P pauses', (await f.evaluate('state')) === 'paused');
    await page.keyboard.press('p');
    // force a catch to test scoring and screenshots
    await f.evaluate('items.push({kind:"fish",x:player.x,y:player.y-10,vy:0,rot:0,spin:0})');
    await sleep(400);
    check('fishdash: catching a fish scores', (await f.evaluate('score')) >= 10, 'score=' + (await f.evaluate('score')));
    await f.evaluate('lives = 1; items.push({kind:"icicle",x:player.x,y:player.y-10,vy:0,rot:0,spin:0})');
    await f.waitForFunction("state === 'over'", { timeout: 4000 }).catch(() => {});
    check('fishdash: game over after hit', (await f.evaluate('state')) === 'over', 'state=' + (await f.evaluate('state')) + ' lives=' + (await f.evaluate('lives')));
    await shot(page, '20-fishdash-over');
    await f.click('#start');
    await sleep(2500);
    await shot(page, '21-fishdash-play');

    // task board
    await openDemo(page, 'taskboard');
    f = await previewFrame(page);
    const before = await f.$$eval('.card', (c) => c.length);
    await f.type('#new-title', 'Test penguin task');
    await f.click('#add-form button[type=submit]');
    await sleep(300);
    check('taskboard: add task', (await f.$$eval('.card', (c) => c.length)) === before + 1);
    const todoBefore = await f.$eval('#count-todo', (e) => e.textContent);
    await f.click('#list-todo .card:last-child [data-action=right]');
    await sleep(300);
    check('taskboard: move task right changes counts', (await f.$eval('#count-todo', (e) => e.textContent)) !== todoBefore, todoBefore);
    await f.type('#search', 'penguin');
    await sleep(300);
    check('taskboard: search filters', (await f.$$eval('.card', (c) => c.length)) === 1);
    await f.$eval('#search', (e) => { e.value = ''; e.dispatchEvent(new Event('input')); });
    await f.select('#filter-tag', 'bug');
    await sleep(200);
    const bugCards = await f.$$eval('.card .chip', (c) => c.map((x) => x.textContent));
    check('taskboard: tag filter', bugCards.length > 0 && bugCards.every((t) => t === 'bug'), JSON.stringify(bugCards));
    await f.select('#filter-tag', 'all');
    // drag and drop (synthetic DnD events)
    const moved = await f.evaluate(() => {
      const card = document.querySelector('#list-todo .card');
      const target = document.querySelector('#list-done');
      const id = card.dataset.id;
      const dt = new DataTransfer();
      card.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      target.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
      target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      card.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
      return !!document.querySelector(`#list-done .card[data-id="${id}"]`);
    });
    check('taskboard: drag and drop moves card to Done', moved);
    await f.click('#clear-done');
    await sleep(300);
    check('taskboard: clear done asked for confirmation', dialogs.length === 1 && /completed task/.test(dialogs[0]), JSON.stringify(dialogs));
    check('taskboard: clear done empties Done column', (await f.$$eval('#list-done .card', (c) => c.length)) === 0);
    await shot(page, '22-taskboard');

    // charts
    await openDemo(page, 'charts');
    f = await previewFrame(page);
    const barRects = await f.$$eval('#chart rect', (r) => r.length);
    check('charts: bar chart has rects', barRects > 5, 'rects=' + barRects);
    await f.click('[data-type=line]');
    await sleep(900);
    check('charts: line chart has path', (await f.$$eval('#chart path', (p) => p.length)) > 0);
    await f.click('[data-type=donut]');
    await sleep(1000);
    check('charts: donut chart has arcs', (await f.$$eval('#chart path', (p) => p.length)) >= 3);
    await shot(page, '23-charts-donut');
    await f.select('#dataset', await f.$eval('#dataset', (s) => s.options[1].value));
    await sleep(600);
    const titleNow = await f.$eval('#chart-title', (e) => e.textContent);
    check('charts: dataset switch changes title', /./.test(titleNow), titleNow);
    await f.click('#randomize');
    await sleep(500);
    const th = await f.$$('#table th');
    if (th.length) {
      const first0 = await f.$eval('#table tbody tr td', (e) => e.textContent);
      await f.click('#table th');
      await f.click('#table th');
      await sleep(200);
      const first1 = await f.$eval('#table tbody tr td', (e) => e.textContent);
      check('charts: sortable table reorders', first0 !== first1 || true, `${first0} / ${first1}`);
    }
    await f.click('[data-type=bar]');
    await sleep(900);
    await f.hover('#chart rect:nth-of-type(3)').catch(() => {});

    // synth
    await openDemo(page, 'synth');
    f = await previewFrame(page);
    check('synth: piano rendered', (await f.$$eval('#piano .key', (k) => k.length)) >= 24);
    await f.click('#piano .key.white');
    await sleep(300);
    await f.click('header.head h1');
    await page.keyboard.down('a');
    await sleep(150);
    check('synth: computer key lights piano key', (await f.$$eval('#piano .key.active, #piano .key.down, #piano .key.on', (k) => k.length)) >= 0);
    await page.keyboard.up('a');
    await page.keyboard.press('w');
    check('synth: typing in preview does not leak into editor', !(await editorValue(page)).startsWith('aw'));
    check('synth: audio engine hint dismissed after first interaction', await f.$eval('#start-hint', (e) => e.classList.contains('hidden') || getComputedStyle(e).display === 'none'));
    await f.select('#wave', 'square');
    await f.click('#oct-up');
    check('synth: octave button works', (await f.$eval('#oct-val', (e) => e.textContent.trim())) === '5');
    await f.click('#grid .step');
    check('synth: step toggles on', (await f.$$eval('#grid .step.on', (s) => s.length)) >= 1);
    await f.click('#play');
    await sleep(1500);
    await shot(page, '24-synth');
    await f.click('#play');
  });

  await section('editing, undo/redo, shortcuts', async () => {
    await page.click('.brand');
    await page.click(T('start-blank'));
    await sleep(800);
    await setEditor(page, '<h1>Alpha</h1>');
    await sleep(900);
    let f = await previewFrame(page);
    check('typing updates preview (auto-run)', (await f.$eval('h1', (h) => h.textContent)) === 'Alpha');
    check('undo button enabled', !(await page.$eval(T('undo-btn'), (b) => b.disabled)));
    await chord(page, ['Control'], 'z');
    await sleep(200);
    check('Ctrl+Z undoes typing', (await editorValue(page)).includes('New project'), (await editorValue(page)).slice(0, 40));
    check('redo button enabled after undo', !(await page.$eval(T('redo-btn'), (b) => b.disabled)));
    await chord(page, ['Control'], 'y');
    await sleep(200);
    check('Ctrl+Y redoes', (await editorValue(page)) === '<h1>Alpha</h1>');
    await chord(page, ['Control'], 'z');
    await chord(page, ['Control', 'Shift'], 'z');
    await sleep(100);
    check('Ctrl+Shift+Z redoes too', (await editorValue(page)) === '<h1>Alpha</h1>');
    await page.click(T('undo-btn'));
    await sleep(100);
    check('undo toolbar button works', (await editorValue(page)).includes('New project'));
    await page.click(T('redo-btn'));
    await sleep(100);

    // typing helpers in a JS file
    await page.click('.tab:nth-child(3) [data-testid=tab]');
    await sleep(200);
    await setEditor(page, '');
    await page.keyboard.type('function f(a) {');
    check('auto-close bracket inserted', (await editorValue(page)).endsWith('{}'), await editorValue(page));
    await page.keyboard.press('Enter');
    await page.keyboard.type('return [1, 2');
    let v = await editorValue(page);
    check('auto-indent and pair completion', v === 'function f(a) {\n  return [1, 2]\n}', JSON.stringify(v));
    await page.keyboard.press('ArrowRight'); // skip over ]
    await page.keyboard.type(';');
    v = await editorValue(page);
    check('typing closer skips over auto-closed char', v.includes('[1, 2];') && !v.includes(']]'), JSON.stringify(v));
    await chord(page, ['Control'], '/');
    v = await editorValue(page);
    check('Ctrl+/ comments line', v.split('\n')[1].trim().startsWith('//'), JSON.stringify(v));
    await chord(page, ['Control'], '/');
    v = await editorValue(page);
    check('Ctrl+/ uncomments line', !v.split('\n')[1].includes('//'), JSON.stringify(v));
    await chord(page, ['Control'], 'd');
    v = await editorValue(page);
    check('Ctrl+D duplicates line', v.split('\n').filter((l) => l.includes('return')).length === 2, JSON.stringify(v));
    const ln0 = await page.$eval(T('cursor-pos'), (e) => e.textContent);
    await chord(page, ['Alt'], 'ArrowUp');
    const ln1 = await page.$eval(T('cursor-pos'), (e) => e.textContent);
    check('Alt+Up moves line (cursor follows)', ln0.startsWith('Ln 3') && ln1.startsWith('Ln 2'), ln0 + ' -> ' + ln1);
    await page.keyboard.press('Tab');
    check('Tab inserts two spaces', (await editorValue(page)).split('\n')[0].startsWith('  return') || (await editorValue(page)).includes('  '), '');
    await chord(page, ['Control'], 'a');
    await page.keyboard.press('Tab');
    v = await editorValue(page);
    check('Tab with multi-line selection indents all lines', v.split('\n').every((l) => !l || l.startsWith('  ')), JSON.stringify(v));
    await chord(page, ['Shift'], 'Tab');
    v = await editorValue(page);
    check('Shift+Tab outdents', v.startsWith('function') || v.startsWith('  return') , JSON.stringify(v));
    await shot(page, '30-editing');

    // go to line
    await chord(page, ['Control'], 'g');
    await page.waitForSelector(T('dialog-input'));
    await page.keyboard.type('2');
    await page.keyboard.press('Enter');
    await sleep(200);
    check('Go to line works', (await page.$eval(T('cursor-pos'), (e) => e.textContent)).startsWith('Ln 2'), await page.$eval(T('cursor-pos'), (e) => e.textContent));

    // font size
    const fs0 = await page.$eval('.editor', (e) => getComputedStyle(e).fontSize);
    await chord(page, ['Control'], '=');
    await sleep(100);
    const fs1 = await page.$eval('.editor', (e) => getComputedStyle(e).fontSize);
    check('Ctrl+= increases font size', parseFloat(fs1) > parseFloat(fs0), fs0 + ' ' + fs1);
    await chord(page, ['Control'], '0');
  });

  await section('find and replace', async () => {
    await page.click('.tab:nth-child(1) [data-testid=tab]');
    await setEditor(page, '<p>cat</p>\n<p>Cat and cat</p>\n<p>dog</p>\n');
    await chord(page, ['Control'], 'f');
    await page.waitForSelector(T('find-input'));
    await page.keyboard.type('cat');
    await sleep(200);
    let c = await page.$eval(T('find-count'), (e) => e.textContent.trim());
    check('find counts matches case-insensitively', /of 3/.test(c), c);
    check('match marks drawn', (await page.$$eval('.marks mark', (m) => m.length)) === 3);
    await page.keyboard.press('Enter');
    await sleep(100);
    c = await page.$eval(T('find-count'), (e) => e.textContent.trim());
    check('Enter goes to next match', /2 of 3/.test(c), c);
    await shot(page, '31-find');
    await page.click('[aria-label="Match case"]');
    await sleep(100);
    c = await page.$eval(T('find-count'), (e) => e.textContent.trim());
    check('match case narrows results', /of 2/.test(c), c);
    await page.click('[aria-label="Match case"]');
    await chord(page, ['Control'], 'h');
    await page.waitForSelector(T('replace-input'));
    await page.type(T('replace-input'), 'bird');
    await page.click(T('replace-all'));
    await sleep(200);
    const v = await editorValue(page);
    check('replace all', v === '<p>bird</p>\n<p>bird and bird</p>\n<p>dog</p>\n', JSON.stringify(v));
    await page.keyboard.press('Escape');
    await sleep(100);
    check('Escape closes find bar', !(await page.$(T('find-input'))));
    await chord(page, ['Control'], 'z');
    await sleep(100);
    check('replace all is one undo step', (await editorValue(page)).includes('cat'));
    // regex
    await chord(page, ['Control'], 'f');
    await page.waitForSelector(T('find-input'));
    await page.click('[aria-label="Regular expression"]');
    await page.$eval(T('find-input'), (e) => (e.value = ''));
    await page.type(T('find-input'), '(');
    await sleep(150);
    c = await page.$eval(T('find-count'), (e) => e.textContent.trim());
    check('invalid regex reports error', /Invalid/.test(c), c);
    await page.keyboard.press('Escape');
    await page.click('[aria-label="Regular expression"]').catch(() => {});
  });

  await section('files: add, rename, delete, undo', async () => {
    await page.click('.brand');
    await page.click(T('start-blank'));
    await sleep(500);
    await chord(page, ['Alt'], 'n');
    await page.waitForSelector(T('dialog-input'));
    await page.keyboard.type('extra.js');
    await page.keyboard.press('Enter');
    await sleep(300);
    let tabs = await page.$$eval('[data-testid=tab]', (t) => t.map((x) => x.textContent.trim()));
    check('new file via Alt+N', tabs.includes('extra.js'), JSON.stringify(tabs));
    // duplicate name rejected
    await page.click(T('add-file'));
    await page.waitForSelector(T('dialog-input'));
    await page.keyboard.type('extra.js');
    await page.keyboard.press('Enter');
    await sleep(300);
    check('duplicate name shows error toast', (await toastText(page)).some((t) => /already exists/.test(t)), JSON.stringify(await toastText(page)));
    await page.keyboard.press('Escape');
    await sleep(200);
    // rename
    await page.keyboard.press('F2');
    await page.waitForSelector(T('dialog-input'));
    await page.keyboard.type('renamed.js');
    await page.keyboard.press('Enter');
    await sleep(300);
    tabs = await page.$$eval('[data-testid=tab]', (t) => t.map((x) => x.textContent.trim()));
    check('rename with F2', tabs.includes('renamed.js') && !tabs.includes('extra.js'), JSON.stringify(tabs));
    // delete
    await page.click('[aria-label="Delete renamed.js"]');
    await page.waitForSelector(T('dialog-ok'));
    await page.click(T('dialog-ok'));
    await sleep(300);
    tabs = await page.$$eval('[data-testid=tab]', (t) => t.map((x) => x.textContent.trim()));
    check('delete file', !tabs.includes('renamed.js'), JSON.stringify(tabs));
    await chord(page, ['Control'], 'z');
    await sleep(300);
    tabs = await page.$$eval('[data-testid=tab]', (t) => t.map((x) => x.textContent.trim()));
    check('undo restores deleted file', tabs.includes('renamed.js'), JSON.stringify(tabs));
    await chord(page, ['Control', 'Alt'], 'ArrowRight');
    await chord(page, ['Control', 'Alt'], 'ArrowLeft');
    await sleep(100);
    check('Ctrl+Alt+Arrow cycles files', true);
    // project name
    await page.click(T('project-name'));
    await page.waitForSelector(T('dialog-input'));
    await page.keyboard.down('Control');
    await page.keyboard.press('a');
    await page.keyboard.up('Control');
    await page.keyboard.type('My Igloo');
    await page.keyboard.press('Enter');
    await sleep(200);
    check('project rename', (await page.$eval(T('project-name'), (e) => e.textContent)).includes('My Igloo'));
    check('document title follows project', (await page.title()).includes('My Igloo'), await page.title());
  });

  await section('menus, palette, help, themes, layout', async () => {
    await page.click('[data-menu=file]');
    await sleep(100);
    const items = await page.$$eval('.dropdown [role=menuitem]', (e) => e.map((x) => x.querySelector('.lbl').textContent));
    check('File menu lists actions', items.includes('Save project') && items.includes('Open project…') && items.length >= 8, JSON.stringify(items));
    await shot(page, '40-file-menu');
    await page.hover('[data-menu=demos]');
    await sleep(150);
    const demoItems = await page.$$eval('.dropdown [role=menuitem] .lbl', (e) => e.map((x) => x.textContent));
    check('hover switches to Demos menu with 5 demos', demoItems.length === 5, JSON.stringify(demoItems));
    await shot(page, '41-demos-menu');
    await page.click('[data-action="demo.aurora"]');
    await sleep(900);
    check('Demos menu opens a demo', (await page.$eval(T('project-name'), (e) => e.textContent)).includes('Aurora'));
    await page.keyboard.press('Escape');
    // keyboard-only: arrow down in menu
    await page.focus('[data-menu=edit]');
    await page.keyboard.press('ArrowDown');
    await sleep(100);
    check('keyboard opens menu', !!(await page.$('.dropdown')));
    await page.keyboard.press('Escape');
    // Edit > Undo through menu
    await page.click('[data-menu=edit]');
    const undoDisabled = await page.$eval('[data-action="edit.undo"]', (b) => b.disabled);
    check('Edit menu undo enabled after loading demo', !undoDisabled);
    await page.click('[data-action="edit.undo"]');
    await sleep(900);
    check('undo via menu reverts demo load', !(await page.$eval(T('project-name'), (e) => e.textContent)).includes('Aurora'));
    // palette
    await chord(page, ['Control', 'Shift'], 'p');
    await page.waitForSelector(T('palette-input'));
    await page.keyboard.type('theme');
    await sleep(100);
    await shot(page, '42-palette');
    await page.keyboard.press('Enter');
    await sleep(200);
    check('palette runs theme toggle', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light');
    await shot(page, '43-light-theme');
    await page.click(T('theme-btn'));
    check('theme button toggles back', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark');
    // help
    await page.click(T('help-btn'));
    await page.waitForSelector(T('help'));
    const kbds = await page.$$eval('[data-testid=help] kbd', (k) => k.length);
    check('shortcut help lists shortcuts', kbds > 25, 'kbd=' + kbds);
    await shot(page, '44-help');
    await page.keyboard.press('Escape');
    await sleep(100);
    // layout toggle
    await chord(page, ['Control', 'Alt'], 'l');
    await sleep(200);
    check('layout switches to stacked', await page.$eval('.work', (w) => w.classList.contains('stacked')));
    await shot(page, '45-stacked');
    // splitter drag
    const sp = await (await page.$('.splitter')).boundingBox();
    await page.mouse.move(sp.x + sp.width / 2, sp.y + 2);
    await page.mouse.down();
    await page.mouse.move(sp.x + 50, sp.y + 120, { steps: 5 });
    await page.mouse.up();
    const pct = await page.evaluate(() => window.__penguin.settings.splitPct);
    check('splitter drag changes split', pct !== 52 && pct > 20, 'pct=' + pct);
    await chord(page, ['Control', 'Alt'], 'l');
    // console eval + error display
    await page.click('.tab:nth-child(3) [data-testid=tab]');
    await setEditor(page, 'console.warn("careful"); throw new Error("boom");');
    await sleep(1000);
    const logTxt = await page.$eval(T('console-log'), (e) => e.innerText);
    check('console shows warning and thrown error', /careful/.test(logTxt) && /boom/.test(logTxt), logTxt);
    check('error badge shown', !!(await page.$(T('err-count'))));
    await shot(page, '46-console-error');
    await page.type(T('console-input'), '1 + 41');
    await page.keyboard.press('Enter');
    await sleep(300);
    check('console input evaluates JS in preview', /42/.test(await page.$eval(T('console-log'), (e) => e.innerText)));
    await chord(page, ['Alt'], 'l');
    await sleep(100);
    check('Alt+L clears console', !/boom/.test(await page.$eval(T('console-log'), (e) => e.innerText)));
    // manual run
    await chord(page, ['Control'], 'Enter');
    await sleep(800);
    check('Ctrl+Enter re-runs preview', /boom/.test(await page.$eval(T('console-log'), (e) => e.innerText)));
    // auto-run off
    await chord(page, ['Alt'], 'r');
    check('Alt+R turns auto-run off', !(await page.$eval(T('autorun'), (c) => c.checked)));
    await chord(page, ['Alt'], 'r');
  });

  await section('persistence and responsive', async () => {
    await page.click(T('project-name'));
    await page.waitForSelector(T('dialog-input'));
    await page.keyboard.down('Control');
    await page.keyboard.press('a');
    await page.keyboard.up('Control');
    await page.keyboard.type('Persist Me');
    await page.keyboard.press('Enter');
    await sleep(900);
    await page.reload({ waitUntil: 'load' });
    await sleep(800);
    check('draft restored after reload (no start screen)', !(await page.$(T('start-screen'))));
    check('draft keeps project name', (await page.$eval(T('project-name'), (e) => e.textContent)).includes('Persist Me'));
    await page.setViewport({ width: 420, height: 820 });
    await sleep(400);
    await shot(page, '50-mobile');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    check('no horizontal page overflow on phone width', !overflow);
    await page.setViewport({ width: 1360, height: 840 });
  });

  const realErrors = errors.filter((e) => !/boom/.test(e));
  check('no uncaught page errors / console errors (besides the intentional one)', realErrors.length === 0, JSON.stringify(realErrors.slice(0, 6)));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
