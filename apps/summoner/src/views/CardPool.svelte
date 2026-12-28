<!--
  CardPool: every card with a search box and filters (type, element, kind, archetype, level). Used by the deck builder and the card library.
  Click a card to add it (onadd), right-click or Backspace to remove it (onremove). `counts` marks the copies already in the deck.
-->
<script>
  import Dropdown from '../aviary/svelte/Dropdown.svelte';
  import Card from '../ui/Card.svelte';
  import {allCards, TYPES, ELEMENTS, KINDS} from '../engine/registry.js';
  import {DECKS} from '../lib/decks.svelte.js';
  import {LIMITS, copiesAllowed, limitText} from '../data/limits.js';
  import {cardMatches} from './filters.js';

  let {counts = {}, onadd = null, onremove = null, onhover = () => {}, onselect = () => {}, selected = null} = $props();

  const ANY = '';
  const items = (list, any) => [{value: ANY, label: any}, ...list.map(v => ({value: v, label: v[0].toUpperCase() + v.slice(1)}))];
  const TYPE_ITEMS = items(TYPES, 'Any type');
  const ELEMENT_ITEMS = items(ELEMENTS, 'Any element');
  const KIND_ITEMS = items(KINDS, 'Any kind');
  const ARCH_ITEMS = [{value: ANY, label: 'Any archetype'}, ...[...DECKS.map(d => ({value: d.id, label: d.name})), {value: 'neutral', label: 'Neutral'}]];
  const LEVEL_ITEMS = [{value: ANY, label: 'Any level'}, ...Array.from({length: 12}, (_, i) => ({value: String(i + 1), label: `Level ${i + 1}`}))];
  const TYPE_ORDER = {creature: 0, rite: 1, ambush: 2};

  let text = $state(''), type = $state(ANY), element = $state(ANY), kind = $state(ANY), arch = $state(ANY), level = $state(ANY);
  let cards = $derived(allCards().filter(card => cardMatches(card, {text, type, element, kind, arch, level}))
    .toSorted((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || (a.level ?? 0) - (b.level ?? 0) || a.name.localeCompare(b.name)));
  let total = $derived(allCards().length);
  /** Command. Clears every filter. */
  function clear() { text = type = element = kind = arch = level = ANY; }
  const key = (event, card) => {
    if (event.key === 'Backspace' || event.key === 'Delete') { onremove?.(card); event.preventDefault(); }
  };
</script>

<div class="pool">
  <div class="theme-toolbar" aria-label="Search">
    <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input type="search" placeholder="Search names and rules text" aria-label="Search cards" bind:value={text} data-tour="search" /></label>
    <span class="bar-readout" role="status">{cards.length} of {total}</span>
  </div>
  <div class="theme-toolbar filters" aria-label="Filters" data-tour="filters">
    <div class="bar-slot sq-4"><Dropdown items={TYPE_ITEMS} value={type} ariaLabel="Type" onchange={v => { type = v; }} /></div>
    <div class="bar-slot sq-4"><Dropdown items={ELEMENT_ITEMS} value={element} ariaLabel="Element" onchange={v => { element = v; }} /></div>
    <div class="bar-slot sq-4"><Dropdown items={KIND_ITEMS} value={kind} ariaLabel="Kind" onchange={v => { kind = v; }} /></div>
    <div class="bar-slot sq-5"><Dropdown items={ARCH_ITEMS} value={arch} ariaLabel="Archetype" onchange={v => { arch = v; }} /></div>
    <div class="bar-slot sq-4"><Dropdown items={LEVEL_ITEMS} value={level} ariaLabel="Level" onchange={v => { level = v; }} /></div>
    <div class="bar-fill"></div>
    <button class="theme-control sq-2" type="button" onclick={clear}>Clear</button>
  </div>
  <div class="grid scroll-y" data-tour="cards">
    {#each cards as card (card.id)}
      {@const n = counts[card.id] ?? 0}
      {@const most = copiesAllowed(card.id)}
      <button class="tile" class:full={onadd && n >= most} class:picked={selected === card.id} type="button" aria-label={`${card.name}${n ? `, ${n} in deck` : ''}`} data-card={card.id}
              onclick={() => { onselect(card); onadd?.(card); }} oncontextmenu={event => { if (onremove) { event.preventDefault(); onremove(card); } }}
              onpointerenter={() => onhover(card)} onfocus={() => onhover(card)} onkeydown={event => key(event, card)}>
        <Card {card} mini count={n} />
        {#if LIMITS[card.id] !== undefined}<span class="limit" title={limitText(card.id)}>{LIMITS[card.id]}</span>{/if}
      </button>
    {:else}<p class="note pad">No card matches. <button class="link" type="button" onclick={clear}>Clear the filters</button></p>{/each}
  </div>
</div>

<style>
  .pool { position: absolute; inset: var(--zero); display: flex; flex-direction: column; }
  .grid { flex: 1; min-height: var(--zero); display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--pool-card-min), 1fr)); gap: var(--space-medium); padding: var(--space-large); align-content: start; background: var(--background); }
  .tile { position: relative; padding: var(--zero); border: var(--zero); background: transparent; cursor: pointer; width: var(--full); }
  .tile.full { opacity: var(--dim); }
  .tile.picked { outline: var(--focus-ring) solid var(--accent); outline-offset: var(--ring-width); }
  .tile:hover { transform: translateY(calc(-1 * var(--space-small))); }
  .limit { position: absolute; top: var(--space-small); right: var(--space-small); background: var(--bad); color: var(--card-badge-text); font-size: var(--font-size-small); min-width: var(--space-large); text-align: center; z-index: 3; }
  .pad { padding: var(--space-large); grid-column: 1 / -1; }
  .link { font: inherit; color: var(--accent); background: transparent; border: var(--zero); cursor: pointer; text-decoration: underline; padding: var(--zero); }
  /* A narrow pane (the deck builder at a laptop width): the filter menus give way first, down to two squares each, so the Clear button is never pushed out of the bar. */
  :global(:root body .pool .filters .bar-slot) { flex: 0 1000 auto; min-width: calc(2 * var(--toolbar-step) + var(--line-width)); }
  .pool :global(.bar-field iconify-icon) { margin-left: var(--text-inset); }
</style>
