<!-- The top bar: back to the hub, the app's name, the command menus, the file name, undo/redo, and the look (colour family, light/dark, help). -->
<script>
  import Menu from "./Menu.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {editor} from "../editor/store.svelte.js";
  import {commands, context} from "../editor/registry.svelte.js";
  import {FAMILIES, prefs} from "../editor/prefs.svelte.js";
  import {DEMOS} from "../demos/index.js";

  const MENUS = [
    {label: "File", ids: ["new-doc", "open", "save", "save-as", "import-svg", "export"]},
    {label: "Edit", ids: ["undo", "redo", "cut", "copy", "paste", "paste-in-place", "duplicate", "delete", "select-all", "deselect"]},
    {label: "Object", ids: ["group", "ungroup", "clip", "release-clip", "outline", "simplify", "text-on-path", "text-off-path", "unite", "subtract", "intersect", "exclude", "front", "forward", "backward", "back", "flip-h", "flip-v", "rotate-cw", "rotate-ccw", "lock", "hide", "unlock-all"], maxRows: 24},
    {label: "View", maxRows: 16, ids: ["zoom-in", "zoom-out", "zoom-actual", "fit-all", "fit-artboard", "fit-selection", "toggle-snap", "toggle-guides", "toggle-grid", "toggle-outline", "toggle-clip", "toggle-minimap"]},
    {label: "Demos", ids: DEMOS.map(d => "demo-" + d.id)},
  ];
  const FAMILY_ITEMS = FAMILIES.map(value => ({value, label: value}));
  const HISTORY_BUTTONS = ["undo", "redo"];
</script>

<div class="theme-toolbar" role="toolbar" aria-label="App bar">
  <a class="joined-control icon-button hub" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
  <span class="bar-label joined-control sq-4">Penguin Vector</span>
  {#each MENUS as menu}<div class="bar-slot sq-3"><Menu label={menu.label} ids={menu.ids} maxRows={menu.maxRows} /></div>{/each}
  <span class="bar-text doc-name" title="Document">{editor.fileName}{editor.dirty ? " ●" : ""}</span>
  <div class="bar-fill"></div>
  {#each HISTORY_BUTTONS as id}
    <button class="icon-button theme-control history" type="button" aria-label={commands.get(id).label} title={commands.get(id).label} disabled={!commands.available(id, context)} onclick={() => commands.run(id, context)}><iconify-icon icon={commands.get(id).icon}></iconify-icon></button>
  {/each}
  <div class="bar-slot sq-4 family"><Dropdown items={FAMILY_ITEMS} value={prefs.family} ariaLabel="Colour family" onchange={value => { prefs.family = value; }} /></div>
  <button class="icon-button theme-control" type="button" aria-label={prefs.theme === "dark" ? "Light mode" : "Dark mode"} onclick={() => { prefs.theme = prefs.theme === "dark" ? "light" : "dark"; }}><iconify-icon icon={prefs.theme === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Shortcuts and help" onclick={() => commands.run("help", context)}><iconify-icon icon="mdi:help-circle-outline"></iconify-icon></button>
</div>

<style>
  .hub { background: var(--panel); color: var(--accent); text-decoration: none; cursor: pointer; }
  .hub:hover { background: var(--hover); }
  .doc-name { flex: 1 1 auto; justify-content: flex-start; color: var(--text); }
  @media (max-width: 1100px) { .family { display: none; } }  /* the menus and file name matter more than the look switcher when the window is narrow */
  @media (max-width: 1000px) { .history { display: none; } }  /* Undo and Redo also live in the Edit menu, on their keys and in the palette; below this width the bar would cut off its right end */
</style>
