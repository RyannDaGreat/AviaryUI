<!--
  Penguin PDF. The layout follows what a PDF reader is for: the page is the hero and fills the window. One slim bar on top holds
  the hub button, Files, Demos and the document tabs. The reader's margin (pages, outline, find, comments) is a pane on the
  left that can close. The tools, page and zoom controls are small square-unit clusters docked along the bottom edge of the
  page, and a thin rail on the right shows where you are. No inspector, no status bar.
-->
<script>
  import {onMount} from "svelte";
  import {ChevronDown} from "lucide-svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import TabStrip from "./aviary/svelte/TabStrip.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import KeyCombo from "./aviary/svelte/KeyCombo.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {createRegistry} from "./aviary/javascript/commands.js";
  import Viewer from "./components/Viewer.svelte";
  import Margin from "./components/Margin.svelte";
  import Organize from "./components/Organize.svelte";
  import Docks from "./components/Docks.svelte";
  import Start from "./components/Start.svelte";
  import Dialogs from "./components/Dialogs.svelte";
  import {ui, rememberUi, TOOLS, FAMILIES} from "./lib/ui.svelte.js";
  import {app, activeDoc, openDialog, openFiles, openDemo, loadDemos, closeDoc, saveDoc, mergeDialog, printDoc, say, attempt} from "./lib/app.svelte.js";
  import {chooseTool, deleteSelection, cycleMode} from "./lib/actions.js";
  import {runFind, stepHit} from "./lib/find.js";
  import {readFiles} from "./lib/files.js";
  import {MODES} from "./lib/layout.js";

  const commands = createRegistry();
  const MARGIN_START_FRACTION = 0.2;  // the margin starts at a fifth of the window, snapped to whole squares by the split
  const MARGIN_MIN_PX = 160;  // narrower than this a thumbnail cannot show
  const SCROLL_KEY_PX = 90;  // one arrow key press scrolls this far
  const PARAM_PAGE_OFFSET = 1;  // ?page= counts from 1

  let marginSplit = $state([MARGIN_START_FRACTION]);
  let paletteOpen = $state(false);
  let dragging = $state(false);
  let dragDepth = 0;

  const doc = $derived(activeDoc());
  const tabs = $derived(app.docs.map(d => ({id: d.id, name: d.name, title: d.name, dirty: d.dirty})));

  const FILE_ITEMS = [
    {value: "open", label: "Open…", keys: ["Mod", "O"]},
    {value: "save", label: "Save", keys: ["Mod", "S"]},
    {value: "save-as", label: "Save as…", keys: ["Mod", "Shift", "S"]},
    {value: "save-flat", label: "Save flattened copy…"},
    {value: "add-pages", label: "Add pages from files…"},
    {value: "properties", label: "Document properties…"},
    {value: "print", label: "Print…", keys: ["Mod", "P"]},
    {value: "close", label: "Close document"},
  ];

  /** Query. Whether a command needs an open document. */
  const needsDoc = () => Boolean(doc);

  commands.register(
    {id: "open", label: "Open", group: "File", icon: "mdi:folder-open-outline", keys: ["Mod", "O"], run: openDialog},
    {id: "save", label: "Save", group: "File", icon: "mdi:content-save-outline", keys: ["Mod", "S"], when: needsDoc, run: () => saveDoc(doc)},
    {id: "save-as", label: "Save as", group: "File", keys: ["Mod", "Shift", "S"], when: needsDoc, run: () => saveDoc(doc, {as: true})},
    {id: "save-flat", label: "Save flattened copy", group: "File", when: needsDoc, run: () => saveDoc(doc, {as: true, flatten: true})},
    {id: "add-pages", label: "Add pages from files", group: "File", when: needsDoc, run: () => mergeDialog(doc)},
    {id: "properties", label: "Document properties", group: "File", when: needsDoc, run: () => { app.dialog = "info"; }},
    {id: "print", label: "Print", group: "File", icon: "mdi:printer-outline", keys: ["Mod", "P"], when: needsDoc, run: () => printDoc(doc)},
    {id: "close", label: "Close document", group: "File", when: needsDoc, run: () => closeDoc(doc.id)},

    {id: "undo", label: "Undo", group: "Edit", icon: "mdi:undo", keys: ["Mod", "Z"], when: needsDoc, enabled: () => doc.past.length > 0, run: () => doc.undo()},
    {id: "redo", label: "Redo", group: "Edit", icon: "mdi:redo", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], when: needsDoc, enabled: () => doc.future.length > 0, run: () => doc.redo()},
    {id: "delete", label: "Delete selection", group: "Edit", keys: ["Delete"], aliases: [["Backspace"]], when: needsDoc, hint: false, enabled: () => Boolean(doc.selection.annot || (app.view === "organize" && doc.selection.pages.length)), run: () => deleteSelection(doc)},
    {id: "select-pages", label: "Select all pages", group: "Edit", keys: ["Mod", "A"], when: () => doc && app.view === "organize", run: () => { doc.selection.pages = doc.state.pages.map(p => p.key); }},
    {id: "escape", label: "Back to Select", group: "Edit", keys: ["Escape"], when: needsDoc, hint: false, run: () => { chooseTool(doc, "select"); doc.selection.pages = []; }},

    ...TOOLS.map(tool => ({id: `tool-${tool.id}`, label: tool.label, group: "Tools", icon: tool.icon, keys: [tool.key.toUpperCase()], when: () => doc && app.view === "read", hint: false, run: () => chooseTool(doc, tool.id)})),

    {id: "zoom-in", label: "Zoom in", group: "View", icon: "mdi:magnify-plus-outline", keys: ["Mod", "="], aliases: [["Mod", "+"]], when: () => doc && app.view === "read", run: () => doc.viewer?.zoomBy(1.25)},
    {id: "zoom-out", label: "Zoom out", group: "View", icon: "mdi:magnify-minus-outline", keys: ["Mod", "-"], when: () => doc && app.view === "read", run: () => doc.viewer?.zoomBy(0.8)},
    {id: "fit-width", label: "Fit width", group: "View", keys: ["Mod", "0"], when: () => doc && app.view === "read", run: () => doc.viewer?.fit("width")},
    {id: "fit-page", label: "Fit page", group: "View", keys: ["Mod", "9"], when: () => doc && app.view === "read", run: () => doc.viewer?.fit("page")},
    {id: "actual-size", label: "Actual size", group: "View", keys: ["Mod", "1"], when: () => doc && app.view === "read", run: () => doc.viewer?.zoomTo(1)},
    {id: "turn-view", label: "Turn view", group: "View", keys: ["Shift", "R"], when: () => doc && app.view === "read", run: () => { doc.view.rotation = (doc.view.rotation + 90) % 360; }},
    {id: "layout", label: "Next page layout", group: "View", keys: ["L"], when: () => doc && app.view === "read", run: () => cycleMode(doc)},
    {id: "margin", label: "Margin", group: "View", icon: "mdi:dock-left", keys: ["M"], when: () => doc && app.view === "read", state: () => Boolean(ui.margin), run: toggleMargin},
    {id: "organize", label: "Organize pages", group: "View", icon: "mdi:view-grid-outline", keys: ["G"], when: needsDoc, state: () => app.view === "organize", run: () => { app.view = app.view === "organize" ? "read" : "organize"; }},
    {id: "zen", label: "Page only", group: "View", icon: "mdi:fullscreen", keys: ["Z"], when: () => doc && app.view === "read", state: () => ui.zen, run: () => { ui.zen = !ui.zen; }},
    ...FAMILIES.map(f => ({id: `family-${f.value}`, label: `Colours: ${f.label}`, group: "View", state: () => ui.family === f.value, run: () => { ui.family = f.value; rememberUi(); }})),  // the bar's family menu hides in narrow windows
    {id: "dark", label: "Dark mode", group: "View", icon: "mdi:weather-night", keys: ["D"], state: () => ui.theme === "dark", run: toggleTheme},

    {id: "next-page", label: "Next page", group: "Go", keys: ["PageDown"], aliases: [["ArrowRight"]], when: () => doc && app.view === "read", hint: false, run: () => doc.viewer?.step(1)},
    {id: "previous-page", label: "Previous page", group: "Go", keys: ["PageUp"], aliases: [["ArrowLeft"]], when: () => doc && app.view === "read", hint: false, run: () => doc.viewer?.step(-1)},
    {id: "first-page", label: "First page", group: "Go", keys: ["Home"], when: () => doc && app.view === "read", hint: false, run: () => doc.viewer?.goTo(0)},
    {id: "last-page", label: "Last page", group: "Go", keys: ["End"], when: () => doc && app.view === "read", hint: false, run: () => doc.viewer?.goTo(doc.state.pages.length - 1)},
    {id: "scroll-down", label: "Scroll down", group: "Go", keys: ["ArrowDown"], when: () => doc && app.view === "read", hint: false, palette: false, run: () => doc.viewer?.scrollBy(0, SCROLL_KEY_PX)},
    {id: "scroll-up", label: "Scroll up", group: "Go", keys: ["ArrowUp"], when: () => doc && app.view === "read", hint: false, palette: false, run: () => doc.viewer?.scrollBy(0, -SCROLL_KEY_PX)},

    {id: "find", label: "Find in document", group: "Find", icon: "mdi:magnify", keys: ["Mod", "F"], typing: true, when: () => doc && app.view === "read", run: focusFind},
    {id: "find-next", label: "Next match", group: "Find", keys: ["Mod", "G"], typing: true, when: () => doc && app.view === "read" && doc.find.hits.length > 0, run: () => stepFind(1)},
    {id: "find-previous", label: "Previous match", group: "Find", keys: ["Mod", "Shift", "G"], typing: true, when: () => doc && app.view === "read" && doc.find.hits.length > 0, run: () => stepFind(-1)},

    {id: "shortcuts", label: "Keyboard shortcuts", group: "Help", icon: "mdi:keyboard-outline", keys: ["?"], run: () => { app.dialog = "keys"; }},
  );

  /** Command. Open or close the margin. */
  function toggleMargin() {
    ui.margin = ui.margin ? null : "pages";
    rememberUi();
  }

  /** Command. Light or dark. */
  function toggleTheme() {
    ui.theme = ui.theme === "dark" ? "light" : "dark";
    rememberUi();
  }

  /** Command. Open the Find tab with the cursor in its field. */
  function focusFind() {
    if (!ui.margin) ui.margin = "find";
    ui.zen = false;
    setTimeout(() => document.dispatchEvent(new CustomEvent("penguin-focus-find")));
  }

  /** Command. Next or previous find hit. @param {number} step - 1 or -1 */
  function stepFind(step) {
    const next = stepHit(doc.find.current, doc.find.hits.length, step);
    doc.find.current = next;
    const hit = doc.find.hits[next];
    if (hit) doc.viewer?.goTo(hit.position, {quad: hit.quads[0]});
  }

  /** Command. Run a Files menu entry. @param {string} id - FILE_ITEMS value */
  const fileAction = id => commands.run(id);

  /**
   * Command. Apply the page-opening URL parameters to a document, so a checker or a link can open a specific view:
   * ?page=3 &zoom=1.5|width|page &mode=single|continuous|spread|cover &rotate=90 &tool=highlight &find=text.
   * @param {object} opened - PdfDoc
   */
  function applyParams(opened) {
    const p = new URLSearchParams(location.search);
    if (p.has("mode") && MODES.some(m => m.value === p.get("mode"))) opened.view.mode = p.get("mode");
    if (p.has("rotate")) opened.view.rotation = ((Number(p.get("rotate")) % 360) + 360) % 360;
    if (p.has("page")) opened.view.page = Math.max(0, Math.min(opened.state.pages.length - 1, Number(p.get("page")) - PARAM_PAGE_OFFSET));
    if (p.has("zoom")) {
      const z = p.get("zoom");
      if (z === "width" || z === "page") opened.view.fit = z;
      else { opened.view.fit = "custom"; opened.view.zoom = Number(z); }
    }
    if (p.has("tool") && TOOLS.some(t => t.id === p.get("tool"))) ui.tool = p.get("tool");
    if (p.has("find")) { opened.find.query = p.get("find"); runFind(opened); if (!ui.margin || p.get("margin") === null) ui.margin = "find"; }
  }

  /** Command. The URL parameters that belong to the app, not to one document: ?view=organize &dialog=info|split|keys. */
  function applyAppParams() {
    const p = new URLSearchParams(location.search);
    if (p.get("view") === "organize") app.view = "organize";
    if (["info", "split", "keys"].includes(p.get("dialog"))) app.dialog = p.get("dialog");
  }

  /** Command. A drop of files anywhere in the window opens them. @param {DragEvent} event */
  async function drop(event) {
    event.preventDefault();
    dragging = false;
    dragDepth = 0;
    const files = [...event.dataTransfer.files];
    if (files.length) openFiles(await readFiles(files));
  }

  onMount(() => {
    const stop = commands.listen();
    const keydown = event => {
      if (event.code === "Space" && !event.repeat && !event.target.closest?.("input, textarea, select, button, [contenteditable], a") && doc) { ui.space = true; event.preventDefault(); }
    };
    const keyup = event => { if (event.code === "Space") ui.space = false; };
    const unload = event => { if (app.docs.some(d => d.dirty)) event.preventDefault(); };  // the browser asks before leaving with unsaved changes
    addEventListener("keydown", keydown);
    addEventListener("keyup", keyup);
    addEventListener("blur", keyup);
    addEventListener("beforeunload", unload);
    const demoParam = new URLSearchParams(location.search).get("demo");
    attempt("Loading demos", loadDemos).then(async () => {
      if (!demoParam) return;
      const opened = await attempt("Opening the demo", () => openDemo(demoParam, applyParams));
      if (opened) applyAppParams();
    });
    return () => { stop(); removeEventListener("keydown", keydown); removeEventListener("keyup", keyup); removeEventListener("blur", keyup); removeEventListener("beforeunload", unload); };
  });

  $effect(() => { Object.assign(document.documentElement.dataset, {theme: ui.theme, family: ui.family}); });
  $effect(() => { document.title = doc ? `${doc.name}${doc.dirty ? " •" : ""} · Penguin PDF` : "Penguin PDF"; });
</script>

{#snippet menuLabel(text)}<span class="dd-trigger-label">{text}</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
{#snippet keyedItem(item)}<span class="keyed"><span class="item-label">{item.label}</span>{#if item.keys}<KeyCombo keys={item.keys} />{/if}</span>{/snippet}

<div class="app theme-layout" role="application" aria-label="Penguin PDF"
  ondragenter={event => { event.preventDefault(); dragDepth += 1; dragging = true; }} ondragover={event => event.preventDefault()}
  ondragleave={() => { dragDepth -= 1; if (dragDepth <= 0) dragging = false; }} ondrop={drop}>
  <header class="theme-toolbar" aria-label="App bar">
    <a class="joined-control icon-button hub" href="../" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control sq-4 brand">Penguin PDF</span>
    <div class="bar-slot sq-5"><Dropdown items={FILE_ITEMS.map(item => ({...item, disabled: !doc && !["open"].includes(item.value)}))} value={undefined} ariaLabel="Files" onchange={fileAction}>
      {#snippet trigger()}{@render menuLabel("Files")}{/snippet}{#snippet item(it)}{@render keyedItem(it)}{/snippet}</Dropdown></div>
    <div class="bar-slot sq-5"><Dropdown items={app.demos.map(d => ({value: d.id, label: d.title}))} value={undefined} ariaLabel="Demos" onchange={id => attempt("Opening the demo", () => openDemo(id))}>
      {#snippet trigger()}{@render menuLabel("Demos")}{/snippet}</Dropdown></div>
    <button class="icon-button theme-control" class:active={Boolean(ui.margin) && app.view === "read"} type="button" aria-label="Margin (M)" aria-pressed={Boolean(ui.margin)} disabled={!doc || app.view !== "read"} onclick={toggleMargin}><iconify-icon icon="mdi:dock-left"></iconify-icon></button>
    <TabStrip {tabs} open={app.activeId} label="Documents" addLabel="Open" onselect={id => { app.activeId = id; }} onclose={closeDoc} onadd={openDialog}
      onrename={(id, name) => { if (!name.trim()) throw new Error("A document needs a name"); app.docs.find(d => d.id === id).name = name.trim(); }}
      onorder={ids => { app.docs = ids.map(id => app.docs.find(d => d.id === id)); }}>
      {#snippet badge(tab)}{#if tab.dirty}<span class="dirty" aria-label="Unsaved changes">•</span>{/if}{/snippet}
    </TabStrip>
    <button class="icon-button theme-control theme-tab" class:active={app.view === "read"} type="button" aria-label="Read" aria-pressed={app.view === "read"} disabled={!doc} onclick={() => { app.view = "read"; }}><iconify-icon icon="mdi:book-open-page-variant-outline"></iconify-icon></button>
    <button class="icon-button theme-control theme-tab" class:active={app.view === "organize"} type="button" aria-label="Organize pages (G)" aria-pressed={app.view === "organize"} disabled={!doc} onclick={() => { app.view = "organize"; }}><iconify-icon icon="mdi:view-grid-outline"></iconify-icon></button>
    <div class="bar-slot sq-4 family-slot"><Dropdown items={FAMILIES} value={ui.family} ariaLabel="Colour family" onchange={value => { ui.family = value; rememberUi(); }}>
      {#snippet trigger(item)}{@render menuLabel(item?.label ?? "Colour")}{/snippet}</Dropdown></div>
    <button class="icon-button theme-control" type="button" aria-label={ui.theme === "dark" ? "Light mode (D)" : "Dark mode (D)"} onclick={toggleTheme}><iconify-icon icon={ui.theme === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Commands (Ctrl K)" onclick={() => { paletteOpen = true; }}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
  </header>

  <main class="body">
    {#if !doc}
      <div class="stage"><Start /></div>
    {:else if app.view === "organize"}
      {#key doc.id}<div class="stage"><Organize {doc} /><Docks {doc} {commands} /></div>{/key}
    {:else}
      {#snippet reader()}{#key doc.id}<div class="stage"><Viewer {doc} /><Docks {doc} {commands} /></div>{/key}{/snippet}
      {#if ui.margin && !ui.zen}
        <SplitPane orientation="horizontal" bind:splits={marginSplit} minPanePx={MARGIN_MIN_PX}>
          {#snippet children(pane)}{#if pane === 0}{#key doc.id}<Margin {doc} />{/key}{:else}{@render reader()}{/if}{/snippet}
        </SplitPane>
      {:else}
        {@render reader()}
      {/if}
    {/if}
    {#if app.toast}
      <div class="toast" class:error={app.toast.kind === "error"} role={app.toast.kind === "error" ? "alert" : "status"}>
        <span class="message">{app.toast.text}</span>
        <button class="icon-button theme-control" type="button" aria-label="Dismiss" onclick={() => { app.toast = null; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
      </div>
    {/if}
    {#if app.busy}<div class="busy" role="status">{app.busy}…</div>{/if}
    {#if dragging}<div class="drop"><span>Drop PDFs or pictures to open them</span></div>{/if}
  </main>
</div>

{#key `${app.dialog}|${app.password?.name}`}
  {#if app.dialog || app.password}<Dialogs {doc} {commands} />{/if}
{/key}
<CommandPalette {commands} bind:open={paletteOpen} />
<Ask />
<div id="print-sheet" aria-hidden="true"></div>

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; }
  .body { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }
  .stage { position: absolute; inset: var(--zero); }
  a.hub { display: grid; place-items: center; color: var(--text); background: var(--panel); text-decoration: none; }
  a.hub:hover { background: var(--hover); }
  .brand { color: var(--text); }
  /* Breakpoints cannot use var(): the bar is 24 squares wide with everything, 20 without the colour menu, so those are the widths where a bar item has to go (the palette still has them). */
  @media (max-width: 1040px) { .family-slot { display: none; } }
  @media (max-width: 820px) { .brand { display: none; } }
  .keyed { display: flex; align-items: center; gap: var(--space-medium); height: 100%; }  /* label left, shortcut right */
  .item-label { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  .dirty { color: var(--accent); margin-left: var(--space-small); }
  .toast { position: absolute; top: calc(var(--toolbar-height) - var(--line-width)); right: var(--rail-width); z-index: var(--overlay-z-index); display: flex; align-items: stretch; max-width: calc(24 * var(--toolbar-step)); background: var(--raised); border: var(--line-width) solid var(--strong-line); }
  .toast.error { border-color: var(--color-error); }
  .toast .message { padding: var(--space-small) var(--space-medium); align-self: center; font-size: var(--font-size-normal); line-height: 1.35; }
  .toast button { border: var(--zero); border-left: var(--line-width) solid var(--line); flex: none; }
  .busy { position: absolute; top: var(--space-medium); left: 50%; transform: translateX(-50%); z-index: var(--overlay-z-index); padding: var(--space-small) var(--space-medium); background: var(--raised); border: var(--line-width) solid var(--strong-line); font-size: var(--font-size-small); color: var(--muted); }
  .drop { position: absolute; inset: var(--zero); z-index: var(--overlay-z-index); display: grid; place-items: center; background: color-mix(in srgb, var(--panel) 82%, transparent); border: var(--drop-border) dashed var(--accent); font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--accent); pointer-events: none; }
</style>
