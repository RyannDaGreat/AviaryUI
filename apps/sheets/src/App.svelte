<!--
  Penguin Sheets: the page. Three bars (app, format, formula), the find bar when open, the grid, and the sheet bar below.
  All state lives in the Controller (lib/app.svelte.js); this file lays it out and wires the controls to commands.
-->
<script>
  import {untrack, onMount} from "svelte";
  import {idleKey} from "./grid/keys.js";
  import {fromAction} from "svelte/attachments";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import SearchableDropdown from "./aviary/svelte/SearchableDropdown.svelte";
  import TabStrip from "./aviary/svelte/TabStrip.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import {squares} from "./aviary/bar/squares.js";
  import Grid from "./grid/Grid.svelte";
  import MenuButton from "./ui/MenuButton.svelte";
  import ColorButton from "./ui/ColorButton.svelte";
  import FormulaInput from "./ui/FormulaInput.svelte";
  import FindBar from "./ui/FindBar.svelte";
  import FilterMenu from "./ui/FilterMenu.svelte";
  import ContextMenu from "./ui/ContextMenu.svelte";
  import ChartDialog from "./dialogs/ChartDialog.svelte";
  import CfDialog from "./dialogs/CfDialog.svelte";
  import ValidationDialog from "./dialogs/ValidationDialog.svelte";
  import SortDialog from "./dialogs/SortDialog.svelte";
  import NumberFormatDialog from "./dialogs/NumberFormatDialog.svelte";
  import SizeDialog from "./dialogs/SizeDialog.svelte";
  import FunctionDialog from "./dialogs/FunctionDialog.svelte";
  import HelpDialog from "./dialogs/HelpDialog.svelte";
  import {Controller} from "./lib/app.svelte.js";
  import {applyPrefs, readPrefs, FAMILIES} from "./lib/prefs.js";
  import {FONTS, FONT_SIZES, DEFAULT_FONT, DEFAULT_SIZE} from "./lib/styles.js";
  import {NUMBER_FORMATS} from "./lib/numfmt.js";
  import {readGridTheme} from "./grid/theme.js";
  import {menus, runCommand, setZoom} from "./commands/registry.js";
  import {createAppCommands, commandContext} from "./commands/app-commands.js";
  import {BORDER_KINDS} from "./commands/borders.js";
  import * as fmt from "./commands/format.js";
  import * as structure from "./commands/structure.js";
  import * as data from "./commands/data.js";
  import {defaultChart, saveChart, removeChart} from "./commands/charts.js";
  import {openDemo, openFileData, saveWorkbook} from "./commands/file.js";
  import {readDroppedFile} from "./lib/files.js";
  import {colName} from "./lib/addr.js";
  import {ask} from "./aviary/javascript/ask.svelte.js";
  import {DEMOS} from "./demos/index.js";

  const BLANK_DEMO = "blank";  // ?demo=blank leaves the empty workbook, for checks and for starting from nothing
  const START_DEMO = "sales";  // what opens first: the demo with charts and conditional formats
  const STATUS_DECIMALS = 3;  // digits kept when the status bar shows an average
  const TAB_COLORS = [["None", undefined], ["Blue", "#3b82f6"], ["Green", "#16a34a"], ["Orange", "#f97316"], ["Red", "#dc2626"], ["Violet", "#8b5cf6"]];

  const app = new Controller();
  let prefs = $state(readPrefs());
  let tabs;  // the TabStrip, for its rename field
  let filterMenu = $state(null);  // {r, c, box} while the filter menu is open
  let context = $state(null);  // {x, y, items} while a context menu is open
  const dialogs = $state({});  // the dialog components, by name (a $state object so bind:this on its properties is reactive)
  let chartSpec = $state(null), chartEditing = $state(false), chartTheme = $state({});
  let cfSelection = $state("A1"), validationRule = $state(null);
  let nameText = $state(""), nameFocus = $state(false);

  const wb = $derived(app.wb);
  const sheet = $derived(app.sheet);
  const style = $derived.by(() => { void wb.version; void app.selection; return wb.style(sheet, app.selection.active.r, app.selection.active.c); });
  const menuList = $derived(menus(app));
  const sheetTabs = $derived((void wb.version, wb.sheets.map(s => ({id: s.uid, name: s.name, color: s.tabColor}))));
  const numFmtCode = $derived.by(() => { void wb.version; const a = app.selection.active; return wb.numFmt(sheet, a.r, a.c, style, wb.value(sheet, a.r, a.c)); });
  const numFmtItems = [...NUMBER_FORMATS.map(f => ({value: f.code, label: f.label})), {value: "custom", label: "More formats…"}];
  const numFmtValue = $derived(NUMBER_FORMATS.some(f => f.code === numFmtCode) ? numFmtCode : "custom");
  const fontItems = FONTS.map(f => ({value: f.family, label: f.family}));
  const sizeItems = FONT_SIZES.map(n => ({value: n, label: String(n)}));
  const familyItems = FAMILIES.map(value => ({value, label: value}));

  // ------------------------------------------------------------------ selection facts for the status bar

  /** Query. Count, sum, average, minimum and maximum of the numbers in the selection, from the engine's range read. */
  const stats = $derived.by(() => {
    void wb.version;
    let count = 0, numbers = 0, sum = 0, min = Infinity, max = -Infinity;
    const id = wb.hfId(sheet);
    for (const g of app.usedRanges()) {
      if (g.r1 === g.r2 && g.c1 === g.c2 && app.selection.ranges.length === 1) return null;
      const values = wb.hf.getRangeValues({start: {sheet: id, row: g.r1, col: g.c1}, end: {sheet: id, row: g.r2, col: g.c2}});
      for (const row of values) for (const v of row) {
        if (v === null || v === "") continue;
        count++;
        if (typeof v === "number") { numbers++; sum += v; min = Math.min(min, v); max = Math.max(max, v); }
      }
    }
    return count ? {count, numbers, sum, min, max, average: numbers ? sum / numbers : null} : null;
  });

  /** Pure function. A number for the status bar: grouped, at most STATUS_DECIMALS decimals. */
  const show = n => n.toLocaleString("en-US", {maximumFractionDigits: STATUS_DECIMALS});

  const statsText = $derived(!stats ? "" : stats.numbers > 1
    ? `Sum ${show(stats.sum)} · Avg ${show(stats.average)} · Count ${stats.count} · Min ${show(stats.min)} · Max ${show(stats.max)}` : `Count ${stats.count}`);

  // ------------------------------------------------------------------ commands from controls

  /** Command. Run something for a control: errors are shown, an edit in progress is committed first, the keyboard goes back to the grid. */
  function act(fn) {
    return async () => {
      if (app.edit && !(await app.commitEdit())) return;
      await app.guard(fn);
      app.grid?.focus();
    };
  }

  const pick = id => act(() => runCommand(app, id, {ctx: app.grid?.measureCtx()}))();

  /** Command. Set the colour family or mode. */
  function setPrefs(next) { prefs = applyPrefs(next); }

  // The command palette (Ctrl/Cmd+K) and the shortcut bar read one registry: the catalog's commands, the demos, the appearance switches.
  const commands = createAppCommands(app);
  commands.register(
    {id: "darkMode", label: "Dark mode", group: "Appearance", icon: "mdi:theme-light-dark", hint: false, state: () => prefs.mode === "dark", run: () => setPrefs({mode: prefs.mode === "dark" ? "light" : "dark"})},
    ...FAMILIES.map(family => ({id: `family:${family}`, label: `Colour family ${family}`, group: "Appearance", icon: "mdi:palette-outline", hint: false, state: () => prefs.family === family, run: () => setPrefs({family})})),
  );
  const commandState = $derived(commandContext(app));  // what the palette and the bar read: editing, several cells, a chart, the find bar

  // ------------------------------------------------------------------ dialogs

  $effect(() => {  // the controller asks for a dialog
    const request = app.dialog;
    if (request) untrack(() => openRequested(request));
  });

  /** Command. Prepare and open the dialog the controller named. */
  function openRequested({name, payload}) {
    chartTheme = {...readGridTheme(), panel: readGridTheme().sheetBg, font: getComputedStyle(document.documentElement).getPropertyValue("--font-interface")};
    if (name === "chart") {
      const existing = payload?.id ? sheet.charts.find(c => c.id === payload.id) : null;
      chartEditing = !!existing;
      chartSpec = existing ? structuredClone($state.snapshot(existing)) : defaultChart(app);
    }
    if (name === "cf") cfSelection = app.rangeText(app.range);
    if (name === "validation") {
      const a = app.selection.active;
      validationRule = sheet.validations.slice().reverse().find(v => v.ranges.some(text => text === app.rangeText({r1: a.r, c1: a.c, r2: a.r, c2: a.c}) || text === app.rangeText(app.range))) ?? null;
      cfSelection = app.rangeText(app.range);
    }
    queueMicrotask(() => dialogs[name]?.open(payload));
  }

  // ------------------------------------------------------------------ the page

  /** Query. Whether keys pressed on this element reach no field of ours: the page itself or a bar button, which keeps focus after a click. */
  const keyless = el => el === document.body || el instanceof HTMLButtonElement;

  const globalKeys = event => {
    if (document.querySelector("dialog[open]")) return;
    const ctrl = event.ctrlKey || event.metaKey;
    if (keyless(event.target) && (ctrl || /^F\d+$/.test(event.key))) { app.grid?.focus(); idleKey(app, event); }  // shortcuts keep working after a toolbar click
  };

  /** Command. A file dropped on the page opens (a spreadsheet, .csv or .psheet). */
  async function drop(event) {
    event.preventDefault();
    const file = event.dataTransfer?.files[0];
    if (file) await app.guard(async () => openFileData(app, await readDroppedFile(file)));
  }

  const beforeUnload = event => { if (wb.dirty) event.preventDefault(); };

  onMount(() => {
    const params = new URLSearchParams(location.search), demo = params.get("demo") ?? START_DEMO, dialog = params.get("dialog");
    if (import.meta.env.DEV) window.penguinSheets = app;  // the checks in agents/.scratchpad read the controller; the built app does not expose it
    const ready = demo === BLANK_DEMO ? Promise.resolve() : app.guard(() => openDemo(app, demo));
    if (dialog) ready.then(() => app.openDialog(dialog, dialog === "size" ? {axis: "row"} : null));  // ?dialog=chart|cf|validation|sort|numfmt|size|function|help opens that dialog (a link, and how the style audits reach each one)
    // A closed dialog (or the menu that opened it) leaves focus on the body or on a button: hand it back to the grid so typing and shortcuts keep working. `close` does not bubble, so listen while capturing.
    const refocus = event => { if (event.target instanceof HTMLDialogElement) queueMicrotask(() => { if (keyless(document.activeElement)) app.grid?.focus(); }); };  // the browser hands focus back to the menu button that opened the dialog: that button takes no typing, so the grid gets it
    document.addEventListener("close", refocus, true);
    const stopKeys = commands.listen(() => ({...commandContext(app), viaKey: true, modal: !!document.querySelector("dialog[open]")}));  // Save and Open here; the grid's key handler does the rest
    return () => { document.removeEventListener("close", refocus, true); stopKeys(); };
  });

  // ------------------------------------------------------------------ the name box

  const nameShown = $derived(nameFocus ? nameText : (void wb.version, app.selectionText()));

  /** Command. Enter in the name box goes to the cell or range typed there. */
  function goName(event) {
    if (event.key === "Enter") { event.preventDefault(); app.guard(() => app.selectText(nameText)); event.target.blur(); app.grid?.focus(); }
    if (event.key === "Escape") { event.target.blur(); app.grid?.focus(); }
  }

  // ------------------------------------------------------------------ context menus

  /** Query. The rows of the context menu for what was clicked: groups of menu rows with a separator between them. */
  function contextItems(area) {
    const from = (group, ids) => ids.map(id => menuList[group].find(item => item.value === id));
    const groups = area === "colHeader" ? [from("edit", ["cut", "copy", "paste"]), from("insert", ["insertCol", "deleteCol"]), from("format", ["hideCol", "unhideCol", "colWidth", "autofitCol"]), from("data", ["sortAsc", "sortDesc"])]
      : area === "rowHeader" ? [from("edit", ["cut", "copy", "paste"]), from("insert", ["insertRow", "deleteRow"]), from("format", ["hideRow", "unhideRow", "rowHeight", "autofitRow"])]
      : [from("edit", ["cut", "copy", "paste", "pasteValues", "clearContents"]), from("insert", ["insertRow", "insertCol", "deleteRow", "deleteCol"]), [...from("data", ["sortAsc", "sortDesc", "filter"]), ...from("data", ["validation"])], [...from("format", ["numberFormat", "conditional", "mergeCenter"]), ...from("insert", ["chart"])]];
    return groups.flatMap((group, i) => (i ? [{value: `separator:${i}`, separator: true}, ...group] : group));
  }

  /** Command. Open the sheet tab's context menu. */
  function tabContext(event) {
    const tab = event.target.closest(".tab");
    if (!tab) return;
    event.preventDefault();
    const index = [...tab.parentElement.children].indexOf(tab);
    const id = sheetTabs[index].id;
    const rows = [{value: "rename", label: "Rename", icon: "mdi:pencil-outline"}, {value: "duplicate", label: "Duplicate", icon: "mdi:content-copy"}, {value: "delete", label: "Delete", icon: "mdi:delete-outline", disabled: wb.sheets.length < 2},
      ...TAB_COLORS.map(([label, color]) => ({value: `color:${color ?? ""}`, label: `Tab colour: ${label}`, icon: "mdi:circle", color}))];
    context = {x: event.clientX, y: event.clientY, items: rows, onpick: value => tabAction(value, index, id)};
  }

  /** Command. Do a tab menu choice. */
  function tabAction(value, index, id) {
    app.guard(() => {
      if (value === "rename") tabs.edit(id);
      else if (value === "duplicate") { wb.duplicateSheet(index); app.resetView(); }
      else if (value === "delete") { wb.removeSheet(index); app.resetView(); }
      else wb.setTabColor(index, value.slice("color:".length) || undefined);
    });
  }

  /** Command. Open the filter menu of a header cell; it hangs from that cell's edges on screen. */
  function openFilter(r, c, view) {
    const origin = document.querySelector(".grid").getBoundingClientRect(), box = view.box({r1: r, c1: c, r2: r, c2: c});
    filterMenu = {r, c, anchor: {getBoundingClientRect: () => new DOMRect(origin.left + box.x, origin.top + box.y, box.w, box.h)}};
  }

  // ------------------------------------------------------------------ small helpers for the markup

  const alignOf = $derived(style.hAlign ?? "general");
  const filterOn = $derived((void wb.version, !!sheet.filter));
  const zoomPercent = $derived((void wb.version, Math.round(sheet.zoom * 100)));  // Sheet is a plain class, so its zoom is read through the version
  const fileState = $derived(wb.dirty ? "Unsaved changes" : "Saved");
</script>

<svelte:window onkeydown={globalKeys} ondragover={e => e.preventDefault()} ondrop={drop} onbeforeunload={beforeUnload} />

<div class="app">
  <div class="theme-toolbar" aria-label="App bar">
    <a class="icon-button joined-control hub" href="../" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control brand sq-4">Penguin Sheets</span>
    <MenuButton label="File" squares={2} menuSquares={6} items={menuList.file} onpick={pick} />
    <MenuButton label="Edit" squares={2} menuSquares={6} items={menuList.edit} onpick={pick} />
    <MenuButton label="Insert" squares={3} menuSquares={5} items={menuList.insert} onpick={pick} />
    <MenuButton label="Format" squares={3} menuSquares={6} items={menuList.format} onpick={pick} />
    <MenuButton label="Data" squares={2} menuSquares={5} items={menuList.data} onpick={pick} />
    <MenuButton label="View" squares={2} menuSquares={6} items={menuList.view} onpick={pick} />
    <MenuButton label="Demos" squares={3} menuSquares={6} items={menuList.demos} onpick={pick} />
    <label class="bar-field title"><input aria-label="Workbook title" spellcheck="false" autocomplete="off" bind:value={wb.title} /></label>
    <button class="icon-button theme-control" type="button" aria-label="Undo" disabled={!wb.canUndo} onclick={() => pick("undo")}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Redo" disabled={!wb.canRedo} onclick={() => pick("redo")}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Command palette" onclick={() => commands.run("command-palette", commandState)}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
    <div class="bar-slot sq-3 family"><Dropdown items={familyItems} value={prefs.family} ariaLabel="Colour family" onchange={family => act(() => setPrefs({family}))()} /></div>
    <button class="icon-button theme-control" type="button" aria-label={prefs.mode === "dark" ? "Light mode" : "Dark mode"} onclick={act(() => setPrefs({mode: prefs.mode === "dark" ? "light" : "dark"}))}><iconify-icon icon={prefs.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="icon-button theme-control help" type="button" aria-label="Keyboard shortcuts" onclick={() => pick("help")}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
  </div>

  <div class="theme-toolbar" aria-label="Format bar">
    <div class="bar-slot sq-5"><SearchableDropdown label="Font" items={fontItems} value={style.font ?? DEFAULT_FONT} searchPlaceholder="Find font" onchange={font => act(() => fmt.format(app, {font}, "Font"))()} /></div>
    <div class="bar-slot sq-2 size"><Dropdown items={sizeItems} value={style.size ?? DEFAULT_SIZE} ariaLabel="Font size" onchange={size => act(() => fmt.format(app, {size}, "Font size"))()} /></div>
    <button class={["icon-button theme-control", {active: style.bold}]} type="button" aria-label="Bold" aria-pressed={!!style.bold} onclick={act(() => fmt.toggle(app, "bold", "Bold"))}><iconify-icon icon="mdi:format-bold"></iconify-icon></button>
    <button class={["icon-button theme-control", {active: style.italic}]} type="button" aria-label="Italic" aria-pressed={!!style.italic} onclick={act(() => fmt.toggle(app, "italic", "Italic"))}><iconify-icon icon="mdi:format-italic"></iconify-icon></button>
    <button class={["icon-button theme-control", {active: style.underline}]} type="button" aria-label="Underline" aria-pressed={!!style.underline} onclick={act(() => fmt.toggle(app, "underline", "Underline"))}><iconify-icon icon="mdi:format-underline"></iconify-icon></button>
    <button class={["icon-button theme-control opt2", {active: style.strike}]} type="button" aria-label="Strikethrough" aria-pressed={!!style.strike} onclick={act(() => fmt.toggle(app, "strike", "Strikethrough"))}><iconify-icon icon="mdi:format-strikethrough"></iconify-icon></button>
    <ColorButton label="Text colour" icon="mdi:format-color-text" color={style.color ?? ""} noneLabel="Automatic" onpick={color => act(() => fmt.format(app, {color}, "Text colour"))()} />
    <ColorButton label="Fill colour" icon="mdi:format-color-fill" color={style.fill ?? ""} onpick={fill => act(() => fmt.format(app, {fill}, "Fill colour"))()} />
    <MenuButton label="Borders" squares={1} menuSquares={5} icon="mdi:border-all" items={BORDER_KINDS.map(k => ({value: k.value, label: k.label, icon: k.icon}))} onpick={kind => act(() => fmt.borders(app, kind))()} />
    <MenuButton label="Merge" squares={1} menuSquares={5} icon="mdi:table-merge-cells" items={[{value: "mergeCenter", label: "Merge and centre", icon: "mdi:table-merge-cells"}, {value: "mergeAcross", label: "Merge across", icon: "mdi:table-merge-cells"}, {value: "mergeAll", label: "Merge cells", icon: "mdi:table-merge-cells"}, {value: "unmerge", label: "Unmerge", icon: "mdi:table-split-cell"}]} onpick={pick} />
    <button class={["icon-button theme-control", {active: alignOf === "left"}]} type="button" aria-label="Align left" aria-pressed={alignOf === "left"} onclick={act(() => fmt.align(app, "left"))}><iconify-icon icon="mdi:format-align-left"></iconify-icon></button>
    <button class={["icon-button theme-control", {active: alignOf === "center"}]} type="button" aria-label="Align centre" aria-pressed={alignOf === "center"} onclick={act(() => fmt.align(app, "center"))}><iconify-icon icon="mdi:format-align-center"></iconify-icon></button>
    <button class={["icon-button theme-control", {active: alignOf === "right"}]} type="button" aria-label="Align right" aria-pressed={alignOf === "right"} onclick={act(() => fmt.align(app, "right"))}><iconify-icon icon="mdi:format-align-right"></iconify-icon></button>
    <MenuButton label="Vertical alignment" squares={1} menuSquares={4} icon="mdi:format-vertical-align-center" items={[{value: "top", label: "Top", icon: "mdi:format-vertical-align-top"}, {value: "middle", label: "Middle", icon: "mdi:format-vertical-align-center"}, {value: "bottom", label: "Bottom", icon: "mdi:format-vertical-align-bottom"}]} onpick={v => act(() => fmt.alignVertical(app, v))()} />
    <button class={["icon-button theme-control opt4", {active: style.wrap}]} type="button" aria-label="Wrap text" aria-pressed={!!style.wrap} onclick={act(() => fmt.toggle(app, "wrap", "Wrap text"))}><iconify-icon icon="mdi:wrap"></iconify-icon></button>
    <button class="icon-button theme-control opt" type="button" aria-label="Indent less" onclick={act(() => fmt.indent(app, -1))}><iconify-icon icon="mdi:format-indent-decrease"></iconify-icon></button>
    <button class="icon-button theme-control opt" type="button" aria-label="Indent more" onclick={act(() => fmt.indent(app, 1))}><iconify-icon icon="mdi:format-indent-increase"></iconify-icon></button>
    <div class="bar-slot sq-4 numfmt"><Dropdown items={numFmtItems} value={numFmtValue} ariaLabel="Number format" onchange={code => code === "custom" ? pick("numberFormat") : act(() => fmt.numberFormat(app, code))()} /></div>
    <button class="icon-button theme-control" type="button" aria-label="Currency" onclick={act(() => fmt.toggleNumberFormat(app, fmt.CURRENCY_FORMAT))}><iconify-icon icon="mdi:currency-usd"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Percent" onclick={act(() => fmt.toggleNumberFormat(app, fmt.PERCENT_FORMAT))}><iconify-icon icon="mdi:percent"></iconify-icon></button>
    <button class="icon-button theme-control opt" type="button" aria-label="Thousands" onclick={act(() => fmt.toggleNumberFormat(app, fmt.COMMA_FORMAT))}><iconify-icon icon="mdi:comma"></iconify-icon></button>
    <button class="icon-button theme-control opt2" type="button" aria-label="Fewer decimals" onclick={act(() => fmt.stepDecimals(app, -1))}><iconify-icon icon="mdi:decimal-decrease"></iconify-icon></button>
    <button class="icon-button theme-control opt2" type="button" aria-label="More decimals" onclick={act(() => fmt.stepDecimals(app, 1))}><iconify-icon icon="mdi:decimal-increase"></iconify-icon></button>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control opt3" type="button" aria-label="Sort A to Z" onclick={() => pick("sortAsc")}><iconify-icon icon="mdi:sort-ascending"></iconify-icon></button>
    <button class="icon-button theme-control opt3" type="button" aria-label="Sort Z to A" onclick={() => pick("sortDesc")}><iconify-icon icon="mdi:sort-descending"></iconify-icon></button>
    <button class={["icon-button theme-control", {active: filterOn}]} type="button" aria-label="Filter" aria-pressed={filterOn} onclick={() => pick("filter")}><iconify-icon icon="mdi:filter-outline"></iconify-icon></button>
    <button class="icon-button theme-control opt4" type="button" aria-label="Conditional formatting" onclick={() => pick("conditional")}><iconify-icon icon="mdi:palette-swatch-outline"></iconify-icon></button>
    <button class="icon-button theme-control opt4" type="button" aria-label="Chart" onclick={() => pick("chart")}><iconify-icon icon="mdi:chart-box-outline"></iconify-icon></button>
    <button class={["icon-button theme-control", {active: app.findOpen}]} type="button" aria-label="Find" aria-pressed={app.findOpen} onclick={() => pick("find")}><iconify-icon icon="mdi:magnify"></iconify-icon></button>
  </div>

  <div class="theme-toolbar" aria-label="Formula bar">
    <label class="joined-control bar-input namebox sq-3"><input aria-label="Name box" spellcheck="false" autocomplete="off" value={nameShown} oninput={e => nameText = e.target.value}
      onfocus={e => { nameFocus = true; nameText = app.selectionText(); e.target.select(); }} onblur={() => nameFocus = false} onkeydown={goName} /></label>
    <button class="icon-button theme-control" type="button" aria-label="Insert function" onclick={() => pick("function")}><iconify-icon icon="mdi:function-variant"></iconify-icon></button>
    <div class="formula"><FormulaInput {app} variant="bar" ariaLabel="Formula bar" /></div>
    <button class="icon-button theme-control" type="button" aria-label="Cancel entry" disabled={!app.edit} onclick={() => { app.cancelEdit(); app.grid?.focus(); }}><iconify-icon icon="mdi:close"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Accept entry" disabled={!app.edit} onclick={act(async () => { await app.commitEdit(); })}><iconify-icon icon="mdi:check"></iconify-icon></button>
  </div>

  {#if app.findOpen}<FindBar {app} />{/if}

  <Grid {app} onfilter={openFilter} oncontext={info => context = {x: info.x, y: info.y, items: contextItems(info.area), onpick: pick}} />

  <!-- svelte-ignore a11y_no_static_element_interactions (the right-click menu is an extra for a sheet's tab; its buttons have their own keys) -->
  <div class="theme-toolbar sheet-bar" aria-label="Sheet bar" oncontextmenu={tabContext}>
    <TabStrip bind:this={tabs} class="sheet-tabs" tabs={sheetTabs} open={wb.sheets[wb.active]?.uid} label="Sheets" addLabel="New sheet" closable={() => wb.sheets.length > 1}
      onselect={id => { app.switchSheet(wb.sheets.findIndex(s => s.uid === id)); app.grid?.focus(); }}
      onrename={(id, name) => wb.renameSheet(wb.sheets.findIndex(s => s.uid === id), name)}
      onclose={id => app.guard(() => { wb.removeSheet(wb.sheets.findIndex(s => s.uid === id)); app.resetView(); })}
      onadd={() => { app.guard(() => { wb.addSheet(); app.resetView(); }); app.grid?.focus(); }}
      onorder={ids => { const from = wb.sheets.findIndex((s, i) => s.uid !== ids[i]); if (from >= 0) wb.moveSheet(from, ids.indexOf(wb.sheets[from].uid)); }}>
      {#snippet badge(tab)}{#if tab.color}<span class="tab-dot" style:background={tab.color}></span>{/if}{/snippet}
    </TabStrip>
    <span class={["bar-text status", {error: app.message?.kind === "error"}]} role="status">{app.busy ? `${app.busy}…` : app.message?.text ?? fileState}</span>
    {#if stats}
      <span class="bar-readout joined-control" use:squares={{min: 4}}>
        {statsText}
      </span>
    {/if}
    <button class="icon-button theme-control" type="button" aria-label="Zoom out" onclick={act(() => setZoom(app, sheet.zoom - 0.1))}><iconify-icon icon="mdi:minus"></iconify-icon></button>
    <button class="theme-control zoom sq-2" type="button" aria-label="Reset zoom" onclick={act(() => setZoom(app, 1))}>{zoomPercent}%</button>
    <button class="icon-button theme-control" type="button" aria-label="Zoom in" onclick={act(() => setZoom(app, sheet.zoom + 0.1))}><iconify-icon icon="mdi:plus"></iconify-icon></button>
  </div>
  <ShortcutBar {commands} context={commandState} />
</div>

{#if filterMenu}<FilterMenu {app} r={filterMenu.r} c={filterMenu.c} anchor={filterMenu.anchor} onclose={() => { filterMenu = null; app.grid?.focus(); }} />{/if}
{#if context}<ContextMenu {...context} onclose={() => { context = null; app.grid?.focus(); }} />{/if}

<ChartDialog bind:this={dialogs.chart} spec={chartSpec ?? {type: "column", range: ""}} getGrid={text => wb.rangeValues(text, sheet)} theme={chartTheme} onapply={spec => saveChart(app, spec)} ondelete={chartEditing ? () => removeChart(app, chartSpec.id) : undefined} />
<CfDialog bind:this={dialogs.cf} rules={sheet.cf} selection={cfSelection} onapply={rules => act(() => data.setConditionalFormats(app, rules))()} />
<ValidationDialog bind:this={dialogs.validation} rule={validationRule} selection={cfSelection} onapply={rule => act(() => data.setValidation(app, rule))()} />
<SortDialog bind:this={dialogs.sort} {app} />
<NumberFormatDialog bind:this={dialogs.numfmt} {app} />
<SizeDialog bind:this={dialogs.size} {app} />
<FunctionDialog bind:this={dialogs.function} {app} />
<HelpDialog bind:this={dialogs.help} />
<Ask />
<CommandPalette {commands} context={commandState} />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .hub { display: grid; place-items: center; color: var(--text); text-decoration: none; background: var(--panel); }
  .hub:hover { background: var(--hover); }
  .brand { color: var(--text); font-family: var(--font-label); }
  .title input { font-family: var(--font-label); }
  .formula { flex: 1; min-width: var(--zero); position: relative; margin-left: calc(-1 * var(--line-width)); }
  .formula:focus-within { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  .namebox :global(input) { text-align: left; }
  .size, .numfmt, .family { flex: none; }
  .numfmt :global(.dd-menu) { width: calc(6 * var(--toolbar-step) + var(--line-width)); right: auto; }
  .size :global(.dd-menu), .numfmt :global(.dd-menu), .family :global(.dd-menu) { z-index: var(--overlay-z-index); }
  .size :global(.dd) { --dd-menu-max-height: 60vh; }
  .numfmt :global(.dd), .family :global(.dd) { --dd-row-height: calc(var(--toolbar-height) / 2); --dd-menu-max-height: 60vh; }
  .sheet-bar { position: relative; }
  .sheet-bar :global(.new-tab) { visibility: visible !important; }  /* a spreadsheet's "+" is always in view: sheets are added often */
  .status { flex: 1; }
  .status.error { color: var(--color-error); }
  .tab-dot { flex: none; width: var(--space-small); height: var(--space-small); margin-left: var(--space-small); }
  .zoom { justify-content: center; }
  /* Narrow windows drop the least used bar buttons, in this order; each is also in a menu. Below 1000px the bars clip: not a supported size. */
  @media (max-width: 1500px) { .opt { display: none; } }
  @media (max-width: 1360px) { .opt2 { display: none; } }
  @media (max-width: 1280px) { .opt3 { display: none; } }
  @media (max-width: 1180px) { .help, .family, .brand { display: none; } }
  @media (max-width: 1100px) { .opt4, :global(.menu-button:has([aria-label="Vertical alignment"])) { display: none; } }
</style>
