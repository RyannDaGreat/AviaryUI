<script>
  import { app, ui, editCard, deleteCard, voteCard, toggleDiscussed, shiftCard, reorderCard, addAction, toast } from './store.svelte.js';
  import { initials } from './model.js';
  import { drag, pressCard } from './drag.svelte.js';
  import Icon from './Icon.svelte';
  import Menu from './Menu.svelte';

  let { card, index, colIndex } = $props();
  let editing = $state(false);
  let draft = $state('');
  let ta = $state();
  const board = $derived(app.board);
  const closed = $derived(board.phase === 'done');
  const dragging = $derived(drag.active && drag.id === card.id);
  const hue = $derived([...(card.by || '?')].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7));

  function startEdit() {
    if (closed) {
      toast('The board is closed. Reopen it from the phase bar to edit notes.', 'warn');
      return;
    }
    draft = card.text;
    editing = true;
    queueMicrotask(() => {
      ta?.focus();
      ta?.select();
    });
  }
  function commit() {
    if (!editing) return;
    editing = false;
    if (draft.trim() !== card.text) editCard(card.id, draft);
  }
  function cancel() {
    editing = false;
  }
  function remove() {
    if (closed) return toast('The board is closed. Reopen it from the phase bar to delete notes.', 'warn');
    deleteCard(card.id);
  }
  function makeAction() {
    addAction(card.text);
    ui.actionsOpen = true;
    toast('Action item created from the note. Add an owner on the right.', 'success', 3000);
  }
  function keydown(e) {
    if (editing || e.target !== e.currentTarget) return;
    const k = e.key;
    if (e.altKey && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      e.preventDefault();
      if (closed) return;
      shiftCard(card.id, k === 'ArrowLeft' ? -1 : 1);
      refocus();
    } else if (e.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) {
      e.preventDefault();
      if (closed || board.sortVotes) return;
      reorderCard(card.id, k === 'ArrowUp' ? -1 : 1);
      refocus();
    } else if (k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault();
      const all = [...e.currentTarget.closest('[data-col]').querySelectorAll('[data-card]')];
      all[all.indexOf(e.currentTarget) + (k === 'ArrowDown' ? 1 : -1)]?.focus();
    } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault();
      const cols = [...document.querySelectorAll('[data-col]')];
      const ci = cols.indexOf(e.currentTarget.closest('[data-col]')) + (k === 'ArrowLeft' ? -1 : 1);
      (cols[ci]?.querySelector('[data-card]') || cols[ci]?.querySelector('textarea'))?.focus();
    } else if (k === 'Enter' || k === 'F2') {
      e.preventDefault();
      startEdit();
    } else if (k === 'Delete' || k === 'Backspace') {
      e.preventDefault();
      remove();
    } else if (k === '+' || k === '=') {
      e.preventDefault();
      voteCard(card.id, 1);
    } else if (k === '-' || k === '_') {
      e.preventDefault();
      voteCard(card.id, -1);
    } else if (k === 'd') {
      toggleDiscussed(card.id);
    }
  }
  function refocus() {
    const id = card.id;
    setTimeout(() => document.querySelector('[data-card="' + id + '"]')?.focus(), 30);
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class={{ card: true, done: card.done, dragging }}
  role="listitem"
  tabindex="0"
  data-card={card.id}
  data-testid="card"
  aria-label={card.text + (card.votes ? ', ' + card.votes + ' votes' : '')}
  onkeydown={keydown}
  onpointerdown={(e) => !editing && !closed && pressCard(e, card)}
  ondblclick={(e) => !e.target.closest('button') && startEdit()}
>
  {#if editing}
    <textarea
      bind:this={ta}
      bind:value={draft}
      rows="3"
      maxlength="1000"
      aria-label="Edit note text"
      onkeydown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          commit();
          refocus();
        } else if (e.key === 'Escape') {
          cancel();
          refocus();
        }
      }}
      onblur={commit}
    ></textarea>
  {:else}
    <p class="text">{card.text}</p>
  {/if}
  <div class="meta">
    {#if card.by}<span class="by" style="--h:{hue}" title={card.by}>{initials(card.by)}</span>{/if}
    <span class="grow"></span>
    {#if board.phase === 'discuss' || card.done}
      <button
        class={{ tool: true, tick: true, on: card.done }}
        title={card.done ? 'Mark as not discussed' : 'Mark as discussed (D)'}
        aria-pressed={card.done}
        aria-label="Discussed"
        onclick={() => toggleDiscussed(card.id)}><Icon name="check" size={15} /></button
      >
    {/if}
    <button class="tool" title="Edit (Enter)" aria-label="Edit note" onclick={startEdit}><Icon name="edit" size={15} /></button>
    <Menu
      iconOnly
      small
      icon="more"
      title="More actions for this note"
      items={[
        { label: 'Make action item', icon: 'flag', run: makeAction },
        { label: 'Move left', icon: 'left', kbd: 'Alt+←', disabled: closed || colIndex === 0, run: () => shiftCard(card.id, -1) },
        { label: 'Move right', icon: 'right', kbd: 'Alt+→', disabled: closed || colIndex === board.columns.length - 1, run: () => shiftCard(card.id, 1) },
        { sep: true },
        { label: 'Delete note', icon: 'trash', kbd: 'Del', run: remove },
      ]}
    />
    <button class={{ vote: true, has: card.votes > 0 }} title="Add a vote (+)" aria-label={'Vote, currently ' + card.votes} data-testid="vote" onclick={() => voteCard(card.id, 1)}>
      <Icon name="up" size={14} /><b>{card.votes}</b>
    </button>
    <button class="tool" style:visibility={card.votes > 0 ? 'visible' : 'hidden'} title="Take a vote back (-)" aria-label="Remove a vote" data-testid="unvote" onclick={() => voteCard(card.id, -1)}><Icon name="minus" size={14} /></button>
  </div>
</div>

<style>
  .card {
    background: var(--card);
    border: 1px solid var(--line);
    border-left: 5px solid var(--accent);
    border-radius: 10px;
    padding: 10px 10px 6px 12px;
    box-shadow: var(--shadow);
    cursor: grab;
    transition: box-shadow 0.12s, transform 0.12s;
    outline-offset: 2px;
  }
  .card:hover {
    box-shadow: var(--shadow-lg);
  }
  .card:focus-visible {
    outline: 3px solid var(--focus);
  }
  .card.dragging {
    opacity: 0.35;
  }
  .card.done {
    opacity: 0.62;
  }
  .card.done .text {
    text-decoration: line-through;
    text-decoration-thickness: 1px;
  }
  .text {
    margin: 0 0 6px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    line-height: 1.35;
    user-select: none;
  }
  textarea {
    width: 100%;
    box-sizing: border-box;
    font: inherit;
    background: var(--bg);
    color: var(--ink);
    border: 2px solid var(--focus);
    border-radius: 8px;
    padding: 6px 8px;
    resize: vertical;
    margin-bottom: 6px;
  }
  .meta {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .grow {
    flex: 1;
  }
  .by {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-size: 0.68rem;
    font-weight: 700;
    color: #fff;
    background: hsl(var(--h) 45% 42%);
    margin-right: 4px;
  }
  .tool {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    background: none;
    color: var(--muted);
    border-radius: 8px;
    cursor: pointer;
  }
  .tool:hover,
  .tool:focus-visible {
    background: var(--hover);
    color: var(--ink);
  }
  .tick.on {
    color: #fff;
    background: var(--ok);
  }
  .vote {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 28px;
    padding: 0 9px;
    border-radius: 14px;
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--ink);
    cursor: pointer;
    font: inherit;
    margin-left: 2px;
  }
  .vote.has {
    background: var(--accent-soft);
    border-color: var(--accent);
  }
  .vote:hover {
    border-color: var(--accent);
  }
</style>
