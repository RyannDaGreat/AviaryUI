<!--
  Field: one player's battlefield. A row of creature cards, and a strip of chips below it for springs and other permanents.
  `marks[oid]` says how a card is highlighted: {selected, targetable, picked, dim, badge}.
  Usage: <Field {game} {p} {marks} onpick={...} onhover={...} />
-->
<script>
  import {battlefieldRows, objView} from '../game/view.js';
  import {symbolSvg, typeIcon} from '../art/index.js';
  import {defOf} from '../engine/chars.js';
  import Card from './Card.svelte';

  let {game, p, marks = {}, onpick, onhover, label} = $props();
  const rows = $derived(battlefieldRows(game, p));
  const creatures = $derived(rows.creatures.map((oid) => objView(game, oid)));
  const support = $derived([...rows.others, ...rows.springs].map((oid) => objView(game, oid)));

  /** Pure function. The colour letter a spring chip shows (its first produced colour, 'C' if none). */
  const springCode = (view) => (view.def.produces && view.def.produces.length === 1 ? view.def.produces[0] : view.def.produces ? 'M' : 'C');
</script>

<section class="field" aria-label={label}>
  <div class="creatures" role="group" aria-label="{label}: creatures">
    {#each creatures as view (view.oid)}
      {@const mark = marks[view.oid] || {}}
      <Card {view} size="tile" selected={mark.selected} targetable={mark.targetable} picked={mark.picked} dim={mark.dim} badge={mark.badge} onclick={onpick ? () => onpick(view.oid) : undefined} {onhover} />
    {:else}
      <span class="empty">No creatures</span>
    {/each}
  </div>
  <div class="strip-row" role="group" aria-label="{label}: springs and other permanents">
    {#each support as view (view.oid)}
      {@const mark = marks[view.oid] || {}}
      <button type="button" class="chip" class:tapped={view.tapped} class:selected={mark.selected} class:targetable={mark.targetable} class:picked={mark.picked} class:dim={mark.dim} class:spring={view.types.includes('spring')}
        title={view.name} aria-label={view.name + (view.tapped ? ', tapped' : '')} onclick={() => onpick?.(view.oid)} onmouseenter={() => onhover?.(view)} onfocus={() => onhover?.(view)} data-oid={view.oid}>
        {#if view.types.includes('spring')}
          <span class="glyph">{@html symbolSvg(springCode(view), '100%')}</span>
        {:else}
          <span class="glyph type">{@html typeIcon(view.def.type, '100%')}</span><span class="chip-name">{view.name}</span>
        {/if}
      </button>
    {/each}
  </div>
</section>

<style>
  .field { display: flex; flex-direction: column; flex: 1 0 auto; }  /* never shrinks below its cards: a short window scrolls the board */
  .creatures { display: flex; align-items: center; flex: 1; gap: var(--space-small); padding: var(--space-small) var(--space-large); overflow: auto hidden; min-height: calc(var(--tile-h) + 2 * var(--space-small)); }
  .empty { color: var(--muted); font-size: var(--font-size-small); }
  .strip-row { display: flex; align-items: center; gap: var(--space-small); height: var(--strip-row-h); padding: var(--zero) var(--space-large); overflow: auto hidden; border-top: var(--line-width) solid var(--line); background: var(--panel); flex: none; }
  .chip { display: flex; align-items: center; gap: var(--space-small); flex: none; height: calc(var(--strip-row-h) - 2 * var(--space-small)); padding: var(--zero) var(--space-small); border: var(--line-width) solid var(--line); background: var(--raised); color: var(--text); font-size: var(--font-size-small); cursor: pointer; border-radius: var(--card-radius); }
  .chip.spring { padding: var(--zero); border: var(--zero); background: transparent; aspect-ratio: 1; }
  .glyph { display: block; width: calc(var(--strip-row-h) - 4 * var(--space-small)); height: calc(var(--strip-row-h) - 4 * var(--space-small)); }
  .chip.spring .glyph { width: var(--full); height: var(--full); }
  .glyph :global(svg) { display: block; width: var(--full); height: var(--full); }
  .type { color: var(--muted); }
  .chip-name { white-space: nowrap; }
  .tapped { opacity: var(--tapped-opacity); }
  .chip:hover, .chip:focus { border-color: var(--accent); outline: none; }
  .selected { outline: calc(2 * var(--line-width)) solid var(--accent); }
  .targetable { outline: calc(2 * var(--line-width)) dashed var(--warn); }
  .picked { outline: calc(2 * var(--line-width)) solid var(--good); }
  .dim { opacity: var(--dim-opacity); }
</style>
