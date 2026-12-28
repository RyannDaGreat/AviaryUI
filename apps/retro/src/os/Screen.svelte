<!--
  The simulated screen: a fixed-resolution box (os.screenSize) that App.svelte scales to fit. Shows the phase:
  boot manager, boot sequence, desktop (the skin's shell with its windows), shutdown, or a dark switched-off screen.
  Also draws what floats above everything: the popup menu, the drag outline, the minimize animation, tooltips and
  the screensaver.
-->
<script>
  import Window from "./Window.svelte";
  import PopupMenu from "./ui/PopupMenu.svelte";
  import ZoomRect from "./ui/ZoomRect.svelte";
  import OsTooltip from "./ui/OsTooltip.svelte";
  import {SHELLS} from "../skins/index.js";
  import {schemeStyle} from "./schemes.js";
  import BootManager from "../boot/BootManager.svelte";
  import Boot from "../boot/Boot.svelte";
  import Shutdown from "../boot/Shutdown.svelte";
  import PowerOff from "../boot/PowerOff.svelte";
  import Saver from "./screensavers/Saver.svelte";

  let {os, style = ""} = $props();

  const SAVER_CHECK_MS = 1000;
  const Shell = $derived(SHELLS[os.skin]);
  const size = $derived(os.screenSize);

  /** Pure function. True if the event target is a text field, where plain keys type instead of running shortcuts. */
  function inTextField(event) {
    return event.target.closest?.("input, textarea, [contenteditable]") !== null;
  }

  const EDIT_KEYS = new Set(["a", "c", "x", "v", "z", "y"]);  // Ctrl+ select all, copy, cut, paste, undo, redo

  /**
   * Pure function. True for an editing shortcut typed in a one-line input (a rename box, an address bar): the field
   * edits its own text instead of running the window's menu command (Select All would select every file).
   * Example: fieldEditKey({target: inputElement, ctrlKey: true, key: "a"}) // true
   */
  function fieldEditKey(event) {
    return !!event.target.closest?.("input") && (event.ctrlKey || event.metaKey) && EDIT_KEYS.has(event.key.toLowerCase());
  }

  /** Command. Routes keys: menu shortcuts of the focused window (plain keys only outside text fields). */
  function keydown(event) {
    os.lastInput = performance.now();
    if (os.saverActive) { os.saverActive = false; event.preventDefault(); return; }
    if (fieldEditKey(event)) return;
    if (inTextField(event) && !event.ctrlKey && !event.metaKey && !event.altKey && !/^F\d+$/.test(event.key)) return;
    os.handleKey(event);
  }

  /** Command. A press outside the open popup menu (and outside its menu bar) closes it. */
  function pointerdown(event) {
    os.lastInput = performance.now();
    if (os.saverActive) { os.saverActive = false; event.preventDefault(); event.stopPropagation(); return; }
    if (os.popup && !event.target.closest(".r-menu") && !(os.popup.bar && os.popup.bar.contains(event.target))) os.closeMenu();
  }

  $effect(() => {  // screensaver: start after the idle time set in the control panel
    const timer = setInterval(() => {
      const saver = os.settings.screensaver;
      if (os.phase === "desktop" && saver.id !== "none" && performance.now() - os.lastInput > saver.minutes * 60000) os.saverActive = true;
    }, SAVER_CHECK_MS);
    return () => clearInterval(timer);
  });
</script>

<!-- When focus fell back to the page (a removed field had it), keys still belong to the focused window. -->
<svelte:window onkeydown={event => { if (document.activeElement === document.body && os.phase === "desktop") keydown(event); }} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (the screen routes keys and outside clicks for the whole simulated system) -->
<div class="os" data-skin={os.skin} data-phase={os.phase} role="application" aria-label="{os.def.name} screen" bind:this={os.screenEl}
  style="width:{size.w}px;height:{size.h}px;{schemeStyle(os.skin, os.settings)}{style}"
  onkeydown={keydown} onpointerdowncapture={pointerdown} onpointermove={() => { os.lastInput = performance.now(); }}>
  {#if os.phase === "manager"}
    <BootManager {os} />
  {:else if os.phase === "boot"}
    <Boot {os} />
  {:else if os.phase === "desktop"}
    <Shell {os}>
      {#snippet windows()}
        {#each os.windows as win (win.id)}<Window {os} {win} />{/each}
      {/snippet}
    </Shell>
  {:else if os.phase === "shutdown"}
    <Shutdown {os} />
  {:else}
    <PowerOff {os} />
  {/if}

  {#if os.popup}
    {#key os.popup}
      <div class="r-popup-layer"><PopupMenu {os} items={os.popup?.items ?? []} x={os.popup?.x ?? 0} y={os.popup?.y ?? 0} minWidth={os.popup?.minWidth ?? 0} onpick={() => os.closeMenu()} /></div>
    {/key}
  {/if}
  {#if os.outline}<div class="r-drag-outline" style="left:{os.outline.x}px;top:{os.outline.y}px;width:{os.outline.w}px;height:{os.outline.h}px"></div>{/if}
  {#if os.zoomRect}<ZoomRect {os} />{/if}
  <OsTooltip {os} />
  {#if os.saverActive}<Saver {os} />{/if}
</div>
