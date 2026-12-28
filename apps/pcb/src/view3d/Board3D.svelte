<script>
  /**
   * Hosts the 3D board viewer: a canvas that fills its parent. No toolbar. Pass new objects when the board changes (the viewer compares what
   * it is given, so editing the same object in place is not noticed).
   * Props: board, custom (project.library.footprints), fills and pads (optional, from fillZones / placedPads), options (maskColor, finish,
   * silkColor, showParts, exploded, xray, view, autoRotate), onhover(info|null, {x, y}|null), describePart(fpi), highlightNet.
   * Exposes viewer methods: resetView(), screenshot(), hoverAt().
   */
  import {onMount} from "svelte";
  import {BoardViewer} from "./boardViewer.js";

  let {board, custom = {}, fills, pads, options = {}, onhover, describePart, highlightNet = null} = $props();
  let host = $state(null);
  let viewer = $state(null);
  let failure = $state("");

  onMount(() => {
    try {
      viewer = new BoardViewer(host, {onHover: (info, at) => onhover?.(info, at), describePart: fpi => describePart?.(fpi)});
    } catch (error) {
      failure = error.message;  // plain-language message from the viewer: shown, never a blank canvas
      return undefined;
    }
    // The first board is fitted before the page has laid the canvas out (its aspect is wrong then), so refit on every resize until the person moves the camera.
    let touched = false;
    const touch = () => { touched = true; };
    host.addEventListener("pointerdown", touch);
    host.addEventListener("wheel", touch);
    const resizer = new ResizeObserver(() => { viewer.resize(); if (!touched && viewer.data) viewer.resetView(true); });
    resizer.observe(host);
    return () => { resizer.disconnect(); host.removeEventListener("pointerdown", touch); host.removeEventListener("wheel", touch); viewer.dispose(); viewer = null; };
  });

  $effect(() => {
    if (!viewer || !board) return;
    viewer.setBoard(board, custom, {fills, pads}).catch(error => { failure = error.message; });
  });

  $effect(() => {
    if (!viewer) return;
    viewer.setOptions({...options, highlightNet}).catch(error => { failure = error.message; });
  });

  export const resetView = () => viewer?.resetView();
  export const screenshot = () => viewer?.screenshot();
  export const hoverAt = (x, y) => viewer?.hoverAt(x, y);
  export const getViewer = () => viewer;
</script>

<div class="board3d" bind:this={host}>
  {#if failure}
    <p class="failure" role="alert">{failure}</p>
  {/if}
</div>

<style>
  .board3d { position: relative; width: 100%; height: 100%; min-height: var(--zero, 0); background: var(--canvas); overflow: hidden; }
  .failure { position: absolute; inset: var(--zero, 0); display: flex; align-items: center; justify-content: center; margin: var(--zero, 0); padding: var(--space-large); text-align: center; color: var(--text); background: var(--panel); border: var(--line-width, 1px) solid var(--line); }
</style>
