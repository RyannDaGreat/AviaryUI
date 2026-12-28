<!-- The zone card (owner msg 270): a small toast at the top left, shown for about 3 s when the player enters another zone (bestiary/runtime.js hud).
     Line one is the zone's name, line two its rating word, and a thin strip under both fills as far as the rating goes, in the rating's colour. -->
<script>
  /**
   * @type {{zone: {name: string, danger: number, max: number, word: string, color: string, alpha: number}, lift: number}}
   * alpha: opacity 0..1 (the game fades it in and out, see bestiary/runtime.js hud); lift: px of the top-left HUD already used above it (Hud.svelte).
   */
  let {zone, lift = 0} = $props();
</script>

<div class="zone-card" role="status" aria-label="Danger zone" style:--zone-color={zone.color} style:--zone-fill="{(100 * zone.danger) / zone.max}%" style:opacity={zone.alpha} style:top={lift ? `calc(${lift}px + var(--space-medium))` : null}>
  <span class="zone-name">{zone.name}</span>
  <span class="zone-rating">{zone.word}, danger {zone.danger} of {zone.max}</span>
</div>

<style>
  :global(:root) {
    --zone-max-width: calc(11 * var(--toolbar-height));  /* a long name is cut short with an ellipsis rather than reaching toward the centre of the view */
    --zone-rule: calc(var(--line-width) * 2);  /* the thin strip under the text: its track and its fill */
  }
  .zone-card { position: absolute; left: var(--hud-gap); top: var(--hud-gap); max-width: min(var(--zone-max-width), 40%); display: flex; flex-direction: column; gap: var(--space-small); padding: var(--space-small) var(--space-medium); background: var(--panel); box-shadow: var(--frame-notch), var(--frame-bevel); pointer-events: none; }
  .zone-name { font-size: var(--font-size-normal); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-shadow: var(--text-drop); }
  .zone-rating { color: var(--zone-color); font-size: var(--font-size-small); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .zone-card::after { content: ""; height: var(--zone-rule); background: linear-gradient(to right, var(--zone-color) var(--zone-fill), var(--line) var(--zone-fill)); }
</style>
