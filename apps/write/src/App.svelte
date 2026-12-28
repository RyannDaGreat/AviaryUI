<!--
  Penguin Write — a word processor whose layout follows what writing is: the page is the hero, centred on a desk that
  fills the window. The two bars above it and the shortcut bar below it fade while you type and return when the pointer
  moves; panes (outline, comments, find) slide over the desk and the page makes room for them; the page and word
  counts and the zoom sit in the bottom corners instead of a status bar; File, Demos, themes and commands are in the
  top bar. Focus mode hides the bars until the pointer visits them.
-->
<script>
  import {onMount} from "svelte";
  import PageView from "./ui/PageView.svelte";
  import TopBar from "./ui/TopBar.svelte";
  import FormatBar from "./ui/FormatBar.svelte";
  import Corners from "./ui/Corners.svelte";
  import OutlinePanel from "./ui/OutlinePanel.svelte";
  import ReviewPanel from "./ui/ReviewPanel.svelte";
  import FindPanel from "./ui/FindPanel.svelte";
  import StartScreen from "./ui/StartScreen.svelte";
  import Dialogs from "./ui/Dialogs.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {commands, registerCommands} from "./lib/commands.js";
  import {ed, ui, getEditor, setPageView, notify, openDialog} from "./lib/state.svelte.js";
  import {blankDocument} from "./lib/doc/documents.js";
  import {demoById} from "./lib/demos/index.js";
  import {readContext} from "./lib/editor/query.js";
  import {collectChanges} from "./lib/editor/review.js";
  import {readAutosave, scheduleAutosave, openDropped} from "./lib/files/actions.js";

  const PAGE_FITS_WIDTH_PX = 960;  // a Letter sheet is 816 px wide; with the desk around it, a narrower window cannot show it at 100%
  const THEME_KEY = "penguin-write:theme";
  const OPEN_FILE_TYPES = /\.(pwrite|docx|html?|md|markdown|txt)$/i;
  const params = new URLSearchParams(location.search);

  /** Query. The saved theme choice, if the browser lets us read it; storage can be blocked (private windows). */
  function savedTheme() {
    try { return JSON.parse(localStorage.getItem(THEME_KEY) ?? "null"); }
    catch { return null; }  // blocked or damaged storage: use the defaults
  }
  const saved = savedTheme();
  ui.family = params.get("family") ?? saved?.family ?? ui.family;
  ui.mode = params.get("theme") ?? saved?.mode ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

  const demo = params.has("demo") ? demoById(params.get("demo")) : null;
  if (params.has("demo") && !demo) throw new Error(`Unknown demo "${params.get("demo")}"`);
  const kept = demo || params.has("new") ? null : readAutosave();
  const initial = demo ? demo.build() : kept ? kept.doc : blankDocument();
  ui.start = params.has("start") || (!demo && !params.has("new") && !kept);
  if (kept) ui.fileName = kept.fileName;

  const stopCommands = registerCommands();  // before the bars render: their menus read the registry
  let page = $state();

  const context = $derived.by(() => {
    void ed.tick;
    const editor = getEditor();
    return {...readContext(editor), changes: editor ? collectChanges(editor.state.doc).length : 0, find: ui.find};
  });

  $effect(() => {
    document.documentElement.dataset.family = ui.family;
    document.documentElement.dataset.theme = ui.mode;
    try { localStorage.setItem(THEME_KEY, JSON.stringify({family: ui.family, mode: ui.mode})); }
    catch (error) { console.warn("Could not remember the theme choice:", error.message); }  // reported; the choice still applies this visit
  });
  $effect(() => { void ed.tick; if (ui.dirty) scheduleAutosave(); });
  $effect(() => { document.title = `${getEditor()?.state.doc.attrs.title ?? "Untitled"} · Penguin Write`; void ed.tick; });

  /** Command. Fades the bars while the user types. */
  function typing(event) {
    if (event.target.closest?.(".ProseMirror") && !event.ctrlKey && !event.metaKey && !event.altKey && (event.key.length === 1 || ["Backspace", "Delete", "Enter"].includes(event.key))) ui.receded = true;
  }
  /** Command. Brings the bars back when the pointer moves or a button goes down. */
  function pointer(event) {
    if (event.type === "pointerdown" || Math.abs(event.movementX) + Math.abs(event.movementY) > 0) ui.receded = false;
  }
  /** Command. Opens a dropped Word, HTML, Markdown, text or Penguin Write file (pictures are the editor's). */
  function drop(event) {
    const file = [...(event.dataTransfer?.files ?? [])].find(entry => OPEN_FILE_TYPES.test(entry.name));
    event.preventDefault();
    if (file) openDropped(file);
  }
  /** Command. Warns before the tab closes with unsaved edits. */
  function beforeUnload(event) { if (ui.dirty) event.preventDefault(); }

  onMount(() => {
    const stopListening = commands.listen(() => context);
    setPageView(page);
    window.penguinWrite = {editor: getEditor, ui, commands, page: () => page, context: () => context};  // a handle for scripts and browser checks
    // URL switches for checks and links: ?outline ?review ?find=word ?replace ?draft ?focus ?zoom=1.25 ?dialog=pagesetup ?palette
    if (params.has("outline")) ui.outline = true;
    if (params.has("review")) ui.review = true;
    if (params.has("find")) { ui.findQuery = params.get("find"); ui.find = true; }
    if (params.has("replace")) { ui.find = true; ui.replace = true; }
    if (params.has("draft")) ui.view = "draft";
    if (params.has("focus")) ui.focusMode = true;
    if (params.has("zoom")) page.zoomTo(Number(params.get("zoom")));
    else if (innerWidth < PAGE_FITS_WIDTH_PX) page.fit("width");  // a window narrower than a Letter sheet starts with the page fitted, not cut off
    if (params.has("dialog")) openDialog(params.get("dialog"));
    if (params.has("palette")) ui.paletteOpen = true;
    if (params.has("track")) commands.run("review.track", context);
    return () => { stopListening(); stopCommands(); };
  });
</script>

<svelte:window onkeydowncapture={typing} onpointermove={pointer} onpointerdown={pointer} ondragover={event => event.preventDefault()} ondrop={drop} onbeforeunload={beforeUnload} />

<div class="app" class:receded={ui.receded} class:focus={ui.focusMode}>
  <header class="chrome recede" aria-label="Menus and formatting">
    <TopBar {context} />
    <FormatBar {context} />
  </header>
  <main class="stage">
    <div class="desk" class:outline={ui.outline} class:review={ui.review}>
      <PageView bind:this={page} {initial} />
    </div>
    <OutlinePanel />
    <ReviewPanel {context} />
    <FindPanel {context} />
    <Corners {context} />
    <StartScreen />
  </main>
  <div class="chrome recede foot"><ShortcutBar {commands} {context} /></div>
</div>

<CommandPalette {commands} {context} bind:open={ui.paletteOpen} />
<Dialogs {context} />
<Ask />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; }
  .stage { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }  /* shares the bar above's bottom line */
  .desk { position: absolute; inset: var(--zero); display: flex; transition: padding var(--panel-time); }
  .desk.outline { padding-left: var(--panel-width); }
  .desk.review { padding-right: var(--review-width); }
  .desk > :global(.canvas) { flex: 1; min-width: var(--zero); }
  .foot { margin-top: calc(-1 * var(--line-width)); }
  .stage + .foot { position: relative; }  /* no z-index: the corner clusters (overlay layer) overlap its top line and must paint over it */
</style>
