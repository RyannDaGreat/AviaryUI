<script>
  import { app, selEls, hasClip } from '../lib/store.svelte.js'
  import * as S from '../lib/store.svelte.js'
  import { A, shortcutOf } from '../lib/actions.js'
  import ChartDialog from './ChartDialog.svelte'
  import Icon from './Icon.svelte'

  const cm = $derived(app.ctxMenu)
  const items = $derived.by(() => {
    if (!cm) return []
    const mk = (id, extra = {}) => ({ label: A[id].label, key: shortcutOf(id), run: A[id].run, ...extra })
    if (cm.kind === 'slide') return [
      mk('slide.new'), mk('slide.dup'), mk('slide.del'), mk('slide.hide'), { sep: true },
      mk('slide.up'), mk('slide.down'), { sep: true }, { label: 'Slide sorter view', run: A['view.sorter'].run }
    ]
    const els = selEls()
    if (!cm.onEl || !els.length) return [mk('edit.paste', { disabled: !hasClip() }), mk('slide.new'), mk('ins.text'), mk('ins.image'), { sep: true }, mk('view.grid'), mk('view.fit')]
    const e = els[0]
    const out = [mk('edit.cut'), mk('edit.copy'), mk('edit.paste', { disabled: !hasClip() }), mk('edit.dup'), mk('edit.delete'), { sep: true }]
    if (els.length === 1 && e.type === 'image') out.push({ label: 'Crop picture', run: () => (app.cropping = e.id) })
    if (els.length === 1 && e.type === 'chart') out.push({ label: 'Edit chart data…', run: () => (app.dialog = 'chart') })
    if (els.length === 1 && (e.type === 'text' || e.type === 'shape')) out.push({ label: 'Edit text', run: () => S.startEdit(e.id) })
    out.push(mk('arr.group', { disabled: els.length < 2 }), mk('arr.ungroup', { disabled: e.type !== 'group' }), { sep: true })
    out.push(mk('arr.front'), mk('arr.forward'), mk('arr.backward'), mk('arr.back'))
    out.push({ sep: true }, { label: 'Add animation…', run: () => (app.panel = 'animate') })
    return out
  })
  const GROUPS = [
    ['File', ['file.new', 'file.open', 'file.save', 'file.saveas', 'file.pdf']],
    ['Editing', ['edit.undo', 'edit.redo', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.dup', 'edit.delete', 'edit.all']],
    ['Slides', ['slide.new', 'slide.dup', 'slide.prev', 'slide.next', 'slide.up', 'slide.down']],
    ['Insert & arrange', ['ins.text', 'ins.image', 'ins.connector', 'arr.group', 'arr.ungroup', 'arr.front', 'arr.back', 'arr.forward', 'arr.backward']],
    ['Text', ['fmt.bold', 'fmt.italic', 'fmt.underline', 'fmt.left', 'fmt.center', 'fmt.right']],
    ['View & present', ['view.fit', 'view.in', 'view.out', 'view.grid', 'show.start', 'show.current', 'show.presenter', 'help.keys']]
  ]
  const EXTRA = [['Arrow keys', 'Nudge 1 px (Shift: 10 px)'], ['Enter / F2', 'Edit text of selected object'], ['Esc', 'Exit editing / deselect / cancel tool'], ['Shift + drag', 'Constrain axis / keep proportions'], ['Alt + drag', 'Temporarily disable snapping'], ['Ctrl + drag', 'Duplicate while dragging'], ['In slideshow: B / W', 'Black / white screen'], ['In slideshow: L / P / E', 'Laser pointer / pen / erase'], ['In slideshow: S', 'Open presenter view']]
</script>

<svelte:window onpointerdown={(e) => { if (cm && !e.target.closest('.ctx')) app.ctxMenu = null }} />

{#if cm}
  <div class="ctx" style="left:{Math.min(cm.x, window.innerWidth - 240)}px;top:{Math.min(cm.y, window.innerHeight - items.length * 30 - 20)}px" data-testid="ctx-menu">
    {#each items as it}
      {#if it.sep}<hr />{:else}
        <button class="it" disabled={it.disabled} onclick={() => { app.ctxMenu = null; it.run() }}><span>{it.label}</span>{#if it.key}<span class="k">{it.key}</span>{/if}</button>
      {/if}
    {/each}
  </div>
{/if}

{#if app.dialog === 'chart'}<ChartDialog />{/if}

{#if app.dialog === 'shortcuts'}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="backdrop" onpointerdown={(e) => { if (e.target === e.currentTarget) app.dialog = null }}>
    <div class="modal" style="width:760px" data-testid="shortcuts-dialog">
      <header>Keyboard shortcuts <button class="tb" onclick={() => (app.dialog = null)}><Icon n="close" /></button></header>
      <div class="body">
        <div class="kgrid">
          {#each GROUPS as [title, ids]}
            <h5>{title}</h5>
            {#each ids as id}<div class="r"><span>{A[id].label}</span><span class="kbd">{shortcutOf(id)}</span></div>{/each}
          {/each}
          <h5>More</h5>
          {#each EXTRA as [k, d]}<div class="r"><span>{d}</span><span class="kbd">{k}</span></div>{/each}
        </div>
      </div>
    </div>
  </div>
{/if}

{#if app.dialog === 'about'}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="backdrop" onpointerdown={(e) => { if (e.target === e.currentTarget) app.dialog = null }}>
    <div class="modal" style="width:480px">
      <header>About Penguin Slides <button class="tb" onclick={() => (app.dialog = null)}><Icon n="close" /></button></header>
      <div class="body" style="line-height:1.55">
        <p><b>Penguin Slides</b> is a browser-based presentation editor that runs entirely on your device. Nothing is uploaded anywhere.</p>
        <p>Decks are saved as <span class="kbd">.pslides</span> files (JSON with embedded images). Export to PowerPoint (<span class="kbd">.pptx</span>) or PDF from the File menu.</p>
        <p style="color:var(--muted)">{app.secure ? 'This page is a secure context: the browser file picker is used when available.' : 'This page is served over plain http, which is not a secure context. Saving uses a download and opening uses a file chooser. Serve it over https (or from localhost) for direct file access.'}</p>
        <p><a href="../../" style="color:var(--brand)">← Penguin Suite</a></p>
      </div>
    </div>
  </div>
{/if}

<div class="toasts" data-testid="toasts">
  {#each app.toasts as t (t.id)}<div class="toast {t.kind}">{t.msg}</div>{/each}
</div>
