<!-- One picture of a Field Guide entry: an item icon from the sheet, an icon name, or (big) a creature portrait. <GuidePic {pic} {sheet} {game} big /> -->
<script>
  import ItemIcon from "./ItemIcon.svelte";
  import {creaturePortrait} from "../game/sundries/portrait.js";

  let {pic, sheet, game, big = false, name = ""} = $props();
  /** The creature portrait is drawn by the game's renderer, one picture per creature the first time it is shown, then cached (sundries/portrait.js): only the one entry on show costs anything. */
  const portrait = $derived(big && pic.creature ? creaturePortrait(game.renderer.gl, pic.creature) : null);
</script>

<span class="pic" class:big>
  {#if portrait}<img src={portrait} alt={name} />
  {:else if pic.item}<ItemIcon {sheet} id={pic.item} />
  {:else if pic.icon}<iconify-icon icon={pic.icon}></iconify-icon>{/if}
</span>

<style>
  .pic { display: inline-flex; align-items: center; justify-content: center; width: var(--guide-pic); height: var(--guide-pic); flex: none; font-size: var(--guide-pic); }
  .pic.big { width: var(--guide-pic-big); height: var(--guide-pic-big); font-size: var(--guide-pic-big); }
  .pic :global(canvas), .pic img { width: var(--full); height: var(--full); image-rendering: pixelated; }
</style>
