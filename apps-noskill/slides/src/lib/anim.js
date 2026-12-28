// Animation + transition engine (Web Animations API). Used by the slideshow, presenter view and editor preview.
import { SW, SH, findEl } from './model.js'

export const IN_FX = [
  { id: 'appear', label: 'Appear', dirs: false }, { id: 'fade', label: 'Fade', dirs: false }, { id: 'fly', label: 'Fly in', dirs: true },
  { id: 'zoom', label: 'Zoom', dirs: false }, { id: 'wipe', label: 'Wipe', dirs: true }, { id: 'spin', label: 'Spin in', dirs: false },
  { id: 'bounce', label: 'Bounce', dirs: false }, { id: 'float', label: 'Float up', dirs: false }
]
export const EMPH_FX = [
  { id: 'pulse', label: 'Pulse' }, { id: 'grow', label: 'Grow' }, { id: 'spin', label: 'Spin' }, { id: 'teeter', label: 'Teeter' }, { id: 'flash', label: 'Flash' }
]
export const OUT_FX = [
  { id: 'disappear', label: 'Disappear', dirs: false }, { id: 'fade', label: 'Fade out', dirs: false }, { id: 'fly', label: 'Fly out', dirs: true },
  { id: 'zoom', label: 'Zoom out', dirs: false }, { id: 'wipe', label: 'Wipe', dirs: true }
]
export const fxList = (kind) => (kind === 'in' ? IN_FX : kind === 'emph' ? EMPH_FX : OUT_FX)
export const fxLabel = (a) => fxList(a.kind).find((f) => f.id === a.fx)?.label || a.fx

export const TRANSITIONS = [
  { id: 'none', label: 'None' }, { id: 'fade', label: 'Fade' }, { id: 'push', label: 'Push', dirs: true }, { id: 'wipe', label: 'Wipe', dirs: true },
  { id: 'cover', label: 'Cover', dirs: true }, { id: 'uncover', label: 'Uncover', dirs: true }, { id: 'zoom', label: 'Zoom' },
  { id: 'flip', label: 'Flip', dirs: true }, { id: 'split', label: 'Split' }, { id: 'dissolve', label: 'Dissolve' }
]

/** group animations into click steps with absolute start offsets */
export function buildSteps(slide) {
  const steps = []
  let cur = null, lastStart = 0, lastEnd = 0
  const open = () => { cur = { anims: [], total: 0 }; steps.push(cur); lastStart = 0; lastEnd = 0 }
  const valid = (a) => !!findEl(slide.elements, a.el)
  for (const a of slide.anims || []) {
    if (!valid(a)) continue
    if (a.trigger === 'click') open()
    else if (!cur) open()
    let start
    if (a.trigger === 'click') start = a.delay || 0
    else if (a.trigger === 'with') start = lastStart + (a.delay || 0)
    else start = lastEnd + (a.delay || 0)
    cur.anims.push({ a, start })
    lastStart = start; lastEnd = start + (a.dur || 500)
    cur.total = Math.max(cur.total, lastEnd)
  }
  // a leading automatic step (no click) is step 0 and plays when the slide appears
  const auto = steps.length && slide.anims.find((a) => findEl(slide.elements, a.el))?.trigger !== 'click'
  return { steps, autoFirst: !!auto }
}

const q = (root, id) => root.querySelector(`[data-id="${id}"]`)

function firstKindMap(slide) {
  const m = new Map()
  for (const a of slide.anims || []) if (!m.has(a.el)) m.set(a.el, a.kind)
  return m
}

/** put the slide root in its pre-animation state */
export function resetSlide(root, slide) {
  const fk = firstKindMap(slide)
  root.querySelectorAll('[data-top]').forEach((n) => {
    n.getAnimations?.().forEach((x) => x.cancel())
    n.style.visibility = ''; n.style.scale = ''; n.style.rotate = ''; n.style.translate = ''
  })
  for (const [id, k] of fk) { const n = q(root, id); if (n && k === 'in') n.style.visibility = 'hidden' }
}

/** remove every inline animation state (used by the editor after a preview) */
export function clearAnimState(root) {
  root.querySelectorAll('[data-top]').forEach((n) => {
    n.getAnimations?.().forEach((x) => x.cancel())
    n.style.visibility = ''; n.style.scale = ''; n.style.rotate = ''; n.style.translate = ''
  })
}

/** jump to the final state after `n` steps (n=0: nothing played) without animating */
export function applyUpTo(root, slide, steps, n) {
  resetSlide(root, slide)
  for (let i = 0; i < n && i < steps.length; i++) {
    for (const { a } of steps[i].anims) {
      const node = q(root, a.el)
      if (!node) continue
      if (a.kind === 'in') node.style.visibility = 'visible'
      else if (a.kind === 'out') node.style.visibility = 'hidden'
      else if (a.kind === 'emph' && a.fx === 'grow') node.style.scale = '1.25'
    }
  }
}

function offsetFor(slideEl, dir) {
  const x = slideEl.x, y = slideEl.y, w = slideEl.w, h = slideEl.h
  if (dir === 'left') return [-(x + w + 20), 0]
  if (dir === 'right') return [SW - x + 20, 0]
  if (dir === 'up') return [0, -(y + h + 20)]
  return [0, SH - y + 20]
}
const clipFrom = { left: 'inset(0 100% 0 0)', right: 'inset(0 0 0 100%)', up: 'inset(0 0 100% 0)', down: 'inset(100% 0 0 0)' }

export function effectFrames(a, el) {
  const d = a.dir || 'left'
  const full = 'inset(0 0 0 0)'
  const [ox, oy] = offsetFor(el || { x: 0, y: 0, w: 100, h: 100 }, d)
  if (a.kind === 'in') {
    switch (a.fx) {
      case 'fade': return { kf: [{ opacity: 0 }, { opacity: 1 }], ease: 'ease-out' }
      case 'fly': return { kf: [{ translate: `${ox}px ${oy}px` }, { translate: '0px 0px' }], ease: 'cubic-bezier(.2,.8,.2,1)' }
      case 'zoom': return { kf: [{ scale: 0.2, opacity: 0 }, { scale: 1, opacity: 1 }], ease: 'cubic-bezier(.2,.8,.3,1.1)' }
      case 'wipe': return { kf: [{ clipPath: clipFrom[d] }, { clipPath: full }], ease: 'ease-out' }
      case 'spin': return { kf: [{ rotate: '-270deg', scale: 0.2, opacity: 0 }, { rotate: '0deg', scale: 1, opacity: 1 }], ease: 'cubic-bezier(.2,.8,.2,1)' }
      case 'bounce': return { kf: [{ translate: '0 -160px', opacity: 0, offset: 0 }, { translate: '0 0', opacity: 1, offset: 0.45, easing: 'ease-in' }, { translate: '0 -40px', offset: 0.65, easing: 'ease-out' }, { translate: '0 0', offset: 0.82, easing: 'ease-in' }, { translate: '0 -12px', offset: 0.92 }, { translate: '0 0', offset: 1 }], ease: 'linear' }
      case 'float': return { kf: [{ translate: '0 50px', opacity: 0 }, { translate: '0 0', opacity: 1 }], ease: 'ease-out' }
      default: return { kf: [{ opacity: 1 }, { opacity: 1 }], ease: 'linear' }
    }
  }
  if (a.kind === 'out') {
    switch (a.fx) {
      case 'fade': return { kf: [{ opacity: 1 }, { opacity: 0 }], ease: 'ease-in' }
      case 'fly': return { kf: [{ translate: '0 0' }, { translate: `${ox}px ${oy}px` }], ease: 'ease-in' }
      case 'zoom': return { kf: [{ scale: 1, opacity: 1 }, { scale: 0.2, opacity: 0 }], ease: 'ease-in' }
      case 'wipe': return { kf: [{ clipPath: full }, { clipPath: clipFrom[d] }], ease: 'ease-in' }
      default: return { kf: [{ opacity: 1 }, { opacity: 1 }], ease: 'linear' }
    }
  }
  switch (a.fx) {
    case 'pulse': return { kf: [{ scale: 1 }, { scale: 1.14 }, { scale: 1 }], ease: 'ease-in-out' }
    case 'grow': return { kf: [{ scale: 1 }, { scale: 1.25 }], ease: 'ease-out', keep: true }
    case 'spin': return { kf: [{ rotate: '0deg' }, { rotate: '360deg' }], ease: 'ease-in-out' }
    case 'teeter': return { kf: [{ rotate: '0deg' }, { rotate: '-7deg' }, { rotate: '7deg' }, { rotate: '-7deg' }, { rotate: '7deg' }, { rotate: '0deg' }], ease: 'ease-in-out' }
    case 'flash': return { kf: [{ opacity: 1 }, { opacity: 0.1 }, { opacity: 1 }, { opacity: 0.1 }, { opacity: 1 }], ease: 'linear' }
    default: return { kf: [{ opacity: 1 }, { opacity: 1 }], ease: 'linear' }
  }
}

/** play one animation on its node; resolves when finished */
export function playAnim(root, slide, a, speed = 1) {
  const node = q(root, a.el)
  if (!node) return Promise.resolve()
  const el = findEl(slide.elements, a.el)
  const { kf, ease, keep } = effectFrames(a, el)
  const dur = Math.max(1, (a.dur ?? 500) / speed)
  if (a.kind === 'in') node.style.visibility = 'visible'
  if (a.kind === 'in' && a.fx === 'appear') { node.style.visibility = 'visible'; return Promise.resolve() }
  if (a.kind === 'out' && a.fx === 'disappear') { node.style.visibility = 'hidden'; return Promise.resolve() }
  const anim = node.animate(kf, { duration: dur, easing: ease, fill: 'both' })
  return anim.finished.then(() => {
    if (a.kind === 'out') node.style.visibility = 'hidden'
    if (keep) node.style.scale = '1.25'
    try { anim.cancel() } catch {}
  }, () => {})
}

/** play a whole step; resolves when all its animations are done. */
export function playStep(root, slide, step, speed = 1) {
  const jobs = step.anims.map(({ a, start }) => {
    const wait = start / speed
    // elements entering later must be hidden until their start
    return new Promise((res) => setTimeout(res, wait)).then(() => playAnim(root, slide, a, speed))
  })
  return Promise.all(jobs)
}

let previewToken = 0
export async function previewSlide(root, slide, onState) {
  const my = ++previewToken
  const { steps } = buildSteps(slide)
  onState && onState(true)
  resetSlide(root, slide)
  for (const st of steps) {
    if (my !== previewToken) return
    await new Promise((r) => setTimeout(r, 450))
    if (my !== previewToken) return
    await playStep(root, slide, st)
  }
  await new Promise((r) => setTimeout(r, 600))
  if (my === previewToken) { clearAnimState(root); onState && onState(false) }
}
export function stopPreview(root, slide, onState) { previewToken++; if (root) clearAnimState(root); onState && onState(false) }

// ------------------------------------------------------------ transitions --
/** animate `next` layer in on top of `prev`. Both are absolutely positioned full-size containers. */
export function runTransition(prev, next, t, back = false) {
  const dur = Math.max(100, t.dur || 600)
  const dir = back ? ({ left: 'right', right: 'left', up: 'down', down: 'up' }[t.dir || 'left'] || 'right') : t.dir || 'left'
  const W = next.offsetWidth || SW, H = next.offsetHeight || SH
  const vec = { left: [W, 0], right: [-W, 0], up: [0, H], down: [0, -H] }[dir] // where the new slide comes from (opposite of travel dir)
  const opt = { duration: dur, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' }
  const anims = []
  const A = (n, kf, o = {}) => { if (n) anims.push(n.animate(kf, { ...opt, ...o })) }
  switch (t.type) {
    case 'fade': A(next, [{ opacity: 0 }, { opacity: 1 }]); break
    case 'dissolve': A(next, [{ opacity: 0, filter: 'blur(14px) brightness(1.4)' }, { opacity: 1, filter: 'blur(0) brightness(1)' }], { easing: 'ease-in-out' }); A(prev, [{ filter: 'blur(0)' }, { filter: 'blur(10px)' }]); break
    case 'push':
      A(next, [{ transform: `translate(${vec[0]}px,${vec[1]}px)` }, { transform: 'translate(0,0)' }])
      A(prev, [{ transform: 'translate(0,0)' }, { transform: `translate(${-vec[0]}px,${-vec[1]}px)` }]); break
    case 'cover': A(next, [{ transform: `translate(${vec[0]}px,${vec[1]}px)` }, { transform: 'translate(0,0)' }]); break
    case 'uncover': next.style.zIndex = 0; prev.style.zIndex = 2; A(prev, [{ transform: 'translate(0,0)' }, { transform: `translate(${-vec[0]}px,${-vec[1]}px)` }]); break
    case 'wipe': {
      const from = { left: 'inset(0 100% 0 0)', right: 'inset(0 0 0 100%)', up: 'inset(0 0 100% 0)', down: 'inset(100% 0 0 0)' }[back ? { left: 'right', right: 'left', up: 'down', down: 'up' }[t.dir || 'left'] : t.dir || 'left']
      A(next, [{ clipPath: from }, { clipPath: 'inset(0 0 0 0)' }]); break
    }
    case 'zoom': A(next, [{ transform: 'scale(.55)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }]); A(prev, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.35)', opacity: 0 }]); break
    case 'flip': {
      const ax = dir === 'up' || dir === 'down' ? 'X' : 'Y'
      const sg = dir === 'right' || dir === 'down' ? -1 : 1
      next.parentElement.style.perspective = '1800px'
      A(prev, [{ transform: `rotate${ax}(0deg)`, opacity: 1, offset: 0 }, { opacity: 1, offset: 0.49 }, { transform: `rotate${ax}(${-90 * sg}deg)`, opacity: 0, offset: 0.5 }, { transform: `rotate${ax}(${-180 * sg}deg)`, opacity: 0, offset: 1 }])
      A(next, [{ transform: `rotate${ax}(${180 * sg}deg)`, opacity: 0, offset: 0 }, { opacity: 0, offset: 0.5 }, { transform: `rotate${ax}(${90 * sg}deg)`, opacity: 1, offset: 0.51 }, { transform: `rotate${ax}(0deg)`, opacity: 1, offset: 1 }])
      break
    }
    case 'split': A(next, [{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0 0 0)' }]); break
    default: break
  }
  return Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(() => {
    anims.forEach((a) => { try { a.cancel() } catch {} })
    if (next.parentElement) next.parentElement.style.perspective = ''
    next.style.zIndex = ''; prev.style.zIndex = ''
  })
}
