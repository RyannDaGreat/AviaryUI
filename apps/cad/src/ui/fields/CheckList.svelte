<!--
  CheckList: a labelled list of toggle rows (e.g. which features a pattern repeats). Each row is a full-width button
  with a check box icon; rows are list-row high and share one-line seams.
-->
<script>
  let {label, items, selected, ontoggle, empty = "Nothing to choose"} = $props();  // items: [{value, label, icon?}]
</script>

<div class="checklist" role="group" aria-label={label}>
  <div class="theme-toolbar framed field-row"><span class="bar-label">{label}</span></div>
  {#each items as item (item.value)}
    <button class="check-row" type="button" aria-pressed={selected.includes(item.value)} onclick={() => ontoggle(item.value)}>
      <iconify-icon icon={selected.includes(item.value) ? "mdi:checkbox-marked" : "mdi:checkbox-blank-outline"}></iconify-icon>
      {#if item.icon}<iconify-icon class="kind" icon={item.icon}></iconify-icon>{/if}
      <span>{item.label}</span>
    </button>
  {:else}
    <p class="empty">{empty}</p>
  {/each}
</div>

<style>
  .checklist { display: flex; flex-direction: column; }
  .check-row { display: flex; align-items: center; gap: var(--space-small); height: var(--row-height); padding: var(--zero) var(--text-inset); margin-top: calc(-1 * var(--line-width)); border: var(--line-width) solid var(--line); background: var(--panel); color: var(--text); cursor: pointer; text-align: left; }
  .check-row:hover { background: var(--hover); position: relative; border-color: var(--strong-line); }
  .check-row[aria-pressed="true"] > iconify-icon:first-child { color: var(--accent); }
  .check-row iconify-icon { transform: none; }
  .kind { color: var(--muted); }
  .empty { margin: var(--zero); padding: var(--space-small) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
</style>
