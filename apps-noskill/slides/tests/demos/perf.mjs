import puppeteer from 'puppeteer'
import { BASE, sleep, click, OUT } from '../lib.mjs'
const id = process.argv[2] || 'photos'
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1500, height: 900 })
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
  await page.goto(BASE, { waitUntil: 'load' })
  await sleep(500)
  let t = Date.now()
  await click(page, 'demo-' + id)
  console.log('open click', Date.now() - t); t = Date.now()
  await sleep(2000)
  for (const k of [0, 1, 2]) {
    t = Date.now()
    await page.evaluate((i) => { window.__ps.app.cur = i }, k)
    await sleep(500)
    const el = await page.$('.slidebox')
    await el.screenshot({ path: OUT + `perf-${k}.png` })
    console.log('slide', k, Date.now() - t, 'ms')
  }
} finally { await browser.close() }
