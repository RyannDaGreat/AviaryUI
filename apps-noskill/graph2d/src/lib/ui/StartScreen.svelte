<script>
  import { ui, prefs, savePrefs, loadDemo, newDocument, openDoc, handles } from '../store.svelte.js';
  import { DEMOS } from '../demos.js';
  import Modal from './Modal.svelte';
  import Thumb from './Thumb.svelte';
  import Logo from './Logo.svelte';
  import Icon from './Icon.svelte';

  let { theme = 'light' } = $props();
  function close() { ui.dialog = null; prefs.seenStart = true; savePrefs(); }
  function blank() { newDocument(); close(); }
  async function open() { await openDoc(); }
</script>

<Modal title="Welcome to Penguin Graph" onclose={close} width={980}>
  <div class="hero">
    <Logo size={54} />
    <div class="txt">
      <p class="lead">A graphing calculator that lives in your browser: type math, get typeset formulas and live graphs, drag sliders, fit data. Nothing is sent anywhere.</p>
      <div class="acts">
        <button class="btn primary" onclick={blank} data-autofocus><Icon name="plus" size={16} /> Start with a blank graph</button>
        <button class="btn" onclick={open}><Icon name="folder" size={16} /> Open a saved graph…</button>
        <button class="btn ghost" onclick={() => { ui.dialog = 'help'; }}><Icon name="help" size={16} /> Help &amp; shortcuts</button>
      </div>
    </div>
  </div>
  <h3>Explore a demo</h3>
  <div class="cards">
    {#each DEMOS as d, i (d.id)}
      <button class="card" onclick={() => loadDemo(d.id)} aria-label="Open demo: {d.title}" data-demo={d.id}>
        <Thumb demo={d} {theme} delay={120 + i * 90} />
        <div class="meta">
          <strong>{d.title}</strong>
          <span>{d.blurb}</span>
          <em>{#each d.tags as t}<i>{t}</i>{/each}</em>
        </div>
      </button>
    {/each}
  </div>
</Modal>

<style>
  .hero { display: flex; gap: 16px; align-items: center; margin-bottom: 14px; }
  .lead { margin: 0 0 12px; font-size: 15px; line-height: 1.5; max-width: 62ch; }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; }
  h3 { margin: 18px 0 10px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.09em; color: var(--muted); }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 14px; }
  .card {
    display: flex; flex-direction: column; text-align: left; padding: 0; overflow: hidden; border-radius: 14px; border: 1px solid var(--line-2); background: var(--panel);
    transition: transform 0.14s, box-shadow 0.14s, border-color 0.14s;
  }
  .card:hover { transform: translateY(-3px); box-shadow: var(--shadow); border-color: var(--accent); }
  .meta { padding: 10px 12px 12px; display: grid; gap: 4px; }
  .meta strong { font-size: 14.5px; }
  .meta span { font-size: 12.5px; color: var(--muted); line-height: 1.4; }
  em { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; font-style: normal; }
  em i { font-style: normal; font-size: 10.5px; padding: 1px 7px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); }
</style>
