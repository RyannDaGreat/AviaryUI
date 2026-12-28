<!-- Status bar: slicing progress or the latest notice on the left; the estimates and the warning count on the right. -->
<script>
  import {squares} from "../aviary/bar/squares.js";
  import {ask} from "../aviary/javascript/ask.svelte.js";
  import {store} from "../store/store.svelte.js";
  import {formatDuration, formatFilament} from "../lib/preview.js";

  const PERCENT = 100;
  const slice = $derived(store.slice);
  const stats = $derived(slice.parsed?.stats);
  const warnings = $derived([...store.models.flatMap(model => store.modelWarnings(model).map(w => `${model.name}: ${w}`)), ...slice.warnings]);
  const text = $derived(
    slice.status === "running" ? `${slice.stage} ${Math.round(slice.progress * PERCENT)}%`
    : store.message ? store.message.text
    : slice.status === "error" ? `Slicing failed: ${slice.error}`
    : store.stale ? "Out of date: slice again"
    : slice.status === "done" ? (slice.foreign ? `G-code: ${slice.name}` : `Sliced ${slice.name}`)
    : store.models.length ? `${store.models.length} model${store.models.length > 1 ? "s" : ""} on the plate` : "Ready");
  const isError = $derived(store.message?.kind === "error" || slice.status === "error");

  /** Command. Lists every warning in a dialog. */
  const showWarnings = () => ask("Warnings", warnings.join("\n"), [{value: "ok", label: "OK"}]);
</script>

<div class="theme-toolbar" aria-label="Status bar">
  <div class="status bar-fill" class:error={isError} role="status" aria-live="polite">
    {#if slice.status === "running"}<div class="progress" style:width="{slice.progress * PERCENT}%"></div>{/if}
    <span class="text">{text}</span>
    {#if store.message}<button class="dismiss" type="button" aria-label="Dismiss" onclick={() => store.message = null}><iconify-icon icon="mdi:close"></iconify-icon></button>{/if}
  </div>
  {#if warnings.length}<button class="theme-control" type="button" aria-label={`${warnings.length} warnings`} title="Warnings" use:squares={{min: 2}} onclick={showWarnings}><iconify-icon icon="mdi:alert"></iconify-icon>{warnings.length}</button>{/if}
  <span class="joined-control bar-readout" use:squares={{min: 3}} title="Print time" aria-label="Print time"><iconify-icon icon="mdi:clock-outline"></iconify-icon>&nbsp;{stats ? formatDuration(stats.timeS) : "–"}</span>
  <span class="joined-control bar-readout" use:squares={{min: 3}} title="Filament" aria-label="Filament length"><iconify-icon icon="mdi:ruler"></iconify-icon>&nbsp;{stats ? formatFilament(stats.filamentMm) : "–"}</span>
  <span class="joined-control bar-readout" use:squares={{min: 3}} title="Weight" aria-label="Weight"><iconify-icon icon="mdi:weight-gram"></iconify-icon>&nbsp;{stats ? `${stats.filamentG.toFixed(1)} g` : "–"}</span>
  <span class="joined-control bar-readout" use:squares={{min: 3}} title="Cost" aria-label="Cost"><iconify-icon icon="mdi:cash"></iconify-icon>&nbsp;{stats ? `$${stats.cost.toFixed(2)}` : "–"}</span>
</div>

<style>
  .status { position: relative; display: flex; align-items: center; padding: var(--zero) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); overflow: hidden; }
  .status.error { color: var(--color-error); }
  .progress { position: absolute; left: var(--zero); top: var(--zero); bottom: var(--zero); background: var(--selection); pointer-events: none; }
  .text { position: relative; flex: 1; min-width: var(--zero); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dismiss { position: relative; display: grid; place-items: center; width: var(--toolbar-height); height: var(--full); margin-right: calc(-1 * var(--text-inset)); border: var(--zero); background: transparent; cursor: pointer; color: inherit; }
  .dismiss:hover { background: var(--hover); color: var(--text); }
</style>
