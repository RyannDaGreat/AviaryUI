<!-- The fault banner: a strip over everything when the game was updated under the page, or a worker or file failed (game/health.js). -->
<script>
  let {fault, ondismiss} = $props();
  let copied = $state(false);
  /** Command. Puts the report text of the fault on the clipboard (a failed copy is thrown to the console, not hidden). */
  async function copyReport() { await navigator.clipboard.writeText(fault.report); copied = true; }
</script>

<div class="fault-banner" class:stale={fault.kind !== "error"} role="alert" aria-label={fault.kind === "stale" ? "Game updated" : fault.kind === "info" ? "Game notice" : "Game error"}>
  <iconify-icon icon={fault.kind === "stale" ? "mdi:update" : fault.kind === "info" ? "mdi:information-outline" : "mdi:alert-circle-outline"}></iconify-icon>
  <span class="fault-text">{fault.text}{#if fault.count > 1} <b class="fault-count">(happened {fault.count} times)</b>{/if}</span>
  {#if fault.report}<button class="theme-control bar-primary sq-3" type="button" onclick={copyReport}>{copied ? "Copied" : "Copy report"}</button>{/if}
  {#if fault.kind !== "info"}<button class="theme-control bar-primary sq-3" type="button" onclick={() => location.reload()}>Reload</button>{/if}
  {#if fault.kind !== "stale"}<button class="theme-control sq-3" type="button" onclick={ondismiss}>Close</button>{/if}
</div>

<style>
  .fault-banner { --fault-color: var(--color-health); position: fixed; left: var(--zero); right: var(--zero); top: var(--zero); z-index: var(--fault-layer); display: flex; align-items: center; gap: var(--space-medium); min-height: var(--toolbar-height); padding: var(--zero) var(--space-medium); background: var(--panel); color: var(--text); border-bottom: var(--line-width) solid var(--fault-color); }
  .fault-banner.stale { --fault-color: var(--accent); }
  .fault-text { user-select: text; cursor: text; flex: 1; min-width: var(--zero); overflow-wrap: anywhere; }
  iconify-icon { color: var(--fault-color); }
</style>
