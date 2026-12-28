import { launch, open, shot, click, sleep, $ } from './lib.mjs'
import zlib from 'node:zlib'
import fs from 'node:fs'

function png(w, h) {
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0
    for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = (x * 255) / w; raw[o + 1] = (y * 255) / h; raw[o + 2] = 160 }
  }
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0 }
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
fs.writeFileSync('/tmp/test-img.png', png(400, 300))

const browser = await launch()
const ok = (name, cond, extra = '') => console.log(cond ? 'PASS' : 'FAIL', name, extra)
try {
  const { page, logs } = await open(browser)
  await click(page, 'new-blank'); await sleep(400)
  const ev = (fn, ...a) => page.evaluate(fn, ...a)
  const box = await (await page.$('.scaler')).boundingBox()
  const k = box.width / 1280
  const at = (x, y) => [box.x + x * k, box.y + y * k]
  const els = () => ev(() => JSON.parse(JSON.stringify(window.__ps.app.deck.slides[window.__ps.app.cur].elements)))
  const drag = async (a, b, steps = 8) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps }); await page.mouse.up(); await sleep(120) }

  // two shapes
  await click(page, 'tool-shapes'); await click(page, 'shape-roundRect')
  await drag(at(150, 500), at(350, 620))
  await click(page, 'tool-shapes'); await click(page, 'shape-ellipse')
  await drag(at(800, 480), at(1000, 620))
  let e = await els()
  const A = e.at(-2), B = e.at(-1)
  ok('2 shapes drawn', A.shape === 'roundRect' && B.shape === 'ellipse')

  // connector from A right site to B left site
  await click(page, 'tool-connector'); await click(page, 'conn-elbow')
  await drag(at(A.x + A.w, A.y + A.h / 2), at(B.x, B.y + B.h / 2), 10)
  e = await els()
  const C = e.at(-1)
  ok('connector glued', C.type === 'connector' && C.from?.id === A.id && C.to?.id === B.id && C.kind === 'elbow', JSON.stringify({ f: C.from, t: C.to }))
  await shot(page, 'ui2-conn')
  // move shape A, connector should follow
  await drag(at(A.x + 60, A.y + 40), at(A.x + 60, A.y - 160), 8)
  e = await els()
  const C2 = e.at(-1)
  ok('connector follows moved shape', Math.abs(C2.p1.y - (e.find((x) => x.id === A.id).y + A.h / 2)) < 1, JSON.stringify(C2.p1))
  await shot(page, 'ui2-conn-moved')

  // select both shapes with shift, align, group
  await page.mouse.click(...at(A.x + 60, A.y - 160 + 40))
  await page.keyboard.down('Shift'); await page.mouse.click(...at(B.x + 100, B.y + 70)); await page.keyboard.up('Shift')
  ok('multi select', (await ev(() => window.__ps.app.sel.length)) === 2)
  await click(page, 'al-bottom'); await sleep(100)
  e = await els()
  const a1 = e.find((x) => x.id === A.id), b1 = e.find((x) => x.id === B.id)
  ok('align bottom', Math.abs(a1.y + a1.h - (b1.y + b1.h)) < 1, `${a1.y + a1.h} ${b1.y + b1.h}`)
  await page.keyboard.down('Control'); await page.keyboard.press('g'); await page.keyboard.up('Control'); await sleep(100)
  e = await els()
  ok('grouped', e.some((x) => x.type === 'group' && x.children.length === 2))
  await shot(page, 'ui2-group')
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('g'); await page.keyboard.up('Shift'); await page.keyboard.up('Control'); await sleep(100)
  e = await els()
  ok('ungrouped', !e.some((x) => x.type === 'group'))

  // z-order
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press(']'); await page.keyboard.up('Shift'); await page.keyboard.up('Control')
  e = await els()
  ok('bring to front', e.at(-1).id === a1.id || e.at(-1).id === b1.id)

  // image import
  const inp = await page.$('#img-input')
  await inp.uploadFile('/tmp/test-img.png'); await sleep(500)
  e = await els()
  const img = e.at(-1)
  ok('image imported', img.type === 'image' && img.w > 100, JSON.stringify([img.w, img.h]))
  await shot(page, 'ui2-image')
  // crop mode via dblclick
  await page.mouse.click(...at(img.x + img.w / 2, img.y + img.h / 2), { count: 2 }); await sleep(200)
  ok('crop mode on', (await ev(() => window.__ps.app.cropping)) === img.id)
  await shot(page, 'ui2-crop')
  // drag west crop handle inward
  const hw = await ev(() => { const h = document.querySelector('[data-crop="w"]').getBoundingClientRect(); return { x: h.x + h.width / 2, y: h.y + h.height / 2 } })
  await drag([hw.x, hw.y], [hw.x + 60 * k * 1.0 + 40, hw.y], 6)
  e = await els()
  const img2 = e.at(-1)
  ok('crop applied', img2.crop.l > 0.05 && img2.w < img.w, JSON.stringify(img2.crop))
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
  await shot(page, 'ui2-cropped')
  // delete image + undo restores
  await page.mouse.click(...at(img2.x + img2.w / 2, img2.y + img2.h / 2))
  await page.keyboard.press('Delete'); await sleep(100)
  e = await els()
  ok('image deleted', !e.some((x) => x.type === 'image'))
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control'); await sleep(100)
  e = await els()
  ok('undo restores image', e.some((x) => x.type === 'image'))
  await page.keyboard.down('Control'); await page.keyboard.press('y'); await page.keyboard.up('Control'); await sleep(100)
  e = await els()
  ok('redo deletes again', !e.some((x) => x.type === 'image'))

  // slides
  await page.keyboard.down('Control'); await page.keyboard.press('m'); await page.keyboard.up('Control'); await sleep(150)
  ok('new slide', (await ev(() => window.__ps.app.deck.slides.length)) === 2)
  await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('d'); await page.keyboard.up('Shift'); await page.keyboard.up('Control'); await sleep(150)
  ok('dup slide', (await ev(() => window.__ps.app.deck.slides.length)) === 3)
  // drag reorder: drag thumb 3 above thumb 1
  const th = await page.$$('[data-testid=thumbs] [data-testid=thumb]')
  const b3 = await th[2].boundingBox(), b1x = await th[0].boundingBox()
  const idsBefore = await ev(() => window.__ps.app.deck.slides.map((s) => s.id))
  await drag([b3.x + 60, b3.y + 30], [b1x.x + 60, b1x.y + 5], 10)
  const idsAfter = await ev(() => window.__ps.app.deck.slides.map((s) => s.id))
  ok('slide drag reorder', idsAfter[0] === idsBefore[2] && idsAfter[1] === idsBefore[0], JSON.stringify([idsBefore, idsAfter]))
  await shot(page, 'ui2-slides')
  ok('no errors', logs.length === 0, JSON.stringify(logs))
} finally { await browser.close() }
