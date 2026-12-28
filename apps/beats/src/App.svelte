<!--
  Penguin Beats root: the top bar, then browser | (playlist / dock) | inspector on dividers, then the status bar.
-->
<script>
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import TopBar from "./ui/TopBar.svelte";
  import Browser from "./ui/Browser.svelte";
  import Playlist from "./ui/Playlist.svelte";
  import Dock from "./ui/Dock.svelte";
  import Inspector from "./ui/Inspector.svelte";
  import StatusBar from "./ui/StatusBar.svelte";
  import {app, syncEngine, openProject, startAudioOnFirstGesture} from "./state/app.svelte.js";
  import {applyTheme} from "./state/theme.svelte.js";
  import {keydown, keydownCapture, keyup, releaseAll} from "./state/input.js";
  import {DEMOS} from "./demos/index.js";
  import {loadVoxelDemos, openedText} from "./demos/voxel/list.svelte.js";
  import {loadDictionary} from "./audio/voice/pronounce.js";
  import {openDroppedFile} from "./state/files.svelte.js";
  import "./state/websurge.js";
  import WebSurgeWindow from "./ui/WebSurgeWindow.svelte";
  import {websurgeWindow} from "./state/websurgeWindow.svelte.js";

  applyTheme();
  syncEngine();
  // The pronunciation dictionary (1.4 MB) loads in the background; until it is in, lyrics are pronounced by spelling rules. A failure is shown, not hidden.
  loadDictionary().catch(error => { app.status = `Pronunciation dictionary did not load, using spelling rules: ${error.message}`; console.error(error); });
  startAudioOnFirstGesture();
  if (import.meta.env.DEV) globalThis.__app = app;  // dev only: puppeteer checks read the store

  // URL parameters open specific views for checks: ?demo=<id|none> ?mode=pattern|song ?pattern=<name part> ?channel=<name part> ?dock=rack|piano|mixer ?inspect=channel|mixer
  // ?mixer=<name part> ?browser=0 ?inspector=0. A demo opens by default, so Play sounds right away.
  const params = new URLSearchParams(location.search);
  const wanted = params.get("demo");
  const first = wanted === "none" ? null : wanted ? DEMOS.find(demo => demo.id === wanted) : DEMOS[0];
  const voxelWanted = wanted && wanted !== "none" && !first;  // not a built-in demo: a Penguin Voxel song id (the list and the song load from their own files, so it opens a moment later, below)
  if (first) openProject(first.build(), {mode: params.get("mode") ?? "song"});
  else if (params.get("mode")) app.mode = params.get("mode");
  /** Query. The first item whose name contains the text; throws when none does (a wrong URL fails loudly). */
  function named(list, text, what) {
    const found = list.find(each => each.name.toLowerCase().includes(text.toLowerCase()));
    if (!found) throw new Error(`No ${what} named like "${text}"`);
    return found;
  }
  /** Command. Select what ?pattern ?channel ?mixer ?dock ?inspect name, in the open project. */
  function applyViewParams() {
    if (params.get("pattern")) app.patternId = named(app.project.patterns, params.get("pattern"), "pattern").id;
    if (params.get("channel")) app.channelId = named(app.project.channels, params.get("channel"), "channel").id;
    if (params.get("mixer")) app.mixerId = named(app.project.mixer, params.get("mixer"), "mixer track").id;
    if (params.get("dock")) app.dock = params.get("dock");
    if (params.get("inspect")) app.inspect = params.get("inspect");
  }
  if (voxelWanted) loadVoxelDemos().then(async list => {
    const demo = list.find(each => each.id === wanted);
    if (!demo) throw new Error(`No demo with id "${wanted}" (ids: ${[...DEMOS, ...list].map(each => each.id).join(", ")})`);
    openProject(await demo.build(), {mode: params.get("mode") ?? "song"});
    app.status = openedText(demo);
    applyViewParams();
  }).catch(error => { app.status = `Error: ${error.message}`; throw error; });
  else applyViewParams();
  if (params.get("browser") === "0") app.showBrowser = false;  // ?browser=0 ?inspector=0 hide the side panes
  if (params.get("inspector") === "0") app.showInspector = false;

  // Files dropped on the window: a MIDI file is imported, a project file is opened. `dragDepth` counts the elements the drag is over, so the hint does not flicker.
  let dragDepth = $state(0);
  /** Query. Whether a drag carries files (and not, say, selected text). */
  const carriesFiles = event => event.dataTransfer?.types.includes("Files");
  /** Command. A drag with files entered or left an element: keep the count for the drop hint. */
  function dragChange(event, step) { if (carriesFiles(event)) { event.preventDefault(); dragDepth = Math.max(0, dragDepth + step); } }
  /** Command. A drag with files moves over the window: accept it (without this the browser would open the file). */
  function dragOver(event) { if (carriesFiles(event)) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } }
  /** Command. Open the dropped file; the first one when several are dropped. */
  async function drop(event) {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    const [file] = event.dataTransfer.files;
    if (file) await openDroppedFile(file);
  }
</script>

<svelte:window onkeydowncapture={keydownCapture} onkeydown={keydown} onkeyup={keyup} onblur={releaseAll}
  ondragenter={event => dragChange(event, 1)} ondragleave={event => dragChange(event, -1)} ondragover={dragOver} ondrop={drop} />

{#snippet centre()}
  <SplitPane orientation="vertical" splits={[0.4]} minPanePx={120}>
    {#snippet children(row)}
      {#if row === 0}
        <section class="pane" aria-label="Playlist"><Playlist /></section>
      {:else}
        <section class="pane" aria-label="Dock"><Dock /></section>
      {/if}
    {/snippet}
  </SplitPane>
{/snippet}

{#snippet withInspector()}
  {#if app.showInspector}
    <SplitPane orientation="horizontal" splits={[0.74]} snapFrom="end" minPanePx={240}>
      {#snippet children(middle)}
        {#if middle === 0}{@render centre()}{:else}<section class="pane" aria-label="Inspector"><Inspector /></section>{/if}
      {/snippet}
    </SplitPane>
  {:else}
    {@render centre()}
  {/if}
{/snippet}

<main class="app">
  <TopBar />
  <div class="work">
    {#if app.showBrowser}
      <SplitPane orientation="horizontal" splits={[0.2]} minPanePx={160}>
        {#snippet children(outer)}
          {#if outer === 0}
            <section class="pane" aria-label="Browser"><Browser /></section>
          {:else}
            {@render withInspector()}
          {/if}
        {/snippet}
      </SplitPane>
    {:else}
      {@render withInspector()}
    {/if}
  </div>
  <StatusBar />
</main>
<Ask />
{#if websurgeWindow.open}<WebSurgeWindow />{/if}
{#if dragDepth > 0}<div class="drop-hint" role="status"><span>Drop a MIDI file (.mid, .midi) to import it, or a .pbeats project to open it</span></div>{/if}

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .work { flex: 1; min-height: var(--zero); position: relative; margin: calc(-1 * var(--line-width)) var(--zero); }  /* shares the top bar's bottom line and the status bar's top line */
  .drop-hint { position: fixed; inset: var(--zero); z-index: var(--overlay-z-index); display: flex; align-items: center; justify-content: center; background: var(--modal-scrim); box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); color: var(--text); font-family: var(--font-label); pointer-events: none; }
  .drop-hint span { padding: var(--space-large); background: var(--panel); border: var(--line-width) solid var(--accent); }
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); overflow: hidden; }
</style>
