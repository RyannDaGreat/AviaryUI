<script>
  import { app, curSlide, selEls, addAnim, removeAnim, moveAnim, checkpoint, elName } from '../lib/store.svelte.js'
  import { findEl } from '../lib/model.js'
  import { IN_FX, EMPH_FX, OUT_FX, fxList, fxLabel, previewSlide, stopPreview } from '../lib/anim.js'
  import Icon from './Icon.svelte'

  const slide = $derived(curSlide())
  const els = $derived(selEls())
  const sel = $derived(slide.anims.find((a) => a.id === app.selAnim) || null)
  const kindLabel = { in: 'Entrance', emph: 'Emphasis', out: 'Exit' }

  function add(kind, fx) {
    if (!els.length) return
    els.forEach((e, i) => {
      const a = addAnim(e.id, kind, fx)
      if (i > 0) a.trigger = 'with'
    })
  }
  function preview() {
    const root = document.querySelector('.stage .slide')
    if (!root) return
    if (app.previewing) { stopPreview(root, slide, (v) => (app.previewing = v)); return }
    previewSlide(root, slide, (v) => (app.previewing = v))
  }
  const set = (a, p, key) => { checkpoint(key || 'anim' + a.id + Object.keys(p)[0]); Object.assign(a, p) }
  const dirs = $derived(sel ? fxList(sel.kind).find((f) => f.id === sel.fx)?.dirs : false)
</script>

<div class="pbody" data-keep>
  <div class="sec">
    <h4>Add animation {#if els.length}<span style="text-transform:none;letter-spacing:0;font-weight:500">to {els.length > 1 ? els.length + ' objects' : elName(els[0])}</span>{/if}</h4>
    {#if !els.length}
      <div class="empty-hint" style="padding:8px 0">Select an object on the slide, then pick an effect.</div>
    {/if}
    <div style="opacity:{els.length ? 1 : 0.45};pointer-events:{els.length ? 'auto' : 'none'}">
      <div style="font-weight:600;color:#1c8a69;margin:4px 0 6px">Entrance</div>
      <div class="chips">{#each IN_FX as f}<button class="chip" onclick={() => add('in', f.id)} data-testid="add-in-{f.id}">{f.label}</button>{/each}</div>
      <div style="font-weight:600;color:#b07a0b;margin:10px 0 6px">Emphasis</div>
      <div class="chips">{#each EMPH_FX as f}<button class="chip" onclick={() => add('emph', f.id)} data-testid="add-emph-{f.id}">{f.label}</button>{/each}</div>
      <div style="font-weight:600;color:#c0392b;margin:10px 0 6px">Exit</div>
      <div class="chips">{#each OUT_FX as f}<button class="chip" onclick={() => add('out', f.id)} data-testid="add-out-{f.id}">{f.label}</button>{/each}</div>
    </div>
  </div>

  <div class="sec">
    <h4>Animation order
      <span style="display:flex;gap:4px;text-transform:none;letter-spacing:0">
        <button class="btn sm" onclick={preview} data-testid="anim-preview"><Icon n={app.previewing ? 'pause' : 'play'} size={13} /> {app.previewing ? 'Stop' : 'Preview'}</button>
        <button class="btn sm" class:primary={app.timing} onclick={() => (app.timing = !app.timing)} data-testid="timing-toggle">Timing</button>
      </span>
    </h4>
    {#if !slide.anims.length}<div class="empty-hint" style="padding:10px 0">No animations on this slide yet.</div>{/if}
    {#each slide.anims as a, i (a.id)}
      <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
      <div class="trow" class:on={app.selAnim === a.id} style="height:34px;padding:0 6px;border-radius:6px" onclick={() => { app.selAnim = a.id; const e = findEl(slide.elements, a.el); if (e) app.sel = [e.id] }} data-testid="anim-row">
        <span style="width:18px;color:var(--muted)">{i + 1}</span>
        <span style="width:10px;height:10px;border-radius:3px;margin-right:6px;background:{a.kind === 'in' ? '#28a77f' : a.kind === 'emph' ? '#e9a21b' : '#d9534f'}"></span>
        <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{fxLabel(a)} · {elName(findEl(slide.elements, a.el))}</span>
        <span style="color:var(--muted);font-size:11px">{a.trigger === 'click' ? 'click' : a.trigger === 'with' ? 'with' : 'after'}</span>
      </div>
    {/each}
  </div>

  {#if sel}
    <div class="sec" data-testid="anim-edit">
      <h4>{kindLabel[sel.kind]} options
        <span style="display:flex;gap:2px">
          <button class="tb" title="Move earlier" onclick={() => moveAnim(sel.id, -1)}><Icon n="up" size={15} /></button>
          <button class="tb" title="Move later" onclick={() => moveAnim(sel.id, 1)}><Icon n="down" size={15} /></button>
          <button class="tb" title="Remove" onclick={() => removeAnim(sel.id)} data-testid="anim-del"><Icon n="trash" size={15} /></button>
        </span>
      </h4>
      <div class="row"><label>Effect</label>
        <select class="fld w" value={sel.fx} onchange={(e) => set(sel, { fx: e.target.value })}>{#each fxList(sel.kind) as f}<option value={f.id}>{f.label}</option>{/each}</select></div>
      {#if dirs}
        <div class="row"><label>From</label>
          <select class="fld w" value={sel.dir} onchange={(e) => set(sel, { dir: e.target.value })}>{#each [['left', 'Left'], ['right', 'Right'], ['up', 'Top'], ['down', 'Bottom']] as [v, l]}<option value={v}>{l}</option>{/each}</select></div>
      {/if}
      <div class="row"><label>Start</label>
        <select class="fld w" value={sel.trigger} onchange={(e) => set(sel, { trigger: e.target.value })} data-testid="anim-trigger">
          <option value="click">On click</option><option value="with">With previous</option><option value="after">After previous</option></select></div>
      <div class="row"><label>Duration</label><input type="range" min="100" max="3000" step="50" value={sel.dur} oninput={(e) => set(sel, { dur: +e.target.value }, 'dur' + sel.id)} /><span style="width:48px">{(sel.dur / 1000).toFixed(2)}s</span></div>
      <div class="row"><label>Delay</label><input type="range" min="0" max="4000" step="50" value={sel.delay} oninput={(e) => set(sel, { delay: +e.target.value }, 'del' + sel.id)} /><span style="width:48px">{(sel.delay / 1000).toFixed(2)}s</span></div>
    </div>
  {/if}
</div>
