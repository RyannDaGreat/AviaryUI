<!--
  NowPlate: the corner plate over the sky. Three rows on the square grid, one frame: the place (with Save and Refresh), the
  big temperature with the conditions beside it, and where the data came from (the app's only status line).
  Props: model, row (scene.js rowAt: now, or the hour under the chart cursor), units, source, status, saved, busy,
  onsave, onrefresh, onabout.
-->
<script>
  import {format, unitOption} from "../lib/units.js";
  import {describeCode} from "../lib/weatherCodes.js";
  import {localDate, clockTime, dayIndex, placeLabel} from "../lib/forecast.js";
  import {timeAgo} from "../lib/store.svelte.js";

  let {model, row, units, source, status, saved, busy, onsave, onrefresh, onabout} = $props();

  const scrubbing = $derived(row.time !== model.now);
  const weather = $derived(describeCode(row.code, row.isDay !== 0));
  const dayRow = $derived(dayIndex(model.daily, row.time));
  const where = $derived(placeLabel({...model.place, name: ""}));
  /** Pure-ish text of where the data came from. */
  const origin = $derived.by(() => {
    if (source?.type === "demo") return model.description;
    if (source?.type === "file") return `Opened file ${source.name}`;
    if (source?.type === "cached") return source.error ? `Offline · saved ${timeAgo(model.fetchedAt)}` : `Saved forecast · ${timeAgo(model.fetchedAt)}`;
    return `Live · updated ${timeAgo(model.fetchedAt)}`;
  });
  const statusText = $derived(["error", "busy", "warn", "done"].includes(status.tone) ? status.text : origin);
</script>

<section class="plate" aria-label="Current conditions">
  <div class="theme-toolbar framed">
    <span class="bar-text name" title={placeLabel(model.place)}><strong>{model.place.name}</strong>{#if where}<span class="where">{where}</span>{/if}</span>
    <button class="icon-button theme-control" type="button" aria-label={saved ? "Remove from saved places" : "Save place"} aria-pressed={saved} class:active={saved} onclick={onsave}>
      <iconify-icon icon={saved ? "mdi:star" : "mdi:star-outline"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="About this forecast" onclick={onabout}><iconify-icon icon="mdi:information-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Refresh" disabled={busy} onclick={onrefresh}><iconify-icon icon="mdi:refresh"></iconify-icon></button>
  </div>
  <div class="body">
    <div class="temperature" aria-label="Temperature"><span class="number">{format("temperature", row.temperature, units, {unit: false}).replace("°", "")}</span><span class="unit">{unitOption("temperature", units).label}</span></div>
    <div class="details">
      <span class="when">{scrubbing ? "Forecast" : "Now"} · {localDate(row.time)} {clockTime(row.time, units.clock)}</span>
      <span class="condition"><iconify-icon icon={weather.icon}></iconify-icon>{weather.label}</span>
      <span class="line">Feels like {format("temperature", row.apparent, units)}</span>
      <span class="line">High {format("temperature", model.daily.tempMax[dayRow], units, {unit: false})} · Low {format("temperature", model.daily.tempMin[dayRow], units, {unit: false})}</span>
    </div>
  </div>
  <div class="theme-toolbar framed">
    <span class="bar-text status" class:problem={status.tone === "error"} role="status" title={statusText}>{#if busy}<iconify-icon class="spin" icon="mdi:loading"></iconify-icon>{/if}{statusText}</span>
  </div>
</section>

<style>
  .plate { width: calc(12 * var(--toolbar-step) + var(--line-width)); max-width: var(--full); background: var(--panel); display: flex; flex-direction: column; }
  .body { display: grid; grid-template-columns: calc(6 * var(--toolbar-step)) minmax(var(--zero), 1fr); height: calc(3 * var(--toolbar-step) + var(--line-width));
    margin: calc(-1 * var(--line-width)) var(--zero); box-shadow: inset var(--line-width) var(--zero) var(--line), inset calc(-1 * var(--line-width)) var(--zero) var(--line); }
  .temperature { display: flex; align-items: center; justify-content: center; gap: calc(var(--space-small) / 2); padding-left: var(--space-medium); }
  .number { font-size: var(--hero-temperature-size); line-height: 1; font-variant-numeric: tabular-nums; }
  .unit { align-self: flex-start; margin-top: calc(var(--hero-temperature-size) * 0.3); color: var(--muted); font-size: var(--font-size-normal); }
  .details { display: flex; flex-direction: column; justify-content: center; gap: calc(var(--space-small) / 2); padding: var(--zero) var(--space-medium); min-width: var(--zero); }
  .when { color: var(--muted); font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; white-space: nowrap; }
  .condition { display: flex; align-items: center; gap: var(--space-small); font-size: var(--font-size-normal); white-space: nowrap; }
  .line { color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; }
  .name { flex: 1; gap: var(--space-small); }
  .name strong { color: var(--text); font-weight: normal; font-size: var(--font-size-normal); overflow: hidden; text-overflow: ellipsis; }
  .where { overflow: hidden; text-overflow: ellipsis; }
  .status { flex: 1; gap: var(--space-small); }
  .status.problem { color: var(--color-error); }
  .spin { animation: turn 1s linear infinite; }
  @keyframes turn { to { rotate: 360deg; } }
  @media (prefers-reduced-motion: reduce) { .spin { animation: none; } }
</style>
