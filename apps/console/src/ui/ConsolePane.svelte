<!--
  ConsolePane: trace() output, run notices and errors. An error with a line number jumps to that line in the code editor.
-->
<script>
  import {tick} from "svelte";
  import {runner} from "../runner.svelte.js";
  import {app} from "../state.svelte.js";

  let list;
  const errors = $derived(runner.log.filter(entry => entry.kind === "error").length);

  $effect(() => {  // follow the newest line
    void runner.log.length;
    tick().then(() => { if (list) list.scrollTop = list.scrollHeight; });
  });

  /** Command. Shows the code editor at an error's line. */
  function jump(line) {
    app.tab = "code";
    app.gotoLine = {line, at: Date.now()};
  }
</script>

<div class="theme-toolbar" aria-label="Console bar">
  <span class="bar-label">Console</span>
  <span class="bar-text" role="status">{runner.log.length} lines{errors ? ` · ${errors} error${errors > 1 ? "s" : ""}` : ""}</span>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="Clear console" disabled={!runner.log.length} onclick={() => runner.clearLog()}><iconify-icon icon="mdi:notification-clear-all"></iconify-icon></button>
</div>
<div class="log" bind:this={list} role="log" aria-label="Console output">
  {#each runner.log as entry (entry.id)}
    {#if entry.line}
      <button type="button" class="row {entry.kind}" onclick={() => jump(entry.line)} title="Show line {entry.line}"><span class="mark">line {entry.line}</span><span class="text">{entry.text}</span></button>
    {:else}
      <div class="row {entry.kind}"><span class="mark">{entry.kind}</span><span class="text">{entry.text}</span></div>
    {/if}
  {:else}
    <p class="empty">Run a cart: its trace() output and errors show here.</p>
  {/each}
</div>

<style>
  .log { flex: 1; min-height: var(--zero); overflow: auto; margin-top: calc(-1 * var(--line-width)); background: var(--panel); font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: normal; }
  .row { display: flex; gap: var(--space-medium); width: var(--full); padding: var(--space-small) var(--text-inset); border: var(--zero); border-bottom: var(--line-width) solid var(--line); background: none; color: var(--text); text-align: left; font: inherit; }
  button.row { cursor: pointer; }
  button.row:hover { background: var(--hover); }
  .mark { flex: none; width: var(--console-mark-width); color: var(--muted); text-transform: uppercase; }
  .text { white-space: pre-wrap; word-break: break-word; min-width: var(--zero); }
  .error .text, .error .mark { color: var(--color-error); }
  .info .text { color: var(--muted); }
  .empty { margin: var(--zero); padding: var(--space-medium) var(--text-inset); color: var(--muted); font-family: var(--font-interface); }
</style>
