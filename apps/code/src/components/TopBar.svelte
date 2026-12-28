<!--
  TopBar — the app's one top bar, all whole squares: back to the hub, the app name, the menus, Demos, the project picker,
  the palette field (fills the free space), layout toggles, colour family, light/dark and settings.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import MenuButton from "./MenuButton.svelte";
  import {MENUS, MENU_SQUARES} from "../lib/menus.js";
  import {runCommand, hintOf} from "../lib/commands.svelte.js";
  import {layout} from "../lib/layout.svelte.js";
  import {theme, FAMILIES} from "../lib/theme.svelte.js";
  import {workspace, openStored, openDemo} from "../lib/workspace.svelte.js";
  import {attempt} from "../lib/notify.svelte.js";
  import {DEMOS} from "../demos/index.js";

  const PROJECT_SQUARES = 6, FAMILY_SQUARES = 4, DEMO_SQUARES = 3, DEMO_MENU_SQUARES = 10;
  let demoPick = $state(undefined), projectPick = $state(undefined);

  const demoItems = DEMOS.map(demo => ({value: demo.id, label: demo.name, hint: demo.tags[0]}));
  const projectItems = $derived(workspace.list.map(entry => ({value: entry.id, label: entry.name, hint: entry.kind === "disk" ? "Folder" : entry.demo ? "Demo" : "Browser"})));
  const familyItems = FAMILIES;

  /** Command. Open a demo from the menu and clear the pick (a menu has no selected row). */
  function pickDemo(id) {
    demoPick = undefined;
    attempt("Opening the demo", () => openDemo(id));
  }

  /** Command. Open a stored project from the picker. */
  function pickProject(id) {
    projectPick = undefined;
    if (id !== workspace.id) attempt("Opening the project", () => openStored(id));
  }
</script>

<div class="theme-toolbar top-bar" role="toolbar" aria-label="Main">
  <a class="joined-control icon-button hub" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
  <span class="bar-label joined-control app-name" use:squares={{min: 3}}>Penguin Code</span>
  {#each MENUS as menu}<MenuButton label={menu.label} ids={menu.ids} squares={menu.squares} menuSquares={MENU_SQUARES} />{/each}
  <div class="bar-slot sq-{DEMO_SQUARES} demos-slot">
    <Dropdown items={demoItems} bind:value={demoPick} ariaLabel="Demos" menuSquares={DEMO_MENU_SQUARES} onchange={pickDemo}>
      {#snippet trigger()}<span class="slot-label">Demos</span>{/snippet}
    </Dropdown>
  </div>
  <div class="bar-slot sq-{PROJECT_SQUARES} project">
    <Dropdown items={projectItems} bind:value={projectPick} ariaLabel="Project" menuSquares={DEMO_MENU_SQUARES} placeholder={workspace.name || "Project"} onchange={pickProject}>
      {#snippet trigger()}<iconify-icon icon="mdi:folder-outline"></iconify-icon><span class="slot-label name">{workspace.name || "Project"}</span><iconify-icon class="caret" icon="mdi:chevron-down"></iconify-icon>{/snippet}
    </Dropdown>
  </div>
  <button type="button" class="theme-control bar-fill palette-field" aria-label="Command palette" onclick={() => runCommand("view.quickOpen")}>
    <iconify-icon icon="mdi:magnify"></iconify-icon><span class="muted">Go to file, or type &gt; for commands</span><kbd>{hintOf("view.quickOpen")}</kbd>
  </button>
  <button type="button" class="theme-control icon-button" class:active={layout.groups.length > 1} aria-label="Split editor" title="Split editor  {hintOf('view.splitEditor')}" onclick={() => runCommand("view.splitEditor")}><iconify-icon icon="mdi:view-split-vertical"></iconify-icon></button>
  <button type="button" class="theme-control icon-button" class:active={layout.panel.visible} aria-pressed={layout.panel.visible} aria-label="Panel" title="Panel  {hintOf('view.panel')}" onclick={() => runCommand("view.panel")}><iconify-icon icon="mdi:dock-bottom"></iconify-icon></button>
  <button type="button" class="theme-control icon-button" class:active={layout.sidebar.visible} aria-pressed={layout.sidebar.visible} aria-label="Side bar" title="Side bar  {hintOf('view.sidebar')}" onclick={() => runCommand("view.sidebar")}><iconify-icon icon="mdi:dock-left"></iconify-icon></button>
  <div class="bar-slot sq-{FAMILY_SQUARES} family-slot">
    <Dropdown items={familyItems} bind:value={theme.family} ariaLabel="Colour family" menuSquares={FAMILY_SQUARES}>
      {#snippet trigger(current)}<iconify-icon icon="mdi:palette-outline"></iconify-icon><span class="slot-label">{current?.label}</span>{/snippet}
    </Dropdown>
  </div>
  <button type="button" class="theme-control icon-button" aria-label="Light or dark" title="Light / dark  {hintOf('view.themeMode')}" onclick={() => runCommand("view.themeMode")}><iconify-icon icon={theme.mode === "dark" ? "mdi:weather-night" : "mdi:white-balance-sunny"}></iconify-icon></button>
  <button type="button" class="theme-control icon-button" aria-label="Settings" title="Settings  {hintOf('view.settings')}" onclick={() => runCommand("view.settings")}><iconify-icon icon="mdi:cog-outline"></iconify-icon></button>
</div>

<style>
  a.joined-control { color: var(--text); background: var(--panel); text-decoration: none; }
  a.joined-control:hover { background: var(--hover); }
  .top-bar :global(.dd-trigger) { gap: var(--space-small); justify-content: center; text-transform: uppercase; font-size: var(--font-size-small); font-family: var(--font-label); }
  .project :global(.dd-trigger) { justify-content: flex-start; }
  .name { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
  .caret { margin-left: auto; }
  .palette-field { justify-content: flex-start; text-transform: none; font-family: var(--font-interface); letter-spacing: var(--letter-spacing); gap: var(--space-medium); overflow: hidden; white-space: nowrap; }
  /* Narrow windows. A media query cannot read a custom property, so these are viewport widths in px: the full bar needs about
     33 squares, and each step drops what the next tier of controls can do without (the palette, the sidebar's Demos view and
     the settings reach everything dropped). Dropped controls leave the bar, they never clip at its edge. */
  @media (max-width: 1320px) { .app-name { display: none; } }
  @media (max-width: 1150px) { .demos-slot, .family-slot { display: none; } }
  @media (max-width: 900px) { .project, .palette-field span, .palette-field kbd { display: none; } }
  @media (max-width: 760px) { .top-bar :global(.menu) { display: none; } }
  .palette-field span { flex: 1; min-width: var(--zero); text-align: left; overflow: hidden; text-overflow: ellipsis; }
</style>
