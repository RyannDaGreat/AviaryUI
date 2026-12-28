<!--
  Sort dialog: sort the table around the active cell (or the selected range) by several columns, most significant first.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {fromAction} from "svelte/attachments";
  import {squares} from "../aviary/bar/squares.js";
  import {colName, rangeName} from "../lib/addr.js";
  import {dataRegion, hasHeaderRow, sortData} from "../commands/data.js";

  const ORDERS = [{value: false, label: "A to Z"}, {value: true, label: "Z to A"}];

  let {app} = $props();
  let modal;
  let region = $state({r1: 0, c1: 0, r2: 0, c2: 0});
  let header = $state(false);
  let keys = $state([]);  // [{col: absolute column, desc}]

  const columns = $derived.by(() => {
    void app.wb.version;
    return Array.from({length: region.c2 - region.c1 + 1}, (_, i) => {
      const c = region.c1 + i, text = header ? app.wb.display(app.sheet, region.r1, c).text : "";
      return {value: c, label: text ? `${text} (${colName(c)})` : `Column ${colName(c)}`};
    });
  });

  /** Command. Open on the data region around the active cell, sorted by the active column. */
  export function open() {
    region = dataRegion(app);
    header = hasHeaderRow(app, region);
    keys = [{col: Math.min(Math.max(app.selection.active.c, region.c1), region.c2), desc: false}];
    modal.open();
  }

  /** Command. Sort by the keys and close. */
  function apply() {
    app.guard(() => sortData(app, $state.snapshot(keys), header));
    modal.close();
  }

  /** Command. Add a level: the first column no level uses yet, else the first. */
  function add() {
    const free = columns.find(column => !keys.some(key => key.col === column.value));
    keys.push({col: (free ?? columns[0]).value, desc: false});
  }
</script>

<Modal bind:this={modal} title="Sort" class="fit" onclose={() => app.grid?.focus()}>
  <div class="sort-dialog">
    <div class="theme-toolbar framed">
      <span class="bar-label joined-control sq-3">Range</span>
      <span class="bar-readout joined-control bar-fill range">{rangeName(region)}</span>
      <button class="theme-control" type="button" aria-pressed={header} {@attach fromAction(squares, () => ({min: 5}))} onclick={() => header = !header}>
        <iconify-icon icon={header ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon>Header row
      </button>
    </div>
    {#each keys as key, i (i)}
      <div class="theme-toolbar framed">
        <span class="bar-label joined-control sq-3">{i ? "Then by" : "Sort by"}</span>
        <div class="bar-slot sq-5"><Dropdown items={columns} value={key.col} ariaLabel={`Column ${i + 1}`} onchange={value => key.col = value} /></div>
        <div class="bar-slot sq-3"><Dropdown items={ORDERS} value={key.desc} ariaLabel={`Order ${i + 1}`} onchange={value => key.desc = value} /></div>
        <button class="icon-button theme-control" type="button" aria-label="Remove level" disabled={keys.length < 2} onclick={() => keys.splice(i, 1)}><iconify-icon icon="mdi:close"></iconify-icon></button>
      </div>
    {/each}
  </div>
  {#snippet actions()}
    <button class="theme-control" type="button" {@attach fromAction(squares, () => ({min: 3}))} onclick={add}><iconify-icon icon="mdi:plus"></iconify-icon>Add level</button>
    <button class="theme-control primary" type="button" {@attach fromAction(squares, () => ({min: 2}))} onclick={apply}>Sort</button>
  {/snippet}
</Modal>

<style>
  .sort-dialog { display: flex; flex-direction: column; width: calc(12 * var(--toolbar-step) + var(--line-width)); max-width: var(--full); }  /* every row is twelve squares */
  .range { justify-content: flex-start; color: var(--text); }
  .sort-dialog .theme-toolbar + .theme-toolbar { margin-top: calc(-1 * var(--line-width)); }
</style>
