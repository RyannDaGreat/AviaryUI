<!--
  Penguin Circuit: the application shell. Top bar (suite link, name, menus, view tabs, theme), the current view, a status bar and
  the shortcut bar. Global commands live here; each view registers its own while it is shown.
-->
<script>
  import {onMount, untrack} from "svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {squares} from "./aviary/bar/squares.js";
  import MenuButton from "./components/MenuButton.svelte";
  import Dialogs from "./components/Dialogs.svelte";
  import {app, VIEWS, undo, redo, notify, runErcNow, runDrcNow} from "./state/store.svelte.js";
  import {commands, menuItems} from "./state/commands.js";
  import {saveProject, openProject, openDemo, exportNetlist, importNetlist, updatePcb, annotateParts, startBlank} from "./state/actions.js";
  import {ask} from "./aviary/javascript/ask.svelte.js";
  import {canUsePicker} from "./lib/files.js";

  const PARAMS = new URLSearchParams(location.search);
  const FAMILIES = [["nocturne", "Nocturne"], ["whiteboard", "Whiteboard"], ["graphite", "Graphite"], ["tide", "Tide"], ["sandstone", "Sandstone"], ["loam", "Loam"]];
  const VIEW_INFO = {
    breadboard: {label: "Breadboard", icon: "mdi:developer-board", loader: () => import("./views/Breadboard.svelte")},
    schematic: {label: "Schematic", icon: "mdi:sitemap-outline", loader: () => import("./views/Schematic.svelte")},
    board: {label: "Board", icon: "mdi:expansion-card", loader: () => import("./views/Board.svelte")},
    "3d": {label: "3D", icon: "mdi:rotate-3d-variant", loader: () => import("./views/View3d.svelte")},
    footprints: {label: "Footprints", icon: "mdi:vector-square", loader: () => import("./views/Footprints.svelte")},
    output: {label: "Output", icon: "mdi:folder-zip-outline", loader: () => import("./views/Output.svelte")},
  };
  const FULL_HEADER_SQUARES = 50;  // header width, in squares, at which every tab shows its name
  // Measured widths of the bar parts (in 39 px squares): hub 1 + brand 4 + four menus 12 + six view icons 6 + three right buttons 3 = 26; project name 5 and family list 4 add 9.
  const NARROW_HEADER_SQUARES = 36;  // below this the project name and the family list leave the bar (the bar needs 35)
  const TINY_HEADER_SQUARES = 27;  // below this the brand name leaves the bar (the bar needs 26)
  const MENU_HEADER_SQUARES = 23;  // below this the four menus become one Menu button (the bar needs 22 without the brand)
  const MINI_HEADER_SQUARES = 14;  // below this the palette button leaves the bar too (its commands are in the Menu)
  const ALL_MENUS = ["file.new", "file.open", "file.save", "file.export-netlist", "file.import-netlist", "file.setup", "edit.undo", "edit.redo", "edit.annotate", "edit.update-pcb", "check.erc", "check.drc", "file.demos", "demo.blinker", "demo.usbc-mcu", "demo.audio-amp", "demo.macropad"];
  // Views where the picture is the whole point open with both side panes closed; Alt+1 and Alt+2 bring them back. A view remembers what the person chose.
  const HERO_PANELS = {"3d": {left: false, right: false}};
  const savedPanels = {};
  const GUIDE_STEPS = ["breadboard", "schematic", "board", "output"];

  let header = $state(), headerWidth = $state(0), headerHeight = $state(0);
  let paletteOpen = $state(false), dialogs = $state(), View = $state.raw(null), viewError = $state("");

  const unit = $derived(Math.max(1, headerHeight - 1));
  const compact = $derived(headerWidth > 0 && headerWidth < FULL_HEADER_SQUARES * unit);
  const narrow = $derived(headerWidth > 0 && headerWidth < NARROW_HEADER_SQUARES * unit);
  const tiny = $derived(headerWidth > 0 && headerWidth < TINY_HEADER_SQUARES * unit);
  const oneMenu = $derived(headerWidth > 0 && headerWidth < MENU_HEADER_SQUARES * unit);
  const mini = $derived(headerWidth > 0 && headerWidth < MINI_HEADER_SQUARES * unit);
  const context = $derived({view: app.view, tool: app.view === "schematic" ? app.sch.tool : app.pcb.tool, selection: app.selection.length, canUndo: app.undoDepth > 0, canRedo: app.redoDepth > 0, dirty: app.dirty});
  const secure = canUsePicker();

  /** Command. Ask before throwing away unsaved work. Resolves true when it is fine to go on. */
  async function confirmDiscard() {
    if (!app.dirty) return true;
    return (await ask("Unsaved changes", "This project has changes that are not saved. Continue and lose them?", [{value: "cancel", label: "Keep working"}, {value: "go", label: "Discard changes"}])) === "go";
  }

  /** Command. Run an async action and show its error message instead of losing it (the error is also re-thrown to the console). */
  async function guarded(work) {
    try { await work(); } catch (error) { notify(error.message); throw error; }
  }

  /** Command. Toggle light and dark. */
  const toggleMode = () => { app.mode = app.mode === "dark" ? "light" : "dark"; };

  /** Command. Step to the next or previous view in the guided order. */
  function stepView(direction) {
    const at = VIEWS.indexOf(app.view);
    app.view = VIEWS[(at + direction + VIEWS.length) % VIEWS.length];
  }

  const FILE_MENU = ["file.new", "file.open", "file.save", "file.export-netlist", "file.import-netlist", "file.setup"];
  const EDIT_MENU = ["edit.undo", "edit.redo", "edit.annotate", "edit.update-pcb"];
  const CHECK_MENU = ["check.erc", "check.drc"];
  const DEMO_MENU = ["file.demos", "demo.blinker", "demo.usbc-mcu", "demo.audio-amp", "demo.macropad"];

  const globals = [
      {id: "file.new", label: "New project", group: "File", icon: "mdi:file-outline", keys: ["Mod", "Alt", "N"], run: () => guarded(async () => { if (await confirmDiscard()) startBlank(); })},
      {id: "file.open", label: "Open project", group: "File", icon: "mdi:folder-open-outline", keys: ["Mod", "O"], run: () => guarded(async () => { if (await confirmDiscard()) await openProject(); })},
      {id: "file.save", label: "Save project", group: "File", icon: "mdi:content-save-outline", keys: ["Mod", "S"], typing: true, run: () => guarded(saveProject)},
      {id: "file.export-netlist", label: "Export netlist", group: "File", icon: "mdi:export", run: () => guarded(exportNetlist)},
      {id: "file.import-netlist", label: "Import netlist", group: "File", icon: "mdi:import", run: () => guarded(importNetlist)},
      {id: "file.setup", label: "Board setup", group: "File", icon: "mdi:cog-outline", run: () => dialogs.show("setup")},
      {id: "file.demos", label: "Browse demos", group: "Demos", icon: "mdi:school-outline", run: () => dialogs.show("demos")},
      {id: "edit.undo", label: "Undo", group: "Edit", icon: "mdi:undo", keys: ["Mod", "Z"], enabled: ctx => ctx.canUndo, run: undo},
      {id: "edit.redo", label: "Redo", group: "Edit", icon: "mdi:redo", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], enabled: ctx => ctx.canRedo, run: redo},
      {id: "edit.annotate", label: "Number the parts", group: "Edit", icon: "mdi:numeric", run: () => annotateParts(false)},
      {id: "edit.update-pcb", label: "Update PCB from schematic", group: "Edit", icon: "mdi:sync", keys: ["F8"], run: updatePcb},
      {id: "check.erc", label: "Run ERC (schematic check)", group: "Check", icon: "mdi:check-decagram-outline", keys: ["Alt", "E"], run: runErcNow},
      {id: "check.drc", label: "Run DRC (board check)", group: "Check", icon: "mdi:check-decagram", keys: ["Alt", "D"], run: runDrcNow},
      {id: "view.next", label: "Next view", group: "View", keys: ["Mod", "ArrowRight"], palette: false, run: () => stepView(1)},
      {id: "view.prev", label: "Previous view", group: "View", keys: ["Mod", "ArrowLeft"], palette: false, run: () => stepView(-1)},
      {id: "theme.toggle", label: "Light / dark mode", group: "View", icon: "mdi:theme-light-dark", keys: ["Alt", "L"], state: () => app.mode, run: toggleMode},
      {id: "panel.left", label: "Show left pane", group: "View", icon: "mdi:dock-left", keys: ["Alt", "1"], state: () => app.panels.left, run: () => { app.panels.left = !app.panels.left; }},
      {id: "panel.right", label: "Show right pane", group: "View", icon: "mdi:dock-right", keys: ["Alt", "2"], state: () => app.panels.right, run: () => { app.panels.right = !app.panels.right; }},
      {id: "guide.toggle", label: "Beginner guide", group: "View", icon: "mdi:compass-outline", keys: ["F1"], state: () => app.guide.open, run: () => { app.guide.open = !app.guide.open; app.panels.right = true; }},
      {id: "help.open", label: "Help and shortcuts", group: "Help", icon: "mdi:help-circle-outline", keys: ["?"], run: () => dialogs.show("help")},
      ...Object.keys(VIEW_INFO).map((id, i) => ({id: `view.${id}`, label: `Show ${VIEW_INFO[id].label}`, group: "View", icon: VIEW_INFO[id].icon, keys: [String(i + 1)], state: () => app.view === id, run: () => { app.view = id; }})),
      ...["blinker", "usbc-mcu", "audio-amp", "macropad"].map(id => ({id: `demo.${id}`, label: `Demo: ${id}`, group: "Demos", icon: "mdi:school-outline", run: () => guarded(async () => { if (await confirmDiscard()) await openDemo(id); })})),
    ];
  commands.register(...globals);

  onMount(() => {
    const stopListening = commands.listen(() => context);
    const error = event => notify(`Something failed: ${event.reason?.message ?? event.message ?? event}`);
    addEventListener("unhandledrejection", error);
    addEventListener("error", error);
    const beforeUnload = event => { if (app.dirty) { event.preventDefault(); } };
    addEventListener("beforeunload", beforeUnload);
    if (PARAMS.has("debug")) window.__pcb = {app};  // test hook: the browser checks read the project through it
    boot();
    return () => { stopListening(); removeEventListener("unhandledrejection", error); removeEventListener("error", error); removeEventListener("beforeunload", beforeUnload); };
  });

  /** Command. Open what the address asks for: ?demo=, ?view=, ?dialog=, ?palette=1; else the welcome dialog. */
  async function boot() {
    const demo = PARAMS.get("demo"), view = PARAMS.get("view"), dialog = PARAMS.get("dialog");
    if (demo) await guarded(() => openDemo(demo));
    if (view && VIEWS.includes(view)) app.view = view;
    if (dialog) dialogs.show(dialog);
    else if (!demo && !view) dialogs.show("welcome");
    if (PARAMS.get("palette")) paletteOpen = true;
  }

  $effect(() => {
    document.documentElement.dataset.family = app.family;
    document.documentElement.dataset.theme = app.mode;
  });

  $effect(() => {
    const view = app.view;
    let live = true;
    viewError = "";
    untrack(() => { app.panels = {...(savedPanels[view] ?? HERO_PANELS[view] ?? {left: true, right: true})}; });
    VIEW_INFO[view].loader().then(module => { if (live) View = module.default; }, error => { viewError = `The ${view} view did not load: ${error.message}`; notify(viewError); throw error; });
    return () => { live = false; savedPanels[view] = {...untrack(() => app.panels)}; };
  });

  $effect(() => { document.title = `${app.project.name}${app.dirty ? " *" : ""} - Penguin Circuit`; });
</script>

<div class="app">
  <header class="theme-toolbar" bind:this={header} bind:clientWidth={headerWidth} bind:clientHeight={headerHeight} aria-label="Application bar">
    <a class="joined-control icon-button" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    {#if !tiny}<span class="bar-label brand" use:squares={{min: 4}}>Penguin Circuit</span>{/if}
    {#if oneMenu}
      <MenuButton label="Menu" items={menuItems(ALL_MENUS, context)} onpick={id => commands.run(id, context)} />
    {:else}
      <MenuButton label="File" items={menuItems(FILE_MENU, context)} onpick={id => commands.run(id, context)} />
      <MenuButton label="Edit" items={menuItems(EDIT_MENU, context)} onpick={id => commands.run(id, context)} />
      <MenuButton label="Check" items={menuItems(CHECK_MENU, context)} onpick={id => commands.run(id, context)} />
      <MenuButton label="Demos" items={menuItems(DEMO_MENU, context)} onpick={id => commands.run(id, context)} />
    {/if}
    <nav class="views" aria-label="Views">
      {#each VIEWS as id (id)}
        {@const info = VIEW_INFO[id]}
        {#if compact}
          <button class="icon-button theme-control" class:active={app.view === id} type="button" aria-label={info.label} aria-pressed={app.view === id} onclick={() => { app.view = id; }}><iconify-icon icon={info.icon}></iconify-icon></button>
        {:else}
          <button class="theme-control theme-tab" class:active={app.view === id} type="button" aria-pressed={app.view === id} use:squares={{min: 3}} onclick={() => { app.view = id; }}><iconify-icon icon={info.icon}></iconify-icon>{info.label}</button>
        {/if}
      {/each}
    </nav>
    <div class="bar-fill"></div>
    {#if !narrow}
      <label class="joined-control bar-input sq-5"><input aria-label="Project name" bind:value={app.project.name} onchange={() => { app.dirty = true; }} /></label>
      <div class="bar-slot sq-4"><Dropdown items={FAMILIES.map(([value, label]) => ({value, label}))} bind:value={app.family} ariaLabel="Colour family" /></div>
    {/if}
    <button class="icon-button theme-control" type="button" aria-label="Light or dark mode" onclick={toggleMode}><iconify-icon icon={app.mode === "dark" ? "mdi:weather-night" : "mdi:weather-sunny"}></iconify-icon></button>
    {#if !mini}<button class="icon-button theme-control" type="button" aria-label="Command palette (Ctrl+K)" onclick={() => { paletteOpen = true; }}><iconify-icon icon="mdi:console-line"></iconify-icon></button>{/if}
    <button class="icon-button theme-control" type="button" aria-label="Help" onclick={() => dialogs.show("help")}><iconify-icon icon="mdi:help-circle-outline"></iconify-icon></button>
  </header>
  <main class="view-host">
    {#if viewError}<div class="prose error-text" role="alert">{viewError}</div>{/if}
    {#if View}{#key app.view}<View />{/key}{/if}
  </main>
  <footer class="theme-toolbar status" aria-label="Status">
    <span class="bar-text grow" role="status">{app.message || `${app.project.name}${app.fileName ? ` · ${app.fileName}` : ""}`}</span>
    <span class="bar-text">{app.dirty ? "Unsaved" : "Saved"}</span>
    <span class="bar-text">{secure ? "Save: file dialog" : "Save: download"}</span>
  </footer>
  <ShortcutBar {commands} {context} />
</div>
<CommandPalette {commands} {context} bind:open={paletteOpen} />
<Ask />
<Dialogs bind:this={dialogs} {context} />

<style>
  .views { display: flex; height: var(--full); }
  .view-host { flex: 1; min-height: var(--zero); position: relative; }
  .status .grow { flex: 1; min-width: var(--zero); }
  .brand { color: var(--text); font-family: var(--font-label); letter-spacing: var(--letter-spacing); text-transform: uppercase; }
</style>
