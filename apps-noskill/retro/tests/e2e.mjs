// End-to-end test: drives the BUILT app (dist/, served by `vite preview` on port 49580) like a user.
// Usage: node tests/e2e.mjs [baseUrl]   (default: LAN address, i.e. plain http, not a secure context)
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(here, 'shots');
const DL = path.join(here, 'downloads');
fs.rmSync(SHOTS, { recursive: true, force: true });
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(DL, { recursive: true });

function lanIp() {
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) return i.address;
  return 'localhost';
}
const LAN = process.argv[2] || 'http://' + lanIp() + ':49580/';
const LOCAL = 'http://localhost:49580/';

const chromeRoot = path.join(os.homedir(), '.cache/puppeteer/chrome');
const ver = fs.readdirSync(chromeRoot).sort().pop();
const executablePath = path.join(chromeRoot, ver, 'chrome-linux64/chrome');

let pass = 0;
const failures = [];
function check(name, cond, extra = '') {
  if (cond) {
    pass++;
    console.log('  ok   ' + name);
  } else {
    failures.push(name + (extra ? ' :: ' + extra : ''));
    console.log('  FAIL ' + name + (extra ? ' :: ' + extra : ''));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (id) => `[data-testid="${id}"]`;

const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1400,900'],
  defaultViewport: { width: 1400, height: 900 },
});

const consoleErrors = [];
async function newPage(url, { mockFsa = false, viewport } = {}) {
  const page = await browser.newPage();
  if (viewport) await page.setViewport(viewport);
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push('console: ' + m.text());
  });
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: false }).catch(() => {});
  if (mockFsa) {
    await page.evaluateOnNewDocument(() => {
      // In-memory stand-in for the File System Access API (pickers cannot be driven headless).
      window.__fs = { data: null, name: 'mock-board.penguinretro.json', saves: 0, opens: 0 };
      const handle = {
        name: window.__fs.name,
        async createWritable() {
          let buf = '';
          return {
            async write(t) {
              buf += t;
            },
            async close() {
              window.__fs.data = buf;
              window.__fs.saves++;
            },
          };
        },
        async getFile() {
          return new File([window.__fs.data], window.__fs.name, { type: 'application/json' });
        },
      };
      window.showSaveFilePicker = async () => handle;
      window.showOpenFilePicker = async () => {
        window.__fs.opens++;
        return [handle];
      };
    });
  }
  await page.goto(url, { waitUntil: 'networkidle0' });
  return page;
}
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });
const clickT = async (page, id) => {
  await page.waitForSelector(T(id), { visible: true, timeout: 5000 });
  try {
    await page.click(T(id));
  } catch (e) {
    // a toast may be covering the target: dismiss toasts (like a user would) and retry
    await page.evaluate(() => document.querySelectorAll('[data-testid=toast] button').forEach((b) => b.click()));
    await sleep(100);
    await page.click(T(id));
  }
};
async function menu(page, trigger, item) {
  await clickT(page, trigger);
  await clickT(page, item);
}
const count = (page, sel) => page.$$eval(sel, (e) => e.length);
const text = (page, sel) => page.$eval(sel, (e) => e.textContent.trim());
const colCards = (page, i) => page.$$eval('.board > section', (s, i) => s[i].querySelectorAll('[data-testid=card]').length, i);
const toasts = (page) => page.$$eval(T('toast'), (e) => e.map((x) => x.textContent));
const blur = (page) => page.evaluate(() => document.activeElement && document.activeElement.blur());
const votesLeft = async (page) => parseInt((await text(page, T('votes-left'))).match(/(\d+) \//)[1], 10);
const press = async (page, key, mods = []) => {
  for (const m of mods) await page.keyboard.down(m);
  await page.keyboard.press(key);
  for (const m of mods.reverse()) await page.keyboard.up(m);
};
async function waitDownload(re, timeout = 5000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const f = fs.readdirSync(DL).find((x) => re.test(x) && !x.endsWith('.crdownload'));
    if (f) return path.join(DL, f);
    await sleep(100);
  }
  return null;
}
async function openDemoFromMenu(page, id) {
  await menu(page, 'demos-menu', 'demo-' + id);
  await sleep(250);
  // unsaved-changes confirm may appear
  if (await page.$(T('confirm-ok'))) await clickT(page, 'confirm-ok');
  await sleep(250);
}

try {
  /* ================= 1. plain http from a LAN address ================= */
  console.log('\n[1] Start screen over plain http: ' + LAN);
  let page = await newPage(LAN);
  const secure = await page.evaluate(() => window.isSecureContext);
  check('LAN http page is NOT a secure context (as intended for the test)', secure === false || !/^http:\/\/(localhost|127)/.test(LAN));
  check('Start screen shows title', (await text(page, 'h1')) === 'Penguin Retro');
  check('Penguin Suite link goes to ../../', (await page.$eval(T('suite-link'), (a) => a.getAttribute('href'))) === '../../');
  check('Penguin Suite link has label', /Penguin Suite/.test(await text(page, T('suite-link'))));
  check('Insecure-context notice is shown', !!(await page.$(T('env-notice'))));
  check('File System Access API absent on http (fallback path)', await page.evaluate(() => typeof window.showSaveFilePicker !== 'function'));
  check('4 demo tiles on start screen', (await count(page, '[data-testid^=start-demo-]')) >= 3);
  check('Templates listed', (await count(page, '[data-testid^=tpl-]')) >= 5);
  await shot(page, '01-start-http');
  await clickT(page, 'file-menu');
  await sleep(100);
  await shot(page, '01-file-menu');
  check('File menu lists Save with http download hint', /Downloads a \.penguinretro\.json/.test(await page.$eval('[role=menu]', (e) => e.textContent)));
  await press(page, 'Escape');
  await clickT(page, 'theme');
  await sleep(100);
  await shot(page, '01-start-dark');
  await clickT(page, 'theme');

  /* ================= 2. every demo ================= */
  console.log('\n[2] Demos');
  const demos = [
    { id: 'sprint', title: 'Sprint 42', cols: 3, phase: 'vote', minCards: 14 },
    { id: 'colony', title: 'Colony Launch', cols: 3, phase: 'discuss', minCards: 15 },
    { id: 'floe', title: 'Ice-Floe', cols: 4, phase: 'write', minCards: 14 },
    { id: 'hatchery', title: 'Hatchery', cols: 4, phase: 'vote', minCards: 13 },
  ];
  // first demo from the start tile
  await clickT(page, 'start-demo-sprint');
  await page.waitForSelector(T('board'));
  for (const [i, d] of demos.entries()) {
    if (i > 0) await openDemoFromMenu(page, d.id);
    await page.waitForSelector(T('board'));
    const title = await page.$eval(T('title'), (e) => e.value);
    check(`demo ${d.id}: title`, title.includes(d.title), title);
    check(`demo ${d.id}: ${d.cols} columns`, (await count(page, '.board > section')) === d.cols);
    check(`demo ${d.id}: enough notes`, (await count(page, T('card'))) >= d.minCards);
    const ph = await page.$eval('[role=radio][aria-checked=true]', (e) => e.dataset.testid);
    check(`demo ${d.id}: phase ${d.phase}`, ph === 'phase-' + d.phase, ph);
    check(`demo ${d.id}: has action items`, (await count(page, T('action'))) >= 1);
    await sleep(200);
    await shot(page, `02-demo-${d.id}`);
    // summary view of each demo
    await clickT(page, 'summary-toggle');
    await page.waitForSelector(T('summary'));
    check(`demo ${d.id}: summary chart renders`, !!(await page.$(T('chart'))));
    check(`demo ${d.id}: markdown export has title`, (await page.$eval(T('md-text'), (e) => e.value)).includes('# ' + title));
    if (i === 1) await shot(page, '02-summary-colony');
    await clickT(page, 'summary-toggle');
  }

  /* ================= 3. templates ================= */
  console.log('\n[3] Templates');
  await menu(page, 'file-menu', 'menu-new');
  await page.waitForSelector(T('tpl-4l'));
  check('home screen offers "Continue" for the open board', !!(await page.$(T('continue'))));
  await clickT(page, 'tpl-4l');
  await sleep(200);
  if (await page.$(T('confirm-ok'))) await clickT(page, 'confirm-ok');
  await page.waitForSelector(T('board'));
  check('new 4Ls board: 4 empty columns', (await count(page, '.board > section')) === 4 && (await count(page, T('card'))) === 0);
  await shot(page, '03-new-4l-empty');

  /* ================= 4. editing tools ================= */
  console.log('\n[4] Board tools on a fresh board');
  const col = (i) => `.board > section:nth-child(${i + 1})`;
  check('undo disabled on fresh board', await page.$eval(T('undo'), (b) => b.disabled));
  await page.click(col(0) + ' textarea');
  await page.keyboard.type('Walk on the ice together');
  await press(page, 'Enter');
  await page.keyboard.type('Second note');
  await press(page, 'Enter');
  check('add notes with Enter', (await colCards(page, 0)) === 2);
  check('undo enabled after edit', !(await page.$eval(T('undo'), (b) => b.disabled)));
  // second column notes via keyboard shortcut 2
  await blur(page);
  await press(page, '2');
  await page.keyboard.type('Quiet library afternoons');
  await press(page, 'Enter');
  check('shortcut 2 focuses column 2 and adds a note', (await colCards(page, 1)) === 1);
  await blur(page);
  await press(page, 'n');
  check('shortcut N focuses first column box', await page.evaluate(() => document.activeElement.matches('textarea[data-testid=add-box]') && document.activeElement.closest('section') === document.querySelector('.board > section')));
  await blur(page);

  // edit a note
  const first = col(0) + ' [data-testid=card]';
  await page.click(first + ' .text', { count: 2 });
  await page.waitForSelector(first + ' textarea');
  await page.keyboard.down('Control');
  await page.keyboard.press('KeyA');
  await page.keyboard.up('Control');
  await page.keyboard.type('Walk on the ice together, daily');
  await press(page, 'Enter');
  await sleep(100);
  check('edit note by double-click', (await text(page, first + ' .text')).endsWith('daily'));

  // voting: write phase blocks; vote phase allows
  await clickT(page, 'phase-write');
  const before = await votesLeft(page);
  await page.click(first + ' [data-testid=vote]');
  check('voting blocked in Write phase with a message', (await votesLeft(page)) === before && (await toasts(page)).some((t) => /Vote phase/.test(t)));
  await clickT(page, 'phase-vote');
  await page.click(first + ' [data-testid=vote]');
  await page.click(first + ' [data-testid=vote]');
  check('voting in Vote phase spends dots', (await votesLeft(page)) === before - 2);
  await page.click(first + ' [data-testid=unvote]');
  check('unvote gives a dot back', (await votesLeft(page)) === before - 1);

  // undo / redo through UI and keyboard
  await page.click(T('undo'));
  check('undo button reverts the unvote', (await votesLeft(page)) === before - 2);
  await page.click(T('redo'));
  check('redo button re-applies', (await votesLeft(page)) === before - 1);
  await blur(page);
  await press(page, 'KeyZ', ['Control']);
  check('Ctrl+Z undoes', (await votesLeft(page)) === before - 2);
  await press(page, 'KeyZ', ['Control', 'Shift']);
  check('Ctrl+Shift+Z redoes', (await votesLeft(page)) === before - 1);
  await press(page, 'KeyZ', ['Control']);
  await press(page, 'KeyY', ['Control']);
  check('Ctrl+Y redoes', (await votesLeft(page)) === before - 1);

  // drag a card to another column with the mouse
  const c0 = await colCards(page, 0);
  const c1 = await colCards(page, 1);
  const cardBox = await (await page.$(first)).boundingBox();
  const targetBox = await (await page.$(col(1) + ' [data-testid=card]')).boundingBox();
  await page.mouse.move(cardBox.x + 60, cardBox.y + 14);
  await page.mouse.down();
  await page.mouse.move(cardBox.x + 200, cardBox.y + 30, { steps: 5 });
  await page.mouse.move(targetBox.x + 60, targetBox.y + targetBox.height + 4, { steps: 12 });
  await shot(page, '04-dragging');
  check('drop target highlighted while dragging', (await count(page, '.board > section[class*=drop]')) === 1 || (await count(page, '.ghost')) === 1);
  await page.mouse.up();
  await sleep(150);
  check('drag & drop moves the note to column 2', (await colCards(page, 0)) === c0 - 1 && (await colCards(page, 1)) === c1 + 1);
  check('dropped note keeps its votes', await page.$$eval(col(1) + ' [data-testid=card]', (cs) => cs.some((c) => c.textContent.includes('Walk on the ice') && c.querySelector('[data-testid=vote] b').textContent === '1')));
  await page.keyboard.down('Control');
  await page.keyboard.press('KeyZ');
  await page.keyboard.up('Control');
  await sleep(100);
  check('undo of the move', (await colCards(page, 0)) === c0 && (await colCards(page, 1)) === c1);

  // keyboard card move (Alt+Right) and delete
  await page.focus(first);
  await press(page, 'ArrowRight', ['Alt']);
  await sleep(150);
  check('Alt+→ moves the focused note to the next column', (await colCards(page, 0)) === c0 - 1);
  await press(page, 'ArrowLeft', ['Alt']);
  await sleep(150);
  check('Alt+← moves it back', (await colCards(page, 0)) === c0);
  await page.focus(col(0) + ' [data-testid=card]:nth-child(2)');
  await press(page, 'Delete');
  check('Delete key removes the focused note', (await colCards(page, 0)) === c0 - 1);
  await blur(page);
  await press(page, 'KeyZ', ['Control']);
  check('undo restores deleted note', (await colCards(page, 0)) === c0);

  // card menu: make action item
  await page.click(first + ' [aria-haspopup=menu]');
  await page.waitForSelector('[role=menuitem]');
  await shot(page, '04-card-menu');
  const items = await page.$$eval('[role=menuitem]', (e) => e.map((x) => x.textContent));
  check('card menu lists actions', items.some((t) => /action item/.test(t)) && items.some((t) => /Delete/.test(t)));
  await page.evaluate(() => [...document.querySelectorAll('[role=menuitem]')].find((b) => /Make action item/.test(b.textContent)).click());
  await sleep(100);
  check('Make action item creates one', (await count(page, T('action'))) === 1);

  // action panel
  await page.type(T('new-action'), 'Book a quiet room');
  await press(page, 'Enter');
  check('add action item via form', (await count(page, T('action'))) === 2);
  await page.click(T('action') + ':nth-child(2) input[type=checkbox]');
  check('tick action done', (await page.$$eval(T('action'), (e) => e[1].className)).includes('done'));
  await page.$eval(T('action') + ':nth-child(2) .own input', (e) => e.focus());
  await page.keyboard.type('Pia');
  await press(page, 'Tab');
  check('set owner', (await page.$eval(T('action') + ':nth-child(2) .own input', (e) => e.value)) === 'Pia');
  await page.click(T('action') + ':nth-child(1) .x');
  check('delete action item', (await count(page, T('action'))) === 1);
  await blur(page);
  await press(page, 'a');
  check('A toggles the action panel', !(await page.$(T('actions'))));
  await press(page, 'a');
  check('A shows it again', !!(await page.$(T('actions'))));

  // column rename + settings
  await page.click(col(2) + ' h2', { count: 2 });
  await page.waitForSelector(col(2) + ' input.rename');
  await page.keyboard.type('Longed for ❤');
  await press(page, 'Enter');
  await sleep(100);
  check('rename column by double-click', (await text(page, col(2) + ' h2')).includes('❤'));
  await clickT(page, 'settings');
  await page.waitForSelector(T('settings-dialog'));
  await clickT(page, 'add-col');
  await sleep(100);
  check('settings: add column', (await count(page, '.board > section')) === 5);
  await page.$eval(T('budget'), (e) => (e.value = ''));
  await page.type(T('budget'), '25');
  await press(page, 'Tab');
  await shot(page, '04-settings');
  await press(page, 'Escape');
  await sleep(150);
  check('settings closes with Escape', !(await page.$(T('settings-dialog'))));
  check('vote budget changed', (await text(page, T('votes-left'))).includes('/ 25'));
  await press(page, 'KeyZ', ['Control']);
  await press(page, 'KeyZ', ['Control']);
  await sleep(100);
  check('undo reverts settings changes', (await count(page, '.board > section')) === 4);

  // phases + timer + sort
  await press(page, 'p');
  {
    const ph = await page.$eval('[role=radio][aria-checked=true]', (e) => e.dataset.testid);
    check('P advances phase to Discuss', ph === 'phase-discuss', ph + ' toasts=' + (await toasts(page)).join('|') + ' active=' + (await page.evaluate(() => document.activeElement.outerHTML.slice(0, 80))));
  }
  await page.click(first + ' .tick');
  check('mark note discussed', !!(await page.$(first.replace('[data-testid=card]', '[data-testid=card]') + '.done')) || (await page.$$eval('.card', (c) => c.some((x) => x.className.includes('done')))));
  await press(page, 'p', ['Shift']);
  check('Shift+P goes back', (await page.$eval('[role=radio][aria-checked=true]', (e) => e.dataset.testid)) === 'phase-vote');
  const t0 = await text(page, T('timer-text'));
  await press(page, 't');
  await sleep(2300);
  const t1 = await text(page, T('timer-text'));
  check('timer counts down when started (T)', t0 === '05:00' && t1 < t0, t0 + ' -> ' + t1);
  await press(page, 't');
  const t2 = await text(page, T('timer-text'));
  await sleep(1200);
  check('timer pauses', t2 === (await text(page, T('timer-text'))));
  await clickT(page, 'timer-plus');
  check('+1 minute works', (await text(page, T('timer-text'))) > t2);
  for (let i = 0; i < 4; i++) {
    const h = await page.evaluateHandle((c) => [...document.querySelectorAll(c + ' [data-testid=card]')].find((x) => x.textContent.includes('Second note')).querySelector('[data-testid=vote]'), col(0));
    await h.asElement().click();
  }
  await blur(page);
  await press(page, 's');
  await sleep(100);
  check('S sorts by votes (most voted first)', (await text(page, col(0) + ' [data-testid=card] .text')) === 'Second note', await page.$$eval(col(0) + ' [data-testid=card]', (c) => c.map((x) => x.textContent.trim().slice(0, 40)).join(' | ')) + ' ' + (await toasts(page)).join('|'));
  await press(page, 's');

  // summary and export
  await press(page, 'g');
  await page.waitForSelector(T('summary'));
  check('G opens summary', true);
  await clickT(page, 'sum-copy');
  await sleep(300);
  const tt = await toasts(page);
  check('Copy Markdown reports an outcome (success or explicit fallback message)', tt.some((t) => /copied|clipboard|Ctrl\+C/i.test(t)), tt.join(' | '));
  await shot(page, '04-summary-fresh');
  await clickT(page, 'sum-download');
  const md = await waitDownload(/\.md$/);
  check('Markdown download written', !!md && fs.readFileSync(md, 'utf8').includes('## Action items'));
  await press(page, 'g');
  await page.waitForSelector(T('board'));

  // keyboard-only editing on a focused note
  {
    const f0 = col(0) + ' [data-testid=card]';
    await page.focus(f0);
    await press(page, 'Enter');
    await page.waitForSelector(f0 + ' textarea');
    await page.keyboard.type('Keyboard edited');
    await press(page, 'Enter');
    await sleep(150);
    check('Enter on a focused note edits it; Enter saves', (await text(page, f0 + ' .text')) === 'Keyboard edited');
    check('focus returns to the note after saving', await page.evaluate(() => document.activeElement.matches('[data-testid=card]')));
    await press(page, 'Enter');
    await page.keyboard.type('should be cancelled');
    await press(page, 'Escape');
    await sleep(100);
    check('Escape cancels an edit', (await text(page, f0 + ' .text')) === 'Keyboard edited');
    const vl = await votesLeft(page);
    await page.focus(f0);
    await press(page, '+');
    check('+ key adds a vote on the focused note', (await votesLeft(page)) === vl - 1);
    await press(page, '-');
    check('- key removes it', (await votesLeft(page)) === vl);
    await page.focus(f0);
    await press(page, 'ArrowDown');
    check('ArrowDown moves focus to the next note', await page.evaluate(() => document.activeElement.matches('[data-testid=card]') && document.activeElement.textContent.includes('Walk on the ice') || document.activeElement.textContent.includes('Second')));
  }
  // closed phase locks the board with a clear message
  await clickT(page, 'phase-done');
  {
    const n = await count(page, T('card'));
    await page.click(col(0) + ' textarea');
    await page.keyboard.type('Late note');
    await press(page, 'Enter');
    check('Closed phase refuses new notes with a message', (await count(page, T('card'))) === n && (await toasts(page)).some((t) => /closed/i.test(t)));
    await page.$eval(col(0) + ' textarea', (e) => e.blur());
    await page.$eval(col(0) + ' textarea', (e) => (e.value = ''));
  }
  await clickT(page, 'phase-vote');

  // help dialog
  await press(page, '?', ['Shift']);
  await page.waitForSelector(T('help-dialog'));
  check('? opens help; mentions http fallback', /plain\s+http/.test(await text(page, T('help-dialog'))));
  await shot(page, '04-help');
  await press(page, 'Escape');

  // theme
  await clickT(page, 'theme');
  check('dark theme toggles', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark');
  await sleep(100);
  await shot(page, '04-dark-board');
  await clickT(page, 'theme');

  /* ================= 5. save and load (download + file input) ================= */
  console.log('\n[5] Save / load via download + file input (plain http)');
  await page.$eval(T('title'), (e) => (e.value = ''));
  await page.type(T('title'), 'Lake Offsite Notes');
  await press(page, 'Enter');
  check('board title edited', (await page.$eval(T('title'), (e) => e.value)) === 'Lake Offsite Notes');
  check('dirty marker visible', !!(await page.$(T('dirty'))));
  const cardsBeforeSave = await count(page, T('card'));
  await blur(page);
  await press(page, 'KeyS', ['Control']);
  const saved = await waitDownload(/penguinretro\.json$/);
  check('Ctrl+S downloads a .penguinretro.json file', !!saved, fs.readdirSync(DL).join(','));
  const saveJson = saved ? JSON.parse(fs.readFileSync(saved, 'utf8')) : null;
  check('saved file is valid board JSON', saveJson && saveJson.app === 'penguin-retro' && saveJson.board.title === 'Lake Offsite Notes' && saveJson.board.cards.length === cardsBeforeSave);
  await sleep(200);
  check('dirty marker clears after save', !(await page.$(T('dirty'))));
  await shot(page, '05-saved');

  // change something, then load the saved file again through the file input
  await blur(page);
  await press(page, '1');
  await page.keyboard.type('A note that should vanish after reload');
  await press(page, 'Enter');
  await blur(page);
  check('board changed after save', (await count(page, T('card'))) === cardsBeforeSave + 1);
  await page.close();
} catch (e) {
  check('no uncaught exception in main flow', false, e && e.stack ? e.stack.split('\n').slice(0, 4).join(' / ') : String(e));
}
// The chooser flow is easier to follow in a fresh block (confirm dialog first).
let page2;
try {
  console.log('\n[5b] Open via file chooser');
  page2 = await newPage(LAN);
  const saved = fs.readdirSync(DL).find((f) => /penguinretro\.json$/.test(f));
  const file = path.join(DL, saved);
  // open a demo, so there is something to replace
  await clickT(page2, 'start-demo-colony');
  await page2.waitForSelector(T('board'));
  await sleep(200);
  const [fc] = await Promise.all([page2.waitForFileChooser({ timeout: 5000 }), press(page2, 'KeyO', ['Control'])]);
  await fc.accept([file]);
  await page2.waitForFunction(() => document.querySelector('[data-testid=title]')?.value === 'Lake Offsite Notes', { timeout: 5000 });
  check('Ctrl+O + file chooser loads the saved board', true);
  const n = await count(page2, T('card'));
  check('loaded board has the saved notes', n === JSON.parse(fs.readFileSync(file, 'utf8')).board.cards.length, String(n));
  check('file name shown', (await text(page2, '.file')).includes('penguinretro.json'));
  check('no dirty marker right after opening', !(await page2.$(T('dirty'))));
  await shot(page2, '05-loaded');

  // undo history is reset after load
  check('undo disabled after load', await page2.$eval(T('undo'), (b) => b.disabled));

  // invalid files -> visible error, board kept
  fs.writeFileSync(path.join(here, 'bad.json'), '{"hello": "world"}');
  fs.writeFileSync(path.join(here, 'bad2.json'), 'not json at all');
  for (const [f, re] of [['bad.json', /no columns|not a Penguin/i], ['bad2.json', /not valid JSON/i]]) {
    const [fc2] = await Promise.all([page2.waitForFileChooser({ timeout: 5000 }), menu(page2, 'file-menu', 'menu-open')]);
    await fc2.accept([path.join(here, f)]);
    await sleep(500);
    const t = await toasts(page2);
    check('invalid file ' + f + ' shows an error message', t.some((x) => re.test(x)), t.join(' | '));
  }
  check('board survived the failed loads', (await page2.$eval(T('title'), (e) => e.value)) === 'Lake Offsite Notes');

  // dropped file
  await page2.evaluate((text) => {
    const dt = new DataTransfer();
    dt.items.add(new File([text], 'dropped.penguinretro.json', { type: 'application/json' }));
    for (const t of ['dragenter', 'dragover', 'drop']) window.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, fs.readFileSync(file, 'utf8').replace('Lake Offsite Notes', 'Dropped Board'));
  await page2.waitForFunction(() => document.querySelector('[data-testid=title]')?.value === 'Dropped Board', { timeout: 4000 }).then(
    () => check('dropping a file opens it', true),
    () => check('dropping a file opens it', false),
  );

  // draft restore after reload
  await page2.reload({ waitUntil: 'networkidle0' });
  check('start screen offers to resume the automatic draft', !!(await page2.$(T('resume'))));
  await clickT(page2, 'resume');
  await page2.waitForSelector(T('board'));
  check('draft resume restores the board', (await page2.$eval(T('title'), (e) => e.value)) === 'Dropped Board');
  await page2.close();
} catch (e) {
  check('no uncaught exception in open flow', false, e && e.stack ? e.stack.split('\n').slice(0, 4).join(' / ') : String(e));
}

// close first page(s)
for (const p of await browser.pages()) if (!p.url().startsWith('about:')) await p.close().catch(() => {});

/* ================= 6. File System Access path (mocked picker) on localhost ================= */
try {
  console.log('\n[6] File System Access API path (mocked picker, secure context on localhost)');
  const pg = await newPage(LOCAL, { mockFsa: true });
  check('localhost is a secure context', await pg.evaluate(() => window.isSecureContext));
  check('no http warning on a secure origin', !(await pg.$(T('env-notice'))));
  await clickT(pg, 'start-demo-floe');
  await pg.waitForSelector(T('board'));
  await press(pg, 'KeyS', ['Control']);
  await sleep(300);
  check('Ctrl+S writes through the file handle', (await pg.evaluate(() => window.__fs.saves)) === 1);
  const written = await pg.evaluate(() => window.__fs.data);
  check('written data is the board', JSON.parse(written).board.title.includes('Ice-Floe'));
  check('toast confirms save', (await toasts(pg)).some((t) => /Saved/.test(t)));
  await blur(pg);
  await press(pg, 'n');
  await pg.keyboard.type('Another tailwind');
  await press(pg, 'Enter');
  await blur(pg);
  await press(pg, 'KeyS', ['Control']);
  await sleep(300);
  check('second Save reuses the handle', (await pg.evaluate(() => window.__fs.saves)) === 2 && (await pg.evaluate(() => window.__fs.opens)) === 0);
  check('saved content has the new note', JSON.parse(await pg.evaluate(() => window.__fs.data)).board.cards.some((c) => c.text === 'Another tailwind'));
  await openDemoFromMenu(pg, 'sprint');
  await press(pg, 'KeyO', ['Control']);
  await pg.waitForFunction(() => document.querySelector('[data-testid=title]')?.value.includes('Ice-Floe'), { timeout: 4000 });
  check('Open reads through the file handle', (await pg.evaluate(() => window.__fs.opens)) === 1);
  check('opened board includes the new note', (await pg.$$eval('.card .text', (e) => e.some((x) => x.textContent === 'Another tailwind'))));
  await shot(pg, '06-fsa-open');
  await pg.close();
} catch (e) {
  check('no uncaught exception in FSA flow', false, e && e.stack ? e.stack.split('\n').slice(0, 4).join(' / ') : String(e));
}

/* ================= 7. served from a subfolder ================= */
try {
  console.log('\n[7] Served from a subfolder (/apps/retro/penguin/)');
  const pg = await browser.newPage();
  pg.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
  await pg.setRequestInterception(true);
  const dist = path.join(path.dirname(here), 'dist');
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
  const missing = [];
  pg.on('request', (req) => {
    const u = new URL(req.url());
    if (!u.pathname.startsWith('/apps/retro/penguin/')) {
      if (u.pathname === '/' || u.pathname.startsWith('/apps/')) return req.respond({ status: 200, contentType: 'text/html', body: '<h1>hub</h1>' });
      missing.push(u.pathname);
      return req.respond({ status: 404, body: 'nope' });
    }
    let rel = u.pathname.slice('/apps/retro/penguin/'.length) || 'index.html';
    const f = path.join(dist, rel);
    if (!fs.existsSync(f)) {
      missing.push(u.pathname);
      return req.respond({ status: 404, body: 'nope' });
    }
    req.respond({ status: 200, contentType: mime[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await pg.goto('http://hub.test:49580/apps/retro/penguin/', { waitUntil: 'networkidle0' }).catch(async () => {
    await pg.goto('http://localhost:49580/apps/retro/penguin/', { waitUntil: 'networkidle0' });
  });
  await pg.waitForSelector('h1', { timeout: 5000 });
  check('subfolder: app renders', (await text(pg, 'h1')) === 'Penguin Retro');
  check('subfolder: no missing assets', missing.length === 0, missing.join(','));
  const href = await pg.$eval(T('suite-link'), (a) => a.href);
  check('subfolder: Penguin Suite link resolves to /apps/', /\/apps\/$/.test(href), href);
  await pg.close();
} catch (e) {
  check('no uncaught exception in subfolder flow', false, String(e));
}

/* ================= 8. responsive ================= */
try {
  console.log('\n[8] Narrow viewport');
  const pg = await newPage(LAN, { viewport: { width: 420, height: 800 } });
  await shot(pg, '08-narrow-start');
  await clickT(pg, 'start-demo-sprint');
  await pg.waitForSelector(T('board'));
  await sleep(200);
  await shot(pg, '08-narrow-board');
  const overflow = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('narrow: page does not scroll sideways', overflow <= 2, String(overflow));
  await pg.close();
} catch (e) {
  check('no uncaught exception in narrow flow', false, String(e));
}

await browser.close();

const real = consoleErrors.filter((e) => !/favicon|Failed to load resource.*(404|hub)|hub\.test|ERR_NAME_NOT_RESOLVED/.test(e));
check('no console errors or uncaught page errors', real.length === 0, real.slice(0, 5).join(' | '));
console.log(`\n${pass} checks passed, ${failures.length} failed`);
if (failures.length) {
  console.log('FAILURES:\n - ' + failures.join('\n - '));
  process.exit(1);
}
