<!--
  One frame's flattened picture in a timeline cell: the visible layers composited, drawn to a small canvas that fits the cell. A sprite
  smaller than the cell is enlarged by a whole number (sharp pixels); a bigger one is scaled down smoothly. Redraws when `rev` changes
  (the timeline bumps it for the active frame at once, and for the others once editing pauses), or when the layers change.
-->
<script>
  import {blit, integerFit} from "../lib/playback.js";
  import {flattenDoc} from "../lib/render.js";

  let {doc, frameId, rev} = $props();
  let canvas;

  $effect(() => {
    rev;
    const pixels = flattenDoc(doc, frameId), box = canvas.parentElement;
    blit(canvas, pixels, doc.width, doc.height);
    const scale = integerFit(box.clientWidth, box.clientHeight, doc.width, doc.height);
    Object.assign(canvas.style, scale
      ? {width: `${doc.width * scale}px`, height: `${doc.height * scale}px`, imageRendering: "pixelated"}
      : {width: "100%", height: "100%", imageRendering: "auto"});
  });
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
  canvas { object-fit: contain; display: block; }
</style>
