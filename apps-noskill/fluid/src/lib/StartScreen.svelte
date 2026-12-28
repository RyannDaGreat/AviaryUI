<script>
  import Logo from './Logo.svelte';
  import Icon from './Icon.svelte';
  import { app, SCENES, loadScene, openScene, pickImage } from './app.svelte.js';
  const go = (id) => { loadScene(id); app.ui.start = false; };
</script>

<div class="start" data-testid="start-screen" role="dialog" aria-modal="true" aria-label="Demo gallery">
  <div class="inner">
    <div class="hero">
      <Logo size={64} />
      <div>
        <h1>Penguin <b>Fluid</b></h1>
        <p>A real-time GPU fluid painter. Paint ink, smoke, fire and light into a living Navier–Stokes simulation.</p>
      </div>
    </div>

    <div class="grid">
      {#each SCENES as s (s.id)}
        <button class="card" onclick={() => go(s.id)} data-testid={`start-${s.id}`}>
          <span class="thumb" style="background:{s.card}"></span>
          <span class="meta"><b>{s.name}</b><small>{s.blurb}</small></span>
        </button>
      {/each}
    </div>

    <div class="row">
      <button class="btn" onclick={() => { app.ui.start = false; openScene(); }}><Icon name="folder" size={16} /> Open scene file</button>
      <button class="btn" onclick={() => { app.ui.start = false; pickImage(); }}><Icon name="image" size={16} /> Start from an image</button>
      <button class="btn primary" onclick={() => (app.ui.start = false)} data-testid="start-play">Just play with this one ▸</button>
      <a class="btn" href="../../"><Icon name="suite" size={16} /> Penguin Suite</a>
    </div>
    <p class="tip">Tip: press <kbd>?</kbd> for shortcuts · <kbd>M</kbd> brings this gallery back · everything runs locally in your browser.</p>
  </div>
</div>

<style>
  .start { position: absolute; inset: 0; z-index: 60; display: grid; place-items: center; overflow: auto; padding: 18px 24px;
    background: radial-gradient(ellipse at 50% 30%, rgba(8, 14, 30, 0.45), rgba(3, 5, 12, 0.85)); backdrop-filter: blur(4px); }
  .inner { width: min(1060px, 100%); margin: auto; }
  .hero { display: flex; gap: 16px; align-items: center; margin-bottom: 16px; }
  h1 { margin: 0; font-size: clamp(28px, 4.4vw, 42px); letter-spacing: 0.5px; font-weight: 500; line-height: 1.05; }
  h1 b { background: linear-gradient(90deg, #7fe3ff, #b59bff 55%, #ffb13b); -webkit-background-clip: text; background-clip: text; color: transparent; font-weight: 800; }
  .hero p { margin: 8px 0 0; color: var(--dim); max-width: 560px; font-size: 15px; line-height: 1.45; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(196px, 1fr)); gap: 12px; }
  .card { display: flex; flex-direction: column; text-align: left; padding: 0; overflow: hidden; border-radius: 16px; border: 1px solid var(--line); background: rgba(14, 22, 42, 0.72); transition: transform 0.18s, border-color 0.18s, box-shadow 0.18s; }
  .card:hover, .card:focus-visible { transform: translateY(-4px); border-color: rgba(127, 227, 255, 0.55); box-shadow: 0 14px 40px rgba(0, 0, 0, 0.5), 0 0 28px rgba(127, 227, 255, 0.15); }
  .thumb { display: block; height: 84px; border-bottom: 1px solid var(--line); }
  .meta { display: flex; flex-direction: column; gap: 3px; padding: 9px 12px 12px; }
  .meta b { font-size: 15px; }
  .meta small { color: var(--dim); font-size: 11.5px; line-height: 1.3; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 16px; align-items: center; }
  .row .btn { padding: 10px 16px; text-decoration: none; }
  .tip { color: var(--dim); font-size: 12px; margin-top: 12px; }
</style>
