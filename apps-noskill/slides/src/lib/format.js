// Text formatting commands: inline (when editing) or whole-element (when only selected)
import { app, selEls, checkpoint, curSlide, layoutOfSlide } from './store.svelte.js'
import { effStyle, color, fontName } from './resolve.js'
import * as rt from './richtext.js'

const INLINE = { bold: 'bold', italic: 'italic', underline: 'underline', strike: 'strikeThrough' }

export function isEditingText() { return !!rt.getEditor() && (app.editing || app.editingCell) }

export function fmtApply(prop, value) {
  if (isEditingText()) return applyLive(prop, value)
  applyWhole(prop, value)
}

function applyLive(prop, value) {
  if (INLINE[prop]) rt.execInline(INLINE[prop])
  else if (prop === 'size') rt.inlineSize(value)
  else if (prop === 'color') rt.inlineColor(hexOf(value))
  else if (prop === 'font') rt.inlineFont(fontName(value, app.deck.theme))
  else if (prop === 'align') rt.paraEach((p) => { p.style.textAlign = value })
  else if (prop === 'list') {
    const el = selEls()[0]
    const base = el ? effStyle(el, app.deck, curSlide().layout).list : 'none'
    let ps = []
    rt.paraEach((p) => ps.push(p))
    const allSame = ps.length && ps.every((p) => (p.getAttribute('data-l') ?? base) === value)
    const v = allSame ? 'none' : value
    ps.forEach((p) => p.setAttribute('data-l', v))
  } else if (prop === 'indent') rt.paraEach((p) => {
    const l = Math.max(0, Math.min(4, +(p.getAttribute('data-lvl') || 0) + value))
    if (l) p.setAttribute('data-lvl', l); else p.removeAttribute('data-lvl')
  })
  else return applyWhole(prop, value) // element-level (valign, lh, ls)
  readLive()
}

function hexOf(c) { return color(c, app.deck.theme) }

function applyWhole(prop, value) {
  const els = selEls().filter((e) => e.type === 'text' || e.type === 'shape' || e.type === 'table' || (app.view === 'master' && e.type !== 'image'))
  if (!els.length) return
  checkpoint('fmt:' + prop)
  for (const e of els) {
    if (e.type === 'table') {
      if (prop === 'size') e.size = value
      continue
    }
    const st = (e.style = { ...(e.style || {}) })
    const eff = effStyle(e, app.deck, curSlide().layout)
    if (prop in INLINE || prop === 'bold' || prop === 'italic' || prop === 'underline') {
      const key = prop === 'strike' ? null : prop
      if (!key) { if (e.html !== undefined) e.html = rt.unwrapTags(e.html, ['s', 'strike']); continue }
      const next = !eff[key]
      st[key] = next
      if (e.html !== undefined) e.html = rt.unwrapTags(e.html, key === 'bold' ? ['b', 'strong'] : key === 'italic' ? ['i', 'em'] : ['u'])
    } else if (prop === 'size') { st.size = value; if (e.html !== undefined) e.html = rt.stripInline(e.html, ['font-size']) }
    else if (prop === 'color') { st.color = value; if (e.html !== undefined) e.html = rt.stripInline(e.html, ['color']) }
    else if (prop === 'font') { st.font = value; if (e.html !== undefined) e.html = rt.stripInline(e.html, ['font-family']) }
    else if (prop === 'align') { st.align = value; if (e.html !== undefined) e.html = rt.setParaAttr(e.html, (p) => { p.style.textAlign = ''; if (!p.getAttribute('style')) p.removeAttribute('style') }) }
    else if (prop === 'list') {
      const nv = eff.list === value ? 'none' : value
      st.list = nv
      if (e.html !== undefined) e.html = rt.setParaAttr(e.html, (p) => p.removeAttribute('data-l'))
    } else if (prop === 'indent') {
      if (e.html !== undefined) e.html = rt.setParaAttr(e.html, (p) => { const l = Math.max(0, Math.min(4, +(p.getAttribute('data-lvl') || 0) + value)); if (l) p.setAttribute('data-lvl', l); else p.removeAttribute('data-lvl') })
    } else st[prop] = value // valign, lh, ls
  }
}

/** live readout of format state (for toolbar highlighting) */
export function readLive() {
  if (!isEditingText()) { app.fmtLive = null; return }
  const ed = rt.getEditor()
  const s = window.getSelection()
  let node = s.anchorNode
  if (!node || !ed.contains(node)) { return }
  if (node.nodeType === 3) node = node.parentNode
  const cs = getComputedStyle(node)
  const ps = rt.currentParaState()
  app.fmtLive = {
    bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'), underline: document.queryCommandState('underline'),
    strike: document.queryCommandState('strikeThrough'),
    size: Math.round(parseFloat(cs.fontSize) * 10) / 10, color: cs.color, font: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
    align: ps?.align || cs.textAlign, list: ps?.l || null
  }
}

/** state to show in toolbar: live (editing) or from the first selected element */
export function toolbarFmt() {
  const els = selEls()
  const el = els.find((e) => e.type === 'text' || e.type === 'shape' || (app.view === 'master' && !['image', 'chart', 'table', 'connector', 'group'].includes(e.type)))
  if (app.editing && app.fmtLive) return app.fmtLive
  if (!el) return null
  const eff = effStyle(el, app.deck, curSlide().layout)
  return { bold: !!eff.bold, italic: !!eff.italic, underline: !!eff.underline, size: eff.size, color: color(eff.color, app.deck.theme), font: fontName(eff.font, app.deck.theme), align: eff.align, list: eff.list, valign: eff.valign, lh: eff.lh, token: eff.color }
}

document.addEventListener('selectionchange', () => { if (app.editing || app.editingCell) readLive() })
