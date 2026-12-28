<script>
  import { onMount } from 'svelte';
  import { app } from '../lib/app.svelte.js';
  import { renderDemoThumbs } from '../lib/thumbs.js';
  import Logo from './Logo.svelte';
  import Icon from './Icon.svelte';

  let thumbs = $state({});
  onMount(() => {
    let alive = true;
    const t = setTimeout(() => {
      if (!app.ready || !alive) return;
      renderDemoThumbs(app.demos.map((d) => d.id), (id, url) => { if (alive) thumbs[id] = url; });
    }, 150);
    return () => { alive = false; clearTimeout(t); };
  });
  let dragOver = $state(false);
  async function onDrop(e) {
    e.preventDefault(); dragOver = false;
    const f = e.dataTransfer?.files?.[0];
    if (f) app.loadFromText(await f.text(), f.name);
  }
</script>

<div class={['start', { 'over': dragOver }]} role="dialog" aria-label="Start screen" tabindex="-1" data-testid="start-screen" ondragover={(e) => { e.preventDefault(); dragOver = true; }} ondragleave={() => (dragOver = false)} ondrop={onDrop}>
  <div class="card">
    <div class="hero">
      <Logo size={64} />
      <div>
        <h1>Penguin CAD</h1>
        <p>Parametric solid modelling in your browser. Sketch with live constraints, build features, change a parameter and watch the model rebuild.</p>
      </div>
      <a class="suite" href="../../">← Penguin Suite</a>
    </div>

    <div class="actions">
      <button class="primary" data-testid="start-new" onclick={() => app.newProject()}><Icon name="sketch" size={16} /> New empty project</button>
      <button data-testid="start-open" onclick={() => app.openProject()}><Icon name="folder" size={16} /> Open file…</button>
      {#if app.hasAutosave}<button data-testid="start-continue" onclick={() => app.continueAutosave()}>Continue last session</button>{/if}
      {#if app.result || app.features.length}<button onclick={() => (app.showStart = false)}>Back to the model</button>{/if}
    </div>

    <h2>Try a demo</h2>
    {#if !app.ready}
      <p class="loading">{app.kernelError ? 'The solid kernel failed to load: ' + app.kernelError : 'Loading the solid kernel (WebAssembly)…'}</p>
    {/if}
    <div class="grid">
      {#each app.demos as d}
        <button class="demo" disabled={!app.ready} data-demo={d.id} onclick={() => app.loadDemo(d.id)}>
          <div class="th">
            {#if thumbs[d.id]}<img src={thumbs[d.id]} alt={d.title + ' preview'} />{:else}<div class="ph"><Icon name="body" size={36} /></div>{/if}
          </div>
          <b>{d.title}</b>
          <span>{d.blurb}</span>
        </button>
      {/each}
    </div>
    <p class="foot">
      Tip: drop a <code>.pcad</code> file anywhere on this page to open it. Press <kbd>?</kbd> for keyboard shortcuts.
      {#if !app.fsa.ok}<br /><span class="warn">File access: {app.fsa.reason}</span>{/if}
    </p>
  </div>
</div>

<style>
  .start { position: fixed; inset: 0; z-index: 100; background: radial-gradient(ellipse at 30% 10%, #1f4560 0%, #0d1a26 60%, #08111a 100%); overflow: auto; display: grid; place-items: center; padding: 24px; }
  .start.over { outline: 3px dashed var(--accent); outline-offset: -12px; }
  .card { width: min(1080px, 100%); }
  .hero { display: flex; gap: 18px; align-items: center; }
  h1 { margin: 0; font-size: 34px; letter-spacing: .01em; }
  .hero p { margin: 4px 0 0; color: #a9c0d3; max-width: 560px; line-height: 1.5; }
  .suite { margin-left: auto; align-self: flex-start; color: #0c1620; background: var(--accent2); padding: 6px 14px; border-radius: 16px; text-decoration: none; font-weight: 700; font-size: 13px; }
  .actions { display: flex; gap: 10px; margin: 22px 0 6px; flex-wrap: wrap; }
  .actions button { display: flex; gap: 7px; align-items: center; background: #1a3146; border: 1px solid #36566f; color: var(--text); padding: 9px 16px; border-radius: 8px; cursor: pointer; font-size: 14px; }
  .actions button:hover { border-color: var(--accent); }
  .actions .primary { background: var(--accent); color: #05212f; border-color: var(--accent); font-weight: 700; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .14em; color: #8fb0c8; margin: 26px 0 10px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 14px; }
  .demo { text-align: left; background: #12263a; border: 1px solid #2c4a63; color: var(--text); border-radius: 12px; padding: 10px; cursor: pointer; display: flex; flex-direction: column; gap: 5px; transition: transform .12s, border-color .12s; }
  .demo:hover:not(:disabled) { transform: translateY(-2px); border-color: var(--accent); }
  .demo:disabled { opacity: .5; cursor: wait; }
  .th { aspect-ratio: 360 / 220; background: radial-gradient(ellipse at 50% 30%, #2b4258, #16283a); border-radius: 8px; display: grid; place-items: center; overflow: hidden; }
  .th img { width: 100%; height: 100%; object-fit: cover; }
  .ph { color: #4a6a85; }
  .demo b { font-size: 14.5px; margin-top: 4px; }
  .demo span { font-size: 12px; color: #9db6c9; line-height: 1.4; }
  .loading { color: var(--accent2); }
  .foot { color: #7f9bb2; font-size: 12.5px; margin-top: 22px; }
  .warn { color: #ffcc80; }
  kbd { background: #1a3146; border: 1px solid #36566f; border-radius: 4px; padding: 0 5px; }
  code { background: #1a3146; padding: 1px 5px; border-radius: 4px; }
</style>
