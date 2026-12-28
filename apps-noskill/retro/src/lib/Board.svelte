<script>
  import { app, ui } from './store.svelte.js';
  import { drag } from './drag.svelte.js';
  import Column from './Column.svelte';
  import ActionPanel from './ActionPanel.svelte';

  const board = $derived(app.board);
</script>

<div class="workspace">
  <div class="boardwrap">
    <div class="board" style="--n:{board.columns.length}" data-testid="board">
      {#each board.columns as col, i (col.id)}
        <Column {col} index={i} />
      {/each}
    </div>
  </div>
  {#if ui.actionsOpen}<ActionPanel />{/if}
</div>

{#if drag.active}
  <div class="ghost" style="left:{drag.x}px; top:{drag.y}px; width:{drag.w}px" aria-hidden="true">{drag.text}</div>
{/if}

<style>
  .workspace {
    display: flex;
    align-items: flex-start;
    gap: 16px;
    padding: 16px;
    flex: 1;
    min-height: 0;
  }
  .boardwrap {
    flex: 1;
    min-width: 0;
    overflow-x: auto;
    padding: 4px;
    margin: -4px;
  }
  .board {
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(215px, 1fr));
    gap: 14px;
    align-items: start;
  }
  .ghost {
    position: fixed;
    z-index: 500;
    pointer-events: none;
    background: var(--card);
    border: 1px solid var(--line);
    border-left: 5px solid var(--c-orange);
    border-radius: 10px;
    padding: 10px 12px;
    box-shadow: 0 14px 32px rgba(10, 30, 50, 0.35);
    transform: rotate(2deg);
    max-height: 160px;
    overflow: hidden;
    box-sizing: border-box;
  }
  @media (max-width: 700px) {
    .board {
      grid-template-columns: 1fr;
    }
  }
  @media (max-width: 900px) {
    .workspace {
      flex-direction: column;
      align-items: stretch;
    }
  }
</style>
