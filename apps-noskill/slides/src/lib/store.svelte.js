import { SW, SH, uid, clone, newSlide, newText, newShape, newImage, newTable, newChart, newConnector, newGroup, fixConnectorBox, findLayout, findEl, walk } from './model.js'
import { THEMES, buildMaster, defaultTheme } from './themes.js'
import { sitePoint } from './resolve.js'
import { bounds, unionBounds, rotPoint, center } from './geom.js'
import { isSvg, cachedRaster, rasterForDisplay } from './raster.js'

// ------------------------------------------------------------------ state --
export const assets = {} // assetId -> dataURL (kept outside of undo history; append-only)

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='
const bumped = new Set()
/** URL to show on screen for an image asset (SVG artwork is swapped for a cached bitmap once it is ready) */
export function displaySrc(id) {
  const u = assets[id]
  if (!u) return ''
  if (!isSvg(u)) return u
  const c = cachedRaster(u)
  if (c) return c
  if (!bumped.has(u)) { bumped.add(u); rasterForDisplay(u).then(() => { app.av++ }) }
  return BLANK
}
export function prefetchAssets(deck) {
  return Promise.all(Object.values(deck ? usedAssets(deck) : assets).filter(isSvg).map((u) => rasterForDisplay(u).then(() => { bumped.add(u) }))).then(() => { app.av++ })
}

export const app = $state({
  mode: 'start', // start | edit | show | presenter
  deck: null,
  cur: 0,
  sel: [],
  editing: null, // element id being text edited
  editingCell: null, // {id, r, c}
  cropping: null, // image element id in crop mode
  tool: null, // null | {kind:'text'|'shape'|'connector'|'image'..., shape?}
  view: 'edit', // edit | sorter | master
  mSel: { mid: null, lid: null }, // master view selection (lid null => master itself)
  panel: 'format', // format | animate | slide
  timing: false,
  zoom: 'fit',
  snap: true,
  guides: true,
  grid: false,
  notesOpen: true,
  fileName: 'Untitled deck',
  fileHandle: null,
  dirty: false,
  toasts: [],
  av: 0, // asset version (bump to refresh images)
  canUndo: false,
  canRedo: false,
  dialog: null, // 'chart' | 'shortcuts' | 'about' | 'theme' | 'notes-big' ...
  menu: null,
  ctxMenu: null,
  show: { start: 0, remote: false },
  secure: typeof window !== 'undefined' ? window.isSecureContext : true,
  fsa: typeof window !== 'undefined' && 'showSaveFilePicker' in window,
  guidesNow: { x: [], y: [] },
  lastSaved: null,
  recentColors: [],
  freshText: null,
  focusPane: 'canvas',
  previewing: false,
  printing: false,
  fmtLive: null,
  selAnim: null
})

// ---------------------------------------------------------------- history --
let undoStack = [], redoStack = [], lastKey = null, lastKeyT = 0, gestureOpen = false
const snap = () => JSON.stringify({ deck: $state.snapshot(app.deck), cur: app.cur })

function syncFlags() { app.canUndo = undoStack.length > 0; app.canRedo = redoStack.length > 0 }
export function resetHistory() { undoStack = []; redoStack = []; lastKey = null; gestureOpen = false; syncFlags() }

export function checkpoint(key) {
  const now = Date.now()
  if (key && key === lastKey && now - lastKeyT < 900) { lastKeyT = now; return }
  undoStack.push(snap())
  if (undoStack.length > 120) undoStack.shift()
  redoStack = []
  lastKey = key || null
  lastKeyT = now
  syncFlags()
  markDirty()
}
/** call before the first mutation of a drag gesture */
export function touch() { if (!gestureOpen) { checkpoint(); gestureOpen = true } markDirty() }
export function endGesture() { gestureOpen = false; lastKey = null }
export function discardCheckpoint() { undoStack.pop(); syncFlags() }

export function edit(fn, key) { checkpoint(key); fn(); fixAll() }

function restore(s) {
  const o = JSON.parse(s)
  app.deck = o.deck
  app.cur = Math.min(o.cur, o.deck.slides.length - 1)
  app.sel = app.sel.filter((id) => !!findEl(curSlide().elements, id))
  app.editing = null; app.editingCell = null; app.cropping = null
  markDirty()
}
export function undo() {
  if (app.editing || app.editingCell) endEdit()
  if (!undoStack.length) return
  redoStack.push(snap())
  restore(undoStack.pop())
  lastKey = null
  syncFlags()
}
export function redo() {
  if (app.editing || app.editingCell) endEdit()
  if (!redoStack.length) return
  undoStack.push(snap())
  restore(redoStack.pop())
  lastKey = null
  syncFlags()
}

// ------------------------------------------------------------- accessors --
export const curSlide = () => app.deck.slides[app.cur]
export function layoutOfSlide(s) { return findLayout(app.deck, s.layout) }
export function selEls() {
  const l = curList()
  return app.sel.map((id) => l.find((e) => e.id === id)).filter(Boolean)
}
/** list of elements the canvas edits right now (slide elements, or master/layout parts in master view) */
export function curList() {
  if (app.view === 'master') {
    const m = app.deck.masters.find((x) => x.id === app.mSel.mid) || app.deck.masters[0]
    if (!app.mSel.lid) return m.elements
    const l = m.layouts.find((x) => x.id === app.mSel.lid) || m.layouts[0]
    return [...l.elements, ...l.placeholders]
  }
  return curSlide().elements
}
export function ownerArray(el) {
  const d = app.deck
  if (app.view === 'master') {
    for (const m of d.masters) {
      if (m.elements.includes(el)) return m.elements
      for (const l of m.layouts) { if (l.elements.includes(el)) return l.elements; if (l.placeholders.includes(el)) return l.placeholders }
    }
  }
  return curSlide().elements
}

export function markDirty() {
  app.dirty = true
  scheduleAutosave()
}

// ---------------------------------------------------------------- toasts --
export function toast(msg, kind = 'info', ms = 3800) {
  const id = uid('t')
  app.toasts.push({ id, msg, kind })
  setTimeout(() => { app.toasts = app.toasts.filter((t) => t.id !== id) }, ms)
}

// --------------------------------------------------------------- autosave --
let asT = null, asWarned = false
function scheduleAutosave() {
  if (asT) clearTimeout(asT)
  asT = setTimeout(autosaveNow, 1500)
}
export function autosaveNow() {
  if (!app.deck || app.mode === 'start') return
  try {
    const txt = serializeDeck()
    localStorage.setItem('penguin-slides:autosave', txt)
    localStorage.setItem('penguin-slides:autosave-meta', JSON.stringify({ title: app.deck.title, name: app.fileName, t: Date.now(), n: app.deck.slides.length }))
    asWarned = false
  } catch (e) {
    if (!asWarned) { toast('Autosave to browser storage failed (deck too large?). Please use File → Save to keep your work.', 'warn', 7000); asWarned = true }
  }
}
export function autosaveMeta() {
  try { const m = localStorage.getItem('penguin-slides:autosave-meta'); return m ? JSON.parse(m) : null } catch { return null }
}
export function loadAutosave() {
  try {
    const t = localStorage.getItem('penguin-slides:autosave')
    if (!t) return false
    loadDeckText(t)
    return true
  } catch (e) { toast('Could not restore autosave: ' + e.message, 'error'); return false }
}

// ------------------------------------------------------------- (de)serialise --
export function usedAssets(deck) {
  const used = {}
  const visit = (els) => walk(els, (e) => { if (e.type === 'image' && e.asset && assets[e.asset]) used[e.asset] = assets[e.asset] })
  for (const s of deck.slides) visit(s.elements)
  for (const m of deck.masters) { visit(m.elements); for (const l of m.layouts) visit(l.elements) }
  return used
}
export function serializeDeck() {
  const d = $state.snapshot(app.deck)
  return JSON.stringify({ app: 'penguin-slides', ...d, assets: usedAssets(d) })
}
export function deckWithAssets() {
  const d = $state.snapshot(app.deck)
  return { ...d, assets: usedAssets(d) }
}
export function validateDeck(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.slides) || !Array.isArray(o.masters) || !o.theme) throw new Error('This file is not a Penguin Slides deck.')
  if (!o.slides.length) throw new Error('The deck has no slides.')
  for (const s of o.slides) { s.elements = s.elements || []; s.anims = s.anims || []; s.notes = s.notes || ''; s.transition = s.transition || { type: 'none', dir: 'left', dur: 600 } }
  return o
}
export function loadDeckObject(o, name, handle = null) {
  validateDeck(o)
  const a = o.assets || {}
  for (const k in a) assets[k] = a[k]
  delete o.assets; delete o.app
  app.av++
  app.deck = o
  app.cur = 0
  app.sel = []
  app.editing = null; app.editingCell = null; app.cropping = null
  app.view = 'edit'
  app.mode = 'edit'
  app.fileName = name || o.title || 'Untitled deck'
  app.fileHandle = handle
  app.dirty = false
  resetHistory()
  prefetchAssets(o)
}
export function loadDeckText(text, name, handle) {
  let o
  try { o = JSON.parse(text) } catch { throw new Error('The file is not valid JSON, so it cannot be a Penguin Slides deck.') }
  loadDeckObject(o, name, handle)
}

// -------------------------------------------------------------- new deck --
export function blankDeck() {
  const masters = [buildMaster('clean'), buildMaster('bold'), buildMaster('frame'), buildMaster('plain')]
  const d = { v: 1, title: 'Untitled deck', w: SW, h: SH, theme: defaultTheme(), masters, slides: [] }
  const lay = masters[0].layouts[0]
  d.slides.push(newSlide(lay.id, { elements: phElements(lay) }))
  return d
}
export function newDeck() {
  app.deck = blankDeck()
  app.cur = 0; app.sel = []; app.view = 'edit'; app.mode = 'edit'
  app.fileName = 'Untitled deck'; app.fileHandle = null; app.dirty = false
  resetHistory()
}

export function phElements(layout) {
  return layout.placeholders.map((p) => ({ id: uid(), type: 'text', ph: p.id, x: p.x, y: p.y, w: p.w, h: p.h, rot: 0, html: '', style: {} }))
}

// ---------------------------------------------------------------- slides --
export function selectSlide(i) {
  if (app.editing || app.editingCell) endEdit()
  app.cur = Math.max(0, Math.min(app.deck.slides.length - 1, i))
  app.sel = []; app.cropping = null
}
export function addSlide(layoutId, at) {
  endEdit()
  const cs = curSlide()
  let lid = layoutId
  if (!lid) {
    const { master, layout } = layoutOfSlide(cs)
    lid = layout.id.endsWith('-title') ? master.layouts[1].id : layout.id
  }
  const { layout } = findLayout(app.deck, lid)
  checkpoint()
  const s = newSlide(layout.id, { elements: phElements(layout) })
  const idx = at ?? app.cur + 1
  app.deck.slides.splice(idx, 0, s)
  app.cur = idx; app.sel = []
}
function reidEls(els, map = {}) {
  const out = clone(els)
  walk(out, (e) => { const n = uid(); map[e.id] = n; e.id = n })
  walk(out, (e) => {
    if (e.type === 'connector') {
      if (e.from) e.from = map[e.from.id] ? { ...e.from, id: map[e.from.id] } : e.from
      if (e.to) e.to = map[e.to.id] ? { ...e.to, id: map[e.to.id] } : e.to
    }
  })
  return out
}
export function cloneSlide(s) {
  const map = {}
  const n = clone(s)
  n.id = uid('s')
  n.elements = reidEls(s.elements, map)
  n.anims = n.anims.map((a) => ({ ...a, id: uid('a'), el: map[a.el] || a.el })).filter((a) => map[a.el] || true)
  return n
}
export function duplicateSlide(i = app.cur) {
  endEdit(); checkpoint()
  app.deck.slides.splice(i + 1, 0, cloneSlide(app.deck.slides[i]))
  app.cur = i + 1; app.sel = []
}
export function deleteSlide(i = app.cur) {
  if (app.deck.slides.length <= 1) { toast('A deck needs at least one slide.', 'warn'); return }
  endEdit(); checkpoint()
  app.deck.slides.splice(i, 1)
  app.cur = Math.min(app.cur, app.deck.slides.length - 1)
  if (i < app.cur) app.cur--
  app.sel = []
}
export function moveSlide(from, to) {
  if (from === to || to < 0 || to >= app.deck.slides.length) return
  checkpoint()
  const [s] = app.deck.slides.splice(from, 1)
  app.deck.slides.splice(to, 0, s)
  app.cur = to
}
export function toggleHidden(i = app.cur) { checkpoint(); const s = app.deck.slides[i]; s.hidden = !s.hidden }

export function setSlideLayout(slide, layoutId) {
  const { layout } = findLayout(app.deck, layoutId)
  checkpoint()
  slide.layout = layout.id
  const phEls = slide.elements.filter((e) => e.ph)
  const used = new Set()
  const typeOf = (e) => {
    const old = app.deck.masters.flatMap((m) => m.layouts).flatMap((l) => l.placeholders).find((p) => p.id === e.ph)
    return old ? old.type : 'text'
  }
  const claimed = new Map()
  for (const p of layout.placeholders) {
    const hit = phEls.find((e) => !used.has(e.id) && typeOf(e) === p.type)
    if (hit) { used.add(hit.id); claimed.set(p.id, hit) }
  }
  const fresh = []
  for (const p of layout.placeholders) {
    const hit = claimed.get(p.id)
    if (hit) { hit.ph = p.id; hit.x = p.x; hit.y = p.y; hit.w = p.w; hit.h = p.h; hit.moved = false }
    else fresh.push({ id: uid(), type: 'text', ph: p.id, x: p.x, y: p.y, w: p.w, h: p.h, rot: 0, html: '', style: {} })
  }
  // orphan placeholders: drop if empty, otherwise detach into plain text boxes keeping their look
  const orphan = phEls.filter((e) => !used.has(e.id))
  for (const e of orphan) {
    const txt = (e.html || '').replace(/<[^>]*>/g, '').trim()
    if (!txt) { slide.elements.splice(slide.elements.indexOf(e), 1); continue }
    const ph = app.deck.masters.flatMap((m) => m.layouts).flatMap((l) => l.placeholders).find((p) => p.id === e.ph)
    e.style = { ...(ph ? ph.style : {}), ...(e.style || {}) }
    delete e.ph
  }
  // put placeholders at the bottom of the z-order
  slide.elements.unshift(...fresh)
  fixAll()
}

// ---------------------------------------------------------- element utils --
export function fixAll() {
  const s = app.deck && app.deck.slides[app.cur]
  if (s && app.view !== 'master') updateConnectors(s.elements)
}
export function updateConnectors(els) {
  for (const c of els) {
    if (c.type !== 'connector') continue
    let ch = false
    if (c.from) { const t = els.find((e) => e.id === c.from.id); if (t) { c.p1 = sitePoint(t, c.from.site); ch = true } else c.from = null }
    if (c.to) { const t = els.find((e) => e.id === c.to.id); if (t) { c.p2 = sitePoint(t, c.to.site); ch = true } else c.to = null }
    if (ch) fixConnectorBox(c)
  }
}
export function moveEl(e, dx, dy) {
  e.x += dx; e.y += dy
  if (e.type === 'connector') { e.p1.x += dx; e.p1.y += dy; e.p2.x += dx; e.p2.y += dy }
}
export function scaleEl(e, sx, sy) {
  e.x *= sx; e.y *= sy; e.w *= sx; e.h *= sy
  if (e.type === 'connector') { e.p1.x *= sx; e.p1.y *= sy; e.p2.x *= sx; e.p2.y *= sy }
  if (e.type === 'table') { e.rows = e.rows.map((r) => r * sy); e.cols = e.cols.map((c) => c * sx) }
  if (e.type === 'group') for (const c of e.children) scaleEl(c, sx, sy)
}

export function removeEls(ids) {
  const arr = curList()
  checkpoint()
  const s = curSlide()
  const set = new Set(ids)
  const owner = app.view === 'master' ? null : s.elements
  for (const id of ids) {
    const e = arr.find((x) => x.id === id)
    if (!e) continue
    const oa = ownerArray(e)
    const i = oa.indexOf(e)
    if (i >= 0) oa.splice(i, 1)
  }
  if (owner) {
    s.anims = s.anims.filter((a) => !set.has(a.el))
    for (const c of s.elements) { if (c.type === 'connector') { if (c.from && set.has(c.from.id)) c.from = null; if (c.to && set.has(c.to.id)) c.to = null } }
  }
  app.sel = app.sel.filter((i) => !set.has(i))
}
export function deleteSelection() {
  if (!app.sel.length) return
  const els = selEls().filter((e) => !e.locked || app.view === 'master')
  if (app.view === 'master') {
    // placeholders may be deleted in master view too
    removeEls(app.sel); return
  }
  if (!els.length) { toast('The selected object is locked by the slide master.', 'warn'); return }
  removeEls(els.map((e) => e.id))
}

/** the array new objects are added to: slide elements, or the master / layout decoration in master view */
function targetArr() {
  if (app.view !== 'master') return curSlide().elements
  const m = app.deck.masters.find((x) => x.id === app.mSel.mid) || app.deck.masters[0]
  if (!app.mSel.lid) return m.elements
  return (m.layouts.find((l) => l.id === app.mSel.lid) || m.layouts[0]).elements
}
export function addElement(el, { select = true, anim = false } = {}) {
  checkpoint()
  const arr = targetArr()
  arr.push(el)
  if (select) app.sel = [el.id]
  return el
}

export function insertText(rect) {
  const el = newText({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, html: '<p></p>', style: { size: 32 }, autoH: true })
  addElement(el)
  app.editing = el.id
  return el
}
export function insertShape(kind, rect) {
  const el = newShape(kind, { x: rect.x, y: rect.y, w: rect.w, h: rect.h })
  if (kind === 'ellipse' || kind === 'star5' || kind === 'heart') { /* keep */ }
  addElement(el)
  return el
}
export function insertConnector(p1, p2, from, to, kind = 'straight') {
  const c = newConnector(p1, p2, { from, to, kind })
  addElement(c)
  return c
}
export function insertTable(rows, cols) {
  const el = newTable(rows, cols)
  el.x = (SW - el.w) / 2; el.y = (SH - el.h) / 2
  return addElement(el)
}
export function insertChart(ctype = 'column') {
  const el = newChart(ctype)
  el.x = (SW - el.w) / 2; el.y = (SH - el.h) / 2 + 20
  return addElement(el)
}

export async function importImageFile(file) {
  if (!file.type.startsWith('image/')) throw new Error(`"${file.name}" is not an image file.`)
  const dataUrl = await readDataUrl(file)
  return placeImage(await maybeShrink(dataUrl, file.type), file.name)
}
export function readDataUrl(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Could not read ' + file.name)); r.readAsDataURL(file) })
}
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That image could not be decoded.')); i.src = src }) }
async function maybeShrink(src, type) {
  if (type === 'image/svg+xml' || type === 'image/gif') return src
  const img = await loadImg(src)
  const max = 2200
  if (Math.max(img.naturalWidth, img.naturalHeight) <= max && src.length < 3_000_000) return src
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
  const cv = document.createElement('canvas')
  cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k)
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height)
  return cv.toDataURL(type === 'image/png' ? 'image/png' : 'image/jpeg', 0.88)
}
export async function placeImage(dataUrl, name = '', at = null) {
  const img = await loadImg(dataUrl)
  const id = uid('a')
  assets[id] = dataUrl
  app.av++
  const nw = img.naturalWidth || 800, nh = img.naturalHeight || 600
  const k = Math.min(1, 900 / nw, 560 / nh)
  const w = Math.round(nw * k), h = Math.round(nh * k)
  const el = newImage(id, w, h, { x: at ? at.x - w / 2 : (SW - w) / 2, y: at ? at.y - h / 2 : (SH - h) / 2, alt: name.replace(/\.[^.]+$/, '') })
  addElement(el)
  return el
}

// ------------------------------------------------------------ clipboard --
let clip = null
export function copySel(cut = false) {
  const els = selEls()
  if (!els.length) return
  clip = { els: clone($state.snapshot(els)), n: 0 }
  if (cut) deleteSelection()
  else toast('Copied', 'info', 1200)
}
export function pasteClip() {
  if (!clip) return false
  clip.n++
  const map = {}
  const els = reidEls(clip.els, map)
  checkpoint()
  const off = 20 * clip.n
  const arr = targetArr()
  for (const e of els) { moveEl(e, off, off); e.moved = true; delete e.ph; arr.push(e) }
  app.sel = els.map((e) => e.id)
  return true
}
export const hasClip = () => !!clip

export function elName(e) {
  if (!e) return '(missing)'
  if (e.name) return e.name
  if (e.type === 'text' || e.type === 'shape') {
    const t = (e.html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
    if (t) return (e.type === 'shape' ? '' : '') + (t.length > 26 ? t.slice(0, 26) + '…' : t)
    return e.type === 'shape' ? e.shape : e.ph ? 'Placeholder' : 'Text box'
  }
  return { image: 'Picture', table: 'Table', chart: 'Chart', connector: 'Connector', group: 'Group' }[e.type] || e.type
}
export function addAnim(elId, kind, fx) {
  const s = curSlide()
  checkpoint()
  const a = { id: uid('a'), el: elId, kind, fx, dir: 'left', trigger: s.anims.length && app.multiAnim ? 'with' : 'click', dur: kind === 'emph' ? 700 : 600, delay: 0 }
  s.anims.push(a)
  app.selAnim = a.id
  return a
}
export function moveAnim(id, d) {
  const s = curSlide()
  const i = s.anims.findIndex((a) => a.id === id), j = i + d
  if (i < 0 || j < 0 || j >= s.anims.length) return
  checkpoint()
  const [a] = s.anims.splice(i, 1)
  s.anims.splice(j, 0, a)
}
export function removeAnim(id) {
  const s = curSlide()
  checkpoint()
  s.anims = s.anims.filter((a) => a.id !== id)
  if (app.selAnim === id) app.selAnim = null
}
export function duplicateSel() {
  const els = selEls()
  if (!els.length) return
  checkpoint()
  const map = {}
  const copies = reidEls($state.snapshot(els), map)
  const arr = ownerArray(els[0])
  for (const e of copies) { moveEl(e, 24, 24); delete e.ph; e.moved = true; arr.push(e) }
  app.sel = copies.map((e) => e.id)
}

// ----------------------------------------------------------------- order --
export function reorder(mode) {
  const els = selEls()
  if (!els.length) return
  const arr = ownerArray(els[0])
  checkpoint()
  const sel = arr.filter((e) => app.sel.includes(e.id))
  const rest = arr.filter((e) => !app.sel.includes(e.id))
  let out
  if (mode === 'front') out = [...rest, ...sel]
  else if (mode === 'back') out = [...sel, ...rest]
  else {
    out = [...arr]
    if (mode === 'forward') {
      for (let i = out.length - 2; i >= 0; i--) if (app.sel.includes(out[i].id) && !app.sel.includes(out[i + 1].id)) [out[i], out[i + 1]] = [out[i + 1], out[i]]
    } else {
      for (let i = 1; i < out.length; i++) if (app.sel.includes(out[i].id) && !app.sel.includes(out[i - 1].id)) [out[i], out[i - 1]] = [out[i - 1], out[i]]
    }
  }
  arr.splice(0, arr.length, ...out)
}

// ---------------------------------------------------------- group/ungroup --
export function groupSel() {
  const els = selEls().filter((e) => !e.ph)
  if (els.length < 2) { toast('Select two or more objects to group (placeholders cannot be grouped).', 'warn'); return }
  checkpoint()
  const s = curSlide()
  const b = unionBounds(els)
  const idx = Math.max(...els.map((e) => s.elements.indexOf(e)))
  const kids = clone($state.snapshot(els))
  const ids = new Set(kids.map((k) => k.id))
  for (const k of kids) {
    moveEl(k, -b.x, -b.y)
    if (k.type === 'connector') { if (k.from && !ids.has(k.from.id)) k.from = null; if (k.to && !ids.has(k.to.id)) k.to = null }
  }
  const g = newGroup(kids, { x: b.x, y: b.y, w: b.w, h: b.h })
  const ordered = [...els].sort((a, b2) => s.elements.indexOf(a) - s.elements.indexOf(b2))
  const sorted = kids.sort((a, b2) => ordered.findIndex((o) => o.id === a.id) - ordered.findIndex((o) => o.id === b2.id))
  g.children = sorted
  const removeIds = new Set(els.map((e) => e.id))
  s.elements = s.elements.filter((e) => !removeIds.has(e.id))
  s.anims = s.anims.filter((a) => !removeIds.has(a.el))
  const at = Math.min(s.elements.length, idx - els.length + 1)
  s.elements.splice(at, 0, g)
  app.sel = [g.id]
}
export function ungroupSel() {
  const gs = selEls().filter((e) => e.type === 'group')
  if (!gs.length) return
  checkpoint()
  const s = curSlide()
  const out = []
  for (const g of gs) {
    const i = s.elements.indexOf(g)
    const kids = clone($state.snapshot(g.children))
    const gc = center(g)
    for (const k of kids) {
      moveEl(k, g.x, g.y)
      if (g.rot) {
        const c = rotPoint(k.x + k.w / 2, k.y + k.h / 2, gc.x, gc.y, g.rot)
        k.x = c.x - k.w / 2; k.y = c.y - k.h / 2; k.rot = (k.rot || 0) + g.rot
      }
    }
    s.elements.splice(i, 1, ...kids)
    s.anims = s.anims.filter((a) => a.el !== g.id)
    out.push(...kids.map((k) => k.id))
  }
  app.sel = out
}

// -------------------------------------------------------- align/distribute --
export function align(mode) {
  const els = selEls()
  if (!els.length) return
  checkpoint()
  const ref = els.length === 1 ? { x: 0, y: 0, w: SW, h: SH, r: SW, b: SH } : unionBounds(els)
  for (const e of els) {
    const b = bounds(e)
    let dx = 0, dy = 0
    if (mode === 'left') dx = ref.x - b.x
    if (mode === 'center') dx = ref.x + ref.w / 2 - (b.x + b.w / 2)
    if (mode === 'right') dx = ref.r - b.r
    if (mode === 'top') dy = ref.y - b.y
    if (mode === 'middle') dy = ref.y + ref.h / 2 - (b.y + b.h / 2)
    if (mode === 'bottom') dy = ref.b - b.b
    moveEl(e, dx, dy); e.moved = true
  }
  fixAll()
}
export function distribute(axis) {
  const els = selEls()
  if (els.length < 3) { toast('Select three or more objects to distribute.', 'warn'); return }
  checkpoint()
  const items = els.map((e) => ({ e, b: bounds(e) })).sort((a, b) => (axis === 'h' ? a.b.x - b.b.x : a.b.y - b.b.y))
  const first = items[0].b, last = items[items.length - 1].b
  const total = items.reduce((s, i) => s + (axis === 'h' ? i.b.w : i.b.h), 0)
  const span = axis === 'h' ? last.r - first.x : last.b - first.y
  const gap = (span - total) / (items.length - 1)
  let pos = axis === 'h' ? first.x : first.y
  for (const it of items) {
    const d = pos - (axis === 'h' ? it.b.x : it.b.y)
    if (axis === 'h') moveEl(it.e, d, 0); else moveEl(it.e, 0, d)
    pos += (axis === 'h' ? it.b.w : it.b.h) + gap
  }
  fixAll()
}
export function nudge(dx, dy) {
  const els = selEls().filter((e) => !e.locked || app.view === 'master')
  if (!els.length) return
  checkpoint('nudge')
  for (const e of els) { moveEl(e, dx, dy); e.moved = true }
  fixAll()
}
export function flip(axis) {
  const els = selEls()
  if (!els.length) return
  checkpoint()
  for (const e of els) { if (axis === 'h') e.flipH = !e.flipH; else e.flipV = !e.flipV }
}

// ------------------------------------------------------------- properties --
/** apply patch object to selected elements (shallow) */
export function setProps(patch, key) {
  const els = selEls()
  if (!els.length) return
  checkpoint(key || 'props:' + Object.keys(patch).join(','))
  for (const e of els) { Object.assign(e, clone(patch)); if ('x' in patch || 'y' in patch || 'w' in patch || 'h' in patch) { e.moved = true; if (e.type === 'group' && 'w' in patch) scaleChildrenToBox(e) } }
  fixAll()
}
function scaleChildrenToBox(g) { /* handled in canvas via setBox */ }
export function setStyle(patch, key) {
  const els = selEls().filter((e) => e.type === 'text' || e.type === 'shape' || (app.view === 'master' && !e.type?.match(/^(image|chart|table|connector|group)$/)))
  if (!els.length) return
  checkpoint(key || 'style:' + Object.keys(patch).join(','))
  for (const e of els) { e.style = { ...(e.style || {}), ...patch } }
}
export function setBox(e, nx, ny, nw, nh) {
  const ox = e.w, oy = e.h
  e.x = nx; e.y = ny; e.w = Math.max(1, nw); e.h = Math.max(1, nh)
  if (e.type === 'group') { const sx = e.w / ox, sy = e.h / oy; for (const c of e.children) scaleEl(c, sx, sy) }
  if (e.type === 'table') { const sx = e.w / ox, sy = e.h / oy; e.cols = e.cols.map((c) => c * sx); e.rows = e.rows.map((r) => r * sy) }
  e.moved = true
}
export function setGeom(patch) {
  const els = selEls()
  if (els.length !== 1) return
  const e = els[0]
  checkpoint('geom')
  const n = { x: e.x, y: e.y, w: e.w, h: e.h, ...patch }
  if ('rot' in patch) e.rot = patch.rot
  if (e.type === 'connector') { moveEl(e, n.x - e.x, n.y - e.y); e.from = null; e.to = null }
  else setBox(e, n.x, n.y, n.w, n.h)
  fixAll()
}

// ----------------------------------------------------------------- edit --
let editHooks = { commit: null }
export function registerEditor(fn) { editHooks.commit = fn }
export function startEdit(id) { app.editing = id; app.editingCell = null; app.sel = [id] }
export function endEdit() {
  if (editHooks.commit && (app.editing || app.editingCell)) editHooks.commit()
  app.editing = null; app.editingCell = null
}

// ------------------------------------------------------------- theme etc --
export function applyTheme(t) {
  checkpoint()
  app.deck.theme = clone(t)
}
export function setThemeColor(token, val) { checkpoint('tc' + token); app.deck.theme.colors[token] = val }
export function setThemeFont(which, f) { checkpoint('tf' + which); app.deck.theme.fonts[which] = f }

export function setSlideMaster(mid) {
  const m = app.deck.masters.find((x) => x.id === mid)
  if (!m) return
  checkpoint()
  const cur = layoutOfSlide(curSlide())
  const idx = cur.master.layouts.indexOf(cur.layout)
  for (const s of app.deck.slides) {
    const ol = findLayout(app.deck, s.layout)
    const i = ol.master.layouts.indexOf(ol.layout)
    const target = m.layouts[Math.min(i, m.layouts.length - 1)]
    setSlideLayoutQuiet(s, target.id)
  }
  void idx
}
function setSlideLayoutQuiet(s, lid) {
  const keep = app.cur
  const idx = app.deck.slides.indexOf(s)
  const prev = app.cur
  app.cur = idx
  const before = undoStack.length
  setSlideLayout(s, lid)
  // setSlideLayout checkpointed; drop the extra snapshot
  if (undoStack.length > before) { undoStack.pop(); syncFlags() }
  app.cur = prev; void keep
}
export function addMaster(kind) {
  checkpoint()
  const m = buildMaster(kind)
  app.deck.masters.push(m)
  app.mSel = { mid: m.id, lid: null }
}
export function addLayout(mid) {
  const m = app.deck.masters.find((x) => x.id === mid)
  checkpoint()
  const base = m.layouts[1] || m.layouts[0]
  const l = clone(base)
  l.id = `${m.id}-c${uid('')}`
  l.name = 'Custom layout'
  l.elements.forEach((e) => (e.id = uid()))
  l.placeholders.forEach((p, i) => (p.id = `${l.id}-${p.type}${i}`))
  m.layouts.push(l)
  app.mSel = { mid: m.id, lid: l.id }
}
export function deleteLayout(mid, lid) {
  const m = app.deck.masters.find((x) => x.id === mid)
  if (m.layouts.length <= 1) { toast('A master needs at least one layout.', 'warn'); return }
  if (app.deck.slides.some((s) => s.layout === lid)) { toast('Layout is in use by a slide; change those slides first.', 'warn'); return }
  checkpoint()
  m.layouts = m.layouts.filter((l) => l.id !== lid)
  app.mSel = { mid, lid: m.layouts[0].id }
}
export function deleteMaster(mid) {
  if (app.deck.masters.length <= 1) { toast('The deck needs at least one master.', 'warn'); return }
  const m = app.deck.masters.find((x) => x.id === mid)
  if (app.deck.slides.some((s) => m.layouts.some((l) => l.id === s.layout))) { toast('This master is in use by some slides.', 'warn'); return }
  checkpoint()
  app.deck.masters = app.deck.masters.filter((x) => x.id !== mid)
  app.mSel = { mid: app.deck.masters[0].id, lid: null }
}
/** propagate layout placeholder geometry to slide elements that were not moved by the user */
export function syncLayoutToSlides(lid) {
  const { layout } = findLayout(app.deck, lid)
  for (const s of app.deck.slides) {
    if (s.layout !== lid) continue
    for (const e of s.elements) {
      const p = layout.placeholders.find((q) => q.id === e.ph)
      if (p && !e.moved) { e.x = p.x; e.y = p.y; e.w = p.w; e.h = p.h }
    }
  }
}

export function syncAllLayouts() {
  for (const m of app.deck.masters) for (const l of m.layouts) syncLayoutToSlides(l.id)
}

export { THEMES }
