<script>
  import { app, addAction, editAction, deleteAction } from './store.svelte.js';
  import Icon from './Icon.svelte';

  let text = $state('');
  let owner = $state('');
  const board = $derived(app.board);
  const doneCount = $derived(board.actions.filter((a) => a.done).length);

  function submit() {
    if (addAction(text, owner)) {
      text = '';
      owner = '';
    }
  }
</script>

<aside class="panel" aria-label="Action items" data-testid="actions">
  <h2><Icon name="flag" size={18} /> Action items <span class="badge">{doneCount}/{board.actions.length}</span></h2>
  <p class="sub">Small, owned next steps the team agrees to try.</p>

  <ul>
    {#each board.actions as a (a.id)}
      <li class={{ done: a.done }} data-testid="action">
        <input type="checkbox" checked={a.done} aria-label="Done" onchange={(e) => editAction(a.id, { done: e.currentTarget.checked }, a.done ? 'reopen action item' : 'complete action item')} />
        <div class="body">
          <textarea class="atext" rows="1" value={a.text} aria-label="Action text" onchange={(e) => editAction(a.id, { text: e.currentTarget.value })} onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}></textarea>
          <label class="own"
            >Owner
            <input value={a.owner} placeholder="who?" maxlength="40" aria-label="Owner" onchange={(e) => editAction(a.id, { owner: e.currentTarget.value }, 'set owner')} /></label
          >
        </div>
        <button class="x" title="Delete action item" aria-label="Delete action item" onclick={() => deleteAction(a.id)}><Icon name="trash" size={15} /></button>
      </li>
    {:else}
      <li class="none">No action items yet. Add one below, or use “Make action item” on a note.</li>
    {/each}
  </ul>

  <form
    onsubmit={(e) => {
      e.preventDefault();
      submit();
    }}
  >
    <input bind:value={text} placeholder="New action item…" maxlength="500" aria-label="New action item" data-testid="new-action" />
    <input bind:value={owner} placeholder="Owner" maxlength="40" aria-label="New action owner" class="ow" />
    <button class="btn primary" type="submit"><Icon name="plus" size={16} /> Add</button>
  </form>
</aside>

<style>
  .panel {
    width: 330px;
    flex: none;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 14px;
    padding: 14px;
    box-shadow: var(--shadow);
    position: sticky;
    top: 12px;
  }
  h2 {
    margin: 0;
    font-size: 1.05rem;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .badge {
    margin-left: auto;
    background: var(--accent-soft, var(--hover));
    border-radius: 999px;
    font-size: 0.8rem;
    padding: 1px 9px;
  }
  .sub {
    margin: 4px 0 10px;
    color: var(--muted);
    font-size: 0.85rem;
  }
  ul {
    list-style: none;
    margin: 0 0 12px;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  li {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 8px;
    border-radius: 10px;
    border: 1px solid var(--line);
    background: var(--card);
  }
  li.done .atext {
    text-decoration: line-through;
    opacity: 0.6;
  }
  li.none {
    color: var(--muted);
    border-style: dashed;
    font-size: 0.9rem;
  }
  input[type='checkbox'] {
    width: 18px;
    height: 18px;
    margin-top: 4px;
    accent-color: var(--ok);
  }
  .body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .atext,
  form input,
  .own input {
    font: inherit;
    color: var(--ink);
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
    padding: 3px 5px;
    width: 100%;
    box-sizing: border-box;
  }
  .atext {
    resize: none;
    field-sizing: content;
    min-height: 1.6em;
    line-height: 1.35;
    overflow: hidden;
  }
  .atext:hover,
  .own input:hover {
    border-color: var(--line);
  }
  .atext:focus,
  .own input:focus,
  form input:focus {
    outline: 2px solid var(--focus);
    background: var(--bg);
  }
  .own {
    font-size: 0.8rem;
    color: var(--muted);
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .own input {
    font-size: 0.85rem;
  }
  .x {
    border: 0;
    background: none;
    color: var(--muted);
    cursor: pointer;
    padding: 4px;
    border-radius: 6px;
  }
  .x:hover {
    background: var(--hover);
    color: var(--c-red);
  }
  form {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 6px;
  }
  form input {
    border: 1px solid var(--line);
    background: var(--card);
    padding: 7px 9px;
  }
  form .ow {
    grid-column: 1;
  }
  form button {
    grid-column: 2;
    grid-row: 1 / span 2;
    align-self: stretch;
  }
  @media (max-width: 900px) {
    .panel {
      width: auto;
      position: static;
    }
  }
</style>
