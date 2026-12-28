<!--
  ExprList — the scrolling list of rows (expressions, tables, notes, folders). Owns row focus (arrows move between rows),
  drag-to-reorder through the grip of each row, and folding of folders.
-->
<script>
  import {tick as nextTick} from "svelte";
  import {graph} from "../state/doc.svelte.js";
  import ExprRow from "./ExprRow.svelte";
  import TableRow from "./TableRow.svelte";
  import NoteRow from "./NoteRow.svelte";
  import FolderRow from "./FolderRow.svelte";

  let {analysis, tick, onstyle, onaddslider, onremove, onadd} = $props();
  let rows = $state({});  // item id -> row component (for focus)
  let elements = $state({});  // item id -> the row's wrapper element (for reordering)
  let preview = $state(null);  // item ids in the order shown while a row is being dragged

  const folders = $derived(new Map(graph.doc.items.filter(i => i.type === "folder").map(i => [i.id, i])));
  const ordered = $derived(preview ? preview.map(id => graph.item(id)).filter(Boolean) : graph.doc.items);
  const shown = $derived(ordered.filter(item => !(item.folder && folders.get(item.folder)?.collapsed)));
  const memberCounts = $derived.by(() => {
    const counts = new Map();
    for (const item of graph.doc.items) if (item.folder) counts.set(item.folder, (counts.get(item.folder) ?? 0) + 1);
    return counts;
  });

  /** Command. Focuses a row's field after the DOM catches up (a row just added). */
  export async function focusRow(id, atStart = false) {
    await nextTick();
    rows[id]?.focus?.(atStart);
    elements[id]?.scrollIntoView({block: "nearest"});
  }

  /** Command. Inserts LaTeX at the caret of the selected expression row. */
  export function insertIntoSelected(latex) {
    rows[graph.selectedId]?.insert?.(latex);
  }

  /** Command. Moves focus to the previous or next expression row (arrow keys at a field's edge). */
  function move(id, direction) {
    const exprs = shown.filter(item => item.type === "expr");
    const at = exprs.findIndex(item => item.id === id) + (direction === "upward" ? -1 : 1);
    if (exprs[at]) focusRow(exprs[at].id, direction === "upward");
  }

  /**
   * Query. The reorder options of one row's grip: live preview while dragging, one undo step when dropped.
   *
   * @param {object} item
   * @returns {object}
   */
  function grip(item) {
    return {
      id: item.id,
      axis: "y",
      items: () => new Map(shown.map(entry => [entry.id, elements[entry.id]])),
      onorder: (ids, done) => {
        if (!done) { preview = ids; return; }
        preview = null;
        graph.setOrder(ids);
      },
    };
  }
</script>

<div class="list" role="list" aria-label="Expressions">
  {#each shown as item, i (item.id)}
    <div class="slot" role="listitem" bind:this={elements[item.id]} class:member={!!item.folder}>
      {#if item.type === "expr"}
        <ExprRow
          bind:this={rows[item.id]}
          {item} {tick} index={i}
          info={analysis.rows.get(item.id)}
          selected={graph.selectedId === item.id}
          grip={grip(item)}
          onselect={() => (graph.selectedId = item.id)}
          onenter={() => onadd(item.id)}
          onmove={direction => move(item.id, direction)}
          onremove={viaKey => onremove(item.id, viaKey)}
          onstyle={() => onstyle(item.id)}
          onaddslider={names => onaddslider(names, item.id)}
        />
      {:else if item.type === "table"}
        <TableRow
          {item} index={i}
          info={analysis.rows.get(item.id)}
          selected={graph.selectedId === item.id}
          grip={grip(item)}
          onselect={() => (graph.selectedId = item.id)}
          onremove={() => onremove(item.id)}
          onstyle={columnId => onstyle(item.id, columnId)}
        />
      {:else if item.type === "note"}
        <NoteRow bind:this={rows[item.id]} {item} index={i} selected={graph.selectedId === item.id} grip={grip(item)} onselect={() => (graph.selectedId = item.id)} onremove={() => onremove(item.id)} />
      {:else if item.type === "folder"}
        <FolderRow {item} index={i} selected={graph.selectedId === item.id} count={memberCounts.get(item.id) ?? 0} grip={grip(item)} onselect={() => (graph.selectedId = item.id)} onremove={() => onremove(item.id)} />
      {/if}
    </div>
  {/each}
  <button class="append" type="button" aria-label="Add an expression" onclick={() => onadd(null)}><span>Click to add an expression</span></button>
</div>

<style>
  .list { overflow-y: auto; flex: 1; min-height: var(--zero); background: var(--background); }
  .slot.member { position: relative; }
  .slot.member::before { content: ""; position: absolute; left: var(--zero); top: var(--zero); bottom: var(--zero); width: var(--line-width); background: var(--accent); z-index: 1; }
  .append { display: block; width: var(--full); min-height: var(--toolbar-height); background: transparent; border: var(--zero); color: var(--muted); font-size: var(--font-size-small); cursor: text; text-align: left; padding: var(--zero) var(--space-medium); }
  .append:hover { color: var(--text); }
</style>
