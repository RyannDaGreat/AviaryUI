<script>
  import { app } from '../lib/app.svelte.js';
  let box;
  $effect(() => {
    app.logs.length;
    if (box) queueMicrotask(() => { box.scrollTop = box.scrollHeight; });
  });
  const icon = { error: '✖', warn: '▲', info: '•', log: '›', trace: ' ' };
</script>

<div class="console panel">
  <div class="head">
    <span class="label">Console</span>
    <span class="spacer"></span>
    <button class="btn small" onclick={() => app.clearLogs()} title="Clear console">Clear</button>
  </div>
  <div class="lines" bind:this={box} role="log" aria-live="polite">
    {#if app.logs.length === 0}
      <div class="empty">print("hello") output and errors appear here.</div>
    {/if}
    {#each app.logs as l (l.id)}
      {#if l.line}
        <button class="line {l.level} link" onclick={() => app.gotoLine(l.line)} title="Jump to line {l.line}"><i>{icon[l.level]}</i><span>{l.text}</span></button>
      {:else}
        <div class="line {l.level}"><i>{icon[l.level] ?? '•'}</i><span>{l.text}</span></div>
      {/if}
    {/each}
  </div>
</div>

<style>
  .console { display: flex; flex-direction: column; min-height: 0; flex: 1; }
  .head { display: flex; align-items: center; padding: 3px 6px; border-bottom: 2px solid var(--line); background: var(--bg1); }
  .spacer { flex: 1; }
  .lines { overflow: auto; flex: 1; padding: 4px 6px; min-height: 60px; font-size: 11px; }
  .line { display: flex; gap: 6px; padding: 1px 0; white-space: pre-wrap; word-break: break-word; width: 100%; text-align: left; background: none; border: 0; color: var(--snow); font: inherit; }
  .line i { font-style: normal; width: 10px; flex: none; color: var(--dim); }
  .line.error { color: #ff9a9a; }
  .line.error i { color: var(--coral); }
  .line.warn { color: var(--beak); }
  .line.info { color: var(--ice); }
  .line.trace { color: var(--dim); padding-left: 16px; }
  .line.link { cursor: pointer; }
  .line.link:hover { background: #ff9a9a22; }
  .empty { color: var(--dim); }
</style>
