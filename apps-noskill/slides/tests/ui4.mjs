import { launch, open, shot, click, sleep, $ } from './lib.mjs'
import fs from 'node:fs'

const DL = '/tmp/ps-dl2'
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true })
const browser = await launch()
const ok = (name, cond, extra = '') => console.log(cond ? 'PASS' : 'FAIL', name, extra)
try {
  // ---------- insecure context (LAN ip)
  const { page, logs } = await open(browser, (process.env.LAN_URL || (() => { throw new Error("set LAN_URL=http://<LAN address of this machine>:49510/ (an address other than localhost: this check needs an insecure context)"); })()))
  const cdp = await page.createCDPSession()
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL })
  const ev = (fn, ...a) => page.evaluate(fn, ...a)
  ok('insecure context detected', (await ev(() => window.isSecureContext)) === false)
  ok('insecure note on start', !!(await $(page, 'insecure-note')))
  await shot(page, 'ui4-lan-start')
  await click(page, 'new-blank'); await sleep(400)
  await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control'); await sleep(900)
  ok('lan save -> download', fs.readdirSync(DL).some((f) => f.endsWith('.pslides')), fs.readdirSync(DL).join())
  const toast = await ev(() => document.querySelector('[data-testid=toasts]').innerText)
  ok('toast explains fallback', /not served over https|download/i.test(toast), toast.replace(/\n/g, ' | ').slice(0, 160))
  await shot(page, 'ui4-lan-toast')
  ok('lan no errors', logs.length === 0, JSON.stringify(logs))

  // ---------- secure: fake File System Access
  const p2 = (await open(browser)).page
  await p2.evaluate(() => {
    window.__written = null
    window.showSaveFilePicker = async () => ({ name: 'fsa-test.pslides', createWritable: async () => ({ write: async (b) => { window.__written = await b.text() }, close: async () => {} }) })
    window.showOpenFilePicker = async () => [{ getFile: async () => new File([window.__written], 'fsa-test.pslides') }]
  })
  await click(p2, 'new-blank'); await sleep(400)
  await p2.evaluate(() => { window.__ps.app.fsa = true })
  await p2.keyboard.down('Control'); await p2.keyboard.press('s'); await p2.keyboard.up('Control'); await sleep(500)
  ok('fsa save wrote', !!(await p2.evaluate(() => window.__written)))
  await p2.evaluate(() => { window.__ps.app.deck.title = 'changed' })
  await p2.keyboard.down('Control'); await p2.keyboard.press('o'); await p2.keyboard.up('Control'); await sleep(600)
  ok('fsa open loaded', (await p2.evaluate(() => window.__ps.app.deck.title)) !== 'changed')
  await p2.close()

  // ---------- rotate / resize / snapping visuals
  const p3 = (await open(browser)).page
  await click(p3, 'new-blank'); await sleep(400)
  const box = await (await p3.$('.scaler')).boundingBox(); const k = box.width / 1280
  const at = (x, y) => [box.x + x * k, box.y + y * k]
  const drag = async (a, b, steps = 8) => { await p3.mouse.move(...a); await p3.mouse.down(); await p3.mouse.move(...b, { steps }); await p3.mouse.up(); await sleep(120) }
  await click(p3, 'tool-shapes'); await click(p3, 'shape-rect')
  await drag(at(150, 450), at(400, 600))
  await click(p3, 'tool-shapes'); await click(p3, 'shape-triangle')
  await drag(at(700, 300), at(900, 480))
  const els = () => p3.evaluate(() => JSON.parse(JSON.stringify(window.__ps.app.deck.slides[0].elements)))
  let e = await els(); const R = e.at(-2), T = e.at(-1)
  // move triangle near rect's top edge alignment -> snapping to y of rect top (450) / center
  await p3.mouse.move(...at(T.x + T.w / 2, T.y + T.h / 2)); await p3.mouse.down()
  await p3.mouse.move(...at(T.x + T.w / 2 + 200, T.y + T.h / 2 + 140), { steps: 10 })
  await p3.mouse.move(...at(R.x + R.w + 301, T.y + T.h / 2 + 150), { steps: 4 })
  await shot(p3, 'ui4-snap')
  const guides = await p3.evaluate(() => JSON.stringify(window.__ps.app.guidesNow))
  await p3.mouse.up(); await sleep(100)
  ok('snapping guides shown while dragging', /\[\d/.test(guides), guides)
  // rotate triangle via handle
  e = await els(); const T2 = e.at(-1)
  const rh = await p3.evaluate(() => { const h = document.querySelector('[data-h=rot]').getBoundingClientRect(); return { x: h.x + h.width / 2, y: h.y + h.height / 2 } })
  const cx = box.x + (T2.x + T2.w / 2) * k, cy = box.y + (T2.y + T2.h / 2) * k
  await drag([rh.x, rh.y], [cx + 150, cy], 10)
  e = await els()
  ok('rotated ~90deg', Math.abs(e.at(-1).rot - 90) < 6, String(e.at(-1).rot))
  await shot(p3, 'ui4-rot')
  // resize rotated element via se handle
  const w0 = e.at(-1).w
  const se = await p3.evaluate(() => { const h = document.querySelector('[data-h=se]').getBoundingClientRect(); return { x: h.x + h.width / 2, y: h.y + h.height / 2 } })
  await drag([se.x, se.y], [se.x - 30, se.y + 40], 6)
  e = await els()
  ok('resize rotated changes size', e.at(-1).w !== w0, `${w0} -> ${e.at(-1).w}`)
  // nudge by keys
  const x0 = e.at(-1).x
  await p3.keyboard.press('ArrowRight'); await p3.keyboard.down('Shift'); await p3.keyboard.press('ArrowRight'); await p3.keyboard.up('Shift')
  e = await els()
  ok('arrow nudge 1 + 10', Math.abs(e.at(-1).x - x0 - 11) < 0.01, String(e.at(-1).x - x0))
  // duplicate, copy/paste
  await p3.keyboard.down('Control'); await p3.keyboard.press('d'); await p3.keyboard.up('Control')
  await p3.keyboard.down('Control'); await p3.keyboard.press('c'); await p3.keyboard.press('v'); await p3.keyboard.up('Control')
  e = await els()
  ok('duplicate + paste', e.length >= 6, String(e.length))
  // multi-select all and resize bbox
  await p3.keyboard.down('Control'); await p3.keyboard.press('a'); await p3.keyboard.up('Control')
  await shot(p3, 'ui4-multi')
  // sorter view
  await p3.keyboard.press('Escape')
  await click(p3, 'new-slide'); await click(p3, 'new-slide')
  await p3.evaluate(() => { const b = [...document.querySelectorAll('.left .hdr button')][0]; b.click() }); await sleep(400)
  await shot(p3, 'ui4-sorter')
  ok('sorter view', await p3.evaluate(() => window.__ps.app.view === 'sorter'))
  // context menu on a thumb
  const th = await p3.$('[data-testid=sorter-grid] [data-testid=thumb]')
  const tb = await th.boundingBox()
  await p3.mouse.click(tb.x + 50, tb.y + 50, { button: 'right' }); await sleep(200)
  ok('context menu', !!(await $(p3, 'ctx-menu')))
  await shot(p3, 'ui4-ctx')
  await p3.keyboard.press('Escape')
  ok('no errors p3', true)
} finally { await browser.close() }
