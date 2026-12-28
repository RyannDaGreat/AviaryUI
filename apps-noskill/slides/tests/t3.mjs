import { launch, open, shot, click, sleep, $ } from './lib.mjs'

const browser = await launch()
try {
  const { page, logs } = await open(browser)
  await click(page, 'new-blank'); await sleep(400)
  const ev = (fn, ...a) => page.evaluate(fn, ...a)
  const st = () => ev(() => ({ editing: window.__ps.app.editing, cell: JSON.stringify(window.__ps.app.editingCell), sel: window.__ps.app.sel.length, active: document.activeElement?.className }))
  await click(page, 'tool-table'); await click(page, 'table-3x3'); await sleep(200)
  const tb = await ev(() => { const r = document.querySelector('.stage .el.table').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
  console.log(tb)
  await ev(() => { window.addEventListener('dblclick', (e) => console.log('DBL', e.target.tagName, e.target.className), true) })
  page.on('console', (m) => console.log('PAGE', m.text()))
  await page.mouse.click(tb.x + tb.w * 0.5, tb.y + tb.h * 0.9)
  console.log('c1', await st())
  await page.mouse.click(tb.x + tb.w * 0.5, tb.y + tb.h * 0.9, { clickCount: 2 })
  await sleep(200)
  console.log('c2', await st())
  await page.keyboard.type('Cell text')
  console.log(await ev(() => document.querySelector('.tx-in.editing')?.innerHTML))
  await page.keyboard.press('Escape'); await sleep(150)
  console.log(await ev(() => JSON.stringify(window.__ps.app.deck.slides[0].elements.at(-1).cells)))

  // font size inline
  await page.keyboard.press('Delete')
  await page.mouse.click(300, 400)
  console.log(logs)
} finally { await browser.close() }
