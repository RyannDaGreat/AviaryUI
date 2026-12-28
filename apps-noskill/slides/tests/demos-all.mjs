import { launch, open, shot, click, sleep, $, OUT } from './lib.mjs'
import fs from 'node:fs'

const ids = (process.env.DEMOS || 'launch,science,photos,tour').split(',')
const DL = '/tmp/ps-dl3'
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true })
const browser = await launch()
const ok = (name, cond, extra = '') => console.log(cond ? 'PASS' : 'FAIL', name, extra)
try {
  for (const id of ids) {
    const { page, logs } = await open(browser)
    const cdp = await page.createCDPSession()
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL })
    const ev = (fn, ...a) => page.evaluate(fn, ...a)
    await click(page, 'demo-' + id); await page.waitForFunction(() => window.__ps.app.deck, { timeout: 8000 }).catch(async () => { console.log('NO DECK', logs, await page.evaluate(() => document.querySelector('[data-testid=toasts]')?.innerText)) }); await sleep(700)
    const n = await ev(() => window.__ps.app.deck.slides.length)
    ok(`${id}: opened`, n > 5, `${n} slides`)
    // screenshot every slide
    for (let i = 0; i < n; i++) {
      await ev((i) => { window.__ps.app.cur = i; window.__ps.app.sel = [] }, i); await sleep(350)
      const el = await page.$('.slidebox')
      await el.screenshot({ path: `${OUT}demo-${id}-${String(i + 1).padStart(2, '0')}.png` })
    }
    // run slideshow
    await ev(() => { window.__ps.app.cur = 0 })
    await page.keyboard.press('F5'); await sleep(1200)
    let steps = 0
    for (let i = 0; i < 160; i++) {
      const mode = await ev(() => window.__ps.app.mode)
      if (mode !== 'show') break
      await page.keyboard.press('ArrowRight'); steps++
      await sleep(i % 3 === 0 ? 900 : 350)
    }
    const mode = await ev(() => window.__ps.app.mode)
    ok(`${id}: slideshow ran to end`, mode === 'edit', `steps=${steps} mode=${mode}`)
    // pptx
    await ev(() => { window.__ps.app.fsa = false })
    await click(page, 'menu-file'); await sleep(120)
    const items = await page.$$('[data-testid="dd-file"] .it')
    for (const it of items) if ((await it.evaluate((x) => x.innerText)).includes('PowerPoint')) { await it.click(); break }
    await sleep(4500)
    const f = fs.readdirSync(DL).filter((x) => x.endsWith('.pptx'))
    ok(`${id}: pptx export`, f.length > 0, f.join())
    if (f.length) { fs.renameSync(DL + '/' + f.at(-1), `${DL}/${id}.pptx`) }
    // save + reload round trip
    await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control'); await sleep(1200)
    const sv = fs.readdirSync(DL).find((x) => x.endsWith('.pslides'))
    ok(`${id}: saved`, !!sv)
    if (sv) {
      fs.renameSync(DL + '/' + sv, `${DL}/${id}.pslides`)
      const before = await ev(() => JSON.stringify(window.__ps.app.deck))
      await ev(() => { window.__ps.app.deck.title = 'x' })
      await (await page.$('#open-input')).uploadFile(`${DL}/${id}.pslides`); await sleep(900)
      const after = await ev(() => JSON.stringify(window.__ps.app.deck))
      ok(`${id}: save/load round-trip identical`, before === after, `${before.length} vs ${after.length}`)
    }
    ok(`${id}: no console errors`, logs.length === 0, JSON.stringify(logs).slice(0, 400))
    await page.close()
  }
} finally { await browser.close() }
