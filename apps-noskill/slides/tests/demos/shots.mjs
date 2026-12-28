// Screenshot every slide of a demo and run the slideshow, reporting console errors.
// usage: node tests/demos/shots.mjs photos|tour [from] [to] [noshow]
import puppeteer from 'puppeteer'
import { open, click, sleep, OUT } from '../lib.mjs'
const launch = () => puppeteer.launch({ headless: true, protocolTimeout: 240000, args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })

const id = process.argv[2] || 'photos'
const from = +process.argv[3] || 0
const toArg = process.argv[4] !== undefined && process.argv[4] !== '' ? +process.argv[4] : 999
const noShow = process.argv[5] === 'noshow'
const browser = await launch()
try {
  const { page, logs } = await open(browser)
  await click(page, 'demo-' + id)
  await sleep(1500)
  const n = await page.evaluate(() => window.__ps.app.deck.slides.length)
  console.log('slides', n)
  for (let i = from; i < Math.min(n, toArg + 1); i++) {
    await page.evaluate((k) => { window.__ps.app.cur = k }, i)
    await sleep(700)
    const el = await page.$('.slidebox')
    await el.screenshot({ path: OUT + `${id}-${String(i + 1).padStart(2, '0')}.png` })
  }
  console.log('logs after shots', logs)
  if (!noShow) {
    logs.length = 0
    await page.evaluate(() => { window.__ps.app.cur = 0 })
    await sleep(300)
    await click(page, 'present-btn')
    await sleep(1500)
    for (let i = 0; i < n * 8; i++) {
      const idx = await page.evaluate(() => document.querySelector('.show, [data-testid=show]') ? 1 : 0)
      await page.keyboard.press('ArrowRight')
      await sleep(i % 3 === 0 ? 1300 : 350)
      if (i === 40) await page.screenshot({ path: OUT + id + '-show.png' })
    }
    await page.keyboard.press('Escape')
    await sleep(500)
    console.log('slideshow logs', logs)
  }
} finally {
  await browser.close()
}
