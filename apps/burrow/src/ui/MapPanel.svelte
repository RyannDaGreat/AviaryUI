<!--
  MapPanel: the world map over the whole game view. Wheel pans, Ctrl+wheel or pinch zooms about the pointer (PanZoom from SvelteLib), drag pans. Only seen blocks are drawn.
-->
<script>
  import {onMount} from "svelte";
  import PanZoom from "../aviary/svelte/PanZoom.svelte";
  import {app, live} from "./app.svelte.js";
  import {drawMap} from "./mapimage.js";
  import {TILE} from "../game/consts.js";

  const START_VIEW_TILES = {w: 320, h: 180};  // the map opens on this much world around the player; "Fit" shows the whole world

  let canvas, actions, dragging = null;
  const game = live.game, world = game.world;
  const playerTile = $derived((app.rev, {x: Math.floor((game.player.x + game.player.w / 2) / TILE), y: Math.floor((game.player.y + game.player.h / 2) / TILE)}));

  onMount(() => {
    drawMap(canvas, world, game.explored, game.exploredW);
    actions.zoomToFit({x: playerTile.x - START_VIEW_TILES.w / 2, y: playerTile.y - START_VIEW_TILES.h / 2, ...START_VIEW_TILES});
  });

  /** Svelte action. Keeps PanZoom's action object (reset, zoomToFit, setViewport) for the buttons and the drag handler. */
  function capture(node, a) { actions = a; }

  /** Command. Drag pans the map. */
  function down(e) { dragging = {x: e.clientX, y: e.clientY}; e.currentTarget.setPointerCapture(e.pointerId); }
  function move(e, viewport) {
    if (!dragging) return;
    actions.setViewport({zoom: viewport.zoom, panX: viewport.panX + e.clientX - dragging.x, panY: viewport.panY + e.clientY - dragging.y});
    dragging = {x: e.clientX, y: e.clientY};
  }
</script>

<div class="theme-toolbar" aria-label="Map bar">
  <span class="bar-label joined-control sq-3">World map</span>
  <span class="bar-text">{world.meta.name}</span>
  <div class="bar-fill"></div>
  <button class="theme-control sq-3" type="button" onclick={() => actions.zoomToFit({x: 0, y: 0, w: world.width, h: world.height})}>Fit</button>
  <button class="icon-button theme-control" type="button" aria-label="Close" onclick={() => { app.panel = null; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
</div>
<div class="map">
  <PanZoom>
    {#snippet children(viewport, a)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="layer" use:capture={a} onpointerdown={down} onpointermove={e => move(e, viewport)} onpointerup={() => { dragging = null; }}>
        <div class="world" style:transform="translate({viewport.panX}px, {viewport.panY}px) scale({viewport.zoom})" style:width="{world.width}px" style:height="{world.height}px">
          <canvas bind:this={canvas} aria-label="World map"></canvas>
          <span class="you" style:left="{playerTile.x}px" style:top="{playerTile.y}px" style:--zoom={viewport.zoom} role="img" aria-label="You are here"></span>
        </div>
      </div>
    {/snippet}
  </PanZoom>
</div>

<style>
  .map { flex: 1; min-height: var(--zero); background: var(--canvas); cursor: grab; }
  .layer { position: absolute; inset: var(--zero); }
  .world { position: absolute; left: var(--zero); top: var(--zero); transform-origin: 0 0; }
  canvas { image-rendering: pixelated; display: block; }
  .you { position: absolute; width: calc(var(--toolbar-height) / var(--zoom)); height: calc(var(--toolbar-height) / var(--zoom)); transform: translate(-50%, -50%); border: calc(var(--line-width) * 2 / var(--zoom)) solid var(--accent); border-radius: 50%; background: var(--accent-contrast); opacity: 0.9; pointer-events: none; }
</style>
