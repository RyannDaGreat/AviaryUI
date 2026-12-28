<!--
  ChartSection — the Format pane's chart settings: type, data (opens the data editor), title, legend position, data
  labels, gridlines, markers, stacked, smooth lines, value axis bounds (blank = automatic), number format and text size.
  Each change is one undo step.
-->
<script>
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import NumberField from "../../components/ui/NumberField.svelte";
  import {edit, beginGesture, endGesture} from "../../lib/state/app.svelte.js";
  import {CHART_TYPES, NUMBER_FORMATS, LEGEND_POSITIONS} from "../../lib/model/chart.js";
  import {liveElement} from "../../canvas/commands.svelte.js";
  import {elementDialogs} from "../../elements/insert.svelte.js";

  let {element} = $props();
  const o = $derived(element.options ?? {});
  const type = $derived(element.chartType);
  const round = $derived(type === "pie" || type === "donut");
  const typeInfo = $derived(CHART_TYPES.find(t => t.value === type));

  /** Command. Set one chart option (one undo step). @param {string} label @param {string} key @param {any} value */
  function setOption(label, key, value) {
    edit(label, () => { const live = liveElement(element.id); live.options = {...live.options, [key]: value}; });
  }

  /** Command. Scrubbing a field is one undo step. @param {"start"|"end"} phase */
  function gesture(phase) {
    if (phase === "start") beginGesture("Chart"); else endGesture();
  }

  const TOGGLES = $derived([
    {key: "labels", label: "Data labels", icon: "mdi:label-outline", on: Boolean(o.labels), show: true},
    {key: "gridlines", label: "Gridlines", icon: "mdi:grid", on: o.gridlines !== false, show: !round},
    {key: "markers", label: "Markers", icon: "mdi:circle-medium", on: o.markers !== false, show: type === "line"},
    {key: "stacked", label: "Stacked", icon: "mdi:chart-bar-stacked", on: Boolean(o.stacked), show: type === "bar" || type === "column" || type === "area"},
    {key: "smooth", label: "Smooth lines", icon: "mdi:chart-bell-curve", on: Boolean(o.smooth), show: type === "line" || type === "area"},
  ].filter(t => t.show));
</script>

<div class="theme-toolbar pane-title"><span class="bar-label">Chart</span></div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Type</span>
  <div class="bar-slot sq-4">
    <Dropdown items={CHART_TYPES} value={type} ariaLabel="Chart type" onchange={t => edit("Chart type", () => { liveElement(element.id).chartType = t; })}>
      {#snippet trigger()}<span class="icon-row"><iconify-icon icon={typeInfo?.icon}></iconify-icon>{typeInfo?.label}</span><iconify-icon class="caret" icon="mdi:chevron-down"></iconify-icon>{/snippet}
      {#snippet item(it)}<span class="icon-row"><iconify-icon icon={it.icon}></iconify-icon>{it.label}</span>{/snippet}
    </Dropdown>
  </div>
  <button class="icon-button theme-control" type="button" aria-label="Edit data" onclick={() => elementDialogs.chart = element.id}><iconify-icon icon="mdi:table-edit"></iconify-icon></button>
</div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Title</span>
  <label class="bar-field"><input type="text" aria-label="Chart title" placeholder="No title" value={o.title ?? ""} onchange={e => setOption("Chart title", "title", e.currentTarget.value)} /></label>
</div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Legend</span>
  <div class="bar-slot sq-3"><Dropdown items={LEGEND_POSITIONS} value={o.legend ?? "bottom"} ariaLabel="Legend position" onchange={v => setOption("Legend", "legend", v)} /></div>
</div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Show</span>
  {#each TOGGLES as t}
    <button class="icon-button theme-control" class:active={t.on} type="button" aria-label={t.label} aria-pressed={t.on} onclick={() => setOption(t.label, t.key, !t.on)}><iconify-icon icon={t.icon}></iconify-icon></button>
  {/each}
</div>
{#if !round}
  <!-- (agent-audit) one row each: "MIN 1500" in two squares clipped the last digit -->
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Axis max</span>
    <NumberField class="sq-3" name="Axis maximum" value={o.axisMax ?? null} ongesture={gesture} onchange={v => setOption("Axis maximum", "axisMax", v)} />
  </div>
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Axis min</span>
    <NumberField class="sq-3" name="Axis minimum" value={o.axisMin ?? null} ongesture={gesture} onchange={v => setOption("Axis minimum", "axisMin", v)} />
    <button class="icon-button theme-control" type="button" aria-label="Automatic axis" disabled={o.axisMin == null && o.axisMax == null}
      onclick={() => edit("Automatic axis", () => { const live = liveElement(element.id); live.options = {...live.options, axisMin: null, axisMax: null}; })}><iconify-icon icon="mdi:auto-fix"></iconify-icon></button>
  </div>
{/if}
<div class="theme-toolbar">
  <span class="bar-label sq-3">Numbers</span>
  <div class="bar-slot sq-3"><Dropdown items={NUMBER_FORMATS} value={o.numberFormat ?? ""} ariaLabel="Number format" onchange={v => setOption("Number format", "numberFormat", v)} /></div>
</div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Text size</span>
  <!-- min 1: a font size of zero or less draws nothing -->
  <NumberField class="sq-2" name="Chart text size" value={o.fontSize ?? 16} min={1} ongesture={gesture} onchange={v => setOption("Chart text size", "fontSize", v)} />
</div>

<style>
  .icon-row { display: flex; align-items: center; gap: var(--space-small); overflow: hidden; white-space: nowrap; }
  .caret { margin-left: auto; color: var(--muted); }
</style>
