<!--
  Panel — the bottom pane: a bar of views (Terminal, Problems, Output) with the view's actions, the view below, and a
  divider on its top edge. Its height is a whole number of squares. It stays mounted while hidden, so the terminal's
  session and scroll-back survive.
-->
<script>
  import Terminal from "../lib/terminal/Terminal.svelte";
  import ResizeHandle from "./ResizeHandle.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {layout, openFile} from "../lib/layout.svelte.js";
  import {runCommand, hintOf} from "../lib/commands.svelte.js";
  import {ui, refs, output} from "../lib/ui.svelte.js";
  import {problems} from "../lib/editor/problems.svelte.js";
  import {snapshotWithBuffers} from "../lib/editor/buffers.svelte.js";
  import {stepPx, squaresFor} from "../lib/units.js";
  import {monaco} from "../lib/editor/monaco.js";
  import {basename} from "../lib/paths.js";

  const DEFAULT_SQUARES = 8;  // the panel opens eight squares tall
  const MIN_SQUARES = 1;  // one square keeps the divider reachable; hiding the panel is the Panel button's job
  const VIEWS = [{id: "terminal", label: "Terminal"}, {id: "problems", label: "Problems"}, {id: "output", label: "Output"}];
  const SEVERITY_ICONS = {[monaco.MarkerSeverity.Error]: "mdi:close-circle", [monaco.MarkerSeverity.Warning]: "mdi:alert", [monaco.MarkerSeverity.Info]: "mdi:information-outline", [monaco.MarkerSeverity.Hint]: "mdi:lightbulb-outline"};
  const LEVEL_ICONS = {error: "mdi:close-circle", warn: "mdi:alert", info: "mdi:information-outline", debug: "mdi:bug-outline"};

  const squaresNow = $derived(layout.panel.size || DEFAULT_SQUARES);
  let terminal = $state(), startSquares = 0, step = 0;
  $effect(() => { refs.terminal = terminal ?? null; });

  const label = view => view.id === "problems" && problems.list.length ? `Problems ${problems.list.length}` : view.label;

  /** Command. A drag began: remember the height and the unit. */
  function begin() { startSquares = squaresNow; step = stepPx(); }
  /** Command. Follow a drag by whole squares (dragging up makes the panel taller). */
  function resize(distance) { layout.panel.size = Math.max(MIN_SQUARES, startSquares - squaresFor(distance, step)); }

  /** Command. Open a problem's file at its position. */
  function openProblem(marker) {
    ui.reveal = {path: marker.resource.path, line: marker.startLineNumber, column: marker.startColumn, length: Math.max(0, marker.endColumn - marker.startColumn), nonce: Date.now()};
    openFile(marker.resource.path);
  }

  /** Command. Open the file a console message came from ("/path:line:col"). */
  function openLocation(location) {
    const match = location.match(/^(.*):(\d+):(\d+)$/);
    if (!match) return;
    ui.reveal = {path: match[1], line: Number(match[2]), column: Number(match[3]), length: 0, nonce: Date.now()};
    openFile(match[1]);
  }
</script>

<section class="panel" style:--squares={squaresNow} hidden={!layout.panel.visible || layout.zen} aria-label="Panel">
  <ResizeHandle axis="y" edge="start" label="Resize panel" onstart={begin} onresize={resize} />
  <div class="theme-toolbar head">
    {#each VIEWS as view}
      <button type="button" class="theme-control theme-tab" class:active={layout.panel.view === view.id} aria-pressed={layout.panel.view === view.id} use:squares={{min: 3}} onclick={() => { layout.panel.view = view.id; }}>{label(view)}</button>
    {/each}
    <span class="bar-fill"></span>
    {#if layout.panel.view === "terminal"}
      <button type="button" class="theme-control icon-button" aria-label="Stop program" title="Stop  {hintOf('run.stop')}" disabled={!ui.busy} onclick={() => runCommand("run.stop")}><iconify-icon icon="mdi:stop"></iconify-icon></button>
      <button type="button" class="theme-control icon-button" aria-label="Clear terminal" title="Clear" onclick={() => runCommand("run.clearTerminal")}><iconify-icon icon="mdi:notification-clear-all"></iconify-icon></button>
    {:else if layout.panel.view === "output"}
      <button type="button" class="theme-control icon-button" aria-label="Clear output" title="Clear" onclick={() => runCommand("run.clearOutput")}><iconify-icon icon="mdi:notification-clear-all"></iconify-icon></button>
    {/if}
    <button type="button" class="theme-control icon-button" aria-label="Hide panel" title="Hide  {hintOf('view.panel')}" onclick={() => { layout.panel.visible = false; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  <div class="body">
    <div class="view terminal" hidden={layout.panel.view !== "terminal"}>
      <Terminal bind:this={terminal} getFiles={snapshotWithBuffers} onopen={path => openFile(path)} onbusy={busy => { ui.busy = busy; }} />
    </div>
    <div class="view list" hidden={layout.panel.view !== "problems"} role="group" aria-label="Problems">
      {#each problems.list as marker}
        <button type="button" class="item" onclick={() => openProblem(marker)}>
          <iconify-icon icon={SEVERITY_ICONS[marker.severity]} class="sev s{marker.severity}"></iconify-icon>
          <span class="message">{marker.message}</span>
          {#if marker.code}<span class="muted code">{typeof marker.code === "object" ? marker.code.value : marker.code}</span>{/if}
          <span class="muted place">{basename(marker.resource.path)} [{marker.startLineNumber}, {marker.startColumn}]</span>
        </button>
      {:else}
        <div class="none"><iconify-icon icon="mdi:check-circle-outline"></iconify-icon>No problems found in the open files.</div>
      {/each}
    </div>
    <div class="view list" hidden={layout.panel.view !== "output"} role="log" aria-label="Output">
      {#each output.rows as row}
        <div class="item {row.level}">
          <iconify-icon icon={LEVEL_ICONS[row.level] ?? LEVEL_ICONS.info} class="lv"></iconify-icon>
          <span class="message">{row.text}</span>
          {#if row.location}<button type="button" class="where" onclick={() => openLocation(row.location)}>{row.location.replace(/^.*\//, "")}</button>{/if}
        </div>
      {:else}
        <div class="none"><iconify-icon icon="mdi:text-box-outline"></iconify-icon>Console messages from the live preview appear here.</div>
      {/each}
    </div>
  </div>
</section>

<style>
  .panel { position: relative; flex: none; display: flex; flex-direction: column; height: calc(var(--squares) * var(--toolbar-step) + var(--line-width)); margin-top: calc(-1 * var(--line-width)); background: var(--background); }
  .panel[hidden] { display: none; }
  .head { flex: none; }
  .body { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }
  .view { position: absolute; inset: var(--zero); }
  .view[hidden] { display: none; }
  .list { overflow: auto; font-family: var(--font-code); font-size: var(--font-size-small); }
  .item { display: flex; align-items: center; gap: var(--space-medium); min-height: var(--menu-row-height); padding: var(--zero) var(--space-medium); cursor: default; }
  button.item { width: var(--full); border: var(--zero); background: none; text-align: left; font: inherit; cursor: pointer; }
  .item:hover { background: var(--hover); }
  .message { flex: 1; min-width: var(--zero); white-space: pre-wrap; overflow-wrap: anywhere; }
  .place, .code { flex: none; }
  .sev.s8, .lv, .item.error .lv { color: var(--color-error-ink); }
  .sev.s4, .item.warn .lv { color: var(--color-warn-ink); }
  .sev.s2, .item.info .lv, .item.debug .lv { color: var(--accent); }
  .item.error .message { color: var(--color-error-ink); }
  .where { flex: none; border: var(--zero); background: none; color: var(--accent); cursor: pointer; font: inherit; padding: var(--zero); }
  .where:hover { text-decoration: underline; }
  .none { display: flex; align-items: center; gap: var(--space-small); padding: var(--space-medium); color: var(--muted); font-family: var(--font-interface); font-size: var(--font-size-normal); }
</style>
