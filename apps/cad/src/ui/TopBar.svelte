<!--
  TopBar: the application bar. First control: back to the Penguin Suite hub. Then the app name, File / Export / Demos menus,
  undo and redo, the project name, its saved state, the colour family and light/dark mode, the command palette and the shortcut list.
-->
<script>
  import {cad} from "./store.svelte.js";
  import {ui} from "./ui.svelte.js";
  import {theme, FAMILIES} from "./theme.svelte.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import ActionMenu from "./ActionMenu.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {tip, shortcut, palette} from "./registry.svelte.js";
  import {withKeys} from "./commandspec.js";
  import {DEMOS} from "../cad/demos/index.js";
  import {newProject, openProject, saveProject, openDemo, exportModel, exportSketch, exportImage} from "./project.js";

  let {onscreenshot} = $props();  // onscreenshot(): the 3D view's PNG data URL

  const FILE_ITEMS = [
    {value: "new", label: "New project", hint: shortcut("new")},
    {value: "open", label: "Open…", hint: shortcut("open")},
    {value: "save", label: "Save", hint: shortcut("save")},
    {value: "saveas", label: "Save as…", hint: shortcut("save-as")},
  ];
  const EXPORT_ITEMS = [
    {value: "stl", label: "STL mesh", hint: ".stl"},
    {value: "step", label: "STEP solid", hint: ".step"},
    {value: "obj", label: "OBJ mesh", hint: ".obj"},
    {value: "svg", label: "Sketch as SVG", hint: ".svg"},
    {value: "dxf", label: "Sketch as DXF", hint: ".dxf"},
    {value: "png", label: "View as PNG", hint: ".png"},
  ];
  const FILE_ACTIONS = {new: newProject, open: openProject, save: () => saveProject(false), saveas: () => saveProject(true)};
  const EXPORT_ACTIONS = {
    stl: () => exportModel("stl"), step: () => exportModel("step"), obj: () => exportModel("obj"),
    svg: () => exportSketch("svg"), dxf: () => exportSketch("dxf"), png: () => exportImage(onscreenshot),
  };
  const FILE_MENU_SQUARES = 6, EXPORT_MENU_SQUARES = 4, DEMO_MENU_SQUARES = 8;
  const PALETTE_KEYS = ["Mod", "K"];  // the kit's CommandPalette registers this shortcut itself, after this bar is built, so the tip cannot read it from the registry
  const demoItems = DEMOS.map(demo => ({value: demo.id, label: demo.name, hint: ""}));
  const familyItems = FAMILIES;

  /** Command. Renames the project (one undo step). */
  function rename(event) {
    const name = event.currentTarget.value.trim() || cad.doc.name;
    if (name !== cad.doc.name) cad.change(draft => { draft.name = name; }, {rebuild: false});
    event.currentTarget.value = cad.doc.name;
  }
</script>

<div class="theme-toolbar" aria-label="Application bar">
  <a class="joined-control icon-button back" href="../" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
  <span class="bar-label joined-control brand" use:squares={{min: 3}}>Penguin CAD</span>
  <div class="bar-slot sq-3"><ActionMenu label="File" items={FILE_ITEMS} menuSquares={FILE_MENU_SQUARES} onselect={value => FILE_ACTIONS[value]()} /></div>
  <div class="bar-slot sq-3"><ActionMenu label="Export" items={EXPORT_ITEMS} menuSquares={EXPORT_MENU_SQUARES} onselect={value => EXPORT_ACTIONS[value]()} /></div>
  <div class="bar-slot sq-3"><ActionMenu label="Demos" items={demoItems} menuSquares={DEMO_MENU_SQUARES} onselect={openDemo} /></div>
  <button class="icon-button theme-control" type="button" aria-label="Undo" title={tip("Undo", "undo")} disabled={!cad.canUndo} onclick={() => cad.undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Redo" title={tip("Redo", "redo")} disabled={!cad.canRedo} onclick={() => cad.redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
  <label class="joined-control bar-input name">
    <input aria-label="Project name" value={cad.doc.name} spellcheck="false" autocomplete="off" onchange={rename} onkeydown={event => event.key === "Enter" && event.currentTarget.blur()} />
  </label>
  <span class="joined-control bar-readout sq-2 saved" class:unsaved={cad.dirty} role="status" title={cad.fileName ?? "Not saved to a file yet"}>{cad.dirty ? "Unsaved" : "Saved"}</span>
  <div class="bar-slot sq-4"><Dropdown items={familyItems} value={theme.family} ariaLabel="Colour family" onchange={value => theme.family = value} /></div>
  <button class="icon-button theme-control" type="button" aria-label={theme.mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => theme.toggleMode()}><iconify-icon icon={theme.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Command palette" title={withKeys("Commands", PALETTE_KEYS)} onclick={() => palette.open = true}><iconify-icon icon="mdi:magnify"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Keyboard shortcuts" title={tip("Shortcuts", "help")} onclick={() => ui.dialog = "shortcuts"}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
</div>

<style>
  .back { color: var(--accent); cursor: pointer; text-decoration: none; background: var(--panel); }
  .back:hover { background: var(--hover); }
  .brand { color: var(--text); font-family: var(--font-label); }
  .name { flex: 1; min-width: var(--toolbar-height);  /* one square: the bar still fits at 1000 px, where the name shows only its start */ text-transform: none; }
  .name input { text-align: left; font-family: var(--font-interface); font-size: var(--font-size-normal); letter-spacing: inherit; }
  .saved { flex: none; }
  .saved.unsaved { color: var(--accent); }
</style>
