import { launch, open, shot, click, sleep, $ } from './lib.mjs'

const browser = await launch()
const ok = (name, cond, extra = '') => console.log(cond ? 'PASS' : 'FAIL', name, extra)
try {
  const { page, logs } = await open(browser)
  const ev = (fn, ...a) => page.evaluate(fn, ...a)
  await click(page, 'new-blank'); await sleep(400)
  const box = await (await page.$('.scaler')).boundingBox(); const k = box.width / 1280
  const at = (x, y) => [box.x + x * k, box.y + y * k]
  const drag = async (a, b, steps = 8) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps }); await page.mouse.up(); await sleep(120) }
  const els = () => ev(() => JSON.parse(JSON.stringify(window.__ps.app.deck.slides[0].elements)))

  // text undo
  await page.mouse.click(...at(300, 300), { count: 2 }); await sleep(200)
  await page.keyboard.type('Undo me'); await page.keyboard.press('Escape'); await sleep(100)
  let e = await els()
  ok('typed', /Undo me/.test(e[0].html))
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control'); await sleep(100)
  e = await els()
  ok('undo text edit', !/Undo me/.test(e[0].html), e[0].html)

  // table col resize
  await click(page, 'tool-table'); await click(page, 'table-3x3'); await sleep(200)
  e = await els()
  const T = e.at(-1)
  const h = await ev(() => { const r = document.querySelector('[data-h="col:1"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
  await drag([h.x, h.y], [h.x + 50, h.y])
  e = await els()
  ok('table col resized', e.at(-1).cols[0] > T.cols[0] + 30 && Math.abs(e.at(-1).cols.reduce((a, b) => a + b) - T.w) < 1, JSON.stringify(e.at(-1).cols))
  const rh = await ev(() => { const r = document.querySelector('[data-h="row:1"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
  await drag([rh.x, rh.y], [rh.x, rh.y + 30])
  e = await els()
  ok('table row resized', e.at(-1).rows[0] > T.rows[0] + 20 && e.at(-1).h > T.h + 20, JSON.stringify(e.at(-1).rows))
  await page.keyboard.press('Delete')

  // connector click selects
  await click(page, 'tool-connector'); await click(page, 'conn-curve')
  await drag(at(300, 250), at(700, 450), 8)
  e = await els()
  const C = e.at(-1)
  ok('curve connector made', C.type === 'connector' && C.kind === 'curve')
  await page.keyboard.press('Escape')
  await page.mouse.click(...at(1100, 600)) // deselect
  ok('deselected', (await ev(() => window.__ps.app.sel.length)) === 0)
  // click on the middle of the curve (symmetric s-curve passes through centre)
  await page.mouse.click(...at(500, 350)); await sleep(100)
  ok('click on connector selects it', (await ev(() => window.__ps.app.sel[0])) === C.id)
  await shot(page, 'ui6-conn')
  await page.keyboard.press('Delete')

  // shape with text typed via Enter
  await click(page, 'tool-shapes'); await click(page, 'shape-star5')
  await page.mouse.click(...at(900, 200))
  await sleep(100)
  await page.keyboard.press('Enter'); await sleep(100)
  await page.keyboard.type('Star!'); await page.keyboard.press('Escape')
  e = await els()
  ok('text inside shape', /Star!/.test(e.at(-1).html))
  // text box tool click
  await click(page, 'tool-text')
  await page.mouse.click(...at(200, 560)); await sleep(150)
  await page.keyboard.type('A fresh text box that is quite long and should wrap or grow nicely'); await page.keyboard.press('Escape'); await sleep(200)
  e = await els()
  ok('text box created + autoH', e.at(-1).type === 'text' && e.at(-1).h > 40, JSON.stringify([e.at(-1).w, e.at(-1).h]))
  await shot(page, 'ui6-final')
  ok('no errors', logs.length === 0, JSON.stringify(logs))
} finally { await browser.close() }
