<!--
  Floe XB shell: wallpaper, desktop icons (/Desktop, the Waste Bin in the bottom-right corner), the windows, and the
  blue taskbar: the green Begin button, one rounded button per window, and the light-blue tray with the clock.
  The Begin menu has two columns; Turn Off and Log Off ask over a screen that fades to grey; Stand By blacks the
  screen until a key or click. A balloon from the tray greets the first visit to the desktop. Looks: xb.css.
  Ctrl+Esc, Alt+F4 and Alt+Space work as on the other taskbar skins.
  Props: os, windows (snippet that renders every window)
-->
<script module>
  let welcomed = false;  // the welcome balloon shows once per page visit, on the first XB desktop
</script>

<script>
  import Wallpaper from "../../os/ui/Wallpaper.svelte";
  import DesktopIcons from "../shared/DesktopIcons.svelte";
  import TaskButtons from "../shared/TaskButtons.svelte";
  import Tray from "../shared/Tray.svelte";
  import BeginMenu from "./BeginMenu.svelte";
  import ExitDialog from "./ExitDialog.svelte";
  import {desktopEntries, taskbarKeys, binCount, BIN_PATH} from "../shared/commands.js";
  import {isSystemKey} from "../shared/settings.js";

  let {os, windows} = $props();

  const CELL = {w: 76, h: 76};     // desktop icon grid at 1024×768, the 2000s-style spacing
  const MARGIN = 6;                // px from the screen edge to the first icon cell
  const BALLOON_DELAY = 2500;      // ms on the desktop before the welcome balloon rises
  const BALLOON_MS = 12000;        // the balloon hides itself after this long
  const WAKE_GUARD_MS = 400;       // Stand By ignores input this soon after it starts (the click that chose it)

  const entries = $derived(desktopEntries(os, [
    {id: "sys:bin", kind: "bin", label: "Waste Bin", icon: binCount(os) ? "bin-full" : "bin-empty", path: BIN_PATH, drop: true, corner: "end"},
  ], {hideExt: true, thumbnails: true}));
  const trayExtra = $derived([
    {icon: "network", tip: "Local Area Connection\nSpeed: 100.0 Mbps", onclick: () => os.alert({title: "Local Area Connection", icon: "info", message: "Status: Connected\nSpeed: 100.0 Mbps\nPackets sent: 1,995\nPackets received: 2,001"})},
  ]);

  let beginOpen = $state(false), exitMode = $state(null), standby = $state(null), balloon = $state(false);
  let beginButton = $state(), tray = $state();

  $effect(() => {  // the welcome balloon, once
    if (welcomed) return;
    welcomed = true;
    const show = setTimeout(() => { balloon = true; os.sound("notify"); }, BALLOON_DELAY);
    const hide = setTimeout(() => { balloon = false; }, BALLOON_DELAY + BALLOON_MS);
    return () => { clearTimeout(show); clearTimeout(hide); };
  });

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

  /** Command. Stand By: a black screen until the next key or click. */
  function goStandby() { standby = performance.now(); }

  /** Command. Wakes from Stand By (ignoring the input that started it). */
  function wake(event) {
    if (performance.now() - standby < WAKE_GUARD_MS) return;
    event.preventDefault();
    standby = null;
  }

  /** Command. System keys (and waking from Stand By). */
  function keydown(event) {
    if (!isSystemKey(os, event)) return;
    if (standby !== null) return wake(event);
    taskbarKeys(os, event, {onbegin: toggleBegin, onshutdown: () => { exitMode = "turnoff"; }});
  }

  const balloonRight = $derived(tray ? os.screenSize.w - (os.rectOf(tray).x + os.rectOf(tray).w / 2) - 30 : 40);
</script>

<svelte:window onkeydown={keydown} />

<div class="shell xb-shell">
  <div class={["xb-stage", {grey: exitMode}]}>
    <Wallpaper {os} />
    <DesktopIcons {os} {entries} cell={CELL} margin={MARGIN} binName="Waste Bin" askDelete
      ondesktopprops={() => os.launch("control", {page: "display"})} />
    {@render windows()}
    <div class="taskbar">
      <button type="button" class={["begin-button", {on: beginOpen}]} bind:this={beginButton} aria-expanded={beginOpen}
        data-tip="Click here to begin" onclick={toggleBegin}>
        <img src={os.icon("logo-floe", 16)} alt="" /><span>Begin</span>
      </button>
      <TaskButtons {os} />
      <Tray {os} extra={trayExtra} bind:tray />
    </div>
  </div>
  {#if beginOpen}
    <BeginMenu {os} bottom={os.screenSize.h - os.def.insets.bottom} button={beginButton} onclose={closeBegin}
      onlogoff={() => { exitMode = "logoff"; }} onturnoff={() => { exitMode = "turnoff"; }} />
  {/if}
  {#if balloon}
    <button type="button" class="xb-balloon" style="right:{balloonRight}px" onclick={() => { balloon = false; }}>
      <span class="xb-balloon-title"><img src={os.icon("msg-info", 16)} alt="" />Welcome to {os.def.name}</span>
      <span>Your desktop is ready. Click Begin to get started.</span>
      <span class="xb-balloon-x" aria-hidden="true">×</span>
    </button>
  {/if}
  {#if exitMode}<ExitDialog {os} mode={exitMode} onclose={() => { exitMode = null; }} onstandby={goStandby} />{/if}
  {#if standby !== null}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (any key also wakes it: see keydown) -->
    <div class="xb-standby" onpointerdown={wake}></div>
  {/if}
</div>

<style>
  .shell, .xb-stage { position: absolute; inset: 0; overflow: hidden; }
  .xb-stage { --fade: 1.2s; transition: filter var(--fade); }  /* the slow fade to grey behind the exit dialogs */
  .xb-stage.grey { filter: grayscale(1); }
  .taskbar { position: absolute; left: 0; right: 0; bottom: 0; z-index: 50000; display: flex; align-items: center; }
  .begin-button { display: flex; align-items: center; flex: none; }
  .xb-balloon { position: absolute; z-index: 60000; display: flex; flex-direction: column; text-align: left; }
  .xb-balloon-title { display: flex; align-items: center; }
  .xb-standby { position: absolute; inset: 0; z-index: 99000; background: #000; }
</style>
