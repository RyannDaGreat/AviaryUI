<!--
  Penguin Arcade: top bar (hub link, name, views, Demos, Open SWF, Saves, theme), the view, and the status bar (messages, undo, redo).
  URL: #/ library, #/demo/<id>, #/play/<id>, #/open, #/archive. ?theme=light|dark and ?family=<name> pick the look.
-->
<script>
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import Modal from "./aviary/svelte/Modal.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import ActionMenu from "./components/ActionMenu.svelte";
  import {squares} from "./aviary/bar/squares.js";
  import Library from "./views/Library.svelte";
  import Play from "./views/Play.svelte";
  import Archive from "./views/Archive.svelte";
  import {route, go} from "./lib/router.svelte.js";
  import {library, setPref, FAMILIES, undo, undoEdit, redoEdit, edit} from "./lib/state.svelte.js";
  import {status, attempt} from "./lib/status.svelte.js";
  import {saveBackup, loadBackup, stamp} from "./lib/backup.js";
  import {openLocal, playFile} from "./lib/local.svelte.js";
  import {RUFFLE_VERSION} from "./lib/ruffle.js";
  import {viewport} from "./lib/viewport.svelte.js";
  import {gameHasKeys} from "./lib/focus.js";
  import {COLLECTIONS, gamesIn} from "./data/demos.js";
  import {GAMES} from "./data/catalog.js";

  const params = new URLSearchParams(location.search);
  const SHORTCUTS = [
    ["Everywhere", [["Ctrl+O", "Open a .swf from your computer"], ["Ctrl+S", "Save a backup of saves and library"], ["Ctrl+Z", "Undo (favourites, history, imports)"], ["Ctrl+Shift+Z", "Redo"], ["?", "This list"]]],
    ["Library", [["/", "Search"], ["Esc", "Clear the search"]]],
    ["Playing (click outside the game, or hold Alt)", [["P or Space", "Pause"], ["M", "Mute"], ["Up / Down", "Volume"], ["F", "Fullscreen"], ["S", "Cycle scaling"], ["R", "Restart"], ["I", "Info panel"], ["B", "Favourite"], ["Esc", "Back to the library"]]],
  ];
  const SAVE_MENU = [
    {value: "save", label: "Save backup…"}, {value: "load", label: "Load backup…"}, {value: "saves", label: "Export all saves…"}, {value: "library", label: "Export library state…"}, {value: "clear", label: "Clear play history"},
  ];

  const prefersDark = matchMedia("(prefers-color-scheme: dark)").matches;
  let urlTheme = $state(params.get("theme")), urlFamily = $state(params.get("family"));  // a link's ?theme= and ?family= win until the user picks one
  const theme = $derived(urlTheme ?? library.prefs.theme ?? (prefersDark ? "dark" : "light"));
  const family = $derived(urlFamily ?? library.prefs.family);

  /** Command. Picks the colour mode and remembers it. */
  function chooseTheme(value) { urlTheme = value; setPref("theme", value); }
  /** Command. Picks the colour family and remembers it. */
  function chooseFamily(value) { urlFamily = value; setPref("family", value); }
  let shortcuts, dragging = $state(false);

  $effect(() => { Object.assign(document.documentElement.dataset, {theme, family}); });

  const RANDOM = "random";  // the Demos menu's last row: a game chosen by chance
  const demoItems = [...COLLECTIONS.filter(collection => gamesIn(collection).length).map(collection => ({value: collection.id, label: collection.title})), {value: RANDOM, label: "Surprise me"}];

  /** Command. Opens a demo collection, or a random game for "Surprise me". */
  function openDemo(id) {
    if (id === RANDOM) go("play", GAMES[Math.floor(Math.random() * GAMES.length)].id);
    else go("demo", id);
  }
  const familyItems = FAMILIES.map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}));

  /** Command. Runs one entry of the Saves menu. */
  function saveAction(choice) {
    const day = stamp(new Date());
    attempt(() => ({
      save: () => saveBackup(`penguin-arcade-backup-${day}.json`, {library: true, saves: true}),
      load: () => loadBackup(),
      saves: () => saveBackup(`penguin-arcade-saves-${day}.json`, {saves: true}),
      library: () => saveBackup(`penguin-arcade-library-${day}.json`, {library: true}),
      clear: async () => { edit("Cleared the play history", () => { library.history = {}; }); },
    }[choice]()));
  }

  /** Pure function. The narrow-window menu: every top-bar action in one list, with disabled rows as headings. */
  const moreItems = [
    {value: "h1", label: "Demos", disabled: true}, ...demoItems.map(item => ({value: `demo:${item.value}`, label: item.label})),
    {value: "h2", label: "Files", disabled: true}, {value: "open", label: "Open SWF…"}, ...SAVE_MENU.map(item => ({value: `save:${item.value}`, label: item.label})),
    {value: "h3", label: "Look", disabled: true}, ...familyItems.map(item => ({value: `family:${item.value}`, label: item.label})),
  ];
  /** Command. Runs one entry of the narrow-window menu. */
  function moreAction(choice) {
    const [kind, name] = choice.split(":");
    if (kind === "demo") openDemo(name);
    else if (kind === "save") saveAction(name);
    else if (kind === "family") chooseFamily(name);
    else if (kind === "open") attempt(openLocal);
  }

  /** Command. Application shortcuts that work in every view. */
  function keydown(event) {
    const typing = event.target.closest?.("input, textarea, select");
    const mod = event.ctrlKey || event.metaKey;
    if (mod && event.key.toLowerCase() === "o") { event.preventDefault(); attempt(openLocal); }
    else if (mod && event.key.toLowerCase() === "s") { event.preventDefault(); saveAction("save"); }
    else if (mod && !typing && !gameHasKeys() && event.key.toLowerCase() === "z") { event.preventDefault(); event.shiftKey ? redoEdit() : undoEdit(); }
    else if (mod && !typing && !gameHasKeys() && event.key.toLowerCase() === "y") { event.preventDefault(); redoEdit(); }
    else if (!mod && !typing && !gameHasKeys() && event.key === "?") { event.preventDefault(); shortcuts.open(); }
    else if (!mod && !typing && !gameHasKeys() && event.key === "/" && ["library", "demo"].includes(route.name)) { event.preventDefault(); library_view?.focusSearch(); }
  }
  let library_view = $state();

  /** Command. Drop a .swf on the window to play it. */
  function drop(event) {
    event.preventDefault();
    dragging = false;
    const file = event.dataTransfer.files[0];
    if (file) attempt(() => playFile(file));
  }
  /** Command. Shows the drop veil while a file is dragged over the window. */
  const dragOver = event => { if (event.dataTransfer?.types.includes("Files")) { event.preventDefault(); dragging = true; } };
</script>

<svelte:window onkeydown={keydown} ondragover={dragOver} ondragleave={event => { if (!event.relatedTarget) dragging = false; }} ondrop={drop} />

<div class="app">
  <div class="theme-toolbar" aria-label="Penguin Arcade">
    <a class="icon-button joined-control theme-control" href="../" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    {#if !viewport.narrow}<span class="bar-label joined-control brand" use:squares={{min: 4}}>Penguin Arcade</span>{/if}
    <button class="theme-control theme-tab sq-3" class:active={route.name !== "archive"} type="button" aria-pressed={route.name !== "archive"} onclick={() => go("library")}>Library</button>
    <button class="theme-control theme-tab sq-3" class:active={route.name === "archive"} type="button" aria-pressed={route.name === "archive"} onclick={() => go("archive")}>Archive</button>
    {#if viewport.narrow}
      <div class="bar-slot sq-5"><ActionMenu label="Menu" icon="mdi:menu" items={moreItems} onpick={moreAction} /></div>
      <div class="bar-fill"></div>
    {:else}
      <div class="bar-slot sq-5"><ActionMenu label="Demos" icon="mdi:movie-open-play-outline" items={demoItems} onpick={openDemo} /></div>
      <button class="theme-control sq-4" type="button" title="Ctrl+O" onclick={() => attempt(openLocal)}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon>Open SWF…</button>
      <div class="bar-fill"></div>
      <div class="bar-slot sq-5"><ActionMenu label="Saves" icon="mdi:content-save-outline" items={SAVE_MENU} onpick={saveAction} /></div>
      <div class="bar-slot sq-4"><Dropdown items={familyItems} value={family} ariaLabel="Colour family" onchange={chooseFamily} /></div>
    {/if}
    <button class="icon-button theme-control" type="button" aria-label={theme === "dark" ? "Light mode" : "Dark mode"} onclick={() => chooseTheme(theme === "dark" ? "light" : "dark")}><iconify-icon icon={theme === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    {#if !viewport.narrow}<button class="icon-button theme-control" type="button" aria-label="Shortcuts" onclick={() => shortcuts.open()}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>{/if}
  </div>

  <main class="view">
    {#if route.name === "archive"}<Archive />
    {:else if route.name === "play" || route.name === "open"}<Play />
    {:else}<Library bind:this={library_view} demo={route.name === "demo" ? route.id : null} />{/if}
  </main>

  <div class="theme-toolbar" aria-label="Status">
    <span class="bar-text message" class:error={status.error} role="status" aria-live="polite">{status.text || "Drop a .swf file anywhere to play it."}</span>
    <div class="bar-fill"></div>
    <span class="bar-readout joined-control" use:squares={{min: 4}}>Ruffle {RUFFLE_VERSION}</span>
    <button class="icon-button theme-control" type="button" aria-label="Undo" title="Ctrl+Z" disabled={!undo.past.length} onclick={undoEdit}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Redo" title="Ctrl+Shift+Z" disabled={!undo.future.length} onclick={redoEdit}><iconify-icon icon="mdi:redo"></iconify-icon></button>
  </div>
</div>

{#if dragging}<div class="drop" role="presentation"><iconify-icon icon="mdi:file-download-outline"></iconify-icon>Drop a .swf file to play it</div>{/if}

<Modal bind:this={shortcuts} title="Keyboard shortcuts" cancel="Close">
  <dl class="shortcuts">
    {#each SHORTCUTS as [heading, rows]}
      <dt class="shortcut-heading">{heading}</dt>
      {#each rows as [keys, action]}<dt><kbd>{keys}</kbd></dt><dd>{action}</dd>{/each}
    {/each}
  </dl>
</Modal>
<Ask />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .view { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }
  .app > .theme-toolbar:last-child { margin-top: calc(-1 * var(--line-width)); }
  .message.error { color: var(--color-error); }
  .drop { position: fixed; inset: var(--zero); z-index: var(--overlay-z-index); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-medium); background: var(--scrim); color: var(--text); font-family: var(--font-label); font-size: var(--font-size-heading); letter-spacing: var(--letter-spacing); pointer-events: none; }
  .drop iconify-icon { width: calc(2 * var(--toolbar-height)); height: calc(2 * var(--toolbar-height)); font-size: calc(2 * var(--toolbar-height)); }
  .shortcut-heading { grid-column: 1 / -1; margin: var(--space-medium) var(--zero) var(--zero); font-family: var(--font-label); font-size: var(--font-size-small); font-weight: normal; text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); }
  .shortcut-heading:first-child { margin-top: var(--zero); }
  .shortcuts { display: grid; grid-template-columns: max-content 1fr; gap: var(--space-small) var(--space-large); margin: var(--zero); font-size: var(--font-size-normal); }
  .shortcuts dd { margin: var(--zero); color: var(--muted); }
  .shortcuts kbd { padding: var(--zero) var(--space-small); border: var(--line-width) solid var(--line); background: var(--background); }
</style>
