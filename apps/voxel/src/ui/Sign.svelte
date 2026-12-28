<!-- Edit the text of a sign: any amount of text in the sign's pixel font. Enter starts a new line; long text wraps and gets smaller on the board (the preview shows how). -->
<script>
  import {onMount, untrack} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {blocks} from "../game/blocks.js";
  import {SIGN_INK, textBitmap} from "../game/signals/font.js";

  let {game, sign, onclose} = $props();
  let modal, preview = $state();
  let text = $state(untrack(() => sign.lines.join("\n"))); // the dialog edits a copy of the text the sign had when it opened
  const def = $derived(blocks[game.world.getBlock(sign.x, sign.y, sign.z)]);
  const board = $derived(def.decor.planes[0]);
  onMount(() => modal.open());
  export const close = () => modal.close();

  /** Command. Writes the text on the sign and closes the dialog. */
  function done() {
    game.signals.setSignText(sign.x, sign.y, sign.z, text.split("\n"));
    modal.close();
  }

  /** Command. Paints the preview canvas: the board colour and the text bitmap the sign will show, one canvas pixel per font pixel. */
  function paint(canvas, lines) {
    const bits = textBitmap(lines, board.w / board.h), ctx = canvas.getContext("2d");
    canvas.width = bits.width; canvas.height = bits.height;
    ctx.fillStyle = def.color; ctx.fillRect(0, 0, bits.width, bits.height);
    ctx.fillStyle = `rgb(${SIGN_INK.join(",")})`;
    bits.on.forEach((lit, i) => { if (lit) ctx.fillRect(i % bits.width, Math.floor(i / bits.width), 1, 1); });
  }

  $effect(() => { if (preview) paint(preview, text.split("\n")); });
</script>

<Modal bind:this={modal} title="Sign" cancel="Cancel" {onclose}>
  <div class="sign-edit">
    <canvas class="sign-preview" bind:this={preview} aria-label="How the sign will look"></canvas>
    <textarea class="sign-text" aria-label="Sign text" bind:value={text} spellcheck="false" autocomplete="off"
      onkeydown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); done(); } }}></textarea>
    <p class="sign-hint">Enter starts a new line. Ctrl+Enter writes it. Long text wraps and gets smaller.</p>
  </div>
  {#snippet actions()}
    <button class="theme-control bar-primary" type="button" use:squares={{min: 3}} onclick={done}>Done</button>
  {/snippet}
</Modal>

<style>
  .sign-edit { display: flex; flex-direction: column; gap: var(--space-small); }
  .sign-preview { width: var(--full); image-rendering: pixelated; border: var(--line-width) solid var(--strong-line); }
  .sign-text { height: calc(var(--toolbar-height) * 4); resize: vertical; border: var(--line-width) solid var(--strong-line); outline: none; background: transparent; padding: var(--text-inset); text-transform: uppercase; }
  .sign-text:focus { border-color: var(--accent); }
  .sign-hint { margin: var(--zero); color: var(--muted); }
</style>
