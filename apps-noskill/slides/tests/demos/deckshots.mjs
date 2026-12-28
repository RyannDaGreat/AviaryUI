// usage: node tests/demos/deckshots.mjs <deckId> [slideIndex ...]   (0-based; all slides if none)
import { launch, open, click, sleep } from '../lib.mjs'
import fs from 'node:fs'

const id = process.argv[2]
const only = process.argv.slice(3).map(Number)
const out = new URL('./out/', import.meta.url).pathname
fs.mkdirSync(out, { recursive: true })
const browser = await launch()
try {
  const { page, logs } = await open(browser)
  await click(page, 'demo-' + id)
  await sleep(1200)
  const n = await page.evaluate(() => window.__ps.app.deck.slides.length)
  console.log('slides', n)
  for (let i = 0; i < n; i++) {
    if (only.length && !only.includes(i)) continue
    await page.evaluate((k) => { window.__ps.app.cur = k }, i)
    await sleep(400)
    const el = await page.$('.slidebox')
    await el.screenshot({ path: `${out}${id}-${String(i + 1).padStart(2, '0')}.png` })
  }
  console.log('logs', logs)
} finally {
  await browser.close()
}
