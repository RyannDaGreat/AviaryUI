// Small helper DSL for authoring demo decks.
//   const D = new DeckBuilder({ title:'My deck', theme:'Aurora', master:'plain' })
//   const s = D.slide('Title and Content', { notes:'...', transition:{type:'fade',dur:700} })
//   s.ph('title', 'Hello')              // fill first placeholder of that type ('title'|'body'|'subtitle'|'text'), plain text or html
//   const box = s.text(x,y,w,h, '<p>html</p>' | 'plain', { size, color, bold, align, font, valign, lh, list })
//   s.shape('roundRect', x,y,w,h, { fill:'accent1', stroke:{c,w}, shadow:true, text:'Label', size, color, adj })
//   s.image(assetId, x,y,w,h, { crop:{l,t,r,b}, shape:'ellipse', rot, stroke, shadow })
//   s.chart({ctype, cats, series, ...}, x,y,w,h)   s.table(rows2d, x,y,w,h, {size, colW:[...]})
//   s.line(x1,y1,x2,y2,{kind,tail,head,color,w,dash}) s.conn(elA, siteA, elB, siteB, opts)   // sites: 0 top 1 right 2 bottom 3 left
//   s.group([els], opts)          s.anim(el, 'in'|'emph'|'out', fx, { trigger:'click'|'with'|'after', dir, dur, delay })
import { uid, clone, newText, newShape, newImage, newChart, newTable, newConnector, newGroup, newSlide, fixConnectorBox, SW, SH } from '../lib/model.js'
import { THEMES, buildMaster } from '../lib/themes.js'
import { sitePoint } from '../lib/resolve.js'

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const html = (t) => (/<\/?[a-z][^>]*>/i.test(t) ? t : String(t).split('\n').map((l) => `<p>${esc(l)}</p>`).join(''))
// bullets/numbered accept inline html (<b>, <i>, spans); escape &, < yourself if you need literal characters
export const bullets = (arr, lvl = 0) => arr.map((t) => (Array.isArray(t) ? bullets(t, lvl + 1) : `<p data-l="bullet"${lvl ? ` data-lvl="${lvl}"` : ''}>${t}</p>`)).join('')
export const numbered = (arr) => arr.map((t) => `<p data-l="number">${t}</p>`).join('')
export const b = (t) => `<b>${t}</b>`
export const color = (c, t) => `<span style="color:${c}">${t}</span>`
export const size = (px, t) => `<span style="font-size:${px}px">${t}</span>`

export class DeckBuilder {
  constructor({ title = 'Untitled', theme = 'Arctic', master = 'clean', masters } = {}) {
    const th = THEMES.find((t) => t.name === theme) || THEMES[0]
    const kinds = masters || [master, ...['clean', 'bold', 'frame', 'plain'].filter((k) => k !== master)]
    this.deck = { v: 1, title, w: SW, h: SH, theme: clone(th), masters: kinds.map((k) => buildMaster(k)), slides: [], assets: {} }
    this.master = this.deck.masters[0]
    this.n = 0
  }
  asset(dataUrl) { const id = uid('a'); this.deck.assets[id] = dataUrl; return id }
  layoutId(name) {
    const l = this.master.layouts.find((x) => x.name === name)
    if (!l) throw new Error('No layout ' + name)
    return l.id
  }
  slide(layoutName = 'Title Only', o = {}) {
    const layout = this.master.layouts.find((x) => x.name === layoutName)
    if (!layout) throw new Error('No layout ' + layoutName)
    const slide = newSlide(layout.id, { notes: o.notes || '', transition: { type: 'none', dir: 'left', dur: 600, ...(o.transition || {}) } })
    if (o.bg) slide.bg = o.bg
    // placeholders become empty text elements, filled with s.ph()
    slide.elements = layout.placeholders.map((p) => ({ id: uid(), type: 'text', ph: p.id, x: p.x, y: p.y, w: p.w, h: p.h, rot: 0, html: '', style: {} }))
    this.deck.slides.push(slide)
    return new SlideKit(this, slide, layout)
  }
  build() { return this.deck }
}

class SlideKit {
  constructor(D, slide, layout) { this.D = D; this.slide = slide; this.layout = layout }
  add(el) { this.slide.elements.push(el); return el }
  /** fill (and optionally restyle) the n-th placeholder of a type */
  ph(type, content, o = {}) {
    const phs = this.layout.placeholders.filter((p) => p.type === type)
    const p = phs[o.n || 0]
    const el = this.slide.elements.find((e) => e.ph === p?.id)
    if (!el) throw new Error(`No placeholder ${type}#${o.n || 0} in ${this.layout.name}`)
    el.html = html(content)
    const { n, x, y, w, h, ...style } = o
    if (x !== undefined) { el.x = x; el.moved = true }
    if (y !== undefined) { el.y = y; el.moved = true }
    if (w !== undefined) { el.w = w; el.moved = true }
    if (h !== undefined) { el.h = h; el.moved = true }
    if (Object.keys(style).length) el.style = { ...el.style, ...style }
    return el
  }
  /** drop an unused placeholder */
  dropPh(type, n = 0) {
    const p = this.layout.placeholders.filter((q) => q.type === type)[n]
    this.slide.elements = this.slide.elements.filter((e) => e.ph !== p?.id)
  }
  text(x, y, w, h, content, style = {}, extra = {}) {
    return this.add(newText({ x, y, w, h, html: html(content), style: { size: 28, ...style }, ...extra }))
  }
  shape(kind, x, y, w, h, o = {}) {
    const { fill = 'accent1', stroke = null, shadow = false, text, size = 26, color: tc = 'bg1', bold, align = 'center', valign = 'middle', font, adj, opacity, rot, pad, name, grad, lh } = o
    const el = newShape(kind, {
      x, y, w, h, rot: rot || 0, adj, name, pad,
      fill: grad ? { t: 'grad', ...grad } : fill ? { t: 'solid', c: fill } : null,
      stroke: stroke ? { dash: 'solid', ...stroke } : null,
      shadow: shadow ? (shadow === true ? { c: 'rgba(0,0,0,0.28)', blur: 18, x: 0, y: 8 } : shadow) : null,
      html: text !== undefined ? html(text) : '',
      style: { size, color: tc, align, valign, bold, font, lh }
    })
    if (opacity !== undefined) el.opacity = opacity
    Object.keys(el.style).forEach((k) => el.style[k] === undefined && delete el.style[k])
    if (adj === undefined) delete el.adj
    if (!name) delete el.name
    if (pad === undefined) delete el.pad
    return this.add(el)
  }
  image(asset, x, y, w, h, o = {}) {
    return this.add(newImage(asset, w, h, { x, y, crop: { l: 0, t: 0, r: 0, b: 0 }, ...o }))
  }
  chart(c, x, y, w, h) { return this.add(newChart(c.ctype || 'column', { x, y, w, h, ...c })) }
  table(rows, x, y, w, h, o = {}) {
    const R = rows.length, C = rows[0].length
    const t = newTable(R, C, { x, y, w, h, ...o })
    t.cells = rows.map((r) => r.map((c) => ({ html: html(c) })))
    if (o.colW) { const sum = o.colW.reduce((a, c) => a + c, 0); t.cols = o.colW.map((c) => (c / sum) * w) }
    return this.add(t)
  }
  line(x1, y1, x2, y2, o = {}) {
    const { kind = 'straight', head = 'none', tail = 'arrow', color: c = 'tx2', w = 3, dash = 'solid' } = o
    return this.add(newConnector({ x: x1, y: y1 }, { x: x2, y: y2 }, { kind, head, tail, stroke: { c, w, dash } }))
  }
  /** connector glued to two elements; sites 0 top 1 right 2 bottom 3 left */
  conn(a, sa, b, sb, o = {}) {
    const { kind = 'straight', head = 'none', tail = 'arrow', color: c = 'tx2', w = 3, dash = 'solid' } = o
    const c1 = newConnector(sitePoint(a, sa), sitePoint(b, sb), { kind, head, tail, stroke: { c, w, dash }, from: { id: a.id, site: sa }, to: { id: b.id, site: sb } })
    return this.add(c1)
  }
  group(els, o = {}) {
    const ids = new Set(els.map((e) => e.id))
    this.slide.elements = this.slide.elements.filter((e) => !ids.has(e.id))
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const e of els) { x0 = Math.min(x0, e.x); y0 = Math.min(y0, e.y); x1 = Math.max(x1, e.x + e.w); y1 = Math.max(y1, e.y + e.h) }
    for (const e of els) { e.x -= x0; e.y -= y0; if (e.type === 'connector') { e.p1.x -= x0; e.p1.y -= y0; e.p2.x -= x0; e.p2.y -= y0; e.from = e.to = null } }
    return this.add(newGroup(els, { x: x0, y: y0, w: x1 - x0, h: y1 - y0, ...o }))
  }
  anim(el, kind, fx, o = {}) {
    const a = { id: uid('a'), el: el.id, kind, fx, dir: o.dir || 'left', trigger: o.trigger || 'click', dur: o.dur || 600, delay: o.delay || 0 }
    this.slide.anims.push(a)
    return a
  }
  notes(t) { this.slide.notes = t }
  transition(t) { this.slide.transition = { type: 'none', dir: 'left', dur: 600, ...t } }
}

export { fixConnectorBox }
