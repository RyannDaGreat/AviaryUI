// Plays every demo from the title screen, then runs the whole campaign.
import { launch, sleep, shot, watch } from './lib.mjs';
const URL = process.argv[2] || 'http://localhost:49550/';
const browser = await launch();
const errors = []; let fails = 0;
const check = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); if (!ok) fails++; };
try {
  const page = await browser.newPage();
  watch(page, errors);
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await sleep(500);
  const state = () => page.evaluate(() => { const g = window.__pp && window.__pp.game; return g ? { x: g.p.x, y: g.p.y, hp: g.p.hp, state: g.state, tick: g.tick, coins: g.stats.coins, score: g.stats.score, deaths: g.stats.deaths, w: g.W, h: g.H, music: window.__audio && window.__audio.audioState().music, notes: window.__audio && window.__audio.notesScheduled } : null; });

  for (let i = 1; i <= 6; i++) {
    await page.click(`[data-testid=play-d${i}]`);
    await sleep(1200);
    let s = await state();
    check(`demo ${i} loads and runs`, !!s && s.tick > 20, JSON.stringify({ x: Math.round(s.x), tick: s.tick }));
    check(`demo ${i} music running`, !!s.music && s.notes > 0, s.music + ' notes=' + s.notes);
    // drive with real keyboard input: run right, jump a few times
    await page.keyboard.down('ArrowRight'); await page.keyboard.down('ShiftLeft');
    for (let k = 0; k < 6; k++) { await page.keyboard.down('Space'); await sleep(260); await page.keyboard.up('Space'); await sleep(240); }
    await page.keyboard.up('ShiftLeft'); await page.keyboard.up('ArrowRight');
    const s2 = await state();
    check(`demo ${i} player responds to keyboard`, s2.x > s.x + 20 || s2.deaths > s.deaths, `x ${Math.round(s.x)} -> ${Math.round(s2.x)}`);
    await shot(page, `play-demo${i}`);
    await page.waitForFunction(() => window.__pp.game.state === 'play', { timeout: 6000 });
    // teleport to the goal to test win flow
    await page.evaluate(() => { const g = window.__pp.game; const e = g.ents.find((q) => q.type === 'goal'); g.p.x = e.x; g.p.y = e.y + 2; g.p.vx = g.p.vy = 0; g.cam.x = Math.max(0, e.x - 200); });
    await sleep(3200);
    const won = await page.$('[data-testid=level-complete]');
    check(`demo ${i} win overlay`, !!won);
    if (i === 1 || i === 6) await shot(page, `win-demo${i}`);
    await page.click('[data-testid=done]'); await sleep(500);
    check(`demo ${i} back on title`, !!(await page.$('[data-testid=start-screen]')));
  }

  // campaign
  await page.click('[data-testid=play-campaign]'); await sleep(1200);
  for (let i = 1; i <= 6; i++) {
    const title = await page.evaluate(() => document.querySelector('.mid') && document.querySelector('.mid').textContent);
    check(`campaign level ${i} title`, !!title && title.startsWith(i + '/6'), title);
    await page.waitForFunction(() => window.__pp.game.state === 'play', { timeout: 6000 });
    await page.evaluate(() => { const g = window.__pp.game; const e = g.ents.find((q) => q.type === 'goal'); g.p.x = e.x; g.p.y = e.y + 2; g.p.vx = g.p.vy = 0; });
    await sleep(3000);
    if (i === 3) await shot(page, 'campaign-complete3');
    await page.click('[data-testid=next-level]'); await sleep(900);
  }
  await sleep(500);
  check('campaign finale dialog', !!(await page.$('[data-testid=finale]')));
  await shot(page, 'campaign-finale');
} catch (e) { errors.push('script: ' + e.stack); }
await browser.close();
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails || errors.length ? 1 : 0);
