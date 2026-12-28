<script>
  import {onMount} from "svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import AppBar from "./components/AppBar.svelte";
  import ViewBar from "./components/ViewBar.svelte";
  import ObjectsPane from "./components/ObjectsPane.svelte";
  import InfoPane from "./components/InfoPane.svelte";
  import SettingsPane from "./components/SettingsPane.svelte";
  import LayerBar from "./components/LayerBar.svelte";
  import PlayBar from "./components/PlayBar.svelte";
  import StatusBar from "./components/StatusBar.svelte";
  import Viewport from "./components/Viewport.svelte";
  import PromptDialog from "./components/PromptDialog.svelte";
  import HelpDialog from "./components/HelpDialog.svelte";
  import SerialDialog from "./components/SerialDialog.svelte";
  import {store, FAMILIES, THEMES, VIEWS} from "./store/store.svelte.js";
  import {addFiles, fail} from "./lib/actions.js";
  import {loadDemo} from "./lib/demos.js";
  import {handleShortcut} from "./lib/shortcuts.js";

  const LEFT_FRACTION = 0.2, RIGHT_FRACTION = 0.27;  // the side panes' share of a wide window
  const CENTER_MIN_SQUARES = 15;  // the Prepare viewport bar: 11 transform buttons, the overhang toggle and the 3-square View menu
  const LEFT_MIN_SQUARES = 5, RIGHT_MIN_SQUARES = 8;  // the settings rows need a four-square value cell plus a label; the object list needs its numbers

  const SQUARE_PX = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--toolbar-height"));  // the page is styled before this script runs: main.js imports the CSS first

  /**
   * Query. Starting split positions [left pane edge, right pane edge] as fractions of the width: the usual shares, but never
   * narrower than the squares the side panes need, and the left pane gives way before the viewport bar (Prepare: 12 buttons and
   * a 3-square View menu) gets clipped. Reads the square size from the page's CSS; SplitPane snaps the result to whole squares.
   * @param {number} width window width in px
   * @returns {number[]}
   * @example initialSplits(1600) // [0.2, 0.73]
   * @example initialSplits(1100) // about [0.18, 0.72]: the left pane is cut back to its minimum so the viewport bar still fits
   */
  function initialSplits(width) {
    const right = Math.max(RIGHT_FRACTION * width, RIGHT_MIN_SQUARES * SQUARE_PX);
    const leftMost = width - right - CENTER_MIN_SQUARES * SQUARE_PX;
    const left = Math.max(LEFT_MIN_SQUARES * SQUARE_PX, Math.min(LEFT_FRACTION * width, leftMost));
    return [left / width, 1 - right / width];
  }
  const SPLITS = initialSplits(window.innerWidth);
  let anchor = $state(), scene = $state(null), help, serial, dragging = $state(false);
  const params = new URLSearchParams(location.search);

  /**
   * Command. The page-address value of a parameter when it is one of the allowed values; otherwise a notice names the bad value and the
   * fallback is used. Reports through store.notify.
   * @param {string} name parameter name, e.g. "view"
   * @param {string[]} allowed the values it may have
   * @param {*} fallback result when the parameter is absent or not allowed
   * @example pickParam("view", VIEWS, null) // "preview" for ?view=preview; null (and a notice) for ?view=bogus
   */
  function pickParam(name, allowed, fallback) {
    const value = params.get(name);
    if (value === null) return fallback;
    if (allowed.includes(value)) return value;
    store.notify(`Page address: ${name}=${value} is not one of ${allowed.join(", ")}`, "error");
    return fallback;
  }

  onMount(() => {
    window.penguin = {store, get scene() { return scene; }};  // a handle for the browser tests and for curious people in the console
    const theme = pickParam("theme", THEMES, store.theme), family = pickParam("family", FAMILIES, store.family), view = pickParam("view", VIEWS, null);
    store.setTheme(theme, family);
    if (view) store.view = view;
    const demo = params.get("demo");
    if (demo) loadDemo(demo, {preview: view !== "prepare"}).catch(error => fail(error, `Could not open demo ${demo}`));
    const dialog = pickParam("dialog", ["help", "serial"], null);
    if (dialog === "help") help.open();
    if (dialog === "serial") serial.open();
  });

  /**
   * Command. Keyboard shortcuts; ignored while typing in a field, while a dialog is open, and while a dropdown menu is open (the menu owns
   * the arrow keys then). Runs in the capture phase and stops a handled key, so a focused dropdown trigger or button never reacts to it too
   * (Ctrl+Enter must not pop the File menu open, Space must not both play and open the Colour menu).
   */
  function keydown(event) {
    if (document.querySelector("dialog[open]")) return;
    if (event.target.closest?.(".dd")?.querySelector('[aria-expanded="true"]')) return;
    const typing = event.target.closest?.("input, textarea, [contenteditable]");
    handleShortcut(event, {typing: Boolean(typing), scene, help, serial});
  }
  const dragOver = event => { if (event.dataTransfer?.types.includes("Files")) { event.preventDefault(); dragging = true; } };
  const drop = event => { event.preventDefault(); dragging = false; addFiles([...event.dataTransfer.files]); };
</script>

<svelte:window onerror={event => store.notify(`Error: ${event.message}`, "error")} onunhandledrejection={event => store.notify(`Error: ${event.reason?.message ?? event.reason}`, "error")} onkeydowncapture={keydown} ondragover={dragOver} ondragleave={event => { if (!event.relatedTarget) dragging = false; }} ondrop={drop} />

<div class="app">
  <AppBar onhelp={() => help.open()} onserial={() => serial.open()} />
  <div class="main">
    <SplitPane orientation="horizontal" splits={SPLITS} minPanePx={LEFT_MIN_SQUARES * SQUARE_PX}>
      {#snippet children(pane)}
        {#if pane === 0}
          {#if store.view === "prepare"}<ObjectsPane />{:else}<InfoPane />{/if}
        {:else if pane === 1}
          <section class="pane centre" aria-label="Viewport">
            <ViewBar {scene} />
            <div class="stage">
              <div class="slot" bind:this={anchor}></div>
              {#if store.view === "preview"}<LayerBar />{/if}
            </div>
            {#if store.view === "preview"}<PlayBar />{/if}
          </section>
        {:else}
          <SettingsPane />
        {/if}
      {/snippet}
    </SplitPane>
    <Viewport {anchor} bind:scene />
    {#if dragging}<div class="drop" role="status">Drop to add</div>{/if}
  </div>
  <StatusBar />
</div>

<HelpDialog bind:this={help} />
<SerialDialog bind:this={serial} />
<PromptDialog />
<Ask />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; }
  .main { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); margin-bottom: calc(-1 * var(--line-width)); }  /* shares the lines of the bars above and below */
  /* clip, not hidden: a hidden pane can be scrolled by focus() or scrollIntoView, which pushed the bars up 6 px and left the canvas behind */
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); overflow: clip; }
  .stage { flex: 1; min-height: var(--zero); display: flex; margin-top: calc(-1 * var(--line-width)); }
  .slot { flex: 1; min-width: var(--zero); }
  .drop { position: absolute; inset: var(--zero); z-index: var(--overlay-z-index); display: grid; place-items: center; background: var(--modal-scrim); border: calc(2 * var(--line-width)) dashed var(--accent); color: var(--text); font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); pointer-events: none; }
</style>
