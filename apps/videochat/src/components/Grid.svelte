<!--
  Grid: the stage. A fixed box (it never scrolls) in which every tile is packed at its own aspect ratio and one shared
  scale, as large as fits (lib/layout.js). A screen share, or a pinned tile, is large with the others in a strip.
-->
<script>
  import {call, focusTile, setStage} from '../lib/call.svelte.js';
  import {DEFAULT_ASPECT, stageLayout} from '../lib/layout.js';
  import {buildTiles, focusIndex} from '../lib/tiles.js';
  import Tile from './Tile.svelte';

  let stage = $state(), width = $state(0), height = $state(0), gap = $state(0);
  let aspects = $state({});  // tile id -> width / height, once its video reports a size
  const tiles = $derived(buildTiles(call.participants));
  const focused = $derived(focusIndex(tiles, call.focus));
  const rects = $derived(stageLayout(tiles.map(tile => ({width: aspects[tile.id] ?? DEFAULT_ASPECT, height: 1})), focused, width, height, gap));

  $effect(() => { setStage(stage); return () => setStage(null); });
  $effect(() => {  // the gap is a CSS token; its resolved pixels come from the computed style
    if (stage && width) gap = parseFloat(getComputedStyle(stage).columnGap) || 0;
  });
  /** Command. A tile's video reported its size. */
  const setAspect = (id, aspect) => { if (aspects[id] !== aspect) aspects[id] = aspect; };
  /** Command. The first click on the page starts playback that the browser held back (autoplay rules after a reload). */
  function resumePlayback() { for (const video of stage.querySelectorAll('video')) if (video.paused) video.play(); }
</script>

<div class="grid" bind:this={stage} bind:clientWidth={width} bind:clientHeight={height} onpointerdowncapture={resumePlayback} role="group" aria-label="Call tiles">
  {#each tiles as tile, index (tile.id)}
    <Tile {tile} rect={rects[index]} focused={focused === index} muted={tile.self || call.demo === 'solo'}
      reactions={call.reactions.filter(reaction => reaction.id === tile.owner && tile.kind === 'camera')}
      onaspect={setAspect} onfocus={() => focusTile(tile.id)} />
  {/each}
</div>

<style>
  .grid { position: relative; display: flex; width: var(--full); height: var(--full); overflow: hidden; column-gap: var(--tile-gap); background: var(--canvas); box-shadow: inset var(--zero) var(--line-width) var(--line); }  /* its top line is the one the top bar's bottom line shares */
</style>
