<script>
  import { app, curSlide, checkpoint, selEls } from '../lib/store.svelte.js'
  import * as S from '../lib/store.svelte.js'
  import { A, startShow, startPresenter } from '../lib/actions.js'
  import Logo from './Logo.svelte'
  import Icon from './Icon.svelte'
  import Menubar from './Menubar.svelte'
  import Toolbar from './Toolbar.svelte'
  import Sorter from './Sorter.svelte'
  import Canvas from './Canvas.svelte'
  import FormatPanel from './FormatPanel.svelte'
  import AnimatePanel from './AnimatePanel.svelte'
  import SlidePanel from './SlidePanel.svelte'
  import MasterList from './MasterList.svelte'
  import MasterPanel from './MasterPanel.svelte'
  import TimingPane from './TimingPane.svelte'

  const slide = $derived(curSlide())
  const master = $derived(app.view === 'master')
  const tabs = $derived(master ? [['format', 'Format'], ['slide', 'Master']] : [['format', 'Format'], ['animate', 'Animate'], ['slide', 'Slide']])
  const zoomPct = $derived(typeof app.zoom === 'number' ? Math.round(app.zoom * 100) : null)

  function closeMaster() { S.syncAllLayouts(); app.view = 'edit'; app.sel = [] }
</script>

<div class="app" data-testid="editor">
  <div class="topbar">
    <button class="brand" onclick={A['file.home'].run} title="Start screen"><Logo /> Penguin Slides</button>
    <a class="suite" href="../../" data-testid="suite-link">Penguin Suite</a>
    <Menubar />
    <input class="title-in" value={app.deck.title} oninput={(e) => { S.checkpoint('title'); app.deck.title = e.target.value }} aria-label="Deck title" data-testid="deck-title" />
    {#if app.dirty}<span class="dirty" title="Unsaved changes"></span>{/if}
    <span class="spacer"></span>
    <button class="btn ghost" onclick={A['file.save'].run} data-testid="save-btn"><Icon n="save" size={15} /> Save</button>
    <button class="btn ghost" onclick={startPresenter} title="Presenter view" data-testid="presenter-btn"><Icon n="timer" size={15} /> Presenter</button>
    <button class="btn beak" onclick={() => startShow(false)} data-testid="present-btn"><Icon n="play" size={14} /> Present</button>
  </div>

  <Toolbar />

  <div class="main">
    {#if master}
      <MasterList />
    {:else if app.view !== 'sorter'}
      <div class="left">
        <div class="hdr"><span>Slides</span>
          <span style="display:flex;gap:2px">
            <button class="tb" style="min-width:26px;height:26px" title="Slide sorter" onclick={A['view.sorter'].run}><Icon n="sorter" size={15} /></button>
            <button class="tb" style="min-width:26px;height:26px" title="New slide" onclick={() => S.addSlide()}><Icon n="plus" size={15} /></button>
          </span></div>
        <Sorter />
      </div>
    {/if}

    <div class="center">
      {#if master}
        <div style="background:#fff4e0;border-bottom:1px solid #ffd79a;color:#5b3b00;padding:6px 14px;display:flex;align-items:center;gap:12px">
          <b>Slide master view</b><span>Edit layouts and decoration once; every slide using them updates.</span>
          <span class="spacer"></span>
          <button class="btn sm primary" onclick={closeMaster} data-testid="close-master">Close master view</button>
        </div>
      {/if}
      {#if app.view === 'sorter'}
        <div style="padding:8px 16px;display:flex;align-items:center;gap:10px;background:#fff;border-bottom:1px solid var(--line)">
          <b>Slide sorter</b><span style="color:var(--muted)">Drag to reorder · double-click to edit · right-click for more</span><span class="spacer"></span>
          <button class="btn sm" onclick={() => S.addSlide()}>+ New slide</button>
          <button class="btn sm primary" onclick={() => (app.view = 'edit')} data-testid="close-sorter">Back to editing</button>
        </div>
        <Sorter grid width={250} />
      {:else}
        <Canvas />
        {#if !master && app.notesOpen}
          <div class="notes">
            <div class="hd"><span>Speaker notes</span><button class="tb" style="min-width:22px;height:22px" onclick={() => (app.notesOpen = false)}><Icon n="close" size={12} /></button></div>
            <textarea placeholder="Click to add speaker notes — they appear in presenter view." value={slide.notes} oninput={(e) => { S.checkpoint('notes' + slide.id); slide.notes = e.target.value }} data-testid="notes"></textarea>
          </div>
        {/if}
        {#if !master && app.timing}<TimingPane />{/if}
      {/if}
    </div>

    {#if app.view !== 'sorter'}
      <div class="right">
        <div class="tabs">
          {#each tabs as [id, label]}<button class:on={app.panel === id || (master && id === 'slide' && app.panel === 'slide')} onclick={() => (app.panel = id)} data-testid="tab-{id}">{label}</button>{/each}
        </div>
        {#if app.panel === 'animate' && !master}<AnimatePanel />
        {:else if app.panel === 'slide' && master}<MasterPanel />
        {:else if app.panel === 'slide'}<SlidePanel />
        {:else}<FormatPanel />{/if}
      </div>
    {/if}
  </div>

  <div class="statusbar">
    <span data-testid="status-slide">Slide {app.cur + 1} of {app.deck.slides.length}</span>
    <span>{app.deck.theme.name} theme</span>
    {#if app.sel.length}<span>{app.sel.length} selected</span>{/if}
    {#if !app.notesOpen && !master}<button onclick={() => (app.notesOpen = true)}><Icon n="notes" size={13} /> Notes</button>{/if}
    <button class:on={app.timing} onclick={() => (app.timing = !app.timing)}><Icon n="timer" size={13} /> Timing</button>
    <button class:on={app.view === 'sorter'} onclick={A['view.sorter'].run}><Icon n="sorter" size={13} /> Sorter</button>
    <button onclick={() => (app.dialog = 'shortcuts')}><Icon n="keyboard" size={13} /> Shortcuts</button>
    <div class="zoom">
      <button onclick={A['view.out'].run}><Icon n="minus" size={13} /></button>
      <input type="range" min="20" max="200" value={zoomPct ?? 60} oninput={(e) => (app.zoom = +e.target.value / 100)} />
      <button onclick={A['view.in'].run}><Icon n="plus" size={13} /></button>
      <button class:on={app.zoom === 'fit'} onclick={A['view.fit'].run} title="Fit to window"><Icon n="fit" size={13} /> {zoomPct ? zoomPct + '%' : 'Fit'}</button>
    </div>
  </div>
</div>
