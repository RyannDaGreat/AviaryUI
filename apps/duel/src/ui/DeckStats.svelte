<!--
  DeckStats: the cost curve as a bar chart, the type mix, the colour symbols and the legality of a deck.
  Usage: <DeckStats cards={['spring_F', ...]} />
-->
<script>
  import {deckStats, deckProblems, colourOrder, plural} from '../decks/stats.js';
  import {factionPalette, symbolSvg} from '../art/index.js';

  let {cards} = $props();
  const stats = $derived(deckStats(cards));
  const problems = $derived(deckProblems(cards));
  const tallest = $derived(Math.max(1, ...stats.curve));
  const colours = $derived(colourOrder(stats.colors));
  const TYPE_ORDER = ['creature', 'instant', 'ritual', 'enchantment', 'relic', 'spring'];
</script>

<div class="stats">
  <div class="curve" role="img" aria-label="Cost curve: {stats.curve.map((n, i) => `${n} at ${i}`).join(', ')}">
    {#each stats.curve as n, i (i)}
      <div class="col" title="{n} card{n === 1 ? '' : 's'} costing {i}{i === stats.curve.length - 1 ? ' or more' : ''}">
        <span class="count">{n || ''}</span>
        <span class="bar" style:--h="{(100 * n) / tallest}%"></span>
        <span class="cost">{i === stats.curve.length - 1 ? i + '+' : i}</span>
      </div>
    {/each}
  </div>
  <div class="facts">
    <p class="line"><strong>{stats.total}</strong> {stats.total === 1 ? 'card' : 'cards'}, <strong>{stats.springs}</strong> {stats.springs === 1 ? 'spring' : 'springs'}, average cost <strong>{stats.averageCost.toFixed(1)}</strong></p>
    <p class="line types">{#each TYPE_ORDER.filter((t) => stats.types[t]) as t (t)}<span>{plural(stats.types[t], t)}</span>{/each}</p>
    <p class="line symbols">{#each colours as c (c)}<span class="symbol" title="{factionPalette(c).name}: {stats.colors[c]} symbols">{@html symbolSvg(c, '100%')}<span>{stats.colors[c]}</span></span>{/each}</p>
  </div>
  <ul class="problems" aria-label="Deck legality">
    {#each problems as problem}<li class="bad">{problem}</li>{:else}<li class="good">Legal deck.</li>{/each}
  </ul>
</div>

<style>
  .stats { display: flex; flex-direction: column; gap: var(--space-medium); }
  .curve { display: flex; align-items: flex-end; gap: var(--space-small); height: calc(3 * var(--u)); padding: var(--zero) var(--space-small); border-bottom: var(--line-width) solid var(--line); }
  .col { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; flex: 1; height: var(--full); min-width: var(--zero); }
  .bar { display: block; width: var(--full); height: var(--h); background: var(--accent); min-height: var(--zero); }
  .count, .cost { font-size: var(--font-size-small); color: var(--muted); }
  .cost { border-top: var(--line-width) solid var(--line); width: var(--full); text-align: center; }
  .facts { display: flex; flex-direction: column; gap: var(--space-small); font-size: var(--font-size-small); }
  .line { margin: var(--zero); display: flex; flex-wrap: wrap; gap: var(--space-medium); align-items: center; }
  .types { color: var(--muted); }
  .symbol { display: inline-flex; align-items: center; gap: var(--space-small); }
  .symbol :global(svg) { width: var(--icon-size); height: var(--icon-size); display: block; }
  .problems { margin: var(--zero); padding: var(--zero); list-style: none; font-size: var(--font-size-small); }
  .bad { color: var(--bad); }
  .good { color: var(--good); }
</style>
