// Deck check: screenshots of photo-deck / tour slides + main-thread long-task time while opening the deck.
// usage: node tests/demos/artdecks.mjs <tag>   -> tests/demos/out/deck-<tag>-<deck>-<slide>.png
import { launch, open, click, sleep } from '../lib.mjs'
const tag = process.argv[2] || 'new'
const out = new URL('./out/', import.meta.url).pathname
const browser = await launch()
try {
  for (const [id, slides] of [['photos', [1, 3, 5, 8, 13]], ['tour', [1, 9]]]) {
    const { page, logs } = await open(browser)
    await page.evaluate(() => {
      window.__lt = 0
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt += e.duration }).observe({ entryTypes: ['longtask'] })
    })
    const t0 = Date.now()
    await click(page, 'demo-' + id)
    await page.waitForFunction(() => window.__ps.app.deck && window.__ps.app.deck.slides.length > 3)
    await sleep(2500)
    console.log(id, 'open+settle', Date.now() - t0, 'ms; long-task total', Math.round(await page.evaluate(() => window.__lt)), 'ms')
    for (const s of slides) {
      await page.evaluate((k) => { window.__ps.app.cur = k }, s - 1)
      await sleep(1200)
      const el = await page.$('.slidebox')
      await el.screenshot({ path: `${out}deck-${tag}-${id}-${String(s).padStart(2, '0')}.png` })
    }
    if (logs.length) console.log('logs', logs)
    await page.close()
  }
} finally { await browser.close() }
