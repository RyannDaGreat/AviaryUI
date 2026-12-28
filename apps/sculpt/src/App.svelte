<!--
  Penguin Sculpt. Layout: the model fills the window. Chrome is five docked groups of squares, nothing else:
  top-left (hub, name, menus), top-right (undo, redo, look of the app), the brush rail on the left edge, the inspector
  sliding over the right side, and the dock along the bottom edge where the brush size and view live.
-->
<script>
  import {onMount, tick} from "svelte";
  import {Viewport, webglAvailable} from "./render/viewport.js";
  import {Editor} from "./lib/editor.js";
  import {createActions} from "./lib/actions.js";
  import {buildCommands, tip} from "./lib/commands.js";
  import {DEMOS} from "./geometry/demos.js";
  import {FAMILIES, look, selectBrush, settings, ui} from "./lib/state.svelte.js";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import ActionMenu from "./ui/ActionMenu.svelte";
  import BrushRail from "./ui/BrushRail.svelte";
  import Dock from "./ui/Dock.svelte";
  import Inspector from "./ui/Inspector.svelte";
  import HelpDialog from "./ui/HelpDialog.svelte";

  const START_DEMO = "penguin";  // the suite mascot  // what a visitor sees first: a finished sculpt, not an empty ball
  const NARROW_WINDOW_PX = 900;  // below this the inspector starts closed: it would cover most of the model
  const THEME_KEY = "penguin-sculpt-theme";
  const params = new URLSearchParams(location.search);
  const SHAPES = ["sphere", "cube", "cylinder", "torus", "plane"];

  const editor = new Editor();
  const actions = createActions(editor);
  let host = $state(), viewport = $state.raw(null), help = $state(), paletteOpen = $state(false);
  const commands = buildCommands({editor, actions, openers: {help: () => help.open()}});

  const fileItems = [{value: "open", label: "Open file"}, {value: "save", label: "Save session"}, {value: "image", label: "Save image"}];
  const newItems = SHAPES.map(s => ({value: s, label: s[0].toUpperCase() + s.slice(1)}));
  const demoItems = DEMOS.map(d => ({value: d.id, label: d.name}));
  const exportItems = [{value: "obj", label: "OBJ mesh"}, {value: "stl", label: "STL mesh"}, {value: "glb", label: "GLB model"}];
  const familyItems = FAMILIES.map(f => ({value: f, label: f[0].toUpperCase() + f.slice(1)}));
  const FILE_ACTIONS = {open: () => actions.open(), save: () => actions.saveSession(), image: () => actions.saveImage()};

  /** Command. Remember the colour choice; storage can be blocked (private window), which is reported, not fatal. */
  function remember(theme) {
    try { localStorage.setItem(THEME_KEY, JSON.stringify(theme)); } catch (error) { console.warn("Could not remember the colour choice:", error.message); }
  }
  /** Query. The remembered colour choice, if storage allows. */
  function recall() {
    try { return JSON.parse(localStorage.getItem(THEME_KEY) ?? "null"); } catch (error) { console.warn("Could not read the colour choice:", error.message); return null; }
  }

  /** Command. Apply URL parameters (so a check can open a given view): theme, family, tab, brush, dyntopo, look, demo, shape. */
  function applyParams() {
    const saved = recall();
    ui.mode = params.get("theme") ?? saved?.mode ?? ui.mode;
    ui.family = params.get("family") ?? saved?.family ?? ui.family;
    if (params.get("tab")) ui.panel = params.get("tab");
    if (params.get("panel") === "0" || innerWidth < NARROW_WINDOW_PX) ui.panelOpen = false;
    if (params.get("brush")) selectBrush(params.get("brush"));
    if (params.get("dyntopo") === "1") settings.dyntopo = true;
    for (const axis of ["x", "y", "z"]) if (params.get(`sym${axis}`) === "1") settings.symmetry[axis] = true;
    if (params.get("kind")) look.kind = params.get("kind");
    if (params.get("matcap")) look.matcap = params.get("matcap");
    if (params.get("wire") === "1") look.wireframe = true;
    if (params.get("help") === "1") tick().then(() => help.open());
    if (params.get("palette") === "1") paletteOpen = true;
  }

  onMount(() => {
    applyParams();
    if (!webglAvailable()) { ui.noWebgl = true; return; }  // nothing can be drawn: say so (below) instead of leaving an empty page
    viewport = new Viewport(host, {editor, settings, onStats: stats => { ui.fps = stats.fps; }, onStrokeEnd: entry => editor.strokeDone(entry),
      undo: () => editor.undo(), redo: () => editor.redo(), discardStroke: entry => editor.discardStroke(entry)});
    editor.attach(viewport);
    editor.newPrimitive("sphere");
    const start = params.get("shape") ? actions.newShape(params.get("shape")) : actions.demo(params.get("demo") ?? START_DEMO);
    window.__sculpt = {editor, viewport, settings, look, ui, commands};  // handle for automated checks
    const stopKeys = commands.listen();
    const stopDrop = ["dragover", "drop"].map(name => { const handler = event => { event.preventDefault(); const file = event.dataTransfer?.files?.[0]; if (name === "drop" && file) actions.openDropped(file); }; addEventListener(name, handler); return () => removeEventListener(name, handler); });
    start.then(() => { window.__sculptReady = true; });
    return () => { stopKeys(); stopDrop.forEach(stop => stop()); viewport.dispose(); };
  });

  $effect(() => {
    document.documentElement.dataset.theme = ui.mode;
    document.documentElement.dataset.family = ui.family;
    remember({mode: ui.mode, family: ui.family});
    if (!viewport) return;
    const wireColor = getComputedStyle(document.documentElement).getPropertyValue("--text").trim();
    viewport.setView({wireframe: look.wireframe, floor: look.floor, wireColor, turntable: look.turntable});
  });
  $effect(() => {
    if (!viewport) return;
    viewport.setMaterial({kind: look.kind, matcap: look.matcap, color: [...look.color], roughness: look.roughness, metalness: look.metalness, clearcoat: look.clearcoat,
      clearcoatRoughness: look.clearcoatRoughness, sheen: look.sheen, vertexColors: look.vertexColors, flatShading: look.flatShading, maskOpacity: look.maskOpacity});
  });
  $effect(() => { if (viewport) viewport.setEnvironment(look.environment); });
</script>

<div class="app">
  <div class="stage" bind:this={host}></div>

  <div class="cluster top-left">
    <div class="theme-toolbar" role="toolbar" aria-label="Penguin Sculpt">
      <a class="joined-control icon-button hub" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
      <span class="bar-label joined-control sq-4 hide-860">Penguin Sculpt</span>
      <div class="bar-slot sq-3"><ActionMenu label="File" items={fileItems} onpick={value => FILE_ACTIONS[value]()} /></div>
      <div class="bar-slot sq-3"><ActionMenu label="New" items={newItems} onpick={value => actions.newShape(value)} /></div>
      <div class="bar-slot sq-4"><ActionMenu label="Demos" items={demoItems} onpick={value => actions.demo(value)} /></div>
      <div class="bar-slot sq-3"><ActionMenu label="Export" items={exportItems} onpick={value => actions.exportAs(value)} /></div>
    </div>
  </div>

  <div class="cluster top-right">
    <div class="theme-toolbar" role="toolbar" aria-label="Edit and appearance">
      <button class="icon-button theme-control" type="button" aria-label="Undo" title={tip(commands.get("undo"))} disabled={!ui.canUndo} onclick={() => commands.run("undo")}><iconify-icon icon="mdi:undo"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Redo" title={tip(commands.get("redo"))} disabled={!ui.canRedo} onclick={() => commands.run("redo")}><iconify-icon icon="mdi:redo"></iconify-icon></button>
      <div class="bar-slot sq-4 hide-1100"><Dropdown items={familyItems} bind:value={ui.family} ariaLabel="Colour family" /></div>
      <button class="icon-button theme-control" type="button" aria-label={ui.mode === "dark" ? "Light mode" : "Dark mode"} title={tip(commands.get("mode"))} onclick={() => commands.run("mode")}><iconify-icon icon={ui.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Command palette" title="Commands (Ctrl K)" onclick={() => { paletteOpen = true; }}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
      <button class="icon-button theme-control hide-1100" type="button" aria-label="Help" title={tip(commands.get("help"))} onclick={() => commands.run("help")}><iconify-icon icon="mdi:help-circle-outline"></iconify-icon></button>
      <button class="icon-button theme-control" class:active={ui.panelOpen} type="button" aria-pressed={ui.panelOpen} aria-label="Side panel" title={tip(commands.get("inspector"))} onclick={() => commands.run("inspector")}><iconify-icon icon="mdi:dock-right"></iconify-icon></button>
    </div>
  </div>

  <div class="cluster left-edge"><BrushRail {commands} /></div>
  {#if ui.panelOpen}<div class="cluster right-edge"><Inspector {commands} {actions} /></div>{/if}

  {#if ui.message}
    <div class="status theme-toolbar" role={ui.error ? "alert" : "status"} class:error={ui.error}><span class="bar-text">{ui.message}</span></div>
  {/if}
  {#if ui.noWebgl}
    <div class="busy" role="alert">
      <div class="notice">
        <div class="theme-toolbar"><span class="bar-label">3D graphics are not available</span></div>
        <div class="theme-toolbar"><span class="bar-text">This browser could not start WebGL, which sculpting needs.</span></div>
        <div class="theme-toolbar"><span class="bar-text">Turn on hardware acceleration in the browser settings, or try another browser.</span></div>
      </div>
    </div>
  {/if}
  {#if ui.busy}
    <div class="busy"><div class="theme-toolbar" role="status"><span class="bar-label"><iconify-icon class="spin" icon="mdi:loading"></iconify-icon>{ui.busy}</span></div></div>
  {/if}

  {#if viewport}<Dock {commands} {viewport} />{/if}
</div>

<CommandPalette {commands} bind:open={paletteOpen} />
<HelpDialog bind:this={help} {commands} />
<Ask />
