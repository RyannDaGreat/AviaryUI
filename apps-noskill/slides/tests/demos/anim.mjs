// Present a given slide of a demo and screenshot after each step.  usage: node tests/demos/anim.mjs tour 9 5
import puppeteer from 'puppeteer'
import { open, click, sleep, OUT } from '../lib.mjs'
const [id = 'tour', idx = '9', steps = '5'] = process.argv.slice(2)
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  const { page, logs } = await open(browser)
  await click(page, 'demo-' + id)
  await sleep(1200)
  await page.evaluate((i) => { window.__ps.app.cur = i }, +idx)
  await sleep(500)
  await click(page, 'present-btn')
  await sleep(2500)
  await page.screenshot({ path: OUT + `anim-${id}-${idx}-0.png` })
  for (let k = 1; k <= +steps; k++) {
    await page.keyboard.press('ArrowRight')
    await sleep(3500)
    await page.screenshot({ path: OUT + `anim-${id}-${idx}-${k}.png` })
  }
  console.log('logs', logs)
} finally { await browser.close() }
