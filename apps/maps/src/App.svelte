<!--
  Penguin Maps. The page: app bar, a split of the side panels and the map pane, the shortcut bar, and the dialogs.
  The map canvas (MapView) is not inside the split: it follows the map slot's rectangle, so moving a divider never rebuilds the map.
-->
<script>
  import {onMount, untrack} from "svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {createRegistry} from "./aviary/javascript/commands.js";
  import TopBar from "./components/TopBar.svelte";
  import ToolBar from "./components/ToolBar.svelte";
  import StatusBar from "./components/StatusBar.svelte";
  import MapView from "./components/MapView.svelte";
  import SearchPanel from "./components/SearchPanel.svelte";
  import RoutePanel from "./components/RoutePanel.svelte";
  import ItemsPanel from "./components/ItemsPanel.svelte";
  import MeasurePanel from "./components/MeasurePanel.svelte";
  import LayersPanel from "./components/LayersPanel.svelte";
  import PlacesPanel from "./components/PlacesPanel.svelte";
  import ElevationChart from "./components/ElevationChart.svelte";
  import HelpDialog from "./components/HelpDialog.svelte";
  import {app, commit, undo, redo, savePreferences, TABS} from "./lib/state.svelte.js";
  import {mapApi, resetNorth, currentView} from "./lib/map-api.js";
  import {addBookmark, deleteSelection, duplicateSelection, say, storeRouteResult} from "./lib/actions.js";
  import {fetchRoute} from "./lib/routing.js";
  import {profileFor} from "./lib/elevation.js";
  import {locate} from "./lib/location.js";
  import {newProject, openProject, saveProject, importFiles, exportPng, printMap, showError} from "./lib/project-files.js";
  import {openDemo} from "./lib/demo-loader.js";
  import {demos} from "./demos/index.js";

  const SIDE_PANEL_MIN_PX = 390;  // ten squares at the default unit: the widest bar in a panel fits
  const SIDE_PANEL_SHARE = 0.27;  // the side panel's first width, as a share of the window
  const CHART_SHARE = 0.7;  // the map's share of the map pane while a profile shows
  const TAB_INFO = {
    search: {icon: "mdi:magnify", label: "Search", key: "1"}, route: {icon: "mdi:directions", label: "Directions", key: "2"}, items: {icon: "mdi:shape-outline", label: "Items", key: "3"},
    measure: {icon: "mdi:ruler", label: "Measure", key: "4"}, layers: {icon: "mdi:layers-outline", label: "Layers", key: "5"}, places: {icon: "mdi:bookmark-multiple-outline", label: "Bookmarks", key: "6"},
  };
  const PANELS = {search: SearchPanel, route: RoutePanel, items: ItemsPanel, measure: MeasurePanel, layers: LayersPanel, places: PlacesPanel};
  const params = new URLSearchParams(location.search);

  let slot = $state();
  let paletteOpen = $state(params.get("palette") === "1");
  let sideSplits = $state([Math.max(SIDE_PANEL_SHARE, SIDE_PANEL_MIN_PX / innerWidth)]);  // never first drawn narrower than its widest bar
  let chartSplits = $state([CHART_SHARE]);
  let help = $state(), searchPanel = $state();

  // ---- Theme ------------------------------------------------------------------------------------------------------
  $effect.pre(() => {
    document.documentElement.dataset.family = app.family;
    document.documentElement.dataset.theme = app.theme;
    savePreferences();
  });
  $effect(() => { document.title = `${app.project.name || "Untitled map"} - Penguin Maps`; });

  // ---- Routes are fetched when they have two or more points and no result ------------------------------------------
  const lastGeometry = new Map();  // route id -> its last computed geometry, shown dashed while a new one is fetched
  $effect(() => {
    for (const route of app.project.routes) {
      if (route.result) lastGeometry.set(route.id, route.result.geometry);
      if (route.result || route.waypoints.length < 2 || app.routeState[route.id]) continue;
      untrack(() => fetchFor(route));
    }
  });

  /** Command. Fetches one route and stores the result (or the failure in plain words). */
  async function fetchFor(route) {
    const {id, profile, waypoints} = route;
    app.routeState = {...app.routeState, [id]: {status: "loading", geometry: lastGeometry.get(id)}};
    let next;
    try {
      storeRouteResult(id, waypoints, await fetchRoute(profile, waypoints));
      next = null;
    } catch (error) {
      console.warn("Route failed:", error);
      next = {status: "error", message: error.message};
    }
    const {[id]: _done, ...rest} = app.routeState;
    app.routeState = next ? {...rest, [id]: next} : rest;
  }

  // ---- The elevation profile of the selected route or line ---------------------------------------------------------
  const profileTarget = $derived.by(() => {
    const {selection, project} = app;
    if (selection?.kind === "route") {
      const route = project.routes.find(({id}) => id === selection.id);
      return route?.result ? {key: route.id, title: route.name, coords: route.result.geometry, ele: null} : null;
    }
    if (selection?.kind === "feature") {
      const feature = project.features.find(({id}) => id === selection.id);
      return feature?.kind === "line" ? {key: feature.id, title: feature.name || "Line", coords: feature.coords, ele: feature.ele ?? null} : null;
    }
    return null;
  });
  const profileCoords = $derived(profileTarget?.coords ?? null);
  const profileEle = $derived(profileTarget?.ele ?? null);
  const profileTitle = $derived(profileTarget?.title ?? "");
  let profileKey = null, profileRequest = null;

  $effect(() => {
    const coords = profileCoords, ele = profileEle, title = profileTitle;
    const key = untrack(() => profileTarget?.key ?? null);
    if (key !== profileKey) { profileKey = key; app.profileClosed = false; }
    profileRequest?.abort();
    app.hoverDistance = null;
    if (!coords || untrack(() => app.profileClosed)) { app.profile = null; return; }
    profileRequest = new AbortController();
    const request = profileRequest;
    profileFor(coords, ele, request.signal).then(profile => { if (!request.signal.aborted) app.profile = {...profile, title}; }).catch(error => {
      if (error.name === "AbortError") return;
      app.profile = null;
      say(`No elevation profile: ${error.message}`);
      console.warn("Profile failed:", error);
    });
  });

  // ---- Commands: one list feeds the keyboard, the palette, the shortcut bar ----------------------------------------
  const commands = createRegistry();
  const context = $derived({mode: app.mode, selected: Boolean(app.selection), drafting: Boolean(app.draft && !app.draft.done), draft: Boolean(app.draft)});

  /** Command. Chooses the map tool and opens the side tab that belongs to it. */
  function setMode(mode) {
    mapApi.tools?.cancel();
    app.mode = mode;
    if (mode !== "select" && mode !== "route") app.selection = null;  // a drawing tool starts clean: no handles of an old selection in the way (the route tool extends the selected route)
    if (mode === "route") app.tab = "route";
    if (mode === "measure" || mode === "area") app.tab = "measure";
  }

  /** Command. Escape peels off one thing at a time: the drawing in progress, the tool, the selection, the pin. */
  function escape() {
    if (mapApi.tools?.cancel()) return;
    if (app.mode !== "select") { app.mode = "select"; return; }
    if (app.selection) { app.selection = null; return; }
    app.pin = null;
  }

  /** Command. Flips a layer of the project. */
  const toggleLayer = key => commit(project => { project.layers[key] = !project.layers[key]; });
  const layerOn = key => () => app.project.layers[key];
  const TOOL_COMMANDS = [["select", "Select", "mdi:cursor-default-outline", "V", "Select"], ["point", "Place a point", "mdi:map-marker-plus-outline", "P", "Place"], ["label", "Place a label", "mdi:format-text", "T", "Label"],
    ["line", "Draw a line", "mdi:vector-polyline-plus", "L", "Line"], ["polygon", "Draw an area", "mdi:vector-polygon", "G", "Area"], ["route", "Add route points", "mdi:directions", "R", "Route"], ["measure", "Measure a distance", "mdi:ruler", "M", "Measure"]];

  commands.register(
    ...TOOL_COMMANDS.map(([mode, label, icon, key, hint]) => ({id: `tool-${mode}`, label, group: "Tools", icon, keys: [key], hint, state: () => app.mode === mode, run: () => setMode(mode)})),
    {id: "tool-area", label: "Measure an area", group: "Tools", icon: "mdi:ruler-square", keys: ["Shift", "M"], hint: false, state: () => app.mode === "area", run: () => setMode("area")},
    {id: "finish", label: "Finish drawing", group: "Drawing", icon: "mdi:check", keys: ["Enter"], when: c => c.drafting, hint: "Finish", run: () => mapApi.tools.finish()},
    {id: "remove-point", label: "Remove last point", group: "Drawing", icon: "mdi:backspace-outline", keys: ["Backspace"], when: c => c.drafting, hint: "Remove point", run: () => mapApi.tools.removeLastVertex()},
    {id: "escape", label: "Cancel or deselect", group: "Drawing", icon: "mdi:close", keys: ["Escape"], hint: c => c.draft ? "Cancel" : false, run: escape},
    {id: "delete", label: "Delete selected", group: "Edit", icon: "mdi:trash-can-outline", keys: ["Delete"], aliases: [["Backspace"]], when: c => c.selected && !c.drafting, hint: "Delete", run: () => deleteSelection()},
    {id: "duplicate", label: "Duplicate selected", group: "Edit", icon: "mdi:content-copy", keys: ["Mod", "D"], when: c => c.selected, hint: false, run: () => duplicateSelection()},
    {id: "undo", label: "Undo", group: "Edit", icon: "mdi:undo", keys: ["Mod", "Z"], enabled: () => app.canUndo, run: undo},
    {id: "redo", label: "Redo", group: "Edit", icon: "mdi:redo", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], enabled: () => app.canRedo, hint: false, run: redo},
    {id: "search", label: "Search places", group: "Map", icon: "mdi:magnify", keys: ["/"], hint: "Search", run: () => { app.tab = "search"; setTimeout(() => searchPanel?.focusInput(), 0); }},
    {id: "bookmark", label: "Bookmark this view", group: "Map", icon: "mdi:bookmark-plus-outline", keys: ["B"], hint: false, run: () => addBookmark(currentView())},
    {id: "north", label: "North up", group: "Map", icon: "mdi:compass-outline", keys: ["N"], hint: false, run: resetNorth},
    {id: "locate", label: "Find me", group: "Map", icon: "mdi:crosshairs-gps", keys: ["Y"], hint: false, run: locate},
    ...Object.entries(TAB_INFO).map(([tab, info]) => ({id: `tab-${tab}`, label: `Open ${info.label}`, group: "Panels", icon: info.icon, keys: [info.key], hint: false, run: () => { app.tab = tab; }})),
    {id: "satellite", label: "Satellite pictures", group: "Layers", icon: "mdi:satellite-variant", keys: ["S"], hint: false, state: () => app.project.layers.base === "satellite", run: () => commit(project => { project.layers.base = project.layers.base === "satellite" ? "streets" : "satellite"; })},
    ...[["hillshade", "Terrain shading", "H"], ["terrain", "3D terrain", null], ["buildings", "3D buildings", null], ["transit", "Transit", null], ["trails", "Trails and paths", null], ["globe", "Globe", null]]
      .map(([key, label, shortcut]) => ({id: `layer-${key}`, label, group: "Layers", icon: "mdi:layers-outline", ...(shortcut ? {keys: [shortcut]} : {}), hint: false, state: layerOn(key), run: () => toggleLayer(key)})),
    {id: "new", label: "New map", group: "File", icon: "mdi:file-plus-outline", run: newProject},
    {id: "open", label: "Open map", group: "File", icon: "mdi:folder-open-outline", keys: ["Mod", "O"], hint: false, run: openProject},
    {id: "save", label: "Save map", group: "File", icon: "mdi:content-save-outline", keys: ["Mod", "S"], hint: "Save", run: () => saveProject(false)},
    {id: "import", label: "Import GPX, KML, GeoJSON", group: "File", icon: "mdi:file-import-outline", keys: ["Mod", "I"], hint: false, run: importFiles},
    {id: "png", label: "Save a picture (PNG)", group: "File", icon: "mdi:image-outline", keys: ["Mod", "E"], hint: false, run: exportPng},
    {id: "print", label: "Print the map", group: "File", icon: "mdi:printer-outline", keys: ["Mod", "P"], hint: false, run: printMap},
    {id: "theme", label: "Light or dark", group: "View", icon: "mdi:theme-light-dark", keys: ["Mod", "Shift", "L"], hint: false, state: () => app.theme === "dark" ? "Dark" : "Light", run: () => { app.theme = app.theme === "dark" ? "light" : "dark"; }},
    {id: "help", label: "Help and credits", group: "View", icon: "mdi:help-circle-outline", keys: ["?"], hint: false, run: () => help.open()},
    {id: "pan", label: "Pan", keys: ["Drag"], native: true},
    {id: "zoom", label: "Zoom", keys: ["Wheel"], native: true},
    {id: "tilt", label: "Tilt and turn", keys: ["Ctrl", "Drag"], native: true},
    ...demos.map(demo => ({id: `demo-${demo.id}`, label: demo.name, group: "Demos", icon: demo.icon, palette: true, run: () => openDemo(demo.id)})),
  );

  onMount(() => {
    const stop = commands.listen(() => context);
    const warn = event => { if (app.dirty) { event.preventDefault(); } };  // the browser asks before leaving with unsaved changes
    window.addEventListener("beforeunload", warn);
    const tab = params.get("view");
    const showTab = () => { if (TABS.includes(tab)) app.tab = tab; };  // the address wins over the tab a demo opens on
    showTab();
    if (params.get("demo")) openDemo(params.get("demo")).then(showTab, error => showError("Cannot open the demo", error));  // a stale link with an unknown demo id says so
    if (params.get("help") === "1") setTimeout(() => help.open(), 0);
    return () => { stop(); window.removeEventListener("beforeunload", warn); };
  });
</script>

<TopBar onpalette={() => { paletteOpen = true; }} onhelp={() => help.open()} />
<div class="body">
  <SplitPane orientation="horizontal" bind:splits={sideSplits} minPanePx={SIDE_PANEL_MIN_PX}>
    {#snippet children(pane)}
      {#if pane === 0}
        {@const Panel = PANELS[app.tab]}
        <div class="side" aria-label="Side panel">
          <div class="theme-toolbar" role="tablist" aria-label="Panels">
            {#each TABS as tab (tab)}
              <button class="icon-button theme-control theme-tab" class:active={app.tab === tab} type="button" role="tab" aria-selected={app.tab === tab} aria-label={`${TAB_INFO[tab].label} (${TAB_INFO[tab].key})`} onclick={() => { app.tab = tab; }}><iconify-icon icon={TAB_INFO[tab].icon}></iconify-icon></button>
            {/each}
            <div class="bar-fill"></div>
          </div>
          <div class="side-panel" hidden={app.tab !== "search"}><SearchPanel bind:this={searchPanel} /></div>  <!-- stays mounted: the query and results survive a tab change -->
          {#if app.tab !== "search"}<div class="side-panel"><Panel /></div>{/if}
        </div>
      {:else}
        <section class="map-pane" aria-label="Map pane">
          <ToolBar onmode={setMode} />
          <div class="stage">
            {#if app.profile}
              <SplitPane orientation="vertical" bind:splits={chartSplits}>
                {#snippet children(part)}
                  {#if part === 0}<div class="slot" bind:this={slot}></div>{:else}<ElevationChart />{/if}
                {/snippet}
              </SplitPane>
            {:else}
              <div class="slot" bind:this={slot}></div>
            {/if}
          </div>
          <StatusBar oncredits={() => help.open()} />
        </section>
      {/if}
    {/snippet}
  </SplitPane>
  <MapView {slot} />
</div>
<ShortcutBar {commands} {context} />
<CommandPalette {commands} {context} bind:open={paletteOpen} />
<HelpDialog bind:this={help} {commands} />
<Ask />

<style>
  .body { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }  /* shares the app bar's bottom line */
  .side { display: flex; flex-direction: column; height: var(--full); background: var(--panel); }
  .side-panel { flex: 1; min-height: var(--zero); }
  .map-pane { display: flex; flex-direction: column; height: var(--full); background: var(--panel); }
  .stage { flex: 1; min-height: var(--zero); position: relative; }
  .slot { position: absolute; inset: var(--zero); }
</style>
