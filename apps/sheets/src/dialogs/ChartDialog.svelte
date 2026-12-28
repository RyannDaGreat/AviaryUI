<!--
  ChartDialog: insert or edit a chart. Type tiles, then the settings as framed bars (data range, series in, title, legend,
  stacked/smooth) beside a live preview. Works on a copy of `spec`; onapply gets the edited copy.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {fromAction} from "svelte/attachments";
  import {squares} from "../aviary/bar/squares.js";
  import ChartView from "../charts/ChartView.svelte";
  import {chartData, chartOptionsFor} from "../charts/chart-data.js";

  const TYPES = [
    {value: "column", label: "Column", icon: "mdi:chart-bar"},
    {value: "bar", label: "Bar", icon: "mdi:chart-bar", turned: true},  // the column icon turned on its side: mdi has no horizontal bar chart
    {value: "line", label: "Line", icon: "mdi:chart-line"},
    {value: "area", label: "Area", icon: "mdi:chart-areaspline"},
    {value: "pie", label: "Pie", icon: "mdi:chart-pie"},
    {value: "doughnut", label: "Doughnut", icon: "mdi:chart-donut"},
    {value: "scatter", label: "Scatter", icon: "mdi:chart-scatter-plot"},
  ];
  const FOOTER_SQUARES = {min: 2};  // footer buttons at least two squares, as the kit Modal's Cancel
  const LEGENDS = [{value: "bottom", label: "Bottom"}, {value: "top", label: "Top"}, {value: "right", label: "Right"}, {value: "none", label: "None"}];

  /**
   * spec: the chart to edit, or a new default the app built from the selection. getGrid(rangeText) -> cell values of the
   * range (rows of numbers, strings, booleans, null, {error}) or {error: message}. theme: ChartView's theme.
   * onapply(spec): the edited chart. ondelete(): present when editing an existing chart; shows Delete.
   */
  let {spec, getGrid, theme, onapply, ondelete = undefined} = $props();

  let modal;
  let draft = $state({type: "column", range: ""});

  const grid = $derived(getGrid(draft.range));
  const gridError = $derived(Array.isArray(grid) ? "" : grid.error);
  const data = $derived(gridError ? null : chartData(draft, grid));
  const applicable = $derived(chartOptionsFor(draft.type));
  const seriesIn = $derived(draft.seriesIn ?? "columns");
  const toggles = $derived({stacked: !!draft.stacked && applicable.stacked, smooth: !!draft.smooth && applicable.smooth});  // on, as drawn: a type that cannot stack shows Stacked off
  const hint = $derived(gridError || (data.series.length ? `${count(data.series.length, "series", "series")} · ${count(data.labels.length, "point", "points")}` : "No numbers in this range"));

  /**
   * Pure function. A count with its noun.
   *
   * @param {number} n
   * @param {string} one
   * @param {string} many
   * @returns {string}
   *
   * @example count(1, "point", "points") // "1 point"
   * @example count(12, "point", "points") // "12 points"
   */
  function count(n, one, many) { return `${n} ${n === 1 ? one : many}`; }

  /** Command. Shows the dialog on a fresh copy of `spec`. */
  export function open() {
    draft = structuredClone($state.snapshot(spec));
    modal.open();
  }

  /** Command. Hands the edited chart to onapply and closes. untested */
  function apply() {
    if (gridError) return;
    onapply($state.snapshot(draft));
    modal.close();
  }

  /** Command. Deletes the chart through ondelete and closes. untested */
  function remove() {
    ondelete();
    modal.close();
  }

  /** Command. Enter in a text field applies, as the main action. untested */
  function enterApplies(event) {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) { event.preventDefault(); apply(); }
  }
</script>

<div class="chart-dialog">
  <Modal bind:this={modal} title={ondelete ? "Edit chart" : "Insert chart"} class="fit">
    <!-- svelte-ignore a11y_no_static_element_interactions (Enter from the text fields inside; the fields are the interactive elements.) -->
    <div class="layout" onkeydown={enterApplies}>
      <div class="settings">
        <div class="tiles" role="radiogroup" aria-label="Chart type">
          {#each TYPES as t (t.value)}
            <button class={["tile theme-control", {selected: draft.type === t.value}]} type="button" role="radio" aria-checked={draft.type === t.value}
              onclick={() => draft.type = t.value}><iconify-icon icon={t.icon} class={{turned: t.turned}}></iconify-icon><span>{t.label}</span></button>
          {/each}
        </div>
        <div class="bars">
          <div class="theme-toolbar framed">
            <span class="bar-label joined-control sq-3">Data</span>
            <label class="bar-field range"><input aria-label="Data range" spellcheck="false" autocomplete="off" bind:value={draft.range} /></label>
          </div>
          <div class="theme-toolbar framed">
            <span class="bar-label joined-control sq-3">Series in</span>
            {#each [["columns", "Columns"], ["rows", "Rows"]] as [value, label] (value)}
              <button class={["theme-control sq-3", {active: seriesIn === value}]} type="button" aria-pressed={seriesIn === value} onclick={() => draft.seriesIn = value}>{label}</button>
            {/each}
          </div>
          <div class="theme-toolbar framed">
            <span class="bar-label joined-control sq-3">Title</span>
            <label class="bar-field"><input aria-label="Chart title" autocomplete="off" bind:value={draft.title} /></label>
          </div>
          <div class="theme-toolbar framed">
            <span class="bar-label joined-control sq-3">Legend</span>
            <div class="bar-slot sq-6"><Dropdown items={LEGENDS} value={draft.legend ?? "bottom"} ariaLabel="Legend position" onchange={value => draft.legend = value} /></div>
          </div>
          <div class="theme-toolbar framed">
            <span class="bar-label joined-control sq-3">Options</span>
            {#each [["stacked", "Stacked"], ["smooth", "Smooth"]] as [key, label] (key)}
              <button class={["theme-control sq-3", {active: toggles[key]}]} type="button" aria-pressed={toggles[key]} disabled={!applicable[key]} onclick={() => draft[key] = !draft[key]}>
                <iconify-icon icon={toggles[key] ? "mdi:checkbox-marked" : "mdi:checkbox-blank-outline"}></iconify-icon>{label}</button>
            {/each}
          </div>
        </div>
        <p class={["hint", {error: gridError}]} role="status">{hint}</p>
      </div>
      <div class="preview" aria-label="Preview">
        {#if data}<ChartView spec={draft} {data} {theme} />{/if}
      </div>
    </div>
    {#snippet start()}
      {#if ondelete}<button class="theme-control" type="button" {@attach fromAction(squares, () => FOOTER_SQUARES)} onclick={remove}>Delete</button>{/if}
    {/snippet}
    {#snippet actions()}
      <button class="theme-control primary" type="button" {@attach fromAction(squares, () => FOOTER_SQUARES)} disabled={!!gridError} onclick={apply}>{ondelete ? "Apply" : "Insert"}</button>
    {/snippet}
  </Modal>
</div>

<style>
  .chart-dialog {
    display: contents;  /* only carries the dialog's tokens; the dialog inherits them */
    --modal-width: calc(var(--chart-settings-width) + var(--chart-gap) + var(--chart-preview-width) + 2 * var(--space-large) + 2 * var(--line-width));  /* the shared Modal's cap: this form is wider than one column of fields */
    --chart-tile: calc(2 * var(--toolbar-step) + var(--line-width));  /* a type tile: two squares each way */
    --chart-settings-width: calc(9 * var(--toolbar-step) + var(--line-width));  /* a 3-square label and a 6-square control */
    --chart-gap: calc((var(--toolbar-step) - 3 * var(--line-width)) / 3);  /* four tiles and three gaps span the same nine squares as the bars below */
    --chart-preview-width: calc(12 * var(--toolbar-step) + var(--line-width));
    --chart-turn: rotate(90deg) scaleX(-1);  /* column icon to bar icon: bars grow right from the left axis */
  }
  .layout { display: flex; gap: var(--chart-gap); }
  .settings { display: flex; flex-direction: column; gap: var(--chart-gap); width: var(--chart-settings-width); flex: none; }
  .tiles { display: grid; grid-template-columns: repeat(4, var(--chart-tile)); grid-auto-rows: var(--chart-tile); gap: var(--chart-gap); }
  .tile { flex-direction: column; justify-content: center; gap: var(--space-small); padding: var(--zero); border: var(--line-width) solid var(--line); }
  .tile iconify-icon { margin-block: var(--space-small); }  /* the button scale enlarges the glyph past its box: room above and below */
  .tile iconify-icon.turned { transform: scale(var(--button-icon-scale)) var(--chart-turn); }
  .tile:is(:hover, :focus) { border-color: var(--strong-line); outline: none; }
  .tile.selected { border-color: var(--accent); color: var(--accent); }
  .bars { display: flex; flex-direction: column; }
  .range input { font-family: var(--font-code); }  /* a cell reference: code face, as the formula bar */
  .hint { margin: var(--zero); min-height: var(--row-height); display: flex; align-items: center; color: var(--muted); font-size: var(--font-size-small); }  /* space kept for the hint, so the dialog never jumps while typing */
  .hint.error { color: var(--color-error); }
  .preview { position: relative; width: var(--chart-preview-width); flex: none; border: var(--line-width) solid var(--line); background: var(--panel); }
</style>
