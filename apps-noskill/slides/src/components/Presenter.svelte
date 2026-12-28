<script>
  import { onMount } from 'svelte'
  import { app, toast, deckWithAssets } from '../lib/store.svelte.js'
  import { startShow } from '../lib/actions.js'
  import ShowEngine from './ShowEngine.svelte'
  import FitSlide from './FitSlide.svelte'
  import Icon from './Icon.svelte'

  let eng = $state(null)
  let info = $state({ idx: app.show.start, step: 0, total: 0 })
  let t0 = Date.now(), paused = $state(false), acc = 0, elapsed = $state(0), clock = $state('')
  let fs = $state(20)
  let bc = null, win = null

  const slides = $derived(app.deck.slides)
  const cur = $derived(slides[info.idx])
  const nextIdx = $derived.by(() => { let j = info.idx + 1; while (j < slides.length && slides[j].hidden) j++; return j < slides.length ? j : -1 })

  onMount(() => {
    const iv = setInterval(() => {
      if (!paused) elapsed = acc + (Date.now() - t0)
      clock = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }, 250)
    try {
      bc = new BroadcastChannel('penguin-slides-show')
      bc.onmessage = (e) => {
        if (e.data?.t === 'hello') bc.postMessage({ t: 'deck', deck: deckWithAssets(), name: app.fileName })
        if (e.data?.t === 'hello' || e.data?.t === 'ready') bc.postMessage({ t: 'state', idx: info.idx, step: info.step })
      }
    } catch {}
    return () => { clearInterval(iv); bc?.close() }
  })

  function onchange(s) {
    info = s
    try { bc?.postMessage({ t: 'state', idx: s.idx, step: s.step }) } catch {}
  }
  const fmt = (ms) => { const s = Math.floor(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') }
  function togglePause() { if (paused) { t0 = Date.now(); paused = false } else { acc += Date.now() - t0; paused = true } }
  function reset() { t0 = Date.now(); acc = 0; elapsed = 0 }
  function exit() { app.cur = Math.min(info.idx, app.deck.slides.length - 1); app.sel = []; app.mode = 'edit' }
  function key(e) {
    if (e.target.tagName === 'INPUT') return
    const k = e.key
    if (k === 'Escape') exit()
    else if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); eng.next() }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); eng.prev() }
    else if (k === 'Home') eng.goto(0)
    else if (k === 'End') eng.goto(slides.length - 1)
  }
  function openAudience() {
    const url = location.href.split('#')[0].split('?')[0] + '?show=1'
    win = window.open(url, 'ps-audience', 'popup,width=1280,height=720')
    if (!win) toast('The browser blocked the audience window. Allow pop-ups for this page and try again.', 'warn', 6000)
    else toast('Audience window opened — drag it to the projector screen and press F for fullscreen.', 'ok', 5000)
  }
</script>

<svelte:window onkeydown={key} />

<div class="presenter" data-testid="presenter">
  <div class="ph">
    <b style="font-size:16px">{app.deck.title}</b>
    <span style="color:#8aa0c0">Presenter view</span>
    <span class="spacer"></span>
    <span style="color:#8aa0c0" data-testid="pv-clock">{clock}</span>
    <button class="btn sm" onclick={openAudience} data-testid="open-audience">Open audience window</button>
    <button class="btn sm" onclick={() => { startShow(false); app.show.start = info.idx }}>Full-screen show</button>
    <button class="btn sm" onclick={exit} data-testid="pv-exit"><Icon n="close" size={13} /> End</button>
  </div>
  <div class="col">
    <div class="lbl">Current slide · {info.idx + 1} of {slides.length}{info.total ? ` · step ${Math.min(info.step, info.total)}/${info.total}` : ''}</div>
    <div class="cur" style="width:min(100%, calc((100vh - 190px) * 1.7778));aspect-ratio:16/9">
      <ShowEngine bind:this={eng} startIndex={app.show.start} {onchange} onend={exit} />
    </div>
  </div>
  <div class="col">
    <div style="display:flex;gap:18px;align-items:flex-end">
      <div>
        <div class="lbl">Elapsed</div>
        <div class="timer" data-testid="pv-timer">{fmt(elapsed)}</div>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:6px">
        <button class="btn sm" onclick={togglePause}><Icon n={paused ? 'play' : 'pause'} size={13} /> {paused ? 'Resume' : 'Pause'}</button>
        <button class="btn sm" onclick={reset}><Icon n="reset" size={13} /> Reset</button>
      </div>
    </div>
    <div>
      <div class="lbl">Next</div>
      <div class="nxt" style="width:min(100%, 520px);aspect-ratio:16/9" data-testid="pv-next">
        {#if nextIdx >= 0}
          <FitSlide slide={slides[nextIdx]} deck={app.deck} slideNo={nextIdx + 1} />
        {:else}
          <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#8aa0c0">End of slideshow</div>
        {/if}
      </div>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between"><div class="lbl" style="margin:0">Speaker notes</div>
      <span><button class="btn sm" onclick={() => (fs = Math.max(12, fs - 2))}>A−</button> <button class="btn sm" onclick={() => (fs = Math.min(44, fs + 2))}>A+</button></span></div>
    <div class="pnotes" style="font-size:{fs}px" data-testid="pv-notes">{cur?.notes || 'No notes for this slide.'}</div>
  </div>
  <div class="pb">
    <button class="btn" onclick={() => eng.prev()} data-testid="pv-prev"><Icon n="left" size={16} /> Previous</button>
    <button class="btn" onclick={() => eng.next()} data-testid="pv-nextbtn">Next / animate <Icon n="right" size={16} /></button>
    <span class="spacer"></span>
    <span style="color:#8aa0c0">← → / Space to move · Esc to end</span>
  </div>
</div>
