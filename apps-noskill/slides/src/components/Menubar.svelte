<script>
  import { app, curSlide } from '../lib/store.svelte.js'
  import * as S from '../lib/store.svelte.js'
  import { A, shortcutOf, tool } from '../lib/actions.js'
  import { SHAPES } from '../lib/resolve.js'
  import { DEMOS, openDemo } from '../demos/index.js'

  let open = $state(null)
  let pos = $state(0)

  const it = (id, extra = {}) => ({ id, label: A[id].label, key: shortcutOf(id), run: A[id].run, ...extra })
  const sep = { sep: true }
  const hd = (t) => ({ hd: t })

  const menus = $derived([
    { id: 'file', label: 'File', items: [
      it('file.new'), it('file.open'), sep, it('file.save'), it('file.saveas'), sep,
      it('file.pptx'), it('file.pdf'), sep, it('file.home')
    ] },
    { id: 'edit', label: 'Edit', items: [
      it('edit.undo', { disabled: !app.canUndo }), it('edit.redo', { disabled: !app.canRedo }), sep,
      it('edit.cut'), it('edit.copy'), it('edit.paste'), it('edit.dup'), it('edit.delete'), it('edit.all')
    ] },
    { id: 'view', label: 'View', items: [
      it('view.fit'), it('view.in'), it('view.out'), sep,
      it('view.sorter', { checked: app.view === 'sorter' }), it('view.master', { checked: app.view === 'master' }), sep,
      it('view.notes', { checked: app.notesOpen }), it('view.timing', { checked: app.timing }), sep,
      it('view.snap', { checked: app.snap }), it('view.guides', { checked: app.guides }), it('view.grid', { checked: app.grid })
    ] },
    { id: 'insert', label: 'Insert', items: [
      it('slide.new'), sep, it('ins.text'), it('ins.image'), it('ins.table'), it('ins.chart'), sep,
      hd('Connectors'),
      { label: 'Straight arrow', run: () => tool('connector', { conn: 'straight' }) },
      { label: 'Elbow connector', run: () => tool('connector', { conn: 'elbow' }) },
      { label: 'Curved connector', run: () => tool('connector', { conn: 'curve' }) }, sep,
      hd('Shapes'),
      ...SHAPES.slice(0, 12).map((s) => ({ label: s.label, run: () => tool('shape', { shape: s.id }) })),
      { label: 'More shapes in the toolbar…', run: () => document.querySelector('[data-testid=tool-shapes]')?.click() }
    ] },
    { id: 'slide', label: 'Slide', items: [
      it('slide.new'), it('slide.dup'), it('slide.del'), it('slide.hide'), sep, it('slide.up'), it('slide.down'), sep,
      { label: 'Transitions & layout…', run: () => (app.panel = 'slide') }, { label: 'Animations…', run: () => (app.panel = 'animate') }
    ] },
    { id: 'arrange', label: 'Arrange', items: [
      it('arr.group'), it('arr.ungroup'), sep, it('arr.front'), it('arr.forward'), it('arr.backward'), it('arr.back'), sep,
      ...['left', 'center', 'right', 'top', 'middle', 'bottom'].map((m) => ({ label: 'Align ' + m, run: () => S.align(m) })),
      { label: 'Distribute horizontally', run: () => S.distribute('h') }, { label: 'Distribute vertically', run: () => S.distribute('v') }, sep,
      { label: 'Flip horizontal', run: () => S.flip('h') }, { label: 'Flip vertical', run: () => S.flip('v') }
    ] },
    { id: 'present', label: 'Present', items: [it('show.start'), it('show.current'), it('show.presenter')] },
    { id: 'demos', label: 'Demos', items: [
      hd('Open a built-in demo deck'),
      ...DEMOS.map((d) => ({ label: d.name, sub: d.blurb, run: () => openDemo(d.id) }))
    ] },
    { id: 'help', label: 'Help', items: [it('help.keys'), it('help.about')] }
  ])

  let hoverT = 0
  function toggle(id, e) {
    if (open === id) { if (Date.now() - hoverT < 600) return; open = null; return }
    open = id
    pos = e.currentTarget.getBoundingClientRect().left
  }
  function hover(id, e) { if (open && open !== id) { hoverT = Date.now(); open = id; pos = e.currentTarget.getBoundingClientRect().left } }
  function run(item) { open = null; if (!item.disabled) item.run() }
</script>

<svelte:window onpointerdown={(e) => { if (open && !e.target.closest('.menus') && !e.target.closest('.dd')) open = null }} />

<div class="menus" data-testid="menubar">
  {#each menus as m (m.id)}
    <button class="mbtn" class:open={open === m.id} onclick={(e) => toggle(m.id, e)} onpointerenter={(e) => hover(m.id, e)} data-testid="menu-{m.id}">{m.label}</button>
  {/each}
</div>
{#each menus as m (m.id)}
  {#if open === m.id}
    <div class="dd" style="left:{pos}px" data-testid="dd-{m.id}">
      {#each m.items as item}
        {#if item.sep}<hr />
        {:else if item.hd}<div class="hd">{item.hd}</div>
        {:else}
          <button class="it" disabled={item.disabled} onclick={() => run(item)}>
            <span class="chk">{item.checked ? '✓' : ''}</span>
            <span>{item.label}{#if item.sub}<br /><span style="color:var(--muted);font-size:11.5px">{item.sub}</span>{/if}</span>
            {#if item.key}<span class="k">{item.key}</span>{/if}
          </button>
        {/if}
      {/each}
    </div>
  {/if}
{/each}
