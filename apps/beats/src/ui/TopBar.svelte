<!--
  Top bar: back to the hub, the app name, File and Demos menus, undo/redo; the transport in the middle; theme at the right.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import HelpDialog from "./HelpDialog.svelte";
  import {app, edit, undo, redo, togglePlay, stop, setMode, openProject, clearAllSolos} from "../state/app.svelte.js";
  import {saveProject, openProjectFile, exportWav, importSample, importMidi, confirmDiscard, forgetFile} from "../state/files.svelte.js";
  import {theme, FAMILIES} from "../state/theme.svelte.js";
  import {soloCount} from "../model/solo.js";
  import {formatPosition} from "../model/time.js";
  import {createProject} from "../model/project.js";
  import {DEMOS} from "../demos/index.js";
  import {voxel, loadVoxelDemos, VOXEL_TITLE, openedText} from "../demos/voxel/list.svelte.js";

  // Any tempo above 0 (seconds per tick is 60 / bpm). The top is a frame-time bound: the scheduler pump loops once per
  // loop wrap, so a very fast tempo over a short loop locks up the tab. The number itself is a guess (flagged).
  const MAX_TEMPO = 999;
  const TIME_SIGNATURES = ["2/4", "3/4", "4/4", "5/4", "6/8", "7/8", "12/8"].map(value => ({value, label: value}));

  const demoItem = demo => ({value: demo.id, label: `${demo.name} · ${demo.genre}`});
  /** The Demos menu: the built-in demos first, exactly as before, then a heading row and the Penguin Voxel songs (the browser pane shows both as boxes). */
  loadVoxelDemos().catch(error => { app.status = `Penguin Voxel songs did not load: ${error.message}`; throw error; });
  const DEMO_MENU = $derived([...DEMOS.map(demoItem), {value: "voxel-heading", label: VOXEL_TITLE, disabled: true}, ...voxel.demos.map(demoItem)]);

  const FILE_ITEMS = [
    {value: "new", label: "New"}, {value: "open", label: "Open…"}, {value: "save", label: "Save"}, {value: "saveas", label: "Save as…"},
    {value: "wav", label: "Export WAV…"}, {value: "sample", label: "Import sample…"},
    {value: "midi", label: "Import MIDI…"},
  ];

  /** Command. Run a File menu action; errors show in the status bar. */
  async function fileAction(value) {
    const actions = {
      new: async () => { if (await confirmDiscard()) { forgetFile(); openProject(createProject(), {mode: "pattern"}); } },
      open: () => openProjectFile(),
      save: () => saveProject(false), saveas: () => saveProject(true), wav: () => exportWav(), sample: () => importSample(), midi: () => importMidi(),
    };
    await actions[value]().catch(error => { app.status = `Error: ${error.message}`; throw error; });
  }

  /** Command. Open a demo song, from either demo section (a Voxel song loads from its own file first). */
  async function openDemo(id) {
    if (!(await confirmDiscard())) return;
    const demo = [...DEMOS, ...voxel.demos].find(each => each.id === id);
    const project = await demo.build();
    forgetFile();
    openProject(project, {mode: "song"});
    if (demo.kind) app.status = openedText(demo);
  }

  /** Command. Set the tempo from the field (one undo step), within the scheduler's range. */
  function setTempo(event) {
    const typed = Number(event.currentTarget.value), bpm = typed > 0 ? Math.min(MAX_TEMPO, typed) : app.project.bpm;
    event.currentTarget.value = bpm;
    if (bpm !== app.project.bpm) edit(project => { project.bpm = bpm; });
  }

  let help;
  const soloed = $derived(soloCount(app.project));
  const timeSig = $derived(`${app.project.timeSig.num}/${app.project.timeSig.den}`);
</script>

<header class="theme-toolbar" aria-label="App bar">
  <button class="icon-button theme-control" type="button" aria-label="Penguin Suite" onclick={() => { location.href = "../"; }}><iconify-icon icon="mdi:penguin"></iconify-icon></button>
  <span class="bar-label joined-control sq-4 brand">Penguin Beats</span>
  <div class="bar-slot sq-2"><Dropdown items={FILE_ITEMS} value={null} ariaLabel="File" onchange={fileAction}>{#snippet trigger()}<span class="menu-trigger">File</span>{/snippet}</Dropdown></div>
  <div class="bar-slot sq-5"><Dropdown items={DEMO_MENU} value={null} ariaLabel="Demos" onchange={openDemo}>{#snippet trigger()}<iconify-icon icon="mdi:music-box-multiple"></iconify-icon><span class="menu-trigger">Demos</span>{/snippet}</Dropdown></div>
  <button class="icon-button theme-control" type="button" aria-label="Undo (Ctrl+Z)" disabled={!app.canUndo} onclick={undo}><iconify-icon icon="mdi:undo"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Redo (Ctrl+Y)" disabled={!app.canRedo} onclick={redo}><iconify-icon icon="mdi:redo"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Help" onclick={() => help.open()}><iconify-icon icon="mdi:help-circle-outline"></iconify-icon></button>
  <div class="bar-fill"></div>
  <button class="theme-control theme-tab sq-2" class:active={app.mode === "pattern"} type="button" aria-pressed={app.mode === "pattern"} title="Pattern mode (L)" onclick={() => setMode("pattern")}>Pat</button>
  <button class="theme-control theme-tab sq-2" class:active={app.mode === "song"} type="button" aria-pressed={app.mode === "song"} title="Song mode (L)" onclick={() => setMode("song")}>Song</button>
  <button class="icon-button theme-control bar-primary" type="button" aria-label={app.playing ? "Pause (Space)" : "Play (Space)"} onclick={togglePlay}><iconify-icon icon={app.playing ? "mdi:pause" : "mdi:play"}></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Stop" onclick={stop}><iconify-icon icon="mdi:stop"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={app.project.loop.enabled} type="button" aria-label="Loop region" aria-pressed={app.project.loop.enabled} onclick={() => edit(project => { project.loop.enabled = !project.loop.enabled; })}><iconify-icon icon="mdi:repeat"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={app.metronome} type="button" aria-label="Metronome" aria-pressed={app.metronome} onclick={() => { app.metronome = !app.metronome; }}><iconify-icon icon="mdi:metronome"></iconify-icon></button>
  <button class="theme-control sq-2 solo-cue" class:active={soloed > 0} type="button" disabled={soloed === 0} aria-label={soloed ? `Clear ${soloed} solo${soloed === 1 ? "" : "s"}` : "No solos"} title={soloed ? `${soloed} soloed: click to clear (Shift+Alt+S)` : "Nothing soloed"} onclick={clearAllSolos}><iconify-icon icon="mdi:headphones"></iconify-icon>{soloed || ""}</button>
  <label class="joined-control bar-input sq-3" title="Tempo"><input type="number" max={MAX_TEMPO} step="any" aria-label="Tempo" value={app.project.bpm} onchange={setTempo} /><span>BPM</span></label>
  <div class="bar-slot sq-2"><Dropdown items={TIME_SIGNATURES} value={timeSig} ariaLabel="Time signature" onchange={value => edit(project => { const [num, den] = value.split("/").map(Number); project.timeSig = {num, den}; })} /></div>
  <span class="joined-control bar-readout sq-2 position" role="status" aria-label="Position">{formatPosition(app.position, app.project.timeSig)}</span>
  <div class="bar-fill"></div>
  <div class="bar-slot sq-4"><Dropdown items={FAMILIES.map(value => ({value, label: value}))} value={theme.family} ariaLabel="Colour family" onchange={value => { theme.family = value; }} /></div>
  <button class="icon-button theme-control" type="button" aria-label={theme.mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => { theme.mode = theme.mode === "dark" ? "light" : "dark"; }}><iconify-icon icon={theme.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
</header>

<HelpDialog bind:this={help} />

<style>
  .brand { color: var(--text); font-family: var(--font-label); }  /* the app's name: the label face in the text colour, not a muted field label */
  .menu-trigger { text-transform: uppercase; font-size: var(--font-size-small); font-family: var(--font-label); }
  .solo-cue { gap: var(--space-small); }
  .position { color: var(--text); }  /* the playhead position is the bar's live value, not a quiet note */
  :global(.dd-trigger) iconify-icon { flex: none; }
</style>
