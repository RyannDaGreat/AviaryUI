// Editing: word edit, split, merge, delete, paragraph break, speaker rename, undo/redo, find & replace, shortcuts.
import { launch, newPage, shot, sleep, check, failCount, waitFor } from './lib.mjs';

const browser = await launch();
const words = (page) => page.$$eval('[data-testid="transcript"] .w', (els) => els.map((e) => e.textContent));
const wordText = (page, i) => page.$eval(`.w[data-i="${i}"]`, (e) => e.textContent).catch(() => null);
try {
  const page = await newPage(browser);
  await page.click('[data-testid="demo-card"][data-demo="penguin-lecture"]');
  await waitFor(page, () => document.querySelectorAll('.w').length > 100, 20000);
  const n0 = (await words(page)).length;
  const w0 = await wordText(page, 3); // "about"
  console.log('first words:', (await words(page)).slice(0, 8).join(' '));

  // --- edit by double click
  await page.click('.w[data-i="3"]');
  await page.click('.w[data-i="3"]', { count: 2, delay: 40 });
  await waitFor(page, () => document.querySelector('[data-testid="word-input"]'), 3000);
  await page.keyboard.type('regarding');
  await page.keyboard.press('Enter');
  await sleep(150);
  check('double-click edit commits with Enter', (await wordText(page, 3)) === 'regarding', `was "${w0}"`);
  check('undo button enabled after edit', !(await page.$eval('[data-testid="undo-btn"]', (b) => b.disabled)));
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await sleep(150);
  check('Ctrl+Z undoes edit', (await wordText(page, 3)) === w0);
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('Z'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
  await sleep(150);
  check('Ctrl+Shift+Z redoes edit', (await wordText(page, 3)) === 'regarding');
  await page.click('[data-testid="undo-btn"]');
  await sleep(100);
  check('toolbar undo works', (await wordText(page, 3)) === w0);
  await page.click('[data-testid="redo-btn"]');
  await sleep(100);
  check('toolbar redo works', (await wordText(page, 3)) === 'regarding');
  await page.click('[data-testid="undo-btn"]');

  // --- Enter key edit, Escape cancels
  await page.click('.w[data-i="5"]');
  await page.keyboard.press('Enter');
  await waitFor(page, () => document.querySelector('[data-testid="word-input"]'), 3000);
  await page.keyboard.type('zzz');
  await page.keyboard.press('Escape');
  await sleep(100);
  check('Escape cancels edit', (await wordText(page, 5)) !== 'zzz' && !(await page.$('[data-testid="word-input"]')));

  // --- split with Space
  const w6 = await wordText(page, 6);
  await page.click('.w[data-i="6"]');
  await page.keyboard.press('F2');
  await waitFor(page, () => document.querySelector('[data-testid="word-input"]'), 3000);
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await sleep(150);
  let ws = await words(page);
  // the right half is now being edited (an <input>, not a .w span)
  const rightVal = await page.$eval('[data-testid="word-input"]', (e) => e.value);
  check('Space splits a word', ws.length === n0 && ws[6] === w6.slice(0, 1) && rightVal === w6.slice(1), `"${w6}" -> "${ws[6]}" + editing "${rightVal}"`);
  // --- merge with Backspace at start (editor is on the right half, caret 0)
  await page.keyboard.press('Backspace');
  await sleep(150);
  ws = await words(page);
  const merged = await page.$eval('[data-testid="word-input"]', (e) => e.value);
  check('Backspace at start merges back', ws.length === n0 - 1 && merged === w6, `editing "${merged}"`);
  await page.keyboard.press('Escape');

  // --- typing a new multi-word phrase into a word splits timing
  await page.click('.w[data-i="10"]');
  await page.keyboard.press('Enter');
  await waitFor(page, () => document.querySelector('[data-testid="word-input"]'), 3000);
  await page.keyboard.type('really very');
  await page.keyboard.press('Tab'); // commit, move to next
  await sleep(150);
  ws = await words(page);
  check('typing space inside editor creates two words', ws.includes('really') && ws.includes('very'), ws.slice(8, 14).join(' '));
  check('Tab moves the editor to the next word', !!(await page.$('[data-testid="word-input"]')));
  await page.keyboard.press('Escape');
  const timing = await page.evaluate(() => [...document.querySelectorAll('.w')].filter((e) => ['really', 'very'].includes(e.textContent)).map((e) => e.title));
  check('split words get distinct timings', timing.length === 2 && timing[0] !== timing[1], timing.join(' | '));

  // --- insert word
  await page.click('.w[data-i="2"]');
  await page.click('[data-testid="insert-word"]');
  await waitFor(page, () => document.querySelector('[data-testid="word-input"]'), 3000);
  await page.keyboard.type('quite');
  await page.keyboard.press('Enter');
  await sleep(150);
  check('insert word after selection', (await wordText(page, 3)) === 'quite');

  // --- delete selected word
  const before = (await words(page)).length;
  await page.click('.w[data-i="3"]');
  await page.click('[data-testid="delete-word"]');
  await sleep(150);
  check('delete word', (await words(page)).length === before - 1);
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await sleep(100);
  check('undo delete', (await words(page)).length === before);

  // --- paragraph break
  const paras0 = await page.$$eval('.para', (e) => e.length);
  await page.click('.w[data-i="20"]');
  await page.click('[data-testid="para-break"]');
  await sleep(150);
  check('paragraph break adds a paragraph', (await page.$$eval('.para', (e) => e.length)) === paras0 + 1);
  await page.click('[data-testid="undo-btn"]');

  // --- speaker label
  await page.hover('.para:nth-of-type(1)');
  await page.click('.para .spk');
  await page.keyboard.type('Narrator');
  await page.keyboard.press('Enter');
  await sleep(200);
  const spk = await page.$$eval('.spk:not(.unset)', (e) => e.map((x) => x.textContent));
  check('speaker label set', spk.includes('Narrator'), spk.join(','));
  await shot(page, 't2-edit-speaker');

  // --- find & replace
  await page.keyboard.down('Control'); await page.keyboard.press('f'); await page.keyboard.up('Control');
  await waitFor(page, () => document.querySelector('[data-testid="find-input"]'), 3000);
  await page.keyboard.type('the');
  await sleep(200);
  const cnt = await page.$eval('[data-testid="find-count"]', (e) => e.textContent.trim());
  const marks = await page.$$eval('.w.match', (e) => e.length);
  check('find counts matches and highlights', /1 of \d+/.test(cnt) && marks > 3, `${cnt}; ${marks} highlighted`);
  await page.keyboard.press('Enter');
  await sleep(200);
  check('Enter goes to next match', /2 of/.test(await page.$eval('[data-testid="find-count"]', (e) => e.textContent)));
  await shot(page, 't2-find');
  // whole phrase across words + regex + case
  await page.$eval('[data-testid="find-input"]', (e) => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.type('[data-testid="find-input"]', 'mother');
  await sleep(150);
  const c2 = await page.$eval('[data-testid="find-count"]', (e) => e.textContent.trim());
  check('find "mother"', /of 3|of 2|of 4/.test(c2), c2);
  // open replace via button
  await page.keyboard.down('Control'); await page.keyboard.press('h'); await page.keyboard.up('Control');
  await waitFor(page, () => document.querySelector('[data-testid="replace-input"]'), 3000);
  await page.type('[data-testid="replace-input"]', 'mum');
  await page.click('[data-testid="replace-all"]');
  await sleep(200);
  const all = (await words(page)).join(' ');
  check('replace all', !/mother/i.test(all) && /\bmum\b/.test(all), all.match(/.{20}\bmum\b.{10}/)?.[0] || '');
  await shot(page, 't2-replace');
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await sleep(150);
  check('undo replace all restores text', /mother/i.test((await words(page)).join(' ')));
  // regex + whole word
  await page.click('.opt:has(input[type="checkbox"]) >> nth=2').catch(() => {});
  // phrase spanning words
  await page.$eval('[data-testid="find-input"]', (e) => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.type('[data-testid="find-input"]', 'winds can blow');
  await sleep(200);
  check('find phrase across words', /1 of 1/.test(await page.$eval('[data-testid="find-count"]', (e) => e.textContent)));
  await page.keyboard.press('Escape');
  check('Escape closes find bar', !(await page.$('[data-testid="findbar"]')));

  // --- shortcuts: arrows seek, ? opens help
  const t1 = await page.$eval('video', (v) => v.currentTime);
  await page.mouse.click(5, 450); // focus body
  await page.keyboard.press('ArrowRight');
  await sleep(200);
  const t2 = await page.$eval('video', (v) => v.currentTime);
  check('ArrowRight seeks +5s', Math.abs(t2 - t1 - 5) < 0.3, `${t1.toFixed(1)} -> ${t2.toFixed(1)}`);
  await page.keyboard.press('?');
  await sleep(300);
  check('? opens help dialog', !!(await page.$('[data-testid="help-dialog"]')));
  await shot(page, 't2-help');
  await page.keyboard.press('Escape');
  await sleep(200);
  check('Escape closes help', !(await page.$('[data-testid="help-dialog"]')));

  const errs = page.logs.filter((l) => /error/i.test(l) && !/vite/.test(l));
  check('no console errors', errs.length === 0, errs.join(' | ').slice(0, 300));
} catch (e) {
  console.log('TEST CRASH', e.message);
  failCount.crash = true;
  await shot(await (await browser.pages())[1], 't2-crash').catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
console.log(failCount() ? `${failCount()} FAILED` : 'DONE');
process.exit(failCount() || process.exitCode ? 1 : 0);
