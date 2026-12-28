<!--
  NewDuel: the dialog that starts a duel: mode, the decks, AI levels and who goes first.
  <NewDuel bind:this={dialog} onstart={cfg => ...} />   dialog.open('vsai')
-->
<script>
  import Modal from '../aviary/svelte/Modal.svelte';
  import Dropdown from '../aviary/svelte/Dropdown.svelte';
  import SearchableDropdown from '../aviary/svelte/SearchableDropdown.svelte';
  import {squares} from '../aviary/bar/squares.js';
  import {AI_LEVELS} from '../ai/index.js';
  import {allDecks, deckById, total} from '../lib/decks.svelte.js';
  import {MODES, LEVEL_ITEMS, makeCfg} from '../duel/setup.js';

  let {onstart} = $props();
  let modal = $state();
  let mode = $state('vsai'), deckA = $state('tidecallers'), deckB = $state('cinderkin'), level = $state('veteran'), levelB = $state('veteran'), first = $state('random');

  const FIRST_ITEMS = [{value: 'random', label: 'Random'}, {value: '0', label: 'Seat 1'}, {value: '1', label: 'Seat 2'}];
  let deckItems = $derived(allDecks().map(d => ({value: d.id, label: d.name})));
  let a = $derived(deckById(deckA)), b = $derived(deckById(deckB));
  let levelInfo = $derived(AI_LEVELS.find(l => l.id === level));
  let modeInfo = $derived(MODES.find(m => m.id === mode));
  let labelA = $derived(mode === 'vsai' ? 'Your deck' : mode === 'hotseat' ? 'Player 1' : 'AI 1');
  let labelB = $derived(mode === 'vsai' ? 'Opponent' : mode === 'hotseat' ? 'Player 2' : 'AI 2');

  /** Command. Shows the dialog for a mode. */
  export function open(next = mode) { mode = next; modal.open(); }
  /** Command. Starts the duel with the chosen setup. */
  function start() {
    modal.close();
    onstart(makeCfg({mode, deckA, deckB, level, levelB, first: first === 'random' ? null : Number(first)}));
  }
  const blurbOf = deck => deck ? `${deck.plan ? `${deck.plan[0].toUpperCase()}${deck.plan.slice(1)}. ` : ''}${deck.blurb ?? `${total(deck.main)} cards.`}` : '';
</script>

<Modal bind:this={modal} title="New duel">
  <h2 class="heading">New duel</h2>
  <div class="theme-toolbar framed" aria-label="Mode">
    {#each MODES as m}
      <button class="theme-control theme-tab sq-4" class:active={mode === m.id} type="button" aria-pressed={mode === m.id} onclick={() => { mode = m.id; }}>{m.label}</button>
    {/each}
    <div class="bar-fill"></div>
  </div>
  <p class="note">{modeInfo.blurb}</p>
  <div class="theme-toolbar framed" aria-label={labelA}>
    <span class="bar-label joined-control sq-4">{labelA}</span>
    <div class="bar-slot bar-fill"><SearchableDropdown label={labelA} items={deckItems} value={deckA} searchPlaceholder="Find deck" onchange={value => { deckA = value; }} /></div>
    {#if mode === 'spectate'}<div class="bar-slot sq-4"><Dropdown items={LEVEL_ITEMS} value={level} ariaLabel="AI 1 level" onchange={value => { level = value; }} /></div>{/if}
  </div>
  <p class="note blurb">{blurbOf(a)}</p>
  <div class="theme-toolbar framed" aria-label={labelB}>
    <span class="bar-label joined-control sq-4">{labelB}</span>
    <div class="bar-slot bar-fill"><SearchableDropdown label={labelB} items={deckItems} value={deckB} searchPlaceholder="Find deck" onchange={value => { deckB = value; }} /></div>
    {#if mode === 'spectate'}<div class="bar-slot sq-4"><Dropdown items={LEVEL_ITEMS} value={levelB} ariaLabel="AI 2 level" onchange={value => { levelB = value; }} /></div>{/if}
  </div>
  <p class="note blurb">{blurbOf(b)}</p>
  <div class="theme-toolbar framed" aria-label="Options">
    {#if mode === 'vsai'}
      <span class="bar-label joined-control sq-3">AI level</span>
      <div class="bar-slot sq-4"><Dropdown items={LEVEL_ITEMS} value={level} ariaLabel="AI level" onchange={value => { level = value; }} /></div>
    {/if}
    <span class="bar-label joined-control sq-3">Goes first</span>
    <div class="bar-slot sq-4"><Dropdown items={FIRST_ITEMS} value={first} ariaLabel="Goes first" onchange={value => { first = value; }} /></div>
    <div class="bar-fill"></div>
  </div>
  {#if mode === 'vsai'}<p class="note blurb">{levelInfo.blurb}</p>{/if}
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 3}} onclick={start}>Start duel</button>{/snippet}
</Modal>

<style>
  .blurb { min-height: var(--row-height); margin: var(--space-small) var(--zero) var(--space-medium); }
  h2 { margin: var(--zero) var(--zero) var(--space-medium); }
</style>
