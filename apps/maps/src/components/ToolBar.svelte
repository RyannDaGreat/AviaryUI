<!--
  ToolBar: the tools above the map. Left: select, place, label, line, area, route, measure distance, measure area.
  Right: finish and cancel the drawing in progress, find me, turn north, bookmark, zoom.
-->
<script>
  import {app} from "../lib/state.svelte.js";
  import {mapApi, resetNorth, currentView} from "../lib/map-api.js";
  import {addBookmark} from "../lib/actions.js";
  import {locate} from "../lib/location.js";

  let {onmode} = $props();

  const TOOLS = [
    {mode: "select", icon: "mdi:cursor-default-outline", label: "Select (V)"},
    {mode: "point", icon: "mdi:map-marker-plus-outline", label: "Place (P)"},
    {mode: "label", icon: "mdi:format-text", label: "Label (T)"},
    {mode: "line", icon: "mdi:vector-polyline-plus", label: "Line (L)"},
    {mode: "polygon", icon: "mdi:vector-polygon", label: "Area (G)"},
    {mode: "route", icon: "mdi:directions", label: "Route (R)"},
    {mode: "measure", icon: "mdi:ruler", label: "Measure (M)"},
    {mode: "area", icon: "mdi:ruler-square", label: "Measure area (Shift M)"},
  ];

  const drafting = $derived(Boolean(app.draft && !app.draft.done));
</script>

<div class="theme-toolbar" aria-label="Map tools">
  {#each TOOLS as tool (tool.mode)}
    <button class="icon-button theme-control" class:active={app.mode === tool.mode} type="button" aria-label={tool.label} aria-pressed={app.mode === tool.mode} onclick={() => onmode(tool.mode)}><iconify-icon icon={tool.icon}></iconify-icon></button>
  {/each}
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="Finish (Enter)" disabled={!drafting} onclick={() => mapApi.tools.finish()}><iconify-icon icon="mdi:check"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Cancel (Esc)" disabled={!app.draft} onclick={() => mapApi.tools.cancel()}><iconify-icon icon="mdi:close"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Find me (Y)" onclick={locate}><iconify-icon icon="mdi:crosshairs-gps"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="North up (N)" onclick={resetNorth}><iconify-icon icon="mdi:compass-outline" style:transform={`rotate(${-app.view.bearing}deg) scale(var(--button-icon-scale))`}></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Bookmark (B)" onclick={() => addBookmark(currentView())}><iconify-icon icon="mdi:bookmark-plus-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Zoom out" onclick={() => mapApi.map?.zoomOut()}><iconify-icon icon="mdi:minus"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Zoom in" onclick={() => mapApi.map?.zoomIn()}><iconify-icon icon="mdi:plus"></iconify-icon></button>
</div>
