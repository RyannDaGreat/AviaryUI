<script>
  import {onMount, untrack} from "svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import SearchableDropdown from "./aviary/svelte/SearchableDropdown.svelte";
  import Modal from "./aviary/svelte/Modal.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import {createRegistry} from "./aviary/javascript/commands.js";
  import {ask} from "./aviary/javascript/ask.svelte.js";
  import {squares} from "./aviary/bar/squares.js";
  import PlayView from "./ui/PlayView.svelte";
  import EditorView from "./ui/EditorView.svelte";
  import TableChooser from "./ui/TableChooser.svelte";
  import {DEMO_TABLES, tableById} from "./game/tables/index.js";
  import {newTable} from "./game/tables/template.js";
  import {normalizeTable, clone} from "./game/table.js";
  import {createAudio} from "./game/audio.js";
  import {saveTable, openTable} from "./game/files.js";
  import {loadSettings, saveSettings, loadScores, addScore, writeJson, readJson, storageStatus, qualifies} from "./game/storage.js";
  import {formatScore} from "./game/dmd.js";

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
  const STATUS_SECONDS = 5;             // how long a status message stays in the bar
  const AUTOSAVE_DELAY_MS = 600;        // pause after the last edit before the working table is written to storage
  const WORKING_KEY = "working";
  const LOADED_KEY = "loaded";          // the menu row of the table on screen when it is not a built-in one

  const params = new URLSearchParams(location.search);
  const settings = $state({...loadSettings(), ...(params.get("theme") ? {mode: params.get("theme")} : {}), ...(params.get("family") ? {family: params.get("family")} : {})});
  const audio = createAudio();

  const startTable = readJson(WORKING_KEY, null);
  let view = $state(params.get("view") === "edit" ? "edit" : "play");
  const firstTable = normalizeTable(clone(DEMO_TABLES.find(t => t.id === params.get("table")) ?? DEMO_TABLES[0]));
  let playTable = $state(firstTable);
  let editTable = $state(clone(firstTable));
  let testing = $state(false);
  let hud = $state({phase: "attract"});
  let status = $state(storageStatus.problem);
  let scoresVersion = $state(0);
  let chooser, settingsDialog, scoresDialog, nameDialog;
  let play = $state(), editor = $state();
  let paletteOpen = $state(false);
  let fileValue = $state();
  let entryName = $state("");
  let pendingScore = $state(0);
  let editorDirty = $state(false);
  let editState = $state({tool: "select", drawing: false, count: 0, canUndo: false, canRedo: false});
  let statusTimer, autosaveTimer;

  const loaded = $derived(view === "play" ? playTable : editTable);  // the table on screen
  // A table that is not a built-in one (a new table, an opened file, a renamed copy) gets its own row, named as it is now.
  const isCustom = $derived(DEMO_TABLES.find(table => table.id === loaded.id)?.name !== loaded.name);
  const tableItems = $derived([
    ...DEMO_TABLES.map(table => ({value: table.id, label: table.name})),
    ...(isCustom ? [{value: LOADED_KEY, label: loaded.name}] : []),
    ...(startTable ? [{value: WORKING_KEY, label: `Autosaved: ${startTable.name}`}] : []),
  ]);
  const currentId = $derived(isCustom ? LOADED_KEY : loaded.id);
  const context = $derived({view, phase: hud.phase, edit: editState});

  $effect(() => { Object.assign(document.documentElement.dataset, {theme: settings.mode, family: settings.family}); });
  $effect(() => { audio.masterVolume = settings.volume; audio.musicVolume = settings.music; audio.muted = settings.muted; });
  $effect(() => { try { saveSettings($state.snapshot(settings)); } catch (error) { say(error.message); } });

  /** Command. Shows a message in the top bar for a few seconds. */
  function say(text) {
    status = text;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { status = ""; }, STATUS_SECONDS * 1000);
  }

  /** Command. Runs an async step and shows its error in a dialog instead of letting it vanish. */
  async function guarded(title, step) {
    try { await step(); } catch (error) {
      if (error?.name === "AbortError") return;  // the user closed the file picker
      await ask(title, error.message, [{value: "ok", label: "OK"}]);
    }
  }

  /** Command. Makes a table the one being played and edited. */
  function useTable(raw, {toView} = {}) {
    const table = normalizeTable(clone(raw));
    playTable = table;
    editTable = clone(table);
    testing = false;
    editorDirty = false;
    if (toView) view = toView;
  }

  /** Command. Picks a table from the menu (asks first if the editor holds unsaved edits). */
  async function pickTable(id) {
    if (id === LOADED_KEY) return;  // that table is already on screen
    if (editorDirty && (await ask("Discard changes?", "The table in the editor has changes. Picking another table replaces them (an autosaved copy stays in the Table menu).", [{value: "cancel", label: "Keep editing"}, {value: "go", label: "Replace"}])) !== "go") return;
    useTable(id === WORKING_KEY ? startTable : tableById(id));
  }

  /** Command. Switches between the two views; leaving the editor hands its table to the game. */
  function showView(next) {
    if (next === view) return;
    if (next === "play") { playTable = normalizeTable(clone($state.snapshot(editTable))); testing = editorDirty; }
    if (next === "edit") hud = {phase: "attract"};
    view = next;
  }

  /** Command. Test play from the editor. */
  function testPlay() {
    showView("play");
    queueMicrotask(() => play?.start());
  }

  async function fileNew() { await guarded("Cannot start a new table", async () => { useTable(newTable(), {toView: "edit"}); say("New table"); }); }
  async function fileOpen() {
    await guarded("Cannot open the file", async () => {
      const table = await openTable();
      useTable(table);
      say(`Opened ${table.name}`);
    });
  }
  async function fileSave() {
    await guarded("Cannot save the file", async () => {
      const table = view === "edit" ? normalizeTable(clone($state.snapshot(editTable))) : playTable;
      const where = await saveTable(table);
      editorDirty = false;
      say(where === "downloaded" ? `Downloaded ${table.name}` : `Saved ${where}`);
    });
  }
  const FILE_ACTIONS = {new: fileNew, open: fileOpen, save: fileSave};
  const FILE_ITEMS = [{value: "new", label: "New table"}, {value: "open", label: "Open file"}, {value: "save", label: "Save file"}];
  /** Command. A File menu choice; the menu stays a plain list of actions (its value is reset). */
  function fileChosen(value) { fileValue = undefined; FILE_ACTIONS[value](); }

  /** Command. The editor changed the table: keep a working copy in browser storage. */
  function edited(snapshot) {
    editorDirty = true;
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => { try { writeJson(WORKING_KEY, snapshot()); } catch (error) { say(error.message); } }, AUTOSAVE_DELAY_MS);
  }

  /** Command. A game ended: ask for initials if the score earns a place. */
  function gameOver({score}) {
    if (testing || !qualifies(score)) return;
    pendingScore = score;
    entryName = "";
    nameDialog.open();
  }

  /** Command. Stores the entered initials. */
  function saveEntry() {
    addScore(playTable.id, entryName || "---", pendingScore);
    scoresVersion++;
    nameDialog.close();
    say(`Saved score ${formatScore(pendingScore)}`);
  }

  /** Command. Key actions the game view does not handle itself. */
  function playAction(action) {
    if (action === "pause") play.pause();
    else if (action === "mute") settings.muted = !settings.muted;
  }

  const commands = createRegistry();
  commands.register(
    {id: "left", label: "Left flipper", group: "Play", keys: ["Z"], aliases: [["ArrowLeft"]], hint: "Left", native: true, when: c => c.view === "play"},
    {id: "right", label: "Right flipper", group: "Play", keys: ["/"], aliases: [["ArrowRight"]], hint: "Right", native: true, when: c => c.view === "play"},
    {id: "plunger", label: "Plunger", group: "Play", keys: ["Space"], hint: "Plunger", native: true, when: c => c.view === "play"},
    {id: "nudge", label: "Nudge", group: "Play", keys: ["A"], aliases: [["D"], ["W"]], hint: "Nudge", native: true, when: c => c.view === "play"},
    {id: "startKey", label: "Start game", group: "Play", keys: ["Enter"], hint: "Start", native: true, when: c => c.view === "play" && c.phase === "attract"},
    {id: "pauseKey", label: "Pause", group: "Play", keys: ["P"], hint: "Pause", native: true, when: c => c.view === "play" && c.phase !== "attract"},
    {id: "muteKey", label: "Mute", group: "Play", keys: ["M"], hint: false, native: true, when: c => c.view === "play"},
    {id: "start", label: "Start game", group: "Play", icon: "mdi:play", when: c => c.view === "play", run: () => play.start()},
    {id: "pause", label: "Pause or resume", group: "Play", icon: "mdi:pause", when: c => c.view === "play", run: () => play.pause()},
    {id: "tables", label: "Choose a table", group: "Tables", icon: "mdi:view-grid-outline", keys: ["T"], hint: "Tables", when: c => c.view === "play", run: () => chooser.open()},
    {id: "scores", label: "High scores", group: "Tables", icon: "mdi:trophy-outline", run: () => scoresDialog.open()},
    {id: "editView", label: "Open the table editor", group: "View", icon: "mdi:pencil-ruler", keys: ["E"], hint: "Editor", when: c => c.view === "play", run: () => showView("edit")},
    {id: "playView", label: "Back to the game", group: "View", icon: "mdi:gamepad-variant-outline", keys: ["Escape"], hint: "Game", when: c => c.view === "edit" && c.edit.tool === "select" && !c.edit.drawing && c.edit.count === 0, run: () => showView("play")},
    {id: "test", label: "Test play this table", group: "Editor", icon: "mdi:play-circle-outline", keys: ["Mod", "Enter"], hint: "Test", when: c => c.view === "edit", run: testPlay},
    {id: "fileNew", label: "New table", group: "File", icon: "mdi:file-plus-outline", run: fileNew},
    {id: "fileOpen", label: "Open table file", group: "File", icon: "mdi:folder-open-outline", keys: ["Mod", "O"], run: fileOpen},
    {id: "fileSave", label: "Save table file", group: "File", icon: "mdi:content-save-outline", keys: ["Mod", "S"], run: fileSave},
    {id: "settings", label: "Settings and help", group: "View", icon: "mdi:cog-outline", run: () => settingsDialog.open()},
    {id: "mode", label: "Toggle light and dark", group: "View", icon: "mdi:theme-light-dark", keys: ["Mod", "Shift", "L"], hint: false, state: () => (settings.mode === "dark" ? "Dark" : "Light"), run: () => { settings.mode = settings.mode === "dark" ? "light" : "dark"; }},
    {id: "tilt", label: "Tilted playfield view", group: "View", icon: "mdi:perspective-less", state: () => settings.tilt, run: () => { settings.tilt = !settings.tilt; }},
  );
  onMount(() => {
    const stopKeys = commands.listen(() => context);
    const unlock = () => audio.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => { stopKeys?.(); window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
  });
  $effect(() => { if (view === "edit" && editor) return editor.register(commands); });
</script>

<div class="theme-toolbar" aria-label="App bar">
  <a class="joined-control icon-button" href="../" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
  <span class="bar-label joined-control name narrow-hide" use:squares={{min: 4}}>Penguin Pinball</span>
  <button class="theme-control theme-tab sq-2 view-tab" class:active={view === "play"} type="button" aria-label="Play" aria-pressed={view === "play"} onclick={() => showView("play")}><iconify-icon class="narrow-only" icon="mdi:gamepad-variant-outline"></iconify-icon><span class="narrow-hide">Play</span></button>
  <button class="theme-control theme-tab sq-2 view-tab" class:active={view === "edit"} type="button" aria-label="Edit" aria-pressed={view === "edit"} onclick={() => showView("edit")}><iconify-icon class="narrow-only" icon="mdi:pencil-ruler"></iconify-icon><span class="narrow-hide">Edit</span></button>
  <div class="bar-slot bar-dropdown tables"><SearchableDropdown label="Table" items={tableItems} value={currentId} searchPlaceholder="Find a table" onchange={pickTable} /></div>
  <span class="bar-text bar-fill" role="status" aria-live="polite">{status}</span>
  <div class="bar-slot sq-3 narrow-hide"><Dropdown items={FILE_ITEMS} bind:value={fileValue} ariaLabel="File" onchange={fileChosen}>{#snippet trigger()}<span class="file-label">File</span>{/snippet}</Dropdown></div>
  {#if view === "play"}
    <button class="theme-control bar-primary sq-3 start" type="button" aria-label={hud.phase === "attract" || hud.phase === "over" ? "Start" : "Again"} onclick={() => play.start()}><iconify-icon icon={hud.phase === "attract" || hud.phase === "over" ? "mdi:play" : "mdi:restart"}></iconify-icon><span class="narrow-hide">{hud.phase === "attract" || hud.phase === "over" ? "Start" : "Again"}</span></button>
    <button class="icon-button theme-control" type="button" aria-label={hud.paused ? "Resume" : "Pause"} aria-pressed={Boolean(hud.paused)} disabled={hud.phase === "attract"} onclick={() => play.pause()}><iconify-icon icon={hud.paused ? "mdi:play" : "mdi:pause"}></iconify-icon></button>
    <button class="icon-button theme-control narrow-hide" type="button" aria-label="Tables" onclick={() => chooser.open()}><iconify-icon icon="mdi:view-grid-outline"></iconify-icon></button>
    <button class="icon-button theme-control narrow-hide" type="button" aria-label="High scores" onclick={() => scoresDialog.open()}><iconify-icon icon="mdi:trophy-outline"></iconify-icon></button>
  {:else}
    <button class="icon-button theme-control" type="button" aria-label="Undo" disabled={!editState.canUndo} onclick={() => editor.undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Redo" disabled={!editState.canRedo} onclick={() => editor.redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <button class="theme-control bar-primary sq-3 start" type="button" aria-label="Test" onclick={testPlay}><iconify-icon icon="mdi:play"></iconify-icon><span class="narrow-hide">Test</span></button>
  {/if}
  <button class="icon-button theme-control" type="button" aria-label="Settings and help" onclick={() => settingsDialog.open()}><iconify-icon icon="mdi:cog-outline"></iconify-icon></button>
  <button class="icon-button theme-control narrow-hide" type="button" aria-label={settings.mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => { settings.mode = settings.mode === "dark" ? "light" : "dark"; }}><iconify-icon icon={settings.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
  <button class="icon-button theme-control narrow-hide" type="button" aria-label="Command palette" onclick={() => { paletteOpen = true; }}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
</div>

<div class="view">
  {#if view === "play"}
    <PlayView bind:this={play} table={playTable} {settings} {audio} {testing} {scoresVersion} bind:hud onaction={playAction} ongameover={gameOver} />
  {:else}
    <EditorView bind:this={editor} bind:table={editTable} bind:state={editState} {settings} onchange={edited} />
  {/if}
</div>
<div class="shortcut-slot"><ShortcutBar {commands} {context} /></div>
<CommandPalette {commands} {context} bind:open={paletteOpen} />
<Ask />

<TableChooser bind:this={chooser} tables={DEMO_TABLES} current={playTable.id} onpick={pickTable} onopen={fileOpen} onnew={fileNew} />

<Modal bind:this={settingsDialog} title="Settings" class="fit">
  <div class="settings-grid">
    <div class="prop-head">Look</div>
    <div class="prop-row"><span>Colour family</span><div class="dd-cell"><Dropdown items={FAMILIES.map(value => ({value, label: value}))} bind:value={settings.family} ariaLabel="Colour family" /></div></div>
    <div class="prop-row"><span>Mode</span><div class="dd-cell"><Dropdown items={[{value: "dark", label: "Dark"}, {value: "light", label: "Light"}]} bind:value={settings.mode} ariaLabel="Mode" /></div></div>
    <div class="prop-row"><span>Tilted playfield</span><input type="checkbox" bind:checked={settings.tilt} aria-label="Tilted playfield" /></div>
    <div class="prop-row"><span>Sparks and confetti</span><input type="checkbox" bind:checked={settings.particles} aria-label="Sparks and confetti" /></div>
    <div class="prop-row"><span>Layout</span><div class="dd-cell"><Dropdown items={[{value: "auto", label: "Upright"}, {value: "sideways", label: "Sideways"}]} bind:value={settings.layout} ariaLabel="Layout" /></div></div>
    <div class="prop-head">Sound</div>
    <div class="prop-row"><span>Volume</span><input type="range" min="0" max="1" step="0.05" bind:value={settings.volume} aria-label="Volume" /></div>
    <div class="prop-row"><span>Music</span><input type="range" min="0" max="1" step="0.05" bind:value={settings.music} aria-label="Music volume" /></div>
    <div class="prop-row"><span>Mute</span><input type="checkbox" bind:checked={settings.muted} aria-label="Mute" /></div>
    <div class="prop-head">Touch</div>
    <div class="prop-row"><span>Touch controls</span><div class="dd-cell"><Dropdown items={[{value: "auto", label: "Auto"}, {value: "on", label: "Always"}, {value: "off", label: "Never"}]} bind:value={settings.touch} ariaLabel="Touch controls" /></div></div>
    <p class="note">Touch: the lower half of the playfield is the two flippers. The round button is the plunger; the arrows nudge.</p>
    <p class="note">{window.isSecureContext ? "Gamepads work on this page." : "Gamepads need https or localhost. This page is plain http, so the browser hides them. Keyboard and touch work."}</p>
    {#if storageStatus.problem}<p class="note error-note">{storageStatus.problem}</p>{/if}
  </div>
</Modal>

<Modal bind:this={scoresDialog} title="High scores" class="fit" cancel="Close">
  <div class="prop-head">{view === "play" ? playTable.name : editTable.name}</div>
  {#key scoresVersion + (view === "play" ? playTable.id : editTable.id)}
    {@const list = loadScores(view === "play" ? playTable.id : editTable.id)}
    {#if list.length === 0}<p class="note">No scores yet. Play a game to set one.</p>{:else}
      <ol class="score-list">{#each list as entry, i}<li><span class="muted">{i + 1}</span><span>{entry.name}</span><span>{formatScore(entry.score)}</span><span class="muted">{entry.date}</span></li>{/each}</ol>
    {/if}
  {/key}
</Modal>

<Modal bind:this={nameDialog} title="New high score" class="fit" cancel="Skip">
  <div class="prop-head">Score {formatScore(pendingScore)}</div>
  <div class="prop-row"><span>Name</span><input type="text" bind:value={entryName} aria-label="Name" placeholder="PLAYER" onkeydown={event => event.key === "Enter" && saveEntry()} /></div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={saveEntry}>Save</button>{/snippet}
</Modal>

<style>
  .name { white-space: nowrap; }
  .narrow-only { display: none; }  /* the icon that stands in for a tab's word on a narrow window */
  .file-label { flex: 1; text-align: center; font-family: var(--font-label); text-transform: uppercase; font-size: var(--font-size-small); }
  .tables { min-width: calc(2 * var(--toolbar-step)); }
  .shortcut-slot { display: contents; }
  /* A touch screen has no keyboard to teach: the shortcut bar would only eat height. */
  @media (pointer: coarse) { .shortcut-slot { display: none; } }
  /* Window width (px) below which the bar keeps only its main controls and the main action shrinks to an icon; media queries cannot read tokens. */
  @media (max-width: 760px) {
    .narrow-hide { display: none; }
    .tables { flex: none; width: calc(2 * var(--toolbar-step) + var(--line-width)); }
    :global(:root body .theme-toolbar) :is(.start, .view-tab) { width: var(--toolbar-height); }
    .narrow-only { display: inline-block; }
  }
  .settings-grid { display: flex; flex-direction: column; min-width: calc(14 * var(--toolbar-step)); }
  .note { margin: var(--zero); padding: var(--space-small) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); line-height: 1.5; }
  .error-note { color: var(--color-error); }
  .score-list { margin: var(--zero); padding: var(--zero); list-style: none; min-width: calc(12 * var(--toolbar-step)); }
  .score-list li { display: grid; grid-template-columns: var(--toolbar-height) 1fr 1fr 1fr; align-items: center; height: var(--row-height); padding: var(--zero) var(--text-inset); border-bottom: var(--line-width) solid var(--line); font-family: var(--font-code); font-size: var(--font-size-small); }
  .prop-row input[type="range"] { width: calc(8 * var(--toolbar-step)); accent-color: var(--accent); }
</style>
