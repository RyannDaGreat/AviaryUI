<script>
  import {onMount, tick} from "svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import TabStrip from "./aviary/svelte/TabStrip.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {ask} from "./aviary/javascript/ask.svelte.js";
  import {squares} from "./aviary/bar/squares.js";
  import Editor from "./ui/Editor.svelte";
  import Board from "./ui/Board.svelte";
  import Inspector from "./ui/Inspector.svelte";
  import Console from "./ui/Console.svelte";
  import SerialPane from "./ui/SerialPane.svelte";
  import DemosDialog from "./ui/DemosDialog.svelte";
  import LibrariesDialog from "./ui/LibrariesDialog.svelte";
  import UploadDialog from "./ui/UploadDialog.svelte";
  import HelpDialog from "./ui/HelpDialog.svelte";
  import {project, loadProject, serializeProject, parseProject, history, undo, redo, checkpoint} from "./state/project.svelte.js";
  import {build, sim, view, runSketch, compile, togglePause, resetBoard, setSpeed, setPartProp, syncCircuit, previewCircuit, startSimulation, stopSimulation, resetBuild} from "./state/runtime.svelte.js";
  import {setMuted} from "./io/audio.js";
  import {saveFile, openTextFiles} from "./io/files.js";
  import {DEMOS, BLANK_SKETCH, standardBoard} from "./demos/index.js";
  import {WIRE_COLORS} from "./parts/catalog.js";
  import {REGISTRY} from "./libs/registry.js";

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"].map(value => ({value, label: value}));
  const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 4, 16, 64].map(value => ({value, label: `${value}x`}));
  const FILE_EXTENSIONS = [".ino", ".cpp", ".c", ".h"];
  const WIRE_COLOR_NAMES = {"#d94141": "Red", "#2f6fd6": "Blue", "#2f9e57": "Green", "#e0a620": "Yellow", "#222222": "Black", "#8a52c8": "Purple", "#e07a2c": "Orange", "#e8e8e8": "White"};
  const FILE_MENU = [
    {value: "new", label: "New sketch", keys: ""}, {value: "open", label: "Open file...", keys: "Ctrl O"}, {value: "save", label: "Save sketch tab", keys: "Ctrl S"},
    {value: "saveProject", label: "Save project", keys: "Ctrl Shift S"}, {value: "hex", label: "Export HEX", keys: ""},
  ];
  const SPLIT_MAIN = [0.46], SPLIT_LEFT = [0.7], SPLIT_RIGHT = [0.64];  // pane proportions at start (the dividers move)

  const params = new URLSearchParams(location.search);
  let mode = $state(params.get("theme") ?? "dark");
  let family = $state(params.get("family") ?? "nocturne");
  let selection = $state(null), placing = $state(null), wireColor = $state(WIRE_COLORS[0]);
  let consoleTab = $state(params.get("console") ?? "problems"), serialTab = $state(params.get("serial") ?? "monitor");
  let mainSplits = $state(SPLIT_MAIN), leftSplits = $state(SPLIT_LEFT), rightSplits = $state(SPLIT_RIGHT);
  let muted = $state(false), notice = $state("");
  let editor = $state(), board = $state(), demosDialog, librariesDialog, uploadDialog, helpDialog, tabs;

  $effect(() => { Object.assign(document.documentElement.dataset, {theme: mode, family}); });
  $effect(() => { setMuted(muted); });
  $effect(() => { void JSON.stringify($state.snapshot(project.circuit)); syncCircuit(); });  // keeps the simulator wired like the board

  const files = $derived(project.files);
  const tabItems = $derived(files.map(file => ({id: file.name, name: file.name})));
  const snap = $derived(view.snap);
  const busy = $derived(build.phase === "compiling");
  const statusText = $derived(busy ? `${build.stage}...` : !sim.loaded ? "Stopped" : sim.paused ? "Paused" : `Running ${sim.mips ? sim.mips.toFixed(1) + " MIPS" : ""}`);

  /** Pure function. A file-name safe version of a project name. @example slug("Traffic light + button") // "traffic-light-button" */
  const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "sketch";

  /** Command. Asks before throwing away unsaved work; resolves true when it is fine to continue. */
  async function confirmDiscard() {
    if (!project.dirty) return true;
    return (await ask("Discard changes?", "The open project has changes that were not saved.", [{value: "cancel", label: "Cancel"}, {value: "discard", label: "Discard"}])) === "discard";
  }

  /** Command. Opens a project (a demo, a blank sketch) in the editor and the board, and optionally runs it. */
  async function openProject(next, {run = true} = {}) {
    stopSimulation();  // the old program must not run on the new wiring
    resetBuild();
    notice = "";
    loadProject(next);
    selection = null;
    editor?.reset();
    previewCircuit();
    await tick();
    board?.fit();  // the new circuit can lie outside the old view (an LCD to the right of the breadboard)
    if (run) await runSketch();
  }
  const pickDemo = async demo => { if (await confirmDiscard()) openProject({name: demo.name, files: demo.files, circuit: demo.circuit(), demoId: demo.id}); };
  const newSketch = async () => { if (await confirmDiscard()) openProject({name: "Untitled", files: [{name: "sketch.ino", text: BLANK_SKETCH}], circuit: standardBoard()}, {run: false}); };

  /** Command. Handles a File menu choice. */
  async function fileCommand(command) {
    if (command === "new") await newSketch();
    else if (command === "open") await openFiles();
    else if (command === "save") await saveSketch();
    else if (command === "saveProject") await saveProject();
    else if (command === "hex") await exportHex();
  }

  /** Command. Saves the open tab as a text file. */
  async function saveSketch() {
    const file = files.find(f => f.name === project.active);
    const saved = await saveFile({name: file.name, data: file.text, description: "Sketch"});
    if (saved) notice = `Saved ${saved}`;
  }
  /** Command. Saves code and wiring as one project file. */
  async function saveProject() {
    const saved = await saveFile({name: `${slug(project.name)}.pmicro.json`, data: JSON.stringify(serializeProject($state.snapshot(project)), null, 2), mime: "application/json", description: "Penguin Micro project"});
    if (saved) { project.dirty = false; notice = `Saved ${saved}`; }
  }
  /** Command. Builds if needed and saves the Intel HEX. */
  async function exportHex() {
    const result = build.result?.ok ? build.result : await compile();
    if (!result?.ok) { consoleTab = "problems"; return; }
    const saved = await saveFile({name: `${slug(project.name)}.hex`, data: result.hex, description: "Intel HEX"});
    if (saved) notice = `Exported ${saved}`;
  }
  /** Command. Opens files the user picked. A file that cannot be opened is reported in a dialog, and the other files still open. */
  async function openFiles() {
    const picked = await openTextFiles({accept: [...FILE_EXTENSIONS, ".pde", ".json", ".hex"], description: "Sketches, projects and HEX files"});
    for (const {name, text} of picked) {
      try { await openPicked(name, text); }
      catch (error) {
        console.error(error);
        await ask(`Cannot open ${name}`, error.message, [{value: "ok", label: "OK"}]);
      }
    }
  }
  /** Command. Opens one picked file: a project replaces the project, a sketch file becomes a tab, a .hex runs in the simulator. Throws a readable Error for a bad file. */
  async function openPicked(name, text) {
    if (name.endsWith(".json")) {
      let data;
      try { data = JSON.parse(text); } catch { throw new Error("This file is not a Penguin Micro project: it is not valid JSON."); }
      const next = parseProject(data);  // checked before asking, so a bad file never costs the user their work
      if (await confirmDiscard()) openProject(next, {run: false});
    } else if (name.endsWith(".hex")) {
      startSimulation(text);
      notice = `Running ${name} (no source)`;
    } else addFile(name.replace(/\.pde$/, ".ino"), text);
  }

  /** Command. Adds a file tab (replacing a tab of the same name after asking). */
  async function addFile(name, text) {
    const existing = files.find(f => f.name === name);
    if (existing) {
      if ((await ask("Replace tab?", `${name} is already open.`, [{value: "cancel", label: "Cancel"}, {value: "replace", label: "Replace"}])) !== "replace") return;
      existing.text = text;
      editor.reset();
    } else project.files.push({name, text});
    project.active = name;
    project.dirty = true;
  }

  /** Pure function. Throws a readable Error when `name` cannot be a tab name. */
  function checkTabName(name, current) {
    if (!FILE_EXTENSIONS.some(ext => name.endsWith(ext)) || name.length <= 4 && name.startsWith(".")) throw new Error(`A tab name must end in ${FILE_EXTENSIONS.join(", ")}`);
    if (/[\\/]/.test(name)) throw new Error("A tab name cannot contain a slash");
    if (files.some(f => f.name === name && f.name !== current)) throw new Error(`${name} is already a tab`);
  }
  function renameTab(oldName, newName) {
    checkTabName(newName, oldName);
    editor.rename(oldName, newName);
    files.find(f => f.name === oldName).name = newName;
    if (project.active === oldName) project.active = newName;
    project.dirty = true;
  }
  function closeTab(name) {
    const index = files.findIndex(f => f.name === name);
    project.files.splice(index, 1);
    if (project.active === name) project.active = project.files[Math.max(0, index - 1)].name;
    project.dirty = true;
  }
  const newTab = () => {
    let n = 2;
    while (files.some(f => f.name === `tab${n}.ino`)) n++;
    addFile(`tab${n}.ino`, "");
  };
  const onEdit = (name, text) => { const file = files.find(f => f.name === name); if (file && file.text !== text) { file.text = text; project.dirty = true; } };
  const gotoProblem = async (file, line, col) => { if (file && files.some(f => f.name === file)) { project.active = file; await tick(); editor.goto(line, col); } };

  /** Command. Adds `#include <Lib.h>` at the top of the open sketch. */
  function includeLibrary(library) {
    const file = files.find(f => f.name === project.active);
    const include = `#include <${library.headers[0]}>\n`;
    if (!file.text.includes(include.trim())) { file.text = include + file.text; editor.reset(); }
  }
  async function openExample(library, example) {
    if (await confirmDiscard()) openProject({name: `${library.name}: ${example.name}`, files: example.files, circuit: example.circuit ? example.circuit() : standardBoard()}, {run: false});
  }

  /** Command. Global keyboard shortcuts. */
  function keydown(event) {
    const ctrl = event.ctrlKey || event.metaKey;
    const typing = event.target.closest?.("input, textarea, select, .cm-editor, [contenteditable]");
    if (ctrl && event.key === "Enter") { event.preventDefault(); event.shiftKey ? compile() : runSketch(); }
    else if (ctrl && event.key.toLowerCase() === "s") { event.preventDefault(); event.shiftKey ? saveProject() : saveSketch(); }
    else if (ctrl && event.key.toLowerCase() === "o") { event.preventDefault(); openFiles(); }
    else if (ctrl && event.key.toLowerCase() === "u") { event.preventDefault(); uploadDialog.open(); }
    else if (event.key === "Escape" && placing) board.cancelPlacing();
    else if (typing) return;
    else if (ctrl && event.key.toLowerCase() === "z") { event.preventDefault(); event.shiftKey ? redo() : undo(); }
    else if (ctrl && event.key.toLowerCase() === "y") { event.preventDefault(); redo(); }
    else if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); board.deleteSelection(); }
    else if (event.key.toLowerCase() === "r" && !ctrl) board.rotateSelection();
    else if (event.key === " " && !event.target.closest("button")) { event.preventDefault(); togglePause(); }
  }

  onMount(async () => {
    const demoId = params.get("demo");
    const start = demoId === "none" ? null : DEMOS.find(d => d.id === demoId) ?? DEMOS[0];
    if (start) await openProject({name: start.name, files: start.files, circuit: start.circuit(), demoId: start.id}, {run: params.get("run") !== "0"});
    else await openProject({name: "Untitled", files: [{name: "sketch.ino", text: BLANK_SKETCH}], circuit: standardBoard()}, {run: false});
    const selectId = params.get("select");
    if (selectId) selection = {kind: "part", id: selectId};
    const dialog = params.get("dialog");
    await tick();
    if (dialog === "demos") demosDialog.open();
    else if (dialog === "libraries") librariesDialog.open();
    else if (dialog === "upload") uploadDialog.open();
    else if (dialog === "help") helpDialog.open();
  });
</script>

<svelte:window onkeydown={keydown} />

<main class="app theme-layout">
  <div class="theme-toolbar" aria-label="App bar">
    <a class="joined-control icon-button" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control sq-4">Penguin Micro</span>
    <div class="bar-slot sq-4"><Dropdown items={FILE_MENU} value={null} ariaLabel="File menu" onchange={fileCommand}>
      {#snippet trigger()}<span class="dd-trigger-label">File</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
      {#snippet item(entry)}<span class="menu-row"><span>{entry.label}</span><span class="keys">{entry.keys}</span></span>{/snippet}
    </Dropdown></div>
    <button class="theme-control sq-3" type="button" onclick={() => demosDialog.open()}><iconify-icon icon="mdi:play-box-multiple-outline"></iconify-icon>Demos</button>
    <button class="theme-control sq-3" type="button" onclick={() => librariesDialog.open()}><iconify-icon icon="mdi:library-shelves"></iconify-icon>Libraries</button>
    <span class="bar-text">{project.name}{project.dirty ? " *" : ""}{notice ? ` · ${notice}` : ""}</span>
    <div class="bar-fill"></div>
    <span class="bar-text board-note">Works with Uno-compatible boards · ATmega328P · 16 MHz</span>
    <div class="bar-slot sq-4"><Dropdown items={FAMILIES} value={family} ariaLabel="Colour family" onchange={value => (family = value)} /></div>
    <button class="icon-button theme-control" type="button" aria-label={mode === "dark" ? "Light mode" : "Dark mode"} title={mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => (mode = mode === "dark" ? "light" : "dark")}><iconify-icon icon={mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Help" title="Help" onclick={() => helpDialog.open()}><iconify-icon icon="mdi:help-circle-outline"></iconify-icon></button>
  </div>

  <div class="panes">
    <SplitPane orientation="horizontal" bind:splits={mainSplits}>
      {#snippet children(pane)}
        {#if pane === 0}
          <section class="pane" aria-label="Sketch">
            <div class="theme-toolbar" aria-label="Sketch actions">
              <button class="theme-control bar-primary sq-3" type="button" disabled={busy} onclick={runSketch}><iconify-icon icon={busy ? "mdi:loading" : "mdi:play"} class:spin={busy}></iconify-icon>Run</button>
              <button class="theme-control sq-3" type="button" disabled={busy} onclick={compile}><iconify-icon icon="mdi:check-bold"></iconify-icon>Verify</button>
              <button class="theme-control sq-3" type="button" onclick={() => uploadDialog.open()}><iconify-icon icon="mdi:upload"></iconify-icon>Upload</button>
              <div class="bar-fill"></div>
              <span class="bar-text">Uno-compatible</span>
            </div>
            <div class="theme-toolbar" aria-label="Sketch tabs">
              <TabStrip tabs={tabItems} open={project.active} label="Sketch files" addLabel="New tab" onselect={name => (project.active = name)} onrename={renameTab} onclose={closeTab} closable={() => files.length > 1} onadd={newTab}
                onorder={names => { project.files = names.map(name => files.find(f => f.name === name)); }} />
            </div>
            <div class="below-bar fill">
              <SplitPane orientation="vertical" bind:splits={leftSplits}>
                {#snippet children(sub)}
                  {#if sub === 0}<Editor bind:this={editor} {files} active={project.active} diagnostics={build.result?.diagnostics ?? []} onedit={onEdit} onrun={runSketch} />
                  {:else}<Console bind:tab={consoleTab} ongoto={gotoProblem} />{/if}
                {/snippet}
              </SplitPane>
            </div>
          </section>
        {:else}
          <section class="pane" aria-label="Simulator">
            <div class="theme-toolbar" aria-label="Simulator actions">
              <button class="icon-button theme-control" type="button" aria-label={sim.paused ? "Resume" : "Pause"} title="Pause / resume (Space)" disabled={!sim.loaded} onclick={togglePause}><iconify-icon icon={sim.paused ? "mdi:play" : "mdi:pause"}></iconify-icon></button>
              <button class="icon-button theme-control" type="button" aria-label="Reset board" title="Reset board" disabled={!sim.loaded} onclick={resetBoard}><iconify-icon icon="mdi:restart"></iconify-icon></button>
              <div class="bar-slot sq-3"><Dropdown items={SPEEDS} value={sim.speed} ariaLabel="Simulation speed" onchange={setSpeed} /></div>
              <span class="joined-control bar-readout sq-5 drop-narrow" role="status">{statusText}</span>
              <div class="bar-fill"></div>
              <button class="icon-button theme-control" type="button" aria-label={muted ? "Unmute" : "Mute"} title={muted ? "Unmute" : "Mute"} onclick={() => (muted = !muted)}><iconify-icon icon={muted ? "mdi:volume-off" : "mdi:volume-high"}></iconify-icon></button>
              <button class="icon-button theme-control" type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!history.canUndo} onclick={undo}><iconify-icon icon="mdi:undo"></iconify-icon></button>
              <button class="icon-button theme-control" type="button" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!history.canRedo} onclick={redo}><iconify-icon icon="mdi:redo"></iconify-icon></button>
              <button class="icon-button theme-control" type="button" aria-label="Zoom out" title="Zoom out" onclick={() => board.zoomBy(0.8)}><iconify-icon icon="mdi:magnify-minus"></iconify-icon></button>
              <button class="icon-button theme-control" type="button" aria-label="Zoom in" title="Zoom in" onclick={() => board.zoomBy(1.25)}><iconify-icon icon="mdi:magnify-plus"></iconify-icon></button>
              <button class="icon-button theme-control" type="button" aria-label="Fit to window" title="Fit to window" onclick={() => board.fit()}><iconify-icon icon="mdi:fit-to-screen"></iconify-icon></button>
              <div class="bar-slot sq-3 drop-narrower"><Dropdown items={WIRE_COLORS.map(value => ({value, label: WIRE_COLOR_NAMES[value]}))} value={wireColor} ariaLabel="New wire colour" onchange={value => (wireColor = value)}>
                {#snippet trigger(entry)}<span class="swatch" style:background={wireColor}></span><span class="dd-trigger-label">{entry?.label}</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
                {#snippet item(entry)}<span class="menu-row"><span class="swatch" style:background={entry.value}></span><span>{entry.label}</span></span>{/snippet}
              </Dropdown></div>
            </div>
            <Inspector {selection} onrotate={() => board.rotateSelection()} ondelete={() => board.deleteSelection()} />
            <div class="below-bar fill">
              <SplitPane orientation="vertical" bind:splits={rightSplits}>
                {#snippet children(sub)}
                  {#if sub === 0}<Board bind:this={board} bind:selection bind:placing bind:wireColor states={snap?.parts ?? {}} mcu={snap?.mcu ?? null} serialActivity={{tx: view.tx, rx: view.rx}} onprop={setPartProp} />
                  {:else}<SerialPane bind:tab={serialTab} />{/if}
                {/snippet}
              </SplitPane>
            </div>
          </section>
        {/if}
      {/snippet}
    </SplitPane>
  </div>
</main>

<DemosDialog bind:this={demosDialog} demos={DEMOS} onpick={pickDemo} />
<LibrariesDialog bind:this={librariesDialog} oninclude={includeLibrary} onexample={openExample} />
<UploadDialog bind:this={uploadDialog} />
<HelpDialog bind:this={helpDialog} />
<Ask />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .panes { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }  /* shares the app bar's bottom line */
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--panel); }
  .below-bar { margin-top: calc(-1 * var(--line-width)); }
  .fill { flex: 1; min-height: var(--zero); position: relative; }
  .menu-row { display: flex; justify-content: space-between; gap: var(--space-medium); width: var(--full); align-items: center; }
  .keys { color: var(--muted); font-size: var(--font-size-small); }
  .swatch { display: inline-block; width: var(--space-medium); height: var(--space-medium); border: var(--line-width) solid var(--strong-line); flex: none; }
  /* A pane can be narrow at any window width: drop the status readout, then the wire colour, when the bar stops fitting. Container queries cannot read tokens, so the widths are rem. */
  .pane { container-type: inline-size; }
  @container (max-width: 40rem) { .drop-narrow { display: none; } }
  @container (max-width: 48rem) { .drop-narrower { display: none; } }
  .spin { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg) scale(var(--button-icon-scale)); } }
</style>
