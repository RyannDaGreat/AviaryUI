<script>
  import { app, curSlide, layoutOfSlide, setSlideLayout, applyTheme, setThemeColor, setThemeFont, setSlideMaster, checkpoint, THEMES, toast } from '../lib/store.svelte.js'
  import { clone } from '../lib/model.js'
  import { TOKENS, FONTS } from '../lib/themes.js'
  import { TRANSITIONS } from '../lib/anim.js'
  import Thumb from './Thumb.svelte'
  import ColorPicker from './ColorPicker.svelte'
  import Icon from './Icon.svelte'

  const slide = $derived(curSlide())
  const lay = $derived(layoutOfSlide(slide))
  const tr = $derived(slide.transition || { type: 'none', dir: 'left', dur: 600 })
  const trDef = $derived(TRANSITIONS.find((t) => t.id === tr.type))

  function layoutPreview(l) {
    return { id: 'lp' + l.id, layout: l.id, bg: null, anims: [], elements: l.placeholders.map((p) => ({ id: p.id, type: 'text', ph: p.id, x: p.x, y: p.y, w: p.w, h: p.h, rot: 0, html: `<p>${p.prompt}</p>`, style: {} })) }
  }
  function setTr(p, key) {
    checkpoint(key || 'tr')
    slide.transition = { type: 'none', dir: 'left', dur: 600, ...(slide.transition || {}), ...p }
  }
  function applyAll() {
    checkpoint()
    for (const s of app.deck.slides) s.transition = { ...clone(tr) }
    toast('Transition applied to all slides', 'ok', 1800)
  }
  const bgT = $derived(!slide.bg ? 'inherit' : slide.bg.t)
  function setBgType(t) {
    checkpoint()
    if (t === 'inherit') slide.bg = null
    else if (t === 'solid') slide.bg = { t: 'solid', c: slide.bg?.c || 'bg2' }
    else slide.bg = { t: 'grad', c: slide.bg?.c || 'bg1', c2: slide.bg?.c2 || 'accent1', a: slide.bg?.a ?? 135 }
  }
  const patchBg = (p) => { checkpoint('bg'); slide.bg = { ...slide.bg, ...p } }
  function bgAll() { checkpoint(); for (const s of app.deck.slides) s.bg = slide.bg ? clone(slide.bg) : null; toast('Background applied to all slides', 'ok', 1800) }
</script>

<div class="pbody" data-keep>
  <div class="sec">
    <h4>Layout <span style="text-transform:none;letter-spacing:0">{lay.master.name} master</span></h4>
    <div class="layouts">
      {#each lay.master.layouts as l (l.id)}
        <button class="lay" class:on={l.id === slide.layout} onclick={() => setSlideLayout(slide, l.id)} data-testid="layout-{l.name}">
          <Thumb slide={layoutPreview(l)} deck={app.deck} width={112} mode="thumb" />
          {l.name}
        </button>
      {/each}
    </div>
    <div class="row" style="margin-top:10px"><label style="width:auto">Master</label>
      <select class="fld w" value={lay.master.id} onchange={(e) => setSlideMaster(e.target.value)} data-testid="master-select">
        {#each app.deck.masters as m}<option value={m.id}>{m.name}</option>{/each}
      </select></div>
    <div class="row"><button class="btn sm" onclick={() => { const l = lay; app.mSel = { mid: l.master.id, lid: l.layout.id }; app.view = 'master'; app.sel = [] }} data-testid="open-master"><Icon n="layout" size={14} /> Edit slide master…</button></div>
  </div>

  <div class="sec">
    <h4>Theme</h4>
    <div class="themes">
      {#each THEMES as t}
        <button class="theme" class:on={app.deck.theme.name === t.name} onclick={() => applyTheme(t)} data-testid="theme-{t.name}">
          <div class="sw">{#each ['bg1', 'bg2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5'] as k}<i style="background:{t.colors[k]}"></i>{/each}</div>
          <b style="font-family:'{t.fonts.head}'">{t.name}</b><span>{t.fonts.head} / {t.fonts.body}</span>
        </button>
      {/each}
    </div>
    <details style="margin-top:10px">
      <summary style="cursor:pointer;font-weight:600">Customize colors &amp; fonts</summary>
      <div style="margin-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:6px 10px">
        {#each TOKENS as k}
          <div class="row" style="margin:0"><label style="width:54px">{k.replace('accent', 'Acc ')}</label><ColorPicker kind="field" label="th-{k}" value={app.deck.theme.colors[k]} onpick={(c) => c && setThemeColor(k, c)} /></div>
        {/each}
      </div>
      <div class="row" style="margin-top:8px"><label>Headings</label>
        <select class="fld w" value={app.deck.theme.fonts.head} onchange={(e) => setThemeFont('head', e.target.value)}>{#each FONTS as f}<option>{f.name}</option>{/each}</select></div>
      <div class="row"><label>Body</label>
        <select class="fld w" value={app.deck.theme.fonts.body} onchange={(e) => setThemeFont('body', e.target.value)}>{#each FONTS as f}<option>{f.name}</option>{/each}</select></div>
    </details>
  </div>

  <div class="sec">
    <h4>Background</h4>
    <div class="row"><div class="seg">{#each [['inherit', 'Master'], ['solid', 'Solid'], ['grad', 'Gradient']] as [t, l]}<button class:on={bgT === t} onclick={() => setBgType(t)}>{l}</button>{/each}</div></div>
    {#if slide.bg}
      <div class="row"><label>Color</label><ColorPicker kind="field" label="bg" value={slide.bg.c} onpick={(c) => c && patchBg({ c })} />
        {#if slide.bg.t === 'grad'}<ColorPicker kind="field" label="bg2" value={slide.bg.c2} onpick={(c) => c && patchBg({ c2: c })} />{/if}</div>
      {#if slide.bg.t === 'grad'}<div class="row"><label>Angle</label><input type="range" min="0" max="360" value={slide.bg.a ?? 135} oninput={(e) => patchBg({ a: +e.target.value })} /></div>{/if}
      <button class="btn sm" onclick={bgAll}>Apply to all slides</button>
    {/if}
  </div>

  <div class="sec">
    <h4>Transition</h4>
    <div class="chips">
      {#each TRANSITIONS as t}<button class="chip" class:on={tr.type === t.id} onclick={() => setTr({ type: t.id })} data-testid="tr-{t.id}">{t.label}</button>{/each}
    </div>
    {#if tr.type !== 'none'}
      {#if trDef?.dirs}
        <div class="row" style="margin-top:10px"><label>Direction</label>
          <select class="fld w" value={tr.dir} onchange={(e) => setTr({ dir: e.target.value })}>{#each [['left', 'From right → left'], ['right', 'From left → right'], ['up', 'From bottom ↑'], ['down', 'From top ↓']] as [v, l]}<option value={v}>{l}</option>{/each}</select></div>
      {/if}
      <div class="row" style="margin-top:8px"><label>Duration</label><input type="range" min="200" max="2500" step="50" value={tr.dur} oninput={(e) => setTr({ dur: +e.target.value }, 'trdur')} /><span style="width:48px">{(tr.dur / 1000).toFixed(2)}s</span></div>
    {/if}
    <div class="row" style="margin-top:8px"><label style="width:auto">Auto-advance after</label><input class="fld n" type="number" min="0" max="600" value={tr.after || 0} onchange={(e) => setTr({ after: Math.max(0, +e.target.value || 0) })} data-testid="tr-after" /><span>seconds (0 = on click)</span></div>
    <button class="btn sm" onclick={applyAll} data-testid="tr-all">Apply transition to all slides</button>
  </div>
</div>
