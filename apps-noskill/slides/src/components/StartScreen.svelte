<script>
  import { app, newDeck, autosaveMeta, loadAutosave, THEMES, applyTheme, toast } from '../lib/store.svelte.js'
  import { openDeck, openFileObject } from '../lib/files.js'
  import { DEMOS, openDemo, previewDeck } from '../demos/index.js'
  import Logo from './Logo.svelte'
  import Thumb from './Thumb.svelte'
  import Icon from './Icon.svelte'

  const meta = autosaveMeta()
  const previews = DEMOS.map((d) => { try { return { d, deck: previewDeck(d.id) } } catch (e) { console.error('Demo failed to build:', d.id, e); return null } }).filter(Boolean)

  function blank(theme) {
    newDeck()
    if (theme) app.deck.theme = JSON.parse(JSON.stringify(theme))
    app.dirty = false
  }
  async function drop(e) {
    e.preventDefault()
    const f = e.dataTransfer?.files?.[0]
    if (f) openFileObject(f)
  }
  const when = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="start" ondragover={(e) => e.preventDefault()} ondrop={drop} data-testid="start">
  <div class="wrap">
    <div class="nav">
      <div class="logo"><Logo size={42} /> Penguin Slides</div>
      <span class="spacer"></span>
      <a class="suite" style="color:#1f5fae;border-color:#9ec3ee;font-size:13px;padding:6px 14px" href="../../" data-testid="suite-link">Penguin Suite</a>
    </div>

    {#if !app.secure}
      <div class="warnbar" data-testid="insecure-note"><b>Heads-up:</b> this page is loaded over plain http, which browsers treat as “not secure”. Everything still works, but the browser’s file-picker API is unavailable, so <b>Save</b> downloads a file and <b>Open</b> uses a file chooser. Use https (or localhost) for direct file access.</div>
    {/if}

    <div class="hero">
      <div>
        <h1>Slides with a little<br />more waddle.</h1>
        <p>Design, animate and present — right in your browser. Masters and themes, charts you can edit from data, shapes, connectors, transitions, a presenter view, and export to PowerPoint or PDF. Your decks never leave your computer.</p>
        <div class="cta">
          <button class="btn primary" onclick={() => blank()} data-testid="new-blank"><Icon n="plus" size={16} /> New blank deck</button>
          <button class="btn" onclick={openDeck} data-testid="open-file"><Icon n="folder" size={16} /> Open a file…</button>
          {#if meta}<button class="btn" onclick={loadAutosave} data-testid="restore"><Icon n="reset" size={16} /> Continue “{meta.title || meta.name}” <span style="color:var(--muted);font-weight:400">· {meta.n} slides · {when(meta.t)}</span></button>{/if}
        </div>
      </div>
      <div class="art">
        {#each previews.slice(0, 3) as p, i}
          <div class="card" style="width:300px;left:{i * 118}px;top:{[10, 70, 30][i]}px;transform:rotate({[-5, 3, -1][i]}deg);z-index:{i}">
            <Thumb slide={p.deck.slides[Math.min(1, p.deck.slides.length - 1)]} deck={p.deck} width={300} slideNo={2} mode="view" />
          </div>
        {/each}
      </div>
    </div>

    <h2>Try a demo deck</h2>
    <div class="demos" data-testid="demo-grid">
      {#each previews as p}
        <button class="demo" onclick={() => openDemo(p.d.id)} data-testid="demo-{p.d.id}">
          <Thumb slide={p.deck.slides[0]} deck={p.deck} width={300} slideNo={1} mode="view" />
          <div class="info"><b>{p.d.name}</b><span>{p.d.blurb}</span><span style="margin-top:4px;color:var(--brand-d)">{p.deck.slides.length} slides · {p.d.tags}</span></div>
        </button>
      {/each}
    </div>

    <h2>Start a blank deck with a theme</h2>
    <div class="themes" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));max-width:900px">
      {#each THEMES as t}
        <button class="theme" onclick={() => blank(t)} data-testid="start-theme-{t.name}">
          <div class="sw">{#each ['bg1', 'bg2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5'] as k}<i style="background:{t.colors[k]}"></i>{/each}</div>
          <b style="font-family:'{t.fonts.head}'">{t.name}</b><span>{t.fonts.head} / {t.fonts.body}</span>
        </button>
      {/each}
    </div>
    <p style="color:var(--muted);margin-top:34px;font-size:12.5px">Tip: drop a <span class="kbd">.pslides</span> file anywhere on this page to open it. Press <span class="kbd">?</span> in the editor for keyboard shortcuts.</p>
  </div>
</div>
