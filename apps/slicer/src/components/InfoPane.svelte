<!--
  Info pane (Preview view): estimates of the sliced print and the feature legend. A legend row shows or hides a feature,
  and shows its share of the print time. With a colour map active the legend shows the map's range instead.
-->
<script>
  import {store} from "../store/store.svelte.js";
  import {FEATURES} from "../engine/settings.js";
  import {FEATURE_COLORS, COLOR_MODES} from "../viewport/toolpath.js";
  import GcodePane from "./GcodePane.svelte";
  import {featureTimes, formatDuration, formatFilament, turboCss} from "../lib/preview.js";

  const GRADIENT_STOPS = 12;
  const PERCENT = 100;
  const parsed = $derived(store.slice.parsed);
  const stats = $derived(parsed?.stats);
  const times = $derived(parsed ? featureTimes(parsed) : []);
  const total = $derived(times.reduce((sum, t) => sum + t, 0) || 1);
  const mode = $derived(COLOR_MODES.find(entry => entry.id === store.preview.colorBy));
  const gradient = `linear-gradient(to right, ${Array.from({length: GRADIENT_STOPS}, (_, i) => turboCss(i / (GRADIENT_STOPS - 1))).join(", ")})`;

  /** Command. Toggles a feature's visibility. */
  function toggle(id) {
    const hidden = store.preview.hidden;
    store.preview.hidden = hidden.includes(id) ? hidden.filter(h => h !== id) : [...hidden, id];
  }
  const size = $derived(stats ? [stats.bounds.maxX - stats.bounds.minX, stats.bounds.maxY - stats.bounds.minY, stats.bounds.maxZ - stats.bounds.minZ] : null);
  const money = value => `$${value.toFixed(2)}`;
</script>

<section class="pane" aria-label="Print info">
  <div class="top">
  <div class="theme-toolbar" aria-label="Estimates bar"><span class="bar-label">Estimates</span><div class="bar-fill"></div></div>
  <div class="rows">
    {#each [["Time", stats && formatDuration(stats.timeS)], ["Filament", stats && formatFilament(stats.filamentMm)], ["Weight", stats && `${stats.filamentG.toFixed(1)} g`], ["Cost", stats && money(stats.cost)],
      ["Layers", stats && stats.layerCount], ["Size", size && `${size.map(v => v.toFixed(1)).join(" × ")} mm`]] as [label, value]}
      <div class="row"><span class="row-label">{label}</span><span class="value" aria-label={label}>{value ?? "–"}</span></div>
    {/each}
  </div>
  <div class="theme-toolbar" aria-label="Legend bar"><span class="bar-label">{mode?.id === "feature" ? "Features" : mode?.label}</span><div class="bar-fill"></div></div>
  <div class="rows legend">
    {#if store.preview.colorBy === "feature"}
      {#each FEATURES as feature}
        {@const hidden = store.preview.hidden.includes(feature.id)}
        <button class="row feature" class:hidden type="button" aria-pressed={!hidden} onclick={() => toggle(feature.id)}>
          <span class="swatch" style:background={FEATURE_COLORS[feature.id]}></span>
          <span class="row-label">{feature.label}</span>
          <span class="value">{parsed ? `${(times[feature.id] / total * PERCENT).toFixed(1)}%` : "–"}</span>
        </button>
      {/each}
    {:else if parsed}
      <div class="ramp" style:background={gradient} role="img" aria-label={`${mode.label} colour scale`}></div>
      <div class="row range"><span class="value">{store.preview.range[0].toFixed(2)}</span><span class="value">{store.preview.range[1].toFixed(2)} {mode.unit}</span></div>
    {/if}
  </div>
  </div>
  <GcodePane />
</section>

<style>
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--panel); overflow: clip; }
  .top { flex: 0 1 auto; max-height: 65%; overflow-y: auto; }  /* a short window scrolls the numbers; the G-code view keeps its share */
  .rows { border-top: var(--line-width) solid var(--line); }
  .row { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; height: var(--row-height); border-bottom: var(--line-width) solid var(--line); padding: var(--zero) var(--text-inset); width: var(--full); background: transparent; border-left: var(--zero); border-right: var(--zero); border-top: var(--zero); text-align: left; }
  .row-label { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .value { font-family: var(--font-code); text-align: right; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }  /* a narrow pane cuts the size row with an ellipsis instead of wrapping it out of its row */
  .feature { grid-template-columns: var(--swatch-size) 1fr auto; gap: var(--space-medium); cursor: pointer; }
  .feature:hover { background: var(--hover); }
  .feature .row-label { color: var(--text); }
  .feature.hidden { opacity: var(--disabled-ink); }
  .swatch { width: var(--swatch-size); height: var(--swatch-size); }
  .ramp { height: var(--row-height); }
  .range { grid-template-columns: 1fr 1fr; }
</style>
