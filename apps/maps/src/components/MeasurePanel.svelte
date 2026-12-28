<!--
  MeasurePanel: measure a distance along a path or the area of a shape by clicking on the map. The result stays until cleared or kept as a drawing.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {app, commit} from "../lib/state.svelte.js";
  import {addFeature} from "../lib/actions.js";
  import {cumulative, formatDistance, formatArea, ringArea, ringPerimeter, pathLength} from "../lib/geo.js";
  import {mapApi} from "../lib/map-api.js";
  import {squares} from "../aviary/bar/squares.js";

  const UNIT_ITEMS = [{value: "metric", label: "Metric"}, {value: "imperial", label: "Imperial"}];

  const draft = $derived(app.draft?.purpose === "measure" ? app.draft : null);
  const units = $derived(app.project.units);
  const kind = $derived(app.mode === "area" ? "polygon" : "line");
  const coords = $derived(draft?.coords ?? []);
  const distances = $derived(cumulative(coords));
  const finished = $derived(Boolean(draft?.done));

  /** Command. Saves the measured shape as a drawing. */
  function keep() {
    addFeature(draft.kind, draft.coords);
    app.draft = null;
    app.mode = "select";
  }
</script>

<section class="panel" aria-label="Measure">
  <div class="theme-toolbar" aria-label="Measure bar">
    <button class="theme-control theme-tab sq-3" class:active={app.mode !== "area"} type="button" aria-pressed={app.mode !== "area"} onclick={() => { app.mode = "measure"; }}><iconify-icon icon="mdi:ruler"></iconify-icon>Distance</button>
    <button class="theme-control theme-tab sq-3" class:active={app.mode === "area"} type="button" aria-pressed={app.mode === "area"} onclick={() => { app.mode = "area"; }}><iconify-icon icon="mdi:vector-polygon"></iconify-icon>Area</button>
    <div class="bar-fill"></div>
    <div class="bar-slot sq-3"><Dropdown items={UNIT_ITEMS} value={units} ariaLabel="Units" onchange={value => commit(project => { project.units = value; })} /></div>
  </div>

  <div class="theme-toolbar" aria-label="Measure result">
    {#if draft?.kind === "polygon"}
      <span class="bar-label">Area</span><span class="bar-readout big">{coords.length >= 3 ? formatArea(ringArea(coords), units) : "—"}</span>
      <div class="bar-fill"></div><span class="bar-text">{coords.length >= 3 ? `Perimeter ${formatDistance(ringPerimeter(coords), units)}` : `${coords.length} of 3 corners`}</span>
    {:else if draft}
      <span class="bar-label">Distance</span><span class="bar-readout big">{formatDistance(pathLength(coords), units)}</span>
      <div class="bar-fill"></div><span class="bar-text">{coords.length} points</span>
    {:else}
      <span class="bar-label">{kind === "polygon" ? "Area" : "Distance"}</span><span class="bar-readout big">—</span>
    {/if}
  </div>

  <div class="theme-toolbar" aria-label="Measure actions">
    <button class="theme-control" type="button" use:squares={{min: 2}} disabled={!draft || finished || coords.length < (draft?.kind === "polygon" ? 3 : 2)} onclick={() => mapApi.tools.finish()}><iconify-icon icon="mdi:check"></iconify-icon>Finish</button>
    <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!draft} onclick={() => mapApi.tools.cancel()}><iconify-icon icon="mdi:close"></iconify-icon>Clear</button>
    <div class="bar-fill"></div>
    <button class="theme-control" type="button" use:squares={{min: 4}} disabled={!finished} onclick={keep}><iconify-icon icon="mdi:content-save-outline"></iconify-icon>Keep drawing</button>
  </div>

  <div class="panel-scroll">
    {#if draft?.kind === "line" && coords.length > 1}
      <ul class="list">
        {#each coords.slice(1) as _, index (index)}
          <li class="list-row"><span class="name">Point {index + 1} to {index + 2}</span><span class="meta">{formatDistance(distances[index + 1] - distances[index], units)}</span><span class="meta total">{formatDistance(distances[index + 1], units)}</span></li>
        {/each}
      </ul>
    {:else}
      <p class="empty-hint">Click the map to place the first point, then the next ones. Double-click or press Enter to finish; Backspace removes the last point; Escape clears. Switch between distance and area above.</p>
    {/if}
  </div>
</section>

<style>
  li.list-row { cursor: default; display: flex; }
  .big { font-size: var(--font-size-normal); color: var(--text); }
  .total { min-width: calc(2 * var(--toolbar-height)); text-align: right; color: var(--text); }
</style>
