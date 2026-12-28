<!--
  Penguin Retro: the outer Aviary chrome (top bar, menus, dialogs) around the simulated screen.
  The screen keeps its own resolution and is scaled to fit the stage (fit, whole multiples, or actual size).
-->
<script>
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import Modal from "./aviary/svelte/Modal.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {ask} from "./aviary/javascript/ask.svelte.js";
  import {snapSquares} from "./aviary/bar/squares.js";
  import Screen from "./os/Screen.svelte";
  import {Machine} from "./os/machine.svelte.js";
  import {SKINS} from "./os/skins.js";
  import {DEMOS} from "./content/demos.js";
  import {saveFile, openFile, readDataUrl} from "./chrome/files.js";
  import {extOf, FILE_TYPES, uniqueName} from "./os/vfs.js";

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
  const DISK_TYPE = {description: "Penguin Retro disk image", accept: {"application/json": [".pdisk"]}};
  const IMPORT_TYPE = {description: "Text, pictures and tunes", accept: {"text/plain": [".txt", ".tune", ".md", ".ini", ".log"], "image/*": [".png", ".jpg", ".jpeg", ".gif", ".bmp"]}};
  const PREFS_KEY = "penguin-retro-prefs";
  const BEZEL = {side: 22, top: 22, bottom: 34};  // monitor frame around the screen, in screen pixels
  const MENU_SQUARES = 9;                          // outer menus are this many squares wide (their longest label and shortcut)

  const os = new Machine();
  if (import.meta.env.DEV) window.__os = os;  // dev only: test scripts drive the machine directly
  const params = new URLSearchParams(location.search);  // ?theme=light&family=tide (audits and links pick a look)
  const prefs = {...loadPrefs(), ...(params.get("theme") && {mode: params.get("theme")}), ...(params.get("family") && {family: params.get("family")})};
  let mode = $state(prefs.mode ?? "dark");
  let family = $state(prefs.family ?? FAMILIES[0]);
  let scaleMode = $state(prefs.scaleMode ?? "fit");   // "fit" | "integer" | "actual"
  let bezel = $state(prefs.bezel ?? true);
  os.fastBoot = prefs.fastBoot ?? false;
  os.muted = prefs.muted ?? false;
  let diskHandle = null, diskName = $state("my-retro.pdisk");
  let stageW = $state(0), stageH = $state(0);
  let shortcutsModal = $state(), aboutModal = $state();
  let error = $state(null), errorModal = $state();

  /** Query. Saved outer preferences (theme, scale, bezel, boot speed, sound); {} when the browser keeps no storage. */
  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}"); }
    catch (problem) { console.warn("Penguin Retro: preferences not loaded:", problem); return {}; }
  }

  $effect(() => {
    Object.assign(document.documentElement.dataset, {theme: mode, family});
    const saved = {mode, family, scaleMode, bezel, fastBoot: os.fastBoot, muted: os.muted};
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(saved)); }
    catch (problem) { console.warn("Penguin Retro: preferences not saved:", problem); }
  });

  const size = $derived(os.screenSize);
  const frame = $derived(bezel ? BEZEL : {side: 0, top: 0, bottom: 0});
  const outerW = $derived(size.w + 2 * frame.side), outerH = $derived(size.h + frame.top + frame.bottom);

  /**
   * Pure function. Scale of the monitor in the stage.
   *
   * Examples:
   *   fitScale(1000, 700, 800, 600, "fit")     // 1.1666666666666667
   *   fitScale(1700, 1300, 800, 600, "integer") // 2
   *   fitScale(500, 400, 800, 600, "integer")   // 0.625   (smaller than 1x: falls back to fit)
   *   fitScale(500, 400, 800, 600, "actual")    // 1
   */
  function fitScale(stageWidth, stageHeight, width, height, how) {
    if (how === "actual") return 1;
    const fit = Math.min(stageWidth / width, stageHeight / height);
    return how === "integer" && fit >= 1 ? Math.floor(fit) : fit;
  }
  const scale = $derived(stageW && stageH ? fitScale(stageW, stageH, outerW, outerH, scaleMode) : 1);
  const left = $derived(Math.max(0, Math.round((stageW - outerW * scale) / 2)));
  const top = $derived(Math.max(0, Math.round((stageH - outerH * scale) / 2)));

  /** Command. Shows an error in the outer error dialog. */
  function fail(problem) {
    console.error(problem);
    error = problem.message ?? String(problem);
    errorModal.open();
  }

  /** Command. Saves the disk image to the user's computer (again to the same file, unless saveAs). */
  async function saveDisk(saveAs = false) {
    try {
      const handle = await saveFile(diskName, os.exportDisk(), DISK_TYPE, saveAs ? null : diskHandle);
      if (handle) { diskHandle = handle; diskName = handle.name; }
    } catch (problem) { fail(problem); }
  }

  /** Command. Loads a disk image from the user's computer and restarts the running system with it. */
  async function openDisk() {
    try {
      const picked = await openFile(DISK_TYPE);
      if (!picked) return;
      os.importDisk(await picked.file.text());
      diskHandle = picked.handle; diskName = picked.file.name;
    } catch (problem) { fail(problem); }
  }

  /** Command. Puts every system back to its factory disk, after asking. */
  async function newDisk() {
    const answer = await ask("Factory disk", "Put every system back to its factory disk? Unsaved changes on the virtual disk are lost.", [{value: "cancel", label: "Cancel"}, {value: "reset", label: "Reset"}]);
    if (answer !== "reset") return;
    os.resetDisk(); diskHandle = null; diskName = "my-retro.pdisk";
  }

  /** Command. Copies files from the user's computer onto the running system's desktop. */
  async function importFile() {
    try {
      const picked = await openFile(IMPORT_TYPE);
      if (!picked) return;
      const {file} = picked, type = FILE_TYPES[extOf(file.name)];
      if (!type) throw new Error(`Penguin Retro cannot use ${file.name}: it reads text, pictures and tunes.`);
      const data = type === "image" ? await readDataUrl(file) : await file.text();
      const name = uniqueName(file.name, os.fs.list("/Desktop", {hidden: true}).map(node => node.name));
      os.fs.write(`/Desktop/${name}`, data);
      if (os.phase !== "desktop") os.boot(os.skin);
    } catch (problem) { fail(problem); }
  }

  /** Command. Enters or leaves full screen for the whole app. */
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(fail);
  }

  /** Command. The power button: shuts the running system down, or switches a dark machine on. */
  function power() {
    if (os.phase === "desktop") os.shutdown();
    else if (os.phase === "off") os.powerOn();
    else os.phase = "off";
  }

  const systemItems = $derived([
    ...Object.values(SKINS).map(skin => ({value: () => os.boot(skin.id), label: `Start ${skin.name}`, key: skin.style.replace(" desktop", "")})),
    {value: () => os.powerOn(), label: "Boot manager", key: "F9"},
    {value: () => os.phase === "desktop" ? os.shutdown("restart") : os.boot(os.skin), label: "Restart", key: ""},
    {value: power, label: os.phase === "off" ? "Power on" : "Shut down", key: ""},
  ]);
  const diskItems = [
    {value: openDisk, label: "Open disk image…", key: "Ctrl+O"},
    {value: () => saveDisk(false), label: "Save disk image", key: "Ctrl+S"},
    {value: () => saveDisk(true), label: "Save disk image as…", key: "Ctrl+Shift+S"},
    {value: importFile, label: "Copy a file onto the desktop…", key: "Ctrl+I"},
    {value: newDisk, label: "Factory disk…", key: ""},
  ];
  const demoItems = DEMOS.map(demo => ({value: () => os.runDemo(demo), label: demo.name, key: ""}));
  const viewItems = $derived([
    {value: () => scaleMode = "fit", label: "Fit to window", key: scaleMode === "fit" ? "●" : ""},
    {value: () => scaleMode = "integer", label: "Whole-pixel scale", key: scaleMode === "integer" ? "●" : ""},
    {value: () => scaleMode = "actual", label: "Actual size", key: scaleMode === "actual" ? "●" : ""},
    {value: () => bezel = !bezel, label: "Monitor frame", key: bezel ? "✓" : ""},
    {value: () => os.fastBoot = !os.fastBoot, label: "Fast boot", key: os.fastBoot ? "✓" : ""},
    {value: () => os.muted = !os.muted, label: "Mute sound", key: os.muted ? "✓" : ""},
    {value: toggleFullscreen, label: "Full screen", key: "F11"},
    {value: () => mode = mode === "dark" ? "light" : "dark", label: mode === "dark" ? "Light mode" : "Dark mode", key: ""},
    ...FAMILIES.map(value => ({value: () => family = value, label: `Colours: ${value[0].toUpperCase() + value.slice(1)}`, key: family === value ? "●" : ""})),
    {value: () => shortcutsModal.open(), label: "Keyboard shortcuts", key: "F1"},
  ]);

  /** Command. Outer shortcuts; a key the simulated system used (defaultPrevented) is left alone. */
  function keydown(event) {
    if (event.defaultPrevented) return;
    const ctrl = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    const run = action => { event.preventDefault(); action(); };
    if (ctrl && key === "o") run(openDisk);
    else if (ctrl && event.shiftKey && key === "s") run(() => saveDisk(true));
    else if (ctrl && key === "s") run(() => saveDisk(false));
    else if (ctrl && key === "i") run(importFile);
    else if (event.key === "F9") run(() => os.powerOn());
    else if (event.key === "F11") run(toggleFullscreen);
    else if (event.key === "F1") run(() => shortcutsModal.open());
  }

  const SHORTCUTS = [
    ["Ctrl+O", "Open a disk image from your computer"], ["Ctrl+S", "Save the disk image to your computer"],
    ["Ctrl+Shift+S", "Save the disk image under a new name"], ["Ctrl+I", "Copy a file from your computer onto the desktop"],
    ["F9", "Boot manager"], ["F11", "Full screen"], ["F1", "This list"],
    ["Inside a system", "Menu shortcuts work in the focused window (Ctrl+S saves a document there)"],
    ["Alt+letter", "Opens a window menu (95, 98 and 2000s styles)"],
    ["Double-click", "Opens icons; a title bar maximizes (collapses on the classic-Mac style)"],
    ["Right-click", "Context menus on the desktop, icons and taskbar"],
  ];
</script>

<svelte:window onkeydown={keydown} />

{#snippet menuRow(item)}<span class="menu-row"><span class="menu-label">{item.label}</span><span class="menu-key">{item.key}</span></span>{/snippet}
{#snippet menuTrigger(label)}<span class="menu-trigger">{label}</span>{/snippet}

<main class="app">
  <div class="theme-toolbar" aria-label="App bar">
    <button class="icon-button theme-control" type="button" aria-label="Penguin Suite" onclick={() => location.href = "../"}><iconify-icon icon="mdi:penguin"></iconify-icon></button>
    <span class="bar-label joined-control app-name" {@attach snapSquares({min: 4})}>Penguin Retro</span>
    <div class="bar-slot sq-3 menu"><Dropdown actions items={systemItems} ariaLabel="System" menuWidth="calc({MENU_SQUARES} * var(--toolbar-step) + var(--line-width))" onchange={action => action()} item={menuRow}>{#snippet trigger()}{@render menuTrigger("System")}{/snippet}</Dropdown></div>
    <div class="bar-slot sq-2 menu"><Dropdown actions items={diskItems} ariaLabel="Disk" menuWidth="calc({MENU_SQUARES} * var(--toolbar-step) + var(--line-width))" onchange={action => action()} item={menuRow}>{#snippet trigger()}{@render menuTrigger("Disk")}{/snippet}</Dropdown></div>
    <div class="bar-slot sq-3 menu"><Dropdown actions items={demoItems} ariaLabel="Demos" menuWidth="calc({MENU_SQUARES} * var(--toolbar-step) + var(--line-width))" onchange={action => action()} item={menuRow}>{#snippet trigger()}{@render menuTrigger("Demos")}{/snippet}</Dropdown></div>
    <div class="bar-slot sq-2 menu"><Dropdown actions items={viewItems} ariaLabel="View" menuWidth="calc({MENU_SQUARES} * var(--toolbar-step) + var(--line-width))" onchange={action => action()} item={menuRow}>{#snippet trigger()}{@render menuTrigger("View")}{/snippet}</Dropdown></div>
    <div class="bar-fill"></div>
    <span class="joined-control bar-readout status wide-only" role="status" {@attach snapSquares({min: 7})}>{os.def.name} · {size.w}×{size.h} · {Math.round(scale * 100)}%</span>
    <button class="icon-button theme-control narrow-hide" type="button" aria-label={os.muted ? "Sound on" : "Mute"} aria-pressed={os.muted} onclick={() => os.muted = !os.muted}><iconify-icon icon={os.muted ? "mdi:volume-off" : "mdi:volume-high"}></iconify-icon></button>
    <button class="icon-button theme-control narrow-hide" type="button" aria-label="Full screen (F11)" onclick={toggleFullscreen}><iconify-icon icon="mdi:fullscreen"></iconify-icon></button>
    <div class="bar-slot sq-4 medium-hide"><Dropdown items={FAMILIES.map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}))} value={family} ariaLabel="Colour family" onchange={value => family = value} /></div>
    <button class="icon-button theme-control" type="button" aria-label={mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => mode = mode === "dark" ? "light" : "dark"}><iconify-icon icon={mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="icon-button theme-control narrow-hide" type="button" aria-label="Shortcuts (F1)" onclick={() => shortcutsModal.open()}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label={os.phase === "off" ? "Power on" : "Shut down"} onclick={power}><iconify-icon icon="mdi:power"></iconify-icon></button>
  </div>
  <div class="stage" bind:clientWidth={stageW} bind:clientHeight={stageH}>
    <div class={["monitor", {bezel}]} style="left:{left}px;top:{top}px;width:{outerW}px;height:{outerH}px;transform:scale({scale});
      --bezel-side:{frame.side}px;--bezel-top:{frame.top}px;--bezel-bottom:{frame.bottom}px">
      <Screen {os} />
      {#if bezel}<span class={["led", {on: os.phase !== "off"}]} aria-hidden="true"></span><span class="badge" aria-hidden="true">PENGUIN RETRO</span>{/if}
    </div>
  </div>
</main>

<Modal bind:this={shortcutsModal} title="Shortcuts" class="fit" cancel="Close">
  <table class="shortcuts"><tbody>{#each SHORTCUTS as [key, what]}<tr><th>{key}</th><td>{what}</td></tr>{/each}</tbody></table>
</Modal>
<Modal bind:this={errorModal} title="Problem" class="fit" cancel="Close"><p class="error">{error}</p></Modal>
<Ask />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .app-name { color: var(--text); }
  .menu-trigger { flex: 1; text-align: center; }
  .menu :global(.dd) { --dd-menu-max-height: calc(var(--menu-rows) * var(--menu-row-height)); }  /* action menus show every row */
  .app { --menu-rows: 20; }
  .menu-row { display: flex; gap: var(--space-medium); }
  .menu-label { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  .menu-key { color: var(--muted); font-size: var(--font-size-small); }
  .status { color: var(--muted); }
  .stage { flex: 1; min-height: var(--zero); position: relative; overflow: hidden; margin-top: calc(-1 * var(--line-width)); border-top: var(--line-width) solid var(--line); }
  /* The monitor is content, drawn in its own period plastic (not theme chrome). */
  .monitor {
    --plastic: #2b2d31; --plastic-edge: #17181a; --plastic-light: #3d4046; --badge: #8a8f98; --led-off: #3a2a20; --led-on: #4cff6a;
    --corner: 14px; --led-size: 6px; --badge-size: 9px; --badge-tracking: 0.3em;
    position: absolute; transform-origin: 0 0; display: flex; justify-content: center; align-items: flex-start;
    padding: var(--bezel-top) var(--bezel-side) var(--bezel-bottom);
  }
  .monitor.bezel { background: linear-gradient(var(--plastic-light), var(--plastic)); border-radius: var(--corner); box-shadow: inset 0 0 0 var(--line-width) var(--plastic-edge); }
  .led { position: absolute; right: calc(var(--bezel-side) + var(--led-size)); bottom: calc((var(--bezel-bottom) - var(--led-size)) / 2); width: var(--led-size); height: var(--led-size); border-radius: 50%; background: var(--led-off); }
  .led.on { background: var(--led-on); box-shadow: 0 0 var(--led-size) var(--led-on); }
  .badge { position: absolute; left: 0; right: 0; bottom: calc((var(--bezel-bottom) - var(--badge-size)) / 2); text-align: center; font-size: var(--badge-size); line-height: 1; letter-spacing: var(--badge-tracking); color: var(--badge); font-family: var(--font-interface, sans-serif); }
  .shortcuts { border-collapse: collapse; }
  .shortcuts :is(th, td) { padding: var(--space-small) var(--space-medium); border-bottom: var(--line-width) solid var(--line); text-align: left; vertical-align: top; }
  .shortcuts th { font-family: var(--font-code); font-weight: normal; color: var(--accent); white-space: nowrap; }
  .error { margin: var(--zero); white-space: pre-line; }
  /* Narrow windows: the bar keeps its menus and drops shortcuts that the View menu also offers (media queries cannot
     read tokens, so these widths are where the bar's whole squares stop fitting at the 40px unit). */
  @media (max-width: 1280px) { .wide-only { display: none; } }
  @media (max-width: 1000px) { .medium-hide { display: none; } }
  @media (max-width: 820px) { .narrow-hide { display: none; } }
</style>
