<!--
  GameCard: one game in the library. The whole card is a link to the play view (or calls onopen); the star toggles the favourite.
  Layout (top to bottom): cover, title, authors and year, portal, description, then a one-square foot with the genre and the star.
  Cards sit in a grid whose cards overlap by one line (see Library.svelte), so every seam is a single stroke.
-->
<script>
  import {coverUrl} from "../data/catalog.js";
  import {hashFor} from "../lib/router.svelte.js";
  import {isFavourite, toggleFavourite, library} from "../lib/state.svelte.js";

  let {game, onopen = null, active = false} = $props();
  const cover = $derived(coverUrl(game));
  const played = $derived(library.history[game.id]);
  const fav = $derived(isFavourite(game.id));

  /** Command. In a collection the card swaps the theatre's game instead of leaving the page. */
  function open(event) {
    if (!onopen) return;
    event.preventDefault();
    onopen(game);
  }
</script>

<article class="card" class:active data-game={game.id}>
  <a class="open" href={hashFor("play", game.id)} onclick={open} aria-label={`Play ${game.title}`}>
    <span class="cover">
      {#if cover}<img src={cover} alt="" loading="lazy" decoding="async" width="480" height="360" />{:else}<span class="no-cover">{game.title}</span>{/if}
      {#if game.ruffle === "partial"}<span class="flag" title="Partly works in Ruffle">Partial</span>{/if}
    </span>
    <span class="text">
      <span class="title">{game.title}</span>
      <span class="byline">{game.authors.join(", ")} · {game.year}</span>
      <span class="portal">{game.portal}</span>
      <span class="blurb">{game.description}</span>
    </span>
  </a>
  <div class="foot">
    <span class="genre">{game.genre}</span>
    {#if played}<span class="plays" title={`Opened ${played.plays} time${played.plays === 1 ? "" : "s"}`}><iconify-icon icon="mdi:history"></iconify-icon>{played.plays}</span>{/if}
    <button class="star" class:on={fav} type="button" aria-pressed={fav} aria-label={fav ? `Remove ${game.title} from favourites` : `Add ${game.title} to favourites`} title="Favourite" onclick={() => toggleFavourite(game)}>
      <iconify-icon icon={fav ? "mdi:star" : "mdi:star-outline"}></iconify-icon>
    </button>
  </div>
</article>

<style>
  .card { position: relative; display: flex; flex-direction: column; background: var(--panel); border: var(--line-width) solid var(--line); margin: var(--zero) calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) var(--zero); min-width: var(--zero); }
  .card:hover, .card:focus-within, .card.active { z-index: var(--sticky-layer); border-color: var(--strong-line); }
  .card.active { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  .open { flex: 1; display: flex; flex-direction: column; color: inherit; text-decoration: none; min-height: var(--zero); outline: none; }
  .open:hover { background: var(--hover); }
  .cover { position: relative; display: block; aspect-ratio: 4 / 3; background: var(--canvas); overflow: hidden; border-bottom: var(--line-width) solid var(--line); }
  .cover img { display: block; width: var(--full); height: var(--full); object-fit: cover; }
  .no-cover { display: grid; place-items: center; height: var(--full); padding: var(--space-medium); text-align: center; color: var(--muted); }
  .flag { position: absolute; left: var(--zero); bottom: var(--zero); padding: var(--zero) var(--text-inset); height: calc(var(--toolbar-height) / 2); display: flex; align-items: center; background: var(--panel); border-top: var(--line-width) solid var(--line); border-right: var(--line-width) solid var(--line); color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .text { display: flex; flex-direction: column; gap: var(--space-small); padding: var(--space-medium); flex: 1; min-width: var(--zero); }
  .title { font-family: var(--font-label); font-size: var(--font-size-normal); color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .byline, .portal { font-size: var(--font-size-small); color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .portal { text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .blurb { font-size: var(--font-size-small); color: var(--text); display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.4; min-height: calc(3 * 1.4em); }  /* three lines on every card, so rows align */
  .foot { display: flex; align-items: center; height: var(--toolbar-height); border-top: var(--line-width) solid var(--line); flex: none; }
  .genre { flex: 1; padding: var(--zero) var(--text-inset); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .plays { display: flex; align-items: center; gap: var(--space-small); padding: var(--zero) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); font-family: var(--font-code); }
  .star { width: var(--toolbar-height); align-self: stretch; margin: calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) var(--zero); border: var(--line-width) solid var(--line); background: var(--panel); display: grid; place-items: center; cursor: pointer; flex: none; position: relative; }
  .star:hover, .star:focus { background: var(--hover); border-color: var(--strong-line); z-index: var(--sticky-layer); outline: none; }
  .star.on { color: var(--accent); }
  .star iconify-icon { transform: scale(var(--button-icon-scale)); }
</style>
