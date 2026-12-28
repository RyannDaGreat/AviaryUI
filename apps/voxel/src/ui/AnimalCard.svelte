<!-- The info card of a creature (right click on it; farm/runtime.js `hud`): its name, how it treats you, a line about it and what you can do with it. While riding, a pill shows the mount's numbers. -->
<script>
  /** @type {{card: {title: string, temper: string, temperWord: string, temperNote: string, danger: string, flavour: string, uses: string[], health: number, maxHealth: number, states: string[]}|null, mount: {name: string, speed: number, reach: number}|null}} */
  let {card, mount} = $props();
</script>

{#if card}
<div class="animal-card" role="status" aria-label="Creature">
  <div class="card-head">
    <strong class="card-title">{card.title}</strong>
    <span class="card-temper {card.temper}">{card.temperWord}</span>
  </div>
  <div class="card-line note">{card.temperNote}{card.danger ? `. ${card.danger}` : ""}</div>
  {#if card.states.length}<div class="card-line">{card.states.join(", ")}</div>{/if}
  {#if card.flavour}<div class="card-line card-flavour">{card.flavour}</div>{/if}
  {#each card.uses as use (use)}<div class="card-line">{use}</div>{/each}
  <div class="card-line note">Health {Math.ceil(card.health)} of {card.maxHealth}</div>
</div>
{/if}
{#if mount}<div class="hud-pill mount-pill" role="status" aria-label="Riding">Riding {mount.name}: speed {mount.speed.toFixed(1)}, jumps {mount.reach.toFixed(1)} blocks. Shift gets off</div>{/if}

<style>
  :global(:root) {
    --card-width: calc(11 * var(--toolbar-height));  /* the longest use line fits on two rows */
    --color-passive: #5fbf4a;
    --color-neutral: #e0b020;
    --color-hostile: #d83a30;
  }
  .animal-card { position: absolute; right: var(--hud-gap); top: calc(2 * var(--toolbar-height)); width: var(--card-width); max-height: calc(100% - 8 * var(--toolbar-height)); overflow: hidden; display: flex; flex-direction: column; gap: var(--space-medium); padding: var(--space-medium) var(--space-large); background: var(--panel); box-shadow: var(--frame-notch), var(--frame-bevel); font-size: var(--font-size-normal); pointer-events: none; }
  .mount-pill { position: absolute; left: 50%; bottom: calc(var(--hud-gap) + 4 * var(--toolbar-height)); transform: translateX(-50%); white-space: nowrap; }
  .card-head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-large); }
  .card-title { font-size: var(--font-size-large, var(--font-size-normal)); }
  .card-temper { padding: var(--zero) var(--space-medium); box-shadow: inset 0 0 0 var(--line-width) currentColor; }
  .card-temper.passive { color: var(--color-passive); }
  .card-temper.neutral { color: var(--color-neutral); }
  .card-temper.hostile { color: var(--color-hostile); }
  .card-line { overflow-wrap: anywhere; }
  .card-flavour { color: var(--muted); font-style: italic; }
  .note { color: var(--muted); font-size: var(--font-size-small); }
</style>
