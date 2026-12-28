<!--
  Penguin Sprite: a pixel-art and sprite-animation editor. The page is one frame of bars and panes on the Aviary grid:
  app bar, tool options, then the tool column, the canvas over the timeline, and the palette, layers and preview panes.
-->
<script>
  import {onMount} from "svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import Menu from "./components/Menu.svelte";
  import ToolBox from "./components/ToolBox.svelte";
  import OptionsBar from "./components/OptionsBar.svelte";
  import CanvasView from "./components/CanvasView.svelte";
  import PalettePanel from "./components/PalettePanel.svelte";
  import LayersPanel from "./components/LayersPanel.svelte";
  import PreviewPanel from "./components/PreviewPanel.svelte";
  import Timeline from "./components/Timeline.svelte";
  import Dialogs from "./components/Dialogs.svelte";
  import {ed, ui, refs, FAMILIES, applyLook, param} from "./lib/app.svelte.js";
  import {DEMOS, demoById} from "./demos/index.js";
  import {MENUS, commandForEvent, run, isEnabled} from "./lib/commands.js";
  import {pixelToHex} from "./lib/color.js";
  import {report, blankProject, openDropped} from "./lib/project_io.js";

  const SIDE_SQUARES = 8;  // the right-hand panes are this many squares wide at the start
  const TOOL_COLUMN_SQUARES = 2;
  const SQUARE_STEP_PX = 39;  // the starting split is a fraction of the window, and the panes then snap to whole squares: this only picks the first guess
  const SIDE_MIN_WINDOW_PX = 1000;  // narrower windows start with a narrower side column
  const NARROW_SIDE_SQUARES = 6;
  const sideSquares = innerWidth < SIDE_MIN_WINDOW_PX ? NARROW_SIDE_SQUARES : SIDE_SQUARES;
  const mainWidth = innerWidth - TOOL_COLUMN_SQUARES * SQUARE_STEP_PX;
  const START_TIMELINE_SQUARES = 9;  // the timeline starts this many squares tall
  let sideSplits = $state([1 - (sideSquares * SQUARE_STEP_PX) / mainWidth]);
  let leftSplits = $state([1 - (START_TIMELINE_SQUARES * SQUARE_STEP_PX) / Math.max(innerHeight - 5 * SQUARE_STEP_PX, 1)]);
  let sideColumnSplits = $state([0.3, 0.62]);
  let canvasView = $state();
  let hover = $state(null);

  const familyItems = FAMILIES.map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}));
  const demoItems = DEMOS.map(demo => ({value: demo.id, label: demo.name}));
  let demoChoice = $state(undefined);
  const title = $derived(`${ed.doc.name}${ed.doc.dirty ? " *" : ""}`);
  const frameText = $derived(`${ed.frame + 1}/${ed.doc.frames.length}`);
  const doc = $derived(ed.doc);

  $effect(() => { applyLook(); });
  $effect(() => { refs.canvas = canvasView; });
  $effect(() => { document.title = `${title} - Penguin Sprite`; });

  /** Query. Whether a key event belongs to a text field or an open dialog, which then own the keys. */
  const keysOwned = event => event.target.closest?.("input, textarea, select, [contenteditable], dialog[open]");

  /** Command. Run the command whose shortcut was pressed (Enter and Space leave buttons alone: they click them, except Enter while pixels are floating). */
  function onkeydown(event) {
    if (event.defaultPrevented || keysOwned(event)) return;
    const found = commandForEvent(event);
    if (!found) return;
    if (["Enter", " "].includes(event.key) && event.target.closest?.("button, a")) return;
    if (!isEnabled(found.id)) return;  // a disabled command leaves the key to the browser (arrows scroll)
    event.preventDefault();
    run(found.id, event);
  }

  /** Command. After a menu's Paste the closed menu button has focus and would swallow Enter (it opens the menu): Enter drops the floating pixels instead. */
  function dropOnEnterFromMenu(event) {
    if (event.key !== "Enter" || !ed.floating || !event.target.matches?.('.dd-trigger[aria-expanded="false"]')) return;
    event.preventDefault();
    event.stopPropagation();
    run("commit", event);
  }

  /** Command. A file dropped on the page opens (a project) or imports (an image). */
  function ondropfile(event) {
    event.preventDefault();
    const [file] = event.dataTransfer?.files ?? [];
    if (file) openDropped(file);
  }

  /** Command. Warn before the page closes with unsaved work. */
  function onbeforeunload(event) {
    if (!doc.dirty) return;
    event.preventDefault();
  }

  onMount(async () => {
    window.penguinSprite = {ed, ui, refs};  // a handle for automated checks and the browser console
    const blank = param("blank");  // ?blank=WxH starts an empty sprite
    try {
      ed.open(blank ? blankProject(...blank.split("x").map(Number)) : demoById(param("demo") ?? DEMOS[0].id).build());
      ed.doc.dirty = false;
      const tool = param("tool");
      if (tool) ed.tool = tool;
      const frame = param("frame");
      if (frame) ed.frame = Math.max(0, Math.min(Number(frame), ed.doc.frames.length - 1));
      const zoom = param("zoom");
      if (zoom) setTimeout(() => refs.canvas?.zoomTo(Number(zoom)), 0);
      const open = param("dialog");
      if (open) setTimeout(() => refs.dialogs[open].open(), 0);
    } catch (error) {
      await report("start the app", error);
    }
  });
</script>

<svelte:window {onkeydown} onkeydowncapture={dropOnEnterFromMenu} {onbeforeunload} ondragover={event => event.preventDefault()} ondrop={ondropfile} />

<div class="app theme-layout">
  <div class="theme-toolbar" aria-label="App bar">
    <a class="joined-control icon-button home" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control sq-4 app-name">Penguin Sprite</span>
    {#each MENUS as menu}
      <div class="bar-slot sq-3"><Menu label={menu.name} ids={menu.items} /></div>
    {/each}
    <div class="bar-slot sq-3">
      <Dropdown items={demoItems} bind:value={demoChoice} ariaLabel="Demos" menuWidth="calc(8 * var(--toolbar-step) + var(--line-width))" onchange={id => { demoChoice = undefined; run(`demo:${id}`); }}>
        {#snippet trigger()}<span class="dd-trigger-label">Demos</span>{/snippet}
        {#snippet item(it)}<span class="demo-row"><span>{it.label}</span></span>{/snippet}
      </Dropdown>
    </div>
    <span class="joined-control bar-readout title" role="status" aria-label="Document">{title}</span>
    <button class="icon-button theme-control" type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!isEnabled("undo")} onclick={() => run("undo")}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!isEnabled("redo")} onclick={() => run("redo")}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <div class="bar-slot sq-4"><Dropdown items={familyItems} bind:value={ui.family} ariaLabel="Colour family" /></div>
    <button class="icon-button theme-control" type="button" aria-label={ui.mode === "dark" ? "Light mode" : "Dark mode"} title={ui.mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => (ui.mode = ui.mode === "dark" ? "light" : "dark")}>
      <iconify-icon icon={ui.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Keyboard shortcuts" title="Shortcuts (?)" onclick={() => run("shortcuts")}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
  </div>
  <OptionsBar {ed} />
  <div class="work">
    <ToolBox {ed} />
    <div class="main">
      <SplitPane orientation="horizontal" bind:splits={sideSplits} snapFrom="end">
        {#snippet children(pane)}
          {#if pane === 0}
            <SplitPane orientation="vertical" bind:splits={leftSplits} snapFrom="end">
              {#snippet children(row)}
                {#if row === 0}
                  <div class="canvas-pane"><CanvasView bind:this={canvasView} {ed} onhover={info => (ui.hover = info)} /></div>
                {:else}
                  <Timeline {ed} />
                {/if}
              {/snippet}
            </SplitPane>
          {:else}
            <SplitPane orientation="vertical" bind:splits={sideColumnSplits}>
              {#snippet children(row)}
                {#if row === 0}<PalettePanel {ed} />{:else if row === 1}<LayersPanel {ed} />{:else}<PreviewPanel {ed} />{/if}
              {/snippet}
            </SplitPane>
          {/if}
        {/snippet}
      </SplitPane>
    </div>
  </div>
  <div class="theme-toolbar" aria-label="Status">
    <span class="joined-control bar-readout sq-3" role="status" aria-label="Pixel position">{ui.hover ? `${ui.hover.x}, ${ui.hover.y}` : "-"}</span>
    <span class="joined-control bar-readout sq-3" role="status" aria-label="Pixel colour">{ui.hover ? pixelToHex(ui.hover.color) : "-"}</span>
    <span class="joined-control bar-readout sq-3" role="status" aria-label="Sprite size">{doc.width} x {doc.height}</span>
    <span class="joined-control bar-readout sq-2" role="status" aria-label="Frame">{frameText}</span>
    <span class="bar-text status-message" role="status" aria-live="polite">{ed.message}</span>
    <div class="bar-fill"></div>
    <span class="bar-text">{ed.layer.name}</span>
  </div>
</div>
<Dialogs />
<Ask />

<style>
  .work { flex: 1; min-height: var(--zero); display: flex; margin-top: calc(-1 * var(--line-width)); }
  .main { flex: 1; min-width: var(--zero); position: relative; margin-left: calc(-1 * var(--line-width)); }
  .canvas-pane { position: absolute; inset: var(--zero); }
  .app > .theme-toolbar:last-child { margin-top: calc(-1 * var(--line-width)); }
  .status-message { flex: 1; }
  .title { flex: 1 1 var(--zero); min-width: var(--zero); }  /* the document name takes the free width, so a narrow window shrinks it and not the buttons at the bar's end */
  .demo-row { display: block; overflow: hidden; text-overflow: ellipsis; }
</style>
