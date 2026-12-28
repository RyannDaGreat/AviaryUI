<!--
  Grid: the sheet. A canvas draws the cells (render.js); a transparent native scroller on top gives scrolling, scroll
  bars and touch; DOM overlays hold what needs real inputs (the cell editor, charts, list arrows). Only what is on
  screen is drawn, so a sheet of a million rows scrolls as smoothly as one of ten.
-->
<script>
  import {tick, onMount} from "svelte";
  import {makeView} from "./view.js";
  import {drawGrid, wrapText} from "./render.js";
  import {readGridTheme} from "./theme.js";
  import {Pointer} from "./interact.js";
  import {idleKey, compositionStart} from "./keys.js";
  import {makeCfEvaluator} from "../lib/cf.js";
  import {coloredRefs} from "../lib/ref-colors.js";
  import {fontString, PX_PER_PT, DEFAULT_SIZE, autoInk} from "../lib/styles.js";
  import {ruleAt, listOptions} from "../lib/validation.js";
  import {copySelection, pasteInto} from "../commands/clip.js";
  import {setZoom} from "../commands/registry.js";
  import {MAX_ROWS, MAX_COLS} from "../lib/addr.js";
  import {DEFAULT_ROW_HEIGHT, DEFAULT_COL_WIDTH} from "../lib/workbook.svelte.js";
  import FormulaInput from "../ui/FormulaInput.svelte";
  import ChartFrame from "../ui/ChartFrame.svelte";

  const MAX_SCROLL_PX = 15_000_000;  // browsers cap an element's scroll size (Firefox at about 17.9 million px, Chrome 33 million): past this the scroll range is scaled
  const EXTRA_ROWS = 40, EXTRA_COLS = 12;  // rows and columns of room past the used area, so there is always somewhere to scroll to
  const MARCH_MS = 120;  // the copy marquee advances this often
  const HEADER_DIGIT_PAD = 8;  // px either side of the row numbers
  const MIN_HEADER_DIGITS = 3;  // the row header never narrower than three digits
  const WHEEL_ZOOM_RATE = 0.0015;  // zoom factor change per wheel delta unit with Ctrl held
  const FRAME_PX = 2;  // the selection frame width in render.js (SELECTION_LINE): the cell editor wears the same
  const EDITOR_LINE = 1.22;  // line height of the cell editor as a multiple of its font size (render.js's LINE_GAP)
  const EDITOR_PAD_X = 3, EDITOR_PAD_Y = 2;  // px of text inset at 100% zoom (render.js's PAD_X, PAD_Y)

  let {app, onfilter, oncontext} = $props();

  let canvas = $state(), scroller = $state(), spacer = $state(), editor = $state();
  let ctx = null, measure = null;
  let size = $state({w: 0, h: 0});
  let scroll = $state({x: 0, y: 0});
  let theme = $state(readGridTheme());
  let dpr = $state(devicePixelRatio);
  let growth = $state(0);  // bumped when a sheet's scrollable extent grows
  let march = $state(0);
  let listOpen = $state(false);
  let metrics = $state({header: 20, headerFont: '11px sans-serif'});

  const wb = $derived(app.wb);
  const sheet = $derived(app.sheet);

  /** Query. Header sizes and font from the page's tokens: half a square tall, the small UI size, the label face. */
  function readMetrics() {
    const style = getComputedStyle(document.documentElement);
    const unit = parseFloat(style.getPropertyValue("--toolbar-height"));
    const probe = Object.assign(document.createElement("span"), {className: "bar-label"});
    probe.style.cssText = "position:absolute;visibility:hidden";
    document.body.append(probe);
    const font = getComputedStyle(probe);
    const result = {header: Math.round(unit / 2), headerFont: `${font.fontSize} ${font.fontFamily}`};
    probe.remove();
    return result;
  }

  // ------------------------------------------------------------------ geometry

  /** Query. Row header width: wide enough for the largest row number in view. */
  const rowHeaderWidth = $derived.by(() => {
    void wb.version; void growth;
    if (!measure || !size.w) return 0;
    const z = sheet.zoom, rows = sheet.rows, bottom = rows.indexAt((scroll.y + size.h) / z + rows.offset(sheet.freeze.rows)) + 1;
    measure.font = metrics.headerFont;
    return Math.ceil(Math.max(MIN_HEADER_DIGITS, String(bottom).length) * measure.measureText("0").width + 2 * HEADER_DIGIT_PAD);
  });

  /** Query. The frame's geometry; null until the grid has a size. */
  const view = $derived.by(() => {
    void wb.version; void growth;
    if (!size.w || !rowHeaderWidth) return null;
    return makeView({sheet, width: size.w, height: size.h, scrollX: scroll.x, scrollY: scroll.y, rowHeader: rowHeaderWidth, colHeader: metrics.header});
  });

  /** Query. The scroll area's size: the sheet's used part plus room, scaled when a browser could not hold it. */
  const content = $derived.by(() => {
    void wb.version; void growth;
    if (!view) return {w: 0, h: 0, rx: 1, ry: 1};
    const ext = wb.extent(sheet);
    sheet.scrollRows = Math.min(MAX_ROWS, Math.max(sheet.scrollRows ?? 0, ext.rows + EXTRA_ROWS));
    sheet.scrollCols = Math.min(MAX_COLS, Math.max(sheet.scrollCols ?? 0, ext.cols + EXTRA_COLS));
    const z = sheet.zoom;
    const totalW = (sheet.cols.offset(sheet.scrollCols) - view.fcOffset) * z, totalH = (sheet.rows.offset(sheet.scrollRows) - view.frOffset) * z;
    const w = Math.min(MAX_SCROLL_PX, totalW + view.rh + view.fw), h = Math.min(MAX_SCROLL_PX, totalH + view.ch + view.fh);
    const maxX = totalW + view.rh + view.fw - size.w, maxY = totalH + view.ch + view.fh - size.h;
    return {w, h, rx: maxX > w - size.w && w - size.w > 0 ? maxX / (w - size.w) : 1, ry: maxY > h - size.h && h - size.h > 0 ? maxY / (h - size.h) : 1};
  });

  /** Command. Scroll to sheet offsets (px at the current zoom, unfrozen area). */
  function setScroll(x, y) {
    if (!scroller) return;
    scroller.scrollLeft = x / content.rx;
    scroller.scrollTop = y / content.ry;
    onScroll();
  }

  /** Command. The scroller moved: remember the position for drawing and for the sheet. */
  function onScroll() {
    scroll = {x: Math.round(scroller.scrollLeft * content.rx), y: Math.round(scroller.scrollTop * content.ry)};
    sheet.scroll = {...scroll};
    if (view) growIfNear();
    if (listOpen) listOpen = false;
  }

  /** Command. When the view is near the end of the scrollable extent, add a screenful more (a sheet has a million rows; the scroll bar tracks what has been visited). */
  function growIfNear() {
    const last = view.panes().map(p => ({r: p.r1, c: p.c1}));
    const lastRow = Math.max(0, ...last.map(l => l.r)), lastCol = Math.max(0, ...last.map(l => l.c));
    const rowsPerPage = Math.ceil(size.h / (DEFAULT_ROW_HEIGHT * sheet.zoom)), colsPerPage = Math.ceil(size.w / (DEFAULT_COL_WIDTH * sheet.zoom));
    let grew = false;
    if (lastRow + rowsPerPage > sheet.scrollRows && sheet.scrollRows < MAX_ROWS) { sheet.scrollRows = Math.min(MAX_ROWS, lastRow + 2 * rowsPerPage); grew = true; }
    if (lastCol + colsPerPage > sheet.scrollCols && sheet.scrollCols < MAX_COLS) { sheet.scrollCols = Math.min(MAX_COLS, lastCol + 2 * colsPerPage); grew = true; }
    if (grew) growth++;
  }

  /** Command (async). Scroll so the cell is fully in view, growing the scrollable extent first if it is beyond it. */
  async function reveal(r, c) {
    if (!view) return;
    let grew = false;
    if (r >= sheet.scrollRows) { sheet.scrollRows = Math.min(MAX_ROWS, r + EXTRA_ROWS); grew = true; }
    if (c >= sheet.scrollCols) { sheet.scrollCols = Math.min(MAX_COLS, c + EXTRA_COLS); grew = true; }
    if (grew) { growth++; await tick(); }
    const to = view.scrollFor(r, c);
    if (to.x !== view.sx || to.y !== view.sy) setScroll(to.x, to.y);
  }

  // ------------------------------------------------------------------ drawing

  let cfKey = "", cfEval = null;

  /** Query. The conditional-format evaluator for the sheet, rebuilt after an edit. */
  function conditional() {
    const key = `${wb.version}:${wb.active}`;
    if (key === cfKey) return cfEval;
    cfKey = key;
    cfEval = null;
    if (!sheet.cf.length) return null;
    try {
      cfEval = makeCfEvaluator(sheet.cf, {value: (r, c) => wb.value(sheet, r, c), evalFormula: (f, dr, dc) => wb.evalFormula(f, sheet, dr, dc), extent: () => wb.extent(sheet)});
    } catch (error) {
      console.error(error);
      app.notify(error.message, "error");
    }
    return cfEval;
  }

  /** Command. Draw the frame for the current state. */
  function draw() {
    if (!ctx || !view) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const edit = app.edit;
    const refs = edit && edit.sheet === wb.active ? coloredRefs(edit.text).filter(r => !r.sheet || r.sheet.toLowerCase() === sheet.name.toLowerCase()).map(r => ({range: r.range, color: r.color})) : [];
    const outside = edit && edit.sheet !== wb.active ? coloredRefs(edit.text).filter(r => r.sheet && r.sheet.toLowerCase() === sheet.name.toLowerCase()).map(r => ({range: r.range, color: r.color})) : [];
    const sel = app.selection;
    drawGrid(ctx, view, {
      wb, sheet, theme, selection: {active: sel.active, ranges: sel.ranges.map(g => ({...g}))}, refs: [...refs, ...outside], cf: conditional(),
      copyRange: app.clip && app.clip.sheet === sheet ? {sheet, range: app.clip.range} : null, march,
      fillRange: app.fillPreview, headerFont: metrics.headerFont, findCell: app.findCurrent?.sheet === wb.active ? app.findCurrent : null,
      editing: !!edit && edit.sheet === wb.active, hideHandle: !!app.selectedChart,
    });
  }

  $effect(() => { void theme; void march; void dpr; draw(); });  // reads everything draw() reads, so any change redraws

  $effect(() => {  // the marquee marches while something is copied
    if (!app.clip) return;
    const timer = setInterval(() => { march = (march + 1) % 7; }, MARCH_MS);
    return () => clearInterval(timer);
  });

  $effect(() => {  // size the canvas to the grid
    if (!canvas || !size.w) return;
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    ctx = canvas.getContext("2d");
    draw();
  });

  $effect(() => {  // a sheet switch restores the scroll position it was left at
    const s = sheet;
    void content;
    tick().then(() => { if (s === app.sheet && scroller && (s.scroll.x !== scroll.x || s.scroll.y !== scroll.y)) setScroll(s.scroll.x, s.scroll.y); });
  });

  // ------------------------------------------------------------------ the page's colours

  function retheme() { metrics = readMetrics(); theme = readGridTheme(); }

  onMount(() => {
    measure = document.createElement("canvas").getContext("2d");
    measure.letterSpacing = getComputedStyle(canvas).letterSpacing;  // the grid canvas draws with the page's letter spacing; a detached canvas would measure text about 1px per character narrower (autofit and wrap came out short)
    metrics = readMetrics();
    const resize = new ResizeObserver(() => { size = {w: scroller.clientWidth, h: scroller.clientHeight}; dpr = devicePixelRatio; });
    resize.observe(scroller);
    const attrs = new MutationObserver(retheme);  // colour family or mode changed
    attrs.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
    const refont = () => draw();  // a bundled font finished loading: cells drawn in a fallback face redraw
    document.fonts.addEventListener("loadingdone", refont);
    for (const family of ["Carlito", "Inter", "Arimo", "Tinos", "Caladea", "Lora", "Playfair Display", "Caveat", "Cousine", "JetBrains Mono"]) {
      for (const face of ["", "bold ", "italic ", "italic bold "]) document.fonts.load(`${face}16px "${family}"`);
    }
    const wheel = event => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      setZoom(app, sheet.zoom * Math.exp(-event.deltaY * WHEEL_ZOOM_RATE));
    };
    scroller.addEventListener("wheel", wheel, {passive: false});
    app.grid = {
      reveal, firstRow: () => view?.rows.indexAt(view.sy / view.z + view.frOffset) ?? 0, firstCol: () => view?.cols.indexAt(view.sx / view.z + view.fcOffset) ?? 0,
      pageRows: () => Math.max(1, Math.floor((size.h - metrics.header) / (DEFAULT_ROW_HEIGHT * sheet.zoom)) - 1),
      pageCols: () => Math.max(1, Math.floor((size.w - rowHeaderWidth) / (DEFAULT_COL_WIDTH * sheet.zoom)) - 1),
      measureCtx: () => measure, focus: () => editor?.focus(),
      cellBox: (r, c) => { const box = view.box({r1: r, c1: c, r2: r, c2: c}), origin = canvas.getBoundingClientRect(); return {x: origin.left + box.x, y: origin.top + box.y, w: box.w, h: box.h}; },  // the cell's box in window px, for tests and overlays
    };
    editor?.focus();
    return () => { resize.disconnect(); attrs.disconnect(); document.fonts.removeEventListener("loadingdone", refont); scroller.removeEventListener("wheel", wheel); app.grid = null; };
  });

  // ------------------------------------------------------------------ pointer

  const pointer = new Pointer({
    get app() { return app; }, scroller: () => scroller, view: () => view, clientSize: () => size, scrollBy: (dx, dy) => setScroll(Math.max(0, scroll.x + dx * content.rx), Math.max(0, scroll.y + dy * content.ry)),
    openFilter: (r, c) => onfilter?.(r, c, view), context: info => oncontext?.(info), measureCtx: () => measure, focusSink: () => editor?.focus(),
  });

  // ------------------------------------------------------------------ the cell editor and its neighbours

  /** Query. The box (viewport px) the cell editor covers: the active or edited cell, grown to fit what is typed. */
  const editorBox = $derived.by(() => {
    void wb.version; void growth;
    if (!view) return null;
    const e = app.edit, cell = e && e.sheet === wb.active ? {r: e.r, c: e.c} : app.selection.active;
    const m = sheet.mergeAt(cell.r, cell.c), b = view.box(m ?? {r1: cell.r, c1: cell.c, r2: cell.r, c2: cell.c});
    const style = wb.style(sheet, cell.r, cell.c), z = view.z, px = (style.size ?? DEFAULT_SIZE) * PX_PER_PT * z;
    const base = {x: b.x - 1, y: b.y - 1, w: b.w + 1, h: b.h + 1, style, px, cell};
    if (!e || e.sheet !== wb.active || !measure) return base;
    measure.font = fontString(style, z);
    const pad = Math.round(EDITOR_PAD_X * z) * 2, room = view.width - base.x - 1;
    const lines = e.text.split("\n"), widest = Math.max(...lines.map(l => measure.measureText(l).width));
    const w = Math.max(base.w, Math.min(room, Math.ceil(widest) + pad + FRAME_PX * 2 + px * 0.6));
    const wrapped = lines.flatMap(l => wrapText(l, w - pad - FRAME_PX, t => measure.measureText(t).width));
    const h = Math.max(base.h, Math.round(wrapped.length * px * EDITOR_LINE + 2 * EDITOR_PAD_Y * z));
    return {...base, w, h};
  });

  const editorStyle = $derived.by(() => {
    const b = editorBox;
    if (!b) return "display:none";
    const fill = b.style.fill, ink = b.style.color ?? autoInk(fill, theme.text), z = view.z;
    return `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;`
      + `--cell-bg:${fill ?? theme.sheetBg};--cell-ink:${ink};--cell-pad:${Math.round(EDITOR_PAD_X * z)}px;--cell-frame:${FRAME_PX}px;--cell-line:${b.px * EDITOR_LINE}px;`
      + `font:${fontString(b.style, z)};`;
  });

  const editing = $derived(!!app.edit && app.edit.sheet === wb.active);

  // The list arrow of a validation rule on the active cell, and its prompt.
  const rule = $derived.by(() => { void wb.version; const a = app.selection.active; return editing ? null : ruleAt(sheet.validations, a.r, a.c); });
  const options = $derived.by(() => {
    if (!rule || rule.type !== "list" || !listOpen) return [];
    return listOptions(rule, {rangeValues: text => wb.rangeValues(text, sheet).flat()});
  });
  const showArrow = $derived(rule?.type === "list" && rule.dropdown !== false && editorBox && editorBox.x + editorBox.w > view.rh && editorBox.x < size.w);

  /** Command (async). Choose a value from the validation list. */
  async function pick(value) {
    listOpen = false;
    const {r, c} = app.selection.active;
    await app.guard(() => app.enterValue(r, c, value));
    editor?.focus();
  }

  // ------------------------------------------------------------------ charts

  const charts = $derived((void wb.version, void growth, sheet.charts.slice()));

  /** Query. The pixel box (viewport) of a chart: from its anchor cell and offset, scaled by the zoom. */
  function chartBox(chart) {
    if (!view) return {x: 0, y: 0, w: 0, h: 0};
    const z = view.z;
    return {x: view.colX(chart.anchor.c) + (chart.anchor.dx ?? 0) * z, y: view.rowY(chart.anchor.r) + (chart.anchor.dy ?? 0) * z, w: chart.w * z, h: chart.h * z};
  }

  // ------------------------------------------------------------------ keyboard, clipboard

  /** Command. Copy and cut go through the page's own events, so they work on plain http too. */
  function oncopy(event, cut) {
    if (app.edit) return;
    app.guard(() => copySelection(app, cut, event));
  }

  /** Command. Paste: from the event's clipboard data. */
  function onpaste(event) {
    if (app.edit) return;
    event.preventDefault();
    const data = {text: event.clipboardData.getData("text/plain"), html: event.clipboardData.getData("text/html")};
    const mode = app.pasteValuesNext ? "values" : "all";
    app.pasteValuesNext = false;
    app.guard(() => pasteInto(app, mode, data));
  }

  const onkey = event => idleKey(app, event);
  const layerBox = $derived(view ? {left: view.rh, top: view.ch, width: size.w - view.rh, height: size.h - view.ch} : {left: 0, top: 0, width: 0, height: 0});
</script>

<div class="grid" role="application" aria-label="Spreadsheet grid">
  <canvas bind:this={canvas} style:width="{size.w}px" style:height="{size.h}px"></canvas>
  <!-- svelte-ignore a11y_no_static_element_interactions (the pointer drives selection; the keyboard goes through the editor input) -->
  <div class="scroller" bind:this={scroller} onscroll={onScroll} onmousedown={e => e.preventDefault()} onpointerdown={e => pointer.down(e)} onpointermove={e => pointer.move(e)} onpointerup={e => pointer.up(e)}
    onpointercancel={e => pointer.up(e)} ondblclick={e => pointer.dblclick(e)} oncontextmenu={e => e.preventDefault()}>
    <div class="spacer" bind:this={spacer} style:width="{content.w}px" style:height="{content.h}px"></div>
  </div>

  <div class="layer" style:left="{layerBox.left}px" style:top="{layerBox.top}px" style:width="{layerBox.width}px" style:height="{layerBox.height}px">
    {#each charts as chart (chart.id)}
      {@const box = chartBox(chart)}
      <ChartFrame {app} {chart} box={{x: box.x - layerBox.left, y: box.y - layerBox.top, w: box.w, h: box.h}} {theme} {view} scrollBy={(dx, dy) => scroller.scrollBy(dx, dy)} />
    {/each}
    {#if app.guide}
      <div class={["guide", app.guide.x !== undefined ? "vertical" : "horizontal"]} style:left={app.guide.x !== undefined ? `${app.guide.x - layerBox.left}px` : undefined} style:top={app.guide.y !== undefined ? `${app.guide.y - layerBox.top}px` : undefined}></div>
    {/if}
  </div>

  <!-- svelte-ignore a11y_no_static_element_interactions (copy, cut and paste arrive from the input inside) -->
  <div class={["editor", {live: editing}]} style={editorStyle} oncopy={e => oncopy(e, false)} oncut={e => oncopy(e, true)} onpaste={onpaste} oncompositionstart={() => compositionStart(app)}>
    <FormulaInput {app} variant="cell" onidlekey={onkey} oncommit={() => editor?.focus()} ariaLabel="Cell" bind:this={editor} />
  </div>

  {#if showArrow && !app.edit}
    {@const b = editorBox}
    <button class="list-arrow" type="button" aria-label="Choose from list" aria-expanded={listOpen} style:left="{b.x + b.w - 1 - Math.min(b.h - 2, 20)}px" style:top="{b.y + 1}px" style:width="{Math.min(b.h - 2, 20)}px" style:height="{b.h - 2}px"
      onpointerdown={e => { e.preventDefault(); listOpen = !listOpen; }}><iconify-icon icon="mdi:menu-down"></iconify-icon></button>
    {#if listOpen}
      <div class="list" role="listbox" aria-label="Choices" style:left="{b.x}px" style:top="{b.y + b.h - 1}px" style:min-width="{b.w}px">
        {#each options as option (option)}
          <!-- svelte-ignore a11y_click_events_have_key_events (a pointer-only popup: the keyboard types the value into the cell) -->
          <div class="option" role="option" tabindex="-1" aria-selected={wb.display(sheet, app.selection.active.r, app.selection.active.c).text === option} onpointerdown={e => { e.preventDefault(); pick(option); }}>{option}</div>
        {/each}
        {#if !options.length}<div class="option empty">No choices</div>{/if}
      </div>
    {/if}
  {/if}
  {#if rule?.prompt && !app.edit}
    {@const b = editorBox}
    <div class="prompt" role="status" style:left="{b.x}px" style:top="{b.y + b.h + 3}px">{rule.prompt}</div>
  {/if}
</div>

<style>
  .grid { position: relative; flex: 1; min-height: var(--zero); overflow: hidden; background: var(--panel); }
  canvas { position: absolute; left: var(--zero); top: var(--zero); display: block; }
  .scroller { position: absolute; inset: var(--zero); overflow: scroll; touch-action: pan-x pan-y; scrollbar-color: var(--strong-line) var(--background); }
  .spacer { pointer-events: none; }
  .layer { position: absolute; overflow: hidden; pointer-events: none; }  /* charts clip at the headers */
  .guide { position: absolute; background: var(--accent); pointer-events: none; z-index: var(--sticky-layer); }
  .guide.vertical { top: var(--zero); bottom: var(--zero); width: var(--line-width); }
  .guide.horizontal { left: var(--zero); right: var(--zero); height: var(--line-width); }
  .editor { position: absolute; pointer-events: none; }
  .editor.live { pointer-events: auto; z-index: var(--sticky-layer); }
  .list-arrow { position: absolute; display: grid; place-items: center; padding: var(--zero); border: var(--line-width) solid var(--strong-line); background: var(--panel); color: var(--text); cursor: pointer; }
  .list-arrow:hover { background: var(--hover); }
  .list { position: absolute; z-index: var(--overlay-z-index); max-height: calc(var(--list-rows) * var(--toolbar-height) / 2); overflow: auto; background: var(--raised); border: var(--line-width) solid var(--strong-line); font-size: var(--font-size-normal); }
  .option { height: calc(var(--toolbar-height) / 2); display: flex; align-items: center; padding: var(--zero) var(--text-inset); white-space: nowrap; cursor: pointer; }
  .option:hover { background: var(--accent); color: var(--accent-contrast); }
  .option.empty { color: var(--muted); cursor: default; }
  .option.empty:hover { background: none; color: var(--muted); }
  .prompt { position: absolute; z-index: var(--sticky-layer); max-width: calc(8 * var(--toolbar-height)); padding: var(--space-small) var(--text-inset); background: var(--raised); border: var(--line-width) solid var(--strong-line); font-size: var(--font-size-small); pointer-events: none; }
  .grid { --list-rows: 8; }
</style>
