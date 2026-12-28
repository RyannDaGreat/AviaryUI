<script>
  import Icon from './Icon.svelte';
  import { app, TOOLS, selectTool, canEmit } from './app.svelte.js';
  const cur = $derived(TOOLS.find((t) => t.id === app.brush.tool));
</script>

<aside class="toolbar glass" aria-label="Tools">
  {#each TOOLS as t}
    <button
      class={['tool', { active: app.brush.tool === t.id }]}
      onclick={() => selectTool(t.id)}
      title={`${t.name} (${t.key}) — ${t.hint}`}
      aria-label={t.name}
      aria-pressed={app.brush.tool === t.id}
      data-testid={`tool-${t.id}`}
    >
      <Icon name={t.id === 'dye' ? 'dye' : t.id} size={22} />
      <span class="lbl">{t.name}</span>
      <span class="key">{t.key}</span>
    </button>
  {/each}
  <div class="sep"></div>
  <button
    class={['tool', { active: app.brush.emitter }]}
    disabled={!canEmit(app.brush.tool)}
    onclick={() => (app.brush.emitter = !app.brush.emitter)}
    title="Emitter mode (X): click to drop a permanent source of the current brush; right-click it to remove"
    aria-label="Emitter mode"
    aria-pressed={app.brush.emitter}
    data-testid="tool-emitter"
  >
    <Icon name="emitter" size={22} />
    <span class="lbl">Emitter</span>
    <span class="key">X</span>
  </button>
  {#if ['ink', 'dye', 'glow'].includes(app.brush.tool)}
    <label class="swatch" title="Brush colour">
      <input type="color" bind:value={app.brush.color} aria-label="Brush colour" data-testid="brush-color" />
    </label>
  {/if}
</aside>

<style>
  .toolbar { position: absolute; left: 10px; top: 74px; display: flex; flex-direction: column; gap: 3px; padding: 6px; z-index: 20; width: 64px; }
  .tool { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 7px 0 5px; border: 1px solid transparent; border-radius: 11px; background: none; color: var(--dim); transition: all 0.15s; }
  .tool:hover:not(:disabled) { background: rgba(255, 255, 255, 0.08); color: var(--text); }
  .tool:disabled { opacity: 0.3; cursor: default; }
  .tool.active { background: linear-gradient(160deg, rgba(127, 227, 255, 0.25), rgba(140, 110, 255, 0.22)); border-color: rgba(127, 227, 255, 0.5); color: #fff; box-shadow: 0 0 18px rgba(127, 227, 255, 0.25); }
  .lbl { font-size: 10.5px; letter-spacing: 0.2px; }
  .key { position: absolute; top: 3px; right: 5px; font: 600 9px ui-monospace, Menlo, monospace; opacity: 0.45; }
  .sep { height: 1px; background: var(--line); margin: 3px 6px; }
  .swatch { display: grid; place-items: center; padding: 4px 0 2px; }
  @media (max-height: 760px) {
    .lbl { display: none; }
    .tool { padding: 8px 0; }
  }
  @media (max-width: 640px) {
    .toolbar { top: auto; bottom: 74px; left: 8px; right: 8px; width: auto; flex-direction: row; overflow-x: auto; }
    .tool { flex: 0 0 52px; }
    .sep { width: 1px; height: auto; margin: 4px 3px; }
  }
</style>
