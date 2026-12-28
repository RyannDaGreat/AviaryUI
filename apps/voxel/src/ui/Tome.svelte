<!--
  A book you took off a shelf: a recipe book, a handbook or a book of lore. Two pages side by side in the book's own leather and trim, with the
  buttons (and the arrow keys) to turn the pages and a box to jump to a page. Each turn plays a leaf over the spread, the page sound, and flips a
  leaf of the book in the hand too (game.tomes.turned). Closing the screen closes the book in the world.
-->
<script>
  import {onMount, onDestroy} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {tomeById, KINDS} from "../game/tomes/catalog.js";
  import {spellById} from "../game/magic/spells.js";

  let {game, id, onclose} = $props();
  let modal;
  const tome = tomeById(id), kind = KINDS[tome.kind];
  /** The pages, written when the book opens (recipe books read the recipe table as it is now). */
  const pages = game.tomes.pages(id);
  /** Index of the left page of the spread (always even). */
  let at = $state(0);
  /** Which way the last turn went (1 forward, -1 back) and how many turns so far: the keyed leaf restarts its animation on each. */
  let way = $state(1), turns = $state(0);
  let jump = $state("1");
  const last = Math.max(0, pages.length - 1);
  /** Spellbooks only: whether every spell of the book is known (creative mode knows all), and whether the last page is showing (the Learn button works there). */
  let learned = $state(Boolean(tome.spells) && tome.spells.every(id => game.magic.knows(id)));
  const onLastPage = $derived(at + 1 >= last);
  /** Command. The Learn button: the player learns every spell of the book. */
  function learn() { game.magic.learn(tome.spells); learned = true; }
  const left = $derived(pages[at]), right = $derived(pages[at + 1]);

  onMount(() => { modal.open(); document.activeElement?.blur(); }); // the dialog focuses the page box; the arrow keys must not land in it
  onDestroy(() => game.ages.bookClosed());
  export const close = () => modal.close();

  /** Command. Turns to the spread holding page index `to` (clamped to the book); plays the leaf and the sounds when the spread changes. */
  function go(to) {
    const next = Math.min(Math.max(0, to), last) & ~1;
    if (next === at) { jump = String(at + 1); return; }
    way = next > at ? 1 : -1; turns++;
    at = next; jump = String(at + 1);
    game.tomes.turned(way);
  }
  /** Command. The jump box: a page number from 1. */
  function jumpTo() { const n = Number.parseInt(jump, 10); if (Number.isFinite(n)) go(n - 1); else jump = String(at + 1); }
  /** Command. Arrow keys and page keys turn the page. */
  function key(e) {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === "ArrowRight" || e.key === "PageDown") { go(at + 2); e.preventDefault(); }
    if (e.key === "ArrowLeft" || e.key === "PageUp") { go(at - 2); e.preventDefault(); }
  }
</script>

<svelte:window onkeydown={key} />

<Modal bind:this={modal} title={tome.title} class="wide" cancel="Close" {onclose}>
  <div class="book-spread" style="--book-leather: {tome.cover}; --book-trim: {kind.trim}">
    {#each [left, right] as page, side}
      <div class="book-page book-text tome-page" class:book-left={side === 0} class:book-right-text={side === 1}>
        {#if page}
          <p class="book-blurb">{page.title}</p>
          {#each page.lines as line}<p>{line}</p>{/each}
          <span class="note tome-number">{at + side + 1}</span>
        {/if}
      </div>
    {/each}
    {#key turns}{#if turns}<i class="book-leaf tome-leaf" class:tome-back={way < 0} style="--leaf: 0"></i>{/if}{/key}
  </div>
  <div class="joined-controls tome-bar">
    <button class="theme-control" type="button" use:squares={{min: 2}} disabled={at <= 0} onclick={() => go(at - 2)} aria-label="Previous pages">Back</button>
    <label class="tome-jump">Page <input type="number" min="1" max={pages.length} bind:value={jump} onchange={jumpTo} aria-label="Go to page" /> of {pages.length}</label>
    <button class="theme-control" type="button" use:squares={{min: 2}} disabled={at + 2 > last} onclick={() => go(at + 2)} aria-label="Next pages">Next</button>
  </div>
  {#if tome.spells}
    <div class="joined-controls tome-bar">
      <button class="theme-control" type="button" use:squares={{min: 3}} disabled={learned || !onLastPage} onclick={learn} title={onLastPage ? "" : "Read to the last page first"}>{learned ? "Learned" : `Learn ${tome.spells.map(id => spellById(id).name).join(" and ")}`}</button>
    </div>
  {/if}
</Modal>
