<!--
  GameRow: one game as a row of the list layout. Columns line up down the list: cover, title with description, authors, year, portal, genre, star.
-->
<script>
  import {coverUrl} from "../data/catalog.js";
  import {hashFor} from "../lib/router.svelte.js";
  import {isFavourite, toggleFavourite} from "../lib/state.svelte.js";

  let {game, onopen = null, active = false} = $props();
  const cover = $derived(coverUrl(game));
  const fav = $derived(isFavourite(game.id));

  /** Command. In a collection the row swaps the theatre's game instead of leaving the page. */
  function open(event) {
    if (!onopen) return;
    event.preventDefault();
    onopen(game);
  }
</script>

<article class="row" class:active data-game={game.id}>
  <a class="open" href={hashFor("play", game.id)} onclick={open} aria-label={`Play ${game.title}`}>
    <span class="cover">{#if cover}<img src={cover} alt="" loading="lazy" decoding="async" width="480" height="360" />{/if}</span>
    <span class="main"><span class="title">{game.title}</span><span class="blurb">{game.description}</span></span>
    <span class="cell authors">{game.authors.join(", ")}</span>
    <span class="cell year">{game.year}</span>
    <span class="cell portal">{game.portal}</span>
    <span class="cell genre">{game.genre}</span>
  </a>
  <button class="star" class:on={fav} type="button" aria-pressed={fav} aria-label={fav ? `Remove ${game.title} from favourites` : `Add ${game.title} to favourites`} title="Favourite" onclick={() => toggleFavourite(game)}>
    <iconify-icon icon={fav ? "mdi:star" : "mdi:star-outline"}></iconify-icon>
  </button>
</article>

<style>
  .row { position: relative; display: flex; background: var(--panel); border: var(--line-width) solid var(--line); margin-bottom: calc(-1 * var(--line-width)); height: calc(2 * var(--toolbar-height)); }
  .row:hover, .row:focus-within, .row.active { z-index: var(--sticky-layer); border-color: var(--strong-line); }
  .row.active { box-shadow: inset calc(-1 * var(--line-width)) var(--zero) var(--accent); }
  .open { flex: 1; display: grid; grid-template-columns: calc(2 * var(--toolbar-height) * 4 / 3 - var(--line-width)) minmax(var(--zero), 1fr) var(--col-author) var(--col-year) var(--col-portal) var(--col-genre); align-items: center; color: inherit; text-decoration: none; outline: none; min-width: var(--zero); }
  .open:hover { background: var(--hover); }
  .cover { display: block; background: var(--canvas); border-right: var(--line-width) solid var(--line); margin-top: calc(-1 * var(--line-width)); margin-bottom: calc(-1 * var(--line-width)); height: calc(var(--full) + 2 * var(--line-width)); }  /* the picture spans the row's whole height, over its top and bottom lines */
  .cover img { display: block; width: var(--full); height: var(--full); object-fit: cover; }
  .main { display: flex; flex-direction: column; gap: var(--space-small); padding: var(--zero) var(--space-medium); min-width: var(--zero); }
  .title { font-family: var(--font-label); font-size: var(--font-size-normal); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .blurb { font-size: var(--font-size-small); color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cell { padding: var(--zero) var(--space-small); font-size: var(--font-size-small); color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .year { font-family: var(--font-code); }
  .genre { text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .star { width: var(--toolbar-height); align-self: stretch; margin: calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) var(--zero); border: var(--line-width) solid var(--line); background: var(--panel); display: grid; place-items: center; cursor: pointer; flex: none; position: relative; }
  .star:hover, .star:focus { background: var(--hover); border-color: var(--strong-line); z-index: var(--sticky-layer); outline: none; }
  .star.on { color: var(--accent); }
  .star iconify-icon { transform: scale(var(--button-icon-scale)); }
  /* media queries cannot read custom properties: this is the app's narrow width (viewport.svelte.js: 24 squares) */
  @media (max-width: 940px) { .open { grid-template-columns: calc(2 * var(--toolbar-height) * 4 / 3 - var(--line-width)) minmax(var(--zero), 1fr) var(--col-year); } .authors, .portal, .genre { display: none; } }
</style>
