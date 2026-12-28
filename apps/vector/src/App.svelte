<!-- Penguin Vector: a vector design tool. The shell: bars on top, tools at the left, the canvas, the dock at the right, the status bar. -->
<script>
  import {onMount} from "svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import TopBar from "./ui/TopBar.svelte";
  import ContextBar from "./ui/ContextBar.svelte";
  import ToolColumn from "./ui/ToolColumn.svelte";
  import StatusBar from "./ui/StatusBar.svelte";
  import Dock from "./ui/Dock.svelte";
  import Canvas from "./canvas/Canvas.svelte";
  import NewDialog from "./dialogs/NewDialog.svelte";
  import HelpDialog from "./dialogs/HelpDialog.svelte";
  import ExportDialog from "./dialogs/ExportDialog.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import {dialogs} from "./editor/dialogs.js";
  import {commands, context, installCommands} from "./editor/registry.svelte.js";
  import "./editor/commandlist.js";  // registers every command
  import {installDrop} from "./io/dropfiles.js";
  import {prefs, applyLook} from "./editor/prefs.svelte.js";
  import {openDemo, fit, selectAll, selectableIds} from "./editor/actions.js";
  import {editor} from "./editor/store.svelte.js";

  const DOCK_SPLIT = 0.78;  // the canvas takes this share of the width; the dock is snapped to whole squares
  const params = new URLSearchParams(location.search);
  let newDoc, help, exporter;

  $effect(() => { void [prefs.family, prefs.theme]; applyLook(); });
  onMount(() => {
    Object.assign(dialogs, {newDoc, help, export: exporter});
    const removeKeys = installCommands();
    const removeDrop = installDrop();
    const start = params.get("demo") ?? "logos";
    const opened = start === "blank" ? Promise.resolve() : openDemo(start);  // ?demo=blank starts with the empty document
    opened.then(() => {
      if (params.get("tool")) editor.tool = params.get("tool");
      const pick = params.get("select");  // ?select=all, or ?select=N for the Nth top-level object: for links and scripted checks
      if (pick === "all") selectAll();
      else if (pick !== null) editor.select([selectableIds()[Number(pick)]]);
      const board = editor.doc.artboards[Number(params.get("board"))];  // ?board=2 zooms to the third artboard
      if (board) fit({x: board.x, y: board.y, w: board.w, h: board.h}, false);
    });
    /** Command. Asks the browser to confirm leaving the page while the document has unsaved changes. */
    const warn = e => { if (editor.dirty) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => { removeKeys(); removeDrop(); window.removeEventListener("beforeunload", warn); };
  });
</script>

<div class="app theme-layout">
  <TopBar />
  <ContextBar />
  <div class="work">
    <ToolColumn />
    <div class="body">
      <SplitPane orientation="horizontal" splits={[DOCK_SPLIT]} snapFrom="end">
        {#snippet children(pane)}
          {#if pane === 0}<Canvas />{:else}<div class="dock theme-surface"><Dock /></div>{/if}
        {/snippet}
      </SplitPane>
    </div>
  </div>
  <StatusBar />
  <ShortcutBar {commands} {context} first={["command-palette"]} />
</div>

<NewDialog bind:this={newDoc} />
<HelpDialog bind:this={help} />
<ExportDialog bind:this={exporter} />
<Ask />
<CommandPalette {commands} {context} enabled={() => !context.dialog} />

<style>
  .work { flex: 1; min-height: var(--zero); display: flex; margin: calc(-1 * var(--line-width)) var(--zero); }  /* the bars above and below share their lines with it */
  .body { flex: 1; min-width: var(--zero); position: relative; margin-left: calc(-1 * var(--line-width)); }
  .dock { height: var(--full); }
</style>
