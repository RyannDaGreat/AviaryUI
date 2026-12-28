<script>
  import { ui } from './state.svelte.js';
  import { demos } from '../demos/index.js';
  import { loadDemo, newProject, MOD } from './actions.js';
  import { openFromDisk, storageInfo } from './fileio.js';
  import Logo from './Logo.svelte';

  let { hasDraft = false } = $props();
  const info = storageInfo();

  function close() {
    ui.start = false;
  }
  function onkey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }
  function focusMe(node) {
    node.focus();
  }
</script>

{#if ui.start}
  <div class="start" role="dialog" aria-modal="true" aria-label="Start screen" tabindex="-1" onkeydown={onkey} {@attach focusMe} data-testid="start-screen">
    <div class="inner">
      <button class="close" onclick={close} aria-label="Close start screen" title="Close (Esc)">✕</button>
      <header>
        <Logo size={72} />
        <div>
          <h1>Penguin Code</h1>
          <p>Write HTML, CSS and JavaScript, and watch it come alive. Everything runs in your browser — nothing is uploaded.</p>
        </div>
      </header>

      <div class="quick">
        <button class="btn primary" onclick={() => newProject('blank')} data-testid="start-blank">✦ Blank project</button>
        <button class="btn" onclick={() => openFromDisk('project')} data-testid="start-open">Open project…</button>
        <button class="btn" onclick={() => openFromDisk('import')}>Import files…</button>
        {#if hasDraft}<button class="btn" onclick={close} data-testid="start-continue">Continue where I left off</button>{/if}
      </div>

      <h2>Try a demo</h2>
      <div class="grid">
        {#each demos as d (d.id)}
          <button class="card" onclick={() => loadDemo(d.id)} data-testid={'demo-' + d.id}>
            <span class="art" style="background:linear-gradient(135deg,{d.colors[0]},{d.colors[1]})">
              <svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d.icon} /></svg>
            </span>
            <span class="name">{d.title}</span>
            <span class="blurb">{d.blurb}</span>
            <span class="tags">{#each d.tags as t}<i>{t}</i>{/each}</span>
          </button>
        {/each}
      </div>

      <footer>
        <span><b>Tip:</b> press <kbd>{MOD}</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> for the command palette.</span>
        <span class={["mode", !info.direct && "warn"]} title={info.detail}>{info.direct ? '●' : '▲'} {info.label}</span>
      </footer>
      {#if !info.direct}
        <p class="note" data-testid="start-note">{info.detail}</p>
      {/if}
    </div>
  </div>
{/if}

<style>
  .start {
    position: fixed;
    inset: 0;
    z-index: 120;
    overflow: auto;
    background: radial-gradient(1200px 600px at 20% -10%, var(--hero-a), transparent), radial-gradient(900px 500px at 100% 100%, var(--hero-b), transparent), var(--bg);
    outline: none;
  }
  .inner {
    position: relative;
    max-width: 1000px;
    margin: 0 auto;
    padding: 36px 28px 28px;
  }
  .close {
    position: absolute;
    right: 20px;
    top: 16px;
    background: transparent;
    border: 1px solid var(--border);
    color: var(--fg);
    width: 32px;
    height: 32px;
    border-radius: 8px;
    cursor: pointer;
  }
  .close:hover {
    background: var(--hover);
  }
  header {
    display: flex;
    gap: 20px;
    align-items: center;
    margin-bottom: 22px;
  }
  h1 {
    margin: 0 0 4px;
    font-size: 38px;
    letter-spacing: -0.01em;
  }
  header p {
    margin: 0;
    color: var(--muted);
    max-width: 560px;
    line-height: 1.5;
  }
  h2 {
    margin: 28px 0 12px;
    font-size: 15px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
  }
  .quick {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 14px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    text-align: left;
    padding: 0 0 14px;
    background: var(--panel);
    color: var(--fg);
    border: 1px solid var(--border);
    border-radius: 14px;
    cursor: pointer;
    font: inherit;
    overflow: hidden;
    transition: transform 0.12s, border-color 0.12s, box-shadow 0.12s;
  }
  .card:hover,
  .card:focus-visible {
    transform: translateY(-3px);
    border-color: var(--accent);
    box-shadow: var(--shadow);
    outline: none;
  }
  .art {
    height: 86px;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 4px;
  }
  .name {
    font-weight: 700;
    font-size: 16px;
    padding: 0 14px;
  }
  .blurb {
    color: var(--muted);
    font-size: 13px;
    line-height: 1.45;
    padding: 0 14px;
    flex: 1;
  }
  .tags {
    padding: 4px 14px 0;
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .tags i {
    font-style: normal;
    font-size: 11px;
    padding: 1px 8px;
    border-radius: 10px;
    background: var(--accent-soft);
    color: var(--accent);
  }
  footer {
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 28px;
    padding-top: 14px;
    border-top: 1px solid var(--border);
    color: var(--muted);
    font-size: 13px;
  }
  kbd {
    border: 1px solid var(--border-strong);
    border-bottom-width: 2px;
    border-radius: 4px;
    padding: 0 5px;
    font-size: 12px;
    font-family: var(--mono);
  }
  .mode {
    color: var(--ok);
  }
  .mode.warn {
    color: var(--warn);
  }
  .note {
    margin: 10px 0 0;
    padding: 10px 14px;
    border-radius: 8px;
    background: var(--warn-bg);
    color: var(--warn);
    font-size: 13px;
    line-height: 1.45;
  }
</style>
