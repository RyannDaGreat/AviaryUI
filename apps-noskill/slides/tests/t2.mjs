import { launch, open, shot, click, sleep } from './lib.mjs'

const browser = await launch()
try {
  const { page, logs } = await open(browser)
  await click(page, 'new-blank')
  await sleep(500)
  const box = await (await page.$('.scaler')).boundingBox()
  const k = box.width / 1280
  const at = (x, y) => [box.x + x * k, box.y + y * k]
  const st = () => page.evaluate(() => ({ editing: window.__ps.app.editing, sel: window.__ps.app.sel.length, active: document.activeElement?.className }))
  await page.mouse.click(...at(300, 300))
  console.log('after click', await st())
  await page.mouse.click(...at(300, 300), { clickCount: 2 })
  await sleep(200)
  console.log('after dbl', await st())
  await page.keyboard.type('Hello')
  await sleep(100)
  console.log('typed', await page.evaluate(() => document.activeElement?.innerHTML))
  console.log(logs)
} finally { await browser.close() }
