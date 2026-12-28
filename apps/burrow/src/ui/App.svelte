<!--
  App: the top bar (Penguin Suite link, name, Game / Demos menus, settings, help, theme), the current screen, and the shortcut bar.
  URL parameters (for tests and links): ?view=title|play|map|inventory|crafting|settings|help, ?demo=<key>, ?theme=light|dark, ?family=<name>.
-->
<script>
  import {onMount} from "svelte";
  import {startTitleMusic, stopTitleMusic} from "./audio.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Ask from "../aviary/svelte/Ask.svelte";
  import CommandPalette from "../aviary/svelte/CommandPalette.svelte";
  import ShortcutBar from "../aviary/svelte/ShortcutBar.svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {createRegistry} from "../aviary/javascript/commands.js";
  import {squares} from "../aviary/bar/squares.js";
  import MenuButton from "./MenuButton.svelte";
  import TitleScreen from "./TitleScreen.svelte";
  import LoadingScreen from "./LoadingScreen.svelte";
  import PlayView from "./PlayView.svelte";
  import SettingsDialog from "./SettingsDialog.svelte";
  import HelpDialog from "./HelpDialog.svelte";
  import HeldItem from "./HeldItem.svelte";
  import {app, hud, clockText} from "./app.svelte.js";
  import {settings, loadSettings, saveSettings} from "./settings.svelte.js";
  import {saveWorldFile, loadWorldFile, saveCharacterFile, loadCharacterFile, startDemo, leaveToTitle} from "./session.js";
  import {DEMOS} from "../game/demos.js";

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"].map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}));
  const params = new URLSearchParams(location.search);
  let settingsDialog, helpDialog, fatalDialog;
  let paletteOpen = $state(false);

  const playing = $derived(app.screen === "play");
  const context = $derived({screen: app.screen, panel: app.panel, creative: hud.creative});

  /** Command. Run a promise-returning action and show a failure in the fatal dialog (not in the console only). */
  const guarded = fn => async (...args) => { try { await fn(...args); } catch (e) { console.error(e); app.fatal = e.message; } };

  const commands = createRegistry();
  const inPlay = c => c.screen === "play";
  commands.register(
    {id: "save", label: "Save world", group: "File", icon: "mdi:content-save", keys: ["Mod", "S"], when: inPlay, run: guarded(saveWorldFile)},
    {id: "open", label: "Open world file", group: "File", icon: "mdi:folder-open", keys: ["Mod", "O"], run: guarded(loadWorldFile)},
    {id: "savechar", label: "Save character", group: "File", icon: "mdi:account-arrow-down", when: inPlay, run: guarded(saveCharacterFile)},
    {id: "loadchar", label: "Load character", group: "File", icon: "mdi:account-arrow-up", when: inPlay, run: guarded(loadCharacterFile)},
    {id: "title", label: "Back to the title screen", group: "File", icon: "mdi:home", when: inPlay, run: leaveToTitle},
    {id: "settings", label: "Settings", group: "View", icon: "mdi:cog", run: () => settingsDialog.open()},
    {id: "help", label: "How to play", group: "View", icon: "mdi:help-circle-outline", keys: ["F1"], run: () => helpDialog.open()},
    {id: "theme", label: "Toggle light and dark", group: "View", icon: "mdi:theme-light-dark", keys: ["Mod", "Shift", "L"], hint: false, state: () => (settings.interface.theme === "dark" ? "Dark" : "Light"), run: toggleTheme},
    {id: "inventory", label: "Inventory", group: "Game", icon: "mdi:bag-personal", when: inPlay, run: () => togglePanel("inventory")},
    {id: "crafting", label: "Crafting", group: "Game", icon: "mdi:hammer-wrench", when: inPlay, run: () => togglePanel("crafting")},
    {id: "map", label: "World map", group: "Game", icon: "mdi:map", when: inPlay, run: () => togglePanel("map")},
    {id: "creative", label: "Item browser", group: "Game", icon: "mdi:treasure-chest", when: c => inPlay(c) && c.creative, run: () => togglePanel("creative")},
    ...DEMOS.map(d => ({id: `demo-${d.key}`, label: d.name, group: "Demos", icon: "mdi:play-circle-outline", run: guarded(() => startDemo(d.key))})),
    // keys the input layer handles itself (rebindable in Settings): shown in the bar, never run here
    {id: "k-left", label: "Left", keys: ["A"], native: true, palette: false, when: inPlay},
    {id: "k-right", label: "Right", keys: ["D"], native: true, palette: false, when: inPlay},
    {id: "k-jump", label: "Jump", keys: ["Space"], native: true, palette: false, when: inPlay},
    {id: "k-use", label: "Use item", keys: ["Click"], native: true, palette: false, when: inPlay},
    {id: "k-inv", label: "Inventory", keys: ["I"], native: true, palette: false, when: inPlay},
    {id: "k-craft", label: "Crafting", keys: ["C"], native: true, palette: false, when: inPlay},
    {id: "k-map", label: "Map", keys: ["M"], native: true, palette: false, when: inPlay},
    {id: "k-items", label: "Items", keys: ["B"], native: true, palette: false, when: c => inPlay(c) && c.creative},
  );

  /** Command. Open a docked panel, or close it when it is already open. */
  function togglePanel(name) { app.panel = app.panel === name ? null : name; }
  /** Command. Switch light and dark mode. */
  function toggleTheme() { settings.interface.theme = settings.interface.theme === "dark" ? "light" : "dark"; }

  const gameItems = $derived([
    {value: "title", label: "Title screen", disabled: !playing},
    {value: "save", label: "Save world", disabled: !playing},
    {value: "open", label: "Open world file"},
    {value: "savechar", label: "Save character", disabled: !playing},
    {value: "loadchar", label: "Load character", disabled: !playing},
  ]);
  const demoItems = DEMOS.map(d => ({value: d.key, label: d.name}));
  const GAME_ACTIONS = {title: leaveToTitle, save: saveWorldFile, open: loadWorldFile, savechar: saveCharacterFile, loadchar: loadCharacterFile};
  const runGameItem = v => GAME_ACTIONS[v]();

  loadSettings();  // before the save effect below runs: otherwise the first save writes the defaults over what the user saved
  $effect(() => { Object.assign(document.documentElement.dataset, {theme: settings.interface.theme, family: settings.interface.family}); });
  $effect(() => { JSON.stringify(settings); saveSettings(); });

  onMount(() => {
    if (params.get("theme")) settings.interface.theme = params.get("theme");
    if (params.get("family")) settings.interface.family = params.get("family");
    const stop = commands.listen(() => context);
    const view = params.get("view"), demo = params.get("demo");
    if (view === "settings") settingsDialog.open();
    if (view === "help") helpDialog.open();
    if (demo) startDemo(demo).then(() => { if (["inventory", "crafting", "map", "creative"].includes(view)) app.panel = view; }).catch(e => { app.fatal = e.message; });
    return stop;
  });

  $effect(() => { if (app.fatal) fatalDialog?.open(); });
  $effect(() => { if (app.screen === "title") startTitleMusic(); else stopTitleMusic(); });
</script>

<div class="app">
  <div class="theme-toolbar" aria-label="App bar">
    <button class="icon-button theme-control" type="button" role="link" aria-label="Penguin Suite" onclick={() => location.assign("../")}><iconify-icon icon="mdi:penguin"></iconify-icon></button>
    <span class="bar-label joined-control sq-4" use:squares={{min: 4}}>Penguin Burrow</span>
    <div class="bar-slot sq-3"><MenuButton label="Game" items={gameItems} onpick={guarded(runGameItem)} /></div>
    <div class="bar-slot sq-4"><MenuButton label="Demos" items={demoItems} onpick={guarded(startDemo)} /></div>
    <button class="icon-button theme-control" type="button" aria-label="Settings" onclick={() => settingsDialog.open()}><iconify-icon icon="mdi:cog"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="How to play" onclick={() => helpDialog.open()}><iconify-icon icon="mdi:help-circle-outline"></iconify-icon></button>
    <div class="bar-fill"></div>
    {#if playing}
      <span class="bar-readout joined-control" use:squares={{min: 4}} role="status" aria-label="Day and time">Day {hud.day} · {clockText(hud.hour)}</span>
      <span class="bar-readout joined-control" use:squares={{min: 3}} role="status" aria-label="Position">{hud.position.x}, {hud.position.y}</span>
    {/if}
    <div class="bar-slot sq-4"><Dropdown items={FAMILIES} bind:value={settings.interface.family} ariaLabel="Colour family" /></div>
    <button class="icon-button theme-control" type="button" aria-label={settings.interface.theme === "dark" ? "Light mode" : "Dark mode"} onclick={toggleTheme}><iconify-icon icon={settings.interface.theme === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Command palette" onclick={() => { paletteOpen = true; }}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
  </div>
  {#if app.screen === "title"}<TitleScreen />
  {:else if app.screen === "loading"}<LoadingScreen />
  {:else}<PlayView />{/if}
  <ShortcutBar {commands} {context} />
</div>
<CommandPalette {commands} {context} bind:open={paletteOpen} />
<SettingsDialog bind:this={settingsDialog} />
<HelpDialog bind:this={helpDialog} />
<Modal bind:this={fatalDialog} title="Something went wrong" class="fit" onclose={() => { app.fatal = ""; }}><p class="fatal">{app.fatal}</p></Modal>
<Ask />
<HeldItem />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; }
  /* Media queries cannot read tokens. The bar needs about 27 squares of 39 px; these widths are where the readouts (7 squares) and then the name (4) no longer fit. */
  @media (max-width: 1100px) { .app :global(.bar-readout) { display: none; } }
  @media (max-width: 800px) { .app :global(.bar-label) { display: none; } }
  .fatal { margin: var(--zero); max-width: calc(14 * var(--toolbar-step)); white-space: pre-wrap; }
</style>
