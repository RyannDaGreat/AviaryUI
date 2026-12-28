<script>
  import { app, ui, addCard, mutate, toast } from './store.svelte.js';
  import { drag } from './drag.svelte.js';
  import Card from './Card.svelte';
  import Icon from './Icon.svelte';

  let { col, index } = $props();
  let text = $state('');
  let box = $state();
  let renaming = $state(false);
  let titleDraft = $state('');
  let titleInput = $state();

  const board = $derived(app.board);
  const closed = $derived(board.phase === 'done');
  const cards = $derived.by(() => {
    const list = board.cards.filter((c) => c.col === col.id);
    return board.sortVotes ? [...list].sort((a, b) => b.votes - a.votes) : list;
  });
  const votes = $derived(cards.reduce((n, c) => n + c.votes, 0));
  const dropHere = $derived(drag.active && drag.col === col.id);
  // cards shown without the one being dragged, to place the drop marker
  const shown = $derived(cards);
  const others = $derived(shown.filter((c) => c.id !== drag.id));

  $effect(() => {
    if (ui.focusCol && ui.focusCol.id === col.id) {
      box?.focus();
      box?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      ui.focusCol = null;
    }
  });

  function submit() {
    if (closed) return toast('The board is closed. Reopen it from the phase bar to add notes.', 'warn');
    if (addCard(col.id, text)) text = '';
  }
  function startRename() {
    titleDraft = col.title;
    renaming = true;
    queueMicrotask(() => {
      titleInput?.focus();
      titleInput?.select();
    });
  }
  function commitRename() {
    if (!renaming) return;
    renaming = false;
    const t = titleDraft.trim();
    if (t && t !== col.title)
      mutate('rename column', (b) => {
        b.columns.find((c) => c.id === col.id).title = t.slice(0, 60);
      });
  }
</script>

<section class={{ col: true, drop: dropHere }} data-col={col.id} data-color={col.color} data-testid="column" aria-label={col.title}>
  <header>
    <span class="dot"></span>
    {#if renaming}
      <input
        class="rename"
        bind:this={titleInput}
        bind:value={titleDraft}
        maxlength="60"
        aria-label="Column title"
        onblur={commitRename}
        onkeydown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') commitRename();
          else if (e.key === 'Escape') renaming = false;
        }}
      />
    {:else}
      <h2 title="Double-click to rename" ondblclick={startRename}>{col.title}</h2>
    {/if}
    <span class="count" title="{cards.length} notes, {votes} votes">{cards.length}</span>
  </header>
  {#if col.hint}<p class="hint">{col.hint}</p>{/if}

  <div class="add">
    <textarea
      bind:this={box}
      bind:value={text}
      rows="2"
      maxlength="1000"
      placeholder={closed ? 'Board is closed' : 'Add a note…'}
      aria-label={'Add a note to ' + col.title}
      data-testid="add-box"
      onkeydown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          submit();
        } else if (e.key === 'Escape') box.blur();
      }}
    ></textarea>
    <button class="addbtn" title="Add note" aria-label={'Add note to ' + col.title} onclick={submit}><Icon name="plus" size={16} /></button>
  </div>

  <div class="list" role="list">
    {#each shown as card, i (card.id)}
      {#if dropHere && drag.id !== card.id && drag.index === others.indexOf(card)}<div class="marker"></div>{/if}
      <Card {card} index={i} colIndex={index} />
    {/each}
    {#if dropHere && drag.index != null && drag.index >= others.length}<div class="marker"></div>{/if}
    {#if !cards.length}
      <p class="empty">No notes yet.<br />Drop one here or add above.</p>
    {/if}
  </div>
</section>

<style>
  .col {
    --accent: var(--c-blue);
    --accent-soft: var(--c-blue-soft);
    min-width: 0;
    background: var(--col-bg);
    border: 1px solid var(--line);
    border-top: 5px solid var(--accent);
    border-radius: 14px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-self: start;
    min-height: 220px;
    transition: outline-color 0.1s;
  }
  .col[data-color='green'] { --accent: var(--c-green); --accent-soft: var(--c-green-soft); }
  .col[data-color='red'] { --accent: var(--c-red); --accent-soft: var(--c-red-soft); }
  .col[data-color='blue'] { --accent: var(--c-blue); --accent-soft: var(--c-blue-soft); }
  .col[data-color='orange'] { --accent: var(--c-orange); --accent-soft: var(--c-orange-soft); }
  .col[data-color='violet'] { --accent: var(--c-violet); --accent-soft: var(--c-violet-soft); }
  .col[data-color='teal'] { --accent: var(--c-teal); --accent-soft: var(--c-teal-soft); }
  .col[data-color='gold'] { --accent: var(--c-gold); --accent-soft: var(--c-gold-soft); }
  .col[data-color='pink'] { --accent: var(--c-pink); --accent-soft: var(--c-pink-soft); }
  .col.drop {
    outline: 3px dashed var(--accent);
    outline-offset: 2px;
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--accent);
  }
  h2 {
    margin: 0;
    font-size: 1.1rem;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .rename {
    flex: 1;
    min-width: 0;
    font: inherit;
    font-weight: 700;
    background: var(--bg);
    color: var(--ink);
    border: 2px solid var(--focus);
    border-radius: 6px;
    padding: 2px 6px;
  }
  .count {
    background: var(--accent-soft);
    color: var(--ink);
    border-radius: 999px;
    padding: 1px 9px;
    font-weight: 700;
    font-size: 0.85rem;
  }
  .hint {
    margin: -4px 0 0;
    color: var(--muted);
    font-size: 0.85rem;
  }
  .add {
    position: relative;
  }
  .add textarea {
    width: 100%;
    box-sizing: border-box;
    resize: none;
    font: inherit;
    padding: 8px 40px 8px 10px;
    border-radius: 10px;
    border: 1px dashed var(--muted);
    background: var(--card);
    color: var(--ink);
  }
  .add textarea:focus {
    outline: 2px solid var(--focus);
    border-style: solid;
  }
  .addbtn {
    position: absolute;
    right: 6px;
    top: 6px;
    width: 30px;
    height: 30px;
    border-radius: 8px;
    border: 0;
    background: var(--accent);
    color: #fff;
    cursor: pointer;
    display: grid;
    place-items: center;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .marker {
    height: 8px;
    border-radius: 4px;
    background: var(--accent);
    margin: -2px 0;
  }
  .empty {
    text-align: center;
    color: var(--muted);
    font-size: 0.9rem;
    padding: 16px 0;
    margin: 0;
  }
</style>
