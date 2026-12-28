<!--
  Hand: a player's hand as a row of cards, or as face-down backs when it is hidden.
  Usage: <Hand {game} {p} visible {marks} onpick={oid => ...} onhover={view => ...} />
-->
<script>
  import {objView} from '../game/view.js';
  import Card from './Card.svelte';

  let {game, p, visible = true, marks = {}, onpick, onhover, label} = $props();
  const views = $derived(game.players[p].hand.map((oid) => objView(game, oid)));
</script>

<section class="hand" aria-label={label}>
  {#each views as view (view.oid)}
    {@const mark = marks[view.oid] || {}}
    {#if visible}
      <Card {view} size="tile" selected={mark.selected} targetable={mark.targetable} picked={mark.picked} dim={mark.dim} badge={mark.badge} onclick={onpick ? () => onpick(view.oid) : undefined} {onhover} />
    {:else}
      <Card {view} size="tile" hidden dim={false} label="Hidden card" />
    {/if}
  {:else}
    <span class="empty">Empty hand</span>
  {/each}
</section>

<style>
  .hand { display: flex; align-items: center; gap: var(--space-small); padding: var(--space-small) var(--space-large); overflow: auto hidden; min-height: calc(var(--tile-h) + 2 * var(--space-small)); background: var(--background); flex: none; }
  .empty { color: var(--muted); font-size: var(--font-size-small); }
</style>
