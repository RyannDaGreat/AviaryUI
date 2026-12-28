<!--
  MapView: the MapLibre map. It sits over a slot element in the page layout (the page's split panes never contain the canvas:
  re-laying out a pane must not rebuild WebGL) and follows that slot's rectangle. It keeps the map in step with the app state:
  style and layers, the drawings, routes, handles, the drawing in progress, pins, the popup, the view.
-->
<script>
  import {onMount, untrack} from "svelte";
  import maplibregl from "maplibre-gl";
  import {app} from "../lib/state.svelte.js";
  import {buildStyle, readTheme, restyle, terrainSetting, TILES_URL, SATELLITE_URL} from "../lib/style.js";
  import {TERRARIUM_URL} from "../lib/elevation.js";
  import {itemsCollection, routesCollection, handlesCollection, draftCollection, pinsCollection, applyFeaturePreview, applyRoutePreview, pointFeature, polygonFeature, collection} from "../lib/geojson.js";
  import {MapTools} from "../lib/interaction.js";
  import {mapApi} from "../lib/map-api.js";
  import {popupContent, hasPopup} from "../lib/popup.js";
  import {circle as turfCircle} from "@turf/turf";

  let {slot} = $props();
  let frame = $state(), element = $state();
  let ready = $state(false);
  let failure = $state("");
  let map, tools, appliedStyle, popup;

  const TILE_SOURCES = ["tiles", "satellite", "dem", "terrain"];
  const MAX_PITCH_DEGREES = 180;  // MapLibre 5.x refuses a maxPitch above 180 (its maxPitchThreshold)
  const POPUP_OFFSET_PX = 16;  // clears the pin
  const ACCURACY_STEPS = 48;  // sides of the circle that shows how exact a location fix is

  /** Command. Puts the map frame exactly over the slot (inside its parent), one line in from the divider so the divider stays visible. */
  function place() {
    if (!frame || !slot) return;
    const parent = frame.parentElement.getBoundingClientRect();
    const box = slot.getBoundingClientRect();
    Object.assign(frame.style, {
      left: `calc(${box.left - parent.left}px + var(--line-width))`, top: `${box.top - parent.top}px`,
      width: `calc(${box.width}px - var(--line-width))`, height: `${box.height}px`,
    });
    map?.resize();
  }

  $effect(() => {
    if (!frame || !slot) return;
    const observer = new ResizeObserver(place);
    observer.observe(slot);
    observer.observe(frame.parentElement);
    place();
    return () => observer.disconnect();
  });

  /** Command. Reports a tile or service problem in plain words (the status bar and the notice over the map show it). */
  function reportMapError(event) {
    const source = event.sourceId;
    const message = event.error?.message ?? String(event.error);
    console.warn("Map error:", source ?? "", message);
    if (TILE_SOURCES.includes(source) || /Failed to fetch|NetworkError|Load failed|AJAXError/.test(message)) {
      app.tileProblem = source === "satellite" ? "Satellite pictures cannot be loaded." : source === "dem" || source === "terrain" ? "Terrain data cannot be loaded." : "Map tiles cannot be loaded.";
    }
  }

  onMount(() => {
    const view = app.project.view;
    try {
      map = new maplibregl.Map({
        container: element, style: buildStyle(readTheme(), app.project.layers), center: view.center, zoom: view.zoom, bearing: view.bearing, pitch: view.pitch,
        attributionControl: false, canvasContextAttributes: {antialias: true, preserveDrawingBuffer: true},  // the drawing buffer is kept so the map can be saved as a PNG
        maxPitch: MAX_PITCH_DEGREES, renderWorldCopies: true, fadeDuration: 0,
      });
    } catch (error) {
      failure = `This browser cannot draw the map (${error.message}). WebGL must be on.`;
      console.error(error);
      return;
    }
    appliedStyle = buildStyle(readTheme(), app.project.layers);
    mapApi.map = map;
    if (new URLSearchParams(location.search).has("test")) Object.assign(window, {__map: map, __app: app});  // lets the browser checks (agents/.scratchpad/maps) read the map and the state
    map.on("load", () => { ready = true; });
    map.on("error", reportMapError);
    map.on("data", event => { if (event.dataType === "source" && event.tile && TILE_SOURCES.includes(event.sourceId)) app.tileProblem = ""; });  // only a real map tile counts: the drawing layers also load "tiles"
    map.on("move", () => { app.view = {center: map.getCenter().toArray(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch()}; });
    tools = new MapTools(map);
    mapApi.tools = tools;
    const onOnline = () => retryTiles();
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
      tools.destroy();
      map.remove();
      mapApi.map = mapApi.tools = null;
    };
  });

  /** Command. Asks the tile sources to load again (after the connection came back or the user pressed Retry). */
  export function retryTiles() {
    if (!map) return;
    map.getSource("tiles")?.setUrl(TILES_URL);
    map.getSource("satellite")?.setTiles([SATELLITE_URL]);
    map.getSource("dem")?.setTiles([TERRARIUM_URL]);
    map.getSource("terrain")?.setTiles([TERRARIUM_URL]);
  }

  // Style: colours follow the family and mode; optional layers follow the project.
  $effect(() => {
    void [app.family, app.theme];
    const layers = app.project.layers;
    if (!ready) return;
    const next = buildStyle(readTheme(), layers);
    restyle(map, appliedStyle, next);
    appliedStyle = next;
    const projection = layers.globe ? "globe" : "mercator";
    if (map.getProjection()?.type !== projection) map.setProjection({type: projection});  // set before the terrain: a projection change with terrain on leaves the map blank
    if (Boolean(map.getTerrain()) !== Boolean(layers.terrain)) map.setTerrain(layers.terrain ? terrainSetting() : null);
  });

  // Data for the overlay layers.
  $effect(() => {
    if (!ready) return;
    const features = applyFeaturePreview(app.project.features, app.preview);
    map.getSource("items").setData(itemsCollection(features, app.selection));
  });
  $effect(() => {
    if (!ready) return;
    map.getSource("routes").setData(routesCollection(app.project.routes, app.selection, app.routeState));
  });
  $effect(() => {
    if (!ready) return;
    const features = applyFeaturePreview(app.project.features, app.preview), routes = applyRoutePreview(app.project.routes, app.preview);
    map.getSource("handles").setData(handlesCollection(features, routes, app.selection));
  });
  $effect(() => {
    if (!ready) return;
    map.getSource("draft").setData(draftCollection(app.draft, app.project.units));
  });
  $effect(() => {
    if (!ready) return;
    map.getSource("pins").setData(pinsCollection(app.pin, app.profile, app.hoverDistance));
  });
  $effect(() => {
    if (!ready) return;
    const fix = app.location;
    const features = fix ? [pointFeature(fix.position, {}), polygonFeature(turfCircle(fix.position, fix.accuracy, {steps: ACCURACY_STEPS, units: "meters"}).geometry.coordinates[0].slice(0, -1), {})] : [];
    map.getSource("location").setData(collection(features));
  });

  // The active tool.
  $effect(() => {
    const mode = app.mode;
    if (ready) untrack(() => tools.setMode(mode));
  });

  // A popup for the selected place with a picture or a note.
  $effect(() => {
    popup?.remove();
    popup = null;
    if (!ready) return;
    const selection = app.selection;
    const feature = selection?.kind === "feature" && app.project.features.find(({id}) => id === selection.id);
    if (!feature || !hasPopup(feature)) return;
    popup = new maplibregl.Popup({closeButton: false, closeOnClick: false, offset: POPUP_OFFSET_PX, maxWidth: "none"})
      .setLngLat(feature.coords[0]).setDOMContent(popupContent(feature, app.project.photos)).addTo(map);
    return () => { popup?.remove(); popup = null; };
  });
</script>

<div class="map-frame" bind:this={frame}>
  <div class="map-canvas" bind:this={element} role="application" aria-label="Map"></div>
  {#if failure}<div class="notice" role="alert"><iconify-icon icon="mdi:alert-circle-outline"></iconify-icon><p>{failure}</p></div>{/if}
  {#if app.tileProblem && !failure}
    <div class="notice" role="alert">
      <iconify-icon icon="mdi:cloud-off-outline"></iconify-icon>
      <p><strong>{app.tileProblem}</strong> The map service is not reachable. Your drawings, routes and bookmarks still work, and you can save them.</p>
      <button class="theme-control notice-button" type="button" onclick={retryTiles}><iconify-icon icon="mdi:refresh"></iconify-icon>Retry</button>
    </div>
  {/if}
</div>

<style>
  .map-frame { position: absolute; }
  .map-canvas { position: absolute; inset: var(--zero); background: var(--canvas); }
  .notice { position: absolute; left: var(--space-large); top: var(--space-large); width: var(--notice-width); max-width: calc(var(--full) - 2 * var(--space-large)); display: grid; grid-template-columns: auto 1fr; gap: var(--space-small) var(--space-medium); align-items: start;
    padding: var(--space-medium); background: var(--panel); border: var(--line-width) solid var(--strong-line); color: var(--text); z-index: var(--sticky-layer); }
  .notice p { margin: var(--zero); line-height: 1.45; }
  .notice iconify-icon { color: var(--color-error); transform: scale(var(--button-icon-scale)); margin-top: var(--space-small); }
  .notice-button { grid-column: 2; justify-self: start; height: var(--toolbar-height); }
</style>
