<!--
  A linking book (a picture of another world you can touch) or a journal page. The book opened in the world first (ages/bookrig.js); this is the open
  book seen close: leather binding in the Age's colours, the Age's name and text on the left page, the live view of the destination in a frame on the right page (touch it to link). The pages
  riffle over and the picture lights up from dark with a faint glow. Closing the screen closes the book in the world.
-->
<script>
  import {onMount, onDestroy} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {ageById} from "../game/ages/catalog.js";
  import {PANEL_W, PANEL_H} from "../game/ages/preview.js";

  let {game, id = null, lectern = false, note = null, onclose} = $props();
  let modal;
  let canvas = $state();  // bound inside an {#if}, so it must be reactive
  const age = $derived(id ? ageById(id) : null);
  const here = $derived(id === (game.ages.id ?? "home"));
  const carried = $derived(!!id && game.inventory.count(`book_${id}`) > 0);
  const title = $derived(note ? note.title : age ? `Linking Book: ${age.name}` : "Book");

  onMount(() => { modal.open(); if (id) game.ages.openPreview(id, canvas); });
  onDestroy(() => { game.ages.closePreview(); game.ages.bookClosed(); });
  export const close = () => modal.close();

  /** Command. Touching the picture links you to the destination and closes the book. */
  function touch() {
    if (here) { game.say("You are already here"); return; }
    modal.close();
    game.ages.link(id);
  }
  /** Command. Copies the lectern's book into the pack. */
  function take() { game.ages.takeBook(id); }
</script>

<Modal bind:this={modal} {title} class="wide" cancel="Close" {onclose}>
  {#if note}
    <div class="plain-body book-text"><p>{note.text}</p></div>
  {:else if age}
    <div class="book-spread" style="--book-leather: {age.cover}; --book-trim: {age.trim}">
      <div class="book-page book-left plain-body book-text">
        <p class="book-kind">Linking Book</p>
        <h2 class="book-name">{age.name}</h2>
        <p class="book-blurb">{age.blurb}</p>
        {#each age.pages as page}<p>{page}</p>{/each}
        {#if lectern && !carried}
          <span class="joined-controls"><button class="theme-control" type="button" use:squares={{min: 4}} onclick={take}>Take this book</button></span>
        {:else if lectern}<p class="note">This book is in your pack.</p>{/if}
      </div>
      <div class="book-page book-right">
        <div class="book-plate">
          <button class="book-panel" type="button" onclick={touch} aria-label={`Touch the picture to link to ${age.name}`}>
            <canvas bind:this={canvas} width={PANEL_W} height={PANEL_H}></canvas>
            <span class="book-hint">{here ? "You are here" : "Touch the picture"}</span>
          </button>
          <p class="book-caption">{age.name}</p>
        </div>
      </div>
      {#each [0, 1, 2] as leaf}<i class="book-leaf" style="--leaf: {leaf}"></i>{/each}
    </div>
  {/if}
</Modal>
