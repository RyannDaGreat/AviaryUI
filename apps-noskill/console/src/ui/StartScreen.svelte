<script>
  import { onMount } from 'svelte';
  import { app, DEMOS } from '../lib/app.svelte.js';
  import { renderThumb } from '../lib/thumb.js';
  import Thumb from './Thumb.svelte';
  import Logo from './Logo.svelte';
  import { envNote } from '../lib/fileio.js';

  const cache = (globalThis.__pgThumbs ||= new Map());
  let thumbs = $state({});
  const note = envNote();

  onMount(() => {
    let alive = true;
    const list = DEMOS.filter((d) => d.id !== 'hello');
    let i = 0;
    const next = () => {
      if (!alive || i >= list.length) return;
      const d = list[i++];
      if (cache.has(d.id)) { thumbs[d.id] = cache.get(d.id); return next(); }
      setTimeout(() => {
        if (!alive) return;
        try {
          const cart = d.build();
          const t = renderThumb(cart, 170);
          cache.set(d.id, t); thumbs[d.id] = t;
        } catch (e) { console.warn('thumb failed', d.id, e); }
        next();
      }, 30);
    };
    next();
    return () => { alive = false; };
  });
  const demoList = DEMOS.filter((d) => d.id !== 'hello');
</script>

<div class="scrim" role="dialog" aria-label="Welcome to Penguin Console">
  <div class="start">
    <header>
      <div class="logo"><Logo size={72} /></div>
      <div>
        <h1 class="pix">Penguin Console</h1>
        <p class="tag">A fantasy 8-bit computer you can program, draw, compose and share.</p>
        <div class="chips">
          <span>128×128 screen</span><span>16 colours</span><span>4 sound channels</span><span>256 sprites</span><span>128×64 map</span><span>Lua scripting</span><span>PNG cartridges</span>
        </div>
      </div>
      <div class="acts">
        <button class="btn primary" onclick={() => app.newCart()}>+ New cart</button>
        <button class="btn" onclick={() => app.openCart()}>Open cart…</button>
        {#if app.hasAutosave}<button class="btn" onclick={() => { if (app.restoreAutosave()) app.modal = null; }}>Continue last session</button>{/if}
        <button class="btn" onclick={() => (app.modal = null)}>Workspace ▸</button>
        <a class="btn suite2" href="../../" title="Back to the Penguin Suite hub">◂ Penguin Suite</a>
      </div>
    </header>
    <h2 class="pix label">Demo cartridges — click to load, then press Run (F5)</h2>
    <div class="grid">
      {#each demoList as d (d.id)}
        <div class="card" role="group" aria-label={d.title}>
          <div class="shot"><Thumb data={thumbs[d.id]} /></div>
          <div class="meta">
            <span class="kind pix">{d.kind}</span>
            <h3>{d.title}</h3>
            <p>{d.blurb}</p>
            <div class="row">
              <button class="btn small primary" data-demo={d.id} onclick={() => { app.loadDemo(d.id); app.run(); }}>▶ Play</button>
              <button class="btn small" data-demo-open={d.id} onclick={() => app.loadDemo(d.id)}>Open code</button>
              <a class="btn small" href="./carts/{d.id}.pgn.png" download="{d.id}.pgn.png" title="Download this demo as a PNG cartridge file (drop it back on the page to load it)">⬇ PNG</a>
            </div>
          </div>
        </div>
      {/each}
    </div>
    <footer>
      <span>Tip: drop a cartridge <b>.png</b> onto the page to load it. Everything runs locally in your browser.</span>
      {#if note}<span class="note">ℹ {note}</span>{/if}
    </footer>
  </div>
</div>

<style>
  .scrim { position: fixed; inset: 0; z-index: 500; background: radial-gradient(ellipse at 50% -20%, #1c3b8a 0%, #0a1030 50%, #04060f 100%); overflow: auto; display: flex; justify-content: center; }
  .scrim::before { content: ''; position: fixed; inset: 0; pointer-events: none; opacity: .5; background-image: radial-gradient(#fff 1px, transparent 1.5px), radial-gradient(#9be7f2 1px, transparent 1.5px); background-size: 97px 83px, 151px 127px; background-position: 0 0, 40px 60px; }
  .start { position: relative; width: min(1180px, 100%); padding: 26px 28px 30px; }
  header { display: flex; gap: 20px; align-items: center; flex-wrap: wrap; margin-bottom: 18px; }
  .logo { background: #0a0e1f; border: 3px solid var(--ice); padding: 8px; box-shadow: 0 0 0 3px #0a0e1f, 6px 6px 0 #000a; image-rendering: pixelated; }
  h1 { font-size: 34px; margin: 0 0 4px; color: var(--snow); text-shadow: 3px 3px 0 var(--ocean), 6px 6px 0 #0a1030; letter-spacing: .08em; }
  .tag { margin: 0 0 8px; color: var(--ice); font-size: 13px; }
  .chips { display: flex; gap: 6px; flex-wrap: wrap; }
  .chips span { background: #0a0e1f; border: 1px solid var(--line2); padding: 1px 7px; color: var(--beak); font-size: 10px; }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; margin-left: auto; }
  h2 { margin: 6px 0 10px; font-size: 11px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 14px; }
  .card { display: flex; gap: 12px; background: #0c1330ee; border: 2px solid var(--line2); padding: 10px; box-shadow: 0 4px 0 #04081c; transition: transform .1s, border-color .1s; }
  .card:hover { transform: translateY(-2px); border-color: var(--ice); }
  .shot { width: 128px; flex: none; border: 2px solid #000; box-shadow: 0 0 0 2px var(--line); align-self: flex-start; }
  .meta { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .kind { font-size: 9px; color: var(--ember); }
  h3 { margin: 0; font-family: var(--pixel); font-size: 15px; color: var(--snow); letter-spacing: .04em; }
  .meta p { margin: 2px 0 6px; color: var(--muted); font-size: 11px; line-height: 1.4; }
  .row { display: flex; gap: 6px; margin-top: auto; flex-wrap: wrap; }
  a.btn { text-decoration: none; color: var(--snow); }
  footer { margin-top: 18px; color: var(--muted); font-size: 11px; display: flex; flex-direction: column; gap: 4px; }
  .note { color: var(--beak); }
</style>
