<!--
  Results: ERC (schematic) and DRC (board) findings as clickable rows, with a bar to run each check.
-->
<script>
  import {app} from "../state/store.svelte.js";
  import {squares} from "../aviary/bar/squares.js";
  import {summarize} from "../core/drc.js";

  let {onjump, checks = "both", runErcNow, runDrcNow} = $props();
  const ercSummary = $derived(summarize(app.erc)), drcSummary = $derived(summarize(app.drc));
  /** Pure function. The CSS class of a result row. @example rowClass({severity: 'error'}) // 'error' */
  const rowClass = item => (item.severity === "error" ? "error" : "warn");
</script>

{#if checks !== "pcb"}
  <div class="theme-toolbar" aria-label="Schematic check">
    <span class="bar-label">ERC</span>
    {#if app.ercRan}<span class="count-chip" class:bad={ercSummary.errors} class:good={!ercSummary.errors}>{ercSummary.errors} errors</span><span class="count-chip">{ercSummary.warnings} warnings</span>{/if}
    <div class="bar-fill"></div>
    <button class="theme-control sq-3" type="button" onclick={runErcNow}><iconify-icon icon="mdi:play"></iconify-icon>Run</button>
  </div>
  <ul class="list" aria-label="ERC results">
    {#each app.erc as item, i (i)}
      <li><button class="list-row {rowClass(item)}" type="button" onclick={() => onjump(item, "erc")}><iconify-icon icon={item.severity === "error" ? "mdi:alert-circle-outline" : "mdi:alert-outline"}></iconify-icon><span class="grow" title={item.message}>{item.message}</span></button></li>
    {/each}
    {#if app.ercRan && !app.erc.length}<li class="list-row muted">Nothing wrong found.</li>{/if}
    {#if !app.ercRan}<li class="list-row muted">Run ERC to check the schematic.</li>{/if}
  </ul>
{/if}
{#if checks !== "sch"}
  <div class="theme-toolbar" aria-label="Board check">
    <span class="bar-label">DRC</span>
    {#if app.drcRan}<span class="count-chip" class:bad={drcSummary.errors} class:good={!drcSummary.errors}>{drcSummary.errors} errors</span><span class="count-chip">{drcSummary.warnings} warnings</span>{/if}
    <div class="bar-fill"></div>
    <button class="theme-control sq-3" type="button" onclick={runDrcNow}><iconify-icon icon="mdi:play"></iconify-icon>Run</button>
  </div>
  <ul class="list" aria-label="DRC results">
    {#each app.drc as item, i (i)}
      <li><button class="list-row {rowClass(item)}" type="button" onclick={() => onjump(item, "drc")}><iconify-icon icon={item.severity === "error" ? "mdi:alert-circle-outline" : "mdi:alert-outline"}></iconify-icon><span class="grow" title={item.message}>{item.message}</span></button></li>
    {/each}
    {#if app.drcRan && !app.drc.length}<li class="list-row muted">Nothing wrong found.</li>{/if}
    {#if !app.drcRan}<li class="list-row muted">Run DRC to check the board.</li>{/if}
  </ul>
{/if}

<style>
  .list-row { width: var(--full); border: var(--zero); background: transparent; text-align: left; font: inherit; color: inherit; }
  .list-row.muted { cursor: default; }
  .list-row.muted:hover { background: transparent; }
</style>
