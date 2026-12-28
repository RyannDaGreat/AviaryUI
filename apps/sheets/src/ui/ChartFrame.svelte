<!--
  ChartFrame: one chart floating over the grid at its anchor cell. Click selects it (a frame and handles show), drag moves
  it, the handles resize it, double-click edits it; Delete removes it. Moves and resizes save as one undo step.
-->
<script>
  import ChartView from "../charts/ChartView.svelte";
  import {chartData} from "../charts/chart-data.js";
  import {saveChart} from "../commands/charts.js";

  const MIN_SIZE = 24;  // px at 100%: two resize handles (0.72rem, about 11.5 px) side by side; smaller, the corner and edge handles overlap and a side can no longer be grabbed
  const HANDLES = [["nw", -1, -1], ["n", 0, -1], ["ne", 1, -1], ["e", 1, 0], ["se", 1, 1], ["s", 0, 1], ["sw", -1, 1], ["w", -1, 0]];  // name, x side, y side

  /** app: the Controller. chart: the Chart spec. box: its pixel box inside the layer. theme: grid theme. view: the grid's View (for cell lookups). scrollBy(dx, dy): forwards wheel scrolling. */
  let {app, chart, box, theme, view, scrollBy} = $props();

  let drag = $state(null);  // {kind: "move"|"size", side: [sx, sy], start: {x, y}, rect: {x, y, w, h}}
  const selected = $derived(app.selectedChart === chart.id);
  const rect = $derived(drag ? drag.rect : box);
  const grid = $derived((void app.wb.version, app.wb.rangeValues(chart.range)));
  const data = $derived(Array.isArray(grid) ? chartData(chart, grid) : null);
  const font = $derived((void theme, getComputedStyle(document.documentElement).getPropertyValue("--font-interface")));
  const chartTheme = $derived({mode: theme.mode, text: theme.text, muted: theme.muted, line: theme.line, panel: theme.sheetBg, font});

  /** Command. Begin a move or a resize; pointer capture keeps the events on the frame. */
  function down(event, kind, side = [0, 0]) {
    if (event.button !== 0) return;
    event.stopPropagation();
    app.selectedChart = chart.id;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag = {kind, side, start: {x: event.clientX, y: event.clientY}, rect: {...box}, from: {...box}};
    app.grid?.focus();
  }

  /** Command. Follow the pointer. */
  function move(event) {
    if (!drag) return;
    const dx = event.clientX - drag.start.x, dy = event.clientY - drag.start.y, f = drag.from, [sx, sy] = drag.side;
    if (drag.kind === "move") { drag.rect = {...f, x: f.x + dx, y: f.y + dy}; return; }
    const w = Math.max(MIN_SIZE * view.z, f.w + sx * dx), h = Math.max(MIN_SIZE * view.z, f.h + sy * dy);
    drag.rect = {x: sx < 0 ? f.x + f.w - w : f.x, y: sy < 0 ? f.y + f.h - h : f.y, w, h};
  }

  /** Command. Save the new place and size: the anchor is the cell under the frame's top-left corner. */
  function up(event) {
    if (!drag) return;
    const r = drag.rect, moved = r.x !== box.x || r.y !== box.y || r.w !== box.w || r.h !== box.h;
    event.currentTarget.releasePointerCapture(event.pointerId);
    drag = null;
    if (!moved) return;
    const at = view.hit(r.x + view.rh, r.y + view.ch), cellBox = view.box({r1: at.r, c1: at.c, r2: at.r, c2: at.c});
    saveChart(app, {...chart, w: Math.round(r.w / view.z), h: Math.round(r.h / view.z), anchor: {r: at.r, c: at.c, dx: Math.round((r.x + view.rh - cellBox.x) / view.z), dy: Math.round((r.y + view.ch - cellBox.y) / view.z)}});
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (a drag surface; its keys are the grid's: Delete removes the chart) -->
<div class={["frame", {selected}]} style:left="{rect.x}px" style:top="{rect.y}px" style:width="{rect.w}px" style:height="{rect.h}px"
  onmousedown={e => e.preventDefault()} onpointerdown={e => down(e, "move")} onpointermove={move} onpointerup={up} onpointercancel={up} ondblclick={() => app.openDialog("chart", {id: chart.id})}
  onwheel={e => scrollBy(e.deltaX, e.deltaY)} oncontextmenu={e => { e.preventDefault(); app.selectedChart = chart.id; app.openDialog("chart", {id: chart.id}); }}>
  {#if data}
    <ChartView spec={chart} {data} theme={chartTheme} />
  {:else}
    <p class="error" role="alert">{grid.error}</p>
  {/if}
  <div class="shield"></div>
  {#if selected}
    {#each HANDLES as [name, sx, sy] (name)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class={["handle", name]} style:left="{(sx + 1) * 50}%" style:top="{(sy + 1) * 50}%" onpointerdown={e => down(e, "size", [sx, sy])} onpointermove={move} onpointerup={up} onpointercancel={up}></div>
    {/each}
  {/if}
</div>

<style>
  .frame { position: absolute; pointer-events: auto; background: var(--chart-bg, var(--panel)); border: var(--line-width) solid var(--strong-line); cursor: move; box-sizing: border-box; }
  .frame.selected { border-color: var(--accent); z-index: var(--sticky-layer); }
  .shield { position: absolute; inset: var(--zero); }  /* chart tooltips and hover would eat the drag; the frame is a card, interaction is through the dialog */
  .error { margin: var(--space-large); color: var(--muted); }
  .handle { position: absolute; width: var(--space-medium); height: var(--space-medium); transform: translate(-50%, -50%); background: var(--panel); border: var(--line-width) solid var(--accent); }
  .handle.nw, .handle.se { cursor: nwse-resize; }
  .handle.ne, .handle.sw { cursor: nesw-resize; }
  .handle.n, .handle.s { cursor: ns-resize; }
  .handle.e, .handle.w { cursor: ew-resize; }
</style>
