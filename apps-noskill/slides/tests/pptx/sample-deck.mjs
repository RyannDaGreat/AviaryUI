// Builds a sample deck that exercises every element type / feature of the exporter.
import zlib from 'node:zlib'
import { newText, newShape, newImage, newConnector, newTable, newChart, newGroup, newSlide, uid, clone } from '../../src/lib/model.js'
import { buildMaster, THEMES } from '../../src/lib/themes.js'

// ---- tiny PNG generator (RGB, gradient) ----------------------------------------------------------
function crc32(buf) {
  let c, crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
export function makePng(w = 120, h = 80) {
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3
      const border = x < 4 || y < 4 || x >= w - 4 || y >= h - 4
      raw[o] = border ? 255 : Math.round((x / w) * 255)
      raw[o + 1] = border ? 255 : Math.round((y / h) * 255)
      raw[o + 2] = border ? 0 : 160
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
  return 'data:image/png;base64,' + png.toString('base64')
}
const SVG = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120"><rect width="200" height="120" fill="#14b8a6"/><circle cx="100" cy="60" r="40" fill="#fff"/></svg>').toString('base64')

export function buildSampleDeck() {
  const theme = clone(THEMES[0])
  const m1 = buildMaster('clean', 'm1')
  const m2 = buildMaster('plain', 'm2')
  const deck = { v: 1, title: 'Penguin <Sample> & Co', w: 1280, h: 720, theme, masters: [m1, m2], slides: [], assets: { png1: makePng(), svg1: SVG } }
  const L = (m, k) => m.layouts.find((l) => l.id === `${m.id}-${k}`)
  const phOf = (l, type, n = 0) => l.placeholders.filter((p) => p.type === type)[n]
  const fromPh = (ph, html, o = {}) => newText({ ph: ph.id, x: ph.x, y: ph.y, w: ph.w, h: ph.h, html, style: {}, ...o })
  const S = (layout, o) => { const s = newSlide(layout.id, o); deck.slides.push(s); return s }

  // 1 title ----------------------------------------------------------------------------------------
  const lt = L(m1, 'title')
  const s1 = S(lt, { notes: 'Speaker notes for slide 1.\nSecond line & <special> chars.', transition: { type: 'fade', dir: 'left', dur: 700 } })
  s1.elements.push(fromPh(phOf(lt, 'title'), '<p>Penguin <b>Slides</b> export</p>'))
  s1.elements.push(fromPh(phOf(lt, 'subtitle'), '<p>A <i>sample</i> deck &amp; test</p>'))

  // 2 rich text -------------------------------------------------------------------------------------
  const lc = L(m1, 'content')
  const s2 = S(lc, { notes: 'Rich text slide notes', transition: { type: 'push', dir: 'left', dur: 500 } })
  s2.elements.push(fromPh(phOf(lc, 'title'), '<p>Rich text &amp; lists</p>'))
  const body = fromPh(phOf(lc, 'body'),
    '<p data-l="bullet" data-lvl="0">First <b>bold</b> and <i>italic</i> and <u>underline</u> and <s>strike</s></p>' +
    '<p data-l="bullet" data-lvl="1">Nested <span style="color:#ef476f;font-size:24px">red 24px</span> item</p>' +
    '<p data-l="bullet" data-lvl="1">Rgb <span style="color: rgb(31, 122, 224); font-family: Poppins">blue Poppins</span></p>' +
    '<p data-l="number" data-lvl="0">Numbered one</p><p data-l="number" data-lvl="0">Numbered two<br>with a line break</p>' +
    '<p data-l="none" style="text-align:right">Right aligned, no bullet</p><p></p><p data-l="none" style="text-align:center"><b><i>Bold italic centred</i></b></p>')
  s2.elements.push(body)
  s2.anims = [
    { id: uid('a'), el: body.id, kind: 'in', fx: 'fade', dir: 'up', trigger: 'click', dur: 500, delay: 0 }
  ]
  const tag = newText({ x: 900, y: 60, w: 300, h: 60, html: '<p>Tag <span style="color:accent3">accent</span></p>', fill: { t: 'solid', c: 'bg2' }, stroke: { c: 'accent1', w: 2, dash: 'dash' }, style: { align: 'center', valign: 'middle', size: 24 }, pad: 8 })
  s2.elements.push(tag)
  s2.anims.push({ id: uid('a'), el: tag.id, kind: 'in', fx: 'fly', dir: 'right', trigger: 'with', dur: 600, delay: 100 })
  s2.anims.push({ id: uid('a'), el: tag.id, kind: 'emph', fx: 'pulse', dir: 'up', trigger: 'after', dur: 400, delay: 0 })

  // 3 shapes ----------------------------------------------------------------------------------------
  const lto = L(m1, 'titleonly')
  const s3 = S(lto, { transition: { type: 'wipe', dir: 'right', dur: 900 } })
  s3.elements.push(fromPh(phOf(lto, 'title'), '<p>Shapes</p>'))
  const shapes = ['rect', 'roundRect', 'ellipse', 'triangle', 'diamond', 'hexagon', 'star5', 'arrowRight', 'chevron', 'heart', 'cloud', 'speech']
  const shapeEls = []
  shapes.forEach((k, i) => {
    const e = newShape(k, { x: 80 + (i % 6) * 190, y: 190 + Math.floor(i / 6) * 150, w: 160, h: 120, html: `<p>${k}</p>`, style: { align: 'center', valign: 'middle', color: 'bg1', size: 18 } })
    if (k === 'rect') e.fill = { t: 'grad', c: 'accent1', c2: 'accent2', a: 135 }
    if (k === 'roundRect') { e.adj = 0.3; e.shadow = { c: 'rgba(0,0,0,0.35)', blur: 12, x: 4, y: 6 }; e.stroke = { c: 'tx1', w: 3, dash: 'dot' } }
    if (k === 'ellipse') e.opacity = 0.5
    if (k === 'triangle') { e.rot = 20 }
    if (k === 'arrowRight') { e.flipH = true }
    if (k === 'star5') { e.fill = null; e.stroke = { c: 'accent4', w: 3, dash: 'solid' } }
    shapeEls.push(e)
  })
  s3.elements.push(...shapeEls)
  // group (rotated)
  const g1 = newShape('rect', { x: 20, y: 20, w: 120, h: 60, fill: { t: 'solid', c: 'accent5' }, html: '<p>in group</p>' })
  const g2 = newShape('ellipse', { x: 100, y: 50, w: 70, h: 70, fill: { t: 'solid', c: 'accent3' } })
  const grp = newGroup([g1, g2], { x: 500, y: 500, w: 190, h: 130, rot: 15 })
  s3.elements.push(grp)
  s3.anims = [
    { id: uid('a'), el: shapeEls[0].id, kind: 'in', fx: 'zoom', dir: 'up', trigger: 'click', dur: 500, delay: 0 },
    { id: uid('a'), el: shapeEls[1].id, kind: 'in', fx: 'wipe', dir: 'left', trigger: 'after', dur: 500, delay: 0 },
    { id: uid('a'), el: shapeEls[2].id, kind: 'out', fx: 'fade', dir: 'up', trigger: 'click', dur: 500, delay: 0 },
    { id: uid('a'), el: shapeEls[3].id, kind: 'emph', fx: 'spin', dir: 'up', trigger: 'click', dur: 1000, delay: 0 },
    { id: uid('a'), el: shapeEls[4].id, kind: 'in', fx: 'appear', dir: 'up', trigger: 'with', dur: 0, delay: 0 },
    { id: uid('a'), el: shapeEls[5].id, kind: 'out', fx: 'fly', dir: 'down', trigger: 'click', dur: 500, delay: 0 },
    { id: uid('a'), el: grp.id, kind: 'in', fx: 'fade', trigger: 'click', dur: 500, delay: 0 }
  ]

  // 4 images ----------------------------------------------------------------------------------------
  const s4 = S(lto, { transition: { type: 'cover', dir: 'up', dur: 600 } })
  s4.elements.push(fromPh(phOf(lto, 'title'), '<p>Images</p>'))
  s4.elements.push(newImage('png1', 240, 160, { x: 80, y: 200, alt: 'plain png' }))
  s4.elements.push(newImage('png1', 240, 240, { x: 360, y: 200, crop: { l: 0.25, t: 0, r: 0.25, b: 0 }, shape: 'ellipse', alt: 'cropped ellipse', stroke: { c: 'accent1', w: 4, dash: 'solid' } }))
  s4.elements.push(newImage('png1', 240, 160, { x: 660, y: 200, shape: 'roundRect', rot: 10, shadow: { c: 'rgba(0,0,0,0.4)', blur: 10, x: 5, y: 5 }, opacity: 0.8 }))
  s4.elements.push(newImage('svg1', 300, 180, { x: 80, y: 440, alt: 'svg' }))
  s4.elements.push(newImage('missing', 100, 100, { x: 900, y: 440 }))
  s4.anims = [{ id: uid('a'), el: s4.elements[1].id, kind: 'in', fx: 'fade', trigger: 'click', dur: 500, delay: 0 }]

  // 5 table -----------------------------------------------------------------------------------------
  const s5 = S(lto, { transition: { type: 'zoom', dir: 'left', dur: 600 } })
  s5.elements.push(fromPh(phOf(lto, 'title'), '<p>Table</p>'))
  const t = newTable(4, 3, { x: 120, y: 200, w: 900, h: 4 * 70, size: 24 })
  t.cells[0] = [{ html: '<p>Name</p>' }, { html: '<p>Qty</p>' }, { html: '<p>Notes</p>' }]
  t.cells[1] = [{ html: '<p>Apple</p>' }, { html: '<p>3</p>' }, { html: '<p><b>fresh</b> &amp; <span style="color:#ef476f">red</span></p>' }]
  t.cells[2] = [{ html: '<p>Pear</p>' }, { html: '<p>5</p>' }, { html: '<p>line1<br>line2</p>' }]
  t.cells[3] = [{ html: '<p>Plum</p>' }, { html: '<p>7</p>' }, { html: '' }]
  s5.elements.push(t)
  s5.anims = [{ id: uid('a'), el: t.id, kind: 'in', fx: 'wipe', dir: 'left', trigger: 'click', dur: 500, delay: 0 }]

  // 6-8 charts --------------------------------------------------------------------------------------
  const pairs = [['column', 'bar'], ['line', 'area'], ['pie', 'donut']]
  pairs.forEach(([a, b], i) => {
    const s = S(lto, { transition: { type: ['split', 'dissolve', 'flip'][i], dir: 'left', dur: 800 } })
    s.elements.push(fromPh(phOf(lto, 'title'), `<p>Charts: ${a} + ${b}</p>`))
    const mk = (ct, x, extra = {}) => newChart(ct, { x, y: 180, w: 540, h: 440, title: ct + ' chart', labels: ct === 'pie' || ct === 'donut' || ct === 'column', size: 16, ...extra })
    const c1 = mk(a, 60, { stacked: false, smooth: a === 'line' })
    const c2 = mk(b, 660, { stacked: b === 'bar' || b === 'area', series: [{ name: 'North', vals: [12, 19, 15, 24], color: 'accent4' }, { name: 'South', vals: [8, 11, 17, 14] }, { name: 'East', vals: [5, 6, 9, 12] }] })
    s.elements.push(c1, c2)
    if (i === 0) s.anims = [{ id: uid('a'), el: c1.id, kind: 'in', fx: 'fade', trigger: 'click', dur: 500, delay: 0 }]
  })

  // 9 connectors on gradient master ----------------------------------------------------------------
  const lb = L(m2, 'titleonly')
  const s9 = S(lb, { transition: { type: 'uncover', dir: 'down', dur: 600 }, notes: 'connectors' })
  s9.elements.push(fromPh(phOf(lb, 'title'), '<p>Connectors</p>'))
  const A = newShape('roundRect', { x: 100, y: 250, w: 200, h: 100, html: '<p>A</p>' })
  const B = newShape('roundRect', { x: 600, y: 450, w: 200, h: 100, html: '<p>B</p>', fill: { t: 'solid', c: 'accent2' } })
  s9.elements.push(A, B)
  const cons = [
    newConnector({ x: 300, y: 300 }, { x: 600, y: 500 }, { kind: 'straight', head: 'dot', tail: 'arrow' }),
    newConnector({ x: 900, y: 200 }, { x: 700, y: 400 }, { kind: 'straight', head: 'diamond', tail: 'arrow', stroke: { c: 'accent4', w: 4, dash: 'dash' } }),
    newConnector({ x: 200, y: 350 }, { x: 200, y: 600 }, { kind: 'elbow', tail: 'arrow', from: { id: A.id, site: 2 }, stroke: { c: 'accent1', w: 4, dash: 'solid' } }),
    newConnector({ x: 900, y: 500 }, { x: 1100, y: 640 }, { kind: 'elbow', tail: 'arrow', stroke: { c: 'accent3', w: 3, dash: 'dot' } }),
    newConnector({ x: 700, y: 560 }, { x: 400, y: 640 }, { kind: 'curve', head: 'arrow', tail: 'arrow', stroke: { c: 'accent5', w: 3, dash: 'solid' } }),
    newConnector({ x: 1000, y: 250 }, { x: 1200, y: 300 }, { kind: 'curve', tail: 'arrow', from: { id: 'x', site: 1 } })
  ]
  s9.elements.push(...cons)
  s9.anims = [{ id: uid('a'), el: cons[2].id, kind: 'in', fx: 'wipe', dir: 'up', trigger: 'click', dur: 500, delay: 0 }]

  // 10 hidden, blank layout, bg override ------------------------------------------------------------
  const lbl = L(m1, 'blank')
  const s10 = S(lbl, { hidden: true, bg: { t: 'solid', c: 'accent1' } })
  s10.elements.push(newText({ x: 100, y: 300, w: 1000, h: 100, html: '<p>Hidden slide on accent bg</p>', style: { size: 48, color: 'bg1', align: 'center', valign: 'middle', font: 'head' } }))
  s10.elements.push(newText({ x: 100, y: 100, w: 600, h: 60, html: '<p>Faded text</p>', opacity: 0.4, style: { size: 30, color: 'bg1' } }))
  return deck
}
