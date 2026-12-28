import { app, serializeDeck, loadDeckText, toast, deckWithAssets, endEdit, autosaveNow, prefetchAssets } from './store.svelte.js'

const EXT = '.pslides'
const TYPES = [{ description: 'Penguin Slides deck', accept: { 'application/json': ['.pslides', '.json'] } }]
let warnedFallback = false

function baseName() { return (app.fileName || 'Untitled deck').replace(/\.(pslides|json|pptx|pdf)$/i, '') }

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a)
  a.click()
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url) }, 2000)
}

function explainFallback() {
  if (warnedFallback) return
  warnedFallback = true
  if (!window.isSecureContext) toast('This page is not served over https, so the browser does not offer its file-picker API. Files are saved as downloads and opened with a file chooser instead.', 'info', 8000)
  else toast('Your browser has no direct file access API; saving as a download instead.', 'info', 6000)
}

export async function saveDeck(forceAs = false) {
  endEdit()
  const text = serializeDeck()
  const blob = new Blob([text], { type: 'application/json' })
  if (app.fsa && window.isSecureContext) {
    try {
      let h = app.fileHandle
      if (!h || forceAs) {
        h = await window.showSaveFilePicker({ suggestedName: baseName() + EXT, types: TYPES })
        app.fileHandle = h
      }
      const w = await h.createWritable()
      await w.write(blob)
      await w.close()
      app.fileName = h.name
      app.dirty = false
      app.lastSaved = Date.now()
      toast('Saved ' + h.name, 'ok', 2200)
      return true
    } catch (e) {
      if (e && e.name === 'AbortError') return false
      toast('Direct save failed (' + (e.message || e.name) + '). Falling back to a download.', 'warn', 6000)
    }
  } else explainFallback()
  const name = baseName() + EXT
  downloadBlob(blob, name)
  app.fileName = name
  app.dirty = false
  app.lastSaved = Date.now()
  toast('Saved ' + name + ' to your downloads folder', 'ok', 3000)
  return true
}

export async function openDeck() {
  if (app.fsa && window.isSecureContext) {
    try {
      const [h] = await window.showOpenFilePicker({ types: TYPES })
      const f = await h.getFile()
      loadDeckText(await f.text(), f.name, h)
      toast('Opened ' + f.name, 'ok', 2000)
      return
    } catch (e) {
      if (e && e.name === 'AbortError') return
      toast('Could not open the file: ' + (e.message || e.name), 'error', 6000)
      return
    }
  }
  explainFallback()
  document.getElementById('open-input')?.click()
}

export async function openFileObject(f) {
  try {
    loadDeckText(await f.text(), f.name.replace(/\.pslides$/, ''), null)
    toast('Opened ' + f.name, 'ok', 2000)
  } catch (e) { toast(e.message || 'Could not open the file', 'error', 6000) }
}

// -------------------------------------------------------------- exports --
const rasterCache = new Map()
/** SVG data URL -> bitmap data URL for PowerPoint (once per asset, <=1500px, JPEG when opaque to keep files small) */
export function rasterize(dataUrl) {
  if (rasterCache.has(dataUrl)) return rasterCache.get(dataUrl)
  const p = new Promise((res) => {
    const img = new Image()
    img.onload = () => {
      const nw = img.naturalWidth || 1600, nh = img.naturalHeight || 1000
      const k = Math.min(1, 1500 / Math.max(nw, nh)) * (Math.max(nw, nh) < 1500 ? 1500 / Math.max(nw, nh) : 1)
      const cw = Math.max(1, Math.round(nw * k)), ch = Math.max(1, Math.round(nh * k))
      const cv = document.createElement('canvas')
      cv.width = cw; cv.height = ch
      const ctx = cv.getContext('2d')
      ctx.drawImage(img, 0, 0, cw, ch)
      // opaque images become JPEG (grainy art compresses ~20x better than PNG); transparent ones stay PNG
      const sm = document.createElement('canvas'); sm.width = 24; sm.height = 24
      const sc = sm.getContext('2d'); sc.drawImage(cv, 0, 0, 24, 24)
      const d = sc.getImageData(0, 0, 24, 24).data
      let opaque = true
      for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { opaque = false; break }
      res(opaque ? cv.toDataURL('image/jpeg', 0.86) : cv.toDataURL('image/png'))
    }
    img.onerror = () => res(dataUrl)
    img.src = dataUrl
  })
  rasterCache.set(dataUrl, p)
  return p
}

export async function exportPptxFile() {
  endEdit()
  toast('Building PowerPoint file…', 'info', 1500)
  try {
    const { exportPptx } = await import('./pptx.js')
    const warnings = []
    const buf = await exportPptx(deckWithAssets(), { rasterize, warnings })
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' })
    const name = baseName() + '.pptx'
    if (app.fsa && window.isSecureContext) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'PowerPoint presentation', accept: { 'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'] } }] })
        const w = await h.createWritable(); await w.write(blob); await w.close()
        toast('Exported ' + h.name, 'ok'); return
      } catch (e) { if (e && e.name === 'AbortError') return }
    }
    downloadBlob(blob, name)
    toast('Exported ' + name + (warnings.length ? ` (${warnings.length} warnings)` : ''), 'ok', 3500)
  } catch (e) {
    console.error(e)
    toast('PPTX export failed: ' + (e.message || e), 'error', 8000)
  }
}

export async function exportPdf() {
  endEdit()
  app.printing = true
  await prefetchAssets(app.deck)
  await new Promise((r) => setTimeout(r, 400))
  try { await document.fonts.ready } catch {}
  toast('In the print dialog choose “Save as PDF” as the destination (landscape, no margins).', 'info', 6000)
  setTimeout(() => {
    const done = () => { app.printing = false; window.removeEventListener('afterprint', done) }
    window.addEventListener('afterprint', done)
    try { window.print() } catch (e) { toast('Printing is not available: ' + e.message, 'error'); app.printing = false }
    // some browsers never fire afterprint when the dialog is blocked
    setTimeout(() => { if (app.printing && document.visibilityState === 'visible') { /* keep until afterprint */ } }, 1000)
  }, 150)
}

export { autosaveNow }
