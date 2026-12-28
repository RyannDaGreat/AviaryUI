<!--
  TableView: every value of the forecast, hourly (336 rows) or daily (14 rows), in the user's units: the same columns
  the CSV export writes. The header and the first column stay in view while it scrolls. Clicking an hourly row holds the
  chart cursor there (the sky above shows that hour); the row of "now" is marked.
  Props: model, units, cursor ($bindable naive ms or null), block ($bindable "hourly" | "daily").
-->
<script>
  import {HOURLY_COLUMNS, DAILY_COLUMNS, columnHeader, cellText} from "../lib/columns.js";

  let {model, units, cursor = $bindable(null), block = $bindable("hourly")} = $props();

  const BLOCKS = [{id: "hourly", label: "Hourly"}, {id: "daily", label: "Daily"}];
  const columns = $derived(block === "hourly" ? HOURLY_COLUMNS : DAILY_COLUMNS);
  const data = $derived(model[block]);
  const rows = $derived(data.time.map((time, index) => ({time, index})));
  const nowRow = $derived(block === "hourly" ? model.hourly.time.findLast(time => time <= model.now) : null);

  /** Command. Clicking an hourly row holds the cursor on it; clicking the held row lets it go. */
  function pick(time) {
    if (block !== "hourly") return;
    cursor = cursor === time ? null : time;
  }
</script>

<div class="table-view">
  <div class="theme-toolbar framed" aria-label="Table">
    {#each BLOCKS as option (option.id)}
      <button class="theme-control theme-tab sq-3" class:active={block === option.id} type="button" aria-pressed={block === option.id} onclick={() => block = option.id}>{option.label}</button>
    {/each}
    <span class="bar-text">{rows.length} rows · {columns.length} columns</span>
  </div>
  <div class="scroller">
    <table>
      <thead><tr>{#each columns as column (column.key)}<th scope="col">{columnHeader(column, units)}</th>{/each}</tr></thead>
      <tbody>
        {#each rows as row (row.time)}
          <tr class:now={row.time === nowRow} class:held={block === "hourly" && row.time === cursor} onclick={() => pick(row.time)}>
            {#each columns as column (column.key)}<td class:first={column.key === "time"}>{cellText(column, data[column.key][row.index], units)}</td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>

<style>
  .table-view { display: flex; flex-direction: column; height: var(--full); background: var(--panel); color: var(--text); }
  .scroller { flex: 1; min-height: var(--zero); overflow: auto; margin-top: calc(-1 * var(--line-width)); }
  table { border-collapse: separate; border-spacing: var(--zero); font-size: var(--font-size-small); font-variant-numeric: tabular-nums; letter-spacing: normal; }
  th, td { height: var(--row-height); padding: var(--zero) var(--space-medium); white-space: nowrap; text-align: right; border-bottom: var(--line-width) solid var(--line); background: var(--panel); }
  th { position: sticky; top: var(--zero); z-index: 2; color: var(--muted); font-family: var(--font-label); letter-spacing: var(--letter-spacing); text-transform: uppercase; font-weight: normal; }
  td.first, th:first-child { position: sticky; left: var(--zero); z-index: 1; text-align: left; border-right: var(--line-width) solid var(--line); }
  th:first-child { z-index: 3; }
  tbody tr:hover td { background: var(--hover); }
  tr.now td { color: var(--accent); }
  tr.held td { background: var(--selection); }
  tbody tr { cursor: pointer; }
</style>
