<!--
  TopBar: the app bar. Back to the hub, the app name, Demos and File menus, the map's name, undo and redo, colour family, light or dark, commands, help.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {app, FAMILIES} from "../lib/state.svelte.js";
  import {undo, redo} from "../lib/state.svelte.js";
  import {commit} from "../lib/state.svelte.js";
  import {demos} from "../demos/index.js";
  import {newProject, openProject, saveProject, importFiles, exportAs, exportPng, printMap} from "../lib/project-files.js";
  import {openDemo} from "../lib/demo-loader.js";
  import {squares} from "../aviary/bar/squares.js";

  let {onpalette, onhelp} = $props();

  const FILE_ITEMS = [
    {value: "new", label: "New map"}, {value: "open", label: "Open map…"}, {value: "save", label: "Save map"}, {value: "saveas", label: "Save as…"},
    {value: "import", label: "Import files…"}, {value: "geojson", label: "Export GeoJSON"}, {value: "gpx", label: "Export GPX"}, {value: "kml", label: "Export KML"},
    {value: "png", label: "Picture (PNG)"}, {value: "print", label: "Print…"},
  ];
  const FILE_ACTIONS = {new: newProject, open: openProject, save: () => saveProject(false), saveas: () => saveProject(true), import: importFiles, geojson: () => exportAs("geojson"), gpx: () => exportAs("gpx"), kml: () => exportAs("kml"), png: exportPng, print: printMap};
  const demoItems = demos.map(({id, name}) => ({value: id, label: name}));
  const familyItems = FAMILIES.map(value => ({value, label: value}));

  let fileChoice = $state(), demoChoice = $state();
</script>

<header class="theme-toolbar" aria-label="App bar">
  <a class="joined-control icon-button" href="../" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
  <span class="bar-label joined-control brand" use:squares={{min: 4}}>Penguin Maps</span>
  <div class="bar-slot sq-6"><Dropdown items={demoItems} bind:value={demoChoice} ariaLabel="Demos" onchange={id => { demoChoice = undefined; openDemo(id); }}>
    {#snippet trigger()}<span class="trigger-label"><iconify-icon icon="mdi:star-four-points-outline"></iconify-icon>Demos</span><iconify-icon class="dd-caret" icon="mdi:chevron-down"></iconify-icon>{/snippet}
  </Dropdown></div>
  <div class="bar-slot sq-4"><Dropdown items={FILE_ITEMS} bind:value={fileChoice} ariaLabel="File" onchange={action => { fileChoice = undefined; FILE_ACTIONS[action](); }}>
    {#snippet trigger()}<span class="trigger-label"><iconify-icon icon="mdi:file-outline"></iconify-icon>File</span><iconify-icon class="dd-caret" icon="mdi:chevron-down"></iconify-icon>{/snippet}
  </Dropdown></div>
  <label class="joined-control bar-input project-name"><span>Map</span><input value={app.project.name} aria-label="Map name" oninput={event => commit(project => { project.name = event.target.value; }, "project-name")} autocomplete="off" /></label>
  <button class="icon-button theme-control" type="button" aria-label="Undo (Ctrl Z)" disabled={!app.canUndo} onclick={undo}><iconify-icon icon="mdi:undo"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Redo (Ctrl Shift Z)" disabled={!app.canRedo} onclick={redo}><iconify-icon icon="mdi:redo"></iconify-icon></button>
  <div class="bar-slot sq-4"><Dropdown items={familyItems} bind:value={app.family} ariaLabel="Colour family" /></div>
  <button class="icon-button theme-control" type="button" aria-label={app.theme === "dark" ? "Light mode" : "Dark mode"} onclick={() => { app.theme = app.theme === "dark" ? "light" : "dark"; }}><iconify-icon icon={app.theme === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Commands (Ctrl K)" onclick={onpalette}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Help and credits" onclick={onhelp}><iconify-icon icon="mdi:help-circle-outline"></iconify-icon></button>
</header>

<style>
  /* Media queries cannot read custom properties, so the widths are written out: the bar needs about 937px for its fixed controls plus the map name. */
  @media (max-width: 1140px) { .brand { display: none; } }  /* the hub icon stays; the name is on the tab title */
  .trigger-label { display: inline-flex; align-items: center; gap: var(--space-small); flex: 1; text-align: left; min-width: var(--zero); overflow: hidden; white-space: nowrap; }
</style>
