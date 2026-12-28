import * as S from './store.svelte.js'
import { app, selEls, curSlide } from './store.svelte.js'
import { saveDeck, openDeck, exportPptxFile, exportPdf } from './files.js'
import { fmtApply, isEditingText } from './format.js'
import { SHAPES } from './resolve.js'

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

const nav = (d) => () => { S.selectSlide(app.cur + d) }

export function startShow(fromStart = true) {
  S.endEdit()
  app.show.start = fromStart ? 0 : app.cur
  app.show.remote = false
  app.mode = 'show'
}
export function startPresenter() {
  S.endEdit()
  app.show.start = app.cur
  app.mode = 'presenter'
}

export function pickImage() { document.getElementById('img-input')?.click() }
export function tool(kind, extra = {}) {
  S.endEdit()
  app.tool = app.tool && app.tool.kind === kind && app.tool.shape === extra.shape && app.tool.conn === extra.conn ? null : { kind, ...extra }
}

export const A = {
  'file.new': { label: 'New deck', key: 'Ctrl+Alt+N', run: () => { if (!app.dirty || confirm('Discard unsaved changes and start a new deck?')) S.newDeck() } },
  'file.open': { label: 'Open…', key: 'Ctrl+O', run: () => openDeck() },
  'file.save': { label: 'Save', key: 'Ctrl+S', run: () => saveDeck(false) },
  'file.saveas': { label: 'Save as…', key: 'Ctrl+Shift+S', run: () => saveDeck(true) },
  'file.pptx': { label: 'Export PowerPoint (.pptx)', run: () => exportPptxFile() },
  'file.pdf': { label: 'Export PDF (print)…', key: 'Ctrl+P', run: () => exportPdf() },
  'file.home': { label: 'Start screen', run: () => { S.autosaveNow(); app.mode = 'start' } },
  'edit.undo': { label: 'Undo', key: 'Ctrl+Z', run: () => S.undo() },
  'edit.redo': { label: 'Redo', key: 'Ctrl+Y', alt: ['Ctrl+Shift+Z'], run: () => S.redo() },
  'edit.cut': { label: 'Cut', key: 'Ctrl+X', run: () => S.copySel(true) },
  'edit.copy': { label: 'Copy', key: 'Ctrl+C', run: () => S.copySel(false) },
  'edit.paste': { label: 'Paste', key: 'Ctrl+V', run: () => { if (!S.pasteClip()) S.toast('Nothing to paste. (To paste an image, copy it first.)', 'info', 2200) } },
  'edit.dup': { label: 'Duplicate', key: 'Ctrl+D', run: () => S.duplicateSel() },
  'edit.delete': { label: 'Delete', key: 'Delete', alt: ['Backspace'], run: () => (app.view === 'sorter' || (app.focusPane === 'slides' && !app.sel.length) ? S.deleteSlide() : S.deleteSelection()) },
  'edit.all': { label: 'Select all', key: 'Ctrl+A', run: () => { app.sel = S.curList().filter((e) => !(e.locked && app.view !== 'master')).map((e) => e.id) } },
  'slide.new': { label: 'New slide', key: 'Ctrl+M', run: () => S.addSlide() },
  'slide.dup': { label: 'Duplicate slide', key: 'Ctrl+Shift+D', run: () => S.duplicateSlide() },
  'slide.del': { label: 'Delete slide', run: () => S.deleteSlide() },
  'slide.hide': { label: 'Hide / show slide', run: () => S.toggleHidden() },
  'slide.prev': { label: 'Previous slide', key: 'PageUp', run: nav(-1) },
  'slide.next': { label: 'Next slide', key: 'PageDown', run: nav(1) },
  'slide.up': { label: 'Move slide up', key: 'Ctrl+Shift+ArrowUp', run: () => S.moveSlide(app.cur, app.cur - 1) },
  'slide.down': { label: 'Move slide down', key: 'Ctrl+Shift+ArrowDown', run: () => S.moveSlide(app.cur, app.cur + 1) },
  'ins.text': { label: 'Text box', key: 'Ctrl+Alt+T', run: () => tool('text') },
  'ins.image': { label: 'Image…', key: 'Ctrl+Alt+I', run: () => pickImage() },
  'ins.table': { label: 'Table', run: () => S.insertTable(4, 4) },
  'ins.chart': { label: 'Chart', run: () => { S.insertChart('column'); app.dialog = 'chart' } },
  'ins.connector': { label: 'Connector', key: 'Ctrl+Alt+L', run: () => tool('connector', { conn: 'straight' }) },
  'arr.group': { label: 'Group', key: 'Ctrl+G', run: () => S.groupSel() },
  'arr.ungroup': { label: 'Ungroup', key: 'Ctrl+Shift+G', run: () => S.ungroupSel() },
  'arr.front': { label: 'Bring to front', key: 'Ctrl+Shift+]', run: () => S.reorder('front') },
  'arr.back': { label: 'Send to back', key: 'Ctrl+Shift+[', run: () => S.reorder('back') },
  'arr.forward': { label: 'Bring forward', key: 'Ctrl+]', run: () => S.reorder('forward') },
  'arr.backward': { label: 'Send backward', key: 'Ctrl+[', run: () => S.reorder('backward') },
  'fmt.bold': { label: 'Bold', key: 'Ctrl+B', run: () => fmtApply('bold') },
  'fmt.italic': { label: 'Italic', key: 'Ctrl+I', run: () => fmtApply('italic') },
  'fmt.underline': { label: 'Underline', key: 'Ctrl+U', run: () => fmtApply('underline') },
  'fmt.left': { label: 'Align left', key: 'Ctrl+L', run: () => fmtApply('align', 'left') },
  'fmt.center': { label: 'Align center', key: 'Ctrl+E', run: () => fmtApply('align', 'center') },
  'fmt.right': { label: 'Align right', key: 'Ctrl+R', run: () => fmtApply('align', 'right') },
  'view.fit': { label: 'Zoom to fit', key: 'Ctrl+0', run: () => (app.zoom = 'fit') },
  'view.in': { label: 'Zoom in', key: 'Ctrl+=', alt: ['Ctrl++'], run: () => (app.zoom = Math.min(3, (typeof app.zoom === 'number' ? app.zoom : 0.6) * 1.2)) },
  'view.out': { label: 'Zoom out', key: 'Ctrl+-', run: () => (app.zoom = Math.max(0.2, (typeof app.zoom === 'number' ? app.zoom : 0.6) / 1.2)) },
  'view.snap': { label: 'Snap to guides', run: () => (app.snap = !app.snap) },
  'view.guides': { label: 'Show alignment guides', run: () => (app.guides = !app.guides) },
  'view.grid': { label: 'Show grid (snaps to 20 px)', key: "Ctrl+'", run: () => (app.grid = !app.grid) },
  'view.notes': { label: 'Speaker notes pane', run: () => (app.notesOpen = !app.notesOpen) },
  'view.timing': { label: 'Animation timing pane', run: () => (app.timing = !app.timing) },
  'view.sorter': { label: 'Slide sorter view', run: () => { S.endEdit(); app.view = app.view === 'sorter' ? 'edit' : 'sorter' } },
  'view.master': { label: 'Slide master view', run: () => { S.endEdit(); if (app.view === 'master') { app.view = 'edit' } else { const l = S.layoutOfSlide(curSlide()); app.mSel = { mid: l.master.id, lid: l.layout.id }; app.view = 'master'; app.sel = [] } } },
  'show.start': { label: 'Slideshow from start', key: 'F5', run: () => startShow(true) },
  'show.current': { label: 'Slideshow from current slide', key: 'Shift+F5', run: () => startShow(false) },
  'show.presenter': { label: 'Presenter view', key: 'Alt+F5', alt: ['Ctrl+Shift+F5'], run: () => startPresenter() },
  'help.keys': { label: 'Keyboard shortcuts', key: '?', run: () => (app.dialog = 'shortcuts') },
  'help.about': { label: 'About Penguin Slides', run: () => (app.dialog = 'about') }
}

export function shortcutOf(id) {
  const k = A[id]?.key
  if (!k) return ''
  return isMac ? k.replace('Ctrl', '⌘').replace('Alt', '⌥').replace('Shift', '⇧').replace(/\+/g, '') : k
}

// -------- key matching ------------------------------------------------------
const lookup = new Map()
for (const [id, a] of Object.entries(A)) {
  for (const k of [a.key, ...(a.alt || [])]) if (k) lookup.set(k.toLowerCase(), id)
}
function keyName(e) {
  const parts = []
  let k = e.key
  if (e.code === 'BracketRight') k = ']'
  if (e.code === 'BracketLeft') k = '['
  if (e.ctrlKey || e.metaKey) parts.push('ctrl')
  if (e.altKey) parts.push('alt')
  if (e.shiftKey && k !== '?' && k !== '+') parts.push('shift')
  if (k === ' ') k = 'space'
  parts.push(k.length === 1 ? k.toLowerCase() : k.toLowerCase())
  return parts.join('+')
}

export function handleKey(e) {
  const t = e.target
  const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
  const name = keyName(e)
  if (app.dialog && name !== 'escape') return
  if (name === 'escape') {
    if (app.dialog) { app.dialog = null; return }
    if (app.ctxMenu) { app.ctxMenu = null; return }
    if (app.menu) { app.menu = null; return }
    if (app.tool) { app.tool = null; return }
    if (app.cropping) { app.cropping = null; return }
    if (app.editing || app.editingCell) { S.endEdit(); return }
    if (app.view === 'sorter') { app.view = 'edit'; return }
    if (app.sel.length) { app.sel = []; return }
    return
  }
  if (typing) {
    // inside text editing / inputs: only a few global shortcuts
    if (['ctrl+s', 'ctrl+shift+s', 'f5', 'shift+f5'].includes(name)) { e.preventDefault(); A[lookup.get(name)].run() }
    if (t.isContentEditable && ['ctrl+l', 'ctrl+e', 'ctrl+r'].includes(name)) { e.preventDefault(); A[lookup.get(name)].run() }
    if (t.isContentEditable && (name === 'tab' || name === 'shift+tab')) { e.preventDefault(); fmtApply('indent', e.shiftKey ? -1 : 1) }
    return
  }
  const id = lookup.get(name)
  if (id) {
    e.preventDefault()
    if (app.mode !== 'edit') return
    A[id].run()
    return
  }
  if (app.mode !== 'edit') return
  // navigation + nudge
  if (name.startsWith('arrow') || name.startsWith('shift+arrow')) {
    const k = e.key
    if (app.sel.length) {
      e.preventDefault()
      const d = e.shiftKey ? 10 : 1
      S.nudge(k === 'ArrowLeft' ? -d : k === 'ArrowRight' ? d : 0, k === 'ArrowUp' ? -d : k === 'ArrowDown' ? d : 0)
    } else if (!e.shiftKey && app.view === 'edit') {
      e.preventDefault()
      if (k === 'ArrowUp' || k === 'ArrowLeft') S.selectSlide(app.cur - 1)
      else S.selectSlide(app.cur + 1)
    }
    return
  }
  if (name === 'enter' || name === 'f2') {
    const els = selEls()
    if (els.length === 1 && (els[0].type === 'text' || els[0].type === 'shape')) { e.preventDefault(); S.startEdit(els[0].id) }
    else if (els.length === 1 && els[0].type === 'table') { e.preventDefault(); app.editingCell = { id: els[0].id, r: 0, c: 0 } }
    else if (els.length === 1 && els[0].type === 'image') { e.preventDefault(); app.cropping = els[0].id }
    else if (els.length === 1 && els[0].type === 'chart') { e.preventDefault(); app.dialog = 'chart' }
    return
  }
  if (name === 'home' && app.view === 'edit') { S.selectSlide(0); return }
  if (name === 'end' && app.view === 'edit') { S.selectSlide(app.deck.slides.length - 1); return }
  if (name === 'pageup' || name === 'pagedown') { e.preventDefault(); S.selectSlide(app.cur + (name === 'pagedown' ? 1 : -1)) }
}

export const SHAPE_LIST = SHAPES
