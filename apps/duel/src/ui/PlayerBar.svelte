<!--
  PlayerBar: one bar with a player's name, life, library, hand, graveyard and exile. The life readout is a button while the player
  can be chosen as a target.
  Usage: <PlayerBar {game} {p} active thinking targetable ontarget={...} onzone={zone => ...} />
-->
<script>
  import Symbols from './Symbols.svelte';
  import {poolText} from '../game/view.js';

  let {game, p, turn = false, thinking = false, targetable = false, picked = false, ontarget, onzone, controller = 'human'} = $props();
  // Primitives only: the engine mutates its player objects in place, so a derived that returned the object would never notify its readers.
  const name = $derived(game.players[p].name);
  const life = $derived(game.players[p].life);
  const library = $derived(game.players[p].library.length);
  const handCount = $derived(game.players[p].hand.length);
  const graveyard = $derived(game.players[p].graveyard.length);
  const exile = $derived(game.players[p].exile.length);
  const pool = $derived(poolText(game.players[p].pool));
</script>

<div class="theme-toolbar" aria-label="{name} status">
  <span class="bar-label joined-control sq-4 name" class:turn title={controller === 'ai' ? 'Computer player' : 'Person'}>
    <iconify-icon icon={controller === 'ai' ? 'mdi:robot' : 'mdi:account'}></iconify-icon><span class="name-text">{name}</span>
  </span>
  {#if targetable}
    <button type="button" class="theme-control sq-3 life targetable" class:picked aria-label="Target {name} ({life} life)" onclick={ontarget} data-player={p}>
      <iconify-icon icon="mdi:heart"></iconify-icon><span class="life-n">{life}</span>
    </button>
  {:else}
    <span class="joined-control sq-3 life" role="status" aria-label="{name} life {life}" data-player={p}>
      <iconify-icon icon="mdi:heart"></iconify-icon><span class="life-n">{life}</span>
    </span>
  {/if}
  <span class="joined-control bar-readout sq-3" title="Cards in library">Library {library}</span>
  <span class="joined-control bar-readout sq-3" title="Cards in hand">Hand {handCount}</span>
  <button type="button" class="theme-control sq-4" onclick={() => onzone?.('graveyard', p)}>Graveyard {graveyard}</button>
  <button type="button" class="theme-control sq-3" onclick={() => onzone?.('exile', p)} disabled={exile === 0}>Exile {exile}</button>
  <div class="bar-fill"></div>
  {#if pool}<span class="joined-control bar-readout pool" title="Floating energy"><Symbols text={pool} /></span>{/if}
  {#if thinking}<span class="bar-text thinking" role="status"><iconify-icon icon="mdi:robot"></iconify-icon>Thinking</span>{/if}
</div>

<style>
  .name { gap: var(--space-small); }
  .name-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .turn { background: var(--selection); color: var(--text); }
  .life { display: flex; align-items: center; justify-content: center; gap: var(--space-small); font-weight: var(--weight-strong); }
  .life iconify-icon { color: var(--bad); }
  .life-n { font-size: var(--font-size-normal); }
  .picked { border-color: var(--good); }
  .targetable { border-color: var(--warn); }
  .thinking { color: var(--accent); }
</style>
