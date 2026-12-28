<!--
  Penguin Nodes. The graph canvas fills the window. Chrome is two small bars docked in the top corners (menus left; undo,
  resolution, play, palette and look right), the canvas's own cluster bottom-left (overview and zoom), a viewer and
  inspector drawer that slides over the canvas from the right, and the shortcut bar. No other bars, rails or panes.
-->
<script>
  import {onMount, tick} from "svelte";
  import {ChevronDown} from "lucide-svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {squares} from "./aviary/bar/squares.js";
  import {createRegistry} from "./aviary/javascript/commands.js";
  import GraphCanvas from "./graph/GraphCanvas.svelte";
  import MenuButton from "./ui/MenuButton.svelte";
  import NodePicker from "./ui/NodePicker.svelte";
  import Drawer from "./ui/Drawer.svelte";
  import ExportDialog from "./ui/ExportDialog.svelte";
  import HelpDialog from "./ui/HelpDialog.svelte";
  import {registerAppCommands, selectionContext} from "./commands.svelte.js";
  import {doc, ui, historyState, RESOLUTIONS} from "./graph/doc.svelte.js";
  import {runtime, startRuntime, markDirty, repaintThumbs} from "./graph/runtime.svelte.js";
  import {session, openDemo, reportError, DEMOS} from "./graph/session.svelte.js";
  import {prefs, overlays, persistPrefs, FAMILIES} from "./state.svelte.js";

  const DEFAULT_DEMO = "bricks";
  const RESOLUTION_ITEMS = RESOLUTIONS.map(size => ({value: size, label: String(size)}));
  const FAMILY_ITEMS = FAMILIES.map(value => ({value, label: value}));

  const commands = createRegistry();
  let canvas = $state();
  const removeCommands = registerAppCommands(commands, {canvas: () => canvas});  // registered before the first render: the menus read the registry
  const nodeIds = $derived(new Set(doc.nodes.map(node => node.id)));
  const frameIds = $derived(new Set(doc.frames.map(frame => frame.id)));
  const context = $derived({...selectionContext({selected: ui.selected, nodeIds, frameIds}), drawer: prefs.drawer, tab: prefs.tab});

  /** Query. Menu rows for some command ids: label, shortcut and whether it can run now. */
  const rows = (...ids) => ids.map(id => { const command = commands.get(id); return {value: id, label: command.label, keys: command.keys, icon: command.icon, disabled: !commands.available(id, context)}; });
  const fileItems = $derived(rows("new", "open", "save", "export", "export-viewed"));
  const editItems = $derived(rows("undo", "redo", "cut", "copy", "paste", "duplicate", "delete", "select-all", "group", "ungroup", "comment", "tidy"));
  const demoItems = $derived(rows(...DEMOS.map(demo => `demo:${demo.id}`)));

  const evalSignature = $derived(JSON.stringify([doc.nodes.map(node => [node.id, node.type, node.params]), doc.links, doc.settings]));
  $effect(() => { evalSignature; markDirty(); });
  $effect(() => {
    document.documentElement.dataset.family = prefs.family;
    document.documentElement.dataset.theme = prefs.mode;
    tick().then(repaintThumbs);  // thumbnails read theme colours
  });
  $effect(() => { session.loaded; if (session.loaded) requestAnimationFrame(() => canvas?.fit()); });

  onMount(() => {
    startRuntime();
    const onkeydown = event => { if (!document.querySelector("dialog[open]")) commands.keydown(event, context); };  // a dialog (help, export, a question) is modal: keys must not edit the graph behind it
    addEventListener("keydown", onkeydown);
    const stopListening = () => removeEventListener("keydown", onkeydown);
    const demo = new URLSearchParams(location.search).get("demo") ?? DEFAULT_DEMO;
    if (demo !== "none") openDemo(demo, {force: true}).catch(error => reportError("The demo could not be opened", error));
    return () => { stopListening(); removeCommands(); };
  });

  /** Command. Runs a menu row's command. */
  const pick = id => commands.run(id, context);
  /** Command. Sets the working resolution (the command records the undo step). */
  const setResolution = size => commands.run(`res-${size}`, context);
</script>

<svelte:head><title>Penguin Nodes</title></svelte:head>

{#if runtime.fatal}
  <div class="fatal" role="alert"><h1>Penguin Nodes needs WebGL 2</h1><p>{runtime.fatal}</p></div>
{/if}

<div class="app">
  <main class="stage">
    <GraphCanvas bind:this={canvas} />

    <div class="corner top-left theme-toolbar framed" aria-label="Menus">
      <a class="joined-control icon-button theme-control" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
      <span class="bar-label joined-control narrow-hide" use:squares={{min: 3}}>Penguin Nodes</span>
      <div class="bar-slot sq-2"><MenuButton label="File" ariaLabel="File menu" items={fileItems} extra={5} onpick={pick} /></div>
      <div class="bar-slot sq-2"><MenuButton label="Edit" ariaLabel="Edit menu" items={editItems} extra={6} onpick={pick} /></div>
      <button class="icon-button theme-control" type="button" aria-label="Add node" title="Add node" onclick={() => pick("add-node")}><iconify-icon icon="mdi:plus"></iconify-icon></button>
      <div class="bar-slot sq-3"><MenuButton label="Demos" ariaLabel="Demos menu" items={demoItems} extra={3} onpick={pick} /></div>
    </div>

    <div class="corner top-right theme-toolbar framed" aria-label="View">
      <button class="icon-button theme-control" type="button" aria-label="Undo" title={historyState.undoLabel ? `Undo ${historyState.undoLabel}` : "Undo"} disabled={!historyState.canUndo} onclick={() => pick("undo")}><iconify-icon icon="mdi:undo"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Redo" title={historyState.redoLabel ? `Redo ${historyState.redoLabel}` : "Redo"} disabled={!historyState.canRedo} onclick={() => pick("redo")}><iconify-icon icon="mdi:redo"></iconify-icon></button>
      <div class="bar-slot sq-2 narrow-hide"><Dropdown items={RESOLUTION_ITEMS} value={doc.settings.resolution} ariaLabel="Working resolution" onchange={setResolution} /></div>
      <button class="icon-button theme-control" class:active={runtime.playing} type="button" aria-label="Play animation" aria-pressed={runtime.playing} title="Play" onclick={() => pick("play")}><iconify-icon icon={runtime.playing ? "mdi:pause" : "mdi:play"}></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Command palette" title="Commands" onclick={() => { overlays.palette = true; }}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
      <div class="bar-slot sq-4 narrow-hide"><Dropdown items={FAMILY_ITEMS} value={prefs.family} ariaLabel="Colour family" onchange={value => { prefs.family = value; persistPrefs(); }} /></div>
      <button class="icon-button theme-control narrow-hide" type="button" aria-label={prefs.mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => pick("mode")}><iconify-icon icon={prefs.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
      <button class="icon-button theme-control" class:active={prefs.drawer} type="button" aria-label="Viewer and inspector" aria-pressed={prefs.drawer} title="Viewer" onclick={() => pick("drawer")}><iconify-icon icon="mdi:dock-right"></iconify-icon></button>
    </div>

    <Drawer />
  </main>
  <ShortcutBar {commands} {context} />
</div>

<NodePicker origin={() => canvas.viewCenter()} />
<CommandPalette {commands} {context} bind:open={overlays.palette} />
<ExportDialog />
<HelpDialog {commands} />
<Ask />

<style>
  .app { position: absolute; inset: var(--zero); display: flex; flex-direction: column; }
  .stage { position: relative; flex: 1; min-height: var(--zero); overflow: hidden; margin-bottom: calc(-1 * var(--line-width)); }  /* the shortcut bar's top line is the stage's bottom line */
  :global(:root body) .corner { position: absolute; top: var(--zero); margin: var(--zero); width: max-content; }  /* outranks the bar's own position: relative */
  .corner { z-index: calc(var(--sticky-layer) + 1); }  /* deliberately weaker than the theme's raised-bar rules: below the drawer at rest (its hovered tabs keep their top edge), above it while a corner control is hovered or its menu is open */
  .top-left { left: var(--zero); }
  /* Media queries cannot read tokens. 900px is where the two corner bars (12 and 10 squares) stop fitting side by side; below it the name,
     size, colour family and light/dark controls hide (the palette, the drawer and the Graph panel still reach them). */
  @media (max-width: 900px) { :global(:root body) .corner .narrow-hide { display: none; } }
  .top-right { right: var(--zero); }
  .fatal { position: absolute; inset: var(--zero); z-index: calc(var(--overlay-z-index) * 2); display: grid; place-content: center; text-align: center; background: var(--background); padding: var(--space-large); }
  .fatal h1 { font-size: var(--font-size-normal); text-transform: uppercase; letter-spacing: var(--letter-spacing); margin: var(--zero); }
</style>
