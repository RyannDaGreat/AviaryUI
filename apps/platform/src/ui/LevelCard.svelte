<!--
  LevelCard: one level in the Levels view. A picture of its opening screen (drawn by the real renderer), its name and
  facts, and two actions. A level that cannot be played (no Start or Goal) shows what is missing instead of a picture.
-->
<script>
  import {createGame} from "../game/engine.js";
  import {drawGame} from "../game/render.js";
  import {levelProblems} from "../game/level.js";
  import {THEME_NAMES, TILE, CAMERA} from "../game/constants.js";

  /** level, art; blurb: one line; difficulty: 1-5 or 0 for none; record: best score or 0; onplay(), onedit() */
  let {level, art, blurb = "", difficulty = 0, record = 0, onplay, onedit} = $props();

  const PICTURE_TILES = {w: 27, h: CAMERA.viewTilesHigh};  // the card shows the same screen the player first sees
  const PIPS = 5;
  const problems = $derived(levelProblems(level));
  let canvas = $state();

  /** Command (draws). The level's opening screen with the real renderer (no HUD). */
  function paint() {
    if (!canvas || problems.length) return;
    const game = createGame(level, {view: {w: canvas.width, h: canvas.height}});
    drawGame(canvas.getContext("2d"), art, game, 1, canvas, {showHud: false, time: 0});
  }
  $effect(paint);
</script>

<article class="card" aria-label={level.name}>
  {#if problems.length}
    <div class="picture missing"><iconify-icon icon="mdi:alert-outline"></iconify-icon><span>{problems.join(". ")}</span></div>
  {:else}
    <canvas class="picture" bind:this={canvas} width={PICTURE_TILES.w * TILE} height={PICTURE_TILES.h * TILE} aria-label={`Opening of ${level.name}`}></canvas>
  {/if}
  <div class="theme-toolbar"><span class="bar-text name">{level.name}</span><div class="bar-fill"></div>
    {#if difficulty}<span class="bar-readout pips" role="img" aria-label={`Difficulty ${difficulty} of ${PIPS}`}>{"●".repeat(difficulty)}<span class="off">{"●".repeat(PIPS - difficulty)}</span></span>{/if}</div>
  <div class="theme-toolbar"><span class="bar-text">{THEME_NAMES[level.theme]} · {level.width}×{level.height}{record ? ` · best ${record.toLocaleString()}` : ""}</span></div>
  {#if blurb}<div class="theme-toolbar blurb-bar"><span class="bar-text blurb">{blurb}</span></div>{/if}
  <div class="theme-toolbar">
    <button class="theme-control bar-primary sq-3" type="button" disabled={problems.length > 0} onclick={onplay}><iconify-icon icon="mdi:play"></iconify-icon>Play</button>
    <button class="theme-control sq-3" type="button" onclick={onedit}><iconify-icon icon="mdi:pencil-outline"></iconify-icon>Edit</button>
  </div>
</article>

<style>
  .card { display: flex; flex-direction: column; background: var(--panel); }
  .picture { display: block; width: var(--full); height: auto; aspect-ratio: 27 / 15; image-rendering: pixelated; background: var(--canvas); }
  .missing { display: flex; align-items: center; justify-content: center; gap: var(--space-small); color: var(--color-error); padding: var(--space-large); }
  .name { color: var(--text); font-size: var(--font-size-normal); }
  .blurb-bar { height: calc(2 * var(--toolbar-step) + var(--line-width)); }  /* two squares tall: a blurb wraps to two lines */
  .blurb { white-space: normal; text-overflow: clip; }
  .pips { letter-spacing: var(--zero); color: var(--accent); }
  .pips .off { color: var(--line); }
</style>
