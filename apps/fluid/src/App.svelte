<script>
  import {onMount} from "svelte";
  import {Studio} from "./state/studio.svelte.js";
  import {SCENES} from "./scenes/index.js";
  import {TOOLS, TOOL} from "./state/brush.js";
  import {loadUserPresets, storeUserPresets} from "./state/presets.js";
  import {openFile, TYPES} from "./io/files.js";
  import BarDropdown from "./ui/BarDropdown.svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Modal from "./aviary/svelte/Modal.svelte";
  import {squares} from "./aviary/bar/squares.js";
  import {scrollEdges} from "./aviary/javascript/scroll-edges.js";
  import BrushBar from "./ui/BrushBar.svelte";
  import SidePanel from "./ui/SidePanel.svelte";
  import ParamRow from "./ui/ParamRow.svelte";

  const studio = new Studio();
  const query = new URLSearchParams(location.search);
  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"].map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}));
  const CLEAR_ACTIONS = [
    {value: "dye", label: "Clear dye (C)"},
    {value: "velocity", label: "Still the fluid"},
    {value: "walls", label: "Clear walls"},
    {value: "sources", label: "Remove sources"},
    {value: "all", label: "Clear all (X)"},
  ];
  const DEMOS = SCENES.map(s => ({value: s.id, label: s.name}));
  const SIZE_STEP = 1.25;  // [ and ] scale the brush by this factor
  const IMPORT_DENSITY = {key: "importDensity", label: "Paint thickness", def: 1.5, lo: 0.1, hi: 6, step: 0.05, min: 0};  // negative pigment is not a colour
  const SETTINGS_KEY = "penguin-fluid.ui";

  let canvas = $state();
  let stage = $state();
  let mode = $state("dark");
  let family = $state("nocturne");
  let panelOpen = $state(true);
  let panelTab = $state(query.get("tab") ?? "fluid");  // ?tab= and ?dialog= open a view directly (links and the UI checks)
  const NARROW = 800;  // px: below this the canvas needs the whole width, so the settings pane starts closed and, when opened, lies over the canvas
  const PANEL_SQUARES = 10;  // the settings pane opens wide enough for its five tabs
  let splits = $state([1 - (PANEL_SQUARES * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--toolbar-height")) - 1) + 1) / Math.max(innerWidth, NARROW)]);  // a window opened narrow still gets a sane split when it is widened later
  let userPresets = $state(loadUserPresets());
  let slotWidth = $state(0);  // width of the split's canvas pane; the canvas lies over it
  let viewWidth = $state(innerWidth);
  let cursor = $state(null);  // {x, y} in stage px while the pointer is over the canvas
  let helpModal, importModal, presetModal, errorModal;
  let importFile = $state(null);
  let importOptions = $state({as: "dye", fit: "cover", density: 1.5});
  let presetName = $state("");

  const radiusPx = $derived(stage ? studio.brush.size / 100 * stage.clientHeight : 0);
  const demoName = $derived(SCENES.find(s => s.id === studio.demo)?.name ?? "Demos");

  /** Query. Saved theme and panel choices (a per-browser convenience; blocked storage leaves the defaults and logs why). */
  function loadSettings() {
    try {
      return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    } catch (error) {
      console.warn("Saved view settings are unavailable:", error);
      return {};
    }
  }
  const saved = loadSettings();
  mode = query.get("theme") ?? saved.mode ?? "dark";
  family = query.get("family") ?? saved.family ?? "nocturne";
  const narrow = $derived(viewWidth < NARROW);
  panelOpen = innerWidth < NARROW ? false : saved.panelOpen ?? true;

  $effect(() => {
    Object.assign(document.documentElement.dataset, {theme: mode, family});
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({mode, family, panelOpen: narrow ? saved.panelOpen : panelOpen}));  // a phone's closed panel does not change the desktop choice
    } catch (error) {
      console.warn("Cannot keep view settings in this browser:", error);
    }
  });

  $effect(() => { if (studio.error) errorModal?.open(); });

  /**
   * Command. Run a UI action; a failure is shown in the error dialog and logged, never swallowed.
   *
   * @param {() => any} action
   */
  async function run(action) {
    try {
      await action();
    } catch (error) {
      console.error(error);
      studio.error = error.message ?? String(error);
    }
  }

  /**
   * Command. A Clear menu choice.
   *
   * @param {string} what
   */
  function clearAction(what) {
    if (what === "sources") return studio.clearSources();
    if (what === "all") {
      studio.record("Clear all", {field: true, emitters: true});
      studio.fluid.clear({dye: true, velocity: true, walls: true});
      studio.emitters = [];
      studio.setDemo(null);
      studio.redrawNeeded = true;
      return;
    }
    studio.clearFields({[what]: true}, CLEAR_ACTIONS.find(a => a.value === what).label.replace(/ \(.\)$/, ""));
  }

  /** Command. Pick an image file, then ask how to pour it in. */
  async function chooseImage() {
    const file = await openFile(TYPES.image);
    if (!file) return;
    importFile = file;
    importModal.open();
  }

  /** Command. Keep the current settings as a named preset in this browser. */
  function keepPreset() {
    const name = presetName.trim() || `Preset ${userPresets.length + 1}`;
    userPresets = [...userPresets, studio.presetOf(name)];
    studio.notice = storeUserPresets($state.snapshot(userPresets)) ? `Kept preset ${name}` : `Preset ${name} kept until this page closes (browser storage is blocked)`;
    presetModal.close();
  }

  /**
   * Command. Delete a kept preset.
   *
   * @param {number} index
   */
  function deletePreset(index) {
    userPresets = userPresets.filter((_, i) => i !== index);
    storeUserPresets($state.snapshot(userPresets));
  }

  /** Command. Full screen on, or off. */
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  }

  /**
   * Command. Keyboard shortcuts (not while typing in a field or while a dialog is open).
   *
   * @param {KeyboardEvent} e
   */
  function shortcut(e) {
    if (e.target.closest?.("input, textarea, [contenteditable], dialog[open]") || document.querySelector("dialog[open]")) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    const act = action => { e.preventDefault(); run(action); };
    if (mod && k === "z") return act(() => e.shiftKey ? studio.redo() : studio.undo());
    if (mod && k === "y") return act(() => studio.redo());
    if (mod && k === "s") return act(() => studio.saveScene());
    if (mod && k === "o") return act(() => studio.openScene());
    if (mod || e.altKey) return;
    const tool = TOOLS.find(t => t.key === e.key);
    if (tool) return act(() => studio.setTool(tool.id));
    const keys = {
      " ": () => studio.playing = !studio.playing,
      ".": () => { studio.playing = false; studio.stepOnce = true; },
      "[": () => studio.brush.size = +(studio.brush.size / SIZE_STEP).toFixed(2),
      "]": () => studio.brush.size = +(studio.brush.size * SIZE_STEP).toFixed(2),
      c: () => clearAction("dye"),
      x: () => clearAction("all"),
      i: chooseImage,
      p: () => studio.snapshotPng(),
      r: () => studio.toggleRecording(),
      f: toggleFullscreen,
      "\\": () => panelOpen = !panelOpen,
      "?": () => helpModal.open(),
    };
    if (keys[e.key] ?? keys[k]) act(keys[e.key] ?? keys[k]);
  }

  onMount(() => {
    window.addEventListener("keydown", shortcut);
    const dialog = {help: helpModal, preset: presetModal, import: importModal}[query.get("dialog")];
    dialog?.open();
    window.addEventListener("unhandledrejection", e => { studio.error = e.reason?.message ?? String(e.reason); });
    return () => window.removeEventListener("keydown", shortcut);
  });

  /**
   * Svelte action. Start the fluid on its canvas once it is in the page.
   *
   * @param {HTMLCanvasElement} node
   */
  function startFluid(node) {
    // Boot once the canvas has its final size (the split pane lays out a frame later): a demo painted into a
    // 1-pixel-wide grid would be smeared across the whole tank when the grid is resized.
    const ready = () => node.clientWidth > 1 && node.clientHeight > 1 && (!panelOpen || narrow || slotWidth > 0);
    const observer = new ResizeObserver(() => {
      if (!ready() || studio.ready) return;
      observer.disconnect();
      try {
        studio.warp = Number(query.get("warp") ?? 1);
        studio.playing = query.get("play") !== "0";
        studio.attach(node);
        if (import.meta.env.DEV) window.studio = studio;
        studio.loadDemo(query.get("scene") ?? SCENES[0].id);
      } catch (error) {
        studio.error = error.message;
        console.error(error);
      }
    });
    observer.observe(node);
    return {destroy: () => { observer.disconnect(); studio.detach(); }};
  }

  /**
   * Pure function. Seconds as m:ss.
   *
   * @param {number} s
   * @returns {string}
   *
   * @example clock(75.4) // "1:15"
   */
  function clock(s) {
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  }

  /**
   * Command. Pointer down on the canvas: capture it and start a stroke.
   *
   * @param {PointerEvent} e
   */
  function down(e) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({preventScroll: true});
    studio.pointerDown(e);
  }

  /**
   * Command. Pointer move over the canvas: follow with the brush ring, extend the stroke.
   *
   * @param {PointerEvent} e
   */
  function move(e) {
    const r = stage.getBoundingClientRect();
    cursor = {x: e.clientX - r.left, y: e.clientY - r.top, pen: e.pointerType === "pen" ? Math.max(0.05, e.pressure) : 1};
    for (const ev of e.getCoalescedEvents?.() ?? [e]) studio.pointerMove(ev);
  }
</script>


<svelte:window bind:innerWidth={viewWidth} />

<main class="app" style:--sheet-squares={PANEL_SQUARES}>
  <header class="theme-toolbar scroll-edges" aria-label="App bar" use:scrollEdges>
    <a class="joined-control icon-button hub" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control app-name" use:squares={{min: 4}}>Penguin Fluid</span>
    <button class="theme-control icon-button" type="button" aria-label="New empty tank" onclick={() => run(() => studio.newScene())}><iconify-icon icon="mdi:file-outline"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Open scene (Ctrl+O)" onclick={() => run(() => studio.openScene())}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Save scene (Ctrl+S)" onclick={() => run(() => studio.saveScene())}><iconify-icon icon="mdi:content-save-outline"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Import image (I)" onclick={() => run(chooseImage)}><iconify-icon icon="mdi:image-plus-outline"></iconify-icon></button>
    <div class="bar-slot sq-6">
      <BarDropdown items={DEMOS} value={studio.demo} ariaLabel="Demo scenes" onchange={id => run(() => studio.loadDemo(id))}>
        {#snippet trigger()}<iconify-icon icon="mdi:play-box-multiple-outline" aria-hidden="true"></iconify-icon><span class="dd-trigger-label">{demoName}</span>{/snippet}
      </BarDropdown>
    </div>
    <button class="theme-control icon-button" type="button" aria-label="Undo (Ctrl+Z)" disabled={!studio.undoCount} onclick={() => run(() => studio.undo())}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Redo (Ctrl+Shift+Z)" disabled={!studio.redoCount} onclick={() => run(() => studio.redo())}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <div class="bar-fill"></div>
    <button class="theme-control icon-button" type="button" aria-label={studio.playing ? "Pause (Space)" : "Play (Space)"} aria-pressed={!studio.playing} onclick={() => studio.playing = !studio.playing}><iconify-icon icon={studio.playing ? "mdi:pause" : "mdi:play"}></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Step one frame (.)" onclick={() => { studio.playing = false; studio.stepOnce = true; }}><iconify-icon icon="mdi:step-forward"></iconify-icon></button>
    <div class="bar-slot sq-3">
      <BarDropdown items={CLEAR_ACTIONS} value={null} ariaLabel="Clear" onchange={what => run(() => clearAction(what))}>
        {#snippet trigger()}<iconify-icon icon="mdi:broom" aria-hidden="true"></iconify-icon><span class="dd-trigger-label">Clear</span>{/snippet}
      </BarDropdown>
    </div>
    <button class="theme-control icon-button" type="button" aria-label="Snapshot PNG (P)" onclick={() => run(() => studio.snapshotPng())}><iconify-icon icon="mdi:camera-outline"></iconify-icon></button>
    <button class="theme-control icon-button" class:recording={studio.recording} type="button" aria-label={studio.recording ? "Stop recording (R)" : "Record video (R)"} aria-pressed={studio.recording}
      onclick={() => run(() => studio.toggleRecording())}><iconify-icon icon={studio.recording ? "mdi:stop" : "mdi:record-circle-outline"}></iconify-icon></button>
    <div class="bar-slot sq-4"><BarDropdown items={FAMILIES} value={family} ariaLabel="Colour family" onchange={v => family = v} /></div>
    <button class="theme-control icon-button" type="button" aria-label={mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => mode = mode === "dark" ? "light" : "dark"}><iconify-icon icon={mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Settings panel (\)" aria-pressed={panelOpen} onclick={() => panelOpen = !panelOpen}><iconify-icon icon="mdi:dock-right"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Full screen (F)" onclick={toggleFullscreen}><iconify-icon icon="mdi:fullscreen"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Shortcuts (?)" onclick={() => helpModal.open()}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
  </header>
  <BrushBar {studio} />
  <div class="work">
    <!-- One canvas for the app's life: toggling the panel or resizing only moves it, so the fluid keeps running. -->
    <div class="stage" bind:this={stage} style:width={panelOpen && !narrow && slotWidth ? `${slotWidth}px` : null}>
      <canvas bind:this={canvas} use:startFluid tabindex="-1" aria-label="Fluid canvas: drag to paint"
        onpointerdown={down} onpointermove={move} onpointerup={e => studio.pointerUp(e)} onpointercancel={e => studio.pointerUp(e)}
        onpointerleave={() => cursor = null} oncontextmenu={e => e.preventDefault()}></canvas>
      {#if cursor}
        <div class="ring" style:left={`${cursor.x}px`} style:top={`${cursor.y}px`} style:width={`${2 * radiusPx * (0.35 + 0.65 * cursor.pen)}px`} style:height={`${2 * radiusPx * (0.35 + 0.65 * cursor.pen)}px`}></div>
      {/if}
    </div>
    {#if panelOpen && narrow}
      <div class="sheet"><SidePanel {studio} bind:tab={panelTab} {userPresets} onsavepreset={() => { presetName = ""; presetModal.open(); }} ondeletepreset={deletePreset} /></div>
    {:else if panelOpen}
      <SplitPane orientation="horizontal" bind:splits snapFrom="end">
        {#snippet children(pane)}
          {#if pane === 0}<div class="stage-slot" bind:clientWidth={slotWidth}></div>{:else}<SidePanel {studio} bind:tab={panelTab} {userPresets} onsavepreset={() => { presetName = ""; presetModal.open(); }} ondeletepreset={deletePreset} />{/if}
        {/snippet}
      </SplitPane>
    {/if}
  </div>
  <footer class="theme-toolbar scroll-edges" aria-label="Status bar" use:scrollEdges>
    <span class="joined-control bar-readout sq-3" title="Frames per second">{studio.fps.toFixed(0)} fps</span>
    <span class="joined-control bar-readout sq-4" title="Flow grid">{studio.sizes.sim.join("×")}</span>
    <span class="joined-control bar-readout sq-4" title="Dye grid">{studio.sizes.dye.join("×")}</span>
    <span class="joined-control bar-readout sq-3" title="Tool">{TOOL[studio.brush.tool].label}</span>
    <span class="bar-text status-notice" role="status">{studio.notice}</span>
    <div class="bar-fill"></div>
    {#if studio.recording}<span class="joined-control bar-readout sq-3 rec" title="Recording">● {clock(studio.recordSeconds)}</span>{/if}
    <span class="joined-control bar-readout sq-3" title="Fingers or pens down">{studio.pointers} touch</span>
    <span class="joined-control bar-readout sq-3" title="Simulation">{studio.playing ? "Running" : "Paused"}</span>
  </footer>
</main>

<Modal bind:this={helpModal} title="Keyboard shortcuts" cancel="Close">
  <div class="keys">
    {#each [["1 – 9", "Tools: ink, paint, smoke, fire, glow, stir, wall, eraser, source"], ["[  ]", "Brush smaller / larger"], ["Space", "Pause / play"], [".", "Step one frame"],
      ["Ctrl+Z", "Undo"], ["Ctrl+Shift+Z", "Redo"], ["Ctrl+S", "Save scene"], ["Ctrl+O", "Open scene"], ["I", "Import image"], ["P", "Snapshot PNG"], ["R", "Record video"],
      ["C", "Clear dye"], ["X", "Clear all"], ["F", "Full screen"], ["\\", "Settings panel"], ["?", "This list"]] as [key, what]}
      <kbd>{key}</kbd><span>{what}</span>
    {/each}
  </div>
  <p class="note">Paint with several fingers at once; a pen's pressure sets the size and amount. Drag with the Source tool to aim a fountain.</p>
</Modal>

<Modal bind:this={importModal} title="Import image" class="fit">
  <div class="tiles" role="radiogroup" aria-label="Pour the image in as">
    {#each [["dye", "Paint", "mdi:palette"], ["glow", "Glow", "mdi:creation"], ["walls", "Walls", "mdi:wall"]] as [value, word, icon]}
      <button class="theme-control tile" type="button" role="radio" aria-checked={importOptions.as === value} class:active={importOptions.as === value} onclick={() => importOptions.as = value}><iconify-icon icon={icon}></iconify-icon>{word}</button>
    {/each}
    {#each [["cover", "Fill", "mdi:image-filter-center-focus"], ["contain", "Fit", "mdi:fit-to-screen-outline"], ["stretch", "Stretch", "mdi:arrow-expand-all"]] as [value, word, icon]}
      <button class="theme-control tile" type="button" role="radio" aria-checked={importOptions.fit === value} class:active={importOptions.fit === value} onclick={() => importOptions.fit = value}><iconify-icon icon={icon}></iconify-icon>{word}</button>
    {/each}
  </div>
  <div class="dialog-rows"><ParamRow spec={IMPORT_DENSITY} value={importOptions.density} onchange={v => importOptions.density = v} /></div>
  {#if importOptions.as === "walls"}<p class="note">Walls: the opaque shapes of a cut-out, or the dark shapes of a picture.</p>{/if}
  <p class="note">{importFile?.name ?? ""}</p>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={() => { importModal.close(); run(() => studio.importImage(importFile, $state.snapshot(importOptions))); }}>Pour in</button>{/snippet}
</Modal>

<Modal bind:this={presetModal} title="Keep preset" class="fit">
  <label class="theme-toolbar framed name-field"><span class="bar-label">Name</span><span class="bar-field"><input bind:value={presetName} placeholder={`Preset ${userPresets.length + 1}`} aria-label="Preset name"
    onkeydown={e => { if (e.key === "Enter") { e.preventDefault(); keepPreset(); } }} /></span></label>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={keepPreset}>Keep</button>{/snippet}
</Modal>

<Modal bind:this={errorModal} title="Something went wrong" class="fit" cancel="Close" onclose={() => studio.error = null}>
  <p class="error">{studio.error}</p>
</Modal>

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .work { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); margin-bottom: calc(-1 * var(--line-width)); }  /* shares the bars' lines above and below */
  .stage { position: absolute; inset: var(--zero); overflow: hidden; background: var(--canvas); cursor: none; z-index: 1; }  /* over the empty canvas pane, under the divider */
  .stage-slot { position: absolute; inset: var(--zero); }
  .sheet { position: absolute; top: var(--zero); bottom: var(--zero); right: var(--zero); z-index: 2; max-width: var(--full); background: var(--background);
    width: calc(var(--sheet-squares) * (var(--toolbar-height) - var(--line-width)) + var(--line-width)); border-left: var(--line-width) solid var(--line); }  /* a narrow window: the settings pane lies over the canvas, as wide as its split would be, never wider than the window */
  canvas { display: block; width: var(--full); height: var(--full); touch-action: none; outline: none; }
  .ring { position: absolute; transform: translate(-50%, -50%); border-radius: 50%; pointer-events: none;
    box-shadow: 0 0 0 var(--line-width) #ffffffb3, 0 0 0 calc(2 * var(--line-width)) #00000066; }  /* white on a dark halo: visible over any picture */
  .hub { display: grid; place-items: center; color: var(--text); background: var(--panel); text-decoration: none; height: var(--full); }
  .hub:hover { background: var(--hover); }
  .hub iconify-icon { transform: scale(var(--button-icon-scale)); }  /* the kit scales icons in buttons; this link is the hub button */
  .app-name { justify-content: center; color: var(--text); font-family: var(--font-label); }
  :global(.dd-trigger) .dd-trigger-label { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
  .recording { color: var(--color-error); }
  .rec { color: var(--color-error); }
  .status-notice { flex: 0 1 auto; }
  .keys { display: grid; grid-template-columns: max-content 1fr; gap: var(--space-small) var(--space-large); align-items: baseline; }
  kbd { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--accent); white-space: nowrap; }
  .note { margin: var(--space-medium) var(--zero) var(--zero); color: var(--muted); font-size: var(--font-size-small); line-height: 1.5; }
  .error { margin: var(--zero); color: var(--color-error); white-space: pre-wrap; overflow-wrap: anywhere; max-width: var(--modal-width); }
  .tiles { display: grid; grid-template-columns: repeat(3, var(--tile-size)); gap: var(--tile-gap); }
  .tile { flex-direction: column; justify-content: center; gap: var(--space-small); width: var(--tile-size); height: var(--tile-size); padding: var(--zero);
    border: var(--line-width) solid var(--line); border-radius: var(--zero); outline: none; }
  .tile:is(:hover, :focus) { border-color: var(--strong-line); }
  .tile.active { color: var(--accent); border-color: var(--accent); }
  .dialog-rows { display: flex; flex-direction: column; margin-top: calc(var(--tile-gap) + var(--line-width)); }
  .name-field { width: calc(8 * var(--toolbar-step) + var(--line-width)); }
</style>
