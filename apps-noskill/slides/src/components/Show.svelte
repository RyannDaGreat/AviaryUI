<script>
  import { onMount } from 'svelte'
  import { app, toast } from '../lib/store.svelte.js'
  import { startPresenter } from '../lib/actions.js'
  import ShowEngine from './ShowEngine.svelte'
  import Icon from './Icon.svelte'

  let { remote = false } = $props()
  let eng = $state(null), root = $state(null), penCv = $state(null)
  let barOn = $state(true), laser = $state(false), pen = $state(false), black = $state(null)
  let lpos = $state({ x: -50, y: -50 }), info = $state({ idx: 0, step: 0, total: 0 })
  let typed = $state('')
  let typedT = null
  let hideT = null
  let bc = null
  let enteredFs = false
  let drawing = false

  function poke() {
    barOn = true
    clearTimeout(hideT)
    hideT = setTimeout(() => { barOn = false }, 2600)
  }

  onMount(() => {
    poke()
    if (!remote) {
      root.requestFullscreen?.().then(() => { enteredFs = true }).catch(() => toast('Fullscreen was blocked by the browser, so the show fills the window instead. Press F to try again.', 'info', 4500))
    }
    try {
      bc = new BroadcastChannel('penguin-slides-show')
      if (remote) bc.onmessage = (e) => { if (e.data?.t === 'state') eng?.syncTo(e.data.idx, e.data.step) }
    } catch {}
    const fsc = () => { if (enteredFs && !document.fullscreenElement) exit() }
    document.addEventListener('fullscreenchange', fsc)
    return () => {
      document.removeEventListener('fullscreenchange', fsc)
      clearTimeout(hideT); clearTimeout(advT)
      bc?.close()
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    }
  })

  let advT = null
  function onchange(s) {
    info = s
    clearTimeout(advT)
    const after = s.slide?.transition?.after
    if (after > 0 && !remote) advT = setTimeout(() => eng?.next(), after * 1000)
    if (!remote && bc) { try { bc.postMessage({ t: 'state', idx: s.idx, step: s.step }) } catch {} }
  }
  function exit() { if (!remote && info.idx < app.deck.slides.length) { app.cur = info.idx; app.sel = [] } app.mode = remote ? 'show' : 'edit' }

  function key(e) {
    if (e.ctrlKey || e.metaKey) return
    const k = e.key
    poke()
    if (black && k !== 'b' && k !== 'B' && k !== 'w' && k !== 'W') { black = null; e.preventDefault(); return }
    if (k === 'Escape') { exit(); return }
    if (/^[0-9]$/.test(k)) { typed += k; clearTimeout(typedT); typedT = setTimeout(() => (typed = ''), 1800); return }
    if (k === 'Enter' && typed) { eng.goto(Math.max(0, +typed - 1)); typed = ''; return }
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n', 'N'].includes(k)) { e.preventDefault(); eng.next() }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); eng.prev() }
    else if (k === 'Home') eng.goto(0)
    else if (k === 'End') eng.goto(app.deck.slides.length - 1)
    else if (k === 'b' || k === 'B') black = black === 'black' ? null : 'black'
    else if (k === 'w' || k === 'W') black = black === 'white' ? null : 'white'
    else if (k === 'l' || k === 'L') { laser = !laser; if (laser) pen = false }
    else if (k === 'p' || k === 'P') { pen = !pen; if (pen) laser = false }
    else if (k === 'e' || k === 'E') clearPen()
    else if (k === 'f' || k === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen?.().then(() => (enteredFs = true)).catch(() => {}) }
    else if (k === 's' || k === 'S') { if (!remote) startPresenter() }
  }

  function click(e) {
    if (pen) return
    if (e.target.closest('.bar')) return
    if (black) { black = null; return }
    eng.next()
  }
  function ctx(e) { e.preventDefault(); eng.prev() }
  function move(e) {
    poke()
    lpos = { x: e.clientX, y: e.clientY }
    if (pen && drawing) {
      const r = penCv.getBoundingClientRect(), c = penCv.getContext('2d')
      c.lineTo(e.clientX - r.left, e.clientY - r.top); c.stroke()
    }
  }
  function pdown(e) {
    if (!pen) return
    drawing = true
    const r = penCv.getBoundingClientRect(), c = penCv.getContext('2d')
    c.strokeStyle = '#ff3b6b'; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round'
    c.beginPath(); c.moveTo(e.clientX - r.left, e.clientY - r.top)
  }
  function pup() { drawing = false }
  function clearPen() { if (penCv) penCv.getContext('2d').clearRect(0, 0, penCv.width, penCv.height) }
  $effect(() => { if (penCv) { penCv.width = window.innerWidth; penCv.height = window.innerHeight } })
</script>

<svelte:window onkeydown={key} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="show" class:hidecur={!barOn && !pen} bind:this={root} onclick={click} oncontextmenu={ctx} onpointermove={move} onpointerdown={pdown} onpointerup={pup} data-testid="show" tabindex="-1">
  <ShowEngine bind:this={eng} startIndex={remote ? 0 : app.show.start} {onchange} onend={exit} />
  {#if pen}<canvas class="pen" bind:this={penCv} style="cursor:crosshair"></canvas>{/if}
  {#if laser}<div class="laser" style="left:{lpos.x}px;top:{lpos.y}px"></div>{/if}
  {#if black}<div class="blackout" style="background:{black === 'black' ? '#000' : '#fff'}"></div>{/if}
  {#if typed}<div style="position:absolute;top:16px;right:20px;background:rgba(0,0,0,.7);color:#fff;padding:6px 12px;border-radius:8px;font-size:18px;z-index:30">Go to slide {typed}…</div>{/if}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="bar" class:off={!barOn} onclick={(e) => e.stopPropagation()}>
    <button onclick={() => eng.prev()} title="Previous (←)" data-testid="show-prev"><Icon n="left" size={17} /></button>
    <span data-testid="show-counter">{info.idx + 1} / {app.deck.slides.length}</span>
    <button onclick={() => eng.next()} title="Next (→)" data-testid="show-next"><Icon n="right" size={17} /></button>
    <button class:on={laser} onclick={() => { laser = !laser; pen = false }} title="Laser pointer (L)"><Icon n="laser" size={17} /></button>
    <button class:on={pen} onclick={() => { pen = !pen; laser = false }} title="Pen (P) — E erases"><Icon n="pen" size={17} /></button>
    {#if !remote}<button onclick={startPresenter} title="Presenter view (S)"><Icon n="timer" size={17} /></button>{/if}
    <button onclick={exit} title="Exit (Esc)" data-testid="show-exit"><Icon n="close" size={17} /></button>
  </div>
</div>
