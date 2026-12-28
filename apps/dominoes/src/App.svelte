<!--
  App: the four bars around the 3D stage, the stage's overlays (hint, toast, first-person card, crosshair), and the window
  listeners. The canvas lives outside any split pane: the 3D view must never be remounted.
  URL parameters (for tests and links): ?mode=build|play|replay  ?theme=light|dark  ?family=...  ?demo=<id>  ?run=1 (start it)
  ?tool=<id>  ?dialog=settings|help  ?cam=free|follow|top  ?speed=<number>  ?replay=1 (run fast, then open Replay)
-->
<script>
  import {onMount} from "svelte";
  import TopBar from "./ui/TopBar.svelte";
  import ToolBar from "./ui/ToolBar.svelte";
  import OptionsBar from "./ui/OptionsBar.svelte";
  import TransportBar from "./ui/TransportBar.svelte";
  import SettingsDialog from "./ui/SettingsDialog.svelte";
  import HelpDialog from "./ui/HelpDialog.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import {studio} from "./studio-instance.js";
  import {TOOL_BY_ID} from "./app/tools.js";

  let canvas, holder;
  const params = new URLSearchParams(location.search);
  const placing = $derived(studio.mode === "build" && studio.phase === "edit" && TOOL_BY_ID[studio.tool].gesture !== "pick");
  const playHint = $derived(studio.locked ? "Click or F: throw a ball. E: push. Q: flick. Esc: free the mouse." : "");

  onMount(() => {
    const lockChanged = () => { studio.locked = document.pointerLockElement === canvas; };
    document.addEventListener("pointerlockchange", lockChanged);
    studio.attach(canvas, holder).then(() => startFromUrl()).catch(error => { studio.say(`Start-up failed: ${error.message}`); throw error; });
    window.__dominoes = studio;  // lets scripted checks drive the app
    return () => { document.removeEventListener("pointerlockchange", lockChanged); studio.detach(); };
  });

  /** Command. Applies the URL parameters once the engine is ready. */
  async function startFromUrl() {
    const get = name => params.get(name);
    if (get("theme")) studio.set("mode", get("theme"));
    if (get("family")) studio.set("family", get("family"));
    if (get("demo")) studio.loadDemo(get("demo"));
    if (get("tool")) studio.setTool(get("tool"));
    if (get("speed")) studio.setSpeed(+get("speed"));
    if (get("cam")) studio.setCamera(get("cam"));
    if (get("dialog") === "settings") studio.settingsOpen = true;
    if (get("dialog") === "help") studio.helpOpen = true;
    if (get("mode") === "play") studio.setMode("play");
    if (get("run")) studio.start();
    if (get("replay")) await replayFromUrl();
  }

  /**
   * Command. A mouse click on a bar button or a menu row hands the keyboard back to the canvas, so Space still starts the run and the
   * tool keys still work (a focused button would take Space for itself, and a menu returns focus to its trigger). Opening a menu keeps the focus on its trigger, which the menu's arrow keys need. Keyboard use
   * (click detail 0) keeps its focus, and number boxes and dialogs are left alone.
   */
  function releaseFocus(event) {
    const clicked = event.target.closest?.(".theme-toolbar button:not(.dd-trigger), .dd-menu");
    if (event.detail > 0 && clicked && !clicked.closest("dialog")) setTimeout(() => canvas.focus(), 0);
  }

  const POLL_MS = 200;  // how often a URL-driven replay checks whether the run finished
  const FAST = 8;  // a URL-driven replay first runs the layout this much faster than real time
  /** Command. Runs the layout fast, then opens Replay paused at its middle (so a check can see a replay frame). */
  async function replayFromUrl() {
    studio.setSpeed(FAST);
    studio.start();
    await new Promise(resolve => { const timer = setInterval(() => { if (studio.phase === "done") { clearInterval(timer); resolve(); } }, POLL_MS); });
    studio.setSpeed(1);
    studio.setMode("replay");
    studio.replay.playing = false;
    studio.seek(studio.replay.duration / 2);
  }
</script>

<svelte:window onkeydown={event => studio.keyDown(event)} onkeyup={event => studio.keyUp(event)} onclick={releaseFocus} onblur={() => studio.player.keys.clear()} />

<div class="app">
  <TopBar />
  <ToolBar />
  <OptionsBar />
  <div class="stage" bind:this={holder}>
    <canvas bind:this={canvas} class:placing tabindex="-1" aria-label="Domino field"
      onpointerdown={event => studio.pointerDown(event)} onpointermove={event => studio.pointerMove(event)} onpointerup={event => studio.pointerUp(event)}
      onpointerleave={() => studio.pointerLeave()} oncontextmenu={event => event.preventDefault()}></canvas>
    {#if studio.mode === "play" && studio.locked}<div class="crosshair" aria-hidden="true"></div>{/if}
    {#if studio.mode === "play" && !studio.locked}
      <div class="card" role="note" aria-label="First person controls">
        <h2>First person</h2>
        <p>Click the field to capture the mouse, then walk with W A S D.</p>
        <p>Click or F throws a ball. E pushes the tile you look at, Q flicks it hard. Tab or Esc goes back to Build.</p>
      </div>
    {/if}
    {#if studio.mode === "play" && playHint}<div class="hint">{playHint}</div>{:else if studio.hint}<div class="hint">{studio.hint}</div>{/if}
    {#if studio.toast.text}<div class="toast" role="status">{studio.toast.text}</div>{/if}
    {#if !studio.ready}<div class="toast" role="status">Loading physics...</div>{/if}
  </div>
  <TransportBar />
  <ShortcutBar commands={studio.commands} />
</div>
<SettingsDialog />
<HelpDialog />
<CommandPalette commands={studio.commands} bind:open={studio.paletteOpen} placeholder="Search tools, demos and actions..." />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .stage { position: relative; flex: 1; min-height: var(--zero); margin: calc(-1 * var(--line-width)) var(--zero); overflow: hidden; background: var(--canvas); }  /* shares the lines of the bars above and below */
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; outline: none; touch-action: none; }
  canvas.placing { cursor: crosshair; }
  .hint, .toast, .card { position: absolute; background: var(--panel); border: var(--line-width) solid var(--line); color: var(--text); font-size: var(--font-size-small); pointer-events: none; }
  .hint { left: var(--space-large); bottom: var(--space-large); padding: var(--space-small) var(--space-medium); color: var(--muted); max-width: calc(100% - 2 * var(--space-large)); }
  .toast { top: var(--space-large); left: 50%; transform: translateX(-50%); padding: var(--space-small) var(--space-medium); border-color: var(--strong-line); }
  .card { top: 50%; left: 50%; transform: translate(-50%, -50%); padding: var(--space-large); max-width: calc(10 * var(--toolbar-step)); }
  .card h2 { margin: var(--zero) var(--zero) var(--space-small); font-family: var(--font-label); font-size: var(--font-size-normal); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .card p { margin: var(--zero) var(--zero) var(--space-small); color: var(--muted); }
  .crosshair { position: absolute; left: 50%; top: 50%; width: var(--icon-size); height: var(--icon-size); transform: translate(-50%, -50%); pointer-events: none;
    background: linear-gradient(var(--text), var(--text)) center / var(--line-width) 100% no-repeat, linear-gradient(var(--text), var(--text)) center / 100% var(--line-width) no-repeat; mix-blend-mode: difference; }
</style>
