<!--
  Floe 95 / Floe 98 shell: wallpaper, desktop icons (My Machine, Waste Bin, then /Desktop), the windows, and the
  taskbar: Begin button, (98: Quick Launch), one button per window, and the tray with the clock. Ctrl+Esc opens the
  Begin menu, Alt+F4 closes the active window (or, on the desktop, asks to shut down), Alt+Space opens the active
  window's menu. Looks: floe.css.
  Props: os, windows (snippet that renders every window)
-->
<script>
  import Wallpaper from "../../os/ui/Wallpaper.svelte";
  import DesktopIcons from "../shared/DesktopIcons.svelte";
  import TaskButtons from "../shared/TaskButtons.svelte";
  import Tray from "../shared/Tray.svelte";
  import BeginMenu from "./BeginMenu.svelte";
  import ShutDownDialog from "./ShutDownDialog.svelte";
  import {desktopEntries, showDesktop, taskbarKeys, binCount, BIN_PATH} from "../shared/commands.js";
  import {isSystemKey} from "../shared/settings.js";

  let {os, windows} = $props();

  const CELL = {w: 75, h: 70};  // desktop icon grid, the 95-style default spacing at 800×600
  const MARGIN = 2;             // px from the screen edge to the first icon cell

  const is98 = $derived(os.skin === "floe98");
  const entries = $derived(desktopEntries(os, [
    {id: "sys:machine", kind: "machine", label: "My Machine", icon: "computer", path: "/"},
    {id: "sys:bin", kind: "bin", label: "Waste Bin", icon: binCount(os) ? "bin-full" : "bin-empty", path: BIN_PATH, drop: true},
  ], {hideExt: true, thumbnails: is98}));
  const quickLaunch = $derived([
    {icon: "app-explorer", tip: os.appName("explorer"), run: () => os.launch("explorer", {path: "/"})},
    {icon: "app-jotter", tip: os.appName("jotter"), run: () => os.launch("jotter")},
    {icon: "app-player", tip: os.appName("player"), run: () => os.launch("player")},
    {icon: "show-desktop", tip: "Show Desktop", run: () => { hiddenByShowDesktop = showDesktop(os, hiddenByShowDesktop); }},
  ]);

  let beginOpen = $state(false), shutdownOpen = $state(false);
  let beginButton = $state();
  let hiddenByShowDesktop = [];

  /** Command. Opens or closes the Begin menu (closing any popup menu first). */
  function toggleBegin() {
    os.closeMenu();
    beginOpen = !beginOpen;
  }

  /** Command. Closes the Begin menu; refocus puts the keyboard back on the Begin button. */
  function closeBegin(refocus) {
    beginOpen = false;
    if (refocus) beginButton?.focus();
  }

  /** Command. Shell-wide keys: Ctrl+Esc, Alt+F4, Alt+Space. */
  function keydown(event) {
    if (!isSystemKey(os, event)) return;
    taskbarKeys(os, event, {onbegin: toggleBegin, onshutdown: () => { shutdownOpen = true; }});
  }
</script>

<svelte:window onkeydown={keydown} />

<div class="shell floe-shell">
  <Wallpaper {os} />
  <DesktopIcons {os} {entries} cell={CELL} margin={MARGIN} binName="Waste Bin" askDelete
    ondesktopprops={() => os.launch("control", {page: "display"})} />
  {@render windows()}
  <div class="taskbar">
    <button type="button" class={["begin-button", {on: beginOpen}]} bind:this={beginButton} aria-expanded={beginOpen}
      data-tip="Click here to begin." onclick={toggleBegin}>
      <img src={os.icon("logo-floe", 16)} alt="" /><b>Begin</b>
    </button>
    {#if is98}
      <div class="grip" aria-hidden="true"></div>
      <div class="quick-launch">
        {#each quickLaunch as item}
          <button type="button" class="quick" data-tip={item.tip} aria-label={item.tip} onclick={item.run}><img src={os.icon(item.icon, 16)} alt="" /></button>
        {/each}
      </div>
      <div class="grip" aria-hidden="true"></div>
    {/if}
    <TaskButtons {os} />
    <Tray {os} />
  </div>
  {#if beginOpen}
    <BeginMenu {os} bottom={os.screenSize.h - os.def.insets.bottom} button={beginButton} onclose={closeBegin}
      onshutdown={() => { shutdownOpen = true; }} />
  {/if}
  {#if shutdownOpen}<ShutDownDialog {os} onclose={() => { shutdownOpen = false; }} />{/if}
</div>

<style>
  .shell { position: absolute; inset: 0; overflow: hidden; }
  .taskbar { position: absolute; left: 0; right: 0; bottom: 0; z-index: 50000; display: flex; align-items: center; }
  .begin-button, .quick { display: flex; align-items: center; flex: none; }
  .begin-button img, .quick img { width: 16px; height: 16px; image-rendering: pixelated; }
  .quick-launch { display: flex; flex: none; }
</style>
