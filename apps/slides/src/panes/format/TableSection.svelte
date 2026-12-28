<!--
  TableSection — the Format pane's table settings: style preset gallery, header row / banded rows / first column,
  accent, line and cell colours, and the row, column and cell commands (insert above/below/left/right, delete,
  distribute, merge, split). Row, column and cell commands act on the caret's cell or the selected block (click a cell
  of the table; drag or Shift+click for a block); with none, rows and columns go at the end and fills go to every cell.
-->
<script>
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import ColorPicker from "../../components/ui/ColorPicker.svelte";
  import {app} from "../../lib/state/app.svelte.js";
  import {TABLE_STYLES, tableStyleOf} from "../../elements/table-model.js";
  import TableStylePreview from "../../elements/TableStylePreview.svelte";
  import {tableEdit, insertRowAt, insertColAt, deleteRows, deleteCols, deleteTable, mergeSelection, splitSelection, canMerge, canSplit,
    setCellFill, setTableStyle, distribute, targetRange} from "../../elements/table-edit.svelte.js";

  let {element} = $props();
  let styleOpen = $state(false);
  const style = $derived({accent: "accent1", border: "muted/40", ...element.style});
  const preset = $derived(tableStyleOf(style));
  const range = $derived(tableEdit.id === element.id ? targetRange(element) : null);
  const cellFill = $derived(range ? element.rows[range.r0].cells[range.c0].fill : null);
  const OPTIONS = [
    {key: "header", label: "Header row", icon: "mdi:page-layout-header"},
    {key: "banded", label: "Banded rows", icon: "mdi:view-sequential"},
    {key: "firstCol", label: "First column", icon: "mdi:page-layout-sidebar-left"},
  ];
</script>

<div class="theme-toolbar pane-title"><span class="bar-label">Table</span></div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Style</span>
  <div class="bar-slot fill">
    <Dropdown items={[]} action bind:open={styleOpen} ariaLabel="Table style">
      {#snippet trigger()}<span class="dd-trigger-label">{preset.name}</span><iconify-icon class="caret" icon="mdi:chevron-down"></iconify-icon>{/snippet}
      {#snippet header()}
        <div class="styles">
          {#each TABLE_STYLES as s}
            <button type="button" class="style-tile" class:on={s.id === preset.id} title={s.name} aria-label="{s.name} table style" aria-pressed={s.id === preset.id}
              onclick={() => { styleOpen = false; setTableStyle("Table style", "preset", s.id); }}>
              <TableStylePreview style={{...style, preset: s.id}} theme={app.deck.theme} />
            </button>
          {/each}
        </div>
      {/snippet}
    </Dropdown>
  </div>
</div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Options</span>
  {#each OPTIONS as o}
    <button class="icon-button theme-control" class:active={Boolean(style[o.key])} type="button" aria-label={o.label} aria-pressed={Boolean(style[o.key])}
      onclick={() => setTableStyle(o.label, o.key, !style[o.key])}><iconify-icon icon={o.icon}></iconify-icon></button>
  {/each}
</div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Colours</span>
  <div class="bar-slot sq-1"><ColorPicker value={style.accent} icon="mdi:palette" label="Accent" alignRight onchange={c => setTableStyle("Table accent", "accent", c ?? "accent1")} /></div>
  <div class="bar-slot sq-1"><ColorPicker value={style.border} icon="mdi:border-all" label="Lines" alignRight onchange={c => setTableStyle("Table lines", "border", c ?? "muted/40")} /></div>
  <div class="bar-slot sq-1"><ColorPicker value={cellFill?.type === "solid" ? cellFill.color : null} icon="mdi:format-color-fill" label={range ? "Cell fill" : "Fill all cells"} allowNone alignRight
    onchange={c => setCellFill(c ? {type: "solid", color: c} : null)} /></div>
</div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Rows</span>
  <button class="icon-button theme-control" type="button" aria-label="Insert row above" onclick={() => insertRowAt("above")}><iconify-icon icon="mdi:table-row-plus-before"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Insert row below" onclick={() => insertRowAt("below")}><iconify-icon icon="mdi:table-row-plus-after"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete rows" disabled={!range} onclick={deleteRows}><iconify-icon icon="mdi:table-row-remove"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Distribute rows" onclick={() => distribute("rows")}><iconify-icon icon="mdi:table-row-height"></iconify-icon></button>
</div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Columns</span>
  <button class="icon-button theme-control" type="button" aria-label="Insert column left" onclick={() => insertColAt("left")}><iconify-icon icon="mdi:table-column-plus-before"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Insert column right" onclick={() => insertColAt("right")}><iconify-icon icon="mdi:table-column-plus-after"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete columns" disabled={!range} onclick={deleteCols}><iconify-icon icon="mdi:table-column-remove"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Distribute columns" onclick={() => distribute("cols")}><iconify-icon icon="mdi:table-column-width"></iconify-icon></button>
</div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Cells</span>
  <button class="icon-button theme-control" type="button" aria-label="Merge cells" disabled={!canMerge()} onclick={mergeSelection}><iconify-icon icon="mdi:table-merge-cells"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Split cell" disabled={!canSplit()} onclick={splitSelection}><iconify-icon icon="mdi:table-split-cell"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete table" onclick={deleteTable}><iconify-icon icon="mdi:table-remove"></iconify-icon></button>
</div>
<div class="theme-toolbar">
  <span class="bar-text">{range ? (range.r0 === range.r1 && range.c0 === range.c1 ? `Row ${range.r0 + 1}, column ${range.c0 + 1}` : `Rows ${range.r0 + 1}–${range.r1 + 1}, columns ${range.c0 + 1}–${range.c1 + 1}`) : "Click a cell to choose where rows go"}</span>
</div>

<style>
  .fill { flex: 1; min-width: var(--zero); }
  .caret { margin-left: auto; color: var(--muted); }
  .styles { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-small); }
  .style-tile { padding: var(--space-small); min-height: var(--zero); border: var(--line-width) solid var(--line); background: var(--raised); cursor: pointer; }
  .style-tile:hover { border-color: var(--strong-line); background: var(--hover); }
  .style-tile.on { border-color: var(--accent); box-shadow: inset 0 0 0 var(--line-width) var(--accent); }
</style>
