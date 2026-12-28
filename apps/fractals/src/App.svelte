<script>
  import {onMount} from "svelte";
  import {app} from "./store.svelte.js";
  import {session, handles, notify} from "./session.svelte.js";
  import {history, commit, undo, redo, resetHistory} from "./history.svelte.js";
  import {createRegistry} from "./aviary/javascript/commands.js";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import {squares} from "./aviary/bar/squares.js";
  import Viewport from "./ui/Viewport.svelte";
  import Inspector from "./ui/Inspector.svelte";
  import Timeline from "./ui/Timeline.svelte";
  import MenuButton from "./ui/MenuButton.svelte";
  import ExportDialog from "./ui/ExportDialog.svelte";
  import {FORMULAS} from "./engine/formulas.js";
  import {DEMOS, buildScene} from "./demos.js";
  import {FLYTHROUGH} from "./flythrough.js";
  import {
    newDocument, openFile, saveScene, saveAnimation, loadDocument, addKeyframe, togglePlay, resetCamera, levelCamera, setCameraMode, addBookmark,
    loadBookmarks, loadSettings, saveSettings, surfaceDistance, gotoKeyframe, flyTo,
  } from "./actions.svelte.js";
  import {formatNumber} from "./ui/format.js";
  import {LIGHTING} from "./engine/presets.js";
  import {parseDocument} from "./engine/document.js";
  import {lookAt, sub} from "./engine/camera.js";

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
  const FAMILY_ITEMS = FAMILIES.map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}));
  const THEME_KEY = "penguin-fractals-theme";
  /** Fraction of the work area the inspector takes when the app opens; the split snaps to whole squares. */
  const INSPECTOR_SPLIT = 0.7;
  /** Fraction of the window height the viewport keeps when the timeline is open. */
  const TIMELINE_SPLIT = 0.8;
  /** Fewest pixels a pane may shrink to. */
  const MIN_PANE_PX = 160;
  /** Below this window width the inspector goes under the picture (it needs about 320 px for its rows). */
  const NARROW_PX = 720;
  /** Fraction of the work area the picture keeps when the inspector sits under it. */
  const STACKED_SPLIT = 0.45;

  /**
   * Query. The theme saved in this browser: {mode, family}, or {} when none is saved. It is read before the first draw,
   * because the effect that saves the theme runs at startup and would otherwise overwrite the saved choice with the defaults.
   * A failure to read is shown in the status bar.
   *
   * @returns {{mode?: string, family?: string}}
   */
  function readSavedTheme() {
    try {
      const text = localStorage.getItem(THEME_KEY);
      return text ? JSON.parse(text) : {};
    } catch (error) {
      notify(`The saved theme could not be read: ${error.message}`, true);
      return {};
    }
  }

  const params = new URLSearchParams(location.search);
  const saved = readSavedTheme();
  loadSettings();  // before the first draw, for the same reason as the theme: the effect below saves the settings at startup
  let mode = $state(params.get("theme") ?? saved.mode ?? "dark");
  let family = $state(params.get("family") ?? saved.family ?? "nocturne");
  let paletteOpen = $state(false);
  let exportDialog;
  let horizontalSplit = $state([INSPECTOR_SPLIT]);
  let stackedSplit = $state([STACKED_SPLIT]);
  let innerWidth = $state(window.innerWidth);
  let narrow = $derived(innerWidth < NARROW_PX);
  let verticalSplit = $state([TIMELINE_SPLIT]);

  const commands = createRegistry();
  const context = $derived({mode: app.scene.camera.mode, playing: app.animation.playing, keys: app.keyframes.length});

  const FILE_ITEMS = [
    {value: "new", label: "New scene"},
    {value: "open", label: "Open…", keys: ["Mod", "O"]},
    {value: "save", label: "Save scene", keys: ["Mod", "S"]},
    {value: "saveAnimation", label: "Save animation", keys: ["Mod", "Shift", "S"]},
    {value: "exportImage", label: "Export image…", keys: ["Mod", "E"]},
    {value: "exportVideo", label: "Export video…", keys: ["Mod", "Shift", "E"]},
  ];
  const DEMO_ITEMS = [...DEMOS.map(demo => ({value: demo.id, label: demo.name})), {value: FLYTHROUGH.id, label: FLYTHROUGH.name, note: "Animation"}];
  const FILE_ACTIONS = {
    new: () => newDocument(), open: openFile, save: saveScene, saveAnimation,
    exportImage: () => openExport("image"), exportVideo: () => openExport("video"),
  };

  /** Command. Opens the export dialog for a kind. */
  function openExport(kind) {
    session.exportKind = kind;
    exportDialog.open();
  }

  /** Command. Loads a demo by id; the fly-through also sets its keyframes and starts playing. */
  async function loadDemo(id) {
    const demo = DEMOS.find(item => item.id === id);
    if (demo) { loadDocument({scene: buildScene(demo.view)}); notify(`${demo.name}: ${demo.note}`); return; }
    if (id !== FLYTHROUGH.id) throw new Error(`Unknown demo "${id}".`);
    loadDocument(FLYTHROUGH.build());
    notify(FLYTHROUGH.note);
    togglePlay();
  }

  /** Command. Puts the keyboard focus on the picture, so the shortcuts (Space, W A S D) reach the app after a menu closes. */
  const focusView = () => handles.canvas?.focus();

  /** Command. Switches light and dark. */
  const toggleMode = () => { mode = mode === "dark" ? "light" : "dark"; };

  commands.register(
    {id: "play", label: "Play or pause animation", group: "Animation", icon: "mdi:play", keys: ["Space"], hint: () => app.animation.playing ? "Pause" : "Play", state: () => app.animation.playing, run: togglePlay},
    {id: "keyframe", label: "Add keyframe", group: "Animation", icon: "mdi:rhombus-split-outline", keys: ["K"], hint: "Keyframe", run: addKeyframe},
    {id: "bookmark", label: "Bookmark this view", group: "View", icon: "mdi:bookmark-plus-outline", keys: ["B"], hint: "Bookmark", run: addBookmark},
    {id: "undo", label: "Undo", group: "Edit", icon: "mdi:undo", keys: ["Mod", "Z"], hint: false, enabled: () => history.undoCount > 0, run: () => undo()},
    {id: "redo", label: "Redo", group: "Edit", icon: "mdi:redo", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], hint: false, enabled: () => history.redoCount > 0, run: () => redo()},
    {id: "open", label: "Open file", group: "File", icon: "mdi:folder-open-outline", keys: ["Mod", "O"], hint: false, run: openFile},
    {id: "save", label: "Save scene", group: "File", icon: "mdi:content-save-outline", keys: ["Mod", "S"], hint: false, run: saveScene},
    {id: "saveAnimation", label: "Save animation", group: "File", icon: "mdi:movie-open-outline", keys: ["Mod", "Shift", "S"], hint: false, run: saveAnimation},
    {id: "exportImage", label: "Export image", group: "File", icon: "mdi:image-outline", keys: ["Mod", "E"], hint: false, run: () => openExport("image")},
    {id: "exportVideo", label: "Export video", group: "File", icon: "mdi:video-outline", keys: ["Mod", "Shift", "E"], hint: false, run: () => openExport("video")},
    {id: "mode", label: "Switch orbit and fly camera", group: "Camera", icon: "mdi:rotate-orbit", keys: ["C"], hint: ctx => ctx.mode === "orbit" ? "Fly" : "Orbit", run: () => setCameraMode(app.scene.camera.mode === "orbit" ? "fly" : "orbit")},
    {id: "level", label: "Level the horizon", group: "Camera", icon: "mdi:format-horizontal-align-center", keys: ["L"], hint: false, run: levelCamera},
    {id: "home", label: "Home view", group: "Camera", icon: "mdi:home-outline", keys: ["Home"], hint: false, run: resetCamera},
    {id: "timeline", label: "Show or hide timeline", group: "View", icon: "mdi:timeline-outline", keys: ["T"], hint: false, state: () => session.timeline, run: () => { session.timeline = !session.timeline; }},
    {id: "theme", label: "Switch light and dark", group: "View", icon: "mdi:theme-light-dark", keys: ["Mod", "Shift", "L"], hint: false, state: () => mode === "dark" ? "Dark" : "Light", run: toggleMode},
    {id: "move", label: "Move the camera", group: "Camera", keys: ["W"], hint: "Move (W A S D)", native: true},
    {id: "turn", label: "Turn or orbit", group: "Camera", keys: ["Drag"], hint: "Turn", native: true},
    {id: "zoom", label: "Zoom", group: "Camera", keys: ["Wheel"], hint: "Zoom", native: true},
    ...DEMO_ITEMS.map(item => ({id: `demo-${item.value}`, label: item.label, group: "Demos", icon: "mdi:flask-outline", run: () => loadDemo(item.value)})),
  );

  $effect(() => { Object.assign(document.documentElement.dataset, {theme: mode, family}); });
  $effect(() => {
    try { localStorage.setItem(THEME_KEY, JSON.stringify({mode, family})); } catch (error) { notify(`The theme could not be saved in this browser: ${error.message}`, true); }
  });
  $effect(() => {  // keep render settings in this browser; the effect reruns on any setting change
    JSON.stringify(app.settings);
    saveSettings();
  });

  const stats = $derived(app.stats);
  const reference = $derived(FORMULAS[app.scene.a].boundRadius || 1);
  const zoomText = $derived(stats.surfaceD > 0 ? `×${formatNumber(reference / stats.surfaceD, 0.1)}` : "×1.0");
  const depthText = $derived(stats.surfaceD > 0 ? Number(stats.surfaceD.toPrecision(3)).toExponential(1).replace("e+0", "e0") : "-");

  onMount(() => {
    loadBookmarks();
    const wanted = params.get("demo");
    const known = wanted === null || wanted === FLYTHROUGH.id || DEMOS.some(demo => demo.id === wanted);
    loadDemo(known ? wanted ?? DEMOS[0].id : DEMOS[0].id);
    if (!known) notify(`There is no demo called "${wanted}". Choose one from the Demos menu.`, true);
    applyViewParams();
    if (params.get("tab")) session.tab = params.get("tab");
    if (params.get("export")) queueMicrotask(() => openExport(params.get("export")));
    if (params.get("commands")) paletteOpen = true;
    if (params.get("timeline") === "0") session.timeline = false;
    const stop = commands.listen(() => context);
    resetHistory();
    window.penguinFractals = {app, session, handles, commands, loadDemo, openExport, gotoKeyframe, flyTo, surfaceDistance};
    return stop;
  });

  /**
   * Command. Applies view overrides from the page address: eye=x,y,z and target=x,y,z place the camera; n.<name>, pa.<name>
   * and pb.<name> set numbers and formula parameters; palette, trap, lighting and fractal pick presets. Lets a link open an exact view.
   */
  function applyViewParams() {
    const scene = app.scene;
    const list = text => text.split(",").map(Number);
    if (params.get("lighting") in LIGHTING) { Object.assign(scene.n, LIGHTING[params.get("lighting")].n); scene.colors = {...LIGHTING[params.get("lighting")].colors}; scene.lighting = params.get("lighting"); }
    for (const [key, value] of params) {
      if (key.startsWith("n.")) scene.n[key.slice(2)] = Number(value);
      else if (key.startsWith("pa.")) scene.pa[key.slice(3)] = Number(value);
      else if (key.startsWith("pb.")) scene.pb[key.slice(3)] = Number(value);
    }
    for (const key of ["palette", "trap"]) if (params.get(key)) scene[key] = params.get(key);
    for (const key of ["samples", "maxSteps", "shadowSteps", "resolution"]) if (params.get(key)) app.settings[key] = Number(params.get(key));
    if (params.get("deMode")) scene.deMode = Number(params.get("deMode"));
    if (params.get("eye") || params.get("target")) {
      const eye = params.get("eye") ? list(params.get("eye")) : [...scene.camera.pos];
      const target = params.get("target") ? list(params.get("target")) : [0, 0, 0];
      scene.camera = {...scene.camera, pos: eye, quat: lookAt(eye, target), pivot: Math.hypot(...sub(eye, target))};
    }
    if (params.get("mode")) scene.camera.mode = params.get("mode");
    commit();
  }

  /** Command. A file dropped on the window opens like Open. */
  async function drop(event) {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    try { loadDocument(parseDocument(await file.text())); notify(`Opened ${file.name}.`); } catch (error) { notify(`${file.name} could not be opened: ${error.message}`, true); }
  }
</script>

<svelte:window bind:innerWidth ondragover={event => event.preventDefault()} ondrop={drop} />

<main class="fractals" class:narrow>
  <div class="theme-toolbar" aria-label="App bar">
    <a class="joined-control icon-button back-link" href="../" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control narrow-hide" use:squares={{min: 3}}>Penguin Fractals</span>
    <div class="bar-slot sq-3"><MenuButton label="Files" items={FILE_ITEMS} onselect={value => FILE_ACTIONS[value]()} afterselect={focusView} wide={8} /></div>
    <div class="bar-slot sq-3"><MenuButton label="Demos" items={DEMO_ITEMS} onselect={loadDemo} afterselect={focusView} wide={11} /></div>
    <div class="bar-fill"></div>
    <div class="bar-slot sq-3 narrow-hide"><Dropdown items={FAMILY_ITEMS} value={family} ariaLabel="Colour family" onchange={value => { family = value; }} /></div>
    <button class="icon-button theme-control" type="button" aria-label={mode === "dark" ? "Light mode" : "Dark mode"} onclick={toggleMode}><iconify-icon icon={mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Command palette" onclick={() => { paletteOpen = true; }}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
  </div>
  <div class="theme-toolbar" aria-label="Camera bar">
    <button class="theme-control theme-tab sq-2" class:active={app.scene.camera.mode === "orbit"} type="button" aria-pressed={app.scene.camera.mode === "orbit"} onclick={() => setCameraMode("orbit")}>Orbit</button>
    <button class="theme-control theme-tab sq-2" class:active={app.scene.camera.mode === "fly"} type="button" aria-pressed={app.scene.camera.mode === "fly"} onclick={() => setCameraMode("fly")}>Fly</button>
    <button class="icon-button theme-control narrow-hide" type="button" aria-label="Level horizon" onclick={levelCamera}><iconify-icon icon="mdi:format-horizontal-align-center"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Home view" onclick={resetCamera}><iconify-icon icon="mdi:home-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Bookmark this view" onclick={addBookmark}><iconify-icon icon="mdi:bookmark-plus-outline"></iconify-icon></button>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Undo" disabled={history.undoCount === 0} onclick={() => undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Redo" disabled={history.redoCount === 0} onclick={() => redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Export image" onclick={() => openExport("image")}><iconify-icon icon="mdi:image-outline"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={session.timeline} type="button" aria-label="Timeline" aria-pressed={session.timeline} onclick={() => { session.timeline = !session.timeline; }}><iconify-icon icon="mdi:timeline-outline"></iconify-icon></button>
  </div>

  <div class="work">
    <!-- One tree in both cases (a single pane when the timeline is hidden), so the view and its renderer are never rebuilt. -->
    <SplitPane orientation="vertical" splits={session.timeline ? verticalSplit : []} onchange={splits => { if (session.timeline) verticalSplit = splits; }} snapFrom="end" minPanePx={MIN_PANE_PX}>
      {#snippet children(pane)}
        {#if pane === 0}
          {@render workspace()}
        {:else}
          <Timeline />
        {/if}
      {/snippet}
    </SplitPane>
  </div>

  <div class="theme-toolbar status-bar" aria-label="Status">
    <span class="joined-control bar-readout sq-3" role="status" aria-label="Renderer">{session.backend ? session.backend.toUpperCase() : "…"}</span>
    <span class="joined-control bar-readout sq-4" role="status" aria-label="Image size and resolution scale">{stats.width ? `${stats.width}×${stats.height} ${Math.round(stats.scale * 100)}%` : "-"}</span>
    <span class="joined-control bar-readout sq-2" role="status" aria-label="Frames per second">{stats.fps ? `${Math.round(stats.fps)} fps` : "-"}</span>
    <span class="joined-control bar-readout sq-3" role="status" aria-label="Samples">{stats.samples !== undefined ? `${stats.samples} / ${app.settings.samples}` : "-"}</span>
    <span class="joined-control bar-readout sq-3" role="status" aria-label="Zoom">{zoomText}</span>
    <span class="joined-control bar-readout sq-3" role="status" aria-label="Distance to the surface">d {depthText}</span>
    <span class="bar-text bar-fill notice" class:error={session.noticeIsError} role="status" aria-live="polite">{session.notice}</span>
  </div>
  <ShortcutBar {commands} {context} />
</main>

<CommandPalette {commands} {context} bind:open={paletteOpen} />
<ExportDialog bind:this={exportDialog} />

{#snippet workspace()}
  <SplitPane orientation={narrow ? "vertical" : "horizontal"} splits={narrow ? stackedSplit : horizontalSplit} onchange={splits => { if (narrow) stackedSplit = splits; else horizontalSplit = splits; }} snapFrom="end" minPanePx={MIN_PANE_PX}>
    {#snippet children(pane)}
      {#if pane === 0}
        <Viewport />
      {:else}
        <Inspector />
      {/if}
    {/snippet}
  </SplitPane>
{/snippet}
