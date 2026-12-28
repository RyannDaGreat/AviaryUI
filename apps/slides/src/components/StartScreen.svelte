<!--
  StartScreen — the first screen when the app opens: one large tile per built-in demo (its first slide, name and one
  line), a row to open a deck from the computer, and a tile per theme (its title slide) for a new blank deck.
  Escape, an outside click or Close keep the blank deck the app started with. `?nostart` in the URL skips it (for
  scripted checks that drive the editor directly).
-->
<script>
  import {onMount, tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import SlideView from "../lib/render/SlideView.svelte";
  import {DEMOS} from "../lib/demos/index.js";
  import {THEMES} from "../lib/model/themes.js";
  import {newDeck} from "../lib/model/deck.js";
  import {loadDeck, toast} from "../lib/state/app.svelte.js";
  import {openDemo} from "./actions.js";
  import {openDeck} from "../io/files.svelte.js";

  let modal = $state();
  let previews = $state({});  // demo id -> its built deck, shown as the tile's thumbnail once ready
  let demoWidth = $state(0), themeWidth = $state(0);  // thumbnail widths in CSS pixels, measured from the first tile of each grid

  /**
   * Pure function. A new deck in a theme with its title slide filled with the theme's name, for the theme tile.
   *
   * @param {object} theme - a THEMES entry
   * @returns {object}
   *
   * @example // themePreview(THEMES[0]).slides[0].elements[0].text.paragraphs[0].runs[0].text === "Aurora"
   */
  function themePreview(theme) {
    const deck = newDeck(theme.id);
    const [title, subtitle] = deck.slides[0].elements;
    title.text.paragraphs[0].runs[0].text = theme.name;
    subtitle.text.paragraphs[0].runs[0].text = `${theme.fonts.heading} / ${theme.fonts.body}`;
    return deck;
  }
  const themeDecks = THEMES.map(theme => ({theme, deck: themePreview(theme)}));

  /** Command. Open a demo (the actions module builds and loads it), closing this screen first. @param {string} id */
  function pickDemo(id) {
    modal.close();
    openDemo(id);
  }

  /** Command. Start a blank deck in a theme. @param {string} id */
  function pickTheme(id) {
    loadDeck(newDeck(id));
    modal.close();
  }

  /** Command. Open a deck file from the computer; this screen closes first (the picker needs the click's user activation). */
  function pickFile() {
    modal.close();
    openDeck().catch(error => toast(`Could not open the deck: ${error.message}`, "error"));
  }

  onMount(async () => {
    if (new URLSearchParams(location.search).has("nostart")) return;
    await tick();
    modal.open();
    for (const demo of DEMOS) previews[demo.id] = await demo.build();  // one at a time: the photo demo reads its images first
  });
</script>

<Modal bind:this={modal} title="Start" class="wide" cancel="Close">
  <div class="start">
    <h3>Demos</h3>
    <div class="grid demos" style:--demo-count={DEMOS.length}>
      {#each DEMOS as demo, i (demo.id)}
        <button class="tile" type="button" aria-label="Open demo: {demo.name}" onclick={() => pickDemo(demo.id)}>
          {#if i === 0}<span class="measure" bind:clientWidth={demoWidth}></span>{/if}
          <span class="thumb">
            {#if previews[demo.id] && demoWidth}<SlideView deck={previews[demo.id]} slide={previews[demo.id].slides[0]} width={demoWidth} />{:else}<span class="loading">Loading</span>{/if}
          </span>
          <span class="caption"><span class="name">{demo.name}</span><span class="line">{demo.description}</span></span>
        </button>
      {/each}
    </div>
    <h3>New deck</h3>
    <div class="grid themes">
      <button class="tile open" type="button" onclick={pickFile}>
        <span class="thumb"><iconify-icon icon="mdi:folder-open-outline"></iconify-icon></span>
        <span class="caption"><span class="name">Open from computer</span></span>
      </button>
      {#each themeDecks as {theme, deck}, i (theme.id)}
        <button class="tile" type="button" aria-label="New deck: {theme.name}" onclick={() => pickTheme(theme.id)}>
          {#if i === 0}<span class="measure" bind:clientWidth={themeWidth}></span>{/if}
          <span class="thumb">{#if themeWidth}<SlideView {deck} slide={deck.slides[0]} width={themeWidth} />{/if}</span>
          <span class="caption"><span class="name">{theme.name}</span></span>
        </button>
      {/each}
    </div>
  </div>
</Modal>

<style>
  .start {
    --theme-tile: calc(5 * var(--toolbar-step) + var(--line-width));  /* a theme tile: five squares, eight or so fit a row */
    --tile-gap: var(--space-medium);  /* one gap between tiles and around them */
    max-height: calc(var(--modal-viewport-height) - 6 * var(--toolbar-height));  /* leaves the footer and the window's margins on screen; the tiles scroll */
    overflow: auto;
  }
  h3 { margin: var(--zero) var(--zero) var(--space-small); font-size: var(--font-size-small); font-weight: normal; letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--text); }  /* (agent-audit) a section heading: the same treatment as a pane section heading (.pane-title .bar-label) */
  .grid { display: grid; gap: var(--tile-gap); margin-bottom: var(--space-large); }
  .demos { grid-template-columns: repeat(var(--demo-count), minmax(var(--zero), 1fr)); }  /* (agent-audit) one row: filling a row of three left the fourth demo alone beside two empty tiles */
  .themes { grid-template-columns: repeat(auto-fill, minmax(var(--theme-tile), 1fr)); }
  .tile { position: relative; display: flex; flex-direction: column; min-width: var(--zero); padding: var(--zero); border: var(--line-width) solid var(--line); background: var(--raised); color: var(--text); cursor: pointer; text-align: left; font: inherit; }
  .tile:hover, .tile:focus { border-color: var(--strong-line); }  /* the whole outline, all four edges: tiles stand apart, so no seam is shared */
  .tile:hover .name { color: var(--accent); }
  .measure { position: absolute; left: var(--zero); right: var(--zero); top: var(--zero); height: var(--zero); }
  .thumb { display: grid; place-items: center; aspect-ratio: 16 / 9; overflow: hidden; border-bottom: var(--line-width) solid var(--line); background: var(--panel); }
  .thumb :global(.slide-view) { grid-area: 1 / 1; }
  .open .thumb iconify-icon { font-size: var(--icon-glyph); width: var(--icon-glyph); height: var(--icon-glyph); color: var(--muted); }
  .open:hover .thumb iconify-icon { color: var(--accent); }
  .loading { font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--muted); }
  .caption { display: flex; flex-direction: column; justify-content: center; gap: var(--space-small); min-height: var(--row-height); padding: var(--space-small) var(--space-medium); }
  .name { font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; }
  .line { font-family: var(--font-interface); font-size: var(--font-size-small); color: var(--muted); }  /* a sentence about the demo: the reading face, not the label face */
</style>
