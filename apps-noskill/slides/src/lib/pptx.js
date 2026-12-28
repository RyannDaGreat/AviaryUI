// ---------------------------------------------------------------------------
// Penguin Slides - PPTX exporter
//
//   exportPptx(deck, opts) -> Promise<ArrayBuffer>
//
//   opts.rasterize(dataUrl, w, h) -> Promise<pngDataUrl>   optional, used for data:image/svg+xml assets
//   opts.warnings                  array, receives one string per problem (a bad element never throws)
//
// Works in the browser (Vite) and in plain Node: no DOM APIs are used. Rich text is parsed with a tiny
// tokenizer for the restricted HTML subset documented in model.js.
//
// Architecture
//   pptxgenjs creates the package (slides, rels, media, charts + embedded workbooks, notes, theme).  It has a few
//   behaviours that are unsuitable for us (multiple <a:pPr> per paragraph, no gradients, no image crop/stroke/
//   roundRect, duplicate shape ids, no transitions/animations), so every object is first added with its geometry
//   only and tagged with a unique objectName `ps:<elementId>`.  After pptxgenjs has written the zip we open it with
//   JSZip and, per slide XML, find each object by that name and replace its fill/line/effect/text-body with our own
//   markup, renumber shape ids, and inject <p:transition> / <p:timing>.
//
// Layout decisions (documented because they are judgement calls)
//   * Text inset: text elements use el.pad (px) or 0; shapes use el.pad or 10 px (== PowerPoint's own 0.1in default).
//   * Line height: the editor's CSS `lh` multiplies the font size; PowerPoint's 100% line is ~1.2 x font size, so
//     lnSpc = lh / 1.2 (percent).  lh 1.2 (default) == single spacing.
//   * Bullets use a hanging indent of 1.0 x font size (1.25 x for numbers) per level.
//   * `curve` and `elbow` connectors are exported as ONE freeform (custGeom) open path with arrowheads - elbow is the
//     exact polyline from resolve.connectorPath, curve the exact cubic bezier.
//   * roundRect `adj` (fraction of the short side) maps to the OOXML `adj` guide; other shapes use PowerPoint defaults.
//   * Gradients: real <a:gradFill>, css angle -> ooxml angle (css 90deg = left->right = ooxml 0).
//   * Groups are flattened to slide coordinates; the group's rotation is applied to child centres + child rotation.
//     Group scaling/flip is ignored.  Animations that target a group id are skipped (with a warning).
//   * Slide-number text (field:'slideNum') becomes a real PowerPoint slide-number field.
//   * Transition/animation `dir`: for fly/wipe it is the edge the object comes from / leaves to; for push, cover and
//     uncover it is the direction of motion.
// ---------------------------------------------------------------------------
import PptxGenJS from 'pptxgenjs'
import JSZip from 'jszip'
import { findLayout } from './model.js'
import {
  hex6, alphaOf, fontName, effStyle, SHAPES, connectorPath, contrastOn
} from './resolve.js'

const EMU_PX = 9525
const PX_IN = 1 / 96
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const px2emu = (v) => Math.round(v * EMU_PX)
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d)
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// ============================================================ colour helpers
function rgbOf(hex) { return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) }
function mix(a, b, t) {
  const A = rgbOf(a), B = rgbOf(b)
  return A.map((v, i) => Math.round(v * (1 - t) + B[i] * t).toString(16).padStart(2, '0')).join('').toUpperCase()
}
/** <a:srgbClr> with optional alpha (0..1) */
function clr(hex, alpha = 1) {
  return alpha >= 0.999 ? `<a:srgbClr val="${hex}"/>` : `<a:srgbClr val="${hex}"><a:alpha val="${Math.round(clamp(alpha, 0, 1) * 100000)}"/></a:srgbClr>`
}

// ============================================================ HTML tokenizer
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ndash: '\u2013', mdash: '\u2014', hellip: '\u2026', bull: '\u2022', copy: '\u00a9', reg: '\u00ae', trade: '\u2122' }
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      try { return String.fromCodePoint(cp) } catch { return '' }
    }
    return ENT[e.toLowerCase()] ?? m
  })
}
function parseAttrs(s) {
  const a = {}
  s.replace(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g, (m, k, v1, v2, v3) => { a[k.toLowerCase()] = decodeEntities(v1 ?? v2 ?? v3 ?? '') })
  return a
}
function parseStyle(s) {
  const o = {}
  for (const part of (s || '').split(';')) {
    const i = part.indexOf(':')
    if (i > 0) o[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim()
  }
  return o
}
function applyInlineStyle(fmt, st) {
  if (st.color) fmt.color = st.color
  if (st['font-size']) {
    const m = st['font-size'].match(/^([\d.]+)\s*(px|pt)?$/i)
    if (m) fmt.size = m[2] && m[2].toLowerCase() === 'pt' ? parseFloat(m[1]) / 0.75 : parseFloat(m[1])
  }
  if (st['font-family']) fmt.font = st['font-family'].split(',')[0].replace(/["']/g, '').trim()
  if (st['font-weight'] && (/bold/i.test(st['font-weight']) || parseInt(st['font-weight'], 10) >= 600)) fmt.b = true
  if (st['font-style'] && /italic|oblique/i.test(st['font-style'])) fmt.i = true
  const td = st['text-decoration'] || st['text-decoration-line']
  if (td) { if (/underline/i.test(td)) fmt.u = true; if (/line-through/i.test(td)) fmt.s = true }
}

/**
 * Parse the rich-text subset into paragraphs:
 *   [{ l:'bullet'|'number'|'none'|null, lvl, align|null, runs:[{t, b,i,u,s, color,size,font} | {br:true}] }]
 */
export function parseRichText(html) {
  const paras = []
  let cur = null
  const open = (attrs = {}) => {
    const st = parseStyle(attrs.style)
    cur = {
      l: attrs['data-l'] || null,
      lvl: clamp(parseInt(attrs['data-lvl'], 10) || 0, 0, 8),
      align: st['text-align'] || attrs.align || null,
      runs: []
    }
    paras.push(cur)
  }
  const close = () => { cur = null }
  const stack = [{ tag: '#root', fmt: {} }]
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|[^<]+|</g
  let m
  html = String(html ?? '')
  while ((m = re.exec(html))) {
    const [all, slash, tagRaw, attrRaw] = m
    if (all.startsWith('<!--')) continue
    if (!tagRaw) {
      if (all === '<') { /* stray < */ }
      const text = decodeEntities(all.replace(/[\r\n\t]+/g, ' '))
      if (!text) continue
      if (!cur) { if (!text.trim()) continue; open() }
      cur.runs.push({ t: text, ...stack[stack.length - 1].fmt })
      continue
    }
    const tag = tagRaw.toLowerCase()
    if (slash) {
      if (tag === 'p' || tag === 'div' || tag === 'li') { close() }
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { stack.length = i; break }
      continue
    }
    const attrs = parseAttrs(attrRaw)
    const selfClose = /\/\s*$/.test(attrRaw)
    if (tag === 'br') {
      if (!cur) open()
      cur.runs.push({ br: true })
      continue
    }
    if (tag === 'p' || tag === 'div' || tag === 'li') {
      close(); open(attrs)
      if (tag === 'li' && !attrs['data-l']) cur.l = 'bullet'
      continue
    }
    const fmt = { ...stack[stack.length - 1].fmt }
    if (tag === 'b' || tag === 'strong') fmt.b = true
    else if (tag === 'i' || tag === 'em') fmt.i = true
    else if (tag === 'u') fmt.u = true
    else if (tag === 's' || tag === 'strike' || tag === 'del') fmt.s = true
    else if (tag === 'font') { if (attrs.color) fmt.color = attrs.color; if (attrs.face) fmt.font = attrs.face }
    if (attrs.style) applyInlineStyle(fmt, parseStyle(attrs.style))
    if (!selfClose) stack.push({ tag, fmt })
  }
  for (const p of paras) {
    // browsers do not render a trailing <br>; a lone <br> is just an empty line
    if (p.runs.length && p.runs[p.runs.length - 1].br) p.runs.pop()
  }
  if (!paras.length) paras.push({ l: null, lvl: 0, align: null, runs: [] })
  return paras
}
const paraText = (paras) => paras.map((p) => p.runs.map((r) => (r.br ? '\n' : r.t)).join('')).join('\n')
const isBlankHtml = (html) => !paraText(parseRichText(html)).replace(/\u00a0/g, ' ').trim()

// ============================================================ text body XML
const FLD_ID = '{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}'
/**
 * ctx: { deck, st (effective style), opacity, pad:{l,t,r,b px}, anchor, isCell, slideNum, field, base:{bold,color} }
 */
function buildTxBody(html, ctx) {
  const { deck, st } = ctx
  const theme = deck.theme
  const paras = parseRichText(html)
  const baseSize = num(st.size, 28)
  const out = []
  const defColor = ctx.color ?? st.color
  const fontOf = (f) => {
    if (!f) return fontName(st.font, theme)
    return fontName(f, theme)
  }
  const rpr = (r, tag = 'a:rPr') => {
    const size = r.size ?? baseSize
    const sz = clamp(Math.round(size * 0.75 * 100), 100, 400000)
    const b = r.b || st.bold || ctx.bold, i = r.i || st.italic, u = r.u || st.underline
    let attrs = ` lang="en-US" sz="${sz}"`
    if (b) attrs += ' b="1"'
    if (i) attrs += ' i="1"'
    if (u) attrs += ' u="sng"'
    if (r.s) attrs += ' strike="sngStrike"'
    if (st.ls) attrs += ` spc="${Math.round(st.ls * 0.75 * 100)}"`
    attrs += ' dirty="0"'
    const c = r.color || defColor
    const hex = hex6(c, theme)
    const a = alphaOf(c, theme) * (ctx.opacity ?? 1)
    const font = esc(fontOf(r.font))
    return `<${tag}${attrs}><a:solidFill>${clr(hex, a)}</a:solidFill><a:latin typeface="${font}"/><a:cs typeface="${font}"/></${tag}>`
  }
  for (const p of paras) {
    const kind = p.l || (st.list === 'bullet' || st.list === 'number' ? st.list : 'none')
    const lvl = p.lvl
    const align = p.align || st.align || 'left'
    const algn = { left: 'l', center: 'ctr', right: 'r', justify: 'just', start: 'l', end: 'r' }[align] || 'l'
    const firstSize = (p.runs.find((r) => !r.br && r.size) || {}).size ?? baseSize
    const hang = Math.max(24, Math.round(firstSize * (kind === 'number' ? 1.25 : 1)))
    let marL = 0, indent = 0, bu = ''
    if (kind === 'bullet' || kind === 'number') {
      marL = px2emu(hang * (lvl + 1)); indent = -px2emu(hang)
      bu = kind === 'number'
        ? '<a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"/>'
        : `<a:buFont typeface="Arial"/><a:buChar char="${lvl % 2 === 1 ? '\u2013' : '\u2022'}"/>`
    } else {
      marL = px2emu(hang * lvl); bu = '<a:buNone/>'
    }
    const lnPct = st.lh && !ctx.isCell ? Math.round(clamp(st.lh / 1.2, 0.3, 5) * 100000) : 0
    let ppr = `<a:pPr marL="${marL}" indent="${indent}" algn="${algn}"${lvl > 0 ? ` lvl="${Math.min(lvl, 8)}"` : ''}>`
    if (lnPct && lnPct !== 100000) ppr += `<a:lnSpc><a:spcPct val="${lnPct}"/></a:lnSpc>`
    ppr += `<a:spcBef><a:spcPts val="0"/></a:spcBef>${bu}</a:pPr>`
    let runs = ''
    if (ctx.field === 'slideNum') {
      const first = p.runs.find((r) => !r.br) || {}
      runs = `<a:fld id="${FLD_ID}" type="slidenum">${rpr(first)}<a:t>${ctx.slideNum}</a:t></a:fld>`
    } else {
      for (const r of p.runs) {
        if (r.br) runs += `<a:br>${rpr({})}</a:br>`
        else if (r.t) runs += `<a:r>${rpr(r)}<a:t>${esc(r.t)}</a:t></a:r>`
      }
    }
    out.push(`<a:p>${ppr}${runs}${rpr({ size: firstSize }, 'a:endParaRPr')}</a:p>`)
  }
  const pad = ctx.pad
  const bodyPr = ctx.isCell
    ? '<a:bodyPr/>'
    : `<a:bodyPr wrap="square" lIns="${px2emu(pad.l)}" tIns="${px2emu(pad.t)}" rIns="${px2emu(pad.r)}" bIns="${px2emu(pad.b)}" rtlCol="0" anchor="${ctx.anchor}"><a:noAutofit/></a:bodyPr>`
  const tag = ctx.isCell ? 'a:txBody' : 'p:txBody'
  return `<${tag}>${bodyPr}<a:lstStyle/>${out.join('')}</${tag}>`
}

// ============================================================ fill / line / effect XML
function fillXml(fill, theme, opacity = 1) {
  if (!fill) return '<a:noFill/>'
  if (fill.t === 'grad') {
    const c1 = fill.c, c2 = fill.c2 ?? fill.c
    if (c1 === 'transparent' && c2 === 'transparent') return '<a:noFill/>'
    const ang = ((((fill.a ?? 90) - 90) % 360) + 360) % 360
    return `<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0">${clr(hex6(c1, theme), alphaOf(c1, theme) * opacity)}</a:gs><a:gs pos="100000">${clr(hex6(c2, theme), alphaOf(c2, theme) * opacity)}</a:gs></a:gsLst><a:lin ang="${Math.round(ang * 60000)}" scaled="0"/></a:gradFill>`
  }
  if (!fill.c || fill.c === 'transparent') return '<a:noFill/>'
  return `<a:solidFill>${clr(hex6(fill.c, theme), alphaOf(fill.c, theme) * opacity)}</a:solidFill>`
}
const DASH = { solid: 'solid', dash: 'dash', dot: 'sysDot', dashdot: 'dashDot' }
const ARROW = { arrow: 'triangle', dot: 'oval', diamond: 'diamond' }
function lnXml(stroke, theme, opacity = 1, head = 'none', tail = 'none') {
  if (!stroke || !stroke.c || stroke.c === 'transparent' || !(stroke.w > 0)) return '<a:ln><a:noFill/></a:ln>'
  const w = Math.max(1, px2emu(stroke.w * 1)) // px -> EMU (1px = 0.75pt = 9525 EMU)
  const ends = (n, kind) => (ARROW[kind] ? `<a:${n} type="${ARROW[kind]}" w="med" len="med"/>` : '')
  return `<a:ln w="${w}" cap="flat"><a:solidFill>${clr(hex6(stroke.c, theme), alphaOf(stroke.c, theme) * opacity)}</a:solidFill><a:prstDash val="${DASH[stroke.dash] || 'solid'}"/><a:round/>${ends('headEnd', head)}${ends('tailEnd', tail)}</a:ln>`
}
function effectXml(shadow, theme) {
  if (!shadow || !shadow.c) return ''
  const x = num(shadow.x), y = num(shadow.y)
  const dist = Math.hypot(x, y)
  const dir = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
  return `<a:effectLst><a:outerShdw blurRad="${px2emu(num(shadow.blur))}" dist="${px2emu(dist)}" dir="${Math.round(dir * 60000)}" algn="ctr" rotWithShape="0">${clr(hex6(shadow.c, theme), alphaOf(shadow.c, theme))}</a:outerShdw></a:effectLst>`
}

// ============================================================ element flattening
function rotPoint(px, py, cx, cy, deg) {
  const a = (deg * Math.PI) / 180, dx = px - cx, dy = py - cy
  return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)]
}
/** child (relative to group top-left) -> absolute element */
function placeChild(ch, g) {
  const gcx = g.x + num(g.w) / 2, gcy = g.y + num(g.h) / 2
  const grot = num(g.rot)
  const op = ch.opacity == null && g.opacity == null ? undefined : (ch.opacity ?? 1) * (g.opacity ?? 1)
  if (ch.type === 'connector') {
    const mv = (p) => { const [x, y] = rotPoint(g.x + p.x, g.y + p.y, gcx, gcy, grot); return { x, y } }
    const c = { ...ch, p1: mv(ch.p1), p2: mv(ch.p2), from: null, to: null }
    c.x = Math.min(c.p1.x, c.p2.x); c.y = Math.min(c.p1.y, c.p2.y)
    c.w = Math.abs(c.p1.x - c.p2.x); c.h = Math.abs(c.p1.y - c.p2.y)
    if (op !== undefined) c.opacity = op
    return c
  }
  const ccx = g.x + ch.x + ch.w / 2, ccy = g.y + ch.y + ch.h / 2
  const [nx, ny] = grot ? rotPoint(ccx, ccy, gcx, gcy, grot) : [ccx, ccy]
  const o = { ...ch, x: nx - ch.w / 2, y: ny - ch.h / 2, rot: num(ch.rot) + grot }
  if (op !== undefined) o.opacity = op
  return o
}
function flatten(els, out = [], warn) {
  for (const e of els || []) {
    if (!e) continue
    if (e.type === 'group') {
      const kids = (e.children || []).map((c) => placeChild(c, e))
      flatten(kids, out, warn)
    } else out.push(e)
  }
  return out
}
function groupIds(els, set = new Set()) {
  for (const e of els || []) if (e && e.type === 'group') { set.add(e.id); groupIds(e.children, set) }
  return set
}

// ============================================================ main
export async function exportPptx(deck, opts = {}) {
  const warnings = Array.isArray(opts.warnings) ? opts.warnings : []
  const warn = (m) => { warnings.push(m) }
  const theme = deck.theme
  const assets = deck.assets || {}
  const W = num(deck.w, 1280), H = num(deck.h, 720)

  const pptx = new PptxGenJS()
  pptx.defineLayout({ name: 'PS', width: W * PX_IN, height: H * PX_IN })
  pptx.layout = 'PS'
  pptx.title = deck.title || 'Presentation'
  pptx.author = 'Penguin Slides'
  pptx.company = 'Penguin Slides'
  pptx.theme = { headFontFace: theme.fonts.head, bodyFontFace: theme.fonts.body }

  const slideInfos = []
  const rasterCache = new Map()

  for (let si = 0; si < deck.slides.length; si++) {
    const slide = deck.slides[si]
    const info = { slide, num: si + 1, specs: new Map(), names: new Map(), used: new Set(), groupIds: groupIds(slide.elements) }
    slideInfos.push(info)
    const ps = pptx.addSlide()
    try {
      const { master, layout } = findLayout(deck, slide.layout)
      const bg = slide.bg ?? layout.bg ?? master.bg
      info.bg = bg
      if (bg) {
        const c = bg.t === 'grad' ? bg.c : bg.c
        ps.background = { color: hex6(c && c !== 'transparent' ? c : 'bg1', theme) }
      } else ps.background = { color: hex6('bg1', theme) }
      const ctx = { deck, slide, ps, info, opts, warn, theme, assets, rasterCache }
      const decor = [
        ...flatten(master.elements).map((e) => ({ e, own: 'm' })),
        ...flatten(layout.elements).map((e) => ({ e, own: 'l' })),
        ...flatten(slide.elements).map((e) => ({ e, own: 's' }))
      ]
      for (const { e, own } of decor) {
        try { await addElement(ctx, e, own) } catch (err) { warn(`slide ${si + 1}: element ${e && e.id} (${e && e.type}) failed: ${err && err.message}`) }
      }
      if (slide.notes && String(slide.notes).trim()) ps.addNotes(String(slide.notes))
    } catch (err) {
      warn(`slide ${si + 1}: ${err && err.message}`)
    }
  }

  const raw = await pptx.write({ outputType: 'arraybuffer' })
  let zip
  try {
    zip = await JSZip.loadAsync(raw)
    await postProcess(zip, deck, slideInfos, warn)
    return await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' })
  } catch (err) {
    warn(`post-processing failed, returning plain pptxgenjs output: ${err && err.message}`)
    return raw
  }
}

// ------------------------------------------------------------ element adders
function uniqueName(ctx, el, own) {
  const base = `ps:${own === 's' ? '' : own + ':'}${String(el.id || 'x').replace(/[^\w-]/g, '_')}`
  let n = base, k = 1
  while (ctx.info.used.has(n)) n = `${base}~${k++}`
  ctx.info.used.add(n)
  return n
}
const normRot = (r) => { r = num(r) % 360; return r < 0 ? r + 360 : r }

function box(el) {
  return { x: el.x * PX_IN, y: el.y * PX_IN, w: Math.max(0, el.w) * PX_IN, h: Math.max(0, el.h) * PX_IN }
}
function geomOpts(el, name) {
  const o = { ...box(el), objectName: name }
  if (el.rot) o.rotate = normRot(el.rot)
  if (el.flipH) o.flipH = true
  if (el.flipV) o.flipV = true
  return o
}
function register(ctx, el, own, name, spec) {
  spec.kind = spec.kind || 'sp'
  ctx.info.specs.set(name, spec)
  if (own === 's') ctx.info.names.set(el.id, name)
}

async function addElement(ctx, el, own) {
  switch (el.type) {
    case 'text': case 'shape': return addTextOrShape(ctx, el, own)
    case 'image': return addImage(ctx, el, own)
    case 'table': return addTable(ctx, el, own)
    case 'chart': return addChart(ctx, el, own)
    case 'connector': return addConnector(ctx, el, own)
    default: ctx.warn(`unsupported element type ${el.type}`)
  }
}

function addTextOrShape(ctx, el, own) {
  const { deck, slide, theme, ps } = ctx
  const isText = el.type === 'text'
  const st = effStyle(el, deck, slide.layout)
  const hasText = !!el.html && !isBlankHtml(el.html)
  const hasFill = !!(el.fill && (el.fill.t === 'grad' || (el.fill.c && el.fill.c !== 'transparent')))
  const hasStroke = !!(el.stroke && el.stroke.c && el.stroke.w > 0)
  if (isText && !hasText && !hasFill && !hasStroke) return // empty placeholder / empty box
  const sdef = isText ? 'rect' : (SHAPES.find((s) => s.id === el.shape) || { pptx: 'rect' }).pptx
  const name = uniqueName(ctx, el, own)
  ps.addShape(sdef, geomOpts(el, name))
  const opacity = el.opacity == null ? 1 : clamp(el.opacity, 0, 1)
  const padv = el.pad != null ? num(el.pad) : (isText ? 0 : 10)
  const anchor = { top: 't', middle: 'ctr', bottom: 'b' }[st.valign] || 't'
  const spec = {
    kind: 'sp', txBox: isText && !hasFill && !hasStroke,
    fill: fillXml(el.fill, theme, opacity),
    ln: lnXml(el.stroke, theme, opacity),
    fx: effectXml(el.shadow, theme)
  }
  if (sdef === 'roundRect') {
    const m = Math.min(el.w, el.h)
    const adj = clamp(Math.round((el.adj ?? 0.18) * 100000), 0, 50000)
    if (m > 0) spec.avLst = `<a:gd name="adj" fmla="val ${adj}"/>`
  }
  if (hasText) {
    spec.txBody = buildTxBody(el.html, {
      deck, st, opacity, anchor, pad: { l: padv, t: padv, r: padv, b: padv },
      slideNum: ctx.info.num, field: el.field
    })
  }
  register(ctx, el, own, name, spec)
}

async function addImage(ctx, el, own) {
  const { ps, theme, assets, opts, warn } = ctx
  let url = assets[el.asset]
  if (!url) { warn(`image ${el.id}: missing asset ${el.asset}`); return }
  if (/^data:image\/svg\+xml/i.test(url) && typeof opts.rasterize === 'function') {
    const key = `${el.asset}|${Math.round(el.w)}x${Math.round(el.h)}`
    try {
      if (!ctx.rasterCache.has(key)) ctx.rasterCache.set(key, await opts.rasterize(url, Math.round(el.w), Math.round(el.h)))
      const png = ctx.rasterCache.get(key)
      if (typeof png === 'string' && /^data:image\//.test(png)) url = png
      else warn(`image ${el.id}: rasterize returned no data URL, using SVG`)
    } catch (err) { warn(`image ${el.id}: rasterize failed (${err && err.message}), using SVG`) }
  }
  const name = uniqueName(ctx, el, own)
  const o = { ...geomOpts(el, name), data: url, altText: el.alt || '' }
  if (el.opacity != null && el.opacity < 1) o.transparency = Math.round((1 - clamp(el.opacity, 0, 1)) * 100)
  ps.addImage(o)
  const cr = el.crop || {}
  const pc = (v) => Math.round(clamp(num(v), 0, 0.99) * 100000)
  const geom = el.shape === 'ellipse' ? 'ellipse' : el.shape === 'roundRect' ? 'roundRect' : 'rect'
  const m = Math.min(el.w, el.h)
  const spec = {
    kind: 'pic', geom,
    avLst: geom === 'roundRect' && m > 0 ? `<a:gd name="adj" fmla="val ${clamp(Math.round((el.adj ?? 0.18) * 100000), 0, 50000)}"/>` : '',
    srcRect: (cr.l || cr.t || cr.r || cr.b) ? `<a:srcRect l="${pc(cr.l)}" t="${pc(cr.t)}" r="${pc(cr.r)}" b="${pc(cr.b)}"/>` : '',
    ln: el.stroke ? lnXml(el.stroke, theme) : '',
    fx: effectXml(el.shadow, theme),
    alt: el.alt || ''
  }
  register(ctx, el, own, name, spec)
}

function addTable(ctx, el, own) {
  const { deck, ps, theme, slide } = ctx
  const rows = el.rows && el.rows.length ? el.rows : [el.h || 40]
  const cols = el.cols && el.cols.length ? el.cols : [el.w || 300]
  const tw = cols.reduce((a, b) => a + b, 0), th = rows.reduce((a, b) => a + b, 0)
  const name = uniqueName(ctx, el, own)
  ps.addTable([[{ text: ' ' }]], { x: el.x * PX_IN, y: el.y * PX_IN, w: tw * PX_IN, h: th * PX_IN, colW: [tw * PX_IN], rowH: [th * PX_IN], objectName: name })
  const size = num(el.size, 22)
  const borderHex = hex6(el.borderC || 'bg2', theme)
  const bandHex = hex6('bg2', theme)
  const ln = (tagName) => `<a:${tagName} w="9525" cap="flat" cmpd="sng" algn="ctr"><a:solidFill>${clr(borderHex)}</a:solidFill><a:prstDash val="solid"/></a:${tagName}>`
  const hdr = !!el.header
  let xml = `<a:tbl><a:tblPr${hdr ? ' firstRow="1"' : ''}${el.banded ? ' bandRow="1"' : ''}/><a:tblGrid>${cols.map((c) => `<a:gridCol w="${px2emu(c)}"/>`).join('')}</a:tblGrid>`
  for (let r = 0; r < rows.length; r++) {
    xml += `<a:tr h="${px2emu(rows[r])}">`
    for (let c = 0; c < cols.length; c++) {
      const cell = (el.cells && el.cells[r] && el.cells[r][c]) || { html: '' }
      const isHead = hdr && r === 0
      let fill = '<a:noFill/>'
      if (isHead) fill = `<a:solidFill>${clr(hex6('accent1', theme))}</a:solidFill>`
      else if (el.banded && (r - (hdr ? 1 : 0)) % 2 === 1) fill = `<a:solidFill>${clr(bandHex)}</a:solidFill>`
      const st = { ...effStyle({ style: {} }, deck, slide.layout), size, color: isHead ? contrastOn('accent1', theme) : 'tx1', bold: isHead, align: 'left', valign: 'middle', lh: 1.2 }
      const tx = buildTxBody(cell.html || '', { deck, st, opacity: 1, isCell: true, anchor: 'ctr', pad: { l: 0, t: 0, r: 0, b: 0 }, bold: isHead })
      xml += `<a:tc>${tx}<a:tcPr marL="${px2emu(10)}" marR="${px2emu(10)}" marT="${px2emu(6)}" marB="${px2emu(6)}" anchor="ctr">${ln('lnL')}${ln('lnR')}${ln('lnT')}${ln('lnB')}${fill}</a:tcPr></a:tc>`
    }
    xml += '</a:tr>'
  }
  xml += '</a:tbl>'
  register(ctx, el, own, name, { kind: 'table', tbl: xml, cx: px2emu(tw), cy: px2emu(th) })
}

const CHART_TYPES = { column: 'bar', bar: 'bar', line: 'line', area: 'area', pie: 'pie', donut: 'doughnut' }
function addChart(ctx, el, own) {
  const { ps, theme } = ctx
  const ctype = el.ctype || 'column'
  const type = CHART_TYPES[ctype]
  if (!type) { ctx.warn(`chart ${el.id}: unknown ctype ${ctype}`); return }
  const cats = (el.cats || []).map(String)
  const series = (el.series || []).filter(Boolean)
  if (!series.length) { ctx.warn(`chart ${el.id}: no series`); return }
  const isPie = type === 'pie' || type === 'doughnut'
  const use = isPie ? series.slice(0, 1) : series
  const data = use.map((s, i) => ({
    name: s.name || `Series ${i + 1}`,
    labels: cats,
    values: cats.map((_, k) => { const v = Number((s.vals || [])[k]); return isFinite(v) ? v : 0 })
  }))
  const accents = ['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6']
  const colors = isPie
    ? cats.map((_, i) => hex6(accents[i % 6], theme))
    : use.map((s, i) => hex6(s.color || accents[i % 6], theme))
  const size = num(el.size, 16) * 0.75
  const tx = hex6('tx1', theme)
  const face = fontName('body', theme)
  const grid = mix(hex6('tx2', theme), hex6('bg1', theme), 0.75)
  const name = uniqueName(ctx, el, own)
  const o = {
    ...box(el), objectName: name, altText: el.title || '',
    chartColors: colors,
    showLegend: !!el.legend, legendPos: 'b', legendFontSize: size, legendColor: tx, legendFontFace: face,
    showValue: !!el.labels, dataLabelFontSize: size, dataLabelColor: tx, dataLabelFontFace: face,
    catAxisLabelFontSize: size, catAxisLabelColor: tx, catAxisLabelFontFace: face,
    valAxisLabelFontSize: size, valAxisLabelColor: tx, valAxisLabelFontFace: face,
    catAxisLineShow: true, valAxisLineShow: false,
    catGridLine: { style: 'none' },
    valGridLine: el.grid ? { color: grid, size: 0.75, style: 'solid' } : { style: 'none' },
    showTitle: !!el.title, title: el.title || '', titleFontSize: size * 1.25, titleColor: tx, titleFontFace: face, titleBold: true,
    chartArea: { roundedCorners: false }
  }
  if (isPie) { o.showPercent = false; if (type === 'pie' && el.labels) o.dataLabelPosition = 'bestFit' }
  if (type === 'doughnut') o.holeSize = 55
  if (type === 'bar') {
    o.barDir = ctype === 'bar' ? 'bar' : 'col'
    o.barGrouping = el.stacked ? 'stacked' : 'clustered'
    o.barGapWidthPct = 60
    if (el.stacked) o.barOverlapPct = 100
  }
  if (type === 'area') o.barGrouping = el.stacked ? 'stacked' : 'standard'
  if (type === 'line') {
    o.lineSmooth = !!el.smooth; o.lineSize = 2.5; o.lineDataSymbol = 'circle'; o.lineDataSymbolSize = 7
  }
  ps.addChart(type, data, o)
  register(ctx, el, own, name, { kind: 'chart' })
}

function addConnector(ctx, el, own) {
  const { ps, theme } = ctx
  const kind = el.kind || 'straight'
  const name = uniqueName(ctx, el, own)
  const p1 = el.p1, p2 = el.p2
  if (!p1 || !p2) { ctx.warn(`connector ${el.id}: missing endpoints`); return }
  const opacity = el.opacity == null ? 1 : clamp(el.opacity, 0, 1)
  const stroke = el.stroke || { c: 'tx1', w: 3, dash: 'solid' }
  const ln = lnXml(stroke, theme, opacity, el.head || 'none', el.tail || 'none')
  if (kind === 'straight') {
    const o = {
      x: Math.min(p1.x, p2.x) * PX_IN, y: Math.min(p1.y, p2.y) * PX_IN,
      w: Math.abs(p2.x - p1.x) * PX_IN, h: Math.abs(p2.y - p1.y) * PX_IN, objectName: name
    }
    // 'line' runs top-left -> bottom-right; flip so that p1 is the start (head) and p2 the end (tail)
    if (p2.x < p1.x) o.flipH = true
    if (p2.y < p1.y) o.flipV = true
    ps.addShape('line', o)
    register(ctx, el, own, name, { kind: 'sp', fill: '<a:noFill/>', ln, fx: effectXml(el.shadow, theme) })
    return
  }
  // elbow / curve: single freeform open path in bbox space
  const cp = connectorPath({ ...el, kind })
  const pts = cp.pts
  const minX = Math.min(...pts.map((p) => p.x)), maxX = Math.max(...pts.map((p) => p.x))
  const minY = Math.min(...pts.map((p) => p.y)), maxY = Math.max(...pts.map((p) => p.y))
  // for curves the control points may leave the end-point box; the box is the endpoint box so arrowheads sit right
  const bx = kind === 'curve' ? Math.min(p1.x, p2.x) : minX, by = kind === 'curve' ? Math.min(p1.y, p2.y) : minY
  const bw = kind === 'curve' ? Math.abs(p2.x - p1.x) : maxX - minX
  const bh = kind === 'curve' ? Math.abs(p2.y - p1.y) : maxY - minY
  ps.addShape('rect', { x: bx * PX_IN, y: by * PX_IN, w: bw * PX_IN, h: bh * PX_IN, objectName: name })
  const P = (p) => `<a:pt x="${px2emu(p.x - bx)}" y="${px2emu(p.y - by)}"/>`
  let path = `<a:moveTo>${P(pts[0])}</a:moveTo>`
  if (kind === 'curve') path += `<a:cubicBezTo>${P(pts[1])}${P(pts[2])}${P(pts[3])}</a:cubicBezTo>`
  else for (let i = 1; i < pts.length; i++) path += `<a:lnTo>${P(pts[i])}</a:lnTo>`
  const geom = `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${Math.max(1, px2emu(bw))}" h="${Math.max(1, px2emu(bh))}" fill="none">${path}</a:path></a:pathLst></a:custGeom>`
  register(ctx, el, own, name, { kind: 'sp', geomXml: geom, fill: '<a:noFill/>', ln, fx: effectXml(el.shadow, theme) })
}

// ============================================================ post-processing
async function postProcess(zip, deck, infos, warn) {
  // theme colours -> deck theme, so "Theme colors" in PowerPoint match
  const themeFile = zip.file('ppt/theme/theme1.xml')
  if (themeFile) {
    let t = await themeFile.async('string')
    const c = deck.theme.colors
    const h = (k) => hex6(c[k], deck.theme)
    const scheme = `<a:clrScheme name="${esc(deck.theme.name || 'Penguin')}"><a:dk1><a:srgbClr val="${h('tx1')}"/></a:dk1><a:lt1><a:srgbClr val="${h('bg1')}"/></a:lt1><a:dk2><a:srgbClr val="${h('tx2')}"/></a:dk2><a:lt2><a:srgbClr val="${h('bg2')}"/></a:lt2>` +
      [1, 2, 3, 4, 5, 6].map((i) => `<a:accent${i}><a:srgbClr val="${h('accent' + i)}"/></a:accent${i}>`).join('') +
      '<a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme>'
    t = t.replace(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/, scheme)
    zip.file('ppt/theme/theme1.xml', t)
  }
  for (const info of infos) {
    const path = `ppt/slides/slide${info.num}.xml`
    const f = zip.file(path)
    if (!f) { warn(`slide ${info.num}: slide xml not found`); continue }
    try {
      const xml = await f.async('string')
      zip.file(path, patchSlide(xml, info, deck, warn))
    } catch (err) { warn(`slide ${info.num}: post-process failed: ${err && err.message}`) }
  }
}

function geomReplace(frag, spec) {
  // replace geometry (when custom) and avLst
  if (spec.geomXml) frag = frag.replace(/<a:(?:prstGeom|custGeom)[\s\S]*?<\/a:(?:prstGeom|custGeom)>/, spec.geomXml)
  else if (spec.avLst) frag = frag.replace(/<a:avLst><\/a:avLst>|<a:avLst\/>/, `<a:avLst>${spec.avLst}</a:avLst>`)
  return frag
}

function patchSlide(xml, info, deck, warn) {
  const idByName = {}
  const tagByName = {}
  let nextId = 2
  // 1) unique, sequential shape ids (pptxgenjs ids can collide, e.g. tables)
  xml = xml.replace(/<p:cNvPr id="(\d+)" name="([^"]*)"/g, (m, id, name) => {
    if (id === '1' && name === '') return m
    const n = nextId++
    if (name) idByName[name] = n
    return `<p:cNvPr id="${n}" name="${name}"`
  })
  // 2) patch each exported object
  xml = xml.replace(/<p:(sp|pic|graphicFrame)>[\s\S]*?<\/p:\1>/g, (frag, tag) => {
    const nm = /<p:cNvPr id="\d+" name="([^"]*)"/.exec(frag)
    const name = nm && nm[1]
    const spec = name && info.specs.get(name)
    if (!spec) return frag
    tagByName[name] = spec
    try {
      if (spec.kind === 'sp') {
        frag = geomReplace(frag, spec)
        frag = frag.replace(/(<\/a:(?:prstGeom|custGeom)>)[\s\S]*?<\/p:spPr>/, `$1${spec.fill}${spec.ln}${spec.fx || ''}</p:spPr>`)
        if (spec.txBox) frag = frag.replace('<p:cNvSpPr/>', '<p:cNvSpPr txBox="1"/>')
        if (spec.txBody) frag = frag.replace('</p:sp>', `${spec.txBody}</p:sp>`)
      } else if (spec.kind === 'pic') {
        if (spec.srcRect) frag = frag.replace(/(<\/a:blip>|<a:blip [^>]*\/>)(\s*)<a:stretch>/, `$1${spec.srcRect}<a:stretch>`)
        if (spec.geom !== 'rect') frag = frag.replace('<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>', `<a:prstGeom prst="${spec.geom}"><a:avLst>${spec.avLst}</a:avLst></a:prstGeom>`)
        frag = frag.replace(/(<\/a:prstGeom>)[\s\S]*?<\/p:spPr>/, `$1${spec.ln}${spec.fx}</p:spPr>`)
        if (!spec.alt) frag = frag.replace(/ descr="preencoded\.png"/, ' descr=""')
      } else if (spec.kind === 'table') {
        frag = frag.replace(/<a:tbl>[\s\S]*<\/a:tbl>/, spec.tbl)
        frag = frag.replace(/<a:ext cx="\d+" cy="\d+"\/>/, `<a:ext cx="${spec.cx}" cy="${spec.cy}"/>`)
      }
    } catch (err) { warn(`slide ${info.num}: patch ${name} failed: ${err && err.message}`) }
    return frag
  })
  // 3) background gradient (pptxgenjs only does solid)
  if (info.bg && info.bg.t === 'grad') {
    xml = xml.replace(/<p:bg>[\s\S]*?<\/p:bg>/, `<p:bg><p:bgPr>${fillXml(info.bg, deck.theme, 1)}<a:effectLst/></p:bgPr></p:bg>`)
  }
  // 4) hidden slide
  if (info.slide.hidden) xml = xml.replace(/<p:sld /, '<p:sld show="0" ')
  // 5) transition + animations (after clrMapOvr, transition first)
  let extra = ''
  try { extra += transitionXml(info.slide.transition) } catch (err) { warn(`slide ${info.num}: transition skipped: ${err && err.message}`) }
  try {
    const t = timingXml(info, idByName, tagByName, warn)
    if (t) extra += t
  } catch (err) { warn(`slide ${info.num}: animations skipped: ${err && err.message}`) }
  if (extra) {
    if (xml.includes('</p:clrMapOvr>')) xml = xml.replace('</p:clrMapOvr>', `</p:clrMapOvr>${extra}`)
    else xml = xml.replace('</p:sld>', `${extra}</p:sld>`)
  }
  return xml
}

// ------------------------------------------------------------ transitions
const DIR1 = { left: 'l', right: 'r', up: 'u', down: 'd' }
const OPP1 = { left: 'r', right: 'l', up: 'd', down: 'u' }
function transitionXml(tr) {
  if (!tr || !tr.type || tr.type === 'none') return ''
  const dir = tr.dir || 'left'
  const dur = Math.round(clamp(num(tr.dur, 600), 100, 10000))
  const spd = dur <= 450 ? 'fast' : dur <= 800 ? 'med' : 'slow'
  let inner, p14 = false
  switch (tr.type) {
    case 'fade': inner = '<p:fade/>'; break
    case 'push': inner = `<p:push dir="${DIR1[dir] || 'l'}"/>`; break
    case 'wipe': inner = `<p:wipe dir="${OPP1[dir] || 'r'}"/>`; break
    case 'cover': inner = `<p:cover dir="${DIR1[dir] || 'l'}"/>`; break
    case 'uncover': inner = `<p:pull dir="${DIR1[dir] || 'l'}"/>`; break
    case 'zoom': inner = '<p:zoom dir="in"/>'; break
    case 'split': inner = `<p:split orient="${dir === 'up' || dir === 'down' ? 'horz' : 'vert'}" dir="out"/>`; break
    case 'dissolve': inner = '<p:dissolve/>'; break
    case 'flip': inner = `<p14:flip dir="${dir === 'right' ? 'r' : 'l'}"/>`; p14 = true; break
    default: inner = '<p:fade/>'
  }
  const NS_MC = 'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"'
  const NS_P14 = 'xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"'
  // p14:dur needs the p14 namespace, so everything goes in mc:AlternateContent with a plain fallback
  const fallbackInner = p14 ? '<p:fade/>' : inner
  return `<mc:AlternateContent ${NS_MC}><mc:Choice ${NS_P14} Requires="p14"><p:transition spd="${spd}" p14:dur="${dur}">${inner}</p:transition></mc:Choice><mc:Fallback><p:transition spd="${spd}">${fallbackInner}</p:transition></mc:Fallback></mc:AlternateContent>`
}

// ------------------------------------------------------------ animations
function timingXml(info, idByName, specByName, warn) {
  const anims = (info.slide.anims || []).filter(Boolean)
  if (!anims.length) return ''
  const steps = []
  const bld = new Map()
  for (const a of anims) {
    const name = info.names.get(a.el)
    if (!name || !idByName[name]) {
      warn(`slide ${info.num}: animation ${a.id || ''} skipped: target ${a.el} ${info.groupIds.has(a.el) ? 'is a group (flattened on export)' : 'was not exported as a single object'}`)
      continue
    }
    const spec = specByName[name]
    const spid = idByName[name]
    const kind = a.kind || 'in'
    const eff = effectDef(kind, a.fx, a.dir, clamp(num(a.dur, 500), 1, 60000), spid)
    if (!eff) { warn(`slide ${info.num}: animation ${kind}/${a.fx} not supported, skipped`); continue }
    const trig = a.trigger === 'with' || a.trigger === 'after' ? a.trigger : 'click'
    if (trig === 'click' || !steps.length) steps.push({ click: trig === 'click', slots: [] })
    const step = steps[steps.length - 1]
    if (!step.slots.length || (trig === 'after' && step.slots[step.slots.length - 1].effs.length)) step.slots.push({ effs: [] })
    const slot = step.slots[step.slots.length - 1]
    slot.effs.push({ eff, trig, delay: Math.max(0, Math.round(num(a.delay))), spid, isSp: spec && spec.kind === 'sp', isChart: spec && spec.kind === 'chart' })
    if (spec && spec.kind === 'sp' && !bld.has(spid)) bld.set(spid, 'sp')
    if (spec && spec.kind === 'chart' && !bld.has(spid)) bld.set(spid, 'chart')
  }
  if (!steps.length) return ''
  // ids inside the generated XML are '@@' placeholders, numbered in document order below
  let body = ''
  for (let si = 0; si < steps.length; si++) {
    const step = steps[si]
    let start = 0
    let slots = ''
    for (let k = 0; k < step.slots.length; k++) {
      const slot = step.slots[k]
      let end = 0
      let effs = ''
      slot.effs.forEach((e, idx) => {
        end = Math.max(end, e.delay + e.eff.total)
        const node = idx === 0 ? (k === 0 ? (step.click ? 'clickEffect' : (e.trig === 'with' ? 'withEffect' : 'afterEffect')) : 'afterEffect') : 'withEffect'
        const grp = e.isSp || e.isChart ? ' grpId="0"' : ''
        effs += `<p:par><p:cTn id="@@" presetID="${e.eff.presetID}" presetClass="${e.eff.cls}" presetSubtype="${e.eff.subtype}" fill="hold"${grp} nodeType="${node}"><p:stCondLst><p:cond delay="${e.delay}"/></p:stCondLst><p:childTnLst>${e.eff.xml}</p:childTnLst></p:cTn></p:par>`
      })
      slots += `<p:par><p:cTn id="@@" fill="hold"><p:stCondLst><p:cond delay="${start}"/></p:stCondLst><p:childTnLst>${effs}</p:childTnLst></p:cTn></p:par>`
      start += end
    }
    const cond = si === 0 && !step.click
      ? '<p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>'
      : '<p:cond delay="indefinite"/>'
    body += `<p:par><p:cTn id="@@" fill="hold"><p:stCondLst>${cond}</p:stCondLst><p:childTnLst>${slots}</p:childTnLst></p:cTn></p:par>`
  }
  // assign document-order ids: root=1, mainSeq=2, then every remaining id in order of appearance
  let counter = 2
  const xmlBody = body.replace(/\bid="@@"|\bid="#(\d+)"/g, () => `id="${++counter}"`)
  let bldXml = ''
  for (const [spid, kind] of bld) {
    bldXml += kind === 'chart'
      ? `<p:bldGraphic spid="${spid}" grpId="0"><p:bldAsOne/></p:bldGraphic>`
      : `<p:bldP spid="${spid}" grpId="0" animBg="1"/>`
  }
  return '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>' +
    '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>' + xmlBody +
    '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>' +
    '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>' +
    '</p:childTnLst></p:cTn></p:par></p:tnLst>' + (bldXml ? `<p:bldLst>${bldXml}</p:bldLst>` : '') + '</p:timing>'
}

const SUBTYPE = { left: 8, right: 2, up: 1, down: 4 }
/** Returns {presetID, cls, subtype, xml, total} ; ids inside xml are '@@' placeholders (renumbered in document order). */
function effectDef(kind, fx, dir, dur, spid) {
  const T = `<p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl>`
  const ID = 'id="@@"'
  const set = (vis, delay = 0) => `<p:set><p:cBhvr><p:cTn ${ID} dur="1" fill="hold"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst></p:cTn>${T}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="${vis}"/></p:to></p:set>`
  const filt = (filter, tr) => `<p:animEffect transition="${tr}" filter="${filter}"><p:cBhvr><p:cTn ${ID} dur="${dur}"/>${T}</p:cBhvr></p:animEffect>`
  const anim = (attr, from, to) => `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn ${ID} dur="${dur}" fill="hold"/>${T}<p:attrNameLst><p:attrName>${attr}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:strVal val="${from}"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="${to}"/></p:val></p:tav></p:tavLst></p:anim>`
  const animFlt = (attr, from, to) => `<p:anim calcmode="lin" valueType="num"><p:cBhvr><p:cTn ${ID} dur="${dur}" fill="hold"/>${T}<p:attrNameLst><p:attrName>${attr}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:fltVal val="${from}"/></p:val></p:tav><p:tav tm="100000"><p:val><p:fltVal val="${to}"/></p:val></p:tav></p:tavLst></p:anim>`
  const d = SUBTYPE[dir] ? dir : 'down'
  const offs = {
    left: ['0-#ppt_w/2', '#ppt_y'], right: ['1+#ppt_w/2', '#ppt_y'], up: ['#ppt_x', '0-#ppt_h/2'], down: ['#ppt_x', '1+#ppt_h/2']
  }[d]
  const wipeF = `wipe(${d})`
  if (kind === 'in') {
    switch (fx) {
      case 'appear': return { presetID: 1, cls: 'entr', subtype: 0, total: 1, xml: set('visible') }
      case 'fly': return { presetID: 2, cls: 'entr', subtype: SUBTYPE[d], total: dur, xml: set('visible') + anim('ppt_x', offs[0], '#ppt_x') + anim('ppt_y', offs[1], '#ppt_y') }
      case 'zoom': return { presetID: 53, cls: 'entr', subtype: 16, total: dur, xml: set('visible') + anim('ppt_w', '0', '#ppt_w') + anim('ppt_h', '0', '#ppt_h') + filt('fade', 'in') }
      case 'wipe': return { presetID: 22, cls: 'entr', subtype: SUBTYPE[d], total: dur, xml: set('visible') + filt(wipeF, 'in') }
      case 'spin': return { presetID: 31, cls: 'entr', subtype: 0, total: dur, xml: set('visible') + anim('ppt_w', '0', '#ppt_w') + anim('ppt_h', '0', '#ppt_h') + animFlt('style.rotation', 90, 0) + filt('fade', 'in') }
      case 'float': return { presetID: 42, cls: 'entr', subtype: 0, total: dur, xml: set('visible') + filt('fade', 'in') + anim('ppt_y', '#ppt_y+.1', '#ppt_y') }
      case 'fade': case 'bounce': default: return { presetID: 10, cls: 'entr', subtype: 0, total: dur, xml: set('visible') + filt('fade', 'in') } // bounce -> fade
    }
  }
  if (kind === 'out') {
    switch (fx) {
      case 'disappear': return { presetID: 1, cls: 'exit', subtype: 0, total: 1, xml: set('hidden') }
      case 'fly': return { presetID: 2, cls: 'exit', subtype: SUBTYPE[d], total: dur, xml: anim('ppt_x', '#ppt_x', offs[0]) + anim('ppt_y', '#ppt_y', offs[1]) + set('hidden', dur - 1) }
      case 'zoom': return { presetID: 53, cls: 'exit', subtype: 16, total: dur, xml: anim('ppt_w', '#ppt_w', '0') + anim('ppt_h', '#ppt_h', '0') + filt('fade', 'out') + set('hidden', dur - 1) }
      case 'wipe': return { presetID: 22, cls: 'exit', subtype: SUBTYPE[d], total: dur, xml: filt(wipeF, 'out') + set('hidden', dur - 1) }
      case 'fade': default: return { presetID: 10, cls: 'exit', subtype: 0, total: dur, xml: filt('fade', 'out') + set('hidden', dur - 1) }
    }
  }
  if (kind === 'emph') {
    const bh = (extra = '') => `<p:cBhvr><p:cTn ${ID} dur="${dur}" fill="hold"${extra}/>${T}`
    switch (fx) {
      case 'grow': return { presetID: 6, cls: 'emph', subtype: 0, total: dur, xml: `<p:animScale>${bh()}</p:cBhvr><p:by x="150000" y="150000"/></p:animScale>` }
      case 'pulse': return { presetID: 6, cls: 'emph', subtype: 0, total: dur, xml: `<p:animScale>${bh(' autoRev="1"')}</p:cBhvr><p:by x="110000" y="110000"/></p:animScale>` }
      case 'spin': return { presetID: 8, cls: 'emph', subtype: 0, total: dur, xml: `<p:animRot by="21600000">${bh()}<p:attrNameLst><p:attrName>r</p:attrName></p:attrNameLst></p:cBhvr></p:animRot>` }
      case 'teeter': {
        const q = Math.max(1, Math.round(dur / 4)), h = Math.max(1, Math.round(dur / 2))
        const seg = (by, delay, dd) => `<p:animRot by="${by}"><p:cBhvr><p:cTn ${ID} dur="${dd}" fill="hold"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst></p:cTn>${T}<p:attrNameLst><p:attrName>r</p:attrName></p:attrNameLst></p:cBhvr></p:animRot>`
        return { presetID: 32, cls: 'emph', subtype: 0, total: dur, xml: seg(300000, 0, q) + seg(-600000, q, h) + seg(300000, q + h, q) }
      }
      default: return null
    }
  }
  return null
}
