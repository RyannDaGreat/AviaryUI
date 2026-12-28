<!--
  Home: the first screen. Square tiles start a duel, open the deck builder or library, or run a demo.
-->
<script>
  import {DEMOS} from '../demos/index.js';

  let {onnew, onload, ondemo, onview} = $props();
  const PLAY = [
    {id: 'vsai', icon: 'mdi:robot', label: 'Play vs AI', note: 'Pick a deck and a level.', run: () => onnew('vsai')},
    {id: 'hotseat', icon: 'mdi:account-multiple', label: 'Hot-seat', note: 'Two players, one screen.', run: () => onnew('hotseat')},
    {id: 'spectate', icon: 'mdi:eye', label: 'Spectate', note: 'Watch two AIs and read their reasons.', run: () => onnew('spectate')},
    {id: 'load', icon: 'mdi:folder-open', label: 'Load duel', note: 'Continue a saved duel.', run: () => onload()},
  ];
  const BUILD = [
    {id: 'decks', icon: 'mdi:cards', label: 'Deck builder', note: 'Fourteen decks to start from.', run: () => onview('decks')},
    {id: 'cards', icon: 'mdi:book-open-variant', label: 'Card library', note: 'Every card, with filters.', run: () => onview('cards')},
  ];
</script>

{#snippet tile(t)}
  <button class="tile" type="button" data-home={t.id} onclick={t.run}>
    <iconify-icon icon={t.icon}></iconify-icon>
    <span class="tile-label">{t.label}</span>
    <span class="note">{t.note}</span>
  </button>
{/snippet}

<div class="home view scroll-y" data-testid="home">
  <div class="inner">
    <header>
      <h1>Penguin Summoner</h1>
      <p class="note">A duel of summoned creatures, set ambushes and chains. Bring 8000 life down to zero before your opponent does.</p>
    </header>
    <h2 class="label">Duel</h2>
    <div class="tiles">{#each PLAY as t}{@render tile(t)}{/each}</div>
    <h2 class="label">Build</h2>
    <div class="tiles">{#each BUILD as t}{@render tile(t)}{/each}</div>
    <h2 class="label">Demos</h2>
    <div class="tiles">{#each DEMOS as d}{@render tile({id: `demo-${d.id}`, icon: d.icon, label: d.title, note: d.blurb, run: () => ondemo(d.id)})}{/each}</div>
  </div>
</div>

<style>
  .home { background: var(--background); }
  .inner { padding: var(--space-large); max-width: var(--home-width); width: var(--full); margin: var(--zero) auto; display: flex; flex-direction: column; gap: var(--space-medium); }
  h1 { font-family: var(--font-label); font-size: var(--title-size); margin: var(--zero); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  header p { margin: var(--space-small) var(--zero) var(--space-large); }
  h2 { margin: var(--space-large) var(--zero) var(--zero); }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--tile-width), 1fr)); gap: var(--space-medium); }
  .tile { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-small); padding: var(--space-medium); min-height: var(--tile-height); font: inherit; color: var(--text); background: var(--panel); border: var(--line-width) solid var(--line); cursor: pointer; text-align: left; }
  .tile:hover { border-color: var(--accent); background: var(--hover); }
  .tile iconify-icon { display: block; width: var(--tile-icon); height: var(--tile-icon); font-size: var(--tile-icon); color: var(--accent); }
  .tile-label { font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
</style>
