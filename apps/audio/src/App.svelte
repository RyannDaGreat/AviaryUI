<script>
  /**
   * Penguin Audio's window: the menu bar, transport bar and devices bar on top; the multitrack timeline and the side
   * panel (a draggable split, whole squares) in the middle; the status bar at the bottom. It also runs what no single
   * component owns: the theme on <html>, the keyboard, the playhead that follows playback, files dropped anywhere,
   * the unsaved-changes guard, and the URL parameters that open a view directly (?demo= ?panel= ?dialog= ?family= ?theme=).
   */
  import {onMount} from "svelte";
  import {session} from "./state.svelte.js";
  import * as act from "./actions.js";
  import {handleKey} from "./commands.js";
  import {engine} from "./audio/engine.js";
  import {loadPrefs} from "./prefs.js";
  import {setColormap} from "./ui/spectra.svelte.js";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import MenuBar from "./ui/MenuBar.svelte";
  import TransportBar from "./ui/TransportBar.svelte";
  import DeviceBar from "./ui/DeviceBar.svelte";
  import StatusBar from "./ui/StatusBar.svelte";
  import Timeline from "./ui/Timeline.svelte";
  import SidePanel from "./ui/SidePanel.svelte";
  import ExportDialog from "./ui/ExportDialog.svelte";
  import InfoDialogs from "./ui/InfoDialogs.svelte";

  const SIDE_SQUARES = 12;  // the side panel's default width: twelve squares, so its tab row and bars fill it exactly
  const SPLIT_FRACTION = Math.min(0.75, Math.max(0.4, 1 - SIDE_SQUARES * 39 / window.innerWidth));  // 39 = the default square step in px; SplitPane then snaps it to whole squares
  let splits = $state([SPLIT_FRACTION]);

  $effect(() => { Object.assign(document.documentElement.dataset, {family: session.family, theme: session.mode}); });

  /** Command. Moves the playhead with playback (or with the take being recorded), and keeps it in view. */
  function followPlayback() {
    const take = session.recordTake;
    if (session.recording && take) session.playhead = Math.round(take.start + take.chunks.reduce((sum, chunk) => sum + chunk[0].length, 0) * session.rate / take.rate);
    else { const at = engine.position(); if (at !== null) session.playhead = Math.round(at); }
    if (session.followPlayhead) session.follow(session.playhead);
  }
  $effect(() => {
    if (!session.playing && !session.recording) return;
    let frame;
    const tick = () => { followPlayback(); frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  });

  /** Command. Applies the saved settings, then the URL parameters (which win), and opens what they name. */
  async function start() {
    const prefs = loadPrefs(), params = new URLSearchParams(location.search);
    session.family = params.get("family") ?? prefs.family ?? session.family;
    session.mode = params.get("theme") ?? prefs.mode ?? session.mode;
    if (prefs.colormap) setColormap(prefs.colormap);
    if (params.get("demo")) await act.openDemo(params.get("demo"));
    if (params.get("view")) session.project.tracks.forEach(track => act.updateTrack(track.id, {view: params.get("view")}, "Track view"));
    if (params.get("effect")) session.effectId = params.get("effect");
    if (params.get("panel")) session.panel = params.get("panel");
    if (params.get("dialog")) session.dialog = {name: params.get("dialog")};
  }
  onMount(() => { start(); });

  /** Command. Files dropped anywhere on the page are imported (audio) or opened (project). */
  function drop(event) {
    event.preventDefault();
    const files = [...event.dataTransfer.files];
    if (files.length) act.openProjectFile(files);
  }
  /** Command. Asks the browser to confirm closing the page while there are unsaved changes. */
  function guard(event) { if (session.dirty) event.preventDefault(); }
</script>

<svelte:window onkeydowncapture={handleKey} onbeforeunload={guard} ondragover={event => event.preventDefault()} ondrop={drop} />

<div class="app">
  <MenuBar />
  <TransportBar />
  <DeviceBar />
  <div class="main">
    <SplitPane orientation="horizontal" bind:splits snapFrom="end" minPanePx={SIDE_SQUARES * 20}>
      {#snippet children(pane)}
        <div class="pane">
          {#if pane === 0}<Timeline onexport={trackId => { session.dialog = {name: "export", trackId}; }} />{:else}<SidePanel />{/if}
        </div>
      {/snippet}
    </SplitPane>
  </div>
  <StatusBar />
</div>
<ExportDialog />
<InfoDialogs />
<Ask />

<style>
  /* Below --app-min-width the page scrolls sideways: the app bar's fixed whole-square controls need that width (a hard layout limit, see app.css). */
  .app { position: absolute; inset: var(--zero) auto var(--zero) var(--zero); width: var(--full); min-width: var(--app-min-width); display: flex; flex-direction: column; background: var(--background); }
  .main { flex: 1; min-height: var(--zero); position: relative; margin: calc(-1 * var(--line-width)) var(--zero); }  /* shares the bar above's and the bar below's line */
  .pane { position: absolute; inset: var(--zero); overflow: hidden; }
</style>
