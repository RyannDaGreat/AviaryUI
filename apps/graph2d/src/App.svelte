<!--
  Penguin Graph — a 2D graphing calculator. Left: the expression list. Right: the graph paper. The document (`graph`) is
  analysed by the Engine on every change; the paper draws what the engine returns.
-->
<script>
  import {tick as nextTick, onMount} from "svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {ask} from "./aviary/javascript/ask.svelte.js";
  import {squares} from "./aviary/bar/squares.js";
  import GraphView from "./lib/ui/GraphView.svelte";
  import ExprList from "./lib/ui/ExprList.svelte";
  import StyleDialog from "./lib/ui/StyleDialog.svelte";
  import SettingsDialog from "./lib/ui/SettingsDialog.svelte";
  import HelpDialog from "./lib/ui/HelpDialog.svelte";
  import {graph, normalizeDocument, makeExpr, makeTable, makeNote, makeFolder, blankDocument} from "./lib/state/doc.svelte.js";
  import {prefs, FAMILIES} from "./lib/state/prefs.svelte.js";
  import {nextColor} from "./lib/state/palette.js";
  import {Engine} from "./lib/math/engine/analyze.js";
  import {DEMOS} from "./lib/demos/index.js";
  import {saveGraph, openGraphFile, exportPng, exportSvg, fileNameFor} from "./lib/state/files.js";
  import {calculusRows, newTableColumns, nameLatex, tableNames} from "./lib/state/templates.js";
  import {parseBound, sliderLatex, pointLatex, sliderStep, stepSlider} from "./lib/state/sliders.js";
  import {shortcutAction, displayKeys} from "./lib/state/shortcuts.js";
  import {formatNumber} from "./lib/math/latex.js";

  const COMPACT_QUERY = "(max-width: 760px)";  // media queries cannot read tokens; below this width the list would get under 260 px (about 34%), so the panes stack and the app bar drops its optional parts
  const SPLIT_STACKED = 0.45;  // share of the window the list gets when stacked above the graph
  const SPLIT_DEFAULT = 0.34;  // share of the window the expression list starts with: room for typeset maths and a slider track
  const DEFAULT_DEMO = "penguin";
  const BLANK_DEMO = "blank";  // ?demo=blank starts empty (the check scripts use it)
  const READOUT_DIGITS = 5;  // significant digits of the pointer readout
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
  const params = new URLSearchParams(location.search);
  const FILE_ITEMS = [
    {value: "new", label: "New graph", keys: ""}, {value: "open", label: "Open…", keys: "Mod+O"}, {value: "save", label: "Save", keys: "Mod+S"},
    {value: "saveAs", label: "Save as…", keys: "Mod+Shift+S"}, {value: "exportPng", label: "Export PNG", keys: "Mod+Shift+E"}, {value: "exportSvg", label: "Export SVG", keys: ""},
  ];
  const ADD_ITEMS = [
    {value: "expr", label: "Expression"}, {value: "slider", label: "Slider"}, {value: "table", label: "Table"}, {value: "note", label: "Note"}, {value: "folder", label: "Folder"},
  ];
  const CALCULUS_ITEMS = [
    {value: "derivative", label: "Derivative"}, {value: "tangent", label: "Tangent line"}, {value: "integral", label: "Area under curve"},
    {value: "regression:linear", label: "Linear fit"}, {value: "regression:quadratic", label: "Quadratic fit"}, {value: "regression:exponential", label: "Exponential fit"},
    {value: "regression:power", label: "Power fit"}, {value: "regression:logarithmic", label: "Logarithmic fit"}, {value: "regression:sine", label: "Sine fit"},
  ];

  const engine = new Engine();
  let view = $state(), list = $state(), styleDialog = $state(), settingsDialog = $state(), helpDialog = $state();
  let fileHandle = null;
  let pointer = $state(null);
  let syncCount = 0;
  const directions = new Map();  // slider item id -> +1 / -1 (pingpong direction)

  $effect.pre(() => { prefs.apply(); });  // before the child effects: the graph reads the paper colours from <html>'s theme attributes

  // The engine follows the document, in step with it (a derived, so no render ever sees a stale analysis). A style edit or a
  // slider drag costs almost nothing: the engine sees the structure is the same and keeps its analysis.
  const synced = $derived.by(() => {
    const snapshot = $state.snapshot(graph.doc.items);
    const {analysis: current} = engine.sync(snapshot, {degrees: graph.doc.settings.degrees});
    syncCount += 1;
    return {analysis: current, snapshot, version: syncCount};
  });
  const analysis = $derived(synced.analysis);  // the same object while only slider values or styles change
  const items = $derived(synced.snapshot);  // plain copy of the document: the paper reads styles from it
  const tick = $derived(synced.version);  // changes with every sync, so rows re-read their results after a slider moves

  const anyPlaying = $derived(items.some(item => item.type === "expr" && item.slider?.playing));
  const viewSettings = $derived({...graph.doc.settings, viewport: graph.doc.viewport});
  let compact = $state(false);  // narrow window: panes stacked, title and colour family hidden
  onMount(() => {
    const query = matchMedia(COMPACT_QUERY);
    const update = () => (compact = query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  });
  const title = $derived(graph.doc.title || "Untitled graph");
  const canUndo = $derived(graph.past.length > 0);
  const canRedo = $derived(graph.future.length > 0);

  // ---- slider animation ----
  $effect(() => {
    if (!anyPlaying) return;
    let frame = 0, last = 0;
    const run = time => {
      const dt = last ? Math.min((time - last) / 1000, 0.1) : 0;  // a stalled tab must not leap: at most 0.1 s per frame
      last = time;
      for (const item of graph.doc.items) advance(item, dt);
      frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  });

  /**
   * Command (writes the row's LaTeX without an undo step). Moves one playing slider forward by dt seconds.
   *
   * @param {object} item
   * @param {number} dt
   */
  function advance(item, dt) {
    const info = analysis.rows.get(item.id);
    if (item.type !== "expr" || !item.slider?.playing || info?.kind !== "slider") return;
    const min = parseBound(item.slider.min, -10), max = parseBound(item.slider.max, 10);
    const result = stepSlider({value: info.sliderValue, min, max, step: item.slider.step.trim() ? sliderStep(min, max, item.slider.step) : 0, direction: directions.get(item.id) ?? 1, speed: item.slider.speed, loop: item.slider.loop}, dt);
    directions.set(item.id, result.direction);
    item.latex = sliderLatex(info.name, result.value);
    if (result.finished) item.slider.playing = false;
    graph.dirty = true;
  }

  // ---- document commands ----

  /** Command. Adds an empty expression row after `afterId` and focuses it. */
  function addExpression(afterId = graph.selectedId) {
    const item = graph.insert(makeExpr("", nextColor(graph.colorCount())), afterId);
    list.focusRow(item.id);
  }

  /** Command. Adds a row from the Add menu. */
  function addFromMenu(kind) {
    const color = nextColor(graph.colorCount());
    const after = graph.selectedId;
    if (kind === "expr") return addExpression(after);
    if (kind === "slider") {
      const taken = new Set(Object.keys(analysis.scope));
      const name = ["a", "b", "c", "d", "k", "m", "n"].find(letter => !taken.has(letter)) ?? "a_1";
      const item = graph.insert(makeExpr(`${nameLatex(name)}=1`, color), after);
      return list.focusRow(item.id);
    }
    const made = kind === "table" ? makeTable(color, newTableColumns(2, 4)) : kind === "note" ? makeNote("") : makeFolder("Folder");
    const item = graph.insert(made, after);
    if (kind === "note") list.focusRow(item.id);
  }

  /** Command. Adds the helper rows of a calculus tool, working on the selected function row if there is one. */
  function addCalculus(tool) {
    const selected = graph.item(graph.selectedId);
    const info = selected && analysis.rows.get(selected.id);
    const fn = info?.kind === "function" ? {name: info.name, latex: selected.latex} : null;
    const taken = new Set([...Object.keys(analysis.scope), ...[...analysis.rows.values()].map(row => row.name).filter(Boolean)]);
    let colorIndex = graph.colorCount();
    const rows = calculusRows(tool, fn, taken, tableNames(fitTable(selected))).map(row => {
      const color = nextColor(colorIndex++);
      return row.table ? makeTable(color, row.table) : makeExpr(row.latex, color);
    });
    graph.insertMany(rows, graph.selectedId);
  }

  /**
   * Query. The table a regression should fit: the selected table, else the nearest table above the selected row, else the last table; null when the graph has none.
   *
   * @param {object|undefined} selected - the selected item
   * @returns {object|null}
   */
  function fitTable(selected) {
    const items = graph.doc.items;
    if (selected?.type === "table") return selected;
    const above = items.slice(0, items.indexOf(selected) + 1).findLast(item => item.type === "table");
    return above ?? items.findLast(item => item.type === "table") ?? null;
  }

  /** Command. Adds sliders (value 1) for undefined letters next to the row that uses them. */
  function addSliders(names, afterId) {
    let colorIndex = graph.colorCount();
    const rows = names.map(name => makeExpr(`${nameLatex(name)}=1`, nextColor(colorIndex++)));
    graph.insertMany(rows, afterId);
  }

  /** Command. Deletes a row; an emptied row (Backspace) moves focus to the previous one. A folder with rows asks first. */
  async function removeRow(id, viaKey = false) {
    const item = graph.item(id);
    if (viaKey && item.latex?.trim()) return;
    if (item.type === "folder" && graph.doc.items.some(other => other.folder === id)) {
      const answer = await ask("Delete folder", `Delete "${item.title}" and the rows inside it?`, [{value: "cancel", label: "Cancel"}, {value: "delete", label: "Delete"}]);
      if (answer !== "delete") return;
    }
    const index = graph.doc.items.findIndex(other => other.id === id);
    const before = graph.doc.items[index - 1];
    graph.remove(id);
    if (viaKey && before) { graph.selectedId = before.id; list.focusRow(before.id); }
  }

  /** Command. Opens the style dialog for a row. */
  function openStyle(itemId, columnId = null) {
    graph.selectedId = itemId;
    styleDialog.open(itemId, columnId);
  }

  /**
   * Command. Moves what a dragged point is made of: a point row's text, the sliders it is built from, or table cells.
   *
   * @param {object} spec - the points spec (spec.drag says how it is made)
   * @param {number} index - which point of the spec
   * @param {number} x - new x
   * @param {number} y - new y
   */
  function dragPoint(spec, index, x, y) {
    const drag = spec.drag;
    if (drag.kind === "literal") graph.update(drag.itemId, {latex: pointLatex(x, y)}, `drag:${drag.itemId}`);
    else if (drag.kind === "vars") {
      if (drag.x) graph.update(drag.x.itemId, {latex: sliderLatex(drag.x.name, x)}, `drag:${drag.x.itemId}`);
      if (drag.y) graph.update(drag.y.itemId, {latex: sliderLatex(drag.y.name, y)}, `drag:${drag.y.itemId}`);
    } else {
      const table = graph.item(drag.itemId);
      const row = spec.rowIndex[index];
      const xColumn = table.columns.find(c => c.id === drag.xColumnId), yColumn = table.columns.find(c => c.id === drag.columnId);
      graph.record(`drag:${drag.itemId}`);
      if (drag.mode !== "y") xColumn.values[row] = formatNumber(x, 8);
      if (drag.mode !== "x") yColumn.values[row] = formatNumber(y, 8);
    }
  }

  // ---- files ----

  /** Command. Asks before throwing away unsaved changes. @returns {Promise<boolean>} whether to go on */
  async function confirmDiscard() {
    if (!graph.dirty) return true;
    const answer = await ask("Unsaved changes", `Discard the changes to "${title}"?`, [{value: "cancel", label: "Cancel"}, {value: "discard", label: "Discard"}]);
    return answer === "discard";
  }

  /** Command. Replaces the document (a demo, a file, a new graph) and shows its window. */
  async function loadDocument(doc, name = null) {
    graph.load(doc, name);
    fileHandle = null;
    directions.clear();
    await nextTick();
    view.fitBounds(doc.viewport, false);
  }

  /** Command. Starts a new empty graph. */
  async function newGraph() {
    if (await confirmDiscard()) await loadDocument(blankDocument());
  }

  /** Command. Opens a demo by id. */
  async function openDemo(id) {
    const demo = DEMOS.find(entry => entry.id === id);
    if (demo && await confirmDiscard()) await loadDocument(normalizeDocument(demo.build()));
  }

  /** Command. Opens a graph file from the user's computer. */
  async function openFile() {
    if (!await confirmDiscard()) return;
    const file = await openGraphFile();
    if (!file) return;
    try {
      const doc = normalizeDocument(JSON.parse(file.text));
      await loadDocument(doc, file.name);
      fileHandle = file.handle;
    } catch (error) {
      if (!(error instanceof SyntaxError) && !String(error.message).startsWith("Not a Penguin Graph") && !String(error.message).startsWith("Unknown item")) throw error;
      await ask("Cannot open file", `${file.name}: ${error.message}`, [{value: "ok", label: "OK"}]);
    }
  }

  /** Query. The document as it would be saved: with the window the paper shows now. */
  function savedDocument() {
    const {xmin, xmax, ymin, ymax} = view.getBounds();
    return {...$state.snapshot(graph.doc), viewport: {xmin, xmax, ymin, ymax}};
  }

  /** Command. Saves to the opened file, or asks where (Save as, or the first save). */
  async function save(saveAs = false) {
    const handle = await saveGraph(savedDocument(), saveAs ? null : fileHandle);
    if (handle === undefined) return;
    fileHandle = handle;
    graph.fileName = handle?.name ?? fileNameFor(graph.doc.title, ".json");
    graph.dirty = false;
  }

  /** Command. Applies window bounds typed in Settings. */
  function setBounds(bounds) {
    view.fitBounds(bounds, true);
  }

  const COMMANDS = {
    new: newGraph, open: openFile, save: () => save(false), saveAs: () => save(true),
    exportPng: () => exportPng(view.renderPng(), title), exportSvg: () => exportSvg(view.renderSvg(), title),
    undo: () => graph.undo(), redo: () => graph.redo(), newRow: () => addExpression(), help: () => helpDialog.open(),
    zoomIn: () => view.zoomBy(1), zoomOut: () => view.zoomBy(-1), fit: () => view.fitBounds(graph.doc.viewport, true),
    play: togglePlay, deselect: () => { graph.selectedId = null; document.activeElement?.blur?.(); },
  };

  /** Command. Plays all sliders, or pauses them when any is playing. */
  function togglePlay() {
    const sliders = graph.doc.items.filter(item => item.type === "expr" && analysis.rows.get(item.id)?.kind === "slider");
    const play = !sliders.some(item => item.slider.playing);
    for (const item of sliders) item.slider.playing = play;
  }

  /** Command. Handles a keyboard shortcut. */
  function keydown(event) {
    const typing = !!event.target.closest?.("input, textarea, math-field, [contenteditable]");
    const action = shortcutAction(event, typing);
    if (!action || document.querySelector("dialog[open]")) return;
    event.preventDefault();
    COMMANDS[action]();
  }

  onMount(async () => {
    const id = params.get("demo") ?? DEFAULT_DEMO;
    const demo = DEMOS.find(entry => entry.id === id) ?? DEMOS[0];
    await loadDocument(id === BLANK_DEMO || !demo ? blankDocument() : normalizeDocument(demo.build()));
    const select = params.get("select");
    if (select !== null) graph.selectedId = graph.doc.items[Number(select)]?.id ?? null;
    const dialog = params.get("dialog");
    await nextTick();
    if (dialog === "help") helpDialog.open();
    if (dialog === "settings") settingsDialog.open();
    if (dialog === "style" && graph.selectedId) openStyle(graph.selectedId);
  });

  const readout = $derived(pointer ? `(${Number(pointer.x.toPrecision(READOUT_DIGITS))}, ${Number(pointer.y.toPrecision(READOUT_DIGITS))})` : "—");
</script>

<svelte:window onkeydown={keydown} />

<div class="theme-toolbar app-bar" class:compact aria-label="App bar">
  <a class="joined-control icon-button" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
  <span class="bar-label joined-control brand" use:squares={{min: 3}}>Penguin Graph</span>
  <div class="bar-slot sq-3"><Dropdown items={FILE_ITEMS} action placeholder="File" ariaLabel="File" menuSquares={5} onchange={value => COMMANDS[value]()}>
    {#snippet item(entry)}<span class="menu-name">{entry.label}</span>{#if entry.keys}<span class="menu-keys">{displayKeys(entry.keys, MAC)}</span>{/if}{/snippet}
  </Dropdown></div>
  <div class="bar-slot sq-3"><Dropdown items={DEMOS.map(demo => ({value: demo.id, label: demo.title}))} action placeholder="Demos" ariaLabel="Demos" menuSquares={5} onchange={openDemo} /></div>
  <button class="theme-control icon-button" type="button" aria-label="Undo" disabled={!canUndo} onclick={() => graph.undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
  <button class="theme-control icon-button" type="button" aria-label="Redo" disabled={!canRedo} onclick={() => graph.redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
  <span class="bar-text doc-title" role="status">{title}{graph.dirty ? " ·" : ""}</span>
  <div class="bar-fill"></div>
  <button class="theme-control icon-button" type="button" aria-label="Settings" onclick={() => settingsDialog.open()}><iconify-icon icon="mdi:cog-outline"></iconify-icon></button>
  <button class="theme-control icon-button" type="button" aria-label="Help" onclick={() => helpDialog.open()}><iconify-icon icon="mdi:help-circle-outline"></iconify-icon></button>
  <div class="bar-slot sq-3 family"><Dropdown items={FAMILIES.map(value => ({value, label: value}))} value={prefs.family} ariaLabel="Colour family" onchange={value => (prefs.family = value)} /></div>
  <button class="theme-control icon-button" type="button" aria-label={prefs.mode === "dark" ? "Light mode" : "Dark mode"} aria-pressed={prefs.mode === "dark"} onclick={() => (prefs.mode = prefs.mode === "dark" ? "light" : "dark")}>
    <iconify-icon icon={prefs.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon>
  </button>
</div>

<main class="panes">
  {#key compact}
  <SplitPane orientation={compact ? "vertical" : "horizontal"} splits={[compact ? SPLIT_STACKED : SPLIT_DEFAULT]}>
    {#snippet children(pane)}
      {#if pane === 0}
        <section class="pane" aria-label="Expressions">
          <div class="theme-toolbar" aria-label="List bar">
            <div class="bar-slot sq-3"><Dropdown items={ADD_ITEMS} action placeholder="Add" ariaLabel="Add" menuSquares={3} onchange={addFromMenu} /></div>
            <div class="bar-slot sq-4"><Dropdown items={CALCULUS_ITEMS} action placeholder="Calculus" ariaLabel="Calculus" menuSquares={5} onchange={addCalculus} /></div>
            <div class="bar-fill"></div>
            <button class="theme-control icon-button" type="button" aria-label="Play or pause sliders" onclick={togglePlay}><iconify-icon icon={anyPlaying ? "mdi:pause" : "mdi:play"}></iconify-icon></button>
          </div>
          <ExprList bind:this={list} {analysis} {tick} onstyle={openStyle} onaddslider={addSliders} onremove={removeRow} onadd={addExpression} />
        </section>
      {:else}
        <section class="pane" aria-label="Graph">
          <div class="theme-toolbar" aria-label="Graph bar">
            <button class="theme-control icon-button" type="button" aria-label="Zoom in" onclick={() => view.zoomBy(1)}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
            <button class="theme-control icon-button" type="button" aria-label="Zoom out" onclick={() => view.zoomBy(-1)}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
            <button class="theme-control icon-button" type="button" aria-label="Reset window" onclick={COMMANDS.fit}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
            <button class="theme-control icon-button" type="button" aria-label="Square axes" onclick={() => view.squareAspect()}><iconify-icon icon="mdi:aspect-ratio"></iconify-icon></button>
            <div class="bar-fill"></div>
            <span class="joined-control bar-readout sq-6" aria-label="Pointer position" role="status">{readout}</span>
            <button class="theme-control icon-button" type="button" aria-label="Export PNG" onclick={COMMANDS.exportPng}><iconify-icon icon="mdi:file-image-outline"></iconify-icon></button>
            <button class="theme-control icon-button" type="button" aria-label="Export SVG" onclick={COMMANDS.exportSvg}><iconify-icon icon="mdi:vector-curve"></iconify-icon></button>
          </div>
          <div class="paper">
            <GraphView
              bind:this={view}
              {analysis} {items} live={anyPlaying}
              settings={viewSettings}
              selectedId={graph.selectedId}
              themeKey="{prefs.family}-{prefs.mode}"
              onselect={id => (graph.selectedId = id)}
              ondragpoint={dragPoint}
              onpointer={value => (pointer = value)}
            />
          </div>
        </section>
      {/if}
    {/snippet}
  </SplitPane>
  {/key}
</main>

<StyleDialog bind:this={styleDialog} {analysis} />
<SettingsDialog bind:this={settingsDialog} getBounds={() => view.getBounds()} {setBounds} />
<HelpDialog bind:this={helpDialog} />
<Ask />

<style>
  .panes { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }  /* shares the app bar's bottom line */
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); overflow: hidden; }
  .paper { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); background: var(--panel); }  /* shares the graph bar's bottom line */
  .brand { color: var(--text); font-family: var(--font-label); }
  .doc-title { flex: 0 1 auto; max-width: calc(var(--toolbar-height) * 8); color: var(--text); }
  .app-bar { overflow-x: auto; }  /* a phone cannot fit every control: the bar scrolls rather than clipping */
  .app-bar.compact .doc-title, .app-bar.compact .family { display: none; }
  .menu-name { flex: 1; }
  .menu-keys { color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); padding-left: var(--space-medium); }
  :global(.dd-item:has(.menu-name)) { display: flex; align-items: center; }
  :global(.dd-item.dd-selected .menu-keys), :global(.dd-item.dd-active .menu-keys) { color: inherit; }
</style>
