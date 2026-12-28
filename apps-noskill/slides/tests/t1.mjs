import { launch, open, shot, click, sleep, $ } from './lib.mjs'

const browser = await launch()
try {
  const { page, logs } = await open(browser)
  await click(page, 'new-blank')
  await sleep(500)
  const ps = (fn, ...a) => page.evaluate(fn, ...a)
  // geometry of slide box
  const box = await (await page.$('.scaler')).boundingBox()
  console.log('scaler', box)
  const k = box.width / 1280
  const at = (x, y) => [box.x + x * k, box.y + y * k]
  // double click title placeholder to edit
  await page.mouse.click(...at(300, 300), { clickCount: 2 })
  await sleep(300)
  await page.keyboard.type('Penguins rule the ice')
  await shot(page, 't1-editing')
  await page.keyboard.down('Control'); await page.keyboard.press('b'); await page.keyboard.up('Control')
  await page.keyboard.type(' bold!')
  await page.keyboard.press('Escape')
  await sleep(200)
  console.log('html', await ps(() => window.__ps.app.deck.slides[0].elements[0].html))
  // draw a shape
  await click(page, 'tool-shapes'); await sleep(100)
  await click(page, 'shape-ellipse')
  await page.mouse.move(...at(700, 450)); await page.mouse.down(); await page.mouse.move(...at(900, 600), { steps: 5 }); await page.mouse.up()
  await sleep(200)
  await shot(page, 't1-shape')
  console.log('sel', await ps(() => window.__ps.app.sel.length), await ps(() => JSON.stringify(window.__ps.app.deck.slides[0].elements.at(-1)).slice(0, 200)))
  // drag it
  await page.mouse.move(...at(800, 525)); await page.mouse.down(); await page.mouse.move(...at(900, 560), { steps: 6 }); await page.mouse.up()
  await sleep(200)
  await shot(page, 't1-moved')
  // undo
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control')
  await sleep(100)
  console.log('after undo', await ps(() => { const e = window.__ps.app.deck.slides[0].elements.at(-1); return e.x + ',' + e.y }))
  console.log(logs)
} finally { await browser.close() }
