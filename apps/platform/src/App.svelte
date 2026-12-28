<!--
  Penguin Platformer: a platformer level maker and player.
  Three views under one top bar: Levels (the demo campaign and your own levels), Editor (paint, place, inspect, play-test)
  and Play (the game). The workspace holds your levels as tabs, which are one level pack.
  URL params for checks and links: ?view=levels|editor, ?family=, ?theme=light|dark, ?play=<demoId>, ?edit=<demoId>,
  ?dialog=sound|help, ?test=1 (exposes window.__app).
-->
<script>
  import {onMount} from "svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import TabStrip from "./aviary/svelte/TabStrip.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {ask} from "./aviary/javascript/ask.svelte.js";
  import {squares} from "./aviary/bar/squares.js";
  import EditorCanvas from "./ui/EditorCanvas.svelte";
  import Palette from "./ui/Palette.svelte";
  import Inspector from "./ui/Inspector.svelte";
  import LevelsView from "./ui/LevelsView.svelte";
  import PlayView from "./ui/PlayView.svelte";
  import SoundDialog from "./ui/SoundDialog.svelte";
  import HelpDialog from "./ui/HelpDialog.svelte";
  import {Workspace} from "./ui/workspace.svelte.js";
  import {TOOLS} from "./ui/editor.svelte.js";
  import {createArt} from "./game/art.js";
  import {TILE_BY_CODE} from "./game/tiles.js";
  import {ENTITY_BY_TYPE} from "./game/entities.js";
  import {createLevel, toFile, levelProblems, readLevelFile} from "./game/level.js";
  import {cloneLevel} from "./game/history.js";
  import {saveText, openText, fileNameFor, hasFilePicker} from "./game/files.js";
  import {setVolume, setMuted, isMuted, getVolume, initAudio} from "./game/audio.js";
  import {playMusic, stopMusic} from "./game/music.js";
  import {TILE, THEME_NAMES} from "./game/constants.js";
  import {DEMOS, CAMPAIGN} from "./demos/index.js";
  import {loadJson, saveJson} from "./ui/storage.js";

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
  const KEY = {settings: "penguin-platformer:settings", records: "penguin-platformer:records", workspace: "penguin-platformer:workspace"};
  const ZOOM_STEP = 1.25;  // one zoom button press
  const AUTOSAVE_MS = 800;  // quiet time after an edit before the workspace is stored in the browser
  const NOTICE_MS = 4000;  // how long a status message stays
  const params = new URLSearchParams(location.search);

  const workspace = new Workspace();
  const editor = workspace.editor;
  const art = createArt();
  const stored = loadJson(KEY.settings, {});

  let view = $state(params.get("view") ?? "levels");
  let family = $state(params.get("family") ?? stored.family ?? "nocturne");
  let mode = $state(params.get("theme") ?? stored.mode ?? "dark");
  let grid = $state(true);
  let panning = $state(false);
  let play = $state(null);  // {levels, keys, start, campaign, spawn, exitLabel, back}
  let playRun = $state(0);  // changes for every new play session, so the Play view starts afresh
  let records = $state(loadJson(KEY.records, {}));
  let notice = $state(null);  // {text, error}
  let zoom = $state(1);
  let titleOn = $state(false);  // the title tune plays on the Levels view
  let muted = $state(false);  // mirrors the audio module's mute switch, so the app bar icon follows it
  let fileMenu = $state(), demoMenu = $state(), familyMenu = $state();
  let canvasView = $state(), sound, help;
  let noticeTimer = 0, saveTimer = 0;

  const level = $derived((void editor.version, editor.level));
  const counts = $derived.by(() => {
    void editor.version;
    const count = type => editor.level.entities.filter(e => e.type === type).length;
    const coins = editor.level.layers.main.reduce((n, code) => n + (code === "o" ? 1 : 0), 0);
    return {coins, gems: count("gem"), enemies: editor.level.entities.filter(e => ["waddler", "spikeback", "hopper", "flutter", "icicle", "cannon", "charger"].includes(e.type)).length};
  });
  const problems = $derived(levelProblems(level));
  const fileItems = [
    {value: "new", label: "New level", keys: "Alt+N"}, {value: "open", label: "Open file…", keys: "Ctrl+O"},
    {value: "save", label: "Save level", keys: "Ctrl+S"}, {value: "saveas", label: "Save level as…", keys: ""},
    {value: "savepack", label: "Save pack…", keys: ""}, {value: "clear", label: "Clear this layer", keys: ""},
  ];
  const demoItems = DEMOS.map((demo, index) => ({value: index, label: `${index + 1}. ${demo.name}`, keys: THEME_NAMES[demo.theme]}));
  const familyItems = FAMILIES.map(value => ({value, label: value}));

  $effect(() => { Object.assign(document.documentElement.dataset, {family, theme: mode}); });
  $effect(() => { saveJson(KEY.settings, {family, mode, volumes: {master: getVolume("master"), music: getVolume("music"), sfx: getVolume("sfx")}, muted: isMuted()}, report); });
  $effect(() => {  // the workspace is kept in the browser, so a reload never loses work
    void editor.version; void workspace.tabs;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveJson(KEY.workspace, {pack: workspace.packFile(), active: workspace.activeIndex}, report), AUTOSAVE_MS);
  });
  $effect(() => { document.title = view === "play" && play ? `${play.levels[0]?.name ?? ""} · Penguin Platformer` : `${level.name}${workspace.dirty ? " *" : ""} · Penguin Platformer`; });

  /** Command. Shows a status message (an error stays red). */
  function report(text, error = false) {
    notice = {text, error};
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice = null; }, NOTICE_MS);
    if (error) console.error(text);
  }

  /** Command. Runs a step of the user's request and reports a failure in the status bar (and the console). */
  async function attempt(what, work) {
    try { return await work(); } catch (error) { report(`${what}: ${error.message}`, true); console.error(error); return undefined; }  // reported to the user and the console
  }

  /** Command. Plays or stops the title tune (a gesture starts the audio). */
  function toggleTitle() {
    initAudio();
    titleOn = !titleOn;
    if (titleOn) playMusic("title"); else stopMusic();
  }
  /** Command. Stops the title tune, if it is playing. */
  function stopTitle() {
    if (!titleOn) return;
    titleOn = false; stopMusic();
  }

  /** Command. Switches view (leaving Play stops it). */
  function show(next) {
    if (next === "play" && !play) { startEditorPlay(false); return; }
    if (next !== "levels") stopTitle();
    view = next;
  }
  const fitSoon = () => requestAnimationFrame(() => canvasView?.fit(false, "start"));

  /** Command. Plays the editor's current level (from the start, or from the pointer's tile). */
  function startEditorPlay(fromHere, tile = null) {
    workspace.commit();
    const problemsNow = levelProblems(editor.level);
    if (problemsNow.length) { report(problemsNow.join(". "), true); view = "editor"; return; }
    const spawn = fromHere ? (tile ?? editor.lastHover ?? canvasView.centerTile()) : null;
    startPlay({levels: [editor.level], keys: [`mine:${editor.level.name}`], start: 0, campaign: false, spawn, exitLabel: "Back to editor", back: "editor"});
  }

  /** Command. Opens the Play view with a new session. */
  function startPlay(session) {
    stopTitle();
    play = session; playRun += 1; view = "play";
  }

  /** Command. Leaves Play for the view it was started from. */
  function exitPlay() {
    const back = play?.back ?? "levels";
    play = null; view = back;
  }

  const demoLevels = () => DEMOS.map(demo => demo.level);
  const demoKeys = () => DEMOS.map(demo => demo.id);
  /** Command. Plays the demos: one level, or the whole campaign from a level. */
  function playDemos(index, single) {
    startPlay({levels: single ? [DEMOS[index].level] : demoLevels(), keys: single ? [DEMOS[index].id] : demoKeys(), start: single ? 0 : index, campaign: !single, spawn: null, exitLabel: "Back to levels", back: "levels"});
  }
  /** Command. Plays the workspace's levels. */
  function playWork(index, single) {
    const levels = workspace.levels();
    const keys = levels.map(item => `mine:${item.name}`);
    const bad = levels.map(item => levelProblems(item)).findIndex(list => list.length);
    if (bad >= 0 && (!single || bad === index)) { report(`${levels[bad].name}: ${levelProblems(levels[bad]).join(". ")}`, true); return; }
    startPlay({levels: single ? [levels[index]] : levels, keys: single ? [keys[index]] : keys, start: single ? 0 : index, campaign: !single, spawn: null, exitLabel: "Back to levels", back: "levels"});
  }
  /** Command. A copy of a demo opens in the editor as a new tab. */
  function editDemo(index) {
    workspace.add(cloneLevel(DEMOS[index].level));
    stopTitle(); view = "editor"; fitSoon();
  }
  /** Command. A workspace level opens in the editor. */
  function editWork(index) {
    workspace.open(workspace.tabs[index].id);
    stopTitle(); view = "editor"; fitSoon();
  }

  /** Command. Records a best score; returns whether it beat the old one. */
  function record(key, score) {
    if (score <= (records[key] ?? 0)) return false;
    records = {...records, [key]: score};
    saveJson(KEY.records, records, report);
    return true;
  }

  /* ───────────── files ───────────── */

  /** Command. A new blank level as a new tab. */
  function newLevel() {
    workspace.add(createLevel({name: `Level ${workspace.tabs.length + 1}`}));
    stopTitle(); view = "editor"; fitSoon();
  }

  /** Command. Opens a level or pack file from the user's computer. */
  async function openFile() {
    await attempt("Open", async () => {
      const file = await openText("any");
      if (!file) return;
      const isPack = readLevelFile(file.text).kind === "pack";  // reads it first, so a file that is no level or pack is refused before anything is asked
      if (isPack && workspace.dirty) {
        const choice = await ask("Replace your levels?", "Opening a pack replaces the levels in your workspace, and some have unsaved changes.", [{value: "cancel", label: "Cancel"}, {value: "ok", label: "Open pack"}]);
        if (choice !== "ok") return;
      }
      const {kind, warnings, count} = workspace.loadText(file.text, file.handle);
      report(`${kind === "pack" ? `Opened pack with ${count} levels` : "Opened level"} ${file.name}${warnings.length ? `. ${warnings.join(". ")}` : ""}`, warnings.length > 0);
      view = "editor"; fitSoon();
    });
  }

  /** Command. Saves the open level as a file (to the same file again, unless asked for a new one). */
  async function saveLevel(asNew) {
    await attempt("Save", async () => {
      const text = JSON.stringify(toFile(editor.level), null, 1);
      const handle = await saveText(text, fileNameFor(editor.level.name, "level"), "level", asNew ? null : editor.fileHandle);
      if (handle === undefined) return;
      editor.fileHandle = handle; editor.dirty = false;
      report(hasFilePicker() ? `Saved ${editor.level.name}` : `Downloaded ${fileNameFor(editor.level.name, "level")}`);
    });
  }

  /** Command. Saves every level of the workspace as one pack file. */
  async function savePack() {
    await attempt("Save pack", async () => {
      const text = JSON.stringify(workspace.packFile(), null, 1);
      const handle = await saveText(text, fileNameFor(workspace.packName, "pack"), "pack", workspace.packHandle);
      if (handle === undefined) return;
      workspace.packHandle = handle; workspace.markSaved();
      report(hasFilePicker() ? `Saved pack ${workspace.packName}` : `Downloaded ${fileNameFor(workspace.packName, "pack")}`);
    });
  }

  /** Command. Runs a File menu choice. */
  function fileAction(value) {
    fileMenu = undefined;
    if (value === "new") newLevel();
    else if (value === "open") openFile();
    else if (value === "save") saveLevel(false);
    else if (value === "saveas") saveLevel(true);
    else if (value === "savepack") savePack();
    else if (value === "clear") { editor.clearLayer(editor.layer); report(`Cleared the ${editor.layer} layer`); }
  }

  /* ───────────── keyboard ───────────── */

  /** Query. Whether the keyboard is typing into a field or a dialog is open (shortcuts then stay out of the way). */
  const typing = event => event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || document.querySelector("dialog[open]") !== null;

  /** Command. Global shortcuts; a key a widget already used (an open menu taking Escape) is left alone. */
  function keydown(event) {
    if (view !== "editor" || event.defaultPrevented || typing(event) || event.repeat && event.code !== "Equal" && event.code !== "Minus") return;
    const ctrl = event.ctrlKey || event.metaKey;
    if (ctrl) {
      const key = event.key.toLowerCase();
      if (key === "z") { event.preventDefault(); event.shiftKey ? editor.redo() : editor.undo(); }
      else if (key === "y") { event.preventDefault(); editor.redo(); }
      else if (key === "s") { event.preventDefault(); saveLevel(false); }
      else if (key === "o") { event.preventDefault(); openFile(); }
      return;
    }
    if (event.altKey) { if (event.code === "KeyN") { event.preventDefault(); newLevel(); } return; }
    if (event.code === "Space") { event.preventDefault(); panning = true; return; }
    const tool = TOOLS.find(t => t.key === event.key.toUpperCase());
    if (tool) { editor.tool = tool.id; return; }
    switch (event.key) {
      case "1": editor.layer = "back"; break;
      case "2": editor.layer = "main"; break;
      case "3": editor.layer = "front"; break;
      case "g": case "G": grid = !grid; break;
      case "Delete": case "Backspace": editor.deleteSelected(); break;
      case "Escape": editor.selectedId = null; break;
      case "Enter": event.preventDefault(); startEditorPlay(event.shiftKey); break;
      case "=": case "+": canvasView.zoomBy(ZOOM_STEP); break;
      case "-": canvasView.zoomBy(1 / ZOOM_STEP); break;
      case "0": canvasView.fit(); break;
      default:
    }
  }
  const keyup = event => { if (event.code === "Space") panning = false; };

  /** Command. Remembers a volume or mute change. */
  const saveSound = () => { muted = isMuted(); saveJson(KEY.settings, {family, mode, volumes: {master: getVolume("master"), music: getVolume("music"), sfx: getVolume("sfx")}, muted: isMuted()}, report); };

  onMount(() => {
    for (const bus of ["master", "music", "sfx"]) if (stored.volumes?.[bus] !== undefined) setVolume(bus, stored.volumes[bus]);
    setMuted(stored.muted ?? false); muted = isMuted();
    const savedWorkspace = loadJson(KEY.workspace, null);
    if (savedWorkspace && !params.get("play") && !params.get("edit")) {
      try { workspace.loadStored(savedWorkspace); } catch (error) { report(`Could not restore your levels: ${error.message}`, true); }  // reported; the default level stays
    }
    const edit = DEMOS.findIndex(demo => demo.id === params.get("edit"));
    if (edit >= 0) editDemo(edit);
    const select = params.get("select");  // for checks: starts with the first object of this type selected
    if (select) editor.selectedId = editor.level.entities.find(e => e.type === select)?.id ?? null;
    const playId = DEMOS.findIndex(demo => demo.id === params.get("play"));
    if (playId >= 0) playDemos(playId, true);
    if (params.get("dialog") === "sound") sound.open();
    if (params.get("dialog") === "help") help.open();
    if (params.get("test")) window.__app = {workspace, editor, art, show, startEditorPlay, playDemos, get canvas() { return canvasView; }};
    const unload = event => { if (workspace.dirty) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", unload);
    if (view === "editor") fitSoon();
    return () => window.removeEventListener("beforeunload", unload);
  });
</script>

<svelte:window onkeydown={keydown} onkeyup={keyup} />

<main class="app">
  <div class="theme-toolbar" aria-label="App bar">
    <a class="icon-button theme-control" href="../" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control brand" use:squares={{min: 4}}>Penguin Platformer</span>
    {#each [["levels", "Levels"], ["editor", "Editor"], ["play", "Play"]] as [id, label]}
      <button class="theme-control theme-tab sq-3" class:active={view === id} type="button" aria-pressed={view === id} onclick={() => show(id)}>{label}</button>
    {/each}
    <div class="bar-slot sq-3 menu"><Dropdown items={fileItems} bind:value={fileMenu} ariaLabel="File" onchange={fileAction}>
      {#snippet trigger()}<iconify-icon icon="mdi:file-outline"></iconify-icon><span class="dd-trigger-label">File</span>{/snippet}
      {#snippet item(entry)}<span class="item"><span>{entry.label}</span><span class="keys">{entry.keys}</span></span>{/snippet}
    </Dropdown></div>
    <div class="bar-slot sq-3 menu"><Dropdown items={demoItems} bind:value={demoMenu} ariaLabel="Demos" onchange={index => { demoMenu = undefined; playDemos(index, true); }}>
      {#snippet trigger()}<iconify-icon icon="mdi:star-outline"></iconify-icon><span class="dd-trigger-label">Demos</span>{/snippet}
      {#snippet item(entry)}<span class="item"><span>{entry.label}</span><span class="keys">{entry.keys}</span></span>{/snippet}
    </Dropdown></div>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Sound" onclick={() => sound.open()}><iconify-icon icon={muted ? "mdi:volume-off" : "mdi:volume-high"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Controls" onclick={() => help.open()}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
    <div class="bar-slot sq-4 family"><Dropdown items={familyItems} value={family} ariaLabel="Colour family" onchange={value => { family = value; }} /></div>
    <button class="icon-button theme-control" type="button" aria-label={mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => { mode = mode === "dark" ? "light" : "dark"; }}><iconify-icon icon={mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
  </div>

  <div class="views">
    <section class="view" hidden={view !== "levels"} aria-label="Levels view">
      <LevelsView {workspace} {art} {records} {titleOn} ontitle={toggleTitle} onplaydemos={playDemos} oneditdemo={editDemo} onplaywork={playWork} oneditwork={editWork} onnew={newLevel} onopen={openFile} onsavepack={savePack} />
    </section>

    <section class="view editor" hidden={view !== "editor"} aria-label="Editor view">
      <div class="theme-toolbar" aria-label="Tool bar">
        <button class="icon-button theme-control" type="button" aria-label="Undo (Ctrl+Z)" disabled={!editor.history.undo.length} onclick={() => editor.undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Redo (Ctrl+Shift+Z)" disabled={!editor.history.redo.length} onclick={() => editor.redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
        {#each TOOLS as tool}
          <button class="icon-button theme-control" class:active={editor.tool === tool.id} type="button" aria-label={`${tool.label} (${tool.key})`} aria-pressed={editor.tool === tool.id} onclick={() => { editor.tool = tool.id; }}><iconify-icon icon={tool.icon}></iconify-icon></button>
        {/each}
        <span class="bar-label joined-control sq-2">Layer</span>
        {#each [["back", "Back"], ["main", "Main"], ["front", "Front"]] as [id, label], n}
          <button class="theme-control theme-tab sq-2" class:active={editor.layer === id} type="button" aria-label={`${label} layer (${n + 1})`} aria-pressed={editor.layer === id} onclick={() => { editor.layer = id; }}>{label}</button>
        {/each}
        <button class="icon-button theme-control" class:active={grid} type="button" aria-label="Grid (G)" aria-pressed={grid} onclick={() => { grid = !grid; }}><iconify-icon icon="mdi:grid"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Zoom out (-)" onclick={() => canvasView.zoomBy(1 / ZOOM_STEP)}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
        <span class="bar-readout joined-control sq-2">{Math.round(zoom * 100)}%</span>
        <button class="icon-button theme-control" type="button" aria-label="Zoom in (+)" onclick={() => canvasView.zoomBy(ZOOM_STEP)}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Fit level (0)" onclick={() => canvasView.fit()}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
        <div class="bar-fill"></div>
        <button class="icon-button theme-control" type="button" aria-label="Play from here (Shift+Enter, Alt+click)" onclick={() => startEditorPlay(true)}><iconify-icon icon="mdi:map-marker-right-outline"></iconify-icon></button>
        <button class="theme-control bar-primary sq-3" type="button" aria-label="Play (Enter)" onclick={() => startEditorPlay(false)}><iconify-icon icon="mdi:play"></iconify-icon>Play</button>
      </div>
      <div class="theme-toolbar" aria-label="Level tabs">
        <TabStrip tabs={workspace.tabList} open={workspace.activeId} label="Levels in this pack" addLabel="New level" onselect={id => { workspace.open(id); fitSoon(); }} onrename={(id, name) => workspace.rename(id, name)}
          onclose={id => { workspace.close(id); fitSoon(); }} onadd={newLevel} onorder={ids => workspace.reorder(ids)} />
        <label class="bar-input joined-control sq-6"><span>Pack</span><input bind:value={workspace.packName} aria-label="Pack name" /></label>
      </div>
      <div class="panes">
        <SplitPane orientation="horizontal" splits={[0.8]} snapFrom="end">
          {#snippet children(outer)}
            {#if outer === 0}
              <SplitPane orientation="horizontal" splits={[0.2]}>
                {#snippet children(inner)}
                  {#if inner === 0}
                    <Palette {editor} {art} />
                  {:else}
                    <EditorCanvas bind:this={canvasView} {editor} {art} {grid} {panning} onviewport={vp => { zoom = vp.zoom; }} onplayfrom={tile => startEditorPlay(true, tile)} />
                  {/if}
                {/snippet}
              </SplitPane>
            {:else}
              <Inspector {editor} active={view === "editor"} />
            {/if}
          {/snippet}
        </SplitPane>
      </div>
      <div class="theme-toolbar" aria-label="Status bar">
        <span class="bar-readout joined-control sq-3" aria-label="Pointer tile">{editor.hover ? `x ${editor.hover.x}  y ${editor.hover.y}` : "x -  y -"}</span>
        <span class="bar-readout joined-control sq-4">{level.width}×{level.height} tiles</span>
        <span class="bar-text">{counts.coins} coins · {counts.gems} gems · {counts.enemies} enemies</span>
        <div class="bar-fill"></div>
        {#if problems.length}<span class="bar-text problem">{problems[0]}</span>{/if}
        {#if workspace.dirty}<span class="bar-text">unsaved</span>{/if}
      </div>
    </section>

    {#if play}
      <section class="view" aria-label="Play view">
        {#key playRun}
          <PlayView {art} levels={play.levels} keys={play.keys} start={play.start} campaign={play.campaign} spawn={play.spawn} exitLabel={play.exitLabel} onexit={exitPlay} onrecord={record} />
        {/key}
      </section>
    {/if}
  </div>

  <div class="theme-toolbar" aria-label="Message bar">
    <span class="bar-text" class:problem={notice?.error} role="status">{notice?.text ?? (view === "levels" ? `${DEMOS.length} demo levels, ${CAMPAIGN.name}. Play one, or open it in the editor.` : view === "editor" ? `${editor.tool} · ${editor.layer} layer · brush ${(editor.brush.kind === "tile" ? TILE_BY_CODE : ENTITY_BY_TYPE)[editor.brush.id].label}` : "")}</span>
  </div>
</main>

<SoundDialog bind:this={sound} onchange={saveSound} />
<HelpDialog bind:this={help} />
<Ask />

<style>
  /* The app bar needs 27 squares; a narrower window scrolls sideways instead of clipping bars. */
  .app { --app-min-width: calc(27 * var(--toolbar-step) + var(--line-width)); position: absolute; inset: var(--zero); min-width: var(--app-min-width); display: flex; flex-direction: column; background: var(--background); }
  .views { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); margin-bottom: calc(-1 * var(--line-width)); }
  .view { position: absolute; inset: var(--zero); display: flex; flex-direction: column; }
  .view[hidden] { display: none; }
  .view:not(.editor) { background: var(--background); }
  .editor .panes { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); margin-bottom: calc(-1 * var(--line-width)); }
  .problem { color: var(--color-error); }
  .item { display: flex; justify-content: space-between; gap: var(--space-large); }
  .keys { color: var(--muted); font-size: var(--font-size-small); }
  .dd-trigger-label { flex: 1; text-align: left; }
  /* A command menu is as wide as its content (never narrower than its trigger), left edges aligned. */
  :global(.menu .dd-menu) { right: auto; min-width: var(--full); width: max-content; }
</style>
