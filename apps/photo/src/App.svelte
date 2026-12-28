<!--
  Penguin Photo. One top bar; the photo fills the rest. Over the photo: the tool dock with the tool's options (bottom
  centre), the zoom and info clusters (top corners), and a drawer for layers and other panels (right edge). The kit's
  shortcut bar closes the window and the command palette opens on Ctrl/Cmd+K.
-->
<script>
  import {onMount, tick} from "svelte";
  import TopBar from "./ui/TopBar.svelte";
  import CanvasView from "./ui/CanvasView.svelte";
  import ToolDock from "./ui/ToolDock.svelte";
  import OptionsBar from "./ui/OptionsBar.svelte";
  import ZoomCluster from "./ui/ZoomCluster.svelte";
  import InfoCluster from "./ui/InfoCluster.svelte";
  import Drawer from "./ui/Drawer.svelte";
  import Toast from "./ui/Toast.svelte";
  import StartScreen from "./ui/StartScreen.svelte";
  import DialogHost from "./ui/DialogHost.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {app, activeEditor, notify, openDialog} from "./state/app.svelte.js";
  import {fitView} from "./commands/view.js";
  import {registry, currentContext} from "./commands/registry.js";
  import {selectTool} from "./tools/registry.js";
  import {openDemo} from "./commands/file.js";
  import {installWindowEvents} from "./state/windowEvents.js";

  let context = $derived(currentContext());
  let hasDocument = $derived(app.editors.length > 0);
  let body = $state(), dockHeight = $state(0);
  const INFO_FITS_SQUARES = 20;  // the zoom cluster (6 squares) and the full info cluster (up to 14) side by side: with less room the info cluster is left out
  let squareStep = $state(Infinity);  // one square's step in pixels, measured on mount (Infinity: nothing is narrow until it is known)

  /**
   * Query. The pixel width of one square's step (token --toolbar-step), measured on a probe element since the token is a calc().
   *
   * @returns {number}
   * @example measureSquareStep() // 39 (when --toolbar-height is 40px and --line-width 1px)
   */
  function measureSquareStep() {
    const probe = document.createElement("div");
    probe.style.width = "var(--toolbar-step)";
    document.body.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width;
  }
  const DOCK_FITS_SQUARES = 21;  // the tool dock's usual width (about 20 squares) plus a margin: with less room beside the drawer, the dock spans the whole width and the drawer stops above it
  let dockSpans = $derived(app.panel && (app.viewportSize.w - app.insets.right) / squareStep < DOCK_FITS_SQUARES);
  let showInfo = $derived((app.viewportSize.w - app.insets.right) / squareStep >= INFO_FITS_SQUARES);

  $effect(() => {  // the colour family and mode live on the page root
    document.documentElement.dataset.theme = app.theme;
    document.documentElement.dataset.family = app.family;
  });

  $effect(() => {  // what the docked clusters and the drawer cover: fit and centre keep the photo clear of it
    const open = hasDocument && app.panel, bottom = hasDocument ? dockHeight : 0;
    void [app.activeIndex, app.editors.length, app.viewportSize.w];
    tick().then(() => {
      const drawer = body?.querySelector(".drawer"), corner = body?.querySelector(".corner");
      app.insets = {top: corner ? corner.getBoundingClientRect().height : 0, left: 0, bottom, right: open && drawer ? drawer.getBoundingClientRect().width : 0};
      const editor = activeEditor();  // a document is fitted once, as soon as the free area is known
      const measured = hasDocument && corner && bottom > 0 && (!open || drawer);  // fitting before the clusters exist would ignore them
      if (editor && measured && !editor.fitted && app.viewportSize.w > 0) { editor.fitted = true; fitView(editor); }
    });
  });

  onMount(() => {
    squareStep = measureSquareStep();
    const stopKeys = registry.listen(() => currentContext());
    const stopEvents = installWindowEvents();
    openFromAddress().catch(error => { notify(error.message, "error"); throw error; });
    return () => { stopKeys(); stopEvents(); };
  });

  /**
   * Command (async). Act on the page address so a view can be opened directly: ?demo=<id>, ?tool=<id>, ?dialog=<id>.
   * (?theme, ?family and ?panel are read by the app state.)
   */
  async function openFromAddress() {
    const params = new URLSearchParams(location.search);
    if (params.has("demo")) await openDemo(params.get("demo"));
    if (params.has("tool")) selectTool(params.get("tool"));
    if (params.has("dialog")) openDialog(params.get("dialog"), params.has("props") ? JSON.parse(params.get("props")) : {});
  }
</script>

<div class="app">
  <TopBar />
  <main class="photo-area" bind:this={body} style:--drawer-bottom={dockSpans ? `${dockHeight}px` : "0px"}>
    <CanvasView />
    {#if !hasDocument}<StartScreen />{/if}
    {#if hasDocument}
      <Drawer />
      <div class="corner start"><ZoomCluster /></div>
      {#if showInfo}<div class="corner end" style:right={app.panel ? "var(--drawer-width)" : "var(--zero)"}><InfoCluster /></div>{/if}
      <div class="dock-row" style:right={app.panel && !dockSpans ? "var(--drawer-width)" : "var(--zero)"}>
        <div class="dock-stack" bind:clientHeight={dockHeight}><OptionsBar /><ToolDock /></div>
      </div>
    {/if}
    <Toast />
  </main>
  <ShortcutBar commands={registry} {context} />
</div>
<CommandPalette commands={registry} {context} bind:open={app.paletteOpen} />
<Ask />
<DialogHost />

<style>
  .dock-row { position: absolute; left: var(--zero); bottom: var(--zero); display: flex; justify-content: center; pointer-events: none; z-index: var(--cluster-layer); }
  .dock-row > * { pointer-events: auto; }
  .corner { position: absolute; top: var(--zero); display: flex; z-index: var(--cluster-layer); }  /* the zoom and info clusters sit in the photo's top corners, flush under the top bar */
  .corner.start { left: var(--zero); }
  .dock-stack { display: flex; flex-direction: column; width: fit-content; max-width: var(--full); min-width: var(--zero); }
  .dock-stack > :global(.options) { contain: inline-size; }  /* the options bar takes the dock's width and never widens it */
  .dock-stack > :global(.theme-toolbar + .theme-toolbar) { margin-top: calc(-1 * var(--line-width)); }
</style>
