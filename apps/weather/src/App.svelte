<!--
  Penguin Weather. The layout is the weather itself: the sky fills the window, with two small clusters of controls docked
  in the top corners and a plate with the conditions docked in the bottom-left corner of the sky. Under the sky, a row of
  tiles with the other readings, then the forecast dock (hours, 14 days, sun and moon, table). Drag the line between the
  sky and the dock, or use the dock's arrows, to give either more room. Hovering the hourly charts moves the sky to that hour.
-->
<script>
  import {onMount} from "svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import {createRegistry} from "./aviary/javascript/commands.js";
  import SkyScene from "./components/SkyScene.svelte";
  import NowPlate from "./components/NowPlate.svelte";
  import StatStrip from "./components/StatStrip.svelte";
  import Dock from "./components/Dock.svelte";
  import PlaceSearch from "./components/PlaceSearch.svelte";
  import UnitsDialog from "./components/UnitsDialog.svelte";
  import PlacesDialog from "./components/PlacesDialog.svelte";
  import {app, FAMILIES, TABS, DOCK_SIZES, setTab, setDock, shiftWindow, windowToNow, saveSettings, edit, undo, redo, openPlace, openDemo, refresh, locate, startUp, applyUrlParams,
    toggleSaved, isSaved, exportJson, exportCsv, importFile, pruneCache, setStatus} from "./lib/store.svelte.js";
  import {UNIT_PRESETS} from "./lib/units.js";
  import {DEMOS} from "./demos/index.js";
  import {rowAt, sceneProps} from "./lib/scene.js";
  import {aboutText} from "./lib/forecast.js";
  import {ask} from "./aviary/javascript/ask.svelte.js";

  const HERO_COMPACT_SQUARES = 9;  // a sky shorter than this (nine squares: the top bar, the plate and the tile row) drops the plate and the tile row
  const SPLIT_HALF = 0.5;  // the dock's default share of the window
  const TITLE_SQUARES = 13;  // the left cluster (hub, title, search, locate, places) is 13 squares wide; narrower than that the title goes
  const LABELS_SQUARES = 18;  // the right cluster is 18 squares wide with its labels; narrower than that its menu buttons show their icons alone

  const commands = createRegistry();
  let paletteOpen = $state(false);
  let unitsDialog, placesDialog, searchInput = $state();
  let splits = $state([SPLIT_HALF]);
  let mainHeight = $state(0), heroHeight = $state(0), clustersHeight = $state(0), clustersWidth = $state(0), unit = $state(40);

  const row = $derived(app.model ? rowAt(app.model, app.cursor) : null);
  const scene = $derived(row ? sceneProps(row, app.model.place, app.model.utcOffsetMs) : null);
  const saved = $derived(app.model?.place ? isSaved(app.model.place) : false);
  const noTitle = $derived(clustersWidth < TITLE_SQUARES * unit);
  const iconOnly = $derived(clustersWidth < LABELS_SQUARES * unit);
  const compactHero = $derived(heroHeight < HERO_COMPACT_SQUARES * unit);
  const unitsPreset = $derived(Object.entries(UNIT_PRESETS).find(([, preset]) => Object.entries(preset.units).every(([key, value]) => app.units[key] === value))?.[0] ?? "custom");

  $effect(() => { Object.assign(document.documentElement.dataset, {theme: app.theme, family: app.family}); });

  /**
   * Pure function. The split fraction that gives the dock its size, with the dock a whole number of squares.
   *
   * @param {"peek"|"half"|"full"} size - peek: the tab bar alone; half: half the window; full: all but the top clusters
   * @param {number} height - Window height in px
   * @param {number} square - One square in px
   * @param {number} top - Height the sky keeps in "full", in px
   * @returns {number} Fraction of the height where the sky ends
   *
   * @example splitFor("peek", 800, 40, 40) // 0.95
   * @example splitFor("half", 800, 40, 40) // 0.5
   * @example splitFor("full", 800, 40, 80) // 0.125
   */
  function splitFor(size, height, square, top) {
    if (!height) return SPLIT_HALF;
    // Full: half a square extra, because the dock snaps to the nearest whole square and the sky must never end above the clusters.
    return {peek: 1 - square / height, half: SPLIT_HALF, full: (top + square / 2) / height}[size];
  }
  $effect(() => { splits = [splitFor(app.dock, mainHeight, unit, Math.max(unit, Math.ceil(clustersHeight / unit) * unit))]; });

  /** Command. The cluster bar's menu choice for a file action. */
  function fileAction(action) {
    if (action === "open") importFile();
    else if (action === "json") exportJson();
    else exportCsv(action === "csv-hourly" ? "hourly" : "daily");
  }

  /** Command. A choice in the Units menu: a preset, or the dialog for custom units. */
  function unitsChoice(id) {
    if (id === "custom") unitsDialog.open();
    else edit(() => { app.units = {...UNIT_PRESETS[id].units}; });
  }

  /** Command. Shows where the shown forecast comes from. */
  function about() {
    ask("About this forecast", aboutText(app.model), [{value: "ok", label: "OK"}]);
  }

  /** Command. Switches light and dark mode. */
  function toggleTheme() {
    app.theme = app.theme === "dark" ? "light" : "dark";
    saveSettings();
  }

  /** Command. Picks the colour family. */
  function pickFamily(family) {
    app.family = family;
    saveSettings();
  }

  /** Command. Moves the dock to the next size, wrapping from full back to peek. */
  function cycleDock() {
    setDock(DOCK_SIZES[(DOCK_SIZES.indexOf(app.dock) + 1) % DOCK_SIZES.length]);
  }

  /** Command. ?dialog=units|places|palette|about opens that dialog at start, so a link (or a check) can show it. */
  function openDialogFromUrl() {
    const name = new URLSearchParams(location.search).get("dialog");
    if (!name) return;
    const openers = {units: () => unitsDialog.open(), places: () => placesDialog.open(), palette: () => { paletteOpen = true; }, about};
    if (!openers[name]) throw new Error(`?dialog=${name} is not one of ${Object.keys(openers).join(", ")}`);
    openers[name]();
  }

  const hasModel = () => Boolean(app.model);
  onMount(() => {
    unit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--toolbar-height"));
    const tabKeys = TABS.map((tab, index) => ({id: `tab-${tab.id}`, label: `Show ${tab.label}`, group: "View", icon: tab.icon, keys: [String(index + 1)], run: () => setTab(tab.id)}));
    const demoRows = DEMOS.map(demo => ({id: `demo-${demo.id}`, label: demo.title, group: "Demo", icon: "mdi:weather-hurricane", hint: false, run: () => openDemo(demo.id)}));
    const stop = [
      commands.register(
        {id: "locate", label: "Use my location", group: "Place", icon: "mdi:crosshairs-gps", keys: ["L"], run: locate},
        {id: "search", label: "Search a city", group: "Place", icon: "mdi:magnify", keys: ["/"], run: () => searchInput.focus()},
        {id: "save-place", label: "Save or remove this place", group: "Place", icon: "mdi:star-outline", keys: ["P"], enabled: hasModel, state: () => saved, run: () => toggleSaved(app.model.place)},
        {id: "places", label: "Saved places", group: "Place", icon: "mdi:bookmark-multiple-outline", run: () => placesDialog.open()},
        {id: "about", label: "About this forecast", group: "Place", icon: "mdi:information-outline", keys: ["I"], enabled: hasModel, run: about},
        {id: "refresh", label: "Refresh the forecast", group: "Place", icon: "mdi:refresh", keys: ["R"], enabled: hasModel, run: refresh},
        ...tabKeys,
        {id: "earlier", label: "Hours: one day earlier", group: "View", icon: "mdi:chevron-left", keys: ["["], enabled: hasModel, run: () => shiftWindow(-1)},
        {id: "later", label: "Hours: one day later", group: "View", icon: "mdi:chevron-right", keys: ["]"], enabled: hasModel, run: () => shiftWindow(1)},
        {id: "now", label: "Hours: back to now", group: "View", icon: "mdi:clock-outline", keys: ["N"], enabled: hasModel, run: windowToNow},
        {id: "dock", label: "Change the dock size", group: "View", icon: "mdi:arrow-expand-vertical", keys: ["D"], run: cycleDock},
        {id: "theme", label: "Light or dark mode", group: "View", icon: "mdi:theme-light-dark", keys: ["T"], state: () => app.theme === "dark", run: toggleTheme},
        {id: "units", label: "Units", group: "View", icon: "mdi:ruler", keys: ["U"], run: () => unitsDialog.open()},
        {id: "open", label: "Open a forecast file", group: "File", icon: "mdi:folder-open-outline", keys: ["Mod", "O"], run: importFile},
        {id: "save-json", label: "Save the forecast (JSON)", group: "File", icon: "mdi:content-save-outline", keys: ["Mod", "S"], enabled: hasModel, run: exportJson},
        {id: "save-hourly", label: "Save hourly data (CSV)", group: "File", icon: "mdi:file-delimited-outline", enabled: hasModel, run: () => exportCsv("hourly")},
        {id: "save-daily", label: "Save daily data (CSV)", group: "File", icon: "mdi:file-delimited-outline", enabled: hasModel, run: () => exportCsv("daily")},
        {id: "undo", label: "Undo", group: "Edit", icon: "mdi:undo", keys: ["Mod", "Z"], enabled: () => app.undoCount > 0, run: undo},
        {id: "redo", label: "Redo", group: "Edit", icon: "mdi:redo", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], enabled: () => app.redoCount > 0, run: redo},
        ...demoRows,
      ),
      commands.listen(() => ({})),
    ];
    // Prune after start-up: the place shown then is known, so its cache (the offline copy) survives a reload.
    startUp(location.search).then(pruneCache).then(openDialogFromUrl).then(() => { if (urlError) setStatus("error", urlError.message); }).catch(error => setStatus("error", error.message));
    return () => stop.forEach(dispose => dispose());
  });
  let urlError = null;
  try {
    applyUrlParams(location.search);
  } catch (error) {
    urlError = error;  // a bad link opens the app as usual and says what was wrong once the forecast has loaded
  }
</script>

<main class="weather theme-layout" bind:clientHeight={mainHeight}>
  <!-- First in the page, so Tab visits the hub button first and then follows the screen. -->
  <div class="clusters" bind:clientHeight={clustersHeight} bind:clientWidth={clustersWidth}>
    <div class="theme-toolbar framed cluster left" aria-label="Place">
      <a class="icon-button theme-control" href="../" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
      {#if !noTitle}<span class="bar-label joined-control sq-4">Penguin Weather</span>{/if}
      <div class="bar-slot search-slot sq-6"><PlaceSearch places={app.places} onpick={openPlace} onlocate={locate} bind:inputElement={searchInput} /></div>
      <button class="icon-button theme-control" type="button" aria-label="Use my location" onclick={locate}><iconify-icon icon="mdi:crosshairs-gps"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Saved places" onclick={() => placesDialog.open()}><iconify-icon icon="mdi:bookmark-multiple-outline"></iconify-icon></button>
    </div>
    <div class="theme-toolbar framed cluster right" aria-label="App">
      <div class="bar-slot {iconOnly ? 'sq-1' : 'sq-4'}"><Dropdown ariaLabel="Demos" items={DEMOS.map(demo => ({value: demo.id, label: demo.title}))} value={app.source?.demoId} onchange={openDemo}>
        {#snippet trigger()}<iconify-icon icon="mdi:weather-hurricane"></iconify-icon>{#if !iconOnly}<span class="dd-trigger-label">Demos</span>{/if}{/snippet}</Dropdown></div>
      <div class="bar-slot {iconOnly ? 'sq-1' : 'sq-4'}"><Dropdown ariaLabel="Files" items={[{value: "open", label: "Open file…"}, {value: "json", label: "Save forecast"}, {value: "csv-hourly", label: "Save hourly CSV"}, {value: "csv-daily", label: "Save daily CSV"}]} value={null} onchange={fileAction}>
        {#snippet trigger()}<iconify-icon icon="mdi:folder-outline"></iconify-icon>{#if !iconOnly}<span class="dd-trigger-label">Files</span>{/if}{/snippet}</Dropdown></div>
      <div class="bar-slot {iconOnly ? 'sq-1' : 'sq-3'}"><Dropdown ariaLabel="Units" items={[...Object.entries(UNIT_PRESETS).map(([value, preset]) => ({value, label: preset.label})), {value: "custom", label: "Custom…"}]} value={unitsPreset} onchange={unitsChoice}>
        {#snippet trigger()}<iconify-icon icon="mdi:ruler"></iconify-icon>{#if !iconOnly}<span class="dd-trigger-label">Units</span>{/if}{/snippet}</Dropdown></div>
      <div class="bar-slot {iconOnly ? 'sq-1' : 'sq-3'}"><Dropdown ariaLabel="Colour family" items={FAMILIES.map(value => ({value, label: value}))} value={app.family} onchange={pickFamily}>
        {#snippet trigger()}<iconify-icon icon="mdi:palette-outline"></iconify-icon>{#if !iconOnly}<span class="dd-trigger-label">Look</span>{/if}{/snippet}</Dropdown></div>
      <button class="icon-button theme-control" type="button" aria-label={app.theme === "dark" ? "Light mode" : "Dark mode"} onclick={toggleTheme}><iconify-icon icon={app.theme === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Undo" disabled={app.undoCount === 0} onclick={undo}><iconify-icon icon="mdi:undo"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Redo" disabled={app.redoCount === 0} onclick={redo}><iconify-icon icon="mdi:redo"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Commands" onclick={() => paletteOpen = true}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
    </div>
  </div>

  <SplitPane orientation="vertical" bind:splits snapFrom="end" minPanePx={unit}>
    {#snippet children(index)}
      {#if index === 0}
        <div class="hero" bind:clientHeight={heroHeight}>
          <div class="sky">
            {#if scene}
              <SkyScene {...scene} theme={app.theme} />
              {#if !compactHero}
                <div class="plate"><NowPlate model={app.model} {row} units={app.units} source={app.source} status={app.status} {saved} busy={app.busy} onsave={() => toggleSaved(app.model.place)} onrefresh={refresh} onabout={about} /></div>
              {/if}
            {:else}
              <p class="loading" role="status">{app.status.text || "Loading the forecast…"}</p>
            {/if}
          </div>
          {#if row && !compactHero}<StatStrip model={app.model} {row} units={app.units} />{/if}
        </div>
      {:else}
        <!-- The plate holds the status line; with no plate (a short sky), a problem is shown in the dock bar instead. -->
        <Dock problem={compactHero && ["error", "warn"].includes(app.status.tone) ? app.status : null} />
      {/if}
    {/snippet}
  </SplitPane>

  <UnitsDialog bind:this={unitsDialog} />
  <PlacesDialog bind:this={placesDialog} />
  <CommandPalette {commands} bind:open={paletteOpen} />
  <Ask />
</main>

<style>
  .weather { position: fixed; inset: var(--zero); overflow: hidden; }
  .hero { display: flex; flex-direction: column; height: var(--full); }
  .sky { position: relative; flex: 1; min-height: var(--zero); }
  .plate { position: absolute; left: var(--zero); bottom: calc(-1 * var(--line-width)); z-index: 1; max-width: var(--full); }
  .loading { margin: var(--zero); padding: var(--space-large); color: var(--muted); }
  .clusters { position: absolute; top: var(--zero); left: var(--zero); right: var(--zero); display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; pointer-events: none; z-index: var(--overlay-z-index); }
  .cluster { pointer-events: auto; max-width: var(--full); }
  .cluster.right { margin-left: auto; margin-top: var(--zero); }  /* the kit overlaps adjacent bars by a line; here the right cluster sits on the window edge */
  :global(:root body) .cluster > .search-slot :global(input.theme-control) { margin-left: var(--zero); }  /* the kit already overlaps the slot by a line; the input must not overlap again (it showed a 2 px seam) */
  .cluster.left { margin-bottom: calc(-1 * var(--line-width)); }  /* when the right cluster wraps below it, the two share one line */
  .cluster :global(.dd-trigger-label) { overflow: hidden; text-overflow: ellipsis; }
</style>
