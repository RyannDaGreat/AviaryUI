<!--
  The name card of an Age: shown once, the first time you arrive in it (ages/manager.js titleCard). The Age's name in display type with a rule in the
  book's trim colour, and its one-line blurb under it. It fades in, stays, fades out, then tells its owner (App.svelte) to remove it.
-->
<script>
  /** @type {{card: {kicker?: string, name: string, blurb: string, trim: string}, ondone: () => void}} kicker: the small line over the name ("Level 2": a Backrooms level, liminal/guide/levels.js levelCard) */
  let {card, ondone} = $props();
</script>

<div class="age-title" role="status" aria-label={`Arrived in ${card.name}`} style:--title-trim={card.trim} onanimationend={ondone}>
  {#if card.kicker}<p class="age-title-kicker">{card.kicker}</p>{/if}
  <h1 class="age-title-name">{card.name}</h1>
  <p class="age-title-blurb">{card.blurb}</p>
</div>

<style>
  :global(:root) {
    --age-title-time: 5s; --age-title-rule: calc(2 * var(--px)); --age-title-top: 22%;  /* the whole card: fade in, hold, fade out; the rule under the name; how far down the view it hangs */
    --age-title-kicker-opacity: 0.7; --age-title-size: calc(2.5 * var(--font-size-display)); --age-title-wide: 80%; --age-title-backing: 70%;
  }
  .age-title { position: absolute; left: var(--zero); right: var(--zero); top: var(--age-title-top); display: flex; flex-direction: column; align-items: center; gap: var(--space-medium); pointer-events: none; text-align: center; padding: var(--space-large) var(--zero); background: color-mix(in srgb, var(--panel) var(--age-title-backing), transparent); animation: age-title-show var(--age-title-time) ease-in-out both; }
  .age-title-name { margin: var(--zero); font-family: var(--font-display); font-size: var(--age-title-size); color: var(--text); text-shadow: var(--text-drop); padding: var(--zero) var(--space-large) var(--space-small); border-bottom: var(--age-title-rule) solid var(--title-trim); }
  .age-title-kicker { margin: var(--zero); font-size: var(--font-size-display); color: var(--text); text-shadow: var(--text-drop); opacity: var(--age-title-kicker-opacity); }
  .age-title-blurb { margin: var(--zero); max-width: var(--age-title-wide); font-size: var(--font-size-display); color: var(--text); text-shadow: var(--text-drop); }
  @keyframes age-title-show { 0% { opacity: 0; } 15% { opacity: 1; } 75% { opacity: 1; } 100% { opacity: 0; } }
</style>
