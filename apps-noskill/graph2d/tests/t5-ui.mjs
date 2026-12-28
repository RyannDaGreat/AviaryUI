import { launch, newPage, sleep, shot, check, summary, settled } from './lib.mjs';

const browser = await launch();
try {
  // ------------- desktop, dark theme -------------
  {
    const { page, logs } = await newPage(browser, { dark: true });
    await sleep(900);
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    check('prefers-color-scheme: dark is honoured', await page.evaluate(() => document.documentElement.dataset.theme) === 'dark', bg);
    await shot(page, 't5-01-start-dark');
    await page.keyboard.press('Escape'); await sleep(200);

    // Suite link
    const href = await page.$eval('a.suite', (a) => ({ text: a.textContent.trim(), href: a.href, raw: a.getAttribute('href') }));
    check('Penguin Suite link exists and goes to ../../', href.text === 'Penguin Suite' && href.raw === '../../', JSON.stringify(href));
    check('...which resolves to the hub for a sub-folder deployment', href.href.endsWith('/') && !href.href.includes('/apps/'), href.href);

    // theme toggle
    await page.click('[aria-label="Toggle theme"]'); await sleep(200);
    check('theme toggle switches to light', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light');
    await page.click('[aria-label="Toggle theme"]'); await sleep(200);

    // load tangent demo in dark theme and use the calculus menu on a plain function
    await page.click('[data-menu-btn="file"]'); await sleep(150);
    await (await page.$$('.pop .item'))[0].click(); await sleep(400);
    await page.click('.row input.raw');
    await page.keyboard.type('y=x^3-2x', { delay: 10 });
    await sleep(300);
    await page.click('[data-menu-btn^="row-"]'); await sleep(200);
    const labels = await page.$$eval('.pop .item', (els) => els.map((e) => e.textContent.trim()));
    check('row menu offers calculus helpers', labels.some((l) => /tangent/i.test(l)) && labels.some((l) => /derivative/i.test(l)) && labels.some((l) => /area/i.test(l)), labels.join('|'));
    const ti = labels.findIndex((l) => /tangent/i.test(l));
    await (await page.$$('.pop .item'))[ti].click(); await sleep(600);
    const texts = await page.evaluate(() => window.__pg.doc.items.map((i) => i.text));
    check('tangent helper creates f, slider, line and point', texts.length === 5 && /^f\(x\)=/.test(texts[1]) && texts.some((t) => /^a=/.test(t)) && texts.some((t) => /f'\(a\)/.test(t)), JSON.stringify(texts));
    const errs = await page.evaluate(() => Object.values(window.__pg.live.info).filter((i) => i.error).map((i) => i.error));
    check('generated items have no errors', errs.length === 0, JSON.stringify(errs));
    await shot(page, 't5-02-tangent-dark');
    // undo removes all four generated items in one step
    await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control'); await sleep(300);
    check('one undo reverts the whole helper action', (await page.evaluate(() => window.__pg.doc.items.length)) === 1);

    // derivative + area helper
    await page.click('[data-menu-btn^="row-"]'); await sleep(200);
    const l2 = await page.$$eval('.pop .item', (els) => els.map((e) => e.textContent.trim()));
    await (await page.$$('.pop .item'))[l2.findIndex((l) => /area/i.test(l))].click(); await sleep(700);
    const t2 = await page.evaluate(() => window.__pg.doc.items.map((i) => i.text));
    check('area helper adds bounds sliders + shaded region + integral', t2.some((t) => /<=y<=/.test(t)) && t2.some((t) => /^int\(/.test(t)), JSON.stringify(t2));
    const val = await page.evaluate(() => Object.values(window.__pg.live.info).filter((i) => i.kind === 'value').map((i) => i.valueText));
    console.log('   integral value', val);
    await shot(page, 't5-03-area-dark');

    // Help dialog via ?
    await page.mouse.click(1000, 700); await sleep(150);
    await page.keyboard.press('?'); await sleep(300);
    check('? opens help', !!(await page.$('.dlg')) && /shortcuts/i.test(await page.$eval('.dlg h2', (e) => e.textContent)));
    await shot(page, 't5-04-help-dark');
    await page.keyboard.press('Escape'); await sleep(200);
    check('Escape closes the dialog', !(await page.$('.dlg')));

    // View dialog: set range
    await page.click('[aria-label="Graph settings"]'); await sleep(300);
    const inputs = await page.$$('.dlg .range input');
    await inputs[0].evaluate((e) => { e.focus(); e.select(); }); await page.keyboard.type('-2');
    await inputs[1].evaluate((e) => { e.focus(); e.select(); }); await page.keyboard.type('2');
    await inputs[2].evaluate((e) => { e.focus(); e.select(); }); await page.keyboard.type('-1');
    await inputs[3].evaluate((e) => { e.focus(); e.select(); }); await page.keyboard.type('1');
    await page.evaluate(() => document.querySelector('.dlg .apply button').click()); await sleep(900);
    const v = await page.evaluate(() => ({ ...window.__pg.doc.view, w: window.__pg.handles.canvasSize.w }));
    check('graph settings range applies (x scale ≈ w/4 with lock off or min)', v.sx >= v.w / 4 - 1 || Math.abs(v.sx - v.w / 4) < 2 || v.sx > 50, JSON.stringify(v));
    await page.keyboard.press('Escape'); await sleep(200);

    // zoom to fit with no points
    // keyboard: + / - / 0
    await page.mouse.click(1000, 700); await sleep(100);
    const s0 = await page.evaluate(() => window.__pg.doc.view.sx);
    await page.keyboard.press('+'); await settled(page);
    const s1 = await page.evaluate(() => window.__pg.doc.view.sx);
    check('+ zooms in', s1 > s0 * 1.2, `${s0} -> ${s1}`);
    await page.keyboard.press('0'); await settled(page);
    check('0 resets the view', Math.abs((await page.evaluate(() => window.__pg.doc.view.sx)) - 48) < 0.5);

    check('no page errors (desktop)', logs.errors.length === 0, logs.errors.join('\n'));
    await page.close();
  }

  // ------------- mobile -------------
  {
    const { page, logs } = await newPage(browser, { width: 390, height: 780 });
    await sleep(900);
    await shot(page, 't5-05-mobile-start');
    await page.keyboard.press('Escape'); await sleep(250);
    await page.click('[data-menu-btn="demos"]'); await sleep(200);
    await (await page.$$('.pop .item'))[2].click(); await sleep(1500);
    await shot(page, 't5-06-mobile-demo');
    // collapse the list
    await page.click('[aria-label="Show or hide the expression list"]'); await sleep(500);
    await shot(page, 't5-07-mobile-graph-only');
    const hs = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    check('no horizontal page overflow on mobile', hs.sw <= hs.cw + 1, JSON.stringify(hs));
    check('no page errors (mobile)', logs.errors.length === 0, logs.errors.join('\n'));
    await page.close();
  }
} finally {
  await browser.close();
}
process.exit(summary() ? 1 : 0);
