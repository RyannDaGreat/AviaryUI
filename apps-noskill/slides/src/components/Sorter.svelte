<script>
  import { app, selectSlide, moveSlide } from '../lib/store.svelte.js'
  import Thumb from './Thumb.svelte'

  let { grid = false, width = 150 } = $props()
  let box = $state(null)
  $effect(() => { const i = app.cur; if (box) box.querySelector(`[data-idx="${i}"]`)?.scrollIntoView({ block: 'nearest' }) })
  let drag = $state(null) // {from, ins, x, y}
  let drop = $state(null)

  function down(e, i) {
    if (e.button !== 0) return
    app.focusPane = 'slides'
    selectSlide(i)
    const sx = e.clientX, sy = e.clientY
    let started = false
    const mv = (ev) => {
      if (!started && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return
      started = true
      const nodes = [...box.querySelectorAll('[data-idx]')]
      const cr = box.getBoundingClientRect()
      let ins = nodes.length
      for (let k = 0; k < nodes.length; k++) {
        const r = nodes[k].getBoundingClientRect()
        if (grid) {
          const sameRow = ev.clientY >= r.top - 10 && ev.clientY <= r.bottom + 10
          if (ev.clientY < r.top - 10 || (sameRow && ev.clientX < r.left + r.width / 2)) { ins = k; break }
        } else if (ev.clientY < r.top + r.height / 2) { ins = k; break }
      }
      const ref = nodes[Math.min(ins, nodes.length - 1)].getBoundingClientRect()
      if (grid) {
        const after = ins >= nodes.length
        drop = { x: (after ? ref.right + 8 : ref.left - 10) - cr.left + box.scrollLeft, y: ref.top - cr.top + box.scrollTop, h: ref.height, v: true }
      } else {
        drop = { y: (ins >= nodes.length ? ref.bottom + 4 : ref.top - 5) - cr.top + box.scrollTop, v: false }
      }
      drag = { from: i, ins }
    }
    const up = () => {
      window.removeEventListener('pointermove', mv)
      window.removeEventListener('pointerup', up)
      if (started && drag) {
        const to = drag.ins > drag.from ? drag.ins - 1 : drag.ins
        moveSlide(drag.from, to)
      }
      drag = null; drop = null
    }
    window.addEventListener('pointermove', mv)
    window.addEventListener('pointerup', up)
  }

  function ctx(e, i) {
    e.preventDefault()
    selectSlide(i)
    app.ctxMenu = { x: e.clientX, y: e.clientY, kind: 'slide', idx: i }
  }
</script>

<div class={grid ? 'sorter' : 'thumbs'} bind:this={box} data-testid={grid ? 'sorter-grid' : 'thumbs'} style="position:relative">
  <div class={grid ? 'sgrid' : ''} style={grid ? '' : 'display:contents'}>
    {#each app.deck.slides as s, i (s.id)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="thumb" class:cur={i === app.cur} class:dragging={drag && drag.from === i} class:hiddenS={s.hidden} data-idx={i} data-testid="thumb"
        onpointerdown={(e) => down(e, i)} oncontextmenu={(e) => ctx(e, i)} ondblclick={() => { if (grid) app.view = 'edit' }}>
        <div class="no">{i + 1}</div>
        <div class="frame">
          <Thumb slide={s} deck={app.deck} {width} slideNo={i + 1} />
          <div class="badges">
            {#if s.anims?.length}<span class="badge" title="Animations">✦ {s.anims.length}</span>{/if}
            {#if s.transition && s.transition.type !== 'none'}<span class="badge" title="Transition">⇄</span>{/if}
            {#if s.hidden}<span class="badge">hidden</span>{/if}
          </div>
        </div>
      </div>
    {/each}
  </div>
  {#if drop}
    {#if drop.v}<div class="dropline v" style="left:{drop.x}px;top:{drop.y}px;height:{drop.h}px"></div>
    {:else}<div class="dropline" style="top:{drop.y}px"></div>{/if}
  {/if}
</div>
