import { launch, open, shot, click, sleep, $, loadQuick } from './lib.mjs'
import fs from 'node:fs'

const DL = '/tmp/ps-dl'
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true })
const browser = await launch()
const ok = (name, cond, extra = '') => console.log(cond ? 'PASS' : 'FAIL', name, extra)
try {
  const { page, logs } = await open(browser)
  const cdp = await page.createCDPSession()
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL })
  const ev = (fn, ...a) => page.evaluate(fn, ...a)
  const key = async (k, mods = []) => { for (const m of mods) await page.keyboard.down(m); await page.keyboard.press(k); for (const m of mods.reverse()) await page.keyboard.up(m) }
  const menu = async (id, label) => {
    await click(page, 'menu-' + id); await sleep(100)
    const items = await page.$$(`[data-testid="dd-${id}"] .it`)
    for (const it of items) { const t = await it.evaluate((n) => n.innerText); if (t.includes(label)) { await it.click(); await sleep(200); return true } }
    throw new Error('no menu item ' + label)
  }
  await loadQuick(page)
  await menu('help', 'Keyboard shortcuts'); await sleep(200)
  ok('shortcuts dialog', !!(await $(page, 'shortcuts-dialog')))
  await shot(page, 'ui3-shortcuts')
  await key('Escape')

  // ---- animations on slide 2
  await ev(() => { window.__ps.app.cur = 1 }); await sleep(200)
  const thumbs = await page.$$('[data-testid=thumbs] [data-testid=thumb]')
  await thumbs[1].click(); await sleep(200)
  const shapeId = await ev(() => window.__ps.app.deck.slides[1].elements.find((e) => e.type === 'shape').id)
  await ev((id) => { window.__ps.app.sel = [id] }, shapeId)
  await click(page, 'tab-animate'); await sleep(150)
  await click(page, 'add-emph-pulse'); await sleep(100)
  await click(page, 'add-out-fade'); await sleep(100)
  let anims = await ev(() => JSON.parse(JSON.stringify(window.__ps.app.deck.slides[1].anims)))
  ok('anims added', anims.length === 3 && anims[1].fx === 'pulse' && anims[2].kind === 'out', anims.map((a) => a.fx).join())
  await click(page, 'timing-toggle'); await sleep(300)
  ok('timing pane', !!(await $(page, 'timing-pane')))
  await shot(page, 'ui3-timing')
  // change trigger of selected animation
  await ev(() => { const s = document.querySelector('[data-testid=anim-trigger]'); s.value = 'after'; s.dispatchEvent(new Event('change', { bubbles: true })) }); await sleep(100)
  anims = await ev(() => JSON.parse(JSON.stringify(window.__ps.app.deck.slides[1].anims)))
  ok('trigger changed', anims[2].trigger === 'after')
  // drag a timeline bar
  const bar = await ev(() => { const b = document.querySelectorAll('.tbar')[1].getBoundingClientRect(); return { x: b.x + 20, y: b.y + 8 } })
  await page.mouse.move(bar.x, bar.y); await page.mouse.down(); await page.mouse.move(bar.x + 60, bar.y, { steps: 5 }); await page.mouse.up(); await sleep(100)
  anims = await ev(() => JSON.parse(JSON.stringify(window.__ps.app.deck.slides[1].anims)))
  ok('timing bar drag changes delay', anims[1].delay > 0, String(anims[1].delay))
  await click(page, 'anim-preview'); await sleep(900)
  await shot(page, 'ui3-preview')
  await click(page, 'anim-preview'); await sleep(200)
  await click(page, 'timing-toggle')

  // ---- transitions
  await click(page, 'tab-slide'); await sleep(150)
  await click(page, 'tr-push'); await click(page, 'tr-all'); await sleep(100)
  ok('transition applied to all', await ev(() => window.__ps.app.deck.slides.every((s) => s.transition.type === 'push')))
  await shot(page, 'ui3-slidepanel')
  // layout switch
  await click(page, 'layout-Two Content'); await sleep(200)
  ok('layout switched', await ev(() => window.__ps.app.deck.slides[1].layout.endsWith('two')))
  await key('z', ['Control'])
  // theme
  await click(page, 'theme-Midnight'); await sleep(250)
  await shot(page, 'ui3-theme')
  ok('theme applied', await ev(() => window.__ps.app.deck.theme.name === 'Midnight'))
  await key('z', ['Control'])

  // ---- master view
  await menu('view', 'Slide master view'); await sleep(300)
  ok('master view', await ev(() => window.__ps.app.view === 'master'))
  await shot(page, 'ui3-master')
  // click the master slide and add a decor shape via drawing
  await click(page, 'tool-shapes'); await click(page, 'shape-star5')
  const box = await (await page.$('.scaler')).boundingBox(); const kk = box.width / 1280
  await page.mouse.move(box.x + 1100 * kk, box.y + 40 * kk); await page.mouse.down(); await page.mouse.move(box.x + 1170 * kk, box.y + 110 * kk, { steps: 4 }); await page.mouse.up(); await sleep(200)
  await shot(page, 'ui3-master2')
  await click(page, 'close-master'); await sleep(300)
  ok('master back to edit', await ev(() => window.__ps.app.view === 'edit'))
  await shot(page, 'ui3-after-master')

  // ---- slideshow
  await key('F5'); await sleep(900)
  ok('show mode', await ev(() => window.__ps.app.mode === 'show'))
  await shot(page, 'ui3-show1')
  await key('ArrowRight'); await sleep(1200)
  await shot(page, 'ui3-show2')
  await key('ArrowRight'); await sleep(1200)
  await key('ArrowRight'); await sleep(1500)
  await shot(page, 'ui3-show3')
  await key('ArrowLeft'); await sleep(900)
  await key('Escape'); await sleep(300)
  ok('left show', await ev(() => window.__ps.app.mode === 'edit'))

  // ---- presenter
  await click(page, 'presenter-btn'); await sleep(900)
  ok('presenter mode', !!(await $(page, 'presenter')))
  await shot(page, 'ui3-presenter')
  const notes = await ev(() => document.querySelector('[data-testid=pv-notes]').innerText)
  ok('presenter notes', notes.length > 0, notes.slice(0, 40))
  await key('ArrowRight'); await sleep(900)
  await click(page, 'pv-exit'); await sleep(300)

  // ---- save / load (download fallback)
  await ev(() => { window.__ps.app.fsa = false })
  await ev(() => { document.querySelector('[data-testid=deck-title]').focus() })
  await key('s', ['Control']); await sleep(800)
  const files = fs.readdirSync(DL)
  ok('download save', files.some((f) => f.endsWith('.pslides')), files.join())
  const saved = fs.readFileSync(DL + '/' + files.find((f) => f.endsWith('.pslides')), 'utf8')
  const parsed = JSON.parse(saved)
  ok('saved json', parsed.slides.length === 3 && parsed.theme && parsed.masters.length >= 1)
  // load via file input
  await page.evaluate(() => { window.__ps.app.deck.title = 'CHANGED' })
  const inp = await page.$('#open-input')
  await inp.uploadFile(DL + '/' + files.find((f) => f.endsWith('.pslides'))); await sleep(600)
  ok('loaded from file input', await ev(() => window.__ps.app.deck.slides.length === 3 && window.__ps.app.deck.title !== 'CHANGED'))
  // pptx export
  await ev(() => { window.__ps.app.sel = [] })
  await menu('file', 'Export PowerPoint'); await sleep(2500)
  const f2 = fs.readdirSync(DL)
  ok('pptx exported', f2.some((f) => f.endsWith('.pptx')), f2.join())
  if (f2.some((f) => f.endsWith('.pptx'))) { const b = fs.readFileSync(DL + '/' + f2.find((f) => f.endsWith('.pptx'))); ok('pptx is zip', b[0] === 0x50 && b[1] === 0x4b, String(b.length)) }
  ok('no errors', logs.length === 0, JSON.stringify(logs))
} finally { await browser.close() }
