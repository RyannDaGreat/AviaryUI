// Rich-text helpers: sanitising contenteditable output into the restricted html subset,
// and selection-based formatting commands.

const INLINE_OK = new Set(['B', 'I', 'U', 'S', 'SPAN', 'BR'])
const MAP = { STRONG: 'B', EM: 'I', STRIKE: 'S', DEL: 'S', FONT: 'SPAN' }

function rgbToHex(v) {
  const m = v.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/)
  if (!m) return v
  return '#' + [m[1], m[2], m[3]].map((n) => (+n).toString(16).padStart(2, '0')).join('')
}

function cleanStyle(node) {
  const out = []
  const st = node.style
  if (!st) return ''
  if (st.color) out.push('color:' + rgbToHex(st.color))
  if (st.fontSize && /px$/.test(st.fontSize)) out.push('font-size:' + st.fontSize)
  if (st.fontFamily) out.push('font-family:' + st.fontFamily.replace(/"/g, "'"))
  if (st.fontWeight === 'bold' || +st.fontWeight >= 600) out.push('font-weight:700')
  if (st.fontStyle === 'italic') out.push('font-style:italic')
  if (st.textDecorationLine && st.textDecorationLine.includes('underline')) out.push('text-decoration:underline')
  return out.join(';')
}

function convertInline(node, doc, parent) {
  for (const ch of [...node.childNodes]) {
    if (ch.nodeType === 3) { parent.appendChild(doc.createTextNode(ch.nodeValue)); continue }
    if (ch.nodeType !== 1) continue
    let tag = ch.tagName
    if (MAP[tag]) tag = MAP[tag]
    if (tag === 'BR') { parent.appendChild(doc.createElement('br')); continue }
    if (tag === 'P' || tag === 'DIV' || tag === 'LI' || tag === 'UL' || tag === 'OL') { convertInline(ch, doc, parent); continue }
    if (!INLINE_OK.has(tag)) { convertInline(ch, doc, parent); continue }
    const n = doc.createElement(tag.toLowerCase())
    if (ch.tagName === 'FONT') {
      const st = []
      if (ch.getAttribute('color')) st.push('color:' + ch.getAttribute('color'))
      if (ch.getAttribute('face')) st.push("font-family:" + ch.getAttribute('face').replace(/"/g, "'"))
      if (ch.dataset && ch.dataset.px) st.push('font-size:' + ch.dataset.px + 'px')
      const own = cleanStyle(ch)
      if (own) st.push(own)
      if (st.length) n.setAttribute('style', st.join(';'))
    } else if (tag === 'SPAN') {
      const s = cleanStyle(ch)
      if (s) n.setAttribute('style', s)
    }
    convertInline(ch, doc, n)
    // drop empty plain spans, unwrap style-less spans
    if (n.tagName === 'SPAN' && !n.getAttribute('style')) { while (n.firstChild) parent.appendChild(n.firstChild); continue }
    parent.appendChild(n)
  }
}

/** turn arbitrary editor DOM into the canonical html subset (string) */
export function sanitizeHtml(root) {
  const doc = document.implementation.createHTMLDocument('')
  const out = doc.createElement('div')
  const blocks = []
  let loose = null
  const flush = () => { loose = null }
  for (const ch of [...root.childNodes]) {
    const isBlock = ch.nodeType === 1 && /^(P|DIV|LI|H[1-6])$/.test(ch.tagName)
    if (isBlock) {
      flush()
      const p = doc.createElement('p')
      const dl = ch.getAttribute('data-l'), lvl = ch.getAttribute('data-lvl')
      if (dl) p.setAttribute('data-l', dl)
      if (lvl && lvl !== '0') p.setAttribute('data-lvl', lvl)
      const ta = ch.style && ch.style.textAlign
      if (ta) p.setAttribute('style', 'text-align:' + ta)
      convertInline(ch, doc, p)
      // nested blocks (div > div) flatten into the same paragraph via convertInline
      blocks.push(p)
    } else if (ch.nodeType === 1 && /^(UL|OL)$/.test(ch.tagName)) {
      flush()
      for (const li of ch.children) {
        const p = doc.createElement('p')
        p.setAttribute('data-l', ch.tagName === 'UL' ? 'bullet' : 'number')
        convertInline(li, doc, p)
        blocks.push(p)
      }
    } else {
      if (!loose) { loose = doc.createElement('p'); blocks.push(loose) }
      if (ch.nodeType === 3) loose.appendChild(doc.createTextNode(ch.nodeValue))
      else if (ch.nodeType === 1) {
        const tmp = doc.createElement('div'); tmp.appendChild(ch.cloneNode(true)); convertInline(tmp, doc, loose)
      }
    }
  }
  for (const b of blocks) out.appendChild(b)
  let html = out.innerHTML.replace(/\u200b/g, '')
  if (!html.trim()) html = '<p></p>'
  return html
}

export function textOf(html) {
  return (html || '').replace(/<br\s*\/?>/g, '\n').replace(/<\/p>/g, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim()
}
export function plainToHtml(text) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return text.split('\n').map((l) => `<p>${esc(l)}</p>`).join('')
}

// ------------------------------------------------------------ selection --
let editorEl = null
let saved = null
export function setEditor(el) { editorEl = el; saved = null }
export function getEditor() { return editorEl }

document.addEventListener('selectionchange', () => {
  if (!editorEl) return
  const s = window.getSelection()
  if (s.rangeCount && editorEl.contains(s.anchorNode)) saved = s.getRangeAt(0).cloneRange()
})
export function restoreSel() {
  if (!editorEl) return false
  if (document.activeElement === editorEl) {
    const cur = window.getSelection()
    if (cur.rangeCount && editorEl.contains(cur.anchorNode)) return true // live selection wins over the saved one
  }
  editorEl.focus({ preventScroll: true })
  if (saved) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(saved) }
  return true
}
export function selectAllInEditor() {
  if (!editorEl) return
  editorEl.focus({ preventScroll: true })
  const r = document.createRange(); r.selectNodeContents(editorEl)
  const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); saved = r.cloneRange()
}
export function hasRangeSel() { return !!(saved && !saved.collapsed) }

function fixFonts(px) {
  if (!editorEl) return
  editorEl.querySelectorAll('font').forEach((f) => {
    const sp = document.createElement('span')
    const st = []
    if (f.getAttribute('size') === '7' && px) st.push('font-size:' + px + 'px')
    else if (f.style.fontSize) st.push('font-size:' + f.style.fontSize)
    if (f.getAttribute('color')) st.push('color:' + f.getAttribute('color'))
    if (f.getAttribute('face')) st.push('font-family:' + f.getAttribute('face'))
    if (f.style.color) st.push('color:' + f.style.color)
    sp.setAttribute('style', st.join(';'))
    while (f.firstChild) sp.appendChild(f.firstChild)
    f.replaceWith(sp)
  })
  // strip redundant font-size from nested spans created by chrome
  editorEl.querySelectorAll('span[style]').forEach((s) => { if (!s.getAttribute('style').trim()) s.replaceWith(...s.childNodes) })
}

export function execInline(cmd, val, px) {
  if (!restoreSel()) return false
  document.execCommand('styleWithCSS', false, false)
  document.execCommand(cmd, false, val)
  fixFonts(px)
  return true
}
export function inlineSize(px) { return execInline('fontSize', '7', px) }
export function inlineColor(c) { return execInline('foreColor', c) }
export function inlineFont(f) { return execInline('fontName', f) }

/** paragraph-level attributes for all paragraphs touched by the selection */
export function paraEach(fn) {
  if (!restoreSel()) return false
  const s = window.getSelection()
  if (!s.rangeCount) return false
  const r = s.getRangeAt(0)
  const ps = [...editorEl.children].filter((p) => {
    if (p.tagName !== 'P') return false
    return r.intersectsNode(p)
  })
  if (!ps.length && editorEl.firstElementChild) ps.push(editorEl.firstElementChild)
  ps.forEach(fn)
  return true
}
export function currentParaState() {
  if (!editorEl) return null
  const s = window.getSelection()
  if (!s.rangeCount || !editorEl.contains(s.anchorNode)) return null
  let n = s.anchorNode
  while (n && n.parentNode !== editorEl) n = n.parentNode
  if (!n || n.nodeType !== 1) return null
  return { l: n.getAttribute('data-l'), lvl: +(n.getAttribute('data-lvl') || 0), align: n.style.textAlign || null }
}

export function stripInline(html, props) {
  // remove inline overrides (font-size, color, font-family, b/i/u) from html - used when a whole element gets a base style
  const t = document.createElement('div')
  t.innerHTML = html
  t.querySelectorAll('[style]').forEach((n) => {
    for (const p of props) n.style.removeProperty(p)
    if (!n.getAttribute('style')) n.removeAttribute('style')
  })
  t.querySelectorAll('span:not([style])').forEach((n) => n.replaceWith(...n.childNodes))
  return t.innerHTML
}
export function unwrapTags(html, tags) {
  const t = document.createElement('div')
  t.innerHTML = html
  t.querySelectorAll(tags.join(',')).forEach((n) => n.replaceWith(...n.childNodes))
  return t.innerHTML
}
export function setParaAttr(html, fn) {
  const t = document.createElement('div')
  t.innerHTML = html
  t.querySelectorAll(':scope > p').forEach(fn)
  return t.innerHTML
}
