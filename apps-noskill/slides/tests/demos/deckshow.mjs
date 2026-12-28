// usage: node tests/demos/show.mjs <deckId> [stepsToShoot...]  -- runs the full slideshow, collects errors
import { launch, open, click, sleep } from '../lib.mjs'
import fs from 'node:fs'

const id = process.argv[2]
const shoot = new Set(process.argv.slice(3).map(Number))
const out = new URL('./out/', import.meta.url).pathname
fs.mkdirSync(out, { recursive: true })
const browser = await launch()
try {
  const { page, logs } = await open(browser)
  await click(page, 'demo-' + id)
  await sleep(1000)
  const n = await page.evaluate(() => window.__ps.app.deck.slides.length)
  await page.evaluate(() => { window.__ps.app.cur = 0 })
  await sleep(300)
  await click(page, 'present-btn')
  await sleep(1200)
  let i = 0
  const seq = []
  for (; i < 120; i++) {
    if (shoot.has(i)) await page.screenshot({ path: `${out}${id}-show-${i}.png` })
    const st = await page.evaluate(() => ({ mode: window.__ps.app.mode, cur: window.__ps.app.cur })).catch((e) => { console.log('eval error', e.message); return { mode: 'x' } })
    if (st.mode !== 'show' && st.mode !== 'present') { console.log('left show mode at step', i, st); break }
    await page.keyboard.press('ArrowRight')
    await sleep(350)
    for (let w = 0; w < 40; w++) { if (!(await page.evaluate(() => document.getAnimations().length).catch(() => 0))) break; await sleep(150) }
    await sleep(150)
    seq.push(await page.evaluate(() => document.querySelector('[data-testid="show-counter"]')?.textContent).catch(() => '?'))
  }
  console.log(seq.join(' | '))
  console.log('steps', i, 'slides', n, 'logs', logs)
} finally {
  await browser.close()
}
