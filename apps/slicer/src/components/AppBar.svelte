<!--
  App bar: back to the hub, the app name, File and Demos menus, undo/redo, the two views, theme, help, and the Slice / Export actions.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import MenuButton from "./MenuButton.svelte";
  import {store, FAMILIES as FAMILY_NAMES} from "../store/store.svelte.js";
  import {DEMOS, loadDemo} from "../lib/demos.js";
  import {openModelDialog, openProjectDialog, saveProject, exportStl, newPlate, openGcodeDialog, startSlice, stopSlice, exportGcode} from "../lib/actions.js";

  let {onhelp, onserial} = $props();
  const FAMILIES = FAMILY_NAMES.map(value => ({value, label: value}));
  const FILE_MENU = [
    {value: "new", label: "New plate"},
    {value: "model", label: "Open model", hint: "Ctrl+O"},
    {value: "open", label: "Open project", hint: "Ctrl+Shift+O"},
    {value: "save", label: "Save project", hint: "Ctrl+S"},
    {value: "stl", label: "Export model as STL"},
    {value: "gcode", label: "Export G-code", hint: "Ctrl+E"},
    {value: "preview", label: "Preview a G-code file"},
    {value: "serial", label: "Send to printer"},
  ];
  const ACTIONS = {new: newPlate, model: openModelDialog, open: openProjectDialog, save: saveProject, stl: exportStl, gcode: exportGcode, preview: openGcodeDialog, serial: () => onserial()};
  const running = $derived(store.slice.status === "running");
  const canExport = $derived(store.slice.status === "done" && !store.stale);
</script>

<div class="theme-toolbar" aria-label="App bar">
  <a class="joined-control icon-button hub-link" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
  <span class="bar-label joined-control sq-4 app-name">Penguin Slicer</span>
  <MenuButton label="File" size={2} menuSquares={7} items={FILE_MENU} onchoose={value => ACTIONS[value]()} />
  <MenuButton label="Demos" size={3} menuSquares={7} items={DEMOS.map(demo => ({value: demo.id, label: demo.title}))} onchoose={loadDemo} />
  <button class="icon-button theme-control" type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!store.historyDepth.undo} onclick={() => store.undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!store.historyDepth.redo} onclick={() => store.redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
  <div class="bar-fill"></div>
  <button class="theme-control theme-tab" class:active={store.view === "prepare"} type="button" aria-pressed={store.view === "prepare"} use:squares={{min: 2}} onclick={() => store.view = "prepare"}>Prepare</button>
  <button class="theme-control theme-tab" class:active={store.view === "preview"} type="button" aria-pressed={store.view === "preview"} use:squares={{min: 2}} onclick={() => store.view = "preview"}>Preview</button>
  <div class="bar-fill"></div>
  <div class="bar-slot sq-4 family"><Dropdown items={FAMILIES} value={store.family} ariaLabel="Colour family" onchange={value => store.setTheme(store.theme, value)} /></div>
  <button class="icon-button theme-control" type="button" aria-label={store.theme === "dark" ? "Light mode" : "Dark mode"} title={store.theme === "dark" ? "Light mode" : "Dark mode"} onclick={() => store.setTheme(store.theme === "dark" ? "light" : "dark")}><iconify-icon icon={store.theme === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Help and shortcuts" title="Help (?)" onclick={onhelp}><iconify-icon icon="mdi:help-circle-outline"></iconify-icon></button>
  <button class="theme-control sq-3 export" type="button" aria-label="Export G-code" title="Save G-code (Ctrl+E)" disabled={!canExport} onclick={exportGcode}><iconify-icon icon="mdi:download"></iconify-icon><span class="export-label">Export</span></button>
  <button class="theme-control bar-primary sq-3" type="button" aria-label={running ? "Stop slicing" : "Slice"} title={running ? "Stop" : "Slice (Ctrl+Enter)"} onclick={running ? stopSlice : startSlice}><iconify-icon icon={running ? "mdi:stop" : "mdi:play"}></iconify-icon>{running ? "Stop" : "Slice"}</button>
</div>

<style>
  .hub-link { display: grid; place-items: center; color: var(--text); text-decoration: none; background: var(--panel); }
  .hub-link:hover { background: var(--hover); }
  /* Narrow windows: the bar holds about 29 squares, so Export shrinks to its icon first, then the name and the colour family give way (light/dark stays). Media queries cannot read tokens: 1200 and 900 px are about 30 and 23 squares. */
  @media (max-width: 1200px) { .export.sq-3 { width: var(--toolbar-height); min-width: var(--toolbar-height); } .export-label { display: none; } }
  @media (max-width: 900px) { .app-name, .family { display: none; } }
</style>
