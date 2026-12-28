<!--
  Penguin Console shell: the app bar (hub, name, editor tabs, undo, demos, files, theme), the editor of the open tab on
  the left, the player (screen and console) on the right, full-screen play, and the app's keyboard shortcuts.
-->
<script>
  import {onMount} from "svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {ask} from "./aviary/javascript/ask.svelte.js";
  import {squares} from "./aviary/bar/squares.js";
  import {fromAction} from "svelte/attachments";
  import PlayerPane from "./ui/PlayerPane.svelte";
  import PlayMode from "./ui/PlayMode.svelte";
  import CodeEditor from "./ui/editors/CodeEditor.svelte";
  import SpriteEditor from "./ui/editors/SpriteEditor.svelte";
  import MapEditor from "./ui/editors/MapEditor.svelte";
  import SfxEditor from "./ui/editors/SfxEditor.svelte";
  import MusicEditor from "./ui/editors/MusicEditor.svelte";
  import {app, TABS, getCart, setCart} from "./state.svelte.js";
  import {undo, redo, canUndo, canRedo, clearHistory} from "./history.js";
  import {runner, isTyping} from "./runner.svelte.js";
  import {newCart, parseCart, serializeCart} from "./machine/cart.js";
  import {encodePngCart, decodePngCart} from "./machine/pngcart.js";
  import {openFile, saveFile, CART_TYPES} from "./files.js";
  import {DEMOS} from "./carts/index.js";
  import {labelShot} from "./label.js";
  import {audio} from "./sound.js";

  runner.setAudio(audio);

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
  const DOMAIN_TAB = {code: "code", gfx: "sprites", map: "map", sfx: "sfx", music: "music", meta: null};  // the editor an undo shows
  const stored = key => localStorage.getItem(`penguin-console.${key}`);
  const params = new URLSearchParams(location.search);  // deep links: ?tab=sprites&theme=dark&family=tide&demo=aurora
  let family = $state(params.get("family") ?? stored("family") ?? "nocturne");
  let mode = $state(params.get("theme") ?? stored("mode") ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"));
  let demo = $state(undefined);
  let handle = null;  // the file a Save writes to (File System Access API), null until Open or Save as
  let playing = $state(false);
  const ICON_TABS = "(max-width: 1160px)";  // SEMANTIC BINDING: app-bar-steps (the @media steps in the style below)
  let iconTabs = $state(matchMedia(ICON_TABS).matches);  // tabs show only icons: their tooltip names them
  matchMedia(ICON_TABS).addEventListener("change", event => { iconTabs = event.matches; });

  $effect(() => {
    Object.assign(document.documentElement.dataset, {family, theme: mode});
    localStorage.setItem("penguin-console.family", family);
    localStorage.setItem("penguin-console.mode", mode);
  });
  $effect(() => { document.title = `${app.dirty ? "• " : ""}${getCart().meta.title || "untitled"} — Penguin Console`; void app.rev.meta; void app.cartRev; });

  const tabEditors = {code: CodeEditor, sprites: SpriteEditor, map: MapEditor, sfx: SfxEditor, music: MusicEditor};
  const Editor = $derived(tabEditors[app.tab]);
  const historyState = $derived((void app.historyRev, {undo: canUndo(), redo: canRedo()}));

  /** Command. Asks before throwing away unsaved changes; resolves true to go on. */
  async function confirmDiscard() {
    if (!app.dirty) return true;
    return (await ask("Unsaved changes", "This cart has unsaved changes. Discard them?", [{value: "cancel", label: "Keep editing"}, {value: "discard", label: "Discard"}])) === "discard";
  }

  /** Command. Loads a cart into the editors (stops the running one). */
  function load(cart, fileName) {
    runner.stop();
    runner.lastShot = null;  // the label belongs to the old cart
    setCart(cart, fileName);
    clearHistory();
    runner.preview(cart);
    runner.print("info", `loaded "${cart.meta.title}"`);
  }

  /** Command. Starts a new empty cart. */
  async function newFile() {
    if (!(await confirmDiscard())) return;
    handle = null; demo = undefined;
    load(newCart(), "untitled.floe.png");
  }

  /** Command. Opens a PNG cart or cart text from the user's computer. */
  async function open() {
    if (!(await confirmDiscard())) return;
    const file = await openFile(CART_TYPES);
    if (!file) return;
    const isPng = file.bytes[0] === 0x89;  // PNG signature's first byte; cart text starts with "FLOE8"
    let cart;
    try { cart = isPng ? decodePngCart(file.bytes) : parseCart(new TextDecoder().decode(file.bytes)); }
    catch (error) { await ask("Cannot open", `${file.name}: ${error.message}`, [{value: "ok", label: "OK"}]); return; }  // a bad file is the user's to fix: say why
    handle = file.handle; demo = undefined;
    load(cart, file.name);
  }

  /** Command. Saves the cart: to the open file (Save) or a new one (Save as). PNG carts get a label from the game. */
  async function save(saveAs = false) {
    const cart = getCart();
    const asText = /\.floe$/i.test(app.fileName) && !saveAs;
    const name = app.fileName.replace(/(\.floe)?(\.png)?$/i, "") || "untitled";
    const pickTypes = asText ? [CART_TYPES[1], CART_TYPES[0]] : CART_TYPES;
    const bytes = asText ? new TextEncoder().encode(serializeCart(cart)) : encodePngCart(cart, labelShot(cart));
    const written = await saveFile(bytes, asText ? `${name}.floe` : `${name}.floe.png`, asText ? "text/plain" : "image/png", saveAs ? null : handle, pickTypes);
    if (written === undefined) return;  // the user closed the picker
    if (written) { handle = written; app.fileName = written.name; }
    if (written && /\.floe$/i.test(written.name) && !asText) await saveFile(new TextEncoder().encode(serializeCart(cart)), written.name, "text/plain", written);  // picked the text type in the PNG picker
    app.dirty = false;
    runner.print("info", `saved ${written ? written.name : (asText ? `${name}.floe` : `${name}.floe.png`) + " (download)"}`);
  }

  /** Command. Opens a built-in demo. */
  async function openDemo(id) {
    const entry = DEMOS.find(item => item.id === id);
    if (!(await confirmDiscard())) { demo = undefined; return; }
    handle = null;
    load(parseCart(entry.text), `${entry.id}.floe.png`);
    demo = id;
    run();
  }

  /** Command. Runs the cart. */
  function run() { runner.run(); }

  /** Command. Undo or redo, then shows the editor that changed. */
  function history(step) {
    const domain = step === "undo" ? undo() : redo();
    if (domain && DOMAIN_TAB[domain]) app.tab = DOMAIN_TAB[domain];
  }

  /** Command. App shortcuts. Ctrl+Z inside a text field or the code editor is left to it. */
  function shortcuts(event) {
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    if (mod && (key === "r" || key === "enter")) { event.preventDefault(); run(); }
    else if (mod && key === ".") { event.preventDefault(); runner.stop(); }
    else if (mod && key === "p") { event.preventDefault(); runner.togglePause(); }
    else if (mod && key === "s") { event.preventDefault(); save(event.shiftKey); }
    else if (mod && key === "o") { event.preventDefault(); open(); }
    else if (mod && event.shiftKey && key === "f") { event.preventDefault(); playing = true; }
    else if (event.altKey && !mod && TABS.some(tab => tab.key === event.key)) { event.preventDefault(); app.tab = TABS.find(tab => tab.key === event.key).id; }
    else if (mod && !isTyping(document.activeElement) && (key === "z" || key === "y")) { event.preventDefault(); history(key === "y" || event.shiftKey ? "redo" : "undo"); }
  }

  if (TABS.some(tab => tab.id === params.get("tab"))) app.tab = params.get("tab");

  onMount(() => {
    const first = DEMOS.find(entry => entry.id === params.get("demo")) ?? DEMOS[0];
    if (first) { setCart(parseCart(first.text), `${first.id}.floe.png`); demo = first.id; runner.preview(getCart()); }
  });
</script>

<svelte:window onkeydown={shortcuts} />

<div class="app theme-layout">
  <header class="theme-toolbar app-bar" aria-label="App bar">
    <button class="icon-button theme-control" type="button" aria-label="Penguin Suite" onclick={() => { location.href = "../"; }}><iconify-icon icon="mdi:penguin"></iconify-icon></button>
    <span class="joined-control bar-label brand" {@attach fromAction(squares, () => ({min: 4}))}>Penguin Console</span>
    {#each TABS as tab}
      <button class={["theme-control theme-tab", {active: app.tab === tab.id}]} type="button" aria-pressed={app.tab === tab.id} title={iconTabs ? `${tab.label} (Alt+${tab.key})` : `Alt+${tab.key}`} aria-label={tab.label} {@attach fromAction(squares, () => ({min: 1}))} onclick={() => { app.tab = tab.id; }}><iconify-icon class="tab-icon" icon={tab.icon}></iconify-icon><span class="tab-label">{tab.label}</span></button>
    {/each}
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Undo (Ctrl+Z)" disabled={!historyState.undo} onclick={() => history("undo")}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Redo (Ctrl+Shift+Z)" disabled={!historyState.redo} onclick={() => history("redo")}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <div class="bar-slot sq-5"><Dropdown items={DEMOS.map(entry => ({value: entry.id, label: entry.title}))} bind:value={demo} placeholder="Demos" ariaLabel="Demo carts" onchange={openDemo} /></div>
    <button class="icon-button theme-control" type="button" aria-label="New cart" onclick={newFile}><iconify-icon icon="mdi:file-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Open (Ctrl+O)" onclick={open}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Save (Ctrl+S)" onclick={() => save(false)}><iconify-icon icon="mdi:content-save-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Save as (Ctrl+Shift+S)" onclick={() => save(true)}><iconify-icon icon="mdi:content-save-edit-outline"></iconify-icon></button>
    <div class="bar-slot sq-4 family"><Dropdown items={FAMILIES.map(value => ({value, label: value}))} bind:value={family} ariaLabel="Colour family" /></div>
    <button class="icon-button theme-control" type="button" aria-label={mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => { mode = mode === "dark" ? "light" : "dark"; }}><iconify-icon icon={mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
  </header>
  <main class="work">
    <SplitPane orientation="horizontal" splits={[0.56]}>
      {#snippet children(pane)}
        {#if pane === 0}<div class="pane">{#key app.tab}<Editor />{/key}</div>
        {:else}<div class="pane"><PlayerPane onrun={run} onplay={() => { playing = true; }} onmute={() => { runner.muted = !runner.muted; audio.setVolume(runner.muted ? 0 : 1); }} /></div>{/if}
      {/snippet}
    </SplitPane>
  </main>
</div>
{#if playing}<PlayMode onexit={() => { playing = false; }} />{/if}
<Ask />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .work { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }  /* shares the app bar's bottom line */
  .pane { position: absolute; inset: var(--zero); overflow: hidden; }
  .brand { color: var(--text); font-family: var(--font-label); }
  /* The app bar narrows in steps so every control stays reachable and on the grid: first the name goes (the hub button and
     the window title still say it), then the tabs keep only their icons (the label is their tooltip), then the colour family
     menu goes (light and dark stay). */
  .tab-icon { display: none; }
  @media (max-width: 1360px) { .brand { display: none; } }
  @media (max-width: 1160px)  /* SEMANTIC BINDING: app-bar-steps */ { .tab-icon { display: inline-flex; } .tab-label { display: none; } .theme-tab { padding-inline: var(--zero); justify-content: center; } }  /* the tab's padding would round an icon up to two squares */
  @media (max-width: 860px) { .family { display: none; } }
</style>
