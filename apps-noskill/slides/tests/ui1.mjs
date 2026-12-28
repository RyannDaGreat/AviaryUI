import { launch, open, shot, click, sleep, $ } from './lib.mjs'

const browser = await launch()
const results = []
const ok = (name, cond, extra = '') => { results.push([cond ? 'PASS' : 'FAIL', name, extra]); console.log(cond ? 'PASS' : 'FAIL', name, extra) }
try {
  const { page, logs } = await open(browser)
  await click(page, 'new-blank'); await sleep(400)
  const ev = (fn, ...a) => page.evaluate(fn, ...a)
  const box = await (await page.$('.scaler')).boundingBox()
  const k = box.width / 1280
  const at = (x, y) => [box.x + x * k, box.y + y * k]
  const dbl = async (x, y) => { await page.mouse.click(...at(x, y), { count: 2 }); await sleep(150) }
  const el0 = () => ev(() => JSON.parse(JSON.stringify(window.__ps.app.deck.slides[window.__ps.app.cur].elements)))

  // --- text editing with live formatting
  await dbl(300, 300)
  await page.keyboard.type('Penguins rule')
  await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control')
  await click(page, 'fmt-italic')
  console.log('state', await ev(() => JSON.stringify(window.__ps.app.fmtLive)), await ev(() => document.querySelector('.tx-in.editing')?.innerHTML))
  await ev(() => { const i = document.querySelector('[data-testid=size-input]'); i.value = 60; i.dispatchEvent(new Event('change', { bubbles: true })) })
  await sleep(150)
  await page.keyboard.press('Escape'); await sleep(150)
  let els = await el0()
  ok('rich text italic + size inline', /<i>/.test(els[0].html) && /font-size:60px/.test(els[0].html), els[0].html)
  await shot(page, 'ui1-text')

  // subtitle bullets via toolbar (not editing => whole element)
  await dbl(300, 480)
  await page.keyboard.type('First point')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Second point')
  await click(page, 'fmt-bullets')
  await page.keyboard.press('Escape'); await sleep(150)
  els = await el0()
  ok('bullets via toolbar in edit', /data-l="bullet"/.test(els[1].html), els[1].html)
  await shot(page, 'ui1-bullets')

  // numbering whole element
  await page.keyboard.press('Escape'); await page.mouse.click(...at(1000, 120)); await page.mouse.click(...at(300, 480)); await sleep(100)
  await click(page, 'fmt-numbers')
  els = await el0()
  ok('numbering whole element', els[1].style.list === 'number', JSON.stringify(els[1].style))

  // --- table
  await click(page, 'tool-table'); await click(page, 'table-3x3'); await sleep(200)
  els = await el0()
  ok('table inserted', els.at(-1).type === 'table')
  const tb = await ev(() => { const r = document.querySelector('.stage .el.table').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
  await page.mouse.click(tb.x + tb.w * 0.5, tb.y + tb.h * 0.9, { count: 2 })
  await sleep(200)
  await page.keyboard.type('Cell text')
  await page.keyboard.press('Escape'); await sleep(150)
  els = await el0()
  ok('table cell edit', els.at(-1).cells.flat().some((c) => /Cell text/.test(c.html)))
  await shot(page, 'ui1-table')
  await page.keyboard.press('Delete'); await sleep(100)

  // --- chart
  await click(page, 'tool-chart'); await click(page, 'chart-line'); await sleep(300)
  ok('chart dialog open', !!(await $(page, 'chart-dialog')))
  await shot(page, 'ui1-chartdlg')
  const v = await $(page, 'val-0-0')
  await v.focus(); await page.evaluate((e) => e.select(), v); await page.keyboard.type('40'); await sleep(100)
  await click(page, 'add-row'); await sleep(100)
  await click(page, 'chart-done'); await sleep(200)
  els = await el0()
  const ch = els.at(-1)
  ok('chart data edited', ch.type === 'chart' && ch.series[0].vals[0] === 40 && ch.cats.length === 5, JSON.stringify(ch.series[0].vals))
  await click(page, 'ct-pie'); await sleep(200)
  await shot(page, 'ui1-pie')
  await click(page, 'ct-bar'); await sleep(200)
  await shot(page, 'ui1-bar')
  ok('no errors', logs.length === 0, JSON.stringify(logs))
} finally { await browser.close() }
