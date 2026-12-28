import { launch, newPage, sleep, shot, check, summary } from './lib.mjs';

const browser = await launch();
try {
  const { page, logs } = await newPage(browser);
  await sleep(600);
  const pg = (fn, ...a) => page.evaluate(fn, ...a);
  await page.click('[data-demo], .card'); // any demo to get going? no: use blank instead
  await sleep(300);
  // start from a blank graph via the File menu
  await page.click('[data-menu-btn="file"]'); await sleep(150);
  await (await page.$$('.pop .item'))[0].click(); await sleep(400);
  check('blank doc has 1 empty item', (await pg(() => window.__pg.doc.items.length)) === 1);

  // ---- typing & live rendering ----
  const input = await page.$('.row input.raw');
  await input.click();
  await page.keyboard.type('y=sin(x)/x', { delay: 15 });
  await sleep(300);
  let info = await pg(() => Object.values(window.__pg.live.info)[0]);
  check('typed function is a curve', info.kind === 'curve', JSON.stringify(info).slice(0, 200));
  check('pretty html has a fraction', info.html.includes('class="mf"'));
  await shot(page, 't2-01-typed');

  await page.keyboard.press('Enter');
  await page.keyboard.type('a=1.5', { delay: 15 });
  await page.keyboard.press('Enter');
  await page.keyboard.type('y=a x^2', { delay: 15 });
  await sleep(400);
  const kinds = await pg(() => window.__pg.doc.items.map((i) => window.__pg.live.info[i.id].kind));
  check('three rows: curve, slider, curve', JSON.stringify(kinds) === '["curve","slider","curve"]', JSON.stringify(kinds));

  // ---- slider ----
  await pg(() => {
    const r = document.querySelector('.row input[type=range]');
    r.value = '3'; r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(200);
  const txt = await pg(() => window.__pg.doc.items[1].text);
  check('slider writes value back to the text', txt === 'a=3', txt);

  // ---- undo / redo ----
  await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
  await sleep(200);
  const afterUndo = await pg(() => window.__pg.doc.items.map((i) => i.text));
  check('undo reverts the last edit', afterUndo[1] === 'a=1.5' || afterUndo[2] !== 'y=a x^2', JSON.stringify(afterUndo));
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
  await sleep(200);
  const afterRedo = await pg(() => window.__pg.doc.items.map((i) => i.text));
  check('redo restores', afterRedo[1] === 'a=3', JSON.stringify(afterRedo));

  // ---- error display ----
  await page.focus('.row:nth-child(3) input.raw');
  await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control');
  await page.keyboard.type('y=3x+', { delay: 10 });
  await sleep(1200);
  const err = await pg(() => (document.querySelector('.perr') || document.querySelector('.err-msg'))?.textContent || '');
  check('syntax error is shown', /Unexpected|end of expression/i.test(err), err);
  await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control');
  await page.keyboard.type('zz*x', { delay: 10 });
  await sleep(500);
  const chip = await pg(() => document.querySelector('.chip.add')?.textContent.trim() || '');
  check('undefined variable offers a slider', /Add slider/.test(chip), chip);
  await page.click('.chip.add'); await sleep(300);
  const items = await pg(() => window.__pg.doc.items.map((i) => i.text));
  check('slider added for zz?', items.some((t) => t === 'z=1'), JSON.stringify(items));

  // ---- keypad ----
  await page.click('[aria-label="Toggle math keypad"]'); await sleep(150);
  await page.click('.row:nth-child(1) input.raw');
  await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control');
  await page.keyboard.type('y=', { delay: 10 });
  const keys = await page.$$('.pad .k');
  const labels = await Promise.all(keys.map((k) => k.evaluate((e) => e.textContent)));
  await keys[labels.indexOf('√')].click();
  await page.keyboard.type('x', { delay: 10 });
  await sleep(300);
  const t1 = await pg(() => window.__pg.doc.items[0].text);
  check('keypad inserts sqrt() with caret inside', t1 === 'y=sqrt(x)', t1);
  await shot(page, 't2-02-keypad');

  // ---- table + regression ----
  await page.keyboard.down('Alt'); await page.keyboard.press('KeyT'); await page.keyboard.up('Alt');
  await sleep(300);
  const tinputs = await page.$$('.row input.c');
  const data = [[1, 2.1], [2, 3.9], [3, 6.2], [4, 7.8]];
  for (let r = 0; r < data.length; r++) {
    await (await page.$(`input.c[data-c="0"][data-r="${r}"]`)).click({ clickCount: 3 });
    await page.keyboard.type(String(data[r][0]));
    await (await page.$(`input.c[data-c="1"][data-r="${r}"]`)).click({ clickCount: 3 });
    await page.keyboard.type(String(data[r][1]));
  }
  await sleep(400);
  check('table has more rows after typing (auto trailing row)', (await page.$$('input.c')).length >= 2 * 5, String(tinputs.length));
  await page.click('[data-menu-btn^="reg-"]'); await sleep(200);
  await (await page.$$('.pop .item'))[0].click(); await sleep(500);
  const reg = await pg(() => Object.values(window.__pg.live.info).find((i) => i.kind === 'regression'));
  check('linear regression solved', reg && reg.reg && reg.reg.r2 > 0.99, JSON.stringify(reg && reg.reg));
  await shot(page, 't2-03-table');
  const fit = reg.reg.params.map((p) => +p.value.toFixed(3));
  check('slope 1.94 intercept 0.15', Math.abs(fit[0] - 1.94) < 0.01 && Math.abs(fit[1] - 0.15) < 0.02, JSON.stringify(fit));

  console.log('errors:', logs.errors);
  check('no page errors', logs.errors.length === 0, logs.errors.join('\n'));
} finally {
  await browser.close();
}
process.exit(summary() ? 1 : 0);
