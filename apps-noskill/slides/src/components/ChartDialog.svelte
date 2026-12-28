<script>
  import { app, selEls, checkpoint, toast } from '../lib/store.svelte.js'
  import ChartView from './ChartView.svelte'
  import ColorPicker from './ColorPicker.svelte'
  import Icon from './Icon.svelte'

  const el = $derived(selEls().find((e) => e.type === 'chart'))
  let paste = $state('')
  let showPaste = $state(false)

  const key = 'chartdata'
  function setCat(i, v) { checkpoint(key); el.cats[i] = v }
  function setSeriesName(j, v) { checkpoint(key); el.series[j].name = v }
  function setVal(j, i, v) { checkpoint(key); const n = parseFloat(v); el.series[j].vals[i] = Number.isFinite(n) ? n : 0 }
  function addRow() { checkpoint(); el.cats.push('Item ' + (el.cats.length + 1)); el.series.forEach((s) => s.vals.push(0)) }
  function delRow(i) { if (el.cats.length <= 1) return; checkpoint(); el.cats.splice(i, 1); el.series.forEach((s) => s.vals.splice(i, 1)) }
  function addSeries() { checkpoint(); el.series.push({ name: 'Series ' + (el.series.length + 1), vals: el.cats.map(() => Math.round(Math.random() * 20 + 5)) }) }
  function delSeries(j) { if (el.series.length <= 1) return; checkpoint(); el.series.splice(j, 1) }
  function applyPaste() {
    const rows = paste.trim().split(/\r?\n/).map((r) => r.split(/\t|,|;/).map((x) => x.trim())).filter((r) => r.length > 1 || r[0])
    if (rows.length < 2 || rows[0].length < 2) { toast('Paste at least a header row and one data row (tab, comma or semicolon separated).', 'warn'); return }
    checkpoint()
    const head = rows[0]
    el.series = head.slice(1).map((name, j) => ({ name: name || 'Series ' + (j + 1), vals: rows.slice(1).map((r) => { const n = parseFloat((r[j + 1] || '').replace(/[^0-9.\-eE]/g, '')); return Number.isFinite(n) ? n : 0 }) }))
    el.cats = rows.slice(1).map((r) => r[0] || '')
    paste = ''; showPaste = false
  }
  const close = () => (app.dialog = null)
</script>

{#if el}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="backdrop" onpointerdown={(e) => { if (e.target === e.currentTarget) close() }}>
    <div class="modal" style="width:980px" data-testid="chart-dialog">
      <header>Edit chart data <button class="tb" onclick={close}><Icon n="close" /></button></header>
      <div class="body" style="display:flex;gap:22px;align-items:flex-start">
        <div style="flex:1;min-width:0;overflow:auto">
          <table class="dgrid" data-testid="chart-grid">
            <thead>
              <tr>
                <th></th>
                {#each el.series as s, j}
                  <th>
                    <div style="display:flex;align-items:center">
                      <input value={s.name} oninput={(e) => setSeriesName(j, e.target.value)} style="font-weight:600;width:86px" data-testid="sname-{j}" />
                      <button class="tb" style="min-width:20px;height:22px" title="Delete series" onclick={() => delSeries(j)}><Icon n="close" size={12} /></button>
                    </div>
                  </th>
                {/each}
                <th><button class="tb" onclick={addSeries} title="Add series" data-testid="add-series"><Icon n="plus" size={14} /></button></th>
              </tr>
            </thead>
            <tbody>
              {#each el.cats as c, i}
                <tr>
                  <td style="background:#f8fafc"><input value={c} oninput={(e) => setCat(i, e.target.value)} style="font-weight:600" data-testid="cat-{i}" /></td>
                  {#each el.series as s, j}
                    <td><input type="number" step="any" value={s.vals[i]} oninput={(e) => setVal(j, i, e.target.value)} data-testid="val-{j}-{i}" /></td>
                  {/each}
                  <td style="border:0"><button class="tb" style="min-width:22px;height:22px" title="Delete row" onclick={() => delRow(i)}><Icon n="close" size={12} /></button></td>
                </tr>
              {/each}
            </tbody>
          </table>
          <div style="display:flex;gap:8px;margin-top:10px">
            <button class="btn sm" onclick={addRow} data-testid="add-row"><Icon n="plus" size={13} /> Add row</button>
            <button class="btn sm" onclick={() => (showPaste = !showPaste)}>Paste from spreadsheet…</button>
          </div>
          {#if showPaste}
            <textarea class="fld" style="width:100%;height:110px;margin-top:8px;padding:6px" placeholder={'Category\tSeries 1\tSeries 2\nQ1\t10\t12\nQ2\t14\t9'} bind:value={paste}></textarea>
            <button class="btn sm primary" style="margin-top:6px" onclick={applyPaste}>Replace data</button>
          {/if}
          <div style="margin-top:12px;display:flex;gap:6px;flex-wrap:wrap">
            {#each el.series as s, j}
              <span style="display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--muted)">{s.name}
                <ColorPicker kind="field" label="sc{j}" value={s.color || 'accent' + ((j % 6) + 1)} onpick={(c) => { checkpoint(); if (c) el.series[j].color = c; else delete el.series[j].color }} allowNone />
              </span>
            {/each}
          </div>
        </div>
        <div style="width:420px;height:300px;flex:none;border:1px solid var(--line);border-radius:10px;background:{app.deck.theme.colors.bg1};padding:6px;overflow:hidden">
          <div style="transform:scale({Math.min(400 / el.w, 288 / el.h)});transform-origin:0 0;width:{el.w}px;height:{el.h}px">
            <ChartView {el} theme={app.deck.theme} />
          </div>
        </div>
      </div>
      <footer><span style="margin-right:auto;color:var(--muted);align-self:center;font-size:12px">Changes apply live. Undo with Ctrl+Z after closing.</span><button class="btn primary" onclick={close} data-testid="chart-done">Done</button></footer>
    </div>
  </div>
{/if}
