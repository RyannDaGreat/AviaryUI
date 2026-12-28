// Every demo: opens instantly, words are clickable, playback highlights the current word, waveform renders.
import { launch, newPage, shot, sleep, check, failCount, waitFor } from './lib.mjs';

const DEMOS = ['penguin-lecture', 'two-voices', 'hola-pinguino', 'bonjour-banquise'];
const browser = await launch();
try {
  const page = await newPage(browser);
  await sleep(500);
  const href = await page.$eval('a.suite', (a) => a.getAttribute('href'));
  const text = await page.$eval('a.suite', (a) => a.textContent.trim());
  check('Penguin Suite link', href === '../../' && text === 'Penguin Suite', `${text} -> ${href}`);

  await page.click('[data-testid="demos-btn"]');
  const items = await page.$$eval('.menu [data-demo]', (els) => els.map((e) => e.dataset.demo));
  check('Demos menu lists 4 demos', items.length === 4, items.join(','));
  await shot(page, 't1-demos-menu');
  await page.keyboard.press('Escape');

  for (const id of DEMOS) {
    // alternate between start-screen cards and the menu
    if (id === 'penguin-lecture' || id === 'hola-pinguino') {
      if (await page.$('[data-testid="start-screen"]')) await page.click(`[data-testid="demo-card"][data-demo="${id}"]`);
      else {
        await page.click('[data-testid="demos-btn"]');
        await page.click(`.menu [data-demo="${id}"]`);
      }
    } else {
      await page.click('[data-testid="demos-btn"]');
      await page.click(`.menu [data-demo="${id}"]`);
    }
    await waitFor(page, (id) => document.querySelector('[data-testid="title-input"]') && document.querySelectorAll('[data-testid="transcript"] .w').length > 20, 20000, id);
    await sleep(700);
    const info = await page.evaluate(() => ({
      words: document.querySelectorAll('.w').length,
      paras: document.querySelectorAll('.para').length,
      title: document.querySelector('[data-testid="title-input"]').value,
      lang: document.querySelector('[data-testid="detected"]')?.textContent.trim(),
      dur: document.querySelector('[data-testid="time"]').textContent,
      spk: [...document.querySelectorAll('.spk:not(.unset)')].map((e) => e.textContent),
      canvas: !!document.querySelector('canvas[data-testid="waveform"]'),
    }));
    check(`[${id}] opens with ready transcript`, info.words > 30 && info.canvas, JSON.stringify(info));

    // pixel check: the waveform canvas is not blank
    const painted = await page.$eval('canvas[data-testid="waveform"]', (c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
      return n / (d.length / 4);
    });
    check(`[${id}] waveform painted`, painted > 0.05, painted.toFixed(3));

    // click a word in the middle -> seeks
    const target = await page.evaluate(() => {
      const ws = [...document.querySelectorAll('.w')];
      const el = ws[Math.floor(ws.length / 2)];
      el.scrollIntoView({ block: 'center' });
      return { i: +el.dataset.i, title: el.title, text: el.textContent };
    });
    const startT = parseFloat(target.title);
    await page.click(`.w[data-i="${target.i}"]`);
    await sleep(300);
    const ct = await page.$eval('video', (v) => v.currentTime);
    check(`[${id}] click word seeks`, Math.abs(ct - startT) < 0.25, `word "${target.text}" at ${startT}s, video at ${ct.toFixed(2)}s`);
    const hl = await page.$eval('.w.active', (e) => e.dataset.i).catch(() => null);
    check(`[${id}] word highlighted after seek`, hl !== null && Math.abs(+hl - target.i) <= 1, `active=${hl}`);

    // play and see highlight advance
    await page.keyboard.press('Space');
    await sleep(1800);
    const a1 = await page.$eval('.w.active', (e) => +e.dataset.i).catch(() => -1);
    await sleep(1500);
    const a2 = await page.$eval('.w.active', (e) => +e.dataset.i).catch(() => -1);
    const playing = await page.$eval('video', (v) => !v.paused);
    check(`[${id}] playback advances highlight`, playing && a2 > a1 && a1 >= 0, `${a1} -> ${a2}`);
    await shot(page, `t1-demo-${id}`);
    await page.keyboard.press('Space');
    await sleep(200);
    const paused = await page.$eval('video', (v) => v.paused);
    check(`[${id}] Space pauses`, paused);
  }

  const errs = page.logs.filter((l) => /error/i.test(l) && !/vite/.test(l));
  check('no console errors', errs.length === 0, errs.join(' | ').slice(0, 300));
  check('no external requests', page.external.length === 0, page.external.join(','));
} finally {
  await browser.close();
}
console.log(failCount() ? `${failCount()} FAILED` : 'ALL PASSED');
process.exit(failCount() ? 1 : 0);
