<!--
  LayersPanel: the base map (streets or satellite), the optional layers, units, and where you are. Layers are part of the project.
-->
<script>
  import {app, commit} from "../lib/state.svelte.js";
  import {locate} from "../lib/location.js";
  import {mapApi} from "../lib/map-api.js";
  import {squares} from "../aviary/bar/squares.js";

  const OVERLAYS = [
    {key: "hillshade", label: "Terrain shading", hint: "Shows hills and valleys"},
    {key: "terrain", label: "3D terrain", hint: "Tilt the map with Ctrl-drag"},
    {key: "buildings", label: "3D buildings", hint: "From zoom 14"},
    {key: "transit", label: "Transit", hint: "Rail, subway, tram, stops"},
    {key: "trails", label: "Trails and paths", hint: "From zoom 11"},
    {key: "globe", label: "Globe", hint: "The world as a sphere"},
  ];
  const BUILDINGS_PITCH = 50;  // 3D buildings need a tilted view to read as 3D

  const layers = $derived(app.project.layers);
  const base = $derived(layers.base);
  const units = $derived(app.project.units);

  /** Command. Turns an optional layer on or off (an undo step). */
  function toggle(key) {
    commit(project => { project.layers[key] = !project.layers[key]; });
    if (key === "buildings" && layers.buildings && app.view.pitch < BUILDINGS_PITCH / 2) mapApi.map?.easeTo({pitch: BUILDINGS_PITCH});  // turning on: tilt so the height shows
  }
</script>

<section class="panel" aria-label="Layers">
  <div class="theme-toolbar" aria-label="Base map">
    <button class="theme-control theme-tab grow" class:active={base === "streets"} type="button" aria-pressed={base === "streets"} onclick={() => commit(project => { project.layers.base = "streets"; })}><iconify-icon icon="mdi:map-outline"></iconify-icon>Streets</button>
    <button class="theme-control theme-tab grow" class:active={base === "satellite"} type="button" aria-pressed={base === "satellite"} onclick={() => commit(project => { project.layers.base = "satellite"; })}><iconify-icon icon="mdi:satellite-variant"></iconify-icon>Satellite</button>
  </div>
  <div class="theme-toolbar" aria-label="Units">
    <button class="theme-control theme-tab grow" class:active={units === "metric"} type="button" aria-pressed={units === "metric"} onclick={() => commit(project => { project.units = "metric"; })}>Metric (km, m)</button>
    <button class="theme-control theme-tab grow" class:active={units === "imperial"} type="button" aria-pressed={units === "imperial"} onclick={() => commit(project => { project.units = "imperial"; })}>Imperial (mi, ft)</button>
  </div>
  <div class="theme-toolbar" aria-label="Layers heading"><span class="bar-label">Layers</span></div>
  <div class="panel-scroll">
    <ul class="list">
      {#each OVERLAYS as overlay (overlay.key)}
        <li><button class="list-row" type="button" role="switch" aria-checked={layers[overlay.key]} onclick={() => toggle(overlay.key)}>
          <iconify-icon icon={layers[overlay.key] ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"} class:on={layers[overlay.key]}></iconify-icon>
          <span class="name">{overlay.label}</span><span class="meta">{overlay.hint}</span>
        </button></li>
      {/each}
    </ul>
    <div class="theme-toolbar" aria-label="Location heading"><span class="bar-label">Your location</span></div>
    <div class="theme-toolbar" aria-label="Location bar">
      <button class="theme-control" type="button" use:squares={{min: 4}} onclick={locate}><iconify-icon icon="mdi:crosshairs-gps"></iconify-icon>Find me</button>
      <span class="bar-text">{window.isSecureContext ? "Asks the browser for permission" : "Needs https (this address is http)"}</span>
    </div>
    <p class="empty-hint">Satellite pictures come from Esri; map data from OpenStreetMap. Terrain shading and 3D terrain use open elevation tiles.</p>
  </div>
</section>

<style>
  .list-row iconify-icon.on { color: var(--accent); }
</style>
