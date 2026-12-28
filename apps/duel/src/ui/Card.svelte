<!--
  Card: one card face. `view` comes from `objView` (a game object) or `defView` (a card definition).
  size 'tile' is the compact face for the table and for lists; 'full' shows the rules text.
  Usage: <Card {view} size="tile" selected onclick={...} />
-->
<script>
  import {artSvg, factionPalette, typeIcon} from '../art/index.js';
  import {cardText} from '../engine/text.js';
  import {costTokens} from '../game/view.js';
  import {typeLine, rarityName} from './cardinfo.js';
  import Symbols from './Symbols.svelte';

  let {view, size = 'tile', selected = false, targetable = false, picked = false, dim = false, hidden = false, badge = '', onclick, onhover, label = '', draggable = false} = $props();

  const def = $derived(view.def);
  const palette = $derived(factionPalette(def.faction === 'M' ? 'N' : def.faction).colors);
  /** A face-down card shows no faction colour: in hot-seat the other player can see the backs of a hidden hand. */
  const BACK_COLOUR = 'var(--strong-line)';
  const gold = $derived(def.faction === 'M' && !hidden);
  const second = $derived(hidden ? BACK_COLOUR : gold ? factionPalette(def.colors[1]).colors.mid : palette.mid);
  const first = $derived(hidden ? BACK_COLOUR : gold ? factionPalette(def.colors[0]).colors.mid : palette.mid);
  const lines = $derived(size === 'full' ? cardText(def) : []);
  const hasPT = $derived(view.pow !== undefined && view.types.includes('creature'));
  const toughLeft = $derived(hasPT ? view.tou - (view.dmg || 0) : 0);
  const counterList = $derived(Object.entries(view.counters || {}).filter(([, n]) => n > 0));
  const name = $derived(view.name || def.name);
  /**
   * Command. Runs the card's click handler. A mouse click (detail > 0) then drops the focus: with the card still focused, Space
   * would click the card again instead of pressing the main button (the Aviary command registry leaves Space and Enter to a focused
   * button). A key press on the card (detail 0) keeps its focus, so keyboard users stay where they are.
   */
  function click(event) {
    const button = event.currentTarget;
    onclick(event);
    if (event.detail > 0) button.blur();
  }
  const aria = $derived(label || `${name}, ${typeLine(def)}${hasPT ? `, ${view.pow}/${view.tou}` : ''}${view.tapped ? ', tapped' : ''}`);
</script>

{#snippet face()}
  {#if hidden}
    <span class="back" aria-hidden="true"><iconify-icon icon="mdi:penguin"></iconify-icon></span>
  {:else}
    <span class="strip"><span class="name">{name}</span><span class="cost"><Symbols text={costTokens(def)} /></span></span>
    <span class="art">{@html artSvg(view.art, {width: '100%', height: '100%'})}</span>
    <span class="type"><span class="type-icon">{@html typeIcon(def.type, '100%')}</span><span class="type-text">{typeLine(def)}</span><span class="rarity" data-rarity={def.rarity} title={rarityName(def.rarity)}></span></span>
    {#if size === 'full'}
      <span class="rules">
        {#each lines as line}<span class="line"><Symbols text={line} /></span>{/each}
        {#if def.flavor}<span class="flavor">{def.flavor}</span>{/if}
      </span>
    {/if}
    {#if hasPT}<span class="pt" class:hurt={view.dmg > 0} class:boost={view.pow > def.pow || view.tou > def.tou}>{view.pow}/{view.dmg > 0 ? toughLeft : view.tou}</span>{/if}
    {#if counterList.length}<span class="counters">{#each counterList as [kind, n]}<span class="counter">{n} {kind === 'p1' ? '+1/+1' : kind}</span>{/each}</span>{/if}
    {#if view.tapped}<span class="flag tapped-flag" title="Tapped"><iconify-icon icon="mdi:chevron-right"></iconify-icon></span>{/if}
    {#if badge}<span class="badge">{badge}</span>{/if}
  {/if}
{/snippet}

{#if onclick}
  <button type="button" class="card {size}" class:selected class:targetable class:picked class:dim class:tapped={view.tapped} class:sick={view.sick} class:gold class:attacking={view.attacking} class:hidden
    style:--fc={first} style:--fc2={second} aria-label={aria} aria-pressed={selected || picked ? 'true' : undefined} onclick={click} onmouseenter={() => onhover?.(view)} onfocus={() => onhover?.(view)} data-oid={view.oid}>
    {@render face()}
  </button>
{:else}
  <div class="card {size}" class:selected class:targetable class:picked class:dim class:tapped={view.tapped} class:sick={view.sick} class:gold class:attacking={view.attacking} class:hidden
    style:--fc={first} style:--fc2={second} role="img" aria-label={aria} onmouseenter={() => onhover?.(view)} data-oid={view.oid}>
    {@render face()}
  </div>
{/if}

<style>
  .card {
    position: relative; display: block; flex: none; padding: var(--zero); margin: var(--zero); text-align: left; color: var(--text); font: inherit; cursor: default;
    border: var(--line-width) solid color-mix(in srgb, var(--fc) 70%, var(--strong-line)); border-radius: var(--card-radius); overflow: hidden;
    background: color-mix(in srgb, var(--fc) var(--card-tint), var(--panel));
  }
  button.card { cursor: pointer; }
  .gold { border-image: linear-gradient(135deg, var(--fc), var(--fc2)) 1; border-radius: var(--zero); }
  .tile { width: var(--tile-w); height: var(--tile-h); }
  .full { width: var(--full-w); height: var(--full-h); }
  :where(.card) > span { display: block; }
  .strip { display: flex; align-items: center; justify-content: space-between; gap: var(--space-small); height: var(--strip-h); padding: var(--zero) var(--space-small); background: color-mix(in srgb, var(--fc) var(--card-strip-tint), var(--panel)); border-bottom: var(--line-width) solid var(--line); }
  .name { min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--font-size-small); font-weight: var(--weight-strong); }
  .full .name { font-size: var(--font-size-normal); }
  .cost { flex: none; font-size: var(--font-size-small); white-space: nowrap; }
  .art { position: relative; height: var(--tile-art-h); background: var(--canvas); overflow: hidden; }
  .full .art { height: var(--full-art-h); }
  .art :global(svg) { display: block; width: var(--full); height: var(--full); }
  .type { display: flex; align-items: center; gap: var(--space-small); height: var(--strip-h); padding: var(--zero) var(--space-small); border-top: var(--line-width) solid var(--line); font-size: var(--font-size-small); color: var(--muted); background: color-mix(in srgb, var(--fc) var(--card-strip-tint), var(--panel)); }
  .type-icon { flex: none; width: var(--type-icon-size); height: var(--type-icon-size); }
  .type-icon :global(svg) { width: var(--full); height: var(--full); display: block; }
  .type-text { min-width: var(--zero); flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rarity { flex: none; width: var(--rarity-size); height: var(--rarity-size); transform: rotate(45deg); background: var(--rarity-common); }
  .rarity[data-rarity='uncommon'] { background: var(--rarity-uncommon); }
  .rarity[data-rarity='rare'] { background: var(--rarity-rare); }
  .rarity[data-rarity='mythic'], .rarity[data-rarity='legendary'] { background: var(--rarity-mythic); }
  .rules { display: flex; flex-direction: column; gap: var(--space-small); padding: var(--space-small); font-size: var(--font-size-small); line-height: var(--rules-line); overflow: hidden; }
  .flavor { color: var(--muted); font-style: italic; }
  .pt { position: absolute; right: var(--space-small); bottom: calc(var(--strip-h) + var(--space-small)); padding: var(--zero) var(--space-small); border: var(--line-width) solid var(--strong-line); border-radius: var(--card-radius); background: var(--panel); font-size: var(--font-size-normal); font-weight: var(--weight-strong); }
  .full .pt { bottom: var(--space-small); }
  .hurt { color: var(--bad); }
  .boost { color: var(--good); }
  .counters { position: absolute; left: var(--space-small); bottom: calc(var(--strip-h) + var(--space-small)); display: flex; flex-direction: column; gap: var(--line-width); }
  .counter { padding: var(--zero) var(--space-small); background: var(--accent); color: var(--accent-contrast); font-size: var(--font-size-small); border-radius: var(--card-radius); }
  .flag { position: absolute; top: calc(var(--strip-h) + var(--space-small)); right: var(--space-small); display: grid; place-items: center; width: var(--icon-size); height: var(--icon-size); background: var(--panel); border: var(--line-width) solid var(--strong-line); border-radius: var(--full); }
  .badge { position: absolute; top: calc(var(--strip-h) + var(--space-small)); left: var(--space-small); padding: var(--zero) var(--space-small); background: var(--accent); color: var(--accent-contrast); font-size: var(--font-size-small); font-weight: var(--weight-strong); border-radius: var(--card-radius); }
  .back { display: grid; place-items: center; width: var(--full); height: var(--full); color: var(--muted); font-size: var(--back-icon); background: repeating-linear-gradient(135deg, var(--panel), var(--panel) var(--space-small), var(--raised) var(--space-small), var(--raised) calc(2 * var(--space-small))); }
  .hidden { background: var(--panel); }
  .tapped { filter: saturate(var(--tapped-saturation)); }
  .tapped .art { opacity: var(--tapped-opacity); }
  .sick .strip::after { content: 'zz'; margin-left: var(--space-small); color: var(--muted); font-size: var(--font-size-small); }
  .dim { opacity: var(--dim-opacity); }
  .selected { outline: calc(2 * var(--line-width)) solid var(--accent); outline-offset: calc(-1 * var(--line-width)); z-index: var(--sticky-layer); }
  .targetable { outline: calc(2 * var(--line-width)) dashed var(--warn); outline-offset: calc(-1 * var(--line-width)); }
  .picked { outline: calc(2 * var(--line-width)) solid var(--good); outline-offset: calc(-1 * var(--line-width)); }
  .attacking { box-shadow: 0 calc(-1 * var(--space-small)) 0 var(--bad); }
  button.card:hover, button.card:focus { border-color: var(--accent); z-index: var(--sticky-layer); }
</style>
