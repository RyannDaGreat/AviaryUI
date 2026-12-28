<script>
  import { tick, onMount } from 'svelte'
  import { app } from '../lib/store.svelte.js'
  import { buildSteps, applyUpTo, resetSlide, playStep, runTransition } from '../lib/anim.js'
  import SlideView from './SlideView.svelte'

  let { startIndex = 0, onchange = () => {}, onend = () => {}, interactive = false } = $props()

  const deck = $derived(app.deck)
  let box = $state(null)
  let W = $state(1280), H = $state(720)
  let layers = $state([])
  let seq = 0
  let idx = $state(0), step = $state(0)
  let busy = false
  let ended = $state(false)

  const k = $derived(Math.min(W / deck.w, H / deck.h))
  const slides = $derived(deck.slides)

  let curBuilt = null
  const rootOf = (layerId) => box?.querySelector(`[data-layer="${layerId}"] .slide`)
  function emit() { onchange({ idx, step, total: curBuilt ? curBuilt.steps.length : 0, slide: slides[idx] }) }

  onMount(() => {
    const ro = new ResizeObserver(() => { W = box.clientWidth; H = box.clientHeight })
    ro.observe(box)
    W = box.clientWidth; H = box.clientHeight
    const first = visibleFrom(startIndex, 1)
    idx = first
    layers = [{ id: ++seq, i: idx }]
    tick().then(() => enter(layers[0].id, true))
    return () => ro.disconnect()
  })

  function visibleFrom(i, dir) {
    let j = i
    while (j >= 0 && j < slides.length && slides[j].hidden) j += dir
    if (j < 0 || j >= slides.length) { j = i; while (j >= 0 && j < slides.length && slides[j].hidden) j -= dir }
    return Math.max(0, Math.min(slides.length - 1, j))
  }

  async function enter(layerId, autoPlay = true, fullState = false) {
    const root = rootOf(layerId)
    const s = slides[idx]
    curBuilt = buildSteps(s)
    step = 0
    if (root) { resetSlide(root, s); if (fullState) { applyUpTo(root, s, curBuilt.steps, curBuilt.steps.length); step = curBuilt.steps.length } }
    emit()
    if (autoPlay && !fullState && curBuilt.autoFirst && root) { busy = true; try { await playStep(root, s, curBuilt.steps[0]) } finally { busy = false } step = 1; emit() }
  }

  export async function goto(i, { back = false, fullState = false, instant = false } = {}) {
    if (busy) return
    i = Math.max(0, Math.min(slides.length - 1, i))
    if (i === idx && layers.length === 1) return
    busy = true
    ended = false
    try {
      const prevLayer = layers[layers.length - 1]
      const s = slides[i]
      const id = ++seq
      idx = i
      layers = [...layers, { id, i }]
      await tick()
      const prevNode = box.querySelector(`[data-layer="${prevLayer.id}"]`)
      const nextNode = box.querySelector(`[data-layer="${id}"]`)
      curBuilt = buildSteps(s)
      const root = nextNode.querySelector('.slide')
      resetSlide(root, s)
      if (fullState) { applyUpTo(root, s, curBuilt.steps, curBuilt.steps.length) }
      const tr = (back ? slides[prevLayer.i] : s).transition
      if (!instant && tr && tr.type !== 'none') await runTransition(prevNode, nextNode, tr, back)
      layers = layers.filter((l) => l.id === id)
      step = fullState ? curBuilt.steps.length : 0
      emit()
      busy = false
      if (!fullState && curBuilt.autoFirst) { busy = true; try { await playStep(root, s, curBuilt.steps[0]) } finally { busy = false } step = 1; emit() }
    } finally { busy = false }
  }

  export async function next() {
    if (busy) return
    if (ended) { onend(); return }
    const s = slides[idx]
    const root = rootOf(layers[layers.length - 1].id)
    if (step < curBuilt.steps.length) {
      busy = true
      const st = curBuilt.steps[step]
      step++
      emit()
      try { await playStep(root, s, st) } finally { busy = false }
      return
    }
    let j = idx + 1
    while (j < slides.length && slides[j].hidden) j++
    if (j >= slides.length) { ended = true; return }
    await goto(j)
  }
  export async function prev() {
    if (busy) return
    ended = false
    const s = slides[idx]
    const root = rootOf(layers[layers.length - 1].id)
    if (step > 0) {
      const floor = curBuilt.autoFirst ? 1 : 0
      if (step > floor) { step--; applyUpTo(root, s, curBuilt.steps, step); emit(); return }
    }
    let j = idx - 1
    while (j >= 0 && slides[j].hidden) j--
    if (j < 0) return
    await goto(j, { back: true, fullState: true })
  }
  /** converge to an exact state (used by the audience window) */
  export async function syncTo(i, st) {
    if (i !== idx) await goto(i, { fullState: st >= (buildSteps(slides[i]).steps.length) && st > 0 })
    while (busy) await new Promise((r) => setTimeout(r, 30))
    if (st < step) { const root = rootOf(layers[layers.length - 1].id); step = st; applyUpTo(root, slides[idx], curBuilt.steps, st); emit() }
    let guard = 0
    while (step < st && guard++ < 50) { await next(); while (busy) await new Promise((r) => setTimeout(r, 30)) }
  }
  export function getState() { return { idx, step } }
  export function isEnded() { return ended }
</script>

<div class="eng" bind:this={box} style="position:absolute;inset:0;overflow:hidden;background:#000">
  <div style="position:absolute;left:{(W - deck.w * k) / 2}px;top:{(H - deck.h * k) / 2}px;width:{deck.w}px;height:{deck.h}px;transform:scale({k});transform-origin:0 0;overflow:hidden;background:#000" data-testid="show-stage">
    {#each layers as l (l.id)}
      <div class="layer" data-layer={l.id} style="width:{deck.w}px;height:{deck.h}px">
        <SlideView slide={slides[l.i]} {deck} mode="view" slideNo={l.i + 1} />
      </div>
    {/each}
  </div>
  {#if ended}
    <div class="endcard"><div style="font-size:28px;color:#cbd5e6;font-weight:600">End of slideshow</div><div>Click or press any key to exit</div></div>
  {/if}
</div>
