<script>
  import { app, selEls, curSlide } from '../lib/store.svelte.js'
  import * as S from '../lib/store.svelte.js'
  import { A, tool, pickImage, shortcutOf } from '../lib/actions.js'
  import { fmtApply, toolbarFmt } from '../lib/format.js'
  import { FONTS } from '../lib/themes.js'
  import { SHAPES, shapePath } from '../lib/resolve.js'
  import Icon from './Icon.svelte'
  import ColorPicker from './ColorPicker.svelte'

  let pop = $state(null) // {id, x, y}
  function openPop(id, e) {
    if (pop && pop.id === id) { pop = null; return }
    const r = e.currentTarget.getBoundingClientRect()
    pop = { id, x: Math.min(r.left, window.innerWidth - 300), y: r.bottom + 4 }
  }
  const f = $derived(toolbarFmt())
  const textSel = $derived(!!f)
  const hasSel = $derived(app.sel.length > 0)
  const sizes = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 44, 54, 64, 80, 96, 120]
  function bump(d) {
    if (!f) return
    const i = sizes.findIndex((s) => s >= f.size - 0.01)
    let n
    if (d > 0) n = sizes.find((s) => s > f.size + 0.01) ?? f.size + 8
    else { const lower = sizes.filter((s) => s < f.size - 0.01); n = lower.length ? lower[lower.length - 1] : Math.max(6, f.size - 2) }
    void i
    fmtApply('size', n)
  }
  const CHARTS = [['column', 'Column'], ['bar', 'Bar'], ['line', 'Line'], ['area', 'Area'], ['pie', 'Pie'], ['donut', 'Donut']]
  function click(id) { pop = null; A[id].run() }
</script>

<svelte:window onpointerdown={(e) => { if (pop && !e.target.closest('.pop') && !e.target.closest('.tb')) pop = null }} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="toolbar" data-testid="toolbar" onmousedown={(e) => { if (!e.target.closest('input,select,textarea')) e.preventDefault() }}>
  <div class="tgroup">
    <button class="tb" title="Undo ({shortcutOf('edit.undo')})" onclick={() => S.undo()} disabled={!app.canUndo} data-testid="undo"><Icon n="undo" /></button>
    <button class="tb" title="Redo ({shortcutOf('edit.redo')})" onclick={() => S.redo()} disabled={!app.canRedo} data-testid="redo"><Icon n="redo" /></button>
  </div>
  <div class="tgroup">
    <button class="tb" title="New slide (Ctrl+M)" onclick={() => S.addSlide()} data-testid="new-slide"><Icon n="plus" /><span class="lbl">Slide</span></button>
  </div>
  <div class="tgroup">
    <button class="tb" class:on={app.tool?.kind === 'text'} title="Text box: click or drag on the slide" onclick={() => tool('text')} data-testid="tool-text"><Icon n="text" /><span class="lbl">Text</span></button>
    <button class="tb" class:on={app.tool?.kind === 'shape'} title="Shapes" onclick={(e) => openPop('shapes', e)} data-testid="tool-shapes"><Icon n="shape" /><span class="lbl">Shapes</span><Icon n="chevron" size={12} /></button>
    <button class="tb" class:on={app.tool?.kind === 'connector'} title="Connector" onclick={(e) => openPop('conn', e)} data-testid="tool-connector"><Icon n="connector" /><span class="lbl">Connector</span><Icon n="chevron" size={12} /></button>
    <button class="tb" title="Insert image" onclick={pickImage} data-testid="tool-image"><Icon n="image" /><span class="lbl">Image</span></button>
    <button class="tb" title="Insert table" onclick={(e) => openPop('table', e)} data-testid="tool-table"><Icon n="table" /><span class="lbl">Table</span><Icon n="chevron" size={12} /></button>
    <button class="tb" title="Insert chart" onclick={(e) => openPop('chart', e)} data-testid="tool-chart"><Icon n="chart" /><span class="lbl">Chart</span><Icon n="chevron" size={12} /></button>
  </div>
  <div class="tgroup">
    <select class="tsel" style="width:128px" disabled={!textSel} value={f ? (FONTS.find((x) => x.name === f.font) ? f.font : '') : ''} onchange={(e) => fmtApply('font', e.target.value)} title="Font" data-testid="font-select">
      {#if !f || !FONTS.find((x) => x.name === f.font)}<option value="">{f?.font || 'Font'}</option>{/if}
      {#each FONTS as o}<option value={o.name}>{o.label}</option>{/each}
    </select>
    <button class="tb" onclick={() => bump(-1)} disabled={!textSel} title="Smaller"><Icon n="minus" size={14} /></button>
    <input class="tnum" type="number" disabled={!textSel} value={f ? Math.round(f.size) : ''} onchange={(e) => fmtApply('size', +e.target.value)} title="Font size" data-testid="size-input" />
    <button class="tb" onclick={() => bump(1)} disabled={!textSel} title="Larger"><Icon n="plus" size={14} /></button>
    <button class="tb" class:on={f?.bold} disabled={!textSel} title="Bold (Ctrl+B)" onclick={() => fmtApply('bold')} data-testid="fmt-bold"><Icon n="bold" /></button>
    <button class="tb" class:on={f?.italic} disabled={!textSel} title="Italic (Ctrl+I)" onclick={() => fmtApply('italic')} data-testid="fmt-italic"><Icon n="italic" /></button>
    <button class="tb" class:on={f?.underline} disabled={!textSel} title="Underline (Ctrl+U)" onclick={() => fmtApply('underline')} data-testid="fmt-underline"><Icon n="underline" /></button>
    <button class="tb" disabled={!textSel} title="Strikethrough" onclick={() => fmtApply('strike')}><Icon n="strike" /></button>
    <ColorPicker label="text" title="Text color" value={f?.token || f?.color || 'tx1'} onpick={(c) => c && fmtApply('color', c)} />
  </div>
  <div class="tgroup">
    <button class="tb" class:on={f?.align === 'left' || f?.align === 'start'} disabled={!textSel} title="Align left" onclick={() => fmtApply('align', 'left')} data-testid="al-l"><Icon n="alignL" /></button>
    <button class="tb" class:on={f?.align === 'center'} disabled={!textSel} title="Center" onclick={() => fmtApply('align', 'center')} data-testid="al-c"><Icon n="alignC" /></button>
    <button class="tb" class:on={f?.align === 'right' || f?.align === 'end'} disabled={!textSel} title="Align right" onclick={() => fmtApply('align', 'right')}><Icon n="alignR" /></button>
    <button class="tb" class:on={f?.list === 'bullet'} disabled={!textSel} title="Bullets" onclick={() => fmtApply('list', 'bullet')} data-testid="fmt-bullets"><Icon n="bullets" /></button>
    <button class="tb" class:on={f?.list === 'number'} disabled={!textSel} title="Numbering" onclick={() => fmtApply('list', 'number')} data-testid="fmt-numbers"><Icon n="numbers" /></button>
  </div>
  <div class="tgroup">
    <button class="tb" disabled={!hasSel} title="Bring to front" onclick={A['arr.front'].run}><Icon n="front" /></button>
    <button class="tb" disabled={!hasSel} title="Send to back" onclick={A['arr.back'].run}><Icon n="back" /></button>
    <button class="tb" disabled={app.sel.length < 2} title="Group (Ctrl+G)" onclick={A['arr.group'].run} data-testid="group-btn"><Icon n="group" /></button>
    <button class="tb" disabled={!hasSel} title="Duplicate (Ctrl+D)" onclick={A['edit.dup'].run}><Icon n="dup" /></button>
    <button class="tb" disabled={!hasSel} title="Delete" onclick={A['edit.delete'].run} data-testid="delete-btn"><Icon n="trash" /></button>
  </div>
  <div class="tgroup">
    <button class="tb" class:on={app.snap} title="Snap to guides" onclick={A['view.snap'].run}><Icon n="snap" /></button>
    <button class="tb" class:on={app.grid} title="Grid" onclick={A['view.grid'].run}><Icon n="grid" /></button>
  </div>
</div>

{#if pop}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="pop" style="left:{pop.x}px;top:{pop.y}px;width:{pop.id === 'shapes' ? 292 : 200}px" onmousedown={(e) => e.preventDefault()}>
    {#if pop.id === 'shapes'}
      <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px" data-testid="shape-grid">
        {#each SHAPES as sh}
          <button class="tb" style="width:40px;height:40px" title={sh.label} onclick={() => { pop = null; tool('shape', { shape: sh.id }) }} data-testid="shape-{sh.id}">
            <svg width="26" height="26" viewBox="-2 -2 28 28"><path d={shapePath(sh.id, 24, 24)} fill="#c9dbf3" stroke="#1f5fae" stroke-width="1.5" fill-rule="evenodd" stroke-linejoin="round" /></svg>
          </button>
        {/each}
      </div>
      <div style="color:var(--muted);font-size:11.5px;margin-top:8px">Click a shape, then click or drag on the slide.</div>
    {:else if pop.id === 'conn'}
      {#each [['straight', 'Straight line / arrow'], ['elbow', 'Elbow connector'], ['curve', 'Curved connector']] as [k, l]}
        <button class="it btn" style="width:100%;margin-bottom:4px;justify-content:flex-start" onclick={() => { pop = null; tool('connector', { conn: k }) }} data-testid="conn-{k}">{l}</button>
      {/each}
      <div style="color:var(--muted);font-size:11.5px">Drag between shapes — ends snap to the connection dots.</div>
    {:else if pop.id === 'table'}
      {#each [[3, 3], [4, 4], [5, 4], [6, 5], [2, 2]] as [r, c]}
        <button class="btn" style="width:100%;margin-bottom:4px;justify-content:flex-start" onclick={() => { pop = null; S.insertTable(r, c) }} data-testid="table-{r}x{c}">{r} × {c} table</button>
      {/each}
    {:else if pop.id === 'chart'}
      {#each CHARTS as [t, l]}
        <button class="btn" style="width:100%;margin-bottom:4px;justify-content:flex-start" onclick={() => { pop = null; S.insertChart(t); app.dialog = 'chart' }} data-testid="chart-{t}">{l} chart</button>
      {/each}
    {/if}
  </div>
{/if}
