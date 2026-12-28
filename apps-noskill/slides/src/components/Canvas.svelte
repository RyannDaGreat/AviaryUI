<script>
  import { tick, onMount } from 'svelte'
  import { SW, SH, findEl } from '../lib/model.js'
  import { app, curSlide, curList, selEls, touch, endGesture, checkpoint, edit, startEdit, endEdit, moveEl, setBox, updateConnectors, insertText, insertShape, insertConnector, deleteSelection, duplicateSel, importImageFile, toast, fixAll, scaleEl } from '../lib/store.svelte.js'
  import { sitePoint } from '../lib/resolve.js'
  import { bounds, unionBounds, rotPoint, center, snapBox, snap1, clamp, corners } from '../lib/geom.js'
  import { fixConnectorBox } from '../lib/model.js'
  import { displaySrc } from '../lib/store.svelte.js'
  import SlideView from './SlideView.svelte'
  import { openFileObject } from '../lib/files.js'

  let stageEl = $state(null), scaler = $state(null)
  let stageW = $state(800), stageH = $state(500)
  let drawRect = $state(null), marquee = $state(null), sitesShown = $state([]), connPreview = $state(null)

  const z = $derived(app.zoom === 'fit' ? Math.max(0.1, Math.min((stageW - 56) / SW, (stageH - 56) / SH)) : app.zoom)

  // slide used for rendering (real slide or pseudo-slide in master view)
  const view = $derived.by(() => {
    if (app.view !== 'master') return { slide: curSlide(), skipMaster: false, skipLayout: false, bg: undefined, phIds: null }
    const m = app.deck.masters.find((x) => x.id === app.mSel.mid) || app.deck.masters[0]
    if (!app.mSel.lid) return { slide: { id: '__m', layout: m.layouts[0].id, bg: null, elements: m.elements }, skipMaster: true, skipLayout: true, bg: m.bg, phIds: null }
    const l = m.layouts.find((x) => x.id === app.mSel.lid) || m.layouts[0]
    return { slide: { id: '__l', layout: l.id, bg: l.bg, elements: [...l.elements, ...l.placeholders] }, skipMaster: false, skipLayout: true, bg: undefined, phIds: new Set(l.placeholders.map((p) => p.id)) }
  })
  const slideNo = $derived(app.cur + 1)

  onMount(() => {
    const ro = new ResizeObserver(() => { if (stageEl) { stageW = stageEl.clientWidth; stageH = stageEl.clientHeight } })
    ro.observe(stageEl)
    return () => ro.disconnect()
  })

  function toSlide(e) {
    const r = scaler.getBoundingClientRect()
    return { x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z }
  }
  const list = () => curList()
  const selIds = () => app.sel

  function hitTop(target) {
    const n = target.closest ? target.closest('[data-top]') : null
    return n ? n.getAttribute('data-id') : null
  }

  // ------------------------------------------------------------- pointer --
  let drag = null

  function onDown(e) {
    if (e.button === 2) return
    const inEditor = e.target.closest && e.target.closest('.tx-in.editing')
    if (inEditor) return
    if (app.editing || app.editingCell) endEdit()
    if (app.cropping && !(e.target.closest && e.target.closest('[data-crop]'))) { app.cropping = null }
    stageEl.focus({ preventScroll: true })
    app.focusPane = 'canvas'
    const p = toSlide(e)

    // drawing tools -------------------------------------------------------
    if (app.tool) {
      e.preventDefault()
      const t = app.tool
      if (t.kind === 'connector') {
        const s = siteAt(p, null)
        drag = { type: 'connector', start: s.pt, from: s.ref, id: null }
        connPreview = { p1: s.pt, p2: s.pt, kind: t.conn || 'straight' }
      } else {
        drag = { type: 'draw', start: p, tool: t }
        drawRect = { x: p.x, y: p.y, w: 0, h: 0 }
      }
      bindWin()
      return
    }

    const h = e.target.closest && e.target.closest('[data-h]')
    if (h) { e.preventDefault(); startHandle(h.getAttribute('data-h'), e, p); return }
    const cropEl = e.target.closest && e.target.closest('[data-crop]')
    if (cropEl) { e.preventDefault(); startCrop(cropEl.getAttribute('data-crop'), e, p); return }

    const id = hitTop(e.target)
    if (id) {
      const already = app.sel.includes(id)
      if (e.shiftKey) {
        if (already) app.sel = app.sel.filter((x) => x !== id)
        else app.sel = [...app.sel, id]
        if (!app.sel.includes(id)) return
      } else if (!already) app.sel = [id]
      startMove(e, p, id, already && !e.shiftKey)
    } else {
      if (!e.shiftKey) app.sel = []
      drag = { type: 'marquee', start: p, base: e.shiftKey ? [...app.sel] : [] }
      marquee = { x: p.x, y: p.y, w: 0, h: 0 }
      bindWin()
    }
  }

  function bindWin() {
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }
  function unbindWin() {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
  }

  function startMove(e, p, id, wasSelected) {
    if (e.ctrlKey || e.altKey) { duplicateSel(); }
    const els = selEls()
    drag = {
      type: 'move', start: p, moved: false, wasSelected, id, cx: e.clientX, cy: e.clientY,
      orig: els.map((el) => ({ id: el.id, x: el.x, y: el.y, p1: el.p1 && { ...el.p1 }, p2: el.p2 && { ...el.p2 } })),
      b0: unionBounds(els)
    }
    bindWin()
  }

  function startHandle(kind, e, p) {
    const els = selEls()
    if (kind === 'p1' || kind === 'p2') {
      drag = { type: 'connend', end: kind, id: els[0].id }
      bindWin(); return
    }
    if (kind.startsWith('col:') || kind.startsWith('row:')) {
      const el = els[0]
      drag = { type: 'tline', kind: kind.slice(0, 3), i: +kind.slice(4), id: el.id, o: { x: el.x, y: el.y, w: el.w, h: el.h, rot: el.rot || 0, cols: [...el.cols], rows: [...el.rows] } }
      bindWin(); return
    }
    if (kind === 'rot') {
      const el = els[0]
      drag = { type: 'rotate', id: el.id }
      bindWin(); return
    }
    const orig = els.map((el) => ({ id: el.id, x: el.x, y: el.y, w: el.w, h: el.h, rot: el.rot || 0, type: el.type, children: undefined }))
    drag = { type: 'resize', dir: kind, orig, b0: unionBounds(els), start: p, aspect: els.length === 1 && (els[0].type === 'image' || els[0].type === 'group' && false) }
    bindWin()
  }

  function onMove(e) {
    if (!drag) return
    const p = toSlide(e)
    if (drag.type === 'move') doMove(e, p)
    else if (drag.type === 'marquee') doMarquee(p)
    else if (drag.type === 'draw') doDraw(e, p)
    else if (drag.type === 'resize') doResize(e, p)
    else if (drag.type === 'rotate') doRotate(e, p)
    else if (drag.type === 'connend') doConnEnd(e, p)
    else if (drag.type === 'connector') doConnector(e, p)
    else if (drag.type === 'crop') doCrop(e, p)
    else if (drag.type === 'tline') doTline(e, p)
  }

  function doTline(e, p) {
    const d = drag, o = d.o
    const el = list().find((x) => x.id === d.id)
    if (!el) return
    touch()
    const c = { x: o.x + o.w / 2, y: o.y + o.h / 2 }
    const q = rotPoint(p.x, p.y, c.x, c.y, -o.rot)
    if (d.kind === 'col') {
      const before = o.cols.slice(0, d.i - 1).reduce((a, b) => a + b, 0)
      const pair = o.cols[d.i - 1] + o.cols[d.i]
      const nw = clamp(q.x - o.x - before, 30, pair - 30)
      el.cols = o.cols.map((w, i) => (i === d.i - 1 ? nw : i === d.i ? pair - nw : w))
    } else {
      const before = o.rows.slice(0, d.i - 1).reduce((a, b) => a + b, 0)
      const nh = Math.max(24, q.y - o.y - before)
      el.rows = o.rows.map((h, i) => (i === d.i - 1 ? nh : h))
      el.h = el.rows.reduce((a, b) => a + b, 0)
    }
    el.moved = true
  }

  function snapThr() { return 7 / z }
  function othersBounds(exclude) {
    return list().filter((x) => !exclude.includes(x.id) && x.type !== 'connector').map((x) => bounds(x))
  }

  function doMove(e, p) {
    const d = drag
    let dx = p.x - d.start.x, dy = p.y - d.start.y
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.cx, e.clientY - d.cy) < 3) return
      d.moved = true
      const els = selEls()
      if (els.some((x) => x.locked && app.view !== 'master')) { drag = null; unbindWin(); return }
      touch()
    }
    if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0 }
    let g = { x: [], y: [] }
    if (app.snap && !e.altKey) {
      const b = { x: d.b0.x + dx, y: d.b0.y + dy, w: d.b0.w, h: d.b0.h, r: d.b0.r + dx, b: d.b0.b + dy }
      const r = snapBox(b, othersBounds(selIds()), SW, SH, snapThr(), app.grid ? 20 : 0)
      dx += r.dx; dy += r.dy
      g = { x: r.gx, y: r.gy }
    }
    app.guidesNow = app.guides ? g : { x: [], y: [] }
    const ids = new Set(selIds())
    for (const o of d.orig) {
      const el = list().find((x) => x.id === o.id)
      if (!el) continue
      el.x = o.x + dx; el.y = o.y + dy; el.moved = true
      if (el.type === 'connector') {
        el.p1 = { x: o.p1.x + dx, y: o.p1.y + dy }; el.p2 = { x: o.p2.x + dx, y: o.p2.y + dy }
        if (el.from && !ids.has(el.from.id)) el.from = null
        if (el.to && !ids.has(el.to.id)) el.to = null
      }
    }
    if (app.view !== 'master') updateConnectors(curSlide().elements)
  }

  function doMarquee(p) {
    const d = drag
    const x = Math.min(d.start.x, p.x), y = Math.min(d.start.y, p.y), w = Math.abs(p.x - d.start.x), h = Math.abs(p.y - d.start.y)
    marquee = { x, y, w, h }
    const hit = list().filter((el) => { const b = bounds(el); return b.x < x + w && b.r > x && b.y < y + h && b.b > y && !(el.locked && app.view !== 'master') }).map((el) => el.id)
    app.sel = [...new Set([...d.base, ...hit])]
  }

  function doDraw(e, p) {
    const s = drag.start
    let w = p.x - s.x, h = p.y - s.y
    if (e.shiftKey && drag.tool.kind === 'shape') { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m }
    let x = Math.min(s.x, s.x + w), y = Math.min(s.y, s.y + h)
    let ww = Math.abs(w), hh = Math.abs(h)
    if (app.snap) {
      const r = snapBox({ x, y, w: ww, h: hh, r: x + ww, b: y + hh }, othersBounds([]), SW, SH, snapThr())
      if (Math.abs(r.dx) > 0 && w >= 0) ww += r.dx
      if (Math.abs(r.dy) > 0 && h >= 0) hh += r.dy
      app.guidesNow = { x: r.gx, y: r.gy }
    }
    drawRect = { x, y, w: ww, h: hh }
  }

  function finishDraw(d) {
    const t = d.tool
    let r = drawRect
    const tiny = !r || (r.w < 8 && r.h < 8)
    if (t.kind === 'text') {
      if (tiny) r = { x: d.start.x - 4, y: d.start.y - 4, w: 420, h: 56 }
      else r = { ...r, h: Math.max(r.h, 44) }
      const el = insertText(r)
      app.freshText = el.id
    } else if (t.kind === 'shape') {
      if (tiny) r = { x: d.start.x - 100, y: d.start.y - 70, w: 200, h: 140 }
      if (['star5', 'star6', 'heart', 'plus', 'donut', 'moon'].includes(t.shape) && tiny) r = { ...r, w: 160, h: 160 }
      insertShape(t.shape, r)
    }
    app.tool = null
  }

  function siteAt(p, excludeId) {
    // find nearest connection site within reach (for connectors)
    const reach = 22 / z
    let best = null
    for (const el of list()) {
      if (el.type === 'connector' || el.id === excludeId || el.ph) continue
      for (let s = 0; s < 4; s++) {
        const q = sitePoint(el, s)
        const d = Math.hypot(q.x - p.x, q.y - p.y)
        if (d < reach && (!best || d < best.d)) best = { d, pt: q, ref: { id: el.id, site: s } }
      }
    }
    // also highlight sites of any element under the pointer
    const under = list().filter((el) => el.type !== 'connector' && !el.ph && el.id !== excludeId && p.x >= el.x - 10 && p.x <= el.x + el.w + 10 && p.y >= el.y - 10 && p.y <= el.y + el.h + 10)
    sitesShown = under.flatMap((el) => [0, 1, 2, 3].map((s) => sitePoint(el, s)))
    return best ? { pt: best.pt, ref: best.ref } : { pt: { x: p.x, y: p.y }, ref: null }
  }

  function doConnector(e, p) {
    const s = siteAt(p, drag.from?.id)
    let pt = s.pt
    if (!s.ref && e.shiftKey) { const a = drag.start; if (Math.abs(p.x - a.x) > Math.abs(p.y - a.y)) pt = { x: p.x, y: a.y }; else pt = { x: a.x, y: p.y } }
    drag.to = s.ref
    connPreview = { ...connPreview, p2: pt }
  }

  function doConnEnd(e, p) {
    const el = list().find((x) => x.id === drag.id)
    if (!el) return
    touch()
    const s = siteAt(p, el.id)
    const pt = s.pt
    if (drag.end === 'p1') { el.p1 = { ...pt }; el.from = s.ref } else { el.p2 = { ...pt }; el.to = s.ref }
    fixConnectorBox(el)
  }

  function doRotate(e, p) {
    const el = list().find((x) => x.id === drag.id)
    if (!el) return
    touch()
    const c = center(el)
    let a = (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI + 90
    a = ((a % 360) + 360) % 360
    if (e.shiftKey) a = Math.round(a / 15) * 15
    else { for (const t of [0, 45, 90, 135, 180, 225, 270, 315, 360]) if (Math.abs(a - t) < 3) a = t % 360 }
    el.rot = Math.round(a * 10) / 10
    el.moved = true
    updateConnectors(curSlide().elements)
  }

  function doResize(e, p) {
    const d = drag
    const dir = d.dir
    touch()
    if (d.orig.length === 1) {
      const o = d.orig[0]
      const el = list().find((x) => x.id === o.id)
      const c = { x: o.x + o.w / 2, y: o.y + o.h / 2 }
      const q = rotPoint(p.x, p.y, c.x, c.y, -o.rot)
      let l = o.x, r = o.x + o.w, t = o.y, b = o.y + o.h
      const lock = o.type === 'image' || e.shiftKey || o.type === 'group' && e.shiftKey
      let sx = q.x, sy = q.y
      if (app.snap && !o.rot && !e.altKey) {
        const others = othersBounds([o.id])
        const xs = [0, SW / 2, SW, ...others.flatMap((b2) => [b2.x, b2.x + b2.w / 2, b2.r])]
        const ys = [0, SH / 2, SH, ...others.flatMap((b2) => [b2.y, b2.y + b2.h / 2, b2.b])]
        const g = { x: [], y: [] }
        if (dir.includes('e') || dir.includes('w')) { const s = snap1([sx], xs, snapThr()); if (s) { sx = s.line; g.x.push(s.line) } }
        if (dir.includes('n') || dir.includes('s')) { const s = snap1([sy], ys, snapThr()); if (s) { sy = s.line; g.y.push(s.line) } }
        app.guidesNow = g
      }
      const min = 10
      if (dir.includes('w')) l = Math.min(sx, r - min)
      if (dir.includes('e')) r = Math.max(sx, l + min)
      if (dir.includes('n')) t = Math.min(sy, b - min)
      if (dir.includes('s')) b = Math.max(sy, t + min)
      if (lock && dir.length === 2) {
        const ar = o.w / o.h
        let nw = r - l, nh = b - t
        if (nw / nh > ar) nh = nw / ar; else nw = nh * ar
        if (dir.includes('w')) l = r - nw; else r = l + nw
        if (dir.includes('n')) t = b - nh; else b = t + nh
      } else if (lock && (dir === 'e' || dir === 'w') && o.type !== 'text') {
        const nh = (r - l) / (o.w / o.h); const cy = (t + b) / 2; t = cy - nh / 2; b = cy + nh / 2
      } else if (lock && (dir === 'n' || dir === 's') && o.type !== 'text') {
        const nw = (b - t) * (o.w / o.h); const cx = (l + r) / 2; l = cx - nw / 2; r = cx + nw / 2
      }
      const ncl = rotPoint((l + r) / 2, (t + b) / 2, c.x, c.y, o.rot)
      const nw = r - l, nh = b - t
      setBox(el, ncl.x - nw / 2, ncl.y - nh / 2, nw, nh)
      if (el.type === 'text' && (dir.includes('n') || dir.includes('s'))) el.autoH = false
    } else {
      // multi selection: scale around opposite corner of union bounds
      const b0 = d.b0
      let l = b0.x, r = b0.r, t = b0.y, b = b0.b
      if (dir.includes('w')) l = Math.min(p.x, r - 10)
      if (dir.includes('e')) r = Math.max(p.x, l + 10)
      if (dir.includes('n')) t = Math.min(p.y, b - 10)
      if (dir.includes('s')) b = Math.max(p.y, t + 10)
      const sx = (r - l) / b0.w, sy = (b - t) / b0.h
      for (const o of d.orig) {
        const el = list().find((x) => x.id === o.id)
        if (!el || el.type === 'connector') continue
        setBox(el, l + (o.x - b0.x) * sx, t + (o.y - b0.y) * sy, o.w * sx, o.h * sy)
      }
    }
    if (app.view !== 'master') updateConnectors(curSlide().elements)
  }

  // ---- crop -------------------------------------------------------------
  function startCrop(kind, e, p) {
    const el = list().find((x) => x.id === app.cropping)
    const c = el.crop || { l: 0, t: 0, r: 0, b: 0 }
    const fw = el.w / (1 - c.l - c.r), fh = el.h / (1 - c.t - c.b)
    drag = { type: 'crop', kind, id: el.id, o: { x: el.x, y: el.y, w: el.w, h: el.h, rot: el.rot || 0, crop: { ...c } }, fw, fh }
    bindWin()
  }
  function doCrop(e, p) {
    const d = drag, o = d.o
    const el = list().find((x) => x.id === d.id)
    touch()
    const cen = { x: o.x + o.w / 2, y: o.y + o.h / 2 }
    const q = rotPoint(p.x, p.y, cen.x, cen.y, -o.rot)
    const s0 = rotPoint(d.startPt?.x ?? p.x, d.startPt?.y ?? p.y, cen.x, cen.y, -o.rot)
    if (!d.startPt) { d.startPt = { x: p.x, y: p.y }; return }
    const fullL = o.x - o.crop.l * d.fw, fullT = o.y - o.crop.t * d.fh
    const fullR = fullL + d.fw, fullB = fullT + d.fh
    let l = o.x, r = o.x + o.w, t = o.y, b = o.y + o.h
    if (d.kind === 'pan') {
      const dx = q.x - s0.x, dy = q.y - s0.y
      const nl = clamp(o.crop.l - dx / d.fw, 0, 1 - o.crop.r - 0.02)
      const nr = o.crop.r + (o.crop.l - nl)
      const nt = clamp(o.crop.t - dy / d.fh, 0, 1 - o.crop.b - 0.02)
      const nb = o.crop.b + (o.crop.t - nt)
      if (nr >= 0 && nb >= 0) el.crop = { l: nl, r: nr, t: nt, b: nb }
      else if (nr < 0) el.crop = { ...o.crop }
      return
    }
    const k = d.kind
    if (k.includes('w')) l = clamp(q.x, fullL, r - 20)
    if (k.includes('e')) r = clamp(q.x, l + 20, fullR)
    if (k.includes('n')) t = clamp(q.y, fullT, b - 20)
    if (k.includes('s')) b = clamp(q.y, t + 20, fullB)
    const nc = rotPoint((l + r) / 2, (t + b) / 2, cen.x, cen.y, o.rot)
    el.w = r - l; el.h = b - t
    el.x = nc.x - el.w / 2; el.y = nc.y - el.h / 2
    el.crop = { l: (l - fullL) / d.fw, t: (t - fullT) / d.fh, r: (fullR - r) / d.fw, b: (fullB - b) / d.fh }
  }

  function onUp(e) {
    const d = drag
    unbindWin()
    drag = null
    app.guidesNow = { x: [], y: [] }
    sitesShown = []
    if (!d) return
    if (d.type === 'draw') { finishDraw(d); drawRect = null }
    else if (d.type === 'connector') {
      const pv = connPreview
      connPreview = null
      const len = Math.hypot(pv.p2.x - pv.p1.x, pv.p2.y - pv.p1.y)
      let p2 = pv.p2, p1 = pv.p1
      if (len < 6) p2 = { x: p1.x + 200, y: p1.y }
      const c = insertConnector(p1, p2, d.from || null, d.to || null, pv.kind)
      app.tool = null
      if (!d.from && !d.to) c.from = c.to = null
    }
    else if (d.type === 'marquee') marquee = null
    else if (d.type === 'move') {
      if (!d.moved && d.wasSelected && !e.shiftKey && app.sel.length === 1) {
        const el = selEls()[0]
        if (el && (el.type === 'text') && !el.locked) startEdit(el.id)
      }
    }
    if (d.type === 'resize' || d.type === 'crop' || d.type === 'tline') remeasure()
    endGesture()
  }

  async function remeasure() {
    await tick()
    for (const el of selEls()) {
      if (el.type === 'text' && el.autoH) {
        const n = stageEl.querySelector(`[data-id="${el.id}"] .tx-in`)
        if (n) { const need = Math.ceil(n.offsetHeight + (el.pad ?? 8) * 2); if (Math.abs(need - el.h) > 1) el.h = Math.max(24, need) }
      }
    }
  }

  // ---------------------------------------------------------- dblclick ----
  function onDbl(e) {
    if (app.tool) return
    const inEditor = e.target.closest && e.target.closest('.tx-in.editing')
    if (inEditor) return
    const id = hitTop(e.target)
    if (!id) return
    const el = list().find((x) => x.id === id)
    if (!el) return
    if (el.type === 'text' || el.type === 'shape') { startEdit(id) }
    else if (el.type === 'table') {
      const td = e.target.closest('td')
      if (td) { app.sel = [id]; app.editingCell = { id, r: +td.dataset.r, c: +td.dataset.c } }
    } else if (el.type === 'image') { app.sel = [id]; app.cropping = id }
    else if (el.type === 'chart') { app.sel = [id]; app.dialog = 'chart' }
    else if (el.type === 'group') { /* groups: use ungroup to edit children */ toast('Use Arrange → Ungroup to edit items inside a group.', 'info') }
  }

  function onCtx(e) {
    if (e.target.closest && e.target.closest('.tx-in.editing')) return // keep the native menu (spelling, copy/paste) while typing
    e.preventDefault()
    const id = hitTop(e.target)
    if (id && !app.sel.includes(id)) app.sel = [id]
    if (!id) app.sel = []
    app.ctxMenu = { x: e.clientX, y: e.clientY, onEl: !!id }
  }

  async function onDrop(e) {
    e.preventDefault()
    const files = [...(e.dataTransfer?.files || [])]
    if (!files.length) return
    const deckFile = files.find((f) => /\.(pslides|json)$/i.test(f.name))
    if (deckFile) {
      if (!app.dirty || confirm('Open "' + deckFile.name + '" and discard unsaved changes?')) openFileObject(deckFile)
      return
    }
    const p = toSlide(e)
    for (const f of files) {
      try { await importImageFile(f) } catch (err) { toast(err.message, 'error') }
    }
    void p
  }

  function onWheel(e) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault()
      const cur = z
      app.zoom = clamp(Math.round(cur * (e.deltaY < 0 ? 1.1 : 0.9) * 100) / 100, 0.2, 3)
    }
  }

  // ------------------------------------------------------ overlay data ----
  const selected = $derived(app.editing || app.editingCell ? [] : selEls())
  const hs = $derived(10 / z)
  const single = $derived(selected.length === 1 ? selected[0] : null)
  const multiB = $derived(selected.length > 1 ? unionBounds(selected) : null)
  const editingEl = $derived(app.editing ? list().find((x) => x.id === app.editing) : null)
  const cropEl = $derived(app.cropping ? list().find((x) => x.id === app.cropping) : null)
  const HANDLES = [['nw', 0, 0], ['n', 50, 0], ['ne', 100, 0], ['e', 100, 50], ['se', 100, 100], ['s', 50, 100], ['sw', 0, 100], ['w', 0, 50]]
  const CURS = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' }
  function curFor(h, rot) {
    const order = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']
    const i = order.indexOf(h)
    const steps = Math.round((rot || 0) / 45)
    const o = order[(((i + steps) % 8) + 8) % 8]
    return CURS[o]
  }
  function cropGeom(el) {
    const c = el.crop || { l: 0, t: 0, r: 0, b: 0 }
    const fw = el.w / (1 - c.l - c.r), fh = el.h / (1 - c.t - c.b)
    return { fw, fh, fl: -c.l * fw, ft: -c.t * fh }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_static_element_interactions -->
<div
  class="stage"
  class:tooling={!!app.tool}
  class:previewing={app.previewing}
  bind:this={stageEl}
  tabindex="0"
  onpointerdown={onDown}
  ondblclick={onDbl}
  oncontextmenu={onCtx}
  ondragover={(e) => e.preventDefault()}
  ondrop={onDrop}
  onwheel={onWheel}
  data-testid="stage"
>
  <div class="slidebox" style="width:{SW * z}px;height:{SH * z}px">
    <div class="scaler" bind:this={scaler} style="width:{SW}px;height:{SH}px;transform:scale({z});--z:{z}">
      <SlideView slide={view.slide} deck={app.deck} mode="edit" {slideNo} skipMaster={view.skipMaster} skipLayout={view.skipLayout} bg={view.bg} phIds={view.phIds} />

      {#if app.grid}<div class="gridov" style="background-size:20px 20px"></div>{/if}

      <!-- selection overlay -->
      <div class="ovl">
        {#each app.guidesNow.x as gx}<div class="guide v" style="left:{gx}px"></div>{/each}
        {#each app.guidesNow.y as gy}<div class="guide h" style="top:{gy}px"></div>{/each}

        {#if editingEl}
          <div class="selbox editing" style="left:{editingEl.x}px;top:{editingEl.y}px;width:{editingEl.w}px;height:{editingEl.h}px;transform:rotate({editingEl.rot || 0}deg)"></div>
        {/if}

        {#each selected as el (el.id)}
          {#if el.type === 'connector'}
            {#if single}
              <div class="selline" style="left:{Math.min(el.p1.x, el.p2.x)}px;top:{Math.min(el.p1.y, el.p2.y)}px;width:{Math.abs(el.p1.x - el.p2.x)}px;height:{Math.abs(el.p1.y - el.p2.y)}px"></div>
              <div class="handle ep" data-h="p1" style="left:{el.p1.x - hs}px;top:{el.p1.y - hs}px;width:{hs * 2}px;height:{hs * 2}px;{el.from ? 'background:#ff9d2e' : ''}"></div>
              <div class="handle ep" data-h="p2" style="left:{el.p2.x - hs}px;top:{el.p2.y - hs}px;width:{hs * 2}px;height:{hs * 2}px;{el.to ? 'background:#ff9d2e' : ''}"></div>
            {:else}
              <div class="selbox thin" style="left:{el.x}px;top:{el.y}px;width:{Math.max(el.w, 2)}px;height:{Math.max(el.h, 2)}px"></div>
            {/if}
          {:else if single}
            <div class="selbox" style="left:{el.x}px;top:{el.y}px;width:{el.w}px;height:{el.h}px;transform:rotate({el.rot || 0}deg)">
              {#if !cropEl}
                {#each HANDLES as [h, px, py]}
                  <div class="handle" data-h={h} style="left:calc({px}% - {hs / 2}px);top:calc({py}% - {hs / 2}px);width:{hs}px;height:{hs}px;cursor:{curFor(h, el.rot)}"></div>
                {/each}
                {#if el.type === 'table'}
                  {#each el.cols.slice(0, -1) as _, ci}
                    <div class="handle tline" data-h="col:{ci + 1}" style="left:{el.cols.slice(0, ci + 1).reduce((a, b) => a + b, 0) - hs / 2}px;top:0;width:{hs}px;height:100%;cursor:col-resize"></div>
                  {/each}
                  {#each el.rows as _, ri}
                    <div class="handle tline" data-h="row:{ri + 1}" style="top:{el.rows.slice(0, ri + 1).reduce((a, b) => a + b, 0) - hs / 2}px;left:0;height:{hs}px;width:100%;cursor:row-resize"></div>
                  {/each}
                {/if}
                {#if !el.ph || app.view === 'master'}
                  <div class="rotstem" style="height:{26 / z}px;top:{-26 / z}px"></div>
                  <div class="handle rot" data-h="rot" style="left:calc(50% - {hs / 2}px);top:{-26 / z - hs / 2}px;width:{hs}px;height:{hs}px"></div>
                {/if}
              {/if}
            </div>
          {:else}
            <div class="selbox thin" style="left:{el.x}px;top:{el.y}px;width:{el.w}px;height:{el.h}px;transform:rotate({el.rot || 0}deg)"></div>
          {/if}
        {/each}

        {#if multiB}
          <div class="selbox" style="left:{multiB.x}px;top:{multiB.y}px;width:{multiB.w}px;height:{multiB.h}px;border-style:dashed">
            {#each HANDLES as [h, px, py]}
              <div class="handle" data-h={h} style="left:calc({px}% - {hs / 2}px);top:calc({py}% - {hs / 2}px);width:{hs}px;height:{hs}px;cursor:{CURS[h]}"></div>
            {/each}
          </div>
        {/if}

        {#if cropEl}
          {@const g = cropGeom(cropEl)}
          <div class="cropov" style="left:{cropEl.x}px;top:{cropEl.y}px;width:{cropEl.w}px;height:{cropEl.h}px;transform:rotate({cropEl.rot || 0}deg)">
            <img alt="" src={displaySrc(cropEl.asset)} draggable="false" style="position:absolute;left:{g.fl}px;top:{g.ft}px;width:{g.fw}px;height:{g.fh}px;max-width:none;opacity:.5;clip-path:path(evenodd,'M0 0H{g.fw}V{g.fh}H0Z M{-g.fl} {-g.ft}H{-g.fl + cropEl.w}V{-g.ft + cropEl.h}H{-g.fl}Z');pointer-events:none" />
            <div class="cropwin" data-crop="pan" style="cursor:move"></div>
            {#each HANDLES as [h, px, py]}
              <div class="handle crop" data-crop={h} style="left:calc({px}% - {hs / 2}px);top:calc({py}% - {hs / 2}px);width:{hs}px;height:{hs}px;background:#111;border-color:#fff;border-radius:2px;cursor:{curFor(h, cropEl.rot)}"></div>
            {/each}
          </div>
        {/if}

        {#each sitesShown as s}<div class="site" style="left:{s.x - 5 / z}px;top:{s.y - 5 / z}px;width:{10 / z}px;height:{10 / z}px"></div>{/each}
        {#if drawRect}<div class="drawrect" style="left:{drawRect.x}px;top:{drawRect.y}px;width:{drawRect.w}px;height:{drawRect.h}px"></div>{/if}
        {#if marquee}<div class="marquee" style="left:{marquee.x}px;top:{marquee.y}px;width:{marquee.w}px;height:{marquee.h}px"></div>{/if}
        {#if connPreview}
          <svg width="1" height="1" style="overflow:visible;position:absolute;left:0;top:0"><line x1={connPreview.p1.x} y1={connPreview.p1.y} x2={connPreview.p2.x} y2={connPreview.p2.y} stroke="#1f7ae0" stroke-width={2 / z} stroke-dasharray="{6 / z} {4 / z}" /></svg>
        {/if}
      </div>
    </div>
  </div>
</div>
