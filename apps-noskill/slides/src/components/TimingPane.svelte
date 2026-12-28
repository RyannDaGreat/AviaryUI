<script>
  import { app, curSlide, touch, endGesture, moveAnim, elName } from '../lib/store.svelte.js'
  import { findEl } from '../lib/model.js'
  import { buildSteps, fxLabel, previewSlide, stopPreview } from '../lib/anim.js'
  import Icon from './Icon.svelte'

  const slide = $derived(curSlide())
  const built = $derived(buildSteps(slide))
  // flatten with absolute offsets (each click step starts after the previous one finishes, for display only)
  const rows = $derived.by(() => {
    let off = 0
    const out = []
    built.steps.forEach((st, si) => {
      st.anims.forEach(({ a, start }, k) => out.push({ a, abs: off + start, step: si, first: k === 0 }))
      off += st.total + 400
    })
    return { out, total: Math.max(3000, off) }
  })
  const PX = 0.1 // px per ms
  const width = $derived(rows.total * PX + 40)

  function dragBar(e, row, mode) {
    e.stopPropagation()
    app.selAnim = row.a.id
    const a = slide.anims.find((x) => x.id === row.a.id)
    const x0 = e.clientX, d0 = a.delay || 0, u0 = a.dur
    const mv = (ev) => {
      const dt = Math.round((ev.clientX - x0) / PX / 50) * 50
      touch()
      if (mode === 'move') a.delay = Math.max(0, d0 + dt)
      else a.dur = Math.max(100, u0 + dt)
    }
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); endGesture() }
    window.addEventListener('pointermove', mv)
    window.addEventListener('pointerup', up)
  }
  function preview() {
    const root = document.querySelector('.stage .slide')
    if (!root) return
    if (app.previewing) { stopPreview(root, slide, (v) => (app.previewing = v)); return }
    previewSlide(root, slide, (v) => (app.previewing = v))
  }
  const ticks = $derived(Array.from({ length: Math.ceil(rows.total / 1000) + 1 }, (_, i) => i))
</script>

<div class="timing" data-testid="timing-pane">
  <div class="hd">
    <Icon n="timer" size={16} /> Animation timing
    <button class="btn sm" onclick={preview}><Icon n={app.previewing ? 'pause' : 'play'} size={13} /> {app.previewing ? 'Stop' : 'Play slide animations'}</button>
    <span style="color:var(--muted);font-weight:400;font-size:12px">Drag a bar to change its delay, drag its right edge to change duration. Click steps are separated by gaps.</span>
    <span class="spacer"></span>
    <button class="tb" onclick={() => (app.timing = false)} title="Close"><Icon n="close" size={15} /></button>
  </div>
  <div class="rows">
    <div style="min-width:{width + 250}px">
      <div class="ruler" style="width:{width}px">{#each ticks as t}<i style="left:{t * 1000 * PX}px"></i><span style="left:{t * 1000 * PX}px">{t}s</span>{/each}</div>
      {#if !rows.out.length}<div class="empty-hint">No animations on this slide. Select an object and add effects from the Animate tab.</div>{/if}
      {#each rows.out as r (r.a.id)}
        <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
        <div class="trow" class:on={app.selAnim === r.a.id} onclick={() => { app.selAnim = r.a.id; const e = findEl(slide.elements, r.a.el); if (e) app.sel = [e.id] }}>
          <div class="nm" style={r.first && r.step > 0 ? 'border-top:2px solid #cfe0f5' : ''}>
            <span style="color:var(--muted);width:42px;font-size:11px">{r.first ? (built.autoFirst && r.step === 0 ? 'auto' : 'click ' + (r.step + (built.autoFirst ? 0 : 1))) : ''}</span>
            <b style="font-weight:600">{fxLabel(r.a)}</b> <span style="color:var(--muted);overflow:hidden;text-overflow:ellipsis">{elName(findEl(slide.elements, r.a.el))}</span>
          </div>
          <div class="tl" style="width:{width}px">
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div class="tbar {r.a.kind}" style="left:{r.abs * PX}px;width:{Math.max(8, r.a.dur * PX)}px" onpointerdown={(e) => dragBar(e, r, 'move')} title="{fxLabel(r.a)} · {r.a.dur} ms · delay {r.a.delay || 0} ms">
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div onpointerdown={(e) => dragBar(e, r, 'dur')} style="position:absolute;right:0;top:0;bottom:0;width:7px;cursor:ew-resize;background:rgba(0,0,0,.25);border-radius:0 4px 4px 0"></div>
            </div>
          </div>
        </div>
      {/each}
    </div>
  </div>
</div>
