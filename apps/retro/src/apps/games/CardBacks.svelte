<!--
  Patience > Deck...: pick a card back. Answers the back's id. A double-click picks and closes.
  Inputs (win.args): back (the current back's id), mono (draw one-bit, for Pebble)
-->
<script>
  import {untrack} from "svelte";
  import GameDialog from "./GameDialog.svelte";
  import {BACKS, backSprite, CARD_W, CARD_H} from "./cardArt.js";
  import {drawSprite} from "./pixels.js";

  let {os, win} = $props();
  const mono = untrack(() => win.args.mono);
  let back = $state(untrack(() => win.args.back));

  /** Command (attachment). Paints a back design into its canvas. */
  function paint(design) {
    return canvas => { drawSprite(canvas.getContext("2d"), backSprite(design), 0, 0, {mono}); };
  }

  /** Command. A double-click: picks this back and closes. */
  function pick(design) {
    win.args.resolve(design);
    os.close(win.id);
  }
</script>

<GameDialog {os} {win} value={() => back}>
  <p class="msg">Select a card back:</p>
  <div class="grid" role="radiogroup" aria-label="Card backs">
    {#each BACKS as design (design.id)}
      <button type="button" class={["back", {sel: back === design.id}]} role="radio" aria-checked={back === design.id} aria-label={design.name}
        data-tip={design.name} onclick={() => { back = design.id; }} ondblclick={() => pick(design.id)}>
        <canvas width={CARD_W} height={CARD_H} {@attach paint(design.id)}></canvas>
      </button>
    {/each}
  </div>
</GameDialog>

<style>
  .msg { margin: 0; }
  .grid { --gap: 8px; --ring: 3px; display: grid; grid-template-columns: repeat(3, auto); gap: var(--gap); }
  .back { padding: var(--ring); border: 0; background: none; line-height: 0; }
  .back.sel { box-shadow: inset 0 0 0 var(--ring) var(--r-select); }
  .back:focus-visible { outline: 1px dotted var(--r-text); }
  canvas { display: block; image-rendering: pixelated; }
</style>
