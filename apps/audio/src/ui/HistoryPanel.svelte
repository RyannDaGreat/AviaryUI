<script>
  /**
   * The History tab: every edit of this session, newest at the top. The current state is marked; a click on any row
   * jumps there (undoing or redoing as many steps as needed). Edits made after a jump replace the rows below it.
   */
  import {session} from "../state.svelte.js";

  const rows = $derived([
    {label: "Opened", index: 0},
    ...session.past.map((entry, i) => ({label: entry.label, index: i + 1})),
    ...session.future.map((entry, i) => ({label: entry.label, index: session.past.length + i + 1})),
  ].reverse());
  const current = $derived(session.past.length);
</script>

<div class="panel">
  <div class="theme-toolbar">
    <button class="theme-control sq-3" type="button" disabled={!session.past.length} onclick={() => session.undo()}><iconify-icon icon="mdi:undo"></iconify-icon>Undo</button>
    <button class="theme-control sq-3" type="button" disabled={!session.future.length} onclick={() => session.redo()}><iconify-icon icon="mdi:redo"></iconify-icon>Redo</button>
    <span class="bar-fill"></span>
    <span class="bar-readout sq-3">{session.past.length} / {session.past.length + session.future.length}</span>
  </div>
  <div class="list" role="list" aria-label="Edit history">
    {#each rows as row (row.index)}
      <div class="theme-toolbar" role="listitem">
        <button class="theme-control row" class:active={row.index === current} class:undone={row.index > current} type="button" aria-current={row.index === current ? "step" : undefined}
          onclick={() => session.jump(row.index)}>
          <span class="n">{row.index}</span><span class="label">{row.label}</span>
          {#if row.index === current}<iconify-icon icon="mdi:chevron-left"></iconify-icon>{/if}
        </button>
      </div>
    {/each}
  </div>
</div>

<style>
  .panel { display: flex; flex-direction: column; height: var(--full); min-height: var(--zero); }
  .list { flex: 1; min-height: var(--zero); overflow: hidden auto; margin-top: calc(-1 * var(--line-width)); }
  .row { flex: 1; justify-content: flex-start; text-transform: none; font-family: var(--font-interface); font-size: var(--font-size-normal); }
  .row .n { flex: none; width: calc(2 * var(--space-large)); color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
  .row .label { flex: 1; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .undone { color: var(--muted); }
  .row iconify-icon { flex: none; }
</style>
