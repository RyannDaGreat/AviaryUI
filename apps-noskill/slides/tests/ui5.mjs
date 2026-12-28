import { launch, open, shot, click, sleep, $, loadQuick } from './lib.mjs'
import fs from 'node:fs'

const browser = await launch()
const ok = (name, cond, extra = '') => console.log(cond ? 'PASS' : 'FAIL', name, extra)
try {
  const { page, logs } = await open(browser)
  const ev = (fn, ...a) => page.evaluate(fn, ...a)
  await loadQuick(page)
  // ---- PDF (print) export
  await ev(() => { window.__ps.app.printing = true }); await sleep(500)
  await page.emulateMediaType('print')
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true })
  fs.writeFileSync('/tmp/ps-test.pdf', pdf)
  const txt = Buffer.from(pdf).toString('latin1')
  const pages = (txt.match(/\/Type\s*\/Page[^s]/g) || []).length
  ok('pdf pages == slides', pages === 3, `pages=${pages} bytes=${pdf.length}`)
  await page.emulateMediaType('screen')
  await ev(() => { window.__ps.app.printing = false })

  // ---- audience window sync
  await click(page, 'presenter-btn'); await sleep(800)
  await click(page, 'open-audience'); await sleep(2500)
  console.log('toasts:', await ev(() => document.querySelector('[data-testid=toasts]').innerText))
  const pgs = await browser.pages(); console.log('pages', pgs.length, pgs.map((p) => p.url()))
  const aud = pgs.find((p) => p.url().includes('show=1'))
  ok('audience window opened', !!aud)
  if (aud) {
    await aud.setViewport({ width: 1000, height: 600 })
    await sleep(2500)
    const txt1 = await aud.evaluate(() => document.querySelector('[data-testid=show-counter]')?.innerText)
    ok('audience shows deck', /1 \/ 3/.test(txt1 || ''), String(txt1))
    await page.keyboard.press('ArrowRight'); await sleep(1800)
    await page.keyboard.press('ArrowRight'); await sleep(1500)
    const txt2 = await aud.evaluate(() => document.querySelector('[data-testid=show-counter]')?.innerText)
    ok('audience follows presenter', /(2|3) \/ 3/.test(txt2 || ''), String(txt2))
    await aud.screenshot({ path: new URL('./shots/ui5-audience.png', import.meta.url).pathname })
    await aud.close()
  }
  await shot(page, 'ui5-presenter')
  await click(page, 'pv-exit')
  ok('no errors', logs.length === 0, JSON.stringify(logs))
} finally { await browser.close() }
