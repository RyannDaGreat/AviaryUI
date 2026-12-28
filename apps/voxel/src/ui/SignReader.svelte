<!-- The reading view: a sign, board, plaque, name or vehicle plate shown big, in the colours of the board in the world, with its picture and a speaker button that reads it aloud. Shows the exact words the world shows (game/signs/text.js). -->
<script>
  import {onMount, onDestroy} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {STYLES} from "../game/signs/layout.js";
  import {viewOf} from "../game/signs/text.js";
  import {shopIconCanvas} from "../game/shops/signicon.js";

  let {game, sign, onclose, onedit} = $props();
  let modal, iconCanvas = $state(), words = $state(), speaking = $state(false);
  const view = $derived(viewOf(sign));
  /** The board's colours: the table the world's signs are painted from; people and vehicles take the plaque look. */
  const look = $derived(sign.colors ?? STYLES[sign.style] ?? STYLES.plaque);
  /** Browsers without a speech voice have no `speechSynthesis`: then the speaker is not drawn and a line says why (a reported absence, never a silent one). */
  const canSpeak = typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";
  onMount(() => { modal.open(); fit(); document.fonts.ready.then(fit); }); // the first fit waits until the dialog shows (a closed dialog measures 0 high)
  onDestroy(() => { if (canSpeak) speechSynthesis.cancel(); });
  export const close = () => modal.close();

  /** Command. Reads the words aloud with the browser's voice; pressing it again while it talks stops it. */
  function speak() {
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); speaking = false; return; }
    const say = new SpeechSynthesisUtterance(view.spoken);
    say.onend = say.onerror = () => { speaking = false; };
    speaking = true;
    speechSynthesis.speak(say);
  }

  /** Biggest title size in art pixels per font pixel, and the smallest: the title shrinks one step at a time until all the words fit the view without scrolling; below the smallest it scrolls. */
  const TITLE_SCALES = [5, 4, 3, 2];
  /** The other lines are this many steps smaller than the title, at least 1 (the font's own pixel size). */
  const LINE_STEP = 2;
  /** Command. Sets the biggest title size at which nothing overflows. */
  function fit() {
    if (!words?.clientHeight) return; // not laid out yet (the dialog is closed): the effect below and the open handler call it again
    const body = words.closest(".body"); // the dialog body scrolls when its content is taller than the window allows: that is what "does not fit" means
    for (const scale of TITLE_SCALES) {
      words.style.setProperty("--sign-title-scale", scale);
      words.style.setProperty("--sign-line-scale", Math.max(1, scale - LINE_STEP));
      if (words.scrollHeight <= words.clientHeight && body.scrollHeight <= body.clientHeight) break;
    }
  }
  /** Command. Fits the words when they change, and again once the pixel face has loaded (the first measure may use a fallback face of another width). */
  $effect(() => {
    if (!words) return;
    view; // refit when the words change
    fit();
  });

  /** Command. Paints the shop emblem (an item picture) the sign shows, crisp. */
  $effect(() => {
    if (!iconCanvas || !view.icon) return;
    const ctx = iconCanvas.getContext("2d"), src = shopIconCanvas(view.icon);
    iconCanvas.width = src.width; iconCanvas.height = src.height;
    ctx.imageSmoothingEnabled = false; ctx.drawImage(src, 0, 0);
  });
</script>

<Modal bind:this={modal} title="Sign" class="wide" cancel="Close" {onclose}>
  <div class="sign-board" style:--board-bg={look.bg} style:--board-fg={look.fg} style:--board-edge={look.edge}>
    <div class="sign-picture" aria-hidden="true">
      {#if view.icon}<canvas bind:this={iconCanvas}></canvas>{:else}<iconify-icon icon={view.picture}></iconify-icon>{/if}
    </div>
    <div class="sign-words" bind:this={words}>
      <p class="sign-title">{view.title}</p>
      {#each view.rest as line}<p class="sign-line">{line}</p>{/each}
    </div>
  </div>
  {#if !canSpeak}<p class="sign-novoice"><iconify-icon icon="mdi:volume-off"></iconify-icon> This browser has no voice to read aloud.</p>{/if}
  {#snippet start()}
    {#if canSpeak}<button class="theme-control sign-speaker" class:on={speaking} type="button" use:squares={{min: 2}} aria-label="Read aloud" onclick={speak}><iconify-icon icon="mdi:volume-high"></iconify-icon></button>{/if}
    {#if sign.edit}<button class="theme-control" type="button" use:squares={{min: 2}} aria-label="Write on the sign" onclick={() => onedit(sign.edit)}><iconify-icon icon="mdi:pencil"></iconify-icon></button>{/if}
  {/snippet}
</Modal>
