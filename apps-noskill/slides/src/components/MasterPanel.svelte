<script>
  import { app, checkpoint } from '../lib/store.svelte.js'
  import { uid as uid2 } from '../lib/model.js'
  import ColorPicker from './ColorPicker.svelte'
  import Icon from './Icon.svelte'

  const m = $derived(app.deck.masters.find((x) => x.id === app.mSel.mid) || app.deck.masters[0])
  const l = $derived(app.mSel.lid ? m.layouts.find((x) => x.id === app.mSel.lid) : null)
  const target = $derived(l || m)
  const bg = $derived(target.bg)
  const bgT = $derived(!bg ? 'inherit' : bg.t)
  function setBgType(t) {
    checkpoint()
    if (t === 'inherit') target.bg = null
    else if (t === 'solid') target.bg = { t: 'solid', c: bg?.c || 'bg1' }
    else target.bg = { t: 'grad', c: bg?.c || 'bg1', c2: bg?.c2 || 'bg2', a: bg?.a ?? 160 }
  }
  const patchBg = (p) => { checkpoint('mbg'); target.bg = { ...target.bg, ...p } }
  function addPh(type) {
    if (!l) return
    checkpoint()
    const n = l.placeholders.filter((p) => p.type === type).length
    l.placeholders.push({
      id: `${l.id}-${type}x${uid2('')}`, type, x: 120 + n * 30, y: 200 + n * 30, w: 520, h: 120, rot: 0,
      prompt: type === 'title' ? 'Click to add title' : type === 'body' ? 'Click to add text' : 'Text',
      style: type === 'title' ? { font: 'head', size: 46, bold: true, color: 'tx1', valign: 'bottom' } : { font: 'body', size: 28, color: 'tx1', valign: 'top', list: type === 'body' ? 'bullet' : 'none' }
    })
  }
</script>

<div class="pbody" data-keep>
  <div class="sec">
    <h4>{l ? 'Layout' : 'Master'}</h4>
    <div class="row"><label>Name</label><input class="fld w" value={target.name} oninput={(e) => { checkpoint('mname'); target.name = e.target.value }} data-testid="master-name" /></div>
    <div class="empty-hint" style="padding:4px 0;text-align:left;font-size:12px">
      {#if l}Edit the placeholders and decoration of this layout. Slides using it follow your changes.{:else}Objects you place here (logos, bars, footers) appear on <b>every</b> slide that uses this master.{/if}
    </div>
  </div>
  <div class="sec">
    <h4>Background</h4>
    <div class="row"><div class="seg">{#each [['inherit', l ? 'Master' : 'None'], ['solid', 'Solid'], ['grad', 'Gradient']] as [t, lb]}<button class:on={bgT === t} onclick={() => setBgType(t)}>{lb}</button>{/each}</div></div>
    {#if bg}
      <div class="row"><label>Color</label><ColorPicker kind="field" label="mbg" value={bg.c} onpick={(c) => c && patchBg({ c })} />
        {#if bg.t === 'grad'}<ColorPicker kind="field" label="mbg2" value={bg.c2} onpick={(c) => c && patchBg({ c2: c })} />{/if}</div>
      {#if bg.t === 'grad'}<div class="row"><label>Angle</label><input type="range" min="0" max="360" value={bg.a ?? 160} oninput={(e) => patchBg({ a: +e.target.value })} /></div>{/if}
    {/if}
  </div>
  {#if l}
    <div class="sec">
      <h4>Placeholders</h4>
      <div class="chips">
        <button class="chip" onclick={() => addPh('title')}>+ Title</button>
        <button class="chip" onclick={() => addPh('body')}>+ Body</button>
        <button class="chip" onclick={() => addPh('text')}>+ Text</button>
      </div>
      <div class="empty-hint" style="padding:8px 0;text-align:left;font-size:12px">Select a placeholder and use the Format tab to set its font, size, color and alignment for all slides.</div>
    </div>
  {/if}
</div>
